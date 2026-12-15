import { base64UrlEncode, createPkcePair } from './auth';
import { parsePlaylistId } from './playlists';

describe('parsePlaylistId', () => {
    const id = '37i9dQZF1DXcBWIGoYBM5M';
    it.each([
        [`https://open.spotify.com/playlist/${id}?si=abc`, id],
        [`https://open.spotify.com/intl-nl/playlist/${id}`, id],
        [`spotify:playlist:${id}`, id],
        [id, id],
        ['https://open.spotify.com/album/123', null],
        ['hello', null],
    ])('%s -> %s', (input, expected) => {
        expect(parsePlaylistId(input)).toBe(expected);
    });
});

describe('PKCE', () => {
    it('base64url-encodes without padding or unsafe characters', () => {
        expect(base64UrlEncode(new Uint8Array([251, 255, 191]))).toBe('-_-_');
    });

    it('creates a verifier and its S256 challenge', async () => {
        const { verifier, challenge } = await createPkcePair();
        expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        expect(challenge).toBe(base64UrlEncode(new Uint8Array(digest)));
    });
});
