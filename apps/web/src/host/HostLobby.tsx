import { GameSettings, PlayerView, RoomState } from '@track-arcade/contracts';
import { QRCodeSVG } from 'qrcode.react';
import { useId } from 'react';
import { modeEntry } from '../modes/registry';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import { GameSettingsForm } from './GameSettingsForm';
import styles from './host.module.css';
import { SongCard } from './SongCard';

interface HostLobbyProps {
    state: RoomState;
    joinLink: string;
    joinBase: string;
    starting: boolean;
    onStart: () => void;
    /** Called with valid settings as the host changes them. */
    onSettingsChange: (settings: GameSettings) => void;
    /** When given, each player chip becomes a button to remove that player. */
    onSelectPlayer?: (player: PlayerView) => void;
}

export function HostLobby({
    state,
    joinLink,
    joinBase,
    starting,
    onStart,
    onSettingsChange,
    onSelectPlayer,
}: HostLobbyProps) {
    const LobbyView = modeEntry(state.game.mode).LobbyView;
    const startingSongLabel = useId();
    const { startingSong } = state;

    return (
        <div className={styles.lobby}>
            <div className={styles.lobbyAside}>
                <section className={`${ui.card} ${styles.joinPanel}`}>
                    <p className={ui.label}>Join on your phone</p>
                    <div className={styles.qr}>
                        <QRCodeSVG value={joinLink} size={240} marginSize={2} title="QR code to join the game" />
                    </div>
                    <p className={ui.label}>Room code</p>
                    <p className={styles.roomCode} aria-label={`Room code ${state.code.split('').join(' ')}`}>
                        {state.code}
                    </p>
                    <p className={styles.joinUrl}>
                        or go to <strong>{joinBase.replace(/^https?:\/\//, '')}/join</strong>
                    </p>
                </section>
                <section className={`${ui.card} ${styles.startingSong}`} aria-labelledby={startingSongLabel}>
                    <p id={startingSongLabel} className={ui.label}>
                        Starting song
                    </p>
                    <SongCard track={startingSong} revealedYear={startingSong.releaseYear} />
                </section>
                {LobbyView && (
                    <section className={ui.card}>
                        <LobbyView state={state} />
                    </section>
                )}
            </div>

            <section className={`${ui.card} ${styles.lobbyPlayers}`}>
                <div>
                    <p className={ui.label}>Playlist</p>
                    <h2>{state.playlist.name}</h2>
                    <p className={ui.muted}>{state.playlist.trackCount} songs</p>
                </div>
                <div>
                    <p className={ui.label}>Players ({state.players.length})</p>
                    {state.players.length === 0 ? (
                        <p className={ui.muted}>Waiting for players to join…</p>
                    ) : (
                        <ul className={styles.chips}>
                            {state.players.map((player) => (
                                <li key={player.id}>
                                    {onSelectPlayer ? (
                                        <button
                                            type="button"
                                            className={`${styles.chip} ${styles.chipButton}`}
                                            aria-label={`Remove ${player.nickname}`}
                                            title={`Remove ${player.nickname}`}
                                            onClick={() => onSelectPlayer(player)}
                                        >
                                            {player.nickname}
                                            <span className={`${styles.chipRemove} ${styles.icon}`} aria-hidden="true">
                                                ×
                                            </span>
                                        </button>
                                    ) : (
                                        <span className={styles.chip}>{player.nickname}</span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <div className={styles.settingsPanel}>
                    <p className={ui.label}>Game settings</p>
                    <GameSettingsForm
                        settings={state.settings}
                        trackCount={state.playlist.trackCount}
                        disabled={starting}
                        onChange={onSettingsChange}
                    />
                </div>
                <Button size="large" disabled={state.players.length === 0 || starting} onClick={onStart}>
                    Start game
                </Button>
                <p className={ui.muted}>Want to play too? Join from your phone like everyone else.</p>
            </section>
        </div>
    );
}
