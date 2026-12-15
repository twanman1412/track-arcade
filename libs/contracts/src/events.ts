import type { Guess, RoomState } from './game';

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
    | 'SPOTIFY_AUTH';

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
}

export interface ClientToServerEvents {
    'host:create': (req: CreateRoomRequest, ack: (res: Ack<HostSession>) => void) => void;
    'host:resume': (req: HostSession, ack: (res: Ack) => void) => void;
    'host:start': (ack: (res: Ack) => void) => void;
    'host:restart': (ack: (res: Ack) => void) => void;
    'player:join': (req: { code: string; nickname: string }, ack: (res: Ack<PlayerSession>) => void) => void;
    'player:resume': (req: { code: string; playerToken: string }, ack: (res: Ack<PlayerSession>) => void) => void;
    'player:leave': (ack: (res: Ack) => void) => void;
    'player:guess': (req: { guess: Guess }, ack: (res: Ack) => void) => void;
    /** Advance from reveal to the next turn. Allowed for the host and for the next player. */
    'turn:next': (ack: (res: Ack) => void) => void;
}

export interface ServerToClientEvents {
    'room:state': (state: RoomState) => void;
    'room:closed': (payload: { reason: string }) => void;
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
