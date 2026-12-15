import { INestApplication } from '@nestjs/common';
import { Ack, ClientToServerEvents, RoomState, ServerToClientEvents } from '@track-arcade/contracts';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { loadConfig } from '../config/app-config';
import { createApp } from '../main';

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

    async function connect(): Promise<Client & { states: RoomState[] }> {
        const socket = io(url, { transports: ['websocket'], forceNew: true }) as Client & { states: RoomState[] };
        socket.states = [];
        socket.on('room:state', (state) => socket.states.push(state));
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

    async function setUpGame() {
        const host = await connect();
        const created = await call<{ code: string; hostToken: string }>(host, 'host:create', {
            playlistId: 'demo',
            accessToken: 'unused',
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

        expect(await call(alice, 'player:guess', { guess: 'before' })).toMatchObject({ ok: true });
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
            guess: 'before',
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
        await call(alice, 'player:guess', { guess: 'after' });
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
