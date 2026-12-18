import { DEFAULT_GAME_SETTINGS, GameSettings, RevealedTrack, RoomState } from '@track-arcade/contracts';
import { Shuffle } from './game-mode';
import { Room } from './room';
import { inOrder, playlistOf } from './testing';

const noShuffle: Shuffle = (items) => [...items];

function track(releaseYear: number, name = `Song ${releaseYear}`): RevealedTrack {
    return {
        uri: `spotify:track:${name}`,
        name,
        artists: 'Artist',
        album: 'Album',
        imageUrl: null,
        releaseYear,
    };
}

function makeRoom(years: number[], settings: GameSettings = DEFAULT_GAME_SETTINGS) {
    return new Room('ABCD', { name: 'Mix', imageUrl: null, tracks: years.map((y) => track(y)) }, settings, noShuffle);
}

describe('Room', () => {
    describe('joining', () => {
        it('rejects duplicate nicknames regardless of case and spacing', () => {
            const room = makeRoom([1990]);
            room.addPlayer('Big Dave');
            expect(() => room.addPlayer('  big   dave ')).toThrow(expect.objectContaining({ code: 'NICKNAME_TAKEN' }));
        });

        it('rejects invalid nicknames', () => {
            const room = makeRoom([1990]);
            expect(() => room.addPlayer('')).toThrow(expect.objectContaining({ code: 'INVALID_NICKNAME' }));
        });

        it('gives each player a separate id and secret token', () => {
            const room = makeRoom([1990]);
            const a = room.addPlayer('A');
            expect(a.id).not.toEqual(a.token);
            expect(room.findPlayerByToken(a.token)).toBe(a);
        });
    });

    describe('starting', () => {
        it('needs at least one player', () => {
            const room = makeRoom([1990]);
            expect(() => room.start()).toThrow(expect.objectContaining({ code: 'NO_PLAYERS' }));
        });

        it('starts with the first player, the year 2000 and the first song', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            room.addPlayer('B');
            room.start();
            const state = room.toState();
            expect(state.phase).toBe('guessing');
            expect(state.activePlayerId).toBe(a.id);
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 2000 });
            expect(state.currentTrack?.name).toBe('Song 1990');
            expect(state.turnNumber).toBe(1);
        });

        it('never exposes the release year of the song being guessed', () => {
            const room = makeRoom([1990]);
            room.addPlayer('A');
            room.start();
            expect(JSON.stringify(room.toState())).not.toContain('1990,');
            expect(room.toState().currentTrack).not.toHaveProperty('releaseYear');
            expect(room.toState().lastResult).toBeNull();
        });
    });

    describe('turns', () => {
        it('scores a correct guess, reveals the year and makes it the new comparison year', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();

            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            let state = room.toState();
            expect(state.phase).toBe('reveal');
            expect(state.lastResult).toMatchObject({ playerId: a.id, correct: true, previousYear: 2000 });
            expect(state.lastResult?.track.releaseYear).toBe(1990);
            expect(state.players[0].score).toBe(1);
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1990 });
            expect(state.nextPlayerId).toBe(b.id);

            room.next();
            state = room.toState();
            expect(state.phase).toBe('guessing');
            expect(state.activePlayerId).toBe(b.id);
            expect(state.currentTrack?.name).toBe('Song 2010');
            expect(state.lastResult).toBeNull();
        });

        it('does not score a wrong guess', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'after' });
            expect(room.toState().lastResult?.correct).toBe(false);
            expect(room.toState().players[0].score).toBe(0);
        });

        it('rejects guesses from anyone but the active player', () => {
            const room = makeRoom([1990, 2010]);
            room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();
            expect(() => room.guess(b.id, { mode: 'higher-or-lower', side: 'before' })).toThrow(
                expect.objectContaining({ code: 'NOT_YOUR_TURN' }),
            );
        });

        it('rejects a second guess on the same turn', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            expect(() => room.guess(a.id, { mode: 'higher-or-lower', side: 'before' })).toThrow(
                expect.objectContaining({ code: 'WRONG_PHASE' }),
            );
        });

        it('lets a player join mid-game at the end of the turn order', () => {
            const room = makeRoom([1990, 2010, 2020]);
            const a = room.addPlayer('A');
            room.start();
            const b = room.addPlayer('B');
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            room.next();
            expect(room.toState().activePlayerId).toBe(b.id);
        });
    });

    describe('ending', () => {
        it('ends when a player reaches 10 points', () => {
            const room = makeRoom(Array.from({ length: 12 }, (_, i) => 1980 + i));
            const a = room.addPlayer('A');
            room.start();
            for (let turn = 1; turn <= 10; turn++) {
                room.guess(a.id, { mode: 'higher-or-lower', side: turn === 1 ? 'before' : 'after' });
                if (turn < 10) room.next();
            }
            const state = room.toState();
            expect(state.phase).toBe('ended');
            expect(state.winnerIds).toEqual([a.id]);
            expect(state.lastResult?.correct).toBe(true);
        });

        it('ends when the playlist runs out, with all top scorers winning', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' }); // 1990 < 2000: correct
            room.next();
            room.guess(b.id, { mode: 'higher-or-lower', side: 'after' }); // 2010 > 1990: correct
            room.next();
            const state = room.toState();
            expect(state.phase).toBe('ended');
            expect(state.winnerIds).toEqual([a.id, b.id]);
        });

        it('restarts with reset scores', () => {
            const room = makeRoom([1990]);
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            room.next();
            room.restart();
            const state = room.toState();
            expect(state.phase).toBe('guessing');
            expect(state.players[0].score).toBe(0);
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 2000 });
        });
    });

    describe('players leaving', () => {
        it('passes the turn to the next player when the active player leaves', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();
            room.removePlayer(a.id);
            const state = room.toState();
            expect(state.activePlayerId).toBe(b.id);
            expect(state.currentTrack?.name).toBe('Song 1990');
        });

        it('keeps the right player next when the guesser leaves during reveal', () => {
            const room = makeRoom([1990, 2010, 2020]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.addPlayer('C');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            room.removePlayer(a.id);
            expect(room.toState().nextPlayerId).toBe(b.id);
            room.next();
            expect(room.toState().activePlayerId).toBe(b.id);
        });

        it('keeps the active player when someone earlier in the order leaves', () => {
            const room = makeRoom([1990, 2010, 2020]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.addPlayer('C');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            room.next();
            room.removePlayer(a.id);
            expect(room.toState().activePlayerId).toBe(b.id);
        });

        it('makes the player after them next when the next player leaves during reveal', () => {
            const room = makeRoom([1990, 2010, 2020]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            const c = room.addPlayer('C');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });

            room.removePlayer(b.id);

            expect(room.toState().nextPlayerId).toBe(c.id);
            room.next();
            expect(room.toState().activePlayerId).toBe(c.id);
        });

        it('takes a winner who leaves on game over out of the winners', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            room.next();
            room.guess(b.id, { mode: 'higher-or-lower', side: 'after' });
            room.next();

            room.removePlayer(a.id);

            expect(room.toState()).toMatchObject({ phase: 'ended', winnerIds: [b.id] });
        });

        it('ends the game without a winner when the only player leaves during reveal', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });

            room.removePlayer(a.id);

            expect(room.toState()).toMatchObject({ phase: 'ended', winnerIds: [] });
        });

        it('ends the game without a winner when everyone leaves', () => {
            const room = makeRoom([1990]);
            const a = room.addPlayer('A');
            room.start();
            room.removePlayer(a.id);
            expect(room.toState()).toMatchObject({ phase: 'ended', winnerIds: [] });
        });
    });

    describe('game settings', () => {
        it('uses the default settings when none are given', () => {
            const room = new Room('ABCD', { name: 'Mix', imageUrl: null, tracks: [track(1990)] });

            const state = room.toState();

            expect(state.settings).toEqual({ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 });
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 2000 });
        });

        it('shows the starting year it was created with as the comparison year in the lobby', () => {
            const room = makeRoom([1990], { mode: 'higher-or-lower', targetScore: 5, startingYear: 1995 });

            const state = room.toState();

            expect(state.settings).toEqual({ mode: 'higher-or-lower', targetScore: 5, startingYear: 1995 });
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1995 });
        });

        it("keeps only the two settings fields and not the caller's object", () => {
            const given = { mode: 'higher-or-lower' as const, targetScore: 5, startingYear: 1995, extra: 'x' };
            const room = makeRoom([1990], given);
            const changed = { mode: 'higher-or-lower' as const, targetScore: 7, startingYear: 1985, other: true };

            given.targetScore = 9;
            room.changeSettings(changed);
            changed.startingYear = 1960;

            expect(room.toState().settings).toStrictEqual({
                mode: 'higher-or-lower',
                targetScore: 7,
                startingYear: 1985,
            });
            expect(room.settings).toStrictEqual({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 });
        });

        it('copies the settings it was created with', () => {
            const given = { mode: 'higher-or-lower' as const, targetScore: 5, startingYear: 1995, extra: 'x' };
            const room = makeRoom([1990], given);

            given.targetScore = 9;

            expect(room.toState().settings).toStrictEqual({
                mode: 'higher-or-lower',
                targetScore: 5,
                startingYear: 1995,
            });
        });

        it('updates the settings and the comparison year in the lobby', () => {
            const room = makeRoom([1990]);

            room.changeSettings({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 });

            const state = room.toState();
            expect(state.settings).toEqual({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 });
            expect(state.game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1985 });
        });

        it('judges the first guess against the starting year changed in the lobby', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            room.changeSettings({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 });
            room.start();
            expect(room.toState().game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1985 });

            room.guess(a.id, { mode: 'higher-or-lower', side: 'after' });

            expect(room.toState().lastResult).toMatchObject({ correct: true, previousYear: 1985 });
        });

        it('ends the game at the first correct guess with a target score of 1', () => {
            const room = makeRoom([1990, 2010], { mode: 'higher-or-lower', targetScore: 1, startingYear: 2000 });
            const a = room.addPlayer('A');
            room.addPlayer('B');
            room.start();

            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });

            expect(room.toState()).toMatchObject({ phase: 'ended', winnerIds: [a.id] });
        });

        it('does not end the game below the target score', () => {
            const room = makeRoom([1990, 2010, 2020], { mode: 'higher-or-lower', targetScore: 2, startingYear: 2000 });
            const a = room.addPlayer('A');
            room.start();

            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });

            expect(room.toState().phase).toBe('reveal');
            room.next();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'after' });
            expect(room.toState()).toMatchObject({ phase: 'ended', winnerIds: [a.id] });
        });

        it('refuses a change while guessing and keeps the settings', () => {
            const room = makeRoom([1990, 2010]);
            room.addPlayer('A');
            room.start();

            expect(() => room.changeSettings({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 })).toThrow(
                expect.objectContaining({ code: 'WRONG_PHASE' }),
            );

            expect(room.toState()).toMatchObject({
                settings: DEFAULT_GAME_SETTINGS,
                game: { mode: 'higher-or-lower', comparisonYear: 2000 },
            });
        });

        it('refuses a change during reveal and keeps the settings', () => {
            const room = makeRoom([1990, 2010]);
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });

            expect(() => room.changeSettings({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 })).toThrow(
                expect.objectContaining({ code: 'WRONG_PHASE' }),
            );

            expect(room.toState()).toMatchObject({
                settings: DEFAULT_GAME_SETTINGS,
                game: { mode: 'higher-or-lower', comparisonYear: 1990 },
            });
        });

        it('keeps the result on game over and uses the new settings on restart', () => {
            const room = makeRoom([1990, 1960, 1950, 1940], {
                mode: 'higher-or-lower',
                targetScore: 1,
                startingYear: 2000,
            });
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            const before = room.toState();

            room.changeSettings({ mode: 'higher-or-lower', targetScore: 3, startingYear: 1970 });

            const after = room.toState();
            expect(after.settings).toEqual({ mode: 'higher-or-lower', targetScore: 3, startingYear: 1970 });
            expect(after).toEqual({
                ...before,
                settings: { mode: 'higher-or-lower', targetScore: 3, startingYear: 1970 },
            });

            room.restart();
            expect(room.toState()).toMatchObject({
                phase: 'guessing',
                game: { mode: 'higher-or-lower', comparisonYear: 1970 },
            });
            room.guess(a.id, { mode: 'higher-or-lower', side: 'after' }); // 1990 > 1970
            room.next();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' }); // 1960 < 1990
            expect(room.toState().phase).toBe('reveal');
            room.next();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' }); // 1950 < 1960
            expect(room.toState()).toMatchObject({ phase: 'ended', winnerIds: [a.id] });
        });
    });

    describe('game modes', () => {
        it('creates a Timeline room with a row of just its starting song from the playlist', () => {
            const playlist = playlistOf([1979, 1985, 1991]);

            const room = new Room('ABCD', playlist, { mode: 'timeline', targetScore: 5 }, rotating());

            const state = room.toState();
            expect(state.settings).toStrictEqual({ mode: 'timeline', targetScore: 5 });
            expect(state.game.mode).toBe('timeline');
            if (state.game.mode !== 'timeline') return;
            expect(playlist.tracks).toContainEqual(state.game.startingSong);
            expect(state.game.row).toEqual([state.game.startingSong]);
        });

        it('refuses to create a Timeline room with a 1-song playlist', () => {
            expect(() => new Room('ABCD', playlistOf([1990]), { mode: 'timeline', targetScore: 10 }, inOrder)).toThrow(
                expect.objectContaining({ code: 'PLAYLIST_TOO_SHORT' }),
            );
        });

        it('plays Higher or Lower with a 1-song playlist', () => {
            const room = new Room('ABCD', playlistOf([1990]), DEFAULT_GAME_SETTINGS, inOrder);
            const a = room.addPlayer('A');
            room.start();

            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });

            expect(room.toState()).toMatchObject({ phase: 'reveal', lastResult: { correct: true } });
        });

        it('switches a Higher or Lower lobby to Timeline', () => {
            const playlist = playlistOf([1979, 1985]);
            const room = new Room('ABCD', playlist, DEFAULT_GAME_SETTINGS, inOrder);

            room.changeSettings({ mode: 'timeline', targetScore: 10 });

            const state = room.toState();
            const startingSong = playlist.tracks[0];
            expect(state.settings).toStrictEqual({ mode: 'timeline', targetScore: 10 });
            expect(state.game).toEqual({ mode: 'timeline', startingSong, row: [startingSong] });
        });

        it('keeps the starting song when only the target score changes in a Timeline lobby', () => {
            const room = new Room(
                'ABCD',
                playlistOf([1979, 1985, 1991, 1999]),
                { mode: 'timeline', targetScore: 10 },
                rotating(),
            );
            const before = room.toState().game;

            room.changeSettings({ mode: 'timeline', targetScore: 3 });

            expect(room.toState().settings).toStrictEqual({ mode: 'timeline', targetScore: 3 });
            expect(room.toState().game).toEqual(before);
        });

        it('switches a Timeline lobby to Higher or Lower at its starting year', () => {
            const room = new Room('ABCD', playlistOf([1979, 1985]), { mode: 'timeline', targetScore: 10 }, inOrder);

            room.changeSettings({ mode: 'higher-or-lower', targetScore: 10, startingYear: 1995 });

            expect(room.toState().game).toEqual({ mode: 'higher-or-lower', comparisonYear: 1995 });
        });

        it('draws a new starting song when the lobby switches away from Timeline and back', () => {
            const room = new Room(
                'ABCD',
                playlistOf([1979, 1985, 1991, 1999]),
                { mode: 'timeline', targetScore: 10 },
                rotating(),
            );
            const before = startingSongOf(room);

            room.changeSettings(DEFAULT_GAME_SETTINGS);
            room.changeSettings({ mode: 'timeline', targetScore: 10 });

            expect(startingSongOf(room)).not.toEqual(before);
        });

        it('refuses Timeline in the lobby with a 1-song playlist and changes nothing', () => {
            const room = new Room('ABCD', playlistOf([1990]), DEFAULT_GAME_SETTINGS, inOrder);
            const before = room.toState();

            expect(() => room.changeSettings({ mode: 'timeline', targetScore: 10 })).toThrow(
                expect.objectContaining({ code: 'PLAYLIST_TOO_SHORT' }),
            );

            expect(room.toState()).toEqual(before);
        });

        it('refuses a mode change while guessing and changes nothing', () => {
            const room = new Room('ABCD', playlistOf([1979, 1985]), DEFAULT_GAME_SETTINGS, inOrder);
            room.addPlayer('A');
            room.start();
            const before = room.toState();

            expect(() => room.changeSettings({ mode: 'timeline', targetScore: 10 })).toThrow(
                expect.objectContaining({ code: 'WRONG_PHASE' }),
            );

            expect(room.toState()).toEqual(before);
        });

        it('refuses a mode change during reveal and changes nothing', () => {
            const room = new Room('ABCD', playlistOf([1979, 1985]), { mode: 'timeline', targetScore: 10 }, inOrder);
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'timeline', gap: 1 });
            const before = room.toState();

            expect(() => room.changeSettings(DEFAULT_GAME_SETTINGS)).toThrow(
                expect.objectContaining({ code: 'WRONG_PHASE' }),
            );

            expect(room.toState()).toEqual(before);
        });

        it('keeps the last game on game over when the mode changes, and restarts as Timeline', () => {
            const room = new Room(
                'ABCD',
                playlistOf([1990, 1979, 1985]),
                { ...DEFAULT_GAME_SETTINGS, targetScore: 1 },
                inOrder,
            );
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            const before = room.toState();

            room.changeSettings({ mode: 'timeline', targetScore: 2 });

            expect(room.toState()).toEqual({ ...before, settings: { mode: 'timeline', targetScore: 2 } });

            room.restart();

            const state = room.toState();
            expect(state).toMatchObject({ phase: 'guessing', players: [{ score: 0 }], winnerIds: [] });
            expect(state.game.mode).toBe('timeline');
            if (state.game.mode !== 'timeline') return;
            expect(state.game.row).toEqual([state.game.startingSong]);
        });

        it('refuses Timeline on game over with a 1-song playlist and changes nothing', () => {
            const room = new Room('ABCD', playlistOf([1990]), DEFAULT_GAME_SETTINGS, inOrder);
            const a = room.addPlayer('A');
            room.start();
            room.guess(a.id, { mode: 'higher-or-lower', side: 'before' });
            room.next();
            const before = room.toState();

            expect(() => room.changeSettings({ mode: 'timeline', targetScore: 10 })).toThrow(
                expect.objectContaining({ code: 'PLAYLIST_TOO_SHORT' }),
            );

            expect(room.toState()).toEqual(before);
        });

        it('refuses a Timeline guess in a Higher or Lower game and changes nothing', () => {
            const room = new Room('ABCD', playlistOf([1979, 1985]), DEFAULT_GAME_SETTINGS, inOrder);
            const a = room.addPlayer('A');
            room.start();
            const before = room.toState();

            expect(() => room.guess(a.id, { mode: 'timeline', gap: 0 })).toThrow(
                expect.objectContaining({ code: 'INVALID_INPUT' }),
            );

            expect(room.toState()).toEqual(before);
        });
    });

    describe('Timeline', () => {
        function timelineRoom(years: number[], targetScore = 10, shuffle: Shuffle = inOrder): Room {
            return new Room('ABCD', playlistOf(years), { mode: 'timeline', targetScore }, shuffle);
        }

        it('never plays the starting song as a turn, nor any song twice', () => {
            const room = timelineRoom([1979, 1985, 1991, 1999], 10, rotating());
            const a = room.addPlayer('A');
            const startingSong = startingSongOf(room);
            room.start();
            const played: string[] = [];

            while (room.phase !== 'ended') {
                played.push(room.toState().currentTrack?.uri ?? '');
                room.guess(a.id, { mode: 'timeline', gap: 0 });
                room.next();
            }

            expect(played).toHaveLength(3);
            expect(new Set(played).size).toBe(3);
            expect(played).not.toContain(startingSong.uri);
        });

        it('keeps the starting song drawn in the lobby for the game', () => {
            const room = timelineRoom([1979, 1985, 1991, 1999], 10, rotating());
            room.addPlayer('A');
            const startingSong = startingSongOf(room);

            room.start();

            expect(room.toState().game).toEqual({ mode: 'timeline', startingSong, row: [startingSong] });
        });

        it('ends after 3 turns with 4 songs, with the highest score winning', () => {
            const room = timelineRoom([1985, 1991, 1979, 1999]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();

            room.guess(a.id, { mode: 'timeline', gap: 1 }); // 1991 after 1985: correct
            room.next();
            room.guess(b.id, { mode: 'timeline', gap: 2 }); // 1979 after 1991: wrong
            room.next();
            room.guess(a.id, { mode: 'timeline', gap: 3 }); // 1999 after 1991: correct
            room.next();

            const state = room.toState();
            expect(state.phase).toBe('ended');
            expect(state.turnNumber).toBe(3);
            expect(state.players.map((p) => p.score)).toEqual([2, 0]);
            expect(state.winnerIds).toEqual([a.id]);
        });

        it('scores a correct placement and adds the song to the row', () => {
            const room = timelineRoom([1985, 1991, 1979]);
            const a = room.addPlayer('A');
            room.start();

            room.guess(a.id, { mode: 'timeline', gap: 1 });

            const state = room.toState();
            expect(state.phase).toBe('reveal');
            expect(state.players[0].score).toBe(1);
            expect(state.lastResult).toMatchObject({ mode: 'timeline', playerId: a.id, correct: true, index: 1 });
            expect(rowYears(state)).toEqual([1985, 1991]);
        });

        it('scores nothing for a wrong placement and still adds the song to the row', () => {
            const room = timelineRoom([1985, 1991, 1979]);
            const a = room.addPlayer('A');
            room.start();

            room.guess(a.id, { mode: 'timeline', gap: 0 });

            const state = room.toState();
            expect(state.players[0].score).toBe(0);
            expect(state.lastResult).toMatchObject({ correct: false, index: 1, guess: { mode: 'timeline', gap: 0 } });
            expect(rowYears(state)).toEqual([1985, 1991]);
        });

        it('ends with target score 2 at the second correct placement, with that song in the row', () => {
            const room = timelineRoom([1985, 1991, 1979, 1999], 2);
            const a = room.addPlayer('A');
            room.start();

            room.guess(a.id, { mode: 'timeline', gap: 1 });
            room.next();
            room.guess(a.id, { mode: 'timeline', gap: 0 });

            const state = room.toState();
            expect(state).toMatchObject({ phase: 'ended', winnerIds: [a.id] });
            expect(rowYears(state)).toEqual([1979, 1985, 1991]);
        });

        it('gives the next player the same song and row when the active player leaves', () => {
            const room = timelineRoom([1985, 1991, 1979]);
            const a = room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();
            room.guess(a.id, { mode: 'timeline', gap: 1 });
            room.next();
            const before = room.toState();

            room.removePlayer(b.id);

            const state = room.toState();
            expect(state.activePlayerId).toBe(a.id);
            expect(state.currentTrack).toEqual(before.currentTrack);
            expect(state.game).toEqual(before.game);
        });

        it('restarts with a new starting song, a row of one song and every score at 0', () => {
            const room = timelineRoom([1979, 1985, 1991, 1999], 1, rotating());
            const a = room.addPlayer('A');
            room.start();
            const firstStartingSong = startingSongOf(room);
            playToTheEnd(room, a.id);

            room.restart();

            const state = room.toState();
            expect(state).toMatchObject({
                phase: 'guessing',
                players: [{ score: 0 }],
                lastResult: null,
                winnerIds: [],
            });
            const startingSong = startingSongOf(room);
            expect(startingSong).not.toEqual(firstStartingSong);
            expect(state.game).toEqual({ mode: 'timeline', startingSong, row: [startingSong] });
            expect(state.currentTrack?.uri).not.toBe(startingSong.uri);
        });

        it('never shows the year of the current song while guessing', () => {
            const room = timelineRoom([1985, 1991]);
            room.addPlayer('A');
            room.start();

            const state = room.toState();

            expect(state.currentTrack).not.toHaveProperty('releaseYear');
            expect(JSON.stringify(state)).not.toContain('1991');
            expect(rowYears(state)).toEqual([1985]);
        });

        it('refuses a Higher or Lower guess and an out-of-range gap, and changes nothing', () => {
            const room = timelineRoom([1985, 1991]);
            const a = room.addPlayer('A');
            room.start();
            const before = room.toState();

            expect(() => room.guess(a.id, { mode: 'higher-or-lower', side: 'before' })).toThrow(
                expect.objectContaining({ code: 'INVALID_INPUT' }),
            );
            expect(() => room.guess(a.id, { mode: 'timeline', gap: 2 })).toThrow(
                expect.objectContaining({ code: 'INVALID_INPUT' }),
            );

            expect(room.toState()).toEqual(before);
        });

        it('checks the turn before the guess', () => {
            const room = timelineRoom([1985, 1991]);
            room.addPlayer('A');
            const b = room.addPlayer('B');
            room.start();

            expect(() => room.guess(b.id, { mode: 'timeline', gap: 99 })).toThrow(
                expect.objectContaining({ code: 'NOT_YOUR_TURN' }),
            );
        });
    });
});

/** A shuffle that rotates the items one step further on each call, so every draw differs from the last. */
function rotating(): Shuffle {
    let calls = 0;
    return (items) => {
        calls += 1;
        const k = items.length === 0 ? 0 : calls % items.length;
        return [...items.slice(k), ...items.slice(0, k)];
    };
}

/** Places every song at gap 0 until the game ends. */
function playToTheEnd(room: Room, playerId: string): void {
    while (room.phase !== 'ended') {
        if (room.phase === 'reveal') {
            room.next();
        } else {
            room.guess(playerId, { mode: 'timeline', gap: 0 });
        }
    }
}

function startingSongOf(room: Room): RevealedTrack {
    const game = room.toState().game;
    if (game.mode !== 'timeline') throw new Error('Not a Timeline room.');
    return game.startingSong;
}

function rowYears(state: RoomState): number[] {
    return state.game.mode === 'timeline' ? state.game.row.map((song) => song.releaseYear) : [];
}
