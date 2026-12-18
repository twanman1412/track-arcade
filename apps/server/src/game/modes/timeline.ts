import { GameState, Guess, isTimelinePlacementCorrect, RevealedTrack, TurnResult } from '@track-arcade/contracts';
import { GameError, GameMode, GameStart, Shuffle } from '../game-mode';

/** The rules of Timeline, holding the Row, which starts as the Starting song alone. */
export class TimelineMode implements GameMode {
    readonly mode = 'timeline';

    /** Null before `lobby` or `begin`. */
    #row: RevealedTrack[] | null = null;

    /** Starts the Row as the Starting song alone. Never throws: Room checks the playlist minimum, so `deck` is never empty. */
    lobby(start: GameStart): void {
        this.#row = [start.startingSong];
    }

    /** Starts the Row as the Starting song alone and returns the deck shuffled. */
    begin(start: GameStart, shuffle: Shuffle): RevealedTrack[] {
        this.lobby(start);

        return shuffle([...start.deck]);
    }

    /** Judges the gap against the Row, then adds the song to the Row at the nearest valid gap. */
    judge(playerId: string, guess: Guess, track: RevealedTrack): TurnResult {
        const row = this.#started();
        if (guess.mode !== 'timeline') throw new GameError('INVALID_INPUT', 'This is a Timeline game.');
        if (!Number.isInteger(guess.gap) || guess.gap < 0 || guess.gap > row.length) {
            throw new GameError('INVALID_INPUT', `The gap must be a whole number from 0 to ${row.length}.`);
        }

        const year = track.releaseYear;
        const correct = isTimelinePlacementCorrect(row, guess.gap, year);

        // The nearest valid gap: the chosen one, clamped between the first and last gaps the year fits.
        const firstValid = row.filter((song) => song.releaseYear < year).length;
        const lastValid = row.filter((song) => song.releaseYear <= year).length;
        const index = Math.min(Math.max(guess.gap, firstValid), lastValid);

        row.splice(index, 0, track);

        return { mode: 'timeline', playerId, correct, track, guess: { mode: 'timeline', gap: guess.gap }, index };
    }

    /** A copy of the Row. Throws before `lobby` or `begin`. */
    toState(): GameState {
        return {
            mode: 'timeline',
            row: this.#started().map((song) => ({ ...song })),
        };
    }

    #started(): RevealedTrack[] {
        if (!this.#row) throw new Error('The Timeline game has not been prepared: call lobby or begin first.');

        return this.#row;
    }
}
