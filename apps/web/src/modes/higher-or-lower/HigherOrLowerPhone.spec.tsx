import { Guess, RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { revealedTrack, roomStateFixture } from '../../../test/room-state';
import { HigherOrLowerPhone } from './HigherOrLowerPhone';

const guessing = roomStateFixture({
    phase: 'guessing',
    players: [
        { id: 'a', nickname: 'Alice', score: 2, connected: true },
        { id: 'b', nickname: 'Bob', score: 1, connected: true },
    ],
    game: { mode: 'higher-or-lower', comparisonYear: 1994 },
    turnNumber: 3,
    activePlayerId: 'a',
    currentTrack: { uri: 'spotify:track:x', name: 'Song', artists: 'Artist', album: 'Album', imageUrl: null },
});

function revealOf(correct: boolean): RoomState {
    return {
        ...guessing,
        phase: 'reveal',
        activePlayerId: null,
        nextPlayerId: 'b',
        game: { mode: 'higher-or-lower', comparisonYear: 1987 },
        lastResult: {
            mode: 'higher-or-lower',
            playerId: 'a',
            guess: { mode: 'higher-or-lower', side: 'before' },
            correct,
            previousYear: 1994,
            track: revealedTrack(1987, 'Never Gonna Give You Up'),
        },
    };
}

function renderPhone(state: RoomState, playerId: string, busy = false) {
    const guesses: Guess[] = [];
    const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.nickname ?? '…';
    const view = render(
        <HigherOrLowerPhone
            state={state}
            playerId={playerId}
            nameOf={nameOf}
            busy={busy}
            onGuess={(guess) => guesses.push(guess)}
        />,
    );

    return { guesses, view };
}

describe('HigherOrLowerPhone', () => {
    it('asks the active player for before or after the comparison year', () => {
        renderPhone(guessing, 'a');

        expect(screen.getByText('Your turn!')).toBeTruthy();
        expect(screen.getByText('Was this song released before or after…')).toBeTruthy();
        expect(screen.getByRole('button', { name: /before/i }).textContent).toContain('1994');
        expect(screen.getByRole('button', { name: /after/i }).textContent).toContain('1994');
    });

    it('sends before when the active player taps Before', () => {
        const { guesses } = renderPhone(guessing, 'a');

        fireEvent.click(screen.getByRole('button', { name: /before/i }));

        expect(guesses).toEqual([{ mode: 'higher-or-lower', side: 'before' }]);
    });

    it('sends after when the active player taps After', () => {
        const { guesses } = renderPhone(guessing, 'a');

        fireEvent.click(screen.getByRole('button', { name: /after/i }));

        expect(guesses).toEqual([{ mode: 'higher-or-lower', side: 'after' }]);
    });

    it('disables both buttons while a guess is on its way', () => {
        renderPhone(guessing, 'a', true);

        expect((screen.getByRole('button', { name: /before/i }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole('button', { name: /after/i }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('marks the pressed button while its guess is on its way', () => {
        const { view } = renderPhone(guessing, 'a');
        const before = () => screen.getByRole('button', { name: /before/i });

        fireEvent.click(before());
        view.rerender(
            <HigherOrLowerPhone state={guessing} playerId="a" nameOf={() => 'Alice'} busy onGuess={() => undefined} />,
        );

        expect(before().className).toContain('chosen');
        expect(screen.getByRole('button', { name: /after/i }).className).not.toContain('chosen');
    });

    it('shows who is guessing to everyone else', () => {
        renderPhone(guessing, 'b');

        expect(screen.getByText('Song 3')).toBeTruthy();
        expect(screen.getByText('Alice is guessing')).toBeTruthy();
        expect(screen.getByText('Before or after 1994?')).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('shows a correct guess at the reveal', () => {
        renderPhone(revealOf(true), 'b');

        expect(screen.getByText(/Correct/)).toBeTruthy();
        expect(screen.getByText('Alice guessed before 1994.')).toBeTruthy();
        expect(screen.getByText('1987')).toBeTruthy();
        expect(screen.getByText(/Never Gonna Give You Up/)).toBeTruthy();
    });

    it('shows a wrong guess at the reveal', () => {
        renderPhone(revealOf(false), 'b');

        expect(screen.getByText(/Wrong/)).toBeTruthy();
    });

    it('tells the guesser it was their guess at the reveal', () => {
        renderPhone(revealOf(true), 'a');

        expect(screen.getByText('You guessed before 1994.')).toBeTruthy();
    });

    it('shows no buttons at the reveal', () => {
        renderPhone(revealOf(true), 'a');

        expect(screen.queryByRole('button')).toBeNull();
    });
});
