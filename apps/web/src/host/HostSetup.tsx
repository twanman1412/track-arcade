import { ClientConfig, CreateRoomRequest, DEMO_PLAYLIST_ID, HostSession } from '@track-arcade/contracts';
import { FormEvent, useEffect, useState } from 'react';
import { request, RequestError } from '../lib/socket';
import { getAccessToken, isLoggedIn, logout, startLogin } from '../spotify/auth';
import { fetchMyPlaylists, parsePlaylistId, PlaylistSummary } from '../spotify/playlists';
import { Button } from '../ui/Button';
import { PoweredBySpotify } from '../ui/common';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';
import { readRememberedSettings, rememberedSettingsFor, rememberSettings } from './remembered-settings';

/**
 * Creates a room and remembers the settings it was created with. A remembered mode never blocks a new room:
 * when the playlist is too short for it, the room is created as Higher or Lower instead.
 */
async function createRoom(create: CreateRoomRequest): Promise<HostSession> {
    try {
        const session = await request('host:create', create);

        if (create.settings) {
            rememberSettings(create.settings);
        }

        return session;
    } catch (err) {
        const fallsBack =
            err instanceof RequestError &&
            err.code === 'PLAYLIST_TOO_SHORT' &&
            create.settings !== undefined &&
            create.settings.mode !== 'higher-or-lower';
        if (!fallsBack) throw err;

        return createRoom({ ...create, settings: rememberedSettingsFor('higher-or-lower') ?? undefined });
    }
}

interface HostSetupProps {
    config: ClientConfig;
    onCreated: (session: HostSession) => void;
}

/** Spotify login and playlist choice, then creates the room. */
export function HostSetup({ config, onCreated }: HostSetupProps) {
    const [loggedIn, setLoggedIn] = useState(() => isLoggedIn(config.spotifyClientId));
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function create(playlistId: string) {
        setCreating(true);
        setError(null);
        try {
            const accessToken = playlistId === DEMO_PLAYLIST_ID ? 'demo' : await getAccessToken();
            const session = await createRoom({
                playlistId,
                accessToken,
                settings: readRememberedSettings() ?? undefined,
            });

            onCreated(session);
        } catch (err) {
            if (err instanceof RequestError && err.code === 'SPOTIFY_AUTH') {
                logout();
                setLoggedIn(false);
            }
            setError((err as Error).message);
            setCreating(false);
        }
    }

    return (
        <main className={`${ui.page} ${styles.setup}`}>
            <header className={styles.setupHeader}>
                <h1>Host a game</h1>
                <p className={ui.muted}>This screen is the stage: it plays the music and shows the game.</p>
            </header>

            {!loggedIn ? (
                <section className={`${ui.card} ${styles.setupCard}`}>
                    <h2>Log in with Spotify</h2>
                    <p className={ui.muted}>
                        Music plays on this screen through Spotify, which needs Spotify Premium. Players on their phones
                        don&apos;t need an account.
                    </p>
                    {config.spotifyClientId ? (
                        <Button variant="spotify" size="large" onClick={() => void startLogin(config.spotifyClientId)}>
                            Log in with Spotify
                        </Button>
                    ) : (
                        <p className={ui.error}>
                            The server has no SPOTIFY_CLIENT_ID configured. See the server setup guide.
                        </p>
                    )}
                </section>
            ) : (
                <PlaylistPicker
                    disabled={creating}
                    onPick={create}
                    onLogout={() => {
                        logout();
                        setLoggedIn(false);
                    }}
                />
            )}

            {config.demoMode && (
                <section className={`${ui.card} ${styles.setupCard}`}>
                    <h2>Demo mode</h2>
                    <p className={ui.muted}>Play with a built-in list of 20 songs. No Spotify login and no music.</p>
                    <Button variant="ghost" disabled={creating} onClick={() => void create(DEMO_PLAYLIST_ID)}>
                        Use demo playlist
                    </Button>
                </section>
            )}

            {creating && (
                <p className={ui.muted} role="status">
                    Loading playlist…
                </p>
            )}
            {error && (
                <p className={ui.error} role="alert">
                    {error}
                </p>
            )}
            <PoweredBySpotify />
        </main>
    );
}

interface PlaylistPickerProps {
    disabled: boolean;
    onPick: (playlistId: string) => void;
    onLogout: () => void;
}

function PlaylistPicker({ disabled, onPick, onLogout }: PlaylistPickerProps) {
    const [playlists, setPlaylists] = useState<PlaylistSummary[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [link, setLink] = useState('');
    const [linkError, setLinkError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        getAccessToken()
            .then(fetchMyPlaylists)
            .then(
                (list) => active && setPlaylists(list),
                (err: Error) => active && setLoadError(err.message),
            );
        return () => {
            active = false;
        };
    }, []);

    function submitLink(event: FormEvent) {
        event.preventDefault();
        const id = parsePlaylistId(link);
        if (!id) {
            setLinkError('That doesn’t look like a Spotify playlist link.');
            return;
        }
        setLinkError(null);
        onPick(id);
    }

    return (
        <section className={`${ui.card} ${styles.setupCard}`}>
            <div className={styles.pickerHeader}>
                <h2>Pick a playlist</h2>
                <Button variant="ghost" onClick={onLogout}>
                    Log out
                </Button>
            </div>
            <p className={ui.muted}>Spotify only lets this app use playlists you own or collaborate on.</p>

            {loadError && <p className={ui.error}>{loadError}</p>}
            {!playlists && !loadError && <p className={ui.muted}>Loading your playlists…</p>}
            {playlists?.length === 0 && <p className={ui.muted}>You don&apos;t own any playlists yet.</p>}
            {playlists && playlists.length > 0 && (
                <ul className={styles.playlistGrid}>
                    {playlists.map((playlist) => (
                        <li key={playlist.id}>
                            <button
                                type="button"
                                className={styles.playlistTile}
                                disabled={disabled}
                                onClick={() => onPick(playlist.id)}
                            >
                                {playlist.imageUrl ? (
                                    <img src={playlist.imageUrl} alt="" className={styles.playlistImage} />
                                ) : (
                                    <span className={styles.playlistImage} aria-hidden="true" />
                                )}
                                <span className={styles.playlistName}>{playlist.name}</span>
                                {playlist.trackCount !== null && (
                                    <span className={ui.label}>{playlist.trackCount} songs</span>
                                )}
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <form className={styles.linkForm} onSubmit={submitLink}>
                <label className={ui.field}>
                    <span className={ui.label}>Or paste a playlist link</span>
                    <input
                        className={ui.input}
                        value={link}
                        onChange={(e) => setLink(e.target.value)}
                        placeholder="https://open.spotify.com/playlist/…"
                    />
                </label>
                {linkError && <p className={ui.error}>{linkError}</p>}
                <Button type="submit" disabled={disabled || !link.trim()}>
                    Use this playlist
                </Button>
            </form>
        </section>
    );
}
