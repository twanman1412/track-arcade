import { GameSettings, PlayerView, RoomState } from '@track-arcade/contracts';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import { GameSettingsForm } from './GameSettingsForm';
import styles from './host.module.css';
import { Scoreboard } from './Scoreboard';

interface HostGameOverProps {
    state: RoomState;
    busy: boolean;
    onPlayAgain: () => void;
    onNewRoom: () => void;
    /** Called with valid settings for the next game as the host changes them. */
    onSettingsChange: (settings: GameSettings) => void;
    /** When given, each scoreboard row gets a button to remove that player. */
    onSelectPlayer?: (player: PlayerView) => void;
}

export function HostGameOver({
    state,
    busy,
    onPlayAgain,
    onNewRoom,
    onSettingsChange,
    onSelectPlayer,
}: HostGameOverProps) {
    const winners = state.players.filter((p) => state.winnerIds.includes(p.id));
    const last = state.lastResult;
    return (
        <div className={styles.stage}>
            <section className={`${styles.stageMain} ${styles.gameOver}`}>
                <p className={ui.label}>Game over</p>
                {winners.length > 0 ? (
                    <h2 className={styles.winner}>
                        {winners.map((w) => w.nickname).join(' & ')} {winners.length > 1 ? 'win' : 'wins'}!
                    </h2>
                ) : (
                    <h2 className={styles.winner}>No winner this time</h2>
                )}
                {last && (
                    <p className={ui.muted}>
                        Last song: {last.track.name} by {last.track.artists} ({last.track.releaseYear})
                    </p>
                )}
                <div className={styles.settingsPanel}>
                    <p className={ui.label}>Settings for the next game</p>
                    <GameSettingsForm
                        settings={state.settings}
                        trackCount={state.playlist.trackCount}
                        disabled={busy}
                        onChange={onSettingsChange}
                    />
                </div>
                <div className={styles.gameOverActions}>
                    <Button size="large" disabled={busy || state.players.length === 0} onClick={onPlayAgain}>
                        Play again
                    </Button>
                    <Button size="large" variant="ghost" onClick={onNewRoom}>
                        New room
                    </Button>
                </div>
            </section>
            <Scoreboard state={state} onSelectPlayer={onSelectPlayer} />
        </div>
    );
}
