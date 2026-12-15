import { RoomState } from '@track-arcade/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken } from '../spotify/auth';
import { BrowserPlayer, createBrowserPlayer } from '../spotify/player';

export type PlaybackStatus = 'idle' | 'starting' | 'ready' | 'error';

/**
 * Plays the current song in this tab with the Spotify Web Playback SDK.
 * Browsers block audio until a click, so `activate` must run from a click handler.
 */
export function useHostPlayback(state: RoomState | null) {
    const player = useRef<BrowserPlayer | null>(null);
    const playedUri = useRef<string | null>(null);
    const [status, setStatus] = useState<PlaybackStatus>('idle');
    const [error, setError] = useState<string | null>(null);

    const uri = state?.currentTrack?.uri ?? null;
    const usesSpotify = !!uri && uri.startsWith('spotify:');

    const activate = useCallback(async () => {
        setError(null);
        if (player.current) {
            await player.current.activate();
            return;
        }
        setStatus('starting');
        try {
            const created = await createBrowserPlayer(getAccessToken, setError);
            await created.activate();
            player.current = created;
            playedUri.current = null;
            setStatus('ready');
        } catch (err) {
            setStatus('error');
            setError((err as Error).message);
        }
    }, []);

    useEffect(() => {
        if (status !== 'ready' || !uri || !usesSpotify || playedUri.current === uri) return;
        playedUri.current = uri;
        player.current?.play(uri).catch((err: Error) => setError(err.message));
    }, [status, uri, usesSpotify]);

    useEffect(() => {
        if (state?.phase === 'ended' || state?.phase === 'lobby') {
            playedUri.current = null;
        }
    }, [state?.phase]);

    useEffect(() => () => player.current?.disconnect(), []);

    return {
        status,
        error,
        activate,
        /** True when a song should be playing but the player has not been started by a click yet. */
        needsActivation: usesSpotify && status !== 'ready' && status !== 'starting',
        replay: () => {
            playedUri.current = null;
            setError(null);
            if (uri && player.current) {
                playedUri.current = uri;
                player.current.play(uri).catch((err: Error) => setError(err.message));
            }
        },
    };
}
