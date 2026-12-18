import { ClientConfig, GameSettings, PlayerView } from '@track-arcade/contracts';
import { useCallback, useState } from 'react';
import { useClientConfig } from '../lib/config';
import { joinBaseUrl, joinUrl } from '../lib/join-url';
import { navigate } from '../lib/router';
import { request, useRoomState } from '../lib/socket';
import { isLoggedIn } from '../spotify/auth';
import { Button } from '../ui/Button';
import { Centered, ConnectionStatus } from '../ui/common';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';
import { HostGameOver } from './HostGameOver';
import { HostLobby } from './HostLobby';
import { HostSetup } from './HostSetup';
import { HostStage } from './HostStage';
import { rememberSettings } from './remembered-settings';
import { RemovePlayerDialog } from './RemovePlayerDialog';
import { useHostPlayback } from './use-host-playback';
import { useHostSession } from './use-host-session';

export function HostPage() {
    const configState = useClientConfig();

    // Spotify only accepts 127.0.0.1 (not "localhost") as a plain-http redirect address.
    if (window.location.hostname === 'localhost') {
        window.location.replace(window.location.href.replace('//localhost', '//127.0.0.1'));
        return null;
    }
    if (configState.status === 'loading') {
        return (
            <Centered>
                <p className={ui.muted}>Connecting…</p>
            </Centered>
        );
    }
    if (configState.status === 'error') {
        return (
            <Centered>
                <p className={ui.error}>Can&apos;t reach the Track Arcade server.</p>
                <Button onClick={() => window.location.reload()}>Try again</Button>
            </Centered>
        );
    }
    if (!window.isSecureContext && !configState.config.demoMode) {
        return <InsecureHostNotice />;
    }
    return <HostGame config={configState.config} />;
}

function HostGame({ config }: { config: ClientConfig }) {
    const { session, save, lostReason, clearLostReason } = useHostSession();
    const { state, closedReason, reset, clearClosed } = useRoomState();
    const playback = useHostPlayback(state);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
    const [removing, setRemoving] = useState(false);
    const closeRemoval = useCallback(() => setSelectedPlayerId(null), []);

    const joinBase = joinBaseUrl(config);

    async function run(action: () => Promise<unknown>) {
        setBusy(true);
        setActionError(null);
        try {
            await action();
        } catch (err) {
            setActionError((err as Error).message);
        } finally {
            setBusy(false);
        }
    }

    function changeSettings(settings: GameSettings) {
        setActionError(null);
        request('host:settings', settings).then(
            () => rememberSettings(settings),
            (err: Error) => setActionError(err.message),
        );
    }

    async function removePlayer(playerId: string) {
        setRemoving(true);
        setActionError(null);
        try {
            await request('host:remove-player', { playerId });
        } catch (err) {
            setActionError((err as Error).message);
        } finally {
            setRemoving(false);
            setSelectedPlayerId(null);
        }
    }

    function selectPlayer(player: PlayerView) {
        setSelectedPlayerId(player.id);
    }

    function newRoom() {
        save(null);
        reset();
    }

    if (!session || closedReason) {
        return (
            <>
                {(closedReason || lostReason) && (
                    <p className={`${ui.error} ${styles.notice}`} role="alert">
                        {closedReason ?? lostReason}
                    </p>
                )}
                <HostSetup
                    config={config}
                    onCreated={(created) => {
                        // The room's first state can arrive before this reply, so keep it.
                        clearLostReason();
                        clearClosed();
                        save(created);
                    }}
                />
            </>
        );
    }

    if (!state || state.code !== session.code) {
        return (
            <Centered>
                <ConnectionStatus />
                <p className={ui.muted}>Opening room {session.code}…</p>
                <Button variant="ghost" onClick={newRoom}>
                    Start over
                </Button>
            </Centered>
        );
    }

    // Looked up on every state, so the question closes by itself when the player leaves.
    const selectedPlayer = state.players.find((player) => player.id === selectedPlayerId) ?? null;

    return (
        <main className={`${ui.page} ${styles.host}`}>
            <ConnectionStatus />
            <header className={styles.hostHeader}>
                <button type="button" className={styles.brand} onClick={() => navigate('/')}>
                    Track <span>Arcade</span>
                </button>
                {state.phase !== 'lobby' && <span className={styles.headerCode}>Room {state.code}</span>}
            </header>

            {playback.needsActivation && state.phase !== 'lobby' && (
                <div className={styles.playbackBar} role="status">
                    <span>{playback.error ?? 'Music is paused on this screen.'}</span>
                    <Button onClick={() => void playback.activate()}>Play music here</Button>
                </div>
            )}
            {playback.status === 'ready' && playback.error && (
                <div className={styles.playbackBar} role="alert">
                    <span>{playback.error}</span>
                    <Button variant="ghost" onClick={playback.replay}>
                        Try again
                    </Button>
                </div>
            )}
            {actionError && (
                <p className={`${ui.error} ${styles.notice}`} role="alert">
                    {actionError}
                </p>
            )}

            {state.phase === 'lobby' && (
                <HostLobby
                    state={state}
                    joinBase={joinBase}
                    joinLink={joinUrl(joinBase, state.code)}
                    starting={busy}
                    onSettingsChange={changeSettings}
                    onSelectPlayer={selectPlayer}
                    onStart={() =>
                        void run(async () => {
                            // Starting the player inside the click lets the browser allow audio.
                            if (isLoggedIn(config.spotifyClientId)) await playback.activate();
                            await request('host:start');
                        })
                    }
                />
            )}
            {(state.phase === 'guessing' || state.phase === 'reveal') && (
                <HostStage
                    state={state}
                    onNext={() => void run(() => request('turn:next'))}
                    onSelectPlayer={selectPlayer}
                />
            )}
            {state.phase === 'ended' && (
                <HostGameOver
                    state={state}
                    busy={busy}
                    onPlayAgain={() =>
                        void run(async () => {
                            if (isLoggedIn(config.spotifyClientId)) await playback.activate();
                            await request('host:restart');
                        })
                    }
                    onNewRoom={newRoom}
                    onSettingsChange={changeSettings}
                    onSelectPlayer={selectPlayer}
                />
            )}

            <RemovePlayerDialog
                player={selectedPlayer}
                busy={removing}
                onConfirm={(playerId) => void removePlayer(playerId)}
                onCancel={closeRemoval}
            />
        </main>
    );
}

function InsecureHostNotice() {
    const port = window.location.port ? `:${window.location.port}` : '';
    const local = `http://127.0.0.1${port}/host`;
    return (
        <main className={`${ui.page} ${ui.narrow}`}>
            <Centered>
                <h1>Open the host screen on this computer</h1>
                <p className={ui.muted}>
                    Spotify only allows logging in from a secure address. On the computer running Track Arcade, open:
                </p>
                <p className={styles.roomCode}>{local}</p>
                <p className={ui.muted}>Phones join from any address; only the host screen needs this.</p>
            </Centered>
        </main>
    );
}
