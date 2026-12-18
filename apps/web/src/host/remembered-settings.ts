import { GameModeId, GameSettings, isValidGameSettings, pickGameSettings } from '@track-arcade/contracts';
import { readJson, writeJson } from '../lib/storage';

const KEY = 'track-arcade:settings';

// Shim until settings are remembered per mode: only Higher or Lower settings are stored, in the old
// `{ targetScore, startingYear }` shape.

/**
 * The game settings this host device last used, or null when none are stored
 * or the stored ones fail `isValidGameSettings` at `now`. Never throws.
 */
export function readRememberedSettings(now: Date = new Date()): GameSettings | null {
    return rememberedSettingsFor('higher-or-lower', now);
}

/** The settings this host device last used for `mode`, or null when none pass `isValidGameSettings` at `now`. Never throws. */
export function rememberedSettingsFor(mode: GameModeId, now: Date = new Date()): GameSettings | null {
    if (mode !== 'higher-or-lower') return null;

    const value = readJson<unknown>(localStorage, KEY);
    if (typeof value !== 'object' || value === null) return null;

    const settings: unknown = { ...value, mode };
    return isValidGameSettings(settings, now) ? pickGameSettings(settings) : null;
}

/** Remembers the game settings on this host device. Never throws. */
export function rememberSettings(settings: GameSettings): void {
    if (settings.mode !== 'higher-or-lower') return;

    writeJson(localStorage, KEY, { targetScore: settings.targetScore, startingYear: settings.startingYear });
}
