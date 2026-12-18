import { RoomState } from '@track-arcade/contracts';
import { act, render, screen, within } from '@testing-library/react';
import { revealedTrack, roomStateFixture, timelineGame } from '../../../test/room-state';
import { TimelineStage } from './TimelineStage';

const guessing = roomStateFixture({
    phase: 'guessing',
    players: [
        { id: 'a', nickname: 'Sam', score: 0, connected: true },
        { id: 'b', nickname: 'Lea', score: 0, connected: true },
    ],
    settings: { mode: 'timeline', targetScore: 10 },
    game: timelineGame([1985, 1991]),
    turnNumber: 2,
    activePlayerId: 'b',
    currentTrack: { uri: 'spotify:track:x', name: 'Mystery', artists: 'Artist', album: 'Album', imageUrl: null },
});

/** Lea placed a 1979 song at `gap` of [1985, 1991]; it now sits at index 0 of the row. */
function reveal(gap: number): RoomState {
    return {
        ...guessing,
        phase: 'reveal',
        activePlayerId: null,
        nextPlayerId: 'a',
        game: timelineGame([1979, 1985, 1991]),
        lastResult: {
            mode: 'timeline',
            playerId: 'b',
            guess: { mode: 'timeline', gap },
            correct: gap === 0,
            index: 0,
            track: revealedTrack(1979),
        },
    };
}

function renderStage(state: RoomState) {
    return render(
        <TimelineStage state={state} nameOf={(id) => state.players.find((p) => p.id === id)?.nickname ?? '…'} />,
    );
}

/** The row as shown: each song's year, and 'gap' for the marked gap. */
function shownRow(): string[] {
    return within(screen.getByRole('list', { name: 'Row' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent?.match(/^\d{4}/)?.[0] ?? 'gap');
}

function preferReducedMotion(matches: boolean) {
    window.matchMedia = jest.fn().mockReturnValue({ matches }) as unknown as typeof window.matchMedia;
}

describe('TimelineStage', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        preferReducedMotion(false);
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('showsWhoseTurnItIsTheRowAndTheSongWithItsYearHidden', () => {
        renderStage(guessing);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Lea, your turn');
        expect(shownRow()).toEqual(['1985', '1991']);
        expect(screen.getByText('Mystery')).toBeTruthy();
        expect(screen.getByText('?')).toBeTruthy();
    });

    it('titlesTheRevealWithWhoPlacedTheSong', () => {
        renderStage(reveal(0));

        expect(screen.getByRole('heading', { name: 'Lea placed the song' })).toBeTruthy();
    });

    it('showsAWrongPlacementAtTheChosenGapWithItsYearThenAtItsFinalPlace', () => {
        renderStage(reveal(1));

        expect(shownRow()).toEqual(['1985', '1979', '1991']);

        act(() => {
            jest.runAllTimers();
        });

        expect(shownRow()).toEqual(['1979', '1985', '1991']);
    });

    it('keepsTheSettleTimeWhenANewStateOfTheSameTurnArrivesDuringTheHold', () => {
        const { rerender } = renderStage(reveal(1));

        act(() => {
            jest.advanceTimersByTime(1000);
        });
        const sameTurn = { ...reveal(1), players: reveal(1).players.map((p) => ({ ...p, connected: false })) };
        rerender(<TimelineStage state={sameTurn} nameOf={() => 'Lea'} />);
        act(() => {
            jest.advanceTimersByTime(500);
        });

        expect(shownRow()).toEqual(['1979', '1985', '1991']);
    });

    it('keepsACorrectPlacementAtTheChosenGap', () => {
        renderStage(reveal(0));

        expect(shownRow()).toEqual(['1979', '1985', '1991']);

        act(() => {
            jest.runAllTimers();
        });

        expect(shownRow()).toEqual(['1979', '1985', '1991']);
    });

    it('showsTheFinalPlaceAtOnceWithTheChosenGapMarkedWhenMotionIsReduced', () => {
        preferReducedMotion(true);

        renderStage(reveal(1));

        expect(shownRow()).toEqual(['1979', '1985', 'gap', '1991']);
        expect(screen.getByText('Chosen gap')).toBeTruthy();
    });

    it('marksTheChosenGapOfACorrectPlacementWhenMotionIsReduced', () => {
        preferReducedMotion(true);

        renderStage(reveal(0));

        expect(shownRow()).toEqual(['gap', '1979', '1985', '1991']);
    });
});
