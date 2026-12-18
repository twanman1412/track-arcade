/**
 * @jest-environment-options {"url": "http://127.0.0.1/host"}
 */
import { ClientConfig, CreateRoomRequest, GameSettings, RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockSocket } from '../../test/fake-socket';
import { revealedTrack, roomStateFixture } from '../../test/room-state';
import { BrowserPlayer } from '../spotify/player';
import { HostPage } from './HostPage';
import { readRememberedSettings, rememberSettings } from './remembered-settings';

jest.mock('socket.io-client', () => ({ io: () => mockSocket }));

/** The songs the fake Spotify player in this tab was asked to play, oldest first. */
const mockPlayed: string[] = [];

/** How often the fake Spotify player in this tab was asked to pause. */
let mockPauses = 0;

// Spotify's player is a third-party SDK: this fake plays nothing and records the songs it is given.
jest.mock('../spotify/player', () => ({
    createBrowserPlayer: async (): Promise<BrowserPlayer> => ({
        activate: async () => undefined,
        play: async (uri: string) => {
            mockPlayed.push(uri);
        },
        pause: async () => {
            mockPauses += 1;
        },
        disconnect: () => undefined,
    }),
}));

const SETTINGS_KEY = 'track-arcade:settings';

const config: ClientConfig = { spotifyClientId: '', publicUrl: 'http://192.168.1.2:3000', demoMode: true };

/** The song both lobbies play, so a mode switch keeps it. */
const startingSong = revealedTrack(1985, 'Take On Me');

const firstSong = { uri: 'spotify:track:first', name: 'First', artists: 'Artist', album: 'Album', imageUrl: null };

const lobby = roomStateFixture({
    playlist: { name: 'Demo', imageUrl: null, trackCount: 20 },
    players: [
        { id: 'sam-id', nickname: 'Sam', score: 0, connected: true },
        { id: 'lea-id', nickname: 'Lea', score: 0, connected: true },
    ],
    settings: { mode: 'higher-or-lower', targetScore: 7 },
    startingSong,
    game: { mode: 'higher-or-lower', comparisonYear: 1985 },
});

const guessing: RoomState = {
    ...lobby,
    phase: 'guessing',
    turnNumber: 1,
    activePlayerId: 'sam-id',
    currentTrack: { uri: 'demo:1', name: 'Song', artists: 'Artist', album: 'Album', imageUrl: null },
};

const timelineLobby: RoomState = {
    ...lobby,
    settings: { mode: 'timeline', targetScore: 7 },
    game: { mode: 'timeline', row: [startingSong] },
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

/** Stores raw settings, as a host device may hold anything. */
function store(settings: unknown) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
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
    mockPlayed.length = 0;
    mockPauses = 0;
    mockSocket.reset();
    localStorage.clear();
    sessionStorage.clear();
});

describe('creating a room', () => {
    it('sends the remembered settings', async () => {
        rememberSettings({ mode: 'timeline', targetScore: 8 });

        const sent = await createRoom();

        expect(sent.settings).toEqual({ mode: 'timeline', targetScore: 8 });
    });

    it('sends no settings when none are remembered', async () => {
        const sent = await createRoom();

        expect(sent.settings).toBeUndefined();
    });

    it.each<[string, unknown]>([
        [
            'the current shape',
            {
                mode: 'higher-or-lower',
                byMode: { 'higher-or-lower': { mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 } },
            },
        ],
        ['the shape from before game modes', { targetScore: 8, startingYear: 1995 }],
    ])('sends remembered settings in %s without their starting year', async (_, stored) => {
        store(stored);

        const sent = await createRoom();

        expect(sent.settings).toEqual({ mode: 'higher-or-lower', targetScore: 8 });
    });

    it.each<[string, unknown]>([
        ['a target score above 50', { targetScore: 51, startingYear: 1995 }],
        [
            'a missing target score',
            { mode: 'higher-or-lower', byMode: { 'higher-or-lower': { mode: 'higher-or-lower' } } },
        ],
        ['a string', 'settings'],
    ])('sends no settings when the remembered ones have %s', async (_, invalid) => {
        store(invalid);

        const sent = await createRoom();

        expect(sent.settings).toBeUndefined();
    });

    it('remembers the settings the room was created with', async () => {
        store({ targetScore: 8, startingYear: 1995 });

        await createRoom();

        expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')).toEqual({
            mode: 'higher-or-lower',
            byMode: { 'higher-or-lower': { mode: 'higher-or-lower', targetScore: 8 } },
        });
    });

    it('shows the server message when the room cannot be created', async () => {
        render(<HostPage />);

        fireEvent.click(await screen.findByRole('button', { name: 'Use demo playlist' }));
        await mockSocket.answer('host:create', {
            ok: false,
            error: 'PLAYLIST_UNAVAILABLE',
            message: 'Spotify could not load this playlist.',
        });

        expect(screen.getByRole('alert').textContent).toBe('Spotify could not load this playlist.');
    });
});

