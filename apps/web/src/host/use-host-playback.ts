import { RoomState } from '@track-arcade/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { modeEntry } from '../modes/registry';
import { getAccessToken } from '../spotify/auth';
import { BrowserPlayer, createBrowserPlayer } from '../spotify/player';

export type PlaybackStatus = 'idle' | 'starting' | 'ready' | 'error';

/** The song the big screen plays: the mode's lobby song in the lobby, then the current song. */
function songUri(state: RoomState | null): string | null {
    if (!state) return null;
    if (state.phase === 'lobby') return modeEntry(state.game.mode).lobbyTrack(state.game)?.uri ?? null;

    return state.currentTrack?.uri ?? null;
}

/**
 * Plays the lobby song, then the current song, in this tab with the Spotify Web Playback SDK.
 * Browsers block audio until a click, so `activate` must run from a click handler.
 */
export function useHostPlayback(state: RoomState | null) {
    const player = useRef<BrowserPlayer | null>(null);
    const playedUri = useRef<string | null>(null);
    const [status, setStatus] = useState<PlaybackStatus>('idle');
    const [error, setError] = useState<string | null>(null);

    const uri = songUri(state);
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

    // A lobby that loses its lobby song, such as Timeline switched to Higher or Lower, stops the music.
    useEffect(() => {
        if (state?.phase !== 'lobby' || uri || !playedUri.current) return;

        playedUri.current = null;
        player.current?.pause().catch((err: Error) => setError(err.message));
    }, [state?.phase, uri]);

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
        /** True when a song, in the lobby or in the game, should be playing but the player has not been started by a click yet. */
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
