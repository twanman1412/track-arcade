/** Every game mode. */
export type GameModeId = 'higher-or-lower' | 'timeline';

/** Every game mode, in the order the host sees them. */
export const GAME_MODES: readonly GameModeId[] = Object.freeze(['higher-or-lower', 'timeline'] as const);

/** The settings every game mode has. Whole numbers. */
export interface BaseGameSettings {
    readonly mode: GameModeId;
    readonly targetScore: number;
}

export interface HigherOrLowerSettings extends BaseGameSettings {
    readonly mode: 'higher-or-lower';
    /** The comparison year shown for the first song. */
    readonly startingYear: number;
}

export interface TimelineSettings extends BaseGameSettings {
    readonly mode: 'timeline';
}

/** The values the host chooses for the next game of a room: the mode, the target score and the mode's own values. */
export type GameSettings = HigherOrLowerSettings | TimelineSettings;

/** The settings of one game mode. */
export type SettingsOf<M extends GameModeId> = Extract<GameSettings, { mode: M }>;

/** The settings of a room created without any. Frozen, since every room shares it. */
export const DEFAULT_GAME_SETTINGS: Readonly<HigherOrLowerSettings> = Object.freeze({
    mode: 'higher-or-lower',
    targetScore: 10,
    startingYear: 2000,
});

/** The default settings of each game mode. Frozen. */
export const DEFAULT_SETTINGS_BY_MODE: { readonly [M in GameModeId]: Readonly<SettingsOf<M>> } = Object.freeze({
    'higher-or-lower': DEFAULT_GAME_SETTINGS,
    timeline: Object.freeze({ mode: 'timeline', targetScore: 10 }),
});

/** Limits of the game settings. The maximum starting year is the current calendar year, so it is not stored. */
export const GAME_SETTINGS_LIMITS = {
    targetScore: { min: 1, max: 50 },
    startingYear: { min: 1900 },
} as const;

export const NICKNAME_MAX_LENGTH = 20;

/** A Higher or Lower guess: the release year is before or after the comparison year. */
export type Side = 'before' | 'after';

export interface HigherOrLowerGuess {
    mode: 'higher-or-lower';
    side: Side;
}

export interface TimelineGuess {
    mode: 'timeline';
    /** A whole number from 0 to `row.length`. Gap i is just before `row[i]`. */
    gap: number;
}

/** A player's answer on their turn, in the game's mode. */
export type Guess = HigherOrLowerGuess | TimelineGuess;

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

export interface BaseTurnResult {
    playerId: string;
    correct: boolean;
    track: RevealedTrack;
}

export interface HigherOrLowerResult extends BaseTurnResult {
    mode: 'higher-or-lower';
    guess: HigherOrLowerGuess;
    /** The comparison year the guess was made against. */
    previousYear: number;
}

export interface TimelineResult extends BaseTurnResult {
    mode: 'timeline';
    guess: TimelineGuess;
    /**
     * Where the song now sits in `row`. The row the player saw is `row` without it, and
     * `guess.gap` counts within that. When the placement is correct, `index === guess.gap`.
     */
    index: number;
}

/** The outcome of one turn, in the game's mode. */
export type TurnResult = HigherOrLowerResult | TimelineResult;

export interface PlaylistInfo {
    name: string;
    imageUrl: string | null;
    trackCount: number;
}

export interface HigherOrLowerState {
    mode: 'higher-or-lower';
    /** The year the current song is guessed against. Equals `startingYear` in the lobby. */
    comparisonYear: number;
}

export interface TimelineState {
    mode: 'timeline';
    startingSong: RevealedTrack;
    /** Face up, in release order. `[startingSong]` in the lobby; includes the song just placed at a reveal. */
    row: RevealedTrack[];
}

/** The game mode's part of the room state. */
export type GameState = HigherOrLowerState | TimelineState;

/** Full public snapshot of a room. Sent to every client after each change. */
export interface RoomState {
    code: string;
    phase: RoomPhase;
    playlist: PlaylistInfo;
    players: PlayerView[];
    hostConnected: boolean;
    /** The settings of the game in progress, or of the next game in the lobby and on the game-over screen. */
    settings: GameSettings;
    /**
     * The game in progress, the game just ended on the game-over screen, or the next game in the lobby.
     * On the game-over screen, `game.mode` may differ from `settings.mode`.
     */
    game: GameState;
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
export function isGuessCorrect(side: Side, comparisonYear: number, releaseYear: number): boolean {
    if (releaseYear === comparisonYear) return true;
    return side === 'before' ? releaseYear < comparisonYear : releaseYear > comparisonYear;
}

/**
 * A Timeline placement at `gap` is correct when the release year is at least its left
 * neighbour's and at most its right neighbour's, where those neighbours exist.
 */
export function isTimelinePlacementCorrect(
    row: readonly { releaseYear: number }[],
    gap: number,
    releaseYear: number,
): boolean {
    const left = row[gap - 1];
    const right = row[gap];

    return (
        (left === undefined || left.releaseYear <= releaseYear) &&
        (right === undefined || releaseYear <= right.releaseYear)
    );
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
 * True only when `mode` is a known mode, `targetScore` is an integer within its limits, and the
 * mode's own fields are valid: for Higher or Lower, a `startingYear` from its minimum to `now`'s
 * calendar year. Extra fields, including another mode's, are allowed and ignored.
 */
export function isValidGameSettings(value: unknown, now: Date): value is GameSettings {
    if (typeof value !== 'object' || value === null) return false;

    const { mode, targetScore, startingYear } = value as Record<string, unknown>;
    const { targetScore: target, startingYear: year } = GAME_SETTINGS_LIMITS;

    if (!isIntegerWithin(targetScore, target.min, target.max)) return false;

    switch (mode) {
        case 'higher-or-lower':
            return isIntegerWithin(startingYear, year.min, now.getFullYear());
        case 'timeline':
            return true;
        default:
            return false;
    }
}

/** A copy with only the base fields and the fields of `settings.mode`, so extra fields never reach state or storage. */
export function pickGameSettings(settings: GameSettings): GameSettings {
    switch (settings.mode) {
        case 'higher-or-lower':
            return { mode: settings.mode, targetScore: settings.targetScore, startingYear: settings.startingYear };
        case 'timeline':
            return { mode: settings.mode, targetScore: settings.targetScore };
    }
}

function isIntegerWithin(value: unknown, min: number, max: number): boolean {
    return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}
