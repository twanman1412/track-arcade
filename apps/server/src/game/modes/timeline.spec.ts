import { Guess, RevealedTrack, TimelineResult, TimelineState } from '@track-arcade/contracts';
import { GameMode, Shuffle } from '../game-mode';
import { inOrder, playlistOf, startOf, trackOf } from '../testing';
import { TimelineMode } from './timeline';

/** A shuffle that reverses the order. */
const reversed: Shuffle = (items) => [...items].reverse();

function stateOf(mode: GameMode): TimelineState {
    const state = mode.toState();
    if (state.mode !== 'timeline') throw new Error(`expected a Timeline state, got ${state.mode}`);

    return state;
}

function yearsOf(row: RevealedTrack[]): number[] {
    return row.map((track) => track.releaseYear);
}

function place(gap: number): Guess {
    return { mode: 'timeline', gap };
}

/** A started game whose Row holds the given years, in release order, built by correct placements. */
function gameWithRow(years: number[]): GameMode {
    const mode = new TimelineMode();
    mode.begin(startOf(playlistOf([years[0], 2050])), inOrder);

    years.slice(1).forEach((year, i) => mode.judge('p1', place(i + 1), trackOf(year)));

    return mode;
}

function judgeTimeline(mode: GameMode, gap: number, track: RevealedTrack): TimelineResult {
    const result = mode.judge('p1', place(gap), track);
    if (result.mode !== 'timeline') throw new Error(`expected a Timeline result, got ${result.mode}`);

    return result;
}

