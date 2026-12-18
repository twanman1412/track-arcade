import {
    GameState,
    Guess,
    HigherOrLowerResult,
    HigherOrLowerSettings,
    isGuessCorrect,
    RevealedTrack,
} from '@track-arcade/contracts';
import { GameError, GameMode, GameStart, Shuffle } from '../game-mode';

/** The rules of Higher or Lower, holding the comparison year. */
export class HigherOrLowerMode implements GameMode {
    readonly mode = 'higher-or-lower';
    #comparisonYear = 0;

    constructor(readonly settings: HigherOrLowerSettings) {}

    lobby(_start: GameStart): void {
        throw new Error('not implemented');
    }

    begin(_start: GameStart, _shuffle: Shuffle): RevealedTrack[] {
        throw new Error('not implemented');
    }

    /** Judges the side against the comparison year, which then moves to the song's year. */
    judge(playerId: string, guess: Guess, track: RevealedTrack): HigherOrLowerResult {
        if (guess.mode !== 'higher-or-lower') {
            throw new GameError('INVALID_INPUT', 'This guess is for another game mode.');
        }
        if (guess.side !== 'before' && guess.side !== 'after') {
            throw new GameError('INVALID_INPUT', 'Guess must be "before" or "after".');
        }

        const result: HigherOrLowerResult = {
            mode: 'higher-or-lower',
            playerId,
            guess: { mode: guess.mode, side: guess.side },
            correct: isGuessCorrect(guess.side, this.#comparisonYear, track.releaseYear),
            previousYear: this.#comparisonYear,
            track,
        };
        this.#comparisonYear = track.releaseYear;

        return result;
    }

    /** The comparison year, which is never the current song's year before `judge`. */
    toState(): GameState {
        return { mode: this.mode, comparisonYear: this.#comparisonYear };
    }
}
