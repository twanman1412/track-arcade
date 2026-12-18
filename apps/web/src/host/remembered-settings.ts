import { GameSettings, isValidGameSettings } from '@track-arcade/contracts';
import { readJson, writeJson } from '../lib/storage';

const KEY = 'track-arcade:settings';

/**
 * The game settings this host device last used, or null when none are stored
 * or the stored ones fail `isValidGameSettings` at `now`. Never throws.
 */
export function readRememberedSettings(now: Date = new Date()): GameSettings | null {
    const value = readJson<unknown>(localStorage, KEY);
    if (!isValidGameSettings(value, now)) return null;

    return { targetScore: value.targetScore, startingYear: value.startingYear };
}

/** Remembers the game settings on this host device. Never throws. */
export function rememberSettings(settings: GameSettings): void {
    writeJson(localStorage, KEY, settings);
}
