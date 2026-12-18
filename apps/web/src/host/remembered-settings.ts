import { GAME_MODES, GameModeId, GameSettings, isValidGameSettings, pickGameSettings } from '@track-arcade/contracts';
import { readJson, writeJson } from '../lib/storage';

const KEY = 'track-arcade:settings';

/** What is stored: the last mode used, and the last settings of each mode. Read as `unknown`, since storage may hold anything. */
interface Remembered {
    readonly mode: unknown;
    readonly byMode: Readonly<Record<string, unknown>>;
}

/**
 * The game settings this host device last used, or null when none are stored
 * or the stored ones fail `isValidGameSettings`. A stored `startingYear`, from
 * before the Starting song, is dropped whatever its value. Never throws.
 */
export function readRememberedSettings(): GameSettings | null {
    const { mode: stored } = readRemembered();
    const mode = GAME_MODES.find((id) => id === stored);
    if (!mode) return null;

    return rememberedSettingsFor(mode);
}

/** The settings this host device last used for `mode`, or null when none pass `isValidGameSettings`. Never throws. */
export function rememberedSettingsFor(mode: GameModeId): GameSettings | null {
    const settings = readRemembered().byMode[mode];
    if (!isValidGameSettings(settings) || settings.mode !== mode) return null;

    return pickGameSettings(settings);
}

/** Remembers the game settings on this host device, keeping the last settings of the other modes. Never throws. */
export function rememberSettings(settings: GameSettings): void {
    const { byMode } = readRemembered();

    writeJson(localStorage, KEY, {
        mode: settings.mode,
        byMode: { ...byMode, [settings.mode]: pickGameSettings(settings) },
    });
}

/** The stored value, reading the shape from before game modes, `{ targetScore, startingYear }`, as Higher or Lower with that target score. */
function readRemembered(): Remembered {
    const value = readJson<unknown>(localStorage, KEY);
    if (!isObject(value)) return { mode: null, byMode: {} };

    if (!('byMode' in value)) {
        return { mode: 'higher-or-lower', byMode: { 'higher-or-lower': { ...value, mode: 'higher-or-lower' } } };
    }

    return { mode: value['mode'], byMode: isObject(value['byMode']) ? value['byMode'] : {} };
}

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
