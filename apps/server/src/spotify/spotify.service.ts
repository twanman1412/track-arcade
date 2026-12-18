import { Injectable, Logger } from '@nestjs/common';
import { RevealedTrack } from '@track-arcade/contracts';
import { GameError, Playlist } from '../game/game-mode';

const API = 'https://api.spotify.com/v1';
const ITEM_FIELDS = 'next,items(item(type,uri,name,is_local,artists(name),album(name,release_date,images)))';

interface SpotifyImage {
    url: string;
}

interface SpotifyPlaylistItem {
    item: {
        type?: string;
        uri?: string;
        name?: string;
        is_local?: boolean;
        artists?: { name: string }[];
        album?: { name?: string; release_date?: string; images?: SpotifyImage[] };
    } | null;
}

/** Parses Spotify release dates ("1994", "1994-05" or "1994-05-17"). */
export function parseReleaseYear(releaseDate: string | undefined): number | null {
    const match = /^(\d{4})/.exec(releaseDate ?? '');
    if (!match) return null;
    const year = Number(match[1]);
    return year > 0 ? year : null;
}

export function toTrack(entry: SpotifyPlaylistItem): RevealedTrack | null {
    const item = entry.item;
    if (!item || item.type !== 'track' || item.is_local || !item.uri || !item.name) return null;
    const releaseYear = parseReleaseYear(item.album?.release_date);
    if (releaseYear === null) return null;
    return {
        uri: item.uri,
        name: item.name,
        artists: (item.artists ?? []).map((a) => a.name).join(', '),
        album: item.album?.name ?? '',
        imageUrl: item.album?.images?.[0]?.url ?? null,
        releaseYear,
    };
}

/**
 * Reads playlists with the host's access token. Runs on the server so release
 * years never reach a browser before they are revealed.
 */
@Injectable()
export class SpotifyService {
    private readonly logger = new Logger(SpotifyService.name);

    async fetchPlaylist(playlistId: string, accessToken: string): Promise<Playlist> {
        const id = encodeURIComponent(playlistId);
        const meta = await this.get<{ name: string; images?: SpotifyImage[] | null }>(
            `${API}/playlists/${id}?fields=name,images`,
            accessToken,
        );

        const tracks: RevealedTrack[] = [];
        let url: string | null =
            `${API}/playlists/${id}/items?limit=50&additional_types=track&fields=${encodeURIComponent(ITEM_FIELDS)}`;
        while (url) {
            const page: { items: SpotifyPlaylistItem[]; next: string | null } = await this.get(url, accessToken);
            for (const entry of page.items) {
                const track = toTrack(entry);
                if (track) tracks.push(track);
            }
            url = page.next;
        }

        if (tracks.length === 0) {
            throw new GameError('PLAYLIST_EMPTY', 'This playlist has no playable songs.');
        }
        this.logger.log(`Loaded playlist "${meta.name}" with ${tracks.length} songs`);
        return { name: meta.name, imageUrl: meta.images?.[0]?.url ?? null, tracks };
    }

    private async get<T>(url: string, accessToken: string): Promise<T> {
        let res: Response;
        try {
            res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
        } catch (error) {
            this.logger.warn(`Spotify request failed: ${String(error)}`);
            throw new GameError('PLAYLIST_UNAVAILABLE', 'Could not reach Spotify. Try again.');
        }
        if (res.ok) return (await res.json()) as T;

        this.logger.warn(`Spotify returned ${res.status} for ${url.split('?')[0]}`);
        if (res.status === 401) {
            throw new GameError('SPOTIFY_AUTH', 'Your Spotify login expired. Log in again.');
        }
        if (res.status === 403 || res.status === 404) {
            throw new GameError(
                'PLAYLIST_UNAVAILABLE',
                'Spotify only lets this app read playlists you own or collaborate on.',
            );
        }
        throw new GameError('PLAYLIST_UNAVAILABLE', `Spotify returned an error (${res.status}).`);
    }
}
