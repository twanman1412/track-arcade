import { INestApplication } from '@nestjs/common';
import {
    Ack,
    ClientToServerEvents,
    DEFAULT_GAME_SETTINGS,
    GameSettings,
    RoomState,
    TimelineState,
    ServerToClientEvents,
} from '@track-arcade/contracts';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { loadConfig } from '../config/app-config';
import { createApp } from '../main';
import { playlistOf } from '../game/testing';
import { RECONNECT_GRACE_MS } from '../rooms/rooms.service';
import { DEMO_PLAYLIST } from '../spotify/demo-playlist';
import { SpotifyService } from '../spotify/spotify.service';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

describe('GameGateway (integration)', () => {
    let app: INestApplication;
    let url: string;
    const clients: Client[] = [];

    beforeAll(async () => {
        app = await createApp({ ...loadConfig({}), demoMode: true, webDist: '/nonexistent' }, false);
        await app.listen(0, '127.0.0.1');
        const { port } = app.getHttpServer().address() as AddressInfo;
        url = `http://127.0.0.1:${port}`;
    });

    afterEach(() => {
        while (clients.length) clients.pop()?.disconnect();
    });

    afterAll(async () => {
        await app.close();
    });

    type TestClient = Client & { states: RoomState[]; removals: string[] };

    async function connect(): Promise<TestClient> {
        const socket = io(url, { transports: ['websocket'], forceNew: true }) as TestClient;
        socket.states = [];
        socket.removals = [];
        socket.on('room:state', (state) => socket.states.push(state));
        socket.on('player:removed', ({ reason }) => socket.removals.push(reason));
        clients.push(socket);
        await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
        return socket;
    }

    function call<T>(socket: Client, event: string, ...args: unknown[]): Promise<Ack<T>> {
        const emit = socket.emit.bind(socket) as unknown as (...emitArgs: unknown[]) => void;
        return new Promise((resolve) => emit(event, ...args, resolve));
    }

    function latest(socket: { states: RoomState[] }): RoomState {
        return socket.states[socket.states.length - 1];
    }

    /** Broadcasts can arrive after the ack, so wait for the expected state. */
    async function until(socket: { states: RoomState[] }, check: (s: RoomState) => boolean): Promise<RoomState> {
        for (let i = 0; i < 100; i++) {
            const state = latest(socket);
            if (state && check(state)) return state;
            await new Promise((r) => setTimeout(r, 10));
        }
        throw new Error('Expected state never arrived');
    }

    /** Lets the reconnect grace period run out at once; every other timer keeps its delay. */
    function shortenGracePeriod() {
        const realSetTimeout = global.setTimeout;

        return jest
            .spyOn(global, 'setTimeout')
            .mockImplementation(((callback: () => void, ms?: number) =>
                realSetTimeout(callback, ms === RECONNECT_GRACE_MS ? 0 : ms)) as typeof setTimeout);
    }

    async function setUpGame(settings?: GameSettings) {
        const host = await connect();
        const created = await call<{ code: string; hostToken: string }>(host, 'host:create', {
            playlistId: 'demo',
            accessToken: 'unused',
            settings,
        });
        if (!created.ok) throw new Error(created.message);
        const { code } = created.data;
        const alice = await connect();
        const bob = await connect();
        const a = await call<{ playerId: string; playerToken: string }>(alice, 'player:join', {
            code,
            nickname: 'Alice',
        });
        const b = await call<{ playerId: string; playerToken: string }>(bob, 'player:join', { code, nickname: 'Bob' });
        if (!a.ok || !b.ok) throw new Error('join failed');
        return { host, alice, bob, code, hostToken: created.data.hostToken, aliceSession: a.data, bobSession: b.data };
    }

    it('plays a turn end to end', async () => {
        const { host, alice, bob, aliceSession, bobSession } = await setUpGame();

        expect(await call(host, 'host:start')).toEqual({ ok: true });
        const guessing = await until(alice, (s) => s.phase === 'guessing');
        expect(guessing.activePlayerId).toBe(aliceSession.playerId);
        expect(guessing.currentTrack).not.toHaveProperty('releaseYear');

        expect(await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'before' } })).toMatchObject(
            { ok: true },
        );
        const reveal = await until(host, (s) => s.phase === 'reveal');
        expect(reveal.lastResult?.track.releaseYear).toEqual(expect.any(Number));
        expect(reveal.nextPlayerId).toBe(bobSession.playerId);

        expect(await call(bob, 'turn:next')).toMatchObject({ ok: true });
        await until(host, (s) => s.phase === 'guessing' && s.activePlayerId === bobSession.playerId);
    });

    it('rejects answering out of turn, even with another player id in the payload', async () => {
        const { host, bob, aliceSession } = await setUpGame();
        await call(host, 'host:start');
        const res = await call(bob, 'player:guess', {
            guess: { mode: 'higher-or-lower', side: 'before' },
            playerId: aliceSession.playerId,
            nickname: 'Alice',
        });
        expect(res).toMatchObject({ ok: false, error: 'NOT_YOUR_TURN' });
    });

    it('only lets the host start the game', async () => {
        const { alice } = await setUpGame();
        expect(await call(alice, 'host:start')).toMatchObject({ ok: false, error: 'NOT_HOST' });
    });

    it('only lets the next player or the host advance from the reveal', async () => {
        const { host, alice } = await setUpGame();
        await call(host, 'host:start');
        await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
        expect(await call(alice, 'turn:next')).toMatchObject({ ok: false, error: 'NOT_YOUR_TURN' });
        expect(await call(host, 'turn:next')).toMatchObject({ ok: true });
    });

    it('lets the host resume control from a new connection', async () => {
        const { host, code, hostToken } = await setUpGame();
        host.disconnect();
        const newHost = await connect();
        expect(await call(newHost, 'host:resume', { code, hostToken: 'wrong' })).toMatchObject({
            ok: false,
            error: 'INVALID_SESSION',
        });
        expect(await call(newHost, 'host:resume', { code, hostToken })).toMatchObject({ ok: true });
        expect(await call(newHost, 'host:start')).toMatchObject({ ok: true });
    });

    it('keeps a player seat and score across a reconnect', async () => {
        const { alice, code, aliceSession } = await setUpGame();
        alice.disconnect();
        const phone = await connect();
        const res = await call<{ playerId: string }>(phone, 'player:resume', {
            code,
            playerToken: aliceSession.playerToken,
        });
        expect(res).toMatchObject({ ok: true, data: { playerId: aliceSession.playerId } });
        await until(phone, (s) => s.players.some((p) => p.id === aliceSession.playerId && p.connected));
    });

    it('reports useful errors for bad joins', async () => {
        const { code } = await setUpGame();
        const phone = await connect();
        expect(await call(phone, 'player:join', { code: 'ZZZZ', nickname: 'X' })).toMatchObject({
            error: 'ROOM_NOT_FOUND',
        });
        expect(await call(phone, 'player:join', { code: code.toLowerCase(), nickname: 'alice' })).toMatchObject({
            error: 'NICKNAME_TAKEN',
        });
        expect(await call(phone, 'player:join', { code })).toMatchObject({ error: 'INVALID_INPUT' });
    });

    describe('game settings', () => {
        it('creates a room with the default settings when none are given', async () => {
            const { host } = await setUpGame();

            const state = await until(host, (s) => s.players.length === 2);

            expect(state.settings).toEqual(DEFAULT_GAME_SETTINGS);
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 2000 });
        });

        it('creates a room with the given settings', async () => {
            const { host } = await setUpGame({ mode: 'higher-or-lower', targetScore: 5, startingYear: 1995 });

            const state = await until(host, (s) => s.players.length === 2);

            expect(state.settings).toEqual({ mode: 'higher-or-lower', targetScore: 5, startingYear: 1995 });
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1995 });
        });

        it('rejects creating a room with invalid settings before loading the playlist', async () => {
            const fetchPlaylist = jest.spyOn(app.get(SpotifyService), 'fetchPlaylist').mockResolvedValue(DEMO_PLAYLIST);
            const host = await connect();

            const res = await call(host, 'host:create', {
                playlistId: '37i9dQZF1DXcBWIGoYBM5M',
                accessToken: 'spotify-token',
                settings: { mode: 'higher-or-lower', targetScore: 0, startingYear: 1995 },
            });

            expect(res).toMatchObject({ ok: false, error: 'INVALID_SETTINGS' });
            expect(host.states).toEqual([]);
            expect(fetchPlaylist).not.toHaveBeenCalled();
            fetchPlaylist.mockRestore();
        });

        it('sends changed settings in the lobby to every socket in the room', async () => {
            const { host, alice, bob } = await setUpGame();

            const res = await call(host, 'host:settings', {
                mode: 'higher-or-lower',
                targetScore: 7,
                startingYear: 1985,
            });

            expect(res).toEqual({ ok: true });
            for (const socket of [host, alice, bob]) {
                const state = await until(socket, (s) => s.settings.targetScore === 7);
                expect(state.settings).toEqual({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 });
                expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1985 });
            }
        });

        it('judges the first guess against the changed starting year', async () => {
            const { host, alice } = await setUpGame();
            await call(host, 'host:settings', { mode: 'higher-or-lower', targetScore: 10, startingYear: 1985 });
            await call(host, 'host:start');
            await until(alice, (s) => s.phase === 'guessing');

            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });

            const reveal = await until(host, (s) => s.phase === 'reveal');
            const result = reveal.lastResult;
            expect(result).toMatchObject({ mode: 'higher-or-lower', previousYear: 1985 });
            expect(result?.correct).toBe((result?.track.releaseYear ?? 0) >= 1985);
        });

        it('ends the game on the first correct guess with a target of 1', async () => {
            const { host, alice, aliceSession } = await setUpGame();
            await call(host, 'host:settings', { mode: 'higher-or-lower', targetScore: 1, startingYear: 1900 });
            await call(host, 'host:start');
            await until(alice, (s) => s.phase === 'guessing');

            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });

            const ended = await until(host, (s) => s.phase === 'ended');
            expect(ended.winnerIds).toEqual([aliceSession.playerId]);
        });

        it('accepts settings on the limits', async () => {
            const { host } = await setUpGame();
            const thisYear = new Date().getFullYear();
            const valid: GameSettings[] = [
                { mode: 'higher-or-lower', targetScore: 1, startingYear: 2000 },
                { mode: 'higher-or-lower', targetScore: 50, startingYear: 2000 },
                { mode: 'higher-or-lower', targetScore: 10, startingYear: 1900 },
                { mode: 'higher-or-lower', targetScore: 10, startingYear: thisYear },
            ];

            for (const settings of valid) {
                expect(await call(host, 'host:settings', settings)).toEqual({ ok: true });
                expect(
                    (
                        await until(
                            host,
                            (s) =>
                                s.settings.targetScore === settings.targetScore &&
                                s.settings.mode === 'higher-or-lower' &&
                                settings.mode === 'higher-or-lower' &&
                                s.settings.startingYear === settings.startingYear,
                        )
                    ).settings,
                ).toEqual(settings);
            }
        });

        it('rejects settings outside the limits and keeps the settings', async () => {
            const { host, alice } = await setUpGame();
            const thisYear = new Date().getFullYear();
            const invalid: unknown[] = [
                { mode: 'higher-or-lower', targetScore: 0, startingYear: 2000 },
                { mode: 'higher-or-lower', targetScore: 51, startingYear: 2000 },
                { mode: 'higher-or-lower', targetScore: -1, startingYear: 2000 },
                { mode: 'higher-or-lower', targetScore: 10.5, startingYear: 2000 },
                { mode: 'higher-or-lower', targetScore: '10', startingYear: 2000 },
                { startingYear: 2000 },
                { mode: 'higher-or-lower', targetScore: 10, startingYear: 1899 },
                { mode: 'higher-or-lower', targetScore: 10, startingYear: thisYear + 1 },
                { mode: 'higher-or-lower', targetScore: 10, startingYear: 1999.5 },
                { mode: 'higher-or-lower', targetScore: 10 },
                null,
            ];

            for (const settings of invalid) {
                expect(await call(host, 'host:settings', settings)).toMatchObject({
                    ok: false,
                    error: 'INVALID_SETTINGS',
                });
            }

            await call(host, 'host:start');
            const state = await until(alice, (s) => s.phase === 'guessing');
            expect(state.settings).toEqual(DEFAULT_GAME_SETTINGS);
        });

        it('rejects changing the settings during guessing and reveal', async () => {
            const { host, alice } = await setUpGame();
            await call(host, 'host:start');
            await until(host, (s) => s.phase === 'guessing');

            const duringGuessing = await call(host, 'host:settings', {
                mode: 'higher-or-lower',
                targetScore: 3,
                startingYear: 1970,
            });
            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
            await until(host, (s) => s.phase === 'reveal');
            const duringReveal = await call(host, 'host:settings', {
                mode: 'higher-or-lower',
                targetScore: 3,
                startingYear: 1970,
            });

            expect(duringGuessing).toMatchObject({ ok: false, error: 'WRONG_PHASE' });
            expect(duringReveal).toMatchObject({ ok: false, error: 'WRONG_PHASE' });
            expect(latest(host).settings).toEqual(DEFAULT_GAME_SETTINGS);
        });

        it('changes the settings on game over for the next game', async () => {
            const { host, alice, aliceSession } = await setUpGame({
                mode: 'higher-or-lower',
                targetScore: 1,
                startingYear: 1900,
            });
            await call(host, 'host:start');
            await until(alice, (s) => s.phase === 'guessing');
            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
            const ended = await until(host, (s) => s.phase === 'ended');

            const res = await call(host, 'host:settings', {
                mode: 'higher-or-lower',
                targetScore: 3,
                startingYear: 1970,
            });

            expect(res).toEqual({ ok: true });
            const changed = await until(host, (s) => s.settings.targetScore === 3);
            expect(changed.phase).toBe('ended');
            expect(changed.winnerIds).toEqual([aliceSession.playerId]);
            expect(changed.players).toEqual(ended.players);

            await call(host, 'host:restart');
            const restarted = await until(host, (s) => s.phase !== 'ended');
            expect(restarted.settings).toEqual({ mode: 'higher-or-lower', targetScore: 3, startingYear: 1970 });
            expect(restarted.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1970 });
        });

        it('only lets the host change the settings', async () => {
            const { alice } = await setUpGame();

            const res = await call(alice, 'host:settings', {
                mode: 'higher-or-lower',
                targetScore: 3,
                startingYear: 1970,
            });

            expect(res).toMatchObject({ ok: false, error: 'NOT_HOST' });
        });
    });

    /** A room on a one-song playlist, loaded through a stubbed Spotify. */
    async function createWithOneSong(host: Client, settings?: GameSettings) {
        const fetchPlaylist = jest
            .spyOn(app.get(SpotifyService), 'fetchPlaylist')
            .mockResolvedValue(playlistOf([1990]));
        try {
            return await call<{ code: string }>(host, 'host:create', {
                playlistId: '37i9dQZF1DXcBWIGoYBM5M',
                accessToken: 'spotify-token',
                settings,
            });
        } finally {
            fetchPlaylist.mockRestore();
        }
    }

    function timelineOf(state: RoomState): TimelineState {
        if (state.game.mode !== 'timeline') throw new Error(`Expected a Timeline game, got ${state.game.mode}`);
        return state.game;
    }

    describe('game modes', () => {
        it('creates a Timeline room with a row of just its starting song', async () => {
            const { host } = await setUpGame({ mode: 'timeline', targetScore: 5 });

            const state = await until(host, (s) => s.players.length === 2);

            expect(state.settings).toEqual({ mode: 'timeline', targetScore: 5 });
            const game = timelineOf(state);
            expect(game.row).toEqual([game.startingSong]);
            expect(DEMO_PLAYLIST.tracks).toContainEqual(game.startingSong);
        });

        it('switches a Higher or Lower lobby to Timeline for every socket', async () => {
            const { host, alice, bob } = await setUpGame();

            const res = await call(host, 'host:settings', { mode: 'timeline', targetScore: 10 });

            expect(res).toEqual({ ok: true });
            for (const socket of [host, alice, bob]) {
                const state = await until(socket, (s) => s.settings.mode === 'timeline');
                expect(state.settings).toEqual({ mode: 'timeline', targetScore: 10 });
                expect(timelineOf(state).row).toHaveLength(1);
            }
        });

        it('leaves fields of another mode out of the settings', async () => {
            const { host } = await setUpGame();

            const res = await call(host, 'host:settings', { mode: 'timeline', targetScore: 10, startingYear: 1990 });

            expect(res).toEqual({ ok: true });
            const state = await until(host, (s) => s.settings.mode === 'timeline');
            expect(state.settings).toEqual({ mode: 'timeline', targetScore: 10 });
        });

        it('applies the target score limits to Timeline', async () => {
            const { host } = await setUpGame({ mode: 'timeline', targetScore: 10 });

            for (const targetScore of [1, 50]) {
                expect(await call(host, 'host:settings', { mode: 'timeline', targetScore })).toEqual({ ok: true });
            }
            for (const targetScore of [0, 51]) {
                expect(await call(host, 'host:settings', { mode: 'timeline', targetScore })).toMatchObject({
                    ok: false,
                    error: 'INVALID_SETTINGS',
                });
            }
        });

        it('keeps the starting song when only the target score changes', async () => {
            const { host } = await setUpGame({ mode: 'timeline', targetScore: 10 });
            const before = timelineOf(await until(host, (s) => s.players.length === 2));

            await call(host, 'host:settings', { mode: 'timeline', targetScore: 3 });

            const after = await until(host, (s) => s.settings.targetScore === 3);
            expect(timelineOf(after).startingSong).toEqual(before.startingSong);
        });

        it('switches a Timeline lobby to Higher or Lower at the starting year', async () => {
            const { host } = await setUpGame({ mode: 'timeline', targetScore: 10 });

            await call(host, 'host:settings', { mode: 'higher-or-lower', targetScore: 10, startingYear: 1977 });

            const state = await until(host, (s) => s.settings.mode === 'higher-or-lower');
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1977 });
        });

        it('rejects a mode change during guessing and reveal and changes nothing', async () => {
            const { host, alice } = await setUpGame();
            await call(host, 'host:start');
            const guessing = await until(host, (s) => s.phase === 'guessing');

            const duringGuessing = await call(host, 'host:settings', { mode: 'timeline', targetScore: 10 });
            const afterGuessing = latest(host);
            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
            await until(host, (s) => s.phase === 'reveal');
            const duringReveal = await call(host, 'host:settings', { mode: 'timeline', targetScore: 10 });

            expect(duringGuessing).toMatchObject({ ok: false, error: 'WRONG_PHASE' });
            expect(duringReveal).toMatchObject({ ok: false, error: 'WRONG_PHASE' });
            expect(afterGuessing).toEqual(guessing);
            expect(latest(host).settings).toEqual(DEFAULT_GAME_SETTINGS);
            expect(latest(host).game.mode).toBe('higher-or-lower');
        });

        it('switches to Timeline on game over and plays it after the restart', async () => {
            const { host, alice, aliceSession } = await setUpGame({
                mode: 'higher-or-lower',
                targetScore: 1,
                startingYear: 1900,
            });
            await call(host, 'host:start');
            await until(alice, (s) => s.phase === 'guessing');
            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
            const ended = await until(host, (s) => s.phase === 'ended');

            const res = await call(host, 'host:settings', { mode: 'timeline', targetScore: 10 });

            expect(res).toEqual({ ok: true });
            const changed = await until(host, (s) => s.settings.mode === 'timeline');
            expect(changed.phase).toBe('ended');
            expect(changed.game).toEqual(ended.game);
            expect(changed.players).toEqual(ended.players);
            expect(changed.winnerIds).toEqual([aliceSession.playerId]);

            expect(await call(host, 'host:restart')).toEqual({ ok: true });
            const restarted = await until(host, (s) => s.phase === 'guessing');
            expect(timelineOf(restarted).row).toHaveLength(1);
            expect(restarted.players.every((p) => p.score === 0)).toBe(true);
        });

        it('rejects creating a Timeline room with a one-song playlist', async () => {
            const host = await connect();

            const res = await createWithOneSong(host, { mode: 'timeline', targetScore: 10 });

            expect(res).toMatchObject({ ok: false, error: 'PLAYLIST_TOO_SHORT' });
            expect(host.states).toEqual([]);
            expect(await call(host, 'host:start')).toMatchObject({ ok: false, error: 'NOT_HOST' });
        });

        it('rejects switching to Timeline with a one-song playlist and keeps the room', async () => {
            const host = await connect();
            const created = await createWithOneSong(host);
            if (!created.ok) throw new Error(created.message);
            const before = await until(host, () => true);

            const res = await call(host, 'host:settings', { mode: 'timeline', targetScore: 10 });

            expect(res).toMatchObject({ ok: false, error: 'PLAYLIST_TOO_SHORT' });
            expect(latest(host)).toEqual(before);
        });

        it('rejects switching to Timeline during guessing as the wrong phase before checking the playlist', async () => {
            const host = await connect();
            const created = await createWithOneSong(host);
            if (!created.ok) throw new Error(created.message);
            const alice = await connect();
            await call(alice, 'player:join', { code: created.data.code, nickname: 'Alice' });
            await call(host, 'host:start');
            const guessing = await until(host, (s) => s.phase === 'guessing');

            const res = await call(host, 'host:settings', { mode: 'timeline', targetScore: 10 });

            expect(res).toMatchObject({ ok: false, error: 'WRONG_PHASE' });
            expect(latest(host)).toEqual(guessing);
        });

        it('still plays Higher or Lower with a one-song playlist', async () => {
            const host = await connect();
            const created = await createWithOneSong(host);
            if (!created.ok) throw new Error(created.message);
            const alice = await connect();
            await call(alice, 'player:join', { code: created.data.code, nickname: 'Alice' });

            expect(await call(host, 'host:start')).toEqual({ ok: true });
            await until(alice, (s) => s.phase === 'guessing');
            expect(await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'before' } })).toEqual({
                ok: true,
            });

            const reveal = await until(host, (s) => s.phase === 'reveal');
            expect(reveal.lastResult).toMatchObject({ mode: 'higher-or-lower', previousYear: 2000 });
        });
    });

    describe('Timeline guesses', () => {
        async function startTimeline() {
            const game = await setUpGame({ mode: 'timeline', targetScore: 10 });
            await call(game.host, 'host:start');
            const guessing = await until(game.host, (s) => s.phase === 'guessing');
            return { ...game, guessing };
        }

        it('plays a Timeline turn without showing the year being guessed', async () => {
            const { host, alice, guessing, aliceSession } = await startTimeline();
            const game = timelineOf(guessing);

            expect(guessing.activePlayerId).toBe(aliceSession.playerId);
            expect(guessing.currentTrack).not.toHaveProperty('releaseYear');
            expect(guessing.currentTrack?.uri).not.toBe(game.startingSong.uri);
            expect(game.row).toEqual([game.startingSong]);
            expect(game.row[0].releaseYear).toEqual(expect.any(Number));

            expect(await call(alice, 'player:guess', { guess: { mode: 'timeline', gap: 1 } })).toEqual({ ok: true });

            const reveal = await until(host, (s) => s.phase === 'reveal');
            const row = timelineOf(reveal).row;
            expect(row).toHaveLength(2);
            expect(row.every((track) => typeof track.releaseYear === 'number')).toBe(true);
            expect(reveal.lastResult).toMatchObject({
                mode: 'timeline',
                playerId: aliceSession.playerId,
                guess: { mode: 'timeline', gap: 1 },
                track: { uri: guessing.currentTrack?.uri },
            });
            expect(reveal.lastResult?.correct).toBe(
                (reveal.lastResult?.track.releaseYear ?? 0) >= game.startingSong.releaseYear,
            );
        });

        it('rejects malformed guesses and keeps the turn', async () => {
            const { host, alice, guessing } = await startTimeline();
            const invalid: unknown[] = [
                { guess: { mode: 'timeline', gap: -1 } },
                { guess: { mode: 'timeline', gap: 2 } },
                { guess: { mode: 'timeline', gap: 1.5 } },
                { guess: { mode: 'timeline', gap: '1' } },
                { guess: { mode: 'timeline' } },
                { guess: { mode: 'higher-or-lower', side: 'before' } },
                { guess: { mode: 'bingo', gap: 0 } },
                { guess: { gap: 0 } },
                { guess: 'timeline' },
                { guess: null },
                {},
                null,
                'gap 0',
            ];

            for (const body of invalid) {
                expect(await call(alice, 'player:guess', body)).toMatchObject({ ok: false, error: 'INVALID_INPUT' });
            }

            expect(latest(host)).toEqual(guessing);
            expect(await call(alice, 'player:guess', { guess: { mode: 'timeline', gap: 0 } })).toEqual({ ok: true });
        });

        it('rejects a Timeline guess in a Higher or Lower game', async () => {
            const { host, alice } = await setUpGame();
            await call(host, 'host:start');
            const guessing = await until(host, (s) => s.phase === 'guessing');

            const timelineGuess = await call(alice, 'player:guess', { guess: { mode: 'timeline', gap: 0 } });
            const badSide = await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'later' } });

            expect(timelineGuess).toMatchObject({ ok: false, error: 'INVALID_INPUT' });
            expect(badSide).toMatchObject({ ok: false, error: 'INVALID_INPUT' });
            expect(latest(host)).toEqual(guessing);
        });

        it('rejects a placement from a player whose turn it is not', async () => {
            const { bob } = await startTimeline();

            const res = await call(bob, 'player:guess', { guess: { mode: 'timeline', gap: 0 } });

            expect(res).toMatchObject({ ok: false, error: 'NOT_YOUR_TURN' });
        });

        it('checks the seat, the phase and the turn before the guess itself', async () => {
            const { host, bob } = await startTimeline();
            const stranger = await connect();
            const lobby = await setUpGame({ mode: 'timeline', targetScore: 10 });
            const wrongMode = { guess: { mode: 'higher-or-lower', side: 'before' } };

            expect(await call(stranger, 'player:guess', wrongMode)).toMatchObject({ error: 'NOT_A_PLAYER' });
            expect(await call(stranger, 'player:guess', { guess: { mode: 'bingo' } })).toMatchObject({
                error: 'INVALID_INPUT',
            });
            expect(await call(lobby.alice, 'player:guess', wrongMode)).toMatchObject({ error: 'WRONG_PHASE' });
            expect(await call(bob, 'player:guess', wrongMode)).toMatchObject({ error: 'NOT_YOUR_TURN' });
            expect(await call(host, 'player:guess', { guess: { mode: 'timeline', gap: 0 } })).toMatchObject({
                error: 'NOT_A_PLAYER',
            });
        });
    });

    describe('removing a player', () => {
        it('removes a player in the lobby', async () => {
            const { host, aliceSession } = await setUpGame();

            const res = await call(host, 'host:remove-player', { playerId: aliceSession.playerId });

            expect(res).toEqual({ ok: true });
            await until(host, (s) => s.players.length === 1 && s.players[0].id !== aliceSession.playerId);
        });

        it('passes the turn with the same song when the active player is removed', async () => {
            const { host, aliceSession, bobSession } = await setUpGame();
            await call(host, 'host:start');
            const guessing = await until(host, (s) => s.phase === 'guessing');

            await call(host, 'host:remove-player', { playerId: aliceSession.playerId });

            const after = await until(host, (s) => s.players.length === 1);
            expect(after.phase).toBe('guessing');
            expect(after.activePlayerId).toBe(bobSession.playerId);
            expect(after.currentTrack).toEqual(guessing.currentTrack);
        });

        it('makes the player after the next player next when the next player is removed in the reveal', async () => {
            const { host, alice, code, bobSession } = await setUpGame();
            const carol = await connect();
            const c = await call<{ playerId: string }>(carol, 'player:join', { code, nickname: 'Carol' });
            if (!c.ok) throw new Error(c.message);

            await call(host, 'host:start');
            await until(alice, (s) => s.phase === 'guessing');
            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
            await until(host, (s) => s.phase === 'reveal' && s.nextPlayerId === bobSession.playerId);

            await call(host, 'host:remove-player', { playerId: bobSession.playerId });

            const after = await until(host, (s) => s.players.length === 2);
            expect(after.phase).toBe('reveal');
            expect(after.nextPlayerId).toBe(c.data.playerId);
        });

        it('ends the game with no winners when the only player is removed', async () => {
            const host = await connect();
            const created = await call<{ code: string }>(host, 'host:create', {
                playlistId: 'demo',
                accessToken: 'unused',
            });
            if (!created.ok) throw new Error(created.message);

            const alice = await connect();
            const a = await call<{ playerId: string }>(alice, 'player:join', {
                code: created.data.code,
                nickname: 'Alice',
            });
            if (!a.ok) throw new Error(a.message);

            await call(host, 'host:start');
            await until(host, (s) => s.phase === 'guessing');

            await call(host, 'host:remove-player', { playerId: a.data.playerId });

            const ended = await until(host, (s) => s.phase === 'ended');
            expect(ended.players).toEqual([]);
            expect(ended.winnerIds).toEqual([]);
        });

        it('takes a removed winner out of the winners on game over', async () => {
            const { host, alice, aliceSession } = await setUpGame({
                mode: 'higher-or-lower',
                targetScore: 1,
                startingYear: 1900,
            });
            await call(host, 'host:start');
            await until(alice, (s) => s.phase === 'guessing');
            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
            await until(host, (s) => s.phase === 'ended' && s.winnerIds.length === 1);

            await call(host, 'host:remove-player', { playerId: aliceSession.playerId });

            const after = await until(host, (s) => s.players.length === 1);
            expect(after.phase).toBe('ended');
            expect(after.winnerIds).not.toContain(aliceSession.playerId);
        });

        it('tells the removed socket and sends it no further room state', async () => {
            const { host, alice, bob, aliceSession } = await setUpGame();

            await call(host, 'host:remove-player', { playerId: aliceSession.playerId });
            await until(bob, (s) => s.players.length === 1);
            const statesAtRemoval = alice.states.length;
            await call(host, 'host:settings', { mode: 'higher-or-lower', targetScore: 4, startingYear: 1990 });
            await until(bob, (s) => s.settings.targetScore === 4);

            expect(alice.removals).toEqual(['The host removed you from the game.']);
            expect(alice.states.every((s) => s.players.some((p) => p.id === aliceSession.playerId))).toBe(true);
            expect(alice.states.length).toBe(statesAtRemoval);
            expect(bob.removals).toEqual([]);
        });

        it('invalidates the removed player token', async () => {
            const { host, code, aliceSession } = await setUpGame();
            await call(host, 'host:remove-player', { playerId: aliceSession.playerId });
            const phone = await connect();

            const res = await call(phone, 'player:resume', { code, playerToken: aliceSession.playerToken });

            expect(res).toMatchObject({ ok: false, error: 'INVALID_SESSION' });
        });

        it('lets a removed player join again with the same nickname at 0 points', async () => {
            const { host, alice, code, aliceSession } = await setUpGame({
                mode: 'higher-or-lower',
                targetScore: 5,
                startingYear: 1900,
            });
            await call(host, 'host:start');
            await until(alice, (s) => s.phase === 'guessing');
            await call(alice, 'player:guess', { guess: { mode: 'higher-or-lower', side: 'after' } });
            await until(host, (s) => s.players.some((p) => p.id === aliceSession.playerId && p.score === 1));
            await call(host, 'host:remove-player', { playerId: aliceSession.playerId });

            const res = await call<{ playerId: string }>(alice, 'player:join', { code, nickname: 'Alice' });

            expect(res.ok).toBe(true);
            const state = await until(host, (s) => s.players.some((p) => p.nickname === 'Alice'));
            expect(state.players.find((p) => p.nickname === 'Alice')?.score).toBe(0);
        });

        it('rejects an unknown or missing player id and leaves the room as it was', async () => {
            const { host } = await setUpGame();
            const before = await until(host, (s) => s.players.length === 2);

            const unknown = await call(host, 'host:remove-player', { playerId: 'nobody' });
            const missing = await call(host, 'host:remove-player', {});
            const empty = await call(host, 'host:remove-player', { playerId: '' });

            expect(unknown).toMatchObject({ ok: false, error: 'PLAYER_NOT_FOUND' });
            expect(missing).toMatchObject({ ok: false, error: 'INVALID_INPUT' });
            expect(empty).toMatchObject({ ok: false, error: 'INVALID_INPUT' });
            expect(latest(host)).toEqual(before);
        });

        it('removes a player after the grace period without telling anyone they were removed', async () => {
            const graceTimers = shortenGracePeriod();
            try {
                const { host, alice, bob, aliceSession } = await setUpGame();
                await until(bob, (s) => s.players.length === 2);

                alice.disconnect();

                const state = await until(bob, (s) => s.players.every((p) => p.id !== aliceSession.playerId));
                expect(state.players).toHaveLength(1);
                expect(latest(host).players).toEqual(state.players);
                for (const socket of [host, alice, bob]) {
                    expect(socket.removals).toEqual([]);
                }
            } finally {
                graceTimers.mockRestore();
            }
        });

        it('only lets the host remove a player', async () => {
            const { alice, bobSession } = await setUpGame();

            const res = await call(alice, 'host:remove-player', { playerId: bobSession.playerId });

            expect(res).toMatchObject({ ok: false, error: 'NOT_HOST' });
        });
    });

    it('serves client config', async () => {
        const res = await fetch(`${url}/api/config`);
        const config = await res.json();
        expect(config).toMatchObject({ demoMode: true });
        // publicUrl is always a resolved join address (PUBLIC_URL or the detected address).
        expect(typeof config.publicUrl).toBe('string');
        expect(config.publicUrl).toMatch(/^https?:\/\//);
        expect(config.lanAddress).toBeUndefined();
    });
});
