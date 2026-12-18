import { RoomState } from '@track-arcade/contracts';
import { renderHook } from '@testing-library/react';
import { mockSocket } from '../../test/fake-socket';
import { useRoomState } from './socket';

jest.mock('socket.io-client', () => ({ io: () => mockSocket }));

const lobby: RoomState = {
    code: 'ABCD',
    phase: 'lobby',
    playlist: { name: 'Mix', imageUrl: null, trackCount: 10 },
    players: [{ id: 'sam-id', nickname: 'Sam', score: 0, connected: true }],
    hostConnected: true,
    settings: { targetScore: 10, startingYear: 2000 },
    comparisonYear: 2000,
    turnNumber: 0,
    activePlayerId: null,
    nextPlayerId: null,
    currentTrack: null,
    lastResult: null,
    winnerIds: [],
};

describe('useRoomState', () => {
    beforeEach(() => mockSocket.reset());

    it('keeps the latest room state', async () => {
        const { result } = renderHook(() => useRoomState());

        await mockSocket.receive('room:state', lobby);

        expect(result.current.state).toEqual(lobby);
        expect(result.current.closedReason).toBeNull();
    });

    it('clears the room state and keeps the reason when the host removes this player', async () => {
        const { result } = renderHook(() => useRoomState());
        await mockSocket.receive('room:state', lobby);

        await mockSocket.receive('player:removed', { reason: 'The host removed you from the game.' });

        expect(result.current.state).toBeNull();
        expect(result.current.closedReason).toBe('The host removed you from the game.');
    });

    it('clears the room state and keeps the reason when the room closes', async () => {
        const { result } = renderHook(() => useRoomState());
        await mockSocket.receive('room:state', lobby);

        await mockSocket.receive('room:closed', { reason: 'The host closed the room.' });

        expect(result.current.state).toBeNull();
        expect(result.current.closedReason).toBe('The host closed the room.');
    });
});
