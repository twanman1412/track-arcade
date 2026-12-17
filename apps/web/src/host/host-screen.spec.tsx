import { GameSettings, PlayerView, RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { HostGameOver } from './HostGameOver';
import { HostLobby } from './HostLobby';
import { HostStage } from './HostStage';
import { RemovePlayerDialog } from './RemovePlayerDialog';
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

type Screen = 'lobby' | 'scoreboard' | 'stage';

/** Wires a player list to the remove dialog the way HostPage does. */
function RemovalHarness({ state, view, onRemove }: { state: RoomState; view: Screen; onRemove: (id: string) => void }) {
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selected = state.players.find((player) => player.id === selectedId) ?? null;
    const onSelectPlayer = (player: PlayerView) => setSelectedId(player.id);

    return (
        <>
            {view === 'lobby' ? (
                <HostLobby
                    state={state}
                    joinBase="http://example.test"
                    joinLink="http://example.test/join?code=ABCD"
                    starting={false}
                    onStart={() => undefined}
                    onSettingsChange={() => undefined}
                    onSelectPlayer={onSelectPlayer}
                />
            ) : view === 'scoreboard' ? (
                <Scoreboard state={state} onSelectPlayer={onSelectPlayer} />
            ) : (
                <HostStage state={state} onNext={() => undefined} onSelectPlayer={onSelectPlayer} />
            )}
            <RemovePlayerDialog
                player={selected}
                onConfirm={(id) => {
                    onRemove(id);
                    setSelectedId(null);
                }}
                onCancel={() => setSelectedId(null)}
            />
        </>
    );
}

function renderRemoval(view: Screen, state: RoomState = view === 'lobby' ? lobby : guessing) {
    const onRemove = jest.fn();
    const result = render(<RemovalHarness state={state} view={view} onRemove={onRemove} />);
    const rerender = (next: RoomState) =>
        result.rerender(<RemovalHarness state={next} view={view} onRemove={onRemove} />);

    return { onRemove, rerender };
}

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

describe.each<Screen>(['lobby', 'scoreboard', 'stage'])('removing a player from the %s', (view) => {
    it('asksBeforeRemovingTheSelectedPlayer', () => {
        renderRemoval(view);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Sam' }));

        expect(screen.getByRole('dialog', { name: 'Remove Sam from the game?' })).toBeTruthy();
    });

    it('removesNobodyOnCancel', () => {
        const { onRemove } = renderRemoval(view);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Sam' }));
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(onRemove).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('removesThePlayerByIdOnRemove', () => {
        const { onRemove } = renderRemoval(view);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Lea' }));
        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

        expect(onRemove).toHaveBeenCalledWith('lea-id');
    });

    it('closesTheQuestionWhenThePlayerLeaves', () => {
        const initial = view === 'lobby' ? lobby : guessing;
        const { rerender } = renderRemoval(view, initial);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Sam' }));
        rerender({ ...initial, players: [lea] });

        expect(screen.queryByRole('dialog')).toBeNull();
    });
});

describe('Scoreboard', () => {
    it('showsPlainRowsWithoutASelectCallback', () => {
        render(<Scoreboard state={guessing} />);

        expect(screen.getByText('Sam')).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('showsTheTargetScore', () => {
        render(<Scoreboard state={guessing} />);

        expect(screen.getByText('First to 7')).toBeTruthy();
    });
});

describe('HostLobby', () => {
    it('showsPlainPlayerChipsWithoutASelectCallback', () => {
        renderLobby();

        expect(screen.getByText('Sam')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Remove Sam' })).toBeNull();
    });

    it('showsTheRoomSettings', () => {
        renderLobby();

        expect((screen.getByLabelText(/target score/i) as HTMLInputElement).value).toBe('7');
        expect((screen.getByLabelText(/starting year/i) as HTMLInputElement).value).toBe('1985');
    });

    it('reportsValidSettingsChanges', () => {
        const onSettingsChange = jest.fn();
        renderLobby(onSettingsChange);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });

        expect(onSettingsChange).toHaveBeenCalledWith({ targetScore: 5, startingYear: 1985 });
    });
});

describe('HostGameOver', () => {
    it('showsTheRoomSettings', () => {
        renderGameOver();

        expect((screen.getByLabelText(/target score/i) as HTMLInputElement).value).toBe('7');
        expect((screen.getByLabelText(/starting year/i) as HTMLInputElement).value).toBe('1985');
    });

    it('reportsValidSettingsChanges', () => {
        const onSettingsChange = jest.fn();
        renderGameOver(onSettingsChange);

        fireEvent.change(screen.getByLabelText(/starting year/i), { target: { value: '1970' } });

        expect(onSettingsChange).toHaveBeenCalledWith({ targetScore: 7, startingYear: 1970 });
    });
});
