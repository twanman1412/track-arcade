import { PlayerSession } from '@track-arcade/contracts';
import { render, screen } from '@testing-library/react';
import { mockSocket } from '../../test/fake-socket';
import { roomStateFixture } from '../../test/room-state';
import { PlayerPage } from './PlayerPage';

jest.mock('socket.io-client', () => ({ io: () => mockSocket }));

const SESSION_KEY = 'track-arcade:player';

const session: PlayerSession = { code: 'ABCD', playerId: 'sam-id', playerToken: 'sam-token' };

const lobby = roomStateFixture({
    players: [
        { id: 'sam-id', nickname: 'Sam', score: 0, connected: true },
        { id: 'lea-id', nickname: 'Lea', score: 0, connected: true },
    ],
    settings: { mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 },
    game: { mode: 'higher-or-lower', comparisonYear: 1985 },
});

/** Renders the phone of a player who is already in room ABCD. */
async function renderPlayerInLobby() {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    mockSocket.answerAlways('player:resume', { ok: true, data: session });
    render(<PlayerPage initialCode="" />);
    await mockSocket.receive('room:state', lobby);
}

describe('PlayerPage', () => {
    beforeEach(() => {
        mockSocket.reset();
        localStorage.clear();
    });

    it('shows the room while the player is in it', async () => {
        await renderPlayerInLobby();

        expect(screen.getByText(/First to 7 points/)).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Join a game' })).toBeNull();
    });

    it('returns to the join form with the reason when the host removes the player', async () => {
        await renderPlayerInLobby();

        await mockSocket.receive('player:removed', { reason: 'The host removed you from the game.' });

        expect(screen.getByRole('heading', { name: 'Join a game' })).toBeTruthy();
        expect(screen.getByRole('alert').textContent).toBe('The host removed you from the game.');
        expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    });
});
