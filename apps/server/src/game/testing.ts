import { RevealedTrack } from '@track-arcade/contracts';
import { Playlist, Shuffle } from './game-mode';

/** A song from `year`, named after it unless a name is given. */
export function trackOf(year: number, name = `Song ${year}`): RevealedTrack {
    return {
        uri: `spotify:track:${name.toLowerCase().replace(/\W+/g, '-')}`,
        name,
        artists: 'Test Artist',
        album: 'Test Album',
        imageUrl: null,
        releaseYear: year,
    };
}

/** A playlist with one song per year, in that order. */
export function playlistOf(years: number[]): Playlist {
    return { name: 'Test playlist', imageUrl: null, tracks: years.map((year, i) => trackOf(year, `Song ${i + 1}`)) };
}

/** A shuffle that keeps the order, so tests can predict the starting song and the deck. */
export const inOrder: Shuffle = (items) => [...items];
