import { GameState, Guess, isTimelinePlacementCorrect, RevealedTrack, TurnResult } from '@track-arcade/contracts';
import { GameError, GameMode, GameStart, Shuffle } from '../game-mode';

/** The rules of Timeline, holding the starting song and the row. */
export class TimelineMode implements GameMode {
    readonly mode = 'timeline';

    #row: RevealedTrack[] = [];

    lobby(_start: GameStart): void {
        throw new Error('not implemented');
    }

    begin(_start: GameStart, _shuffle: Shuffle): RevealedTrack[] {
        throw new Error('not implemented');
    }

    /** Judges the gap against the Row, then adds the song to the Row at the nearest valid gap. */
    judge(playerId: string, guess: Guess, track: RevealedTrack): TurnResult {
        if (guess.mode !== 'timeline') throw new GameError('INVALID_INPUT', 'This is a Timeline game.');
        if (!Number.isInteger(guess.gap) || guess.gap < 0 || guess.gap > this.#row.length) {
            throw new GameError('INVALID_INPUT', `The gap must be a whole number from 0 to ${this.#row.length}.`);
        }

        const year = track.releaseYear;
        const correct = isTimelinePlacementCorrect(this.#row, guess.gap, year);

        // The nearest valid gap: the chosen one, clamped between the first and last gaps the year fits.
        const firstValid = this.#row.filter((song) => song.releaseYear < year).length;
        const lastValid = this.#row.filter((song) => song.releaseYear <= year).length;
        const index = Math.min(Math.max(guess.gap, firstValid), lastValid);

        this.#row.splice(index, 0, track);

        return { mode: 'timeline', playerId, correct, track, guess: { mode: 'timeline', gap: guess.gap }, index };
    }

    /** A copy of the Row. */
    toState(): GameState {
        return {
            mode: 'timeline',
            row: this.#row.map((song) => ({ ...song })),
        };
    }
}
