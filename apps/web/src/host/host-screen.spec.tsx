import { GameSettings, PlayerView, RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { revealedTrack, roomStateFixture, timelineGame } from '../../test/room-state';
import { LobbyViewProps, StageViewProps } from '../modes/types';
import { HostGameOver } from './HostGameOver';
import { HostLobby } from './HostLobby';
import { HostStage } from './HostStage';
import { Scoreboard } from './Scoreboard';

// The modes' own views are tested with the modes; here they only show which one the shell picked.
jest.mock('../modes/higher-or-lower/HigherOrLowerStage', () => ({
    HigherOrLowerStage: ({ state, nameOf }: StageViewProps) => (
        <p>Higher or Lower stage for {nameOf(state.activePlayerId)}</p>
    ),
}));
jest.mock('../modes/timeline/TimelineStage', () => ({
    TimelineStage: ({ state, nameOf }: StageViewProps) => <p>Timeline stage for {nameOf(state.activePlayerId)}</p>,
}));

// A mode with a lobby view of its own; no mode has one today.
jest.mock('../modes/timeline/entry', () => ({
    TIMELINE_ENTRY: {
        ...jest.requireActual('../modes/timeline/entry').TIMELINE_ENTRY,
        LobbyView: ({ state }: LobbyViewProps) => <p>Timeline lobby extras for {state.code}</p>,
    },
}));

const sam: PlayerView = { id: 'sam-id', nickname: 'Sam', score: 3, connected: true };
const lea: PlayerView = { id: 'lea-id', nickname: 'Lea', score: 5, connected: false };

const lobby = roomStateFixture({
    players: [sam, lea],
    settings: { mode: 'higher-or-lower', targetScore: 7 },
    startingSong: {
        ...revealedTrack(1985, 'Take On Me'),
        artists: 'a-ha',
        album: 'Hunting High and Low',
        imageUrl: 'https://example.test/cover.jpg',
    },
    game: { mode: 'higher-or-lower', comparisonYear: 1985 },
});

const guessing: RoomState = {
    ...lobby,
    phase: 'guessing',
    turnNumber: 1,
    activePlayerId: 'sam-id',
    currentTrack: { uri: 'spotify:track:x', name: 'Song', artists: 'Artist', album: 'Album', imageUrl: null },
};

const ended: RoomState = { ...lobby, phase: 'ended', winnerIds: ['lea-id'] };

const timelineLobbyGame = timelineGame([1985]);

const timelineLobby = roomStateFixture({
    players: [sam, lea],
    settings: { mode: 'timeline', targetScore: 7 },
    startingSong: timelineLobbyGame.row[0],
    game: timelineLobbyGame,
});

function renderLobby(onSettingsChange: (settings: GameSettings) => void = () => undefined, state = lobby) {
    return render(
        <HostLobby
            state={state}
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

    it('shows the room settings without a starting year', () => {
        renderLobby();

        expect((screen.getByLabelText(/target score/i) as HTMLInputElement).value).toBe('7');
        expect(screen.queryByLabelText(/starting year/i)).toBeNull();
    });

    it('reports valid settings changes', () => {
        const onSettingsChange = jest.fn();
        renderLobby(onSettingsChange);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '5' } });

        expect(onSettingsChange).toHaveBeenCalledWith({ mode: 'higher-or-lower', targetScore: 5 });
    });
});

describe('HostLobby Starting song', () => {
    it('shows the Starting song face up in a Higher or Lower lobby', () => {
        renderLobby();

        const card = within(screen.getByRole('region', { name: 'Starting song' }));
        expect((card.getByRole('img') as HTMLImageElement).src).toBe('https://example.test/cover.jpg');
        expect(card.getByRole('img', { name: 'Album cover of Hunting High and Low' })).toBeTruthy();
        expect(card.getByText('Take On Me')).toBeTruthy();
        expect(card.getByText('a-ha')).toBeTruthy();
        expect(card.getByText('1985')).toBeTruthy();
    });

    it('shows the Starting song face up in a Timeline lobby', () => {
        renderLobby(undefined, timelineLobby);

        const card = within(screen.getByRole('region', { name: 'Starting song' }));
        expect(card.getByText('Song 1985')).toBeTruthy();
        expect(card.getByText('Artist')).toBeTruthy();
        expect(card.getByText('1985')).toBeTruthy();
    });
});

