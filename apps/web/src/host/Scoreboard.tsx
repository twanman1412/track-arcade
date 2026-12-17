import { RoomState } from '@track-arcade/contracts';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';

export function Scoreboard({ state }: { state: RoomState }) {
    const highlightId = state.activePlayerId ?? state.nextPlayerId;
    const ranked = [...state.players].sort((a, b) => b.score - a.score);
    return (
        <section className={`${ui.card} ${styles.scoreboard}`} aria-label="Scoreboard">
            <div className={styles.scoreboardHeader}>
                <h2>Scores</h2>
                <span className={ui.label}>First to {state.settings.targetScore}</span>
            </div>
            <ol className={styles.scoreList}>
                {ranked.map((player) => (
                    <li
                        key={player.id}
                        className={[
                            styles.scoreRow,
                            player.id === highlightId && styles.scoreRowActive,
                            state.winnerIds.includes(player.id) && styles.scoreRowWinner,
                        ]
                            .filter(Boolean)
                            .join(' ')}
                    >
                        <span
                            className={player.connected ? styles.dotOnline : styles.dotOffline}
                            title={player.connected ? 'Connected' : 'Disconnected'}
                        />
                        <span className={styles.scoreName}>{player.nickname}</span>
                        <span className={styles.scoreValue}>{player.score}</span>
                    </li>
                ))}
            </ol>
        </section>
    );
}
