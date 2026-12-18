/**
 * @jest-environment-options {"url": "http://127.0.0.1/host"}
 */
import { ClientConfig, CreateRoomRequest, GameSettings, RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockSocket } from '../../test/fake-socket';
import { roomStateFixture, timelineGame } from '../../test/room-state';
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

const timelineLobby = roomStateFixture({
    ...lobby,
    settings: { mode: 'timeline', targetScore: 7 },
    game: timelineGame([1985]),
});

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
        rememberSettings({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });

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
        store(invalid);

        const sent = await createRoom();

        expect(sent.settings).toBeUndefined();
    });
});

describe('creating a room with a mode the playlist is too short for', () => {
    const tooShort = { ok: false, error: 'PLAYLIST_TOO_SHORT', message: 'Timeline needs at least 2 songs.' } as const;

    /** Remembers Timeline as the last mode used, after the given Higher or Lower settings, if any. */
    function rememberTimeline(higherOrLower: GameSettings | null) {
        if (higherOrLower) {
            rememberSettings(higherOrLower);
        }

        rememberSettings({ mode: 'timeline', targetScore: 8 });
    }

    it('creates the room again with the remembered Higher or Lower settings', async () => {
        rememberTimeline({ mode: 'higher-or-lower', targetScore: 6, startingYear: 1995 });
        render(<HostPage />);

        fireEvent.click(await screen.findByRole('button', { name: 'Use demo playlist' }));
        await mockSocket.answer('host:create', tooShort);
        await waitFor(() => expect(mockSocket.sent('host:create')).toHaveLength(2));
        await mockSocket.answer('host:create', { ok: true, data: { code: 'ABCD', hostToken: 'host-token' } });

        expect((mockSocket.sent('host:create') as CreateRoomRequest[]).map((sent) => sent.settings)).toEqual([
            { mode: 'timeline', targetScore: 8 },
            { mode: 'higher-or-lower', targetScore: 6, startingYear: 1995 },
        ]);
        expect(screen.getByText('Opening room ABCD…')).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('creates the room again with the default settings when no Higher or Lower settings are remembered', async () => {
        rememberTimeline(null);
        render(<HostPage />);

        fireEvent.click(await screen.findByRole('button', { name: 'Use demo playlist' }));
        await mockSocket.answer('host:create', tooShort);
        await waitFor(() => expect(mockSocket.sent('host:create')).toHaveLength(2));
        await mockSocket.answer('host:create', { ok: true, data: { code: 'ABCD', hostToken: 'host-token' } });

        expect((mockSocket.sent('host:create')[1] as CreateRoomRequest).settings).toBeUndefined();
        expect(screen.getByText('Opening room ABCD…')).toBeTruthy();
    });

    it('shows the error when Higher or Lower is refused too', async () => {
        rememberTimeline(null);
        render(<HostPage />);

        fireEvent.click(await screen.findByRole('button', { name: 'Use demo playlist' }));
        await mockSocket.answer('host:create', tooShort);
        await waitFor(() => expect(mockSocket.sent('host:create')).toHaveLength(2));
        await mockSocket.answer('host:create', tooShort);

        expect(mockSocket.sent('host:create')).toHaveLength(2);
        expect(screen.getByRole('alert').textContent).toBe('Timeline needs at least 2 songs.');
    });
});

describe('music on the host screen', () => {
    const startingSongUri = timelineGame([1985]).startingSong.uri;
    const firstSong = { uri: 'spotify:track:first', name: 'First', artists: 'Artist', album: 'Album', imageUrl: null };

    it('offers to play music in a lobby with a lobby song', async () => {
        await openRoom(timelineLobby);

        expect(screen.getByRole('status').textContent).toContain('Music is paused on this screen.');
    });

    it('plays the starting song in the lobby after the click', async () => {
        await openRoom(timelineLobby);

        fireEvent.click(screen.getByRole('button', { name: 'Play music here' }));

        await waitFor(() => expect(mockPlayed).toEqual([startingSongUri]));
        expect(screen.queryByRole('button', { name: 'Play music here' })).toBeNull();
    });

    it('asks for nothing in a lobby without a lobby song', async () => {
        await openRoom(lobby);

        expect(screen.queryByRole('button', { name: 'Play music here' })).toBeNull();
    });

    it('plays the current song once the game starts', async () => {
        await openRoom(timelineLobby);
        fireEvent.click(screen.getByRole('button', { name: 'Play music here' }));
        await waitFor(() => expect(mockPlayed).toEqual([startingSongUri]));

        await mockSocket.receive('room:state', {
            ...timelineLobby,
            phase: 'guessing',
            turnNumber: 1,
            activePlayerId: 'sam-id',
            currentTrack: {
                uri: 'spotify:track:first',
                name: 'First',
                artists: 'Artist',
                album: 'Album',
                imageUrl: null,
            },
        });

        await waitFor(() => expect(mockPlayed).toEqual([startingSongUri, 'spotify:track:first']));
    });

    it('pauses the starting song when the lobby switches to Higher or Lower', async () => {
        await openRoom(timelineLobby);
        fireEvent.click(screen.getByRole('button', { name: 'Play music here' }));
        await waitFor(() => expect(mockPlayed).toEqual([startingSongUri]));

        await mockSocket.receive('room:state', lobby);

        await waitFor(() => expect(mockPauses).toBe(1));
        expect(mockPlayed).toEqual([startingSongUri]);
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
        rememberSettings({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });
        await openRoom(state);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });
        const beforeAck = readRememberedSettings();
        await mockSocket.answer('host:settings', { ok: true, data: undefined });

        expect(mockSocket.sent('host:settings')).toEqual<GameSettings[]>([
            { mode: 'higher-or-lower', targetScore: 5, startingYear: 1985 },
        ]);
        expect(beforeAck).toEqual({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });
        expect(readRememberedSettings()).toEqual({ mode: 'higher-or-lower', targetScore: 5, startingYear: 1985 });
    });

    it('keeps the remembered settings when the server refuses the change', async () => {
        rememberSettings({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });
        await openRoom(state);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });
        await mockSocket.answer('host:settings', {
            ok: false,
            error: 'WRONG_PHASE',
            message: 'Settings can only change between games.',
        });

        expect(readRememberedSettings()).toEqual({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });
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
