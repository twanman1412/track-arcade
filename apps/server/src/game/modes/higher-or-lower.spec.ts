import { Guess, HigherOrLowerSettings } from '@track-arcade/contracts';
import { GameError, GameMode, Shuffle } from '../game-mode';
import { inOrder, playlistOf, startOf } from '../testing';
import { HigherOrLowerMode } from './higher-or-lower';

const SETTINGS: HigherOrLowerSettings = { mode: 'higher-or-lower', targetScore: 10 };

const reversed: Shuffle = (items) => [...items].reverse();

function newGame(settings: HigherOrLowerSettings = SETTINGS): GameMode {
    return new HigherOrLowerMode(settings);
}

function errorCodeOf(action: () => unknown): string | null {
    try {
        action();
    } catch (error) {
        if (error instanceof GameError) return error.code;
        throw error;
    }
    return null;
}

describe('HigherOrLowerMode', () => {
    it('isTheHigherOrLowerMode', () => {
        expect(newGame().mode).toBe('higher-or-lower');
    });

    describe('lobby', () => {
        it('showsTheStartingYearAsTheComparisonYear', () => {
            const game = newGame();

            game.lobby(startOf(playlistOf([1990, 2010])));

            expect(game.toState()).toEqual({ mode: 'higher-or-lower', comparisonYear: 1985 });
        });

        it('acceptsAPlaylistOfOneSong', () => {
            const game = newGame();

            expect(errorCodeOf(() => game.lobby(startOf(playlistOf([1990]))))).toBeNull();
        });
    });

    describe('begin', () => {
        it('returnsThePlaylistsSongsInShuffledOrder', () => {
            const playlist = playlistOf([1990, 2005, 2010]);

            const tracks = newGame().begin(startOf(playlist), reversed);

            expect(tracks).toEqual([...playlist.tracks].reverse());
        });

        it('leavesThePlaylistUnchanged', () => {
            const playlist = playlistOf([1990, 2005, 2010]);
            const before = [...playlist.tracks];

            newGame().begin(startOf(playlist), reversed);

            expect(playlist.tracks).toEqual(before);
        });

        it('startsAtTheStartingYear', () => {
            const game = newGame();

            game.begin(startOf(playlistOf([1990])), inOrder);

            expect(game.toState()).toEqual({ mode: 'higher-or-lower', comparisonYear: 1995 });
        });

        it('resetsTheComparisonYearForANewGame', () => {
            const game = newGame();
            const [track] = game.begin(startOf(playlistOf([1980])), inOrder);
            game.judge('p1', { mode: 'higher-or-lower', side: 'before' }, track);

            game.begin(startOf(playlistOf([1980])), inOrder);

            expect(game.toState()).toEqual({ mode: 'higher-or-lower', comparisonYear: 2000 });
        });

        it('acceptsAPlaylistOfOneSong', () => {
            expect(newGame().begin(startOf(playlistOf([1990])), inOrder)).toHaveLength(1);
        });
    });

    describe('judge', () => {
        it.each([
            ['before', 1990, true],
            ['before', 2010, false],
            ['after', 2010, true],
            ['after', 1990, false],
            ['before', 2000, true],
            ['after', 2000, true],
        ] as const)('scoresGuess %s on a song from %i as correct=%s', (side, year, correct) => {
            const game = newGame();
            const [track] = game.begin(startOf(playlistOf([year])), inOrder);

            const result = game.judge('p1', { mode: 'higher-or-lower', side }, track);

            expect(result.correct).toBe(correct);
        });

        it('returnsTheResultAgainstThePreviousComparisonYear', () => {
            const game = newGame();
            const [track] = game.begin(startOf(playlistOf([1990])), inOrder);

            const result = game.judge('p1', { mode: 'higher-or-lower', side: 'before' }, track);

            expect(result).toEqual({
                mode: 'higher-or-lower',
                playerId: 'p1',
                guess: { mode: 'higher-or-lower', side: 'before' },
                correct: true,
                previousYear: 2000,
                track,
            });
        });

        it('keepsOnlyTheModeAndSideOfTheGuess', () => {
            const game = newGame();
            const [track] = game.begin(startOf(playlistOf([1990])), inOrder);
            const guess = { mode: 'higher-or-lower', side: 'before', extra: 'x' } as Guess;

            const result = game.judge('p1', guess, track);

            expect(result.guess).toEqual({ mode: 'higher-or-lower', side: 'before' });
        });

        it('movesTheComparisonYearToTheSongsYear', () => {
            const game = newGame();
            const [track] = game.begin(startOf(playlistOf([2010])), inOrder);

            game.judge('p1', { mode: 'higher-or-lower', side: 'before' }, track);

            expect(game.toState()).toEqual({ mode: 'higher-or-lower', comparisonYear: 2010 });
        });

        it('judgesTheNextSongAgainstThePreviousSongsYear', () => {
            const game = newGame();
            const [first, second] = game.begin(startOf(playlistOf([2010, 2005])), inOrder);
            game.judge('p1', { mode: 'higher-or-lower', side: 'after' }, first);

            const result = game.judge('p2', { mode: 'higher-or-lower', side: 'before' }, second);

            expect(result).toMatchObject({ previousYear: 2010, correct: true });
        });

        it.each([
            ['a Timeline guess', { mode: 'timeline', gap: 0 }],
            ['an unknown side', { mode: 'higher-or-lower', side: 'during' }],
            ['a missing side', { mode: 'higher-or-lower' }],
        ])('rejects %s without changing anything', (_name, guess) => {
            const game = newGame();
            const [track] = game.begin(startOf(playlistOf([1990])), inOrder);

            const code = errorCodeOf(() => game.judge('p1', guess as Guess, track));

            expect(code).toBe('INVALID_INPUT');
            expect(game.toState()).toEqual({ mode: 'higher-or-lower', comparisonYear: 2000 });
        });
    });
});
