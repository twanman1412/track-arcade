/**
 * @jest-environment-options {"url": "http://127.0.0.1/host"}
 */
import { ClientConfig, CreateRoomRequest, GameSettings, RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { mockSocket } from '../../test/fake-socket';
import { roomStateFixture } from '../../test/room-state';
import { HostPage } from './HostPage';

jest.mock('socket.io-client', () => ({ io: () => mockSocket }));

const SETTINGS_KEY = 'track-arcade:settings';

const config: ClientConfig = { spotifyClientId: '', publicUrl: 'http://192.168.1.2:3000', demoMode: true };

const lobby = roomStateFixture({
    playlist: { name: 'Demo', imageUrl: null, trackCount: 20 },
    players: [
        { id: 'sam-id', nickname: 'Sam', score: 0, connected: true },
        { id: 'lea-id', nickname: 'Lea', score: 0, connected: true },
    ],
    settings: { mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 },
    game: { mode: 'higher-or-lower', comparisonYear: 1985 },
});

const guessing: RoomState = {
    ...lobby,
    phase: 'guessing',
    turnNumber: 1,
    activePlayerId: 'sam-id',
    currentTrack: { uri: 'demo:1', name: 'Song', artists: 'Artist', album: 'Album', imageUrl: null },
};

const ended: RoomState = {
    ...lobby,
    phase: 'ended',
    players: [
        { id: 'sam-id', nickname: 'Sam', score: 3, connected: true },
        { id: 'lea-id', nickname: 'Lea', score: 7, connected: true },
    ],
    winnerIds: ['lea-id'],
};

function remember(settings: unknown) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function remembered(): unknown {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
}

/** Opens the host page and creates a room from the demo playlist. */
async function createRoom() {
    render(<HostPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Use demo playlist' }));
    await mockSocket.answer('host:create', { ok: true, data: { code: 'ABCD', hostToken: 'host-token' } });

    return mockSocket.sent('host:create')[0] as CreateRoomRequest;
}

async function openRoom(state: RoomState) {
    await createRoom();
    await mockSocket.receive('room:state', state);
}

beforeAll(() => {
    Object.assign(globalThis, { fetch: async () => ({ ok: true, json: async () => config }) });
});

beforeEach(() => {
    mockSocket.reset();
    localStorage.clear();
    sessionStorage.clear();
});

describe('creating a room', () => {
    it('sends the remembered settings', async () => {
        remember({ targetScore: 8, startingYear: 1995 });

        const sent = await createRoom();

        expect(sent.settings).toEqual({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });
    });

    it('sends no settings when none are remembered', async () => {
        const sent = await createRoom();

        expect(sent.settings).toBeUndefined();
    });

    it.each<[string, unknown]>([
        ['a target score above 50', { targetScore: 51, startingYear: 1995 }],
        ['a starting year before 1900', { targetScore: 8, startingYear: 1899 }],
        ['a missing field', { targetScore: 8 }],
        ['a string', 'settings'],
    ])('sends no settings when the remembered ones have %s', async (_, invalid) => {
        remember(invalid);

        const sent = await createRoom();

        expect(sent.settings).toBeUndefined();
    });
});

describe.each<[string, RoomState]>([
    ['lobby', lobby],
    ['game over', ended],
])('changing the settings in the %s', (_, state) => {
    it('remembers the settings once the server accepts them', async () => {
        remember({ targetScore: 8, startingYear: 1995 });
        await openRoom(state);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });
        const beforeAck = remembered();
        await mockSocket.answer('host:settings', { ok: true, data: undefined });

        expect(mockSocket.sent('host:settings')).toEqual<GameSettings[]>([
            { mode: 'higher-or-lower', targetScore: 5, startingYear: 1985 },
        ]);
        expect(beforeAck).toEqual({ targetScore: 8, startingYear: 1995 });
        expect(remembered()).toEqual({ targetScore: 5, startingYear: 1985 });
    });

    it('keeps the remembered settings when the server refuses the change', async () => {
        remember({ targetScore: 8, startingYear: 1995 });
        await openRoom(state);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });
        await mockSocket.answer('host:settings', {
            ok: false,
            error: 'WRONG_PHASE',
            message: 'Settings can only change between games.',
        });

        expect(remembered()).toEqual({ targetScore: 8, startingYear: 1995 });
        expect(screen.getByRole('alert').textContent).toBe('Settings can only change between games.');
    });
});

describe.each<[string, RoomState]>([
    ['lobby', lobby],
    ['stage', guessing],
    ['game over', ended],
])('removing a player in the %s', (_, state) => {
    it('asks before removing the chosen player', async () => {
        await openRoom(state);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Lea' }));

        expect(screen.getByRole('dialog', { name: 'Remove Lea from the game?' })).toBeTruthy();
    });

    it('sends the removal of the chosen player after Remove', async () => {
        await openRoom(state);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Lea' }));
        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
        await mockSocket.answer('host:remove-player', { ok: true, data: undefined });

        expect(mockSocket.sent('host:remove-player')).toEqual([{ playerId: 'lea-id' }]);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('sends nothing after Cancel', async () => {
        await openRoom(state);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Lea' }));
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(mockSocket.sent('host:remove-player')).toEqual([]);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('closes the question when the player leaves', async () => {
        await openRoom(state);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Lea' }));
        await mockSocket.receive('room:state', { ...state, players: state.players.filter((p) => p.id !== 'lea-id') });

        expect(screen.queryByRole('dialog')).toBeNull();
    });
});
