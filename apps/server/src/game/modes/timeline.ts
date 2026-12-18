import { GameState, Guess, isTimelinePlacementCorrect, RevealedTrack, TurnResult } from '@track-arcade/contracts';
import { GameError, GameMode, Playlist, Shuffle } from '../game-mode';

/** One song to start the Row and one to place. */
const MINIMUM_TRACKS = 2;

/** The rules of Timeline, holding the starting song and the row. */
export class TimelineMode implements GameMode {
    readonly mode = 'timeline';

    #startingIndex: number | null = null;
    #startingSong: RevealedTrack | null = null;
    #row: RevealedTrack[] = [];

    /** Draws the starting song, kept until the game begins. Needs at least two songs. */
    lobby(playlist: Playlist, shuffle: Shuffle): void {
        this.#drawStartingSong(playlist, shuffle);
    }

    /** Starts the Row with the starting song and plays the rest of the playlist, shuffled. */
    begin(playlist: Playlist, shuffle: Shuffle): RevealedTrack[] {
        const startingIndex = this.#drawStartingSong(playlist, shuffle);

        return shuffle(playlist.tracks.filter((_, i) => i !== startingIndex));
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

    /** Copies of the starting song and the Row. Throws before `lobby` or `begin`. */
    toState(): GameState {
        if (!this.#startingSong) throw new Error('Timeline has no starting song before lobby() or begin().');

        return {
            mode: 'timeline',
            startingSong: { ...this.#startingSong },
            row: this.#row.map((song) => ({ ...song })),
        };
    }

    /** Draws a starting song unless one is drawn, and resets the Row to it. Returns its index in the playlist. */
    #drawStartingSong(playlist: Playlist, shuffle: Shuffle): number {
        if (playlist.tracks.length < MINIMUM_TRACKS) {
            throw new GameError('PLAYLIST_TOO_SHORT', `Timeline needs at least ${MINIMUM_TRACKS} songs.`);
        }

        if (this.#startingIndex === null || !this.#startingSong) {
            this.#startingIndex = shuffle(playlist.tracks.map((_, i) => i))[0];
            this.#startingSong = playlist.tracks[this.#startingIndex];
        }

        this.#row = [this.#startingSong];
        return this.#startingIndex;
    }
}
