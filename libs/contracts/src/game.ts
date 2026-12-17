/** The values the host chooses for the next game of a room. Both are whole numbers. */
export interface GameSettings {
    readonly targetScore: number;
    readonly startingYear: number;
}

/** The settings of a room created without any. Frozen, since every room shares it. */
export const DEFAULT_GAME_SETTINGS: Readonly<GameSettings> = Object.freeze({
    targetScore: 10,
    startingYear: 2000,
});

/** Limits of the game settings. The maximum starting year is the current calendar year, so it is not stored. */
export const GAME_SETTINGS_LIMITS = {
    targetScore: { min: 1, max: 50 },
    startingYear: { min: 1900 },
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
    /** The settings of the game in progress, or of the next game in the lobby and on the game-over screen. */
    settings: GameSettings;
    /** Equals `settings.startingYear` while the phase is `lobby`. */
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

/**
 * True only for an object whose `targetScore` and `startingYear` are integers within
 * `GAME_SETTINGS_LIMITS`, with `now`'s calendar year as the maximum starting year.
 * Extra fields are allowed.
 */
export function isValidGameSettings(value: unknown, now: Date): value is GameSettings {
    if (typeof value !== 'object' || value === null) return false;

    const { targetScore, startingYear } = value as Record<string, unknown>;
    const { targetScore: target, startingYear: year } = GAME_SETTINGS_LIMITS;

    return (
        isIntegerWithin(targetScore, target.min, target.max) &&
        isIntegerWithin(startingYear, year.min, now.getFullYear())
    );
}

function isIntegerWithin(value: unknown, min: number, max: number): boolean {
    return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}
