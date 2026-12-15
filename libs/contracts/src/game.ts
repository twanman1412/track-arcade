/** Fixed v1 rules. Configurable settings are a v1.1 feature. */
export const GAME_RULES = {
    startComparisonYear: 2000,
    targetScore: 10,
} as const;

export const NICKNAME_MAX_LENGTH = 20;

export type Guess = 'before' | 'after';

export type RoomPhase = 'lobby' | 'guessing' | 'reveal' | 'ended';

/** A track as shown to clients while it is being guessed: no release year. */
export interface PublicTrack {
    uri: string;
    name: string;
    artists: string;
    album: string;
    imageUrl: string | null;
}

export interface RevealedTrack extends PublicTrack {
    releaseYear: number;
}

export interface PlayerView {
    id: string;
    nickname: string;
    score: number;
    connected: boolean;
}

export interface TurnResult {
    playerId: string;
    guess: Guess;
    correct: boolean;
    previousYear: number;
    track: RevealedTrack;
}

export interface PlaylistInfo {
    name: string;
    imageUrl: string | null;
    trackCount: number;
}

/** Full public snapshot of a room. Sent to every client after each change. */
export interface RoomState {
    code: string;
    phase: RoomPhase;
    playlist: PlaylistInfo;
    players: PlayerView[];
    hostConnected: boolean;
    targetScore: number;
    comparisonYear: number;
    turnNumber: number;
    /** Whose turn it is while guessing. */
    activePlayerId: string | null;
    /** Who plays next. Set during reveal; this player (or the host) may advance. */
    nextPlayerId: string | null;
    /** The track being played. Present while guessing and during reveal. */
    currentTrack: PublicTrack | null;
    /** The outcome of the last guess. Present during reveal and after a win. */
    lastResult: TurnResult | null;
    winnerIds: string[];
}

/**
 * A guess is correct when the release year is on the guessed side of the
 * comparison year. A release in the comparison year itself counts for both.
 */
export function isGuessCorrect(guess: Guess, comparisonYear: number, releaseYear: number): boolean {
    if (releaseYear === comparisonYear) return true;
    return guess === 'before' ? releaseYear < comparisonYear : releaseYear > comparisonYear;
}

export function normalizeNickname(raw: string): string {
    return raw.trim().replace(/\s+/g, ' ');
}

export function isValidNickname(raw: unknown): raw is string {
    if (typeof raw !== 'string') return false;
    const nickname = normalizeNickname(raw);
    return nickname.length >= 1 && nickname.length <= NICKNAME_MAX_LENGTH;
}
