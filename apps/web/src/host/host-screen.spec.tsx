import { GameSettings, PlayerView, RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { HostGameOver } from './HostGameOver';
import { HostLobby } from './HostLobby';
import { Scoreboard } from './Scoreboard';

const sam: PlayerView = { id: 'sam-id', nickname: 'Sam', score: 3, connected: true };
const lea: PlayerView = { id: 'lea-id', nickname: 'Lea', score: 5, connected: false };

const lobby: RoomState = {
    code: 'ABCD',
    phase: 'lobby',
    playlist: { name: 'Mix', imageUrl: null, trackCount: 10 },
    players: [sam, lea],
    hostConnected: true,
    settings: { targetScore: 7, startingYear: 1985 },
    comparisonYear: 1985,
    turnNumber: 0,
    activePlayerId: null,
    nextPlayerId: null,
    currentTrack: null,
    lastResult: null,
    winnerIds: [],
};

const guessing: RoomState = {
    ...lobby,
    phase: 'guessing',
    turnNumber: 1,
    activePlayerId: 'sam-id',
    currentTrack: { uri: 'spotify:track:x', name: 'Song', artists: 'Artist', album: 'Album', imageUrl: null },
};

const ended: RoomState = { ...lobby, phase: 'ended', winnerIds: ['lea-id'] };

function renderLobby(onSettingsChange: (settings: GameSettings) => void = () => undefined) {
    return render(
        <HostLobby
            state={lobby}
            joinBase="http://example.test"
            joinLink="http://example.test/join?code=ABCD"
            starting={false}
            onStart={() => undefined}
            onSettingsChange={onSettingsChange}
        />,
    );
}

function renderGameOver(onSettingsChange: (settings: GameSettings) => void = () => undefined) {
    return render(
        <HostGameOver
            state={ended}
            busy={false}
            onPlayAgain={() => undefined}
            onNewRoom={() => undefined}
            onSettingsChange={onSettingsChange}
        />,
    );
}

describe('Scoreboard', () => {
    it('shows plain rows without a select callback', () => {
        render(<Scoreboard state={guessing} />);

        expect(screen.getByText('Sam')).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('shows the target score', () => {
        render(<Scoreboard state={guessing} />);

        expect(screen.getByText('First to 7')).toBeTruthy();
    });
});

describe('HostLobby', () => {
    it('shows plain player chips without a select callback', () => {
        renderLobby();

        expect(screen.getByText('Sam')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Remove Sam' })).toBeNull();
    });

    it('shows the room settings', () => {
        renderLobby();

        expect((screen.getByLabelText(/target score/i) as HTMLInputElement).value).toBe('7');
        expect((screen.getByLabelText(/starting year/i) as HTMLInputElement).value).toBe('1985');
    });

    it('reports valid settings changes', () => {
        const onSettingsChange = jest.fn();
        renderLobby(onSettingsChange);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });

        expect(onSettingsChange).toHaveBeenCalledWith({ targetScore: 5, startingYear: 1985 });
    });
});

describe('HostGameOver', () => {
    it('shows the room settings', () => {
        renderGameOver();

        expect((screen.getByLabelText(/target score/i) as HTMLInputElement).value).toBe('7');
        expect((screen.getByLabelText(/starting year/i) as HTMLInputElement).value).toBe('1985');
    });

    it('reports valid settings changes', () => {
        const onSettingsChange = jest.fn();
        renderGameOver(onSettingsChange);

        fireEvent.change(screen.getByLabelText(/starting year/i), { target: { value: '1970' } });

        expect(onSettingsChange).toHaveBeenCalledWith({ targetScore: 7, startingYear: 1970 });
    });
});
