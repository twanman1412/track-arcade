import { RoomState } from '@track-arcade/contracts';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { revealedTrack, roomStateFixture, timelineGame } from '../../test/room-state';
import { PhoneViewProps } from '../modes/types';
import { Controller } from './Controller';

// The modes' phone views are built and tested in their own folders. Here a small fake stands in for each,
// showing the props the controller hands it and sending a guess for its mode.
jest.mock('../modes/higher-or-lower/HigherOrLowerPhone', () => ({
    HigherOrLowerPhone: (props: PhoneViewProps) => mockPhoneView('Higher or Lower', props),
}));
jest.mock('../modes/timeline/TimelinePhone', () => ({
    TimelinePhone: (props: PhoneViewProps) => mockPhoneView('Timeline', props),
}));

function mockPhoneView(name: string, { state, playerId, nameOf, busy, onGuess }: PhoneViewProps) {
    const guess =
        state.game.mode === 'timeline'
            ? { mode: 'timeline' as const, gap: 0 }
            : { mode: 'higher-or-lower' as const, side: 'before' as const };

    return (
        <div>
            <p>
                {name} phone for {nameOf(playerId)}
            </p>
            <button type="button" disabled={busy} onClick={() => onGuess(guess)}>
                Send guess
            </button>
        </div>
    );
}

const players = [
    { id: 'a', nickname: 'Alice', score: 2, connected: true },
    { id: 'b', nickname: 'Bob', score: 1, connected: true },
];

const guessing = roomStateFixture({
    phase: 'guessing',
    players,
    game: { mode: 'higher-or-lower', comparisonYear: 1994 },
    turnNumber: 3,
    activePlayerId: 'a',
    currentTrack: { uri: 'spotify:track:x', name: 'Song', artists: 'Artist', album: 'Album', imageUrl: null },
});

const reveal: RoomState = {
    ...guessing,
    phase: 'reveal',
    activePlayerId: null,
    nextPlayerId: 'b',
    game: { mode: 'higher-or-lower', comparisonYear: 1987 },
    lastResult: {
        mode: 'higher-or-lower',
        playerId: 'a',
        guess: { mode: 'higher-or-lower', side: 'before' },
        correct: true,
        previousYear: 1994,
        track: revealedTrack(1987, 'Song'),
    },
};

const lobby = roomStateFixture({ players });

const timelineLobby = roomStateFixture({
    players,
    settings: { mode: 'timeline', targetScore: 10 },
    game: timelineGame([1985]),
});

/** A promise the test settles by hand, standing in for a request still on its way. */
function deferred() {
    let resolve!: () => void;
    let reject!: (err: Error) => void;
    const promise = new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
    });

    return { promise, resolve, reject };
}

function renderController(state: RoomState, playerId: string, onGuess = jest.fn().mockResolvedValue(undefined)) {
    const handlers = {
        onGuess,
        onNext: jest.fn().mockResolvedValue(undefined),
        onLeave: jest.fn(),
    };
    const view = render(<Controller state={state} playerId={playerId} {...handlers} />);
    const rerender = (next: RoomState) => view.rerender(<Controller state={next} playerId={playerId} {...handlers} />);

    return { ...handlers, rerender };
}