describe('HostLobby views', () => {
    it("shows the mode's lobby view under the Starting song card", () => {
        renderLobby(undefined, timelineLobby);

        const card = screen.getByRole('region', { name: 'Starting song' });
        const view = screen.getByText('Timeline lobby extras for ABCD');
        expect(card.contains(view)).toBe(false);
        expect(card.compareDocumentPosition(view) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shows no lobby view for a mode without one', () => {
        renderLobby();

        expect(screen.queryByText(/lobby extras/)).toBeNull();
    });
});

describe('HostStage', () => {
    function renderStage(state: RoomState, onNext: () => void = () => undefined) {
        return render(<HostStage state={state} onNext={onNext} />);
    }

    const timelineGuessing: RoomState = {
        ...guessing,
        settings: { mode: 'timeline', targetScore: 7 },
        game: timelineGame([1985]),
    };

    it('leaves the Starting song out of the count in Higher or Lower', () => {
        renderStage({ ...guessing, turnNumber: 3 });

        expect(screen.getByText('Song 3 of 9')).toBeTruthy();
    });

    it('leaves the Starting song out of the count in Timeline', () => {
        renderStage({ ...timelineGuessing, turnNumber: 3 });

        expect(screen.getByText('Song 3 of 9')).toBeTruthy();
    });

    it("shows the game mode's stage view with the players' names", () => {
        renderStage(guessing);

        expect(screen.getByText('Higher or Lower stage for Sam')).toBeTruthy();
    });

    it('shows the Timeline stage view in a Timeline game', () => {
        renderStage(timelineGuessing);

        expect(screen.getByText('Timeline stage for Sam')).toBeTruthy();
    });

    it('shows no result while guessing', () => {
        renderStage(guessing);

        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Next song' })).toBeNull();
    });

    it.each<[string, RoomState['lastResult'], string]>([
        [
            'a correct Higher or Lower guess',
            {
                mode: 'higher-or-lower',
                playerId: 'sam-id',
                correct: true,
                track: revealedTrack(1991),
                guess: { mode: 'higher-or-lower', side: 'after' },
                previousYear: 1985,
            },
            'Correct! +1 point',
        ],
        [
            'a wrong Timeline placement',
            {
                mode: 'timeline',
                playerId: 'sam-id',
                correct: false,
                track: revealedTrack(1991),
                guess: { mode: 'timeline', gap: 0 },
                index: 1,
            },
            'Wrong, no point',
        ],
    ])('shows the result of %s at the reveal', (_, lastResult, banner) => {
        renderStage({ ...guessing, phase: 'reveal', nextPlayerId: 'lea-id', lastResult });

        expect(screen.getByRole('status').textContent).toContain(banner);
        expect(screen.getByText('or Lea taps “Next song” on their phone')).toBeTruthy();
    });

    it('moves on with Next song at the reveal', () => {
        const onNext = jest.fn();
        renderStage(
            {
                ...timelineGuessing,
                phase: 'reveal',
                lastResult: {
                    mode: 'timeline',
                    playerId: 'sam-id',
                    correct: true,
                    track: revealedTrack(1991),
                    guess: { mode: 'timeline', gap: 1 },
                    index: 1,
                },
            },
            onNext,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Next song' }));

        expect(onNext).toHaveBeenCalled();
    });
});

describe('HostGameOver', () => {
    it('shows the room settings without a starting year', () => {
        renderGameOver();

        expect((screen.getByLabelText(/target score/i) as HTMLInputElement).value).toBe('7');
        expect(screen.queryByLabelText(/starting year/i)).toBeNull();
    });

    it('reports valid settings changes', () => {
        const onSettingsChange = jest.fn();
        renderGameOver(onSettingsChange);

        fireEvent.change(screen.getByLabelText(/target score/i), { target: { value: '4' } });

        expect(onSettingsChange).toHaveBeenCalledWith({ mode: 'higher-or-lower', targetScore: 4 });
    });
});
