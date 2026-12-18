import { RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { revealedTrack, roomStateFixture } from '../../test/room-state';
import { Controller } from './Controller';

const base = roomStateFixture({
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

function renderController(state: RoomState, playerId: string) {
    const handlers = {
        onGuess: jest.fn().mockResolvedValue(undefined),
        onNext: jest.fn().mockResolvedValue(undefined),
        onLeave: jest.fn(),
    };
    render(<Controller state={state} playerId={playerId} {...handlers} />);
    return handlers;
}

describe('Controller', () => {
    it('shows before/after buttons only to the active player', () => {
        const { onGuess } = renderController(base, 'a');
        expect(screen.getByText('Your turn!')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /before/i }));
        expect(onGuess).toHaveBeenCalledWith({ mode: 'higher-or-lower', side: 'before' });
    });

    it('shows who is guessing to everyone else', () => {
        renderController(base, 'b');
        expect(screen.getByText('Alice is guessing')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /before/i })).toBeNull();
    });

    it('shows the result and lets the next player continue', () => {
        const reveal: RoomState = {
            ...base,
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
        const { onNext } = renderController(reveal, 'b');
        expect(screen.getByText(/Correct/)).toBeTruthy();
        expect(screen.getByText('1987')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Next song' }));
        expect(onNext).toHaveBeenCalled();
    });

    it('shows the game settings in the lobby', () => {
        renderController(
            {
                ...base,
                phase: 'lobby',
                activePlayerId: null,
                settings: { mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 },
            },
            'a',
        );
        expect(screen.getByText('First to 7 points · starts at 1985')).toBeTruthy();
    });

    it('uses the singular for a target of one point', () => {
        renderController(
            {
                ...base,
                phase: 'lobby',
                activePlayerId: null,
                settings: { mode: 'higher-or-lower', targetScore: 1, startingYear: 1995 },
            },
            'a',
        );
        expect(screen.getByText('First to 1 point · starts at 1995')).toBeTruthy();
    });

    it('tells a winner they won', () => {
        renderController({ ...base, phase: 'ended', activePlayerId: null, winnerIds: ['a'] }, 'a');
        expect(screen.getByText('You win!')).toBeTruthy();
    });
});