describe('Controller', () => {
    describe('in the lobby', () => {
        it('shows the Higher or Lower lobby line', () => {
            renderController(
                { ...lobby, settings: { mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 } },
                'a',
            );

            expect(screen.getByText('Higher or Lower · First to 7 points · starts at 1985')).toBeTruthy();
        });

        it('shows the Timeline lobby line', () => {
            renderController(timelineLobby, 'a');

            expect(screen.getByText('Timeline · First to 10 points')).toBeTruthy();
        });

        it('uses the singular for a target of one point', () => {
            renderController(
                { ...lobby, settings: { mode: 'higher-or-lower', targetScore: 1, startingYear: 1995 } },
                'a',
            );

            expect(screen.getByText('Higher or Lower · First to 1 point · starts at 1995')).toBeTruthy();
        });

        it('follows the host when the settings change', () => {
            const { rerender } = renderController(lobby, 'a');

            rerender(timelineLobby);

            expect(screen.getByText('Timeline · First to 10 points')).toBeTruthy();
            expect(screen.queryByText(/Higher or Lower/)).toBeNull();
        });

        it('shows no phone view', () => {
            renderController(lobby, 'a');

            expect(screen.queryByText(/phone for/)).toBeNull();
        });
    });

    describe('during a turn', () => {
        it("shows the game mode's phone view", () => {
            renderController(guessing, 'b');

            expect(screen.getByText('Higher or Lower phone for Bob')).toBeTruthy();
        });

        it("shows Timeline's phone view in a Timeline game", () => {
            renderController(
                { ...guessing, settings: { mode: 'timeline', targetScore: 10 }, game: timelineGame([1985]) },
                'b',
            );

            expect(screen.getByText('Timeline phone for Bob')).toBeTruthy();
        });

        it("shows the mode's phone view at the reveal, with Next song for the next player", () => {
            const { onNext } = renderController(reveal, 'b');

            expect(screen.getByText('Higher or Lower phone for Bob')).toBeTruthy();
            fireEvent.click(screen.getByRole('button', { name: 'Next song' }));
            expect(onNext).toHaveBeenCalled();
        });

        it('tells the other players who moves on at the reveal', () => {
            renderController(reveal, 'a');

            expect(screen.getByText('Waiting for Bob to continue…')).toBeTruthy();
            expect(screen.queryByRole('button', { name: 'Next song' })).toBeNull();
        });

        it('sends the guess from the phone view', () => {
            const { onGuess } = renderController(guessing, 'a');

            fireEvent.click(screen.getByRole('button', { name: 'Send guess' }));

            expect(onGuess).toHaveBeenCalledWith({ mode: 'higher-or-lower', side: 'before' });
        });

        it('keeps the controls busy while the guess is on its way', () => {
            renderController(guessing, 'a', jest.fn().mockReturnValue(deferred().promise));

            fireEvent.click(screen.getByRole('button', { name: 'Send guess' }));

            expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send guess' }).disabled).toBe(true);
        });

        it('shows the error and frees the controls when the guess fails', async () => {
            const request = deferred();
            renderController(guessing, 'a', jest.fn().mockReturnValue(request.promise));
            fireEvent.click(screen.getByRole('button', { name: 'Send guess' }));

            await act(async () => request.reject(new Error('It is not your turn.')));

            expect(screen.getByRole('alert').textContent).toBe('It is not your turn.');
            expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send guess' }).disabled).toBe(false);
        });

        it('frees the controls and clears the error on a new turn', async () => {
            const request = deferred();
            const { rerender } = renderController(guessing, 'a', jest.fn().mockReturnValue(request.promise));
            fireEvent.click(screen.getByRole('button', { name: 'Send guess' }));
            await act(async () => request.reject(new Error('Try again.')));
            fireEvent.click(screen.getByRole('button', { name: 'Send guess' }));

            rerender({ ...guessing, turnNumber: 4 });

            expect(screen.queryByRole('alert')).toBeNull();
            expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send guess' }).disabled).toBe(false);
        });
    });

    describe('at the end', () => {
        it('tells a winner they won', () => {
            renderController({ ...guessing, phase: 'ended', activePlayerId: null, winnerIds: ['a'] }, 'a');

            expect(screen.getByText('You win!')).toBeTruthy();
            expect(screen.queryByText(/phone for/)).toBeNull();
        });

        it('names the winner to the other players', () => {
            renderController({ ...guessing, phase: 'ended', activePlayerId: null, winnerIds: ['a'] }, 'b');

            expect(screen.getByText('Alice wins')).toBeTruthy();
        });
    });
});
