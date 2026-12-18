import { PlayerSession } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { mockSocket } from '../../test/fake-socket';
import { roomStateFixture, timelineGame } from '../../test/room-state';
import { PhoneViewProps } from '../modes/types';
import { PlayerPage } from './PlayerPage';

jest.mock('socket.io-client', () => ({ io: () => mockSocket }));

// Timeline's phone view is tested in its own folder; this fake places every song in the first gap.
jest.mock('../modes/timeline/TimelinePhone', () => ({
    TimelinePhone: ({ onGuess }: PhoneViewProps) => (
        <button type="button" onClick={() => onGuess({ mode: 'timeline', gap: 0 })}>
            Place
        </button>
    ),
}));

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

        expect(screen.getByText('Higher or Lower · First to 7 points · starts at 1985')).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Join a game' })).toBeNull();
    });

    it('sends the guess of the game mode to the server', async () => {
        await renderPlayerInLobby();
        await mockSocket.receive(
            'room:state',
            roomStateFixture({
                ...lobby,
                phase: 'guessing',
                settings: { mode: 'timeline', targetScore: 10 },
                game: timelineGame([1985]),
                turnNumber: 1,
                activePlayerId: 'sam-id',
            }),
        );

        fireEvent.click(screen.getByRole('button', { name: 'Place' }));

        expect(mockSocket.sent('player:guess')).toEqual([{ guess: { mode: 'timeline', gap: 0 } }]);
    });

    it('returns to the join form with the reason when the host removes the player', async () => {
        await renderPlayerInLobby();

        await mockSocket.receive('player:removed', { reason: 'The host removed you from the game.' });

        expect(screen.getByRole('heading', { name: 'Join a game' })).toBeTruthy();
        expect(screen.getByRole('alert').textContent).toBe('The host removed you from the game.');
        expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    });
});
