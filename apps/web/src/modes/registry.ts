import { GameModeId } from '@track-arcade/contracts';
import { HIGHER_OR_LOWER_ENTRY } from './higher-or-lower/entry';
import { TIMELINE_ENTRY } from './timeline/entry';
import { GameModeEntry } from './types';

/** The registry entry of every game mode. */
export const GAME_MODE_ENTRIES: { readonly [M in GameModeId]: GameModeEntry } = Object.freeze({
    'higher-or-lower': HIGHER_OR_LOWER_ENTRY,
    timeline: TIMELINE_ENTRY,
});

/** The registry entry of a game mode. */
export function modeEntry(id: GameModeId): GameModeEntry {
    return GAME_MODE_ENTRIES[id];
}
