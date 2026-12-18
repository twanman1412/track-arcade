import { Playlist } from '../game/game-mode';

const songs: [name: string, artists: string, year: number][] = [
    ['Respect', 'Aretha Franklin', 1967],
    ['Bohemian Rhapsody', 'Queen', 1975],
    ['Dancing Queen', 'ABBA', 1976],
    ['Billie Jean', 'Michael Jackson', 1982],
    ['Take On Me', 'a-ha', 1985],
    ['Like a Prayer', 'Madonna', 1989],
    ['Smells Like Teen Spirit', 'Nirvana', 1991],
    ['Wonderwall', 'Oasis', 1995],
    ['Torn', 'Natalie Imbruglia', 1997],
    ['Believe', 'Cher', 1998],
    ['Oops!... I Did It Again', 'Britney Spears', 2000],
    ['Hey Ya!', 'OutKast', 2003],
    ['Mr. Brightside', 'The Killers', 2004],
    ['Crazy', 'Gnarls Barkley', 2006],
    ['Rolling in the Deep', 'Adele', 2010],
    ['Get Lucky', 'Daft Punk', 2013],
    ['Uptown Funk', 'Mark Ronson, Bruno Mars', 2014],
    ['Shape of You', 'Ed Sheeran', 2017],
    ['Blinding Lights', 'The Weeknd', 2019],
    ['Flowers', 'Miley Cyrus', 2023],
];

/** Built-in playlist for DEMO_MODE: lets the game run without a Spotify account. */
export const DEMO_PLAYLIST: Playlist = {
    name: 'Demo Mix',
    imageUrl: null,
    tracks: songs.map(([name, artists, releaseYear], i) => ({
        uri: `demo:track:${i}`,
        name,
        artists,
        album: name,
        imageUrl: null,
        releaseYear,
    })),
};