describe('TimelineMode', () => {
    it('is the timeline mode', () => {
        expect(new TimelineMode().mode).toBe('timeline');
    });

    describe('lobby', () => {
        it.each([[[]], [[1985]]])('rejects a playlist of %j as too short', (years) => {
            const mode = new TimelineMode();

            expect(() => mode.lobby(startOf(playlistOf(years)))).toThrow(
                expect.objectContaining({ code: 'PLAYLIST_TOO_SHORT' }),
            );
        });

        it('draws the first shuffled song as the starting song, alone in the row', () => {
            const mode = new TimelineMode();
            const playlist = playlistOf([1985, 1991, 1979]);

            mode.lobby(startOf(playlist));

            const state = stateOf(mode);
            expect(state.mode).toBe('timeline');
            expect(state.row[0]).toEqual(playlist.tracks[2]);
            expect(state.row).toEqual([playlist.tracks[2]]);
        });

        it('accepts a playlist of exactly 2 songs', () => {
            const mode = new TimelineMode();
            const playlist = playlistOf([1985, 1991]);

            mode.lobby(startOf(playlist));

            expect(stateOf(mode).row[0]).toEqual(playlist.tracks[0]);
        });

        it('keeps the starting song when called again', () => {
            const mode = new TimelineMode();
            const playlist = playlistOf([1985, 1991, 1979]);
            mode.lobby(startOf(playlist));

            mode.lobby(startOf(playlist));

            expect(stateOf(mode).row[0]).toEqual(playlist.tracks[0]);
            expect(stateOf(mode).row).toEqual([playlist.tracks[0]]);
        });
    });

    describe('begin', () => {
        it.each([[[]], [[1985]]])('rejects a playlist of %j as too short', (years) => {
            const mode = new TimelineMode();

            expect(() => mode.begin(startOf(playlistOf(years)), inOrder)).toThrow(
                expect.objectContaining({ code: 'PLAYLIST_TOO_SHORT' }),
            );
        });

        it('keeps the starting song drawn in the lobby and leaves it out of the deck', () => {
            const mode = new TimelineMode();
            const playlist = playlistOf([1985, 1991, 1979]);
            mode.lobby(startOf(playlist));

            const deck = mode.begin(startOf(playlist), reversed);

            expect(stateOf(mode).row[0]).toEqual(playlist.tracks[0]);
            expect(stateOf(mode).row).toEqual([playlist.tracks[0]]);
            expect(deck).toEqual([playlist.tracks[2], playlist.tracks[1]]);
        });

        it('draws a starting song when the lobby never ran, and leaves it out of the deck', () => {
            const mode = new TimelineMode();
            const playlist = playlistOf([1985, 1991, 1979]);

            const deck = mode.begin(startOf(playlist), reversed);

            expect(stateOf(mode).row[0]).toEqual(playlist.tracks[2]);
            expect(stateOf(mode).row).toEqual([playlist.tracks[2]]);
            expect(deck).toHaveLength(2);
            expect(deck).not.toContainEqual(playlist.tracks[2]);
        });

        it('keeps a duplicate of the starting song in the deck', () => {
            const mode = new TimelineMode();
            const song = trackOf(1985);
            const playlist = { name: 'Doubles', imageUrl: null, tracks: [song, { ...song }, trackOf(1991)] };

            const deck = mode.begin(startOf(playlist), inOrder);

            expect(deck).toEqual([song, trackOf(1991)]);
        });

        it('resets the row to just the starting song', () => {
            const mode = new TimelineMode();
            const playlist = playlistOf([1985, 1991, 1979]);
            mode.begin(startOf(playlist), inOrder);
            mode.judge('p1', place(1), playlist.tracks[1]);

            mode.begin(startOf(playlist), inOrder);

            expect(stateOf(mode).row).toEqual([playlist.tracks[0]]);
        });
    });

    describe('judge', () => {
        it('scores a correct placement after the only song and inserts it there', () => {
            const mode = gameWithRow([1985]);
            const song = trackOf(1991);

            const result = judgeTimeline(mode, 1, song);

            expect(result).toEqual({
                mode: 'timeline',
                playerId: 'p1',
                correct: true,
                track: song,
                guess: place(1),
                index: 1,
            });
            expect(yearsOf(stateOf(mode).row)).toEqual([1985, 1991]);
        });

        it('rejects a wrong placement but still inserts the song at its correct place', () => {
            const mode = gameWithRow([1985]);

            const result = judgeTimeline(mode, 0, trackOf(1991));

            expect(result.correct).toBe(false);
            expect(result.index).toBe(1);
            expect(result.guess.gap).toBe(0);
            expect(yearsOf(stateOf(mode).row)).toEqual([1985, 1991]);
        });

        it.each([
            [0, false, 1],
            [1, true, 1],
            [2, true, 2],
            [3, false, 2],
        ])('places 1985 in 1979, 1985, 1991 at gap %i: correct %s, index %i', (gap, correct, index) => {
            const mode = gameWithRow([1979, 1985, 1991]);

            const result = judgeTimeline(mode, gap, trackOf(1985, 'New 1985'));

            expect(result.correct).toBe(correct);
            expect(result.index).toBe(index);
            expect(stateOf(mode).row[index].name).toBe('New 1985');
            expect(yearsOf(stateOf(mode).row)).toEqual([1979, 1985, 1985, 1991]);
        });

        it('moves a wrong placement to the front when the song is older than the row', () => {
            const mode = gameWithRow([1985, 1991]);

            const result = judgeTimeline(mode, 1, trackOf(1979));

            expect(result.correct).toBe(false);
            expect(result.index).toBe(0);
            expect(yearsOf(stateOf(mode).row)).toEqual([1979, 1985, 1991]);
        });

        it.each([0, 1])('accepts a song from the same year as the only song at gap %i', (gap) => {
            const mode = gameWithRow([1985]);

            const result = judgeTimeline(mode, gap, trackOf(1985, 'New 1985'));

            expect(result.correct).toBe(true);
            expect(result.index).toBe(gap);
        });

        it.each<[string, unknown]>([
            ['gap -1', place(-1)],
            ['gap row.length + 1', place(3)],
            ['gap 1.5', place(1.5)],
            ['gap NaN', place(Number.NaN)],
            ['gap "1"', { mode: 'timeline', gap: '1' }],
            ['a missing gap', { mode: 'timeline' }],
            ['a Higher or Lower guess', { mode: 'higher-or-lower', side: 'before' }],
        ])('rejects %s without changing the row', (_, guess) => {
            const mode = gameWithRow([1985, 1991]);
            const before = mode.toState();

            expect(() => mode.judge('p1', guess as Guess, trackOf(1988))).toThrow(
                expect.objectContaining({ code: 'INVALID_INPUT' }),
            );
            expect(mode.toState()).toEqual(before);
        });
    });

    describe('toState', () => {
        it('returns copies that do not change the game', () => {
            const mode = gameWithRow([1985]);
            const state = stateOf(mode);

            state.row.push(trackOf(1991));
            state.row[0].releaseYear = 1900;

            expect(yearsOf(stateOf(mode).row)).toEqual([1985]);
            expect(stateOf(mode).row[0].releaseYear).toBe(1985);
        });

        it('does not contain the deck songs before they are judged', () => {
            const mode = new TimelineMode();
            const playlist = playlistOf([1985, 1991, 1979]);

            const deck = mode.begin(startOf(playlist), inOrder);

            expect(stateOf(mode).row).not.toContainEqual(deck[0]);
        });
    });
});
