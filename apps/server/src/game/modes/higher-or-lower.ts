import { GameState, HigherOrLowerSettings, RevealedTrack, TurnResult } from '@track-arcade/contracts';
import { GameMode } from '../game-mode';

/** The rules of Higher or Lower, holding the comparison year. */
export class HigherOrLowerMode implements GameMode {
    readonly mode = 'higher-or-lower';

    constructor(readonly settings: HigherOrLowerSettings) {}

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
