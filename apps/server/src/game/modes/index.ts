import { GameSettings } from '@track-arcade/contracts';
import { GameMode } from '../game-mode';
import { HigherOrLowerMode } from './higher-or-lower';
import { TimelineMode } from './timeline';

/** The rules module for `settings.mode`, holding a new game. */
export function createGameMode(settings: GameSettings): GameMode {
    switch (settings.mode) {
        case 'higher-or-lower':
            return new HigherOrLowerMode(settings);
        case 'timeline':
            return new TimelineMode();
    }
}
