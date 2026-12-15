import { RoomState } from '@track-arcade/contracts';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';
import { Scoreboard } from './Scoreboard';

interface HostGameOverProps {
    state: RoomState;
    busy: boolean;
    onPlayAgain: () => void;
    onNewRoom: () => void;
}

export function HostGameOver({ state, busy, onPlayAgain, onNewRoom }: HostGameOverProps) {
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
                <div className={styles.gameOverActions}>
                    <Button size="large" disabled={busy || state.players.length === 0} onClick={onPlayAgain}>
                        Play again
                    </Button>
                    <Button size="large" variant="ghost" onClick={onNewRoom}>
                        New room
                    </Button>
                </div>
            </section>
            <Scoreboard state={state} />
        </div>
    );
}