describe('creating a room with a 1-song playlist', () => {
    const tooShort = { ok: false, error: 'PLAYLIST_TOO_SHORT', message: 'Too short.' } as const;

    it.each<[string, GameSettings | null]>([
        ['Higher or Lower', { mode: 'higher-or-lower', targetScore: 6 }],
        ['Timeline', { mode: 'timeline', targetScore: 6 }],
        ['no remembered settings', null],
    ])('asks for another playlist with %s, without a retry', async (_, remembered) => {
        if (remembered) {
            rememberSettings(remembered);
        }
        render(<HostPage />);

        fireEvent.click(await screen.findByRole('button', { name: 'Use demo playlist' }));
        await mockSocket.answer('host:create', tooShort);

        expect(screen.getByRole('alert').textContent).toBe('This playlist needs at least 2 songs. Pick another one.');
        expect(mockSocket.sent('host:create')).toHaveLength(1);
    });

    it('lets the host pick another playlist', async () => {
        render(<HostPage />);
        fireEvent.click(await screen.findByRole('button', { name: 'Use demo playlist' }));
        await mockSocket.answer('host:create', tooShort);

        fireEvent.click(screen.getByRole('button', { name: 'Use demo playlist' }));
        await mockSocket.answer('host:create', { ok: true, data: { code: 'ABCD', hostToken: 'host-token' } });

        expect(mockSocket.sent('host:create')).toHaveLength(2);
        expect(screen.getByText('Opening room ABCD…')).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });
});

describe.each<[string, RoomState]>([
    ['Higher or Lower', lobby],
    ['Timeline', timelineLobby],
])('music in a %s lobby', (_, state) => {
    it('offers to play the starting song before a click', async () => {
        await openRoom(state);

        expect(screen.getByRole('status').textContent).toContain('Music is paused on this screen.');
        expect(mockPlayed).toEqual([]);
    });

    it('plays the starting song after the click', async () => {
        await openRoom(state);

        fireEvent.click(screen.getByRole('button', { name: 'Play music here' }));

        await waitFor(() => expect(mockPlayed).toEqual([state.startingSong.uri]));
        expect(screen.queryByRole('button', { name: 'Play music here' })).toBeNull();
    });

    it('plays the current song once the game starts', async () => {
        await openRoom(state);
        fireEvent.click(screen.getByRole('button', { name: 'Play music here' }));
        await waitFor(() => expect(mockPlayed).toEqual([state.startingSong.uri]));

        await mockSocket.receive('room:state', {
            ...state,
            phase: 'guessing',
            turnNumber: 1,
            activePlayerId: 'sam-id',
            currentTrack: firstSong,
        });

        await waitFor(() => expect(mockPlayed).toEqual([state.startingSong.uri, firstSong.uri]));
    });
});

describe('music on the host screen', () => {
    it.each<[string, RoomState, RoomState]>([
        ['Higher or Lower to Timeline', lobby, timelineLobby],
        ['Timeline to Higher or Lower', timelineLobby, lobby],
    ])('keeps playing the starting song when the lobby switches from %s', async (_, from, to) => {
        await openRoom(from);
        fireEvent.click(screen.getByRole('button', { name: 'Play music here' }));
        await waitFor(() => expect(mockPlayed).toEqual([from.startingSong.uri]));

        await mockSocket.receive('room:state', to);

        expect(mockPlayed).toEqual([from.startingSong.uri]);
        expect(mockPauses).toBe(0);
    });

    it('offers to play music in the game when it was not started in the lobby', async () => {
        await openRoom({ ...guessing, currentTrack: firstSong });

        expect(screen.getByRole('status').textContent).toContain('Music is paused on this screen.');
    });
});

describe.each<[string, RoomState]>([
    ['lobby', lobby],
    ['game over', ended],
])('changing the settings in the %s', (_, state) => {
    it('remembers the settings once the server accepts them', async () => {
        rememberSettings({ mode: 'higher-or-lower', targetScore: 8 });
        await openRoom(state);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });
        const beforeAck = readRememberedSettings();
        await mockSocket.answer('host:settings', { ok: true, data: undefined });

        expect(mockSocket.sent('host:settings')).toEqual<GameSettings[]>([{ mode: 'higher-or-lower', targetScore: 5 }]);
        expect(beforeAck).toEqual({ mode: 'higher-or-lower', targetScore: 8 });
        expect(readRememberedSettings()).toEqual({ mode: 'higher-or-lower', targetScore: 5 });
    });

    it('keeps the remembered settings when the server refuses the change', async () => {
        rememberSettings({ mode: 'higher-or-lower', targetScore: 8 });
        await openRoom(state);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });
        await mockSocket.answer('host:settings', {
            ok: false,
            error: 'WRONG_PHASE',
            message: 'Settings can only change between games.',
        });

        expect(readRememberedSettings()).toEqual({ mode: 'higher-or-lower', targetScore: 8 });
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
