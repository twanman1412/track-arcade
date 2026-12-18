import { RoomState } from '@track-arcade/contracts';
import { render, screen } from '@testing-library/react';
import { revealedTrack, roomStateFixture } from '../../../test/room-state';
import { HigherOrLowerStage } from './HigherOrLowerStage';

const guessing = roomStateFixture({
    phase: 'guessing',
    players: [{ id: 'sam-id', nickname: 'Sam', score: 3, connected: true }],
    game: { mode: 'higher-or-lower', comparisonYear: 1994 },
    turnNumber: 2,
    activePlayerId: 'sam-id',
    currentTrack: {
        uri: 'spotify:track:x',
        name: 'Smells Like Teen Spirit',
        artists: 'Nirvana',
        album: 'Nevermind',
        imageUrl: null,
    },
});

const reveal: RoomState = {
    ...guessing,
    phase: 'reveal',
    activePlayerId: null,
    game: { mode: 'higher-or-lower', comparisonYear: 1991 },
    lastResult: {
        mode: 'higher-or-lower',
        playerId: 'sam-id',
        guess: { mode: 'higher-or-lower', side: 'before' },
        correct: true,
        previousYear: 1994,
        track: revealedTrack(1991, 'Smells Like Teen Spirit'),
    },
};

function renderStage(state: RoomState) {
    const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.nickname ?? '…';

    return render(<HigherOrLowerStage state={state} nameOf={nameOf} />);
}

describe('HigherOrLowerStage', () => {
    it('calls the active player while guessing', () => {
        renderStage(guessing);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Sam, your turn');
    });

    it('shows the comparison year while guessing', () => {
        renderStage(guessing);

        expect(screen.getByText('Released before or after')).toBeTruthy();
        expect(screen.getByText('1994')).toBeTruthy();
    });

    it('shows the song with its year hidden while guessing', () => {
        renderStage(guessing);

        expect(screen.getByRole('heading', { name: 'Smells Like Teen Spirit' })).toBeTruthy();
        expect(screen.getByText('Nirvana')).toBeTruthy();
        expect(screen.queryByText('1991')).toBeNull();
    });

    it('names the guess at the reveal', () => {
        renderStage(reveal);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Sam guessed before');
    });

    it('compares against the year the player saw at the reveal', () => {
        renderStage(reveal);

        expect(screen.getByText('1994')).toBeTruthy();
    });

    it('shows the song year at the reveal', () => {
        renderStage(reveal);

        expect(screen.getByText('1991')).toBeTruthy();
    });
});
