import { DEFAULT_GAME_SETTINGS, GameSettings, RevealedTrack } from '@track-arcade/contracts';
import { Shuffle } from './game-mode';
import { Room } from './room';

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
});
