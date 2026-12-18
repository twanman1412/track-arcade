import { RevealedTrack } from '@track-arcade/contracts';

/** The accessible name of the gap at `gap` in `row`: 'Place before 1985', 'Place between 1985 and 1991', 'Place after 1991'. */
export function gapLabel(row: readonly RevealedTrack[], gap: number): string {
    if (gap === 0) return `Place before ${row[0].releaseYear}`;
    if (gap === row.length) return `Place after ${row[gap - 1].releaseYear}`;

    return `Place between ${row[gap - 1].releaseYear} and ${row[gap].releaseYear}`;
}

/** The row as the player saw it: `row` without the song placed at `index`. */
export function rowWithout(row: readonly RevealedTrack[], index: number): RevealedTrack[] {
    return row.filter((_, i) => i !== index);
}
