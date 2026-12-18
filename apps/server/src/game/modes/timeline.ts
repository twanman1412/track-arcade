import { GameState, RevealedTrack, TurnResult } from '@track-arcade/contracts';
import { GameMode } from '../game-mode';

/** The rules of Timeline, holding the starting song and the row. */
export class TimelineMode implements GameMode {
    readonly mode = 'timeline';

    lobby(): void {
        throw new Error('not implemented');
    }

    begin(): RevealedTrack[] {
        throw new Error('not implemented');
    }

    judge(): TurnResult {
        throw new Error('not implemented');
    }

    toState(): GameState {
        throw new Error('not implemented');
    }
}
