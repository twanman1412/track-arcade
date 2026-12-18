import { RevealedTrack, RoomState, TimelineState } from '@track-arcade/contracts';

/** A song from `year`, face up, named after it unless a name is given. */
export function revealedTrack(year: number, name = `Song ${year}`): RevealedTrack {
    return {
        uri: `spotify:track:${name.toLowerCase().replace(/\W+/g, '-')}`,
        name,
        artists: 'Artist',
        album: 'Album',
        imageUrl: null,
        releaseYear: year,
    };
}

/** A Timeline game whose row holds one song per year, in that order. A room in the lobby has `row[0]` as its Starting song. */
export function timelineGame(years: number[]): TimelineState {
    return { mode: 'timeline', row: years.map((year) => revealedTrack(year)) };
}

/** A Higher or Lower room in the lobby with no players, with `overrides` on top. */
export function roomStateFixture(overrides: Partial<RoomState> = {}): RoomState {
    return {
        code: 'ABCD',
        phase: 'lobby',
        playlist: { name: 'Mix', imageUrl: null, trackCount: 10 },
        players: [],
        hostConnected: true,
        settings: { mode: 'higher-or-lower', targetScore: 10 },
        startingSong: revealedTrack(2000, 'Starting song'),
        game: { mode: 'higher-or-lower', comparisonYear: 2000 },
        turnNumber: 0,
        activePlayerId: null,
        nextPlayerId: null,
        currentTrack: null,
        lastResult: null,
        winnerIds: [],
        ...overrides,
    };
}
