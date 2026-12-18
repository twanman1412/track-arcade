import { ErrorCode, GameModeId, GameState, Guess, RevealedTrack, TurnResult } from '@track-arcade/contracts';

/** A rule broken by a request. The gateway acks it as `{ ok: false, error: code, message }`. */
export class GameError extends Error {
    constructor(
        readonly code: ErrorCode,
        message: string,
    ) {
        super(message);
    }
}

export interface Playlist {
    name: string;
    imageUrl: string | null;
    tracks: RevealedTrack[];
}

/** Returns the items in a new order, without changing the input. */
export type Shuffle = <T>(items: T[]) => T[];

/** The rules of one game mode, holding the state of one game. Room owns players, turns, phases and scoring to the target. */
export interface GameMode {
    readonly mode: GameModeId;
    /** Prepares the state shown in the lobby. Throws GameError('PLAYLIST_TOO_SHORT') when the playlist is too short for the mode. */
    lobby(playlist: Playlist, shuffle: Shuffle): void;
    /** Starts a game: returns the songs to play, in order. Throws like `lobby`. */
    begin(playlist: Playlist, shuffle: Shuffle): RevealedTrack[];
    /** Judges a guess on the current song and updates the state. Throws GameError('INVALID_INPUT') before changing anything when the guess is for another mode or out of range. */
    judge(playerId: string, guess: Guess, track: RevealedTrack): TurnResult;
    /** The mode's part of room:state. Never contains the current song's year before judge. */
    toState(): GameState;
}
