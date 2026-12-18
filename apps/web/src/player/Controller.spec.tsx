import { RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { Controller } from './Controller';

const base: RoomState = {
    code: 'ABCD',
    phase: 'guessing',
    playlist: { name: 'Mix', imageUrl: null, trackCount: 10 },
    players: [
        { id: 'a', nickname: 'Alice', score: 2, connected: true },
        { id: 'b', nickname: 'Bob', score: 1, connected: true },
    ],
    hostConnected: true,
    settings: { targetScore: 10, startingYear: 2000 },
    comparisonYear: 1994,
    turnNumber: 3,
    activePlayerId: 'a',
    nextPlayerId: null,
    currentTrack: { uri: 'spotify:track:x', name: 'Song', artists: 'Artist', album: 'Album', imageUrl: null },
    lastResult: null,
    winnerIds: [],
};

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
        expect(onGuess).toHaveBeenCalledWith('before');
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
            comparisonYear: 1987,
            lastResult: {
                playerId: 'a',
                guess: 'before',
                correct: true,
                previousYear: 1994,
                track: {
                    uri: 'spotify:track:x',
                    name: 'Song',
                    artists: 'Artist',
                    album: 'Album',
                    imageUrl: null,
                    releaseYear: 1987,
                },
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
            { ...base, phase: 'lobby', activePlayerId: null, settings: { targetScore: 7, startingYear: 1985 } },
            'a',
        );
        expect(screen.getByText('First to 7 points · starts at 1985')).toBeTruthy();
    });

    it('uses the singular for a target of one point', () => {
        renderController(
            { ...base, phase: 'lobby', activePlayerId: null, settings: { targetScore: 1, startingYear: 1995 } },
            'a',
        );
        expect(screen.getByText('First to 1 point · starts at 1995')).toBeTruthy();
    });

    it('tells a winner they won', () => {
        renderController({ ...base, phase: 'ended', activePlayerId: null, winnerIds: ['a'] }, 'a');
        expect(screen.getByText('You win!')).toBeTruthy();
    });
});
