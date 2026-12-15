import { parseReleaseYear, SpotifyService, toTrack } from './spotify.service';

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const songItem = (name: string, date: string) => ({
    item: {
        type: 'track',
        uri: `spotify:track:${name}`,
        name,
        artists: [{ name: 'A' }, { name: 'B' }],
        album: { name: 'Album', release_date: date, images: [{ url: 'https://img/1' }] },
    },
});

describe('parseReleaseYear', () => {
    it.each([
        ['1994', 1994],
        ['1994-05', 1994],
        ['1994-05-17', 1994],
        ['0000', null],
        ['', null],
        [undefined, null],
    ])('%s -> %s', (input, expected) => {
        expect(parseReleaseYear(input)).toBe(expected);
    });
});

describe('toTrack', () => {
    it('maps a playlist item to a track', () => {
        expect(toTrack(songItem('Song', '1999-01-01'))).toEqual({
            uri: 'spotify:track:Song',
            name: 'Song',
            artists: 'A, B',
            album: 'Album',
            imageUrl: 'https://img/1',
            releaseYear: 1999,
        });
    });

    it('skips episodes, local files, removed items and missing dates', () => {
        expect(toTrack({ item: null })).toBeNull();
        expect(toTrack({ item: { ...songItem('X', '1999').item, type: 'episode' } })).toBeNull();
        expect(toTrack({ item: { ...songItem('X', '1999').item, is_local: true } })).toBeNull();
        expect(toTrack(songItem('X', ''))).toBeNull();
    });
});

describe('SpotifyService.fetchPlaylist', () => {
    const fetchMock = jest.fn();
    const service = new SpotifyService();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as unknown as typeof fetch;
    });

    it('reads metadata and follows pagination on the /items endpoint', async () => {
        fetchMock
            .mockResolvedValueOnce(jsonResponse(200, { name: 'Mix', images: [{ url: 'https://cover' }] }))
            .mockResolvedValueOnce(
                jsonResponse(200, { items: [songItem('One', '1990')], next: 'https://api.spotify.com/v1/next' }),
            )
            .mockResolvedValueOnce(jsonResponse(200, { items: [songItem('Two', '2001-02-03')], next: null }));

        const playlist = await service.fetchPlaylist('abc', 'token');

        expect(playlist.name).toBe('Mix');
        expect(playlist.imageUrl).toBe('https://cover');
        expect(playlist.tracks.map((t) => t.name)).toEqual(['One', 'Two']);
        expect(fetchMock.mock.calls[1][0]).toContain('/playlists/abc/items');
        expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer token');
        expect(fetchMock.mock.calls[2][0]).toBe('https://api.spotify.com/v1/next');
    });

    it('explains the owned-playlists restriction on 403', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(403, { error: { status: 403 } }));
        await expect(service.fetchPlaylist('abc', 'token')).rejects.toMatchObject({
            code: 'PLAYLIST_UNAVAILABLE',
            message: expect.stringContaining('own or collaborate'),
        });
    });

    it('reports an expired login on 401', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(401, {}));
        await expect(service.fetchPlaylist('abc', 'token')).rejects.toMatchObject({ code: 'SPOTIFY_AUTH' });
    });

    it('fails when no playable songs are left', async () => {
        fetchMock
            .mockResolvedValueOnce(jsonResponse(200, { name: 'Mix' }))
            .mockResolvedValueOnce(jsonResponse(200, { items: [{ item: null }], next: null }));
        await expect(service.fetchPlaylist('abc', 'token')).rejects.toMatchObject({ code: 'PLAYLIST_EMPTY' });
    });
});
