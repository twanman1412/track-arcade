import { RevealedTrack } from '@track-arcade/contracts';
import { GameStart, Playlist, Shuffle } from './game-mode';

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

/** The start of a game on `playlist` with `tracks[index]` as the Starting song, taken out of the deck by position. */
export function startOf(playlist: Playlist, index = 0): GameStart {
    return {
        startingSong: playlist.tracks[index],
        deck: playlist.tracks.filter((_, i) => i !== index),
    };
}
