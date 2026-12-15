export interface PlaylistSummary {
    id: string;
    name: string;
    imageUrl: string | null;
    trackCount: number | null;
}

interface SpotifyPlaylist {
    id: string;
    name: string;
    collaborative?: boolean;
    owner?: { id?: string };
    images?: { url: string }[] | null;
    items?: { total?: number } | null;
    tracks?: { total?: number } | null;
}

/** Accepts a playlist link, a spotify:playlist: URI or a bare id. */
export function parsePlaylistId(input: string): string | null {
    const text = input.trim();
    const match =
        /^spotify:playlist:([A-Za-z0-9]+)$/.exec(text) ??
        /open\.spotify\.com\/(?:[a-z-]+\/)?playlist\/([A-Za-z0-9]+)/.exec(text) ??
        /^([A-Za-z0-9]{22})$/.exec(text);
    return match ? match[1] : null;
}

/**
 * The user's playlists that Spotify lets this app read: ones they own or
 * collaborate on (Development Mode restriction since February 2026).
 */
export async function fetchMyPlaylists(accessToken: string): Promise<PlaylistSummary[]> {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const me = await getJson<{ id: string }>('https://api.spotify.com/v1/me', headers);
    const result: PlaylistSummary[] = [];
    let url: string | null = 'https://api.spotify.com/v1/me/playlists?limit=50';
    while (url && result.length < 200) {
        const page: { items: (SpotifyPlaylist | null)[]; next: string | null } = await getJson(url, headers);
        for (const playlist of page.items) {
            if (!playlist || (playlist.owner?.id !== me.id && !playlist.collaborative)) continue;
            result.push({
                id: playlist.id,
                name: playlist.name,
                imageUrl: playlist.images?.[0]?.url ?? null,
                trackCount: playlist.items?.total ?? playlist.tracks?.total ?? null,
            });
        }
        url = page.next;
    }
    return result;
}

async function getJson<T>(url: string, headers: Record<string, string>): Promise<T> {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`Spotify returned an error (${res.status}).`);
    return res.json();
}
