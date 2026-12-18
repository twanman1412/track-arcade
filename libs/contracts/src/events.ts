import type { GameSettings, Guess, RoomState } from './game';

export type ErrorCode =
    | 'INVALID_INPUT'
    | 'ROOM_NOT_FOUND'
    | 'INVALID_SESSION'
    | 'NICKNAME_TAKEN'
    | 'INVALID_NICKNAME'
    | 'NOT_HOST'
    | 'NOT_A_PLAYER'
    | 'NOT_YOUR_TURN'
    | 'WRONG_PHASE'
    | 'NO_PLAYERS'
    | 'PLAYLIST_UNAVAILABLE'
    | 'PLAYLIST_EMPTY'
    | 'SPOTIFY_AUTH'
    | 'INVALID_SETTINGS'
    | 'PLAYER_NOT_FOUND'
    /** The playlist has too few songs: fewer than `MINIMUM_PLAYLIST_TRACKS`, or fewer than the game mode needs. */
    | 'PLAYLIST_TOO_SHORT';

export type Ack<T = void> = { ok: true; data: T } | { ok: false; error: ErrorCode; message: string };

export interface HostSession {
    code: string;
    hostToken: string;
}

export interface PlayerSession {
    code: string;
    playerId: string;
    playerToken: string;
}

export interface CreateRoomRequest {
    playlistId: string;
    /** Host's Spotify access token. Used once by the server to read the playlist; never stored. */
    accessToken: string;
    /**
     * The room's game settings, in any mode. When missing, the room starts with `DEFAULT_GAME_SETTINGS`.
     * Acks `PLAYLIST_TOO_SHORT`, and creates nothing, when the playlist has fewer than `MINIMUM_PLAYLIST_TRACKS`
     * songs, whatever the mode.
     */
    settings?: GameSettings;
}

export interface ClientToServerEvents {
    'host:create': (req: CreateRoomRequest, ack: (res: Ack<HostSession>) => void) => void;
    'host:resume': (req: HostSession, ack: (res: Ack) => void) => void;
    'host:start': (ack: (res: Ack) => void) => void;
    'host:restart': (ack: (res: Ack) => void) => void;
    /**
     * Replaces the game settings, the mode included. Allowed in the lobby and on game over.
     * Checks `NOT_HOST`, `INVALID_SETTINGS`, `WRONG_PHASE`, then `PLAYLIST_TOO_SHORT`, for a mode that needs
     * more songs than `MINIMUM_PLAYLIST_TRACKS`. No mode does today.
     */
    'host:settings': (req: GameSettings, ack: (res: Ack) => void) => void;
    /** Remove a player from the host's room, in any phase. */
    'host:remove-player': (req: { playerId: string }, ack: (res: Ack) => void) => void;
    'player:join': (req: { code: string; nickname: string }, ack: (res: Ack<PlayerSession>) => void) => void;
    'player:resume': (req: { code: string; playerToken: string }, ack: (res: Ack<PlayerSession>) => void) => void;
    'player:leave': (ack: (res: Ack) => void) => void;
    /**
     * The active player's guess, in the game's mode. Checks the body and a known `mode` (`INVALID_INPUT`),
     * then `NOT_A_PLAYER`, `WRONG_PHASE`, `NOT_YOUR_TURN`, then the guess against the game (`INVALID_INPUT`).
     */
    'player:guess': (req: { guess: Guess }, ack: (res: Ack) => void) => void;
    /** Advance from reveal to the next turn. Allowed for the host and for the next player. */
    'turn:next': (ack: (res: Ack) => void) => void;
}

export interface ServerToClientEvents {
    'room:state': (state: RoomState) => void;
    'room:closed': (payload: { reason: string }) => void;
    /** Sent only to a removed player's sockets, before the next `room:state`. */
    'player:removed': (payload: { reason: string }) => void;
}

/** Served by GET /api/config so one build works wherever the server runs. */
export interface ClientConfig {
    spotifyClientId: string;
    /**
     * The address other devices use to reach this server: PUBLIC_URL when set,
     * otherwise the detected network address and port. The join link and QR code use it.
     */
    publicUrl: string;
    /** Demo mode: built-in playlist, no Spotify login or audio. For development and testing. */
    demoMode: boolean;
}

export const DEMO_PLAYLIST_ID = 'demo';
