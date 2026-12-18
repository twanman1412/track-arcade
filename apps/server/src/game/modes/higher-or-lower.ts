import {
    GameState,
    Guess,
    HigherOrLowerResult,
    HigherOrLowerSettings,
    isGuessCorrect,
    RevealedTrack,
} from '@track-arcade/contracts';
import { GameError, GameMode, GameStart, Shuffle } from '../game-mode';

/** The rules of Higher or Lower, holding the comparison year. No setting decides it: it starts at the Starting song's year. */
export class HigherOrLowerMode implements GameMode {
    readonly mode = 'higher-or-lower';
    /** Null before `lobby` or `begin`. */
    #comparisonYear: number | null = null;

    constructor(readonly settings: HigherOrLowerSettings) {}

    /** Shows the Starting song's year as the comparison year. Never throws: Room checks the playlist's minimum. */
    lobby(start: GameStart): void {
        this.#comparisonYear = start.startingSong.releaseYear;
    }

    /** Starts at the Starting song's year and plays the whole deck, shuffled. */
    begin(start: GameStart, shuffle: Shuffle): RevealedTrack[] {
        this.#comparisonYear = start.startingSong.releaseYear;

        return shuffle([...start.deck]);
    }

    /** Judges the side against the comparison year, which then moves to the song's year. */
    judge(playerId: string, guess: Guess, track: RevealedTrack): HigherOrLowerResult {
        if (guess.mode !== 'higher-or-lower') {
            throw new GameError('INVALID_INPUT', 'This guess is for another game mode.');
        }
        if (guess.side !== 'before' && guess.side !== 'after') {
            throw new GameError('INVALID_INPUT', 'Guess must be "before" or "after".');
        }

        const previousYear = this.#requireComparisonYear();
        const result: HigherOrLowerResult = {
            mode: 'higher-or-lower',
            playerId,
            guess: { mode: guess.mode, side: guess.side },
            correct: isGuessCorrect(guess.side, previousYear, track.releaseYear),
            previousYear,
            track,
        };
        this.#comparisonYear = track.releaseYear;

        return result;
    }

    /** The comparison year, which is never the current song's year before `judge`. */
    toState(): GameState {
        return { mode: this.mode, comparisonYear: this.#requireComparisonYear() };
    }

    #requireComparisonYear(): number {
        if (this.#comparisonYear === null) throw new Error('Call lobby or begin first.');

        return this.#comparisonYear;
    }
}
