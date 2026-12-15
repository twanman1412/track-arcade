import { RoomState } from '@track-arcade/contracts';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';

interface HostLobbyProps {
    state: RoomState;
    joinLink: string;
    joinBase: string;
    starting: boolean;
    onStart: () => void;
}

export function HostLobby({ state, joinLink, joinBase, starting, onStart }: HostLobbyProps) {
    return (
        <div className={styles.lobby}>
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
                                <li key={player.id} className={styles.chip}>
                                    {player.nickname}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <Button size="large" disabled={state.players.length === 0 || starting} onClick={onStart}>
                    Start game
                </Button>
                <p className={ui.muted}>Want to play too? Join from your phone like everyone else.</p>
            </section>
        </div>
    );
}
