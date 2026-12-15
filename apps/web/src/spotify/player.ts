/* Minimal typing for the Spotify Web Playback SDK. */
interface SdkPlayer {
    connect(): Promise<boolean>;
    disconnect(): void;
    activateElement(): Promise<void>;
    pause(): Promise<void>;
    addListener(event: 'ready' | 'not_ready', cb: (data: { device_id: string }) => void): void;
    addListener(event: string, cb: (data: { message: string }) => void): void;
}

declare global {
    interface Window {
        onSpotifyWebPlaybackSDKReady?: () => void;
        Spotify?: {
            Player: new (options: {
                name: string;
                getOAuthToken: (cb: (token: string) => void) => void;
                volume?: number;
            }) => SdkPlayer;
        };
    }
}

const SDK_URL = 'https://sdk.scdn.co/spotify-player.js';
let sdkLoading: Promise<void> | null = null;

function loadSdk(): Promise<void> {
    if (window.Spotify) return Promise.resolve();
    sdkLoading ??= new Promise<void>((resolve, reject) => {
        window.onSpotifyWebPlaybackSDKReady = () => resolve();
        const script = document.createElement('script');
        script.src = SDK_URL;
        script.async = true;
        script.onerror = () => {
            sdkLoading = null;
            reject(new Error('Could not load the Spotify player.'));
        };
        document.body.appendChild(script);
    });
    return sdkLoading;
}

export interface BrowserPlayer {
    /** Call from a click handler: browsers only allow audio after a user gesture. */
    activate(): Promise<void>;
    play(uri: string): Promise<void>;
    pause(): Promise<void>;
    disconnect(): void;
}

/** Creates a Spotify Connect device in this browser tab. Requires Spotify Premium. */
export async function createBrowserPlayer(
    getToken: () => Promise<string>,
    onError: (message: string) => void,
): Promise<BrowserPlayer> {
    await loadSdk();
    const Spotify = window.Spotify;
    if (!Spotify) throw new Error('Could not load the Spotify player.');

    const sdk = new Spotify.Player({
        name: 'Track Arcade',
        volume: 0.8,
        getOAuthToken: (cb) => {
            getToken().then(cb, (error: Error) => onError(error.message));
        },
    });

    // The device ID changes when Spotify drops an idle device and the SDK reconnects,
    // so keep the latest one and wait for a new one while the device is offline.
    let deviceId: string | null = null;
    let waiters: Array<{ resolve: (id: string) => void; reject: (error: Error) => void }> = [];
    const settle = (result: { id: string } | { error: Error }) => {
        const pending = waiters;
        waiters = [];
        for (const waiter of pending) {
            if ('id' in result) waiter.resolve(result.id);
            else waiter.reject(result.error);
        }
    };

    sdk.addListener('ready', ({ device_id }) => {
        deviceId = device_id;
        settle({ id: device_id });
    });
    sdk.addListener('not_ready', () => {
        deviceId = null;
    });
    sdk.addListener('initialization_error', ({ message }) => settle({ error: new Error(message) }));
    sdk.addListener('authentication_error', () =>
        settle({ error: new Error('Spotify rejected the login. Log in again.') }),
    );
    sdk.addListener('account_error', () => settle({ error: new Error('Playing music needs Spotify Premium.') }));
    sdk.addListener('playback_error', ({ message }) => onError(message));

    function waitForDevice(): Promise<string> {
        if (deviceId) return Promise.resolve(deviceId);
        const next = new Promise<string>((resolve, reject) => waiters.push({ resolve, reject }));
        return withTimeout(next, 15_000, 'The Spotify player did not start in time.');
    }

    async function connect(): Promise<string> {
        const ready = waitForDevice();
        if (!(await sdk.connect())) throw new Error('Could not connect the Spotify player.');
        return ready;
    }

    /** Spotify forgets idle browser devices; reconnecting registers this tab again. */
    async function reconnect(): Promise<string> {
        deviceId = null;
        sdk.disconnect();
        return connect();
    }

    async function startSong(id: string, uri: string): Promise<Response> {
        const token = await getToken();
        return fetch(`https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(id)}`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ uris: [uri] }),
        });
    }

    await connect();

    return {
        activate: () => sdk.activateElement(),
        async play(uri) {
            let res = await startSong(deviceId ?? (await reconnect()), uri);
            if (res.status === 404) res = await startSong(await reconnect(), uri);
            if (!res.ok) {
                throw new Error(
                    res.status === 403
                        ? 'Playing music needs Spotify Premium.'
                        : `Spotify could not play the song (${res.status}).`,
                );
            }
        },
        pause: () => sdk.pause(),
        disconnect: () => sdk.disconnect(),
    };
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(message)), ms))]);
}
