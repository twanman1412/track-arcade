import {
    GameModeId,
    GameSettings,
    GameState,
    Guess,
    PlaylistInfo,
    PublicTrack,
    RoomState,
} from '@track-arcade/contracts';
import { ComponentType } from 'react';

/** A whole-number field of a mode's own settings, shown in the settings form. */
export interface SettingsField {
    /** A numeric field of the mode's settings, e.g. 'startingYear'. */
    readonly key: string;
    /** 'Starting year'. */
    readonly label: string;
    readonly min: number;
    max(now: Date): number;
}

export interface LobbyViewProps {
    state: RoomState;
}

export interface StageViewProps {
    state: RoomState;
    nameOf: (id: string | null) => string;
}

export interface PhoneViewProps {
    state: RoomState;
    playerId: string;
    nameOf: (id: string | null) => string;
    /** True while a guess is on its way; the controls are disabled. */
    busy: boolean;
    /** Sends the guess. The controller shows errors and clears `busy`. */
    onGuess: (guess: Guess) => void;
}

/** Everything the web app knows about one game mode. The shared screens look the mode up here. */
export interface GameModeEntry {
    readonly id: GameModeId;
    readonly name: string;
    readonly description: string;
    /** The mode's own settings fields; the form adds the target score. */
    readonly fields: readonly SettingsField[];
    /** The fewest songs a playlist needs for this mode. */
    readonly minimumTracks: number;
    /** 'Higher or Lower · First to 10 points · starts at 2000'. */
    lobbyLine(settings: GameSettings): string;
    /** M in "Song N of M". */
    turnCount(playlist: PlaylistInfo): number;
    /** The song to play on the big screen in the lobby, or null. */
    lobbyTrack(game: GameState): PublicTrack | null;
    /** Big screen, lobby: shown beside the join panel. Null for none. */
    LobbyView: ComponentType<LobbyViewProps> | null;
    /** Big screen, guessing and reveal: everything between "Song N of M" and the result banner. */
    StageView: ComponentType<StageViewProps>;
    /** Phone, guessing and reveal: the whole body, including the active player's controls. */
    PhoneView: ComponentType<PhoneViewProps>;
}
