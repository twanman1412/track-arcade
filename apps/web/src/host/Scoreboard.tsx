import { PlayerView, RoomState } from '@track-arcade/contracts';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';

interface ScoreboardProps {
    state: RoomState;
    /** When given, each row gets a small button to remove that player. */
    onSelectPlayer?: (player: PlayerView) => void;
}

/** The players ranked by score, with the target score. */
export function Scoreboard({ state, onSelectPlayer }: ScoreboardProps) {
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
                            onSelectPlayer && styles.scoreRowRemovable,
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
                        {onSelectPlayer && (
                            <button
                                type="button"
                                className={`${styles.removeButton} ${styles.icon}`}
                                aria-label={`Remove ${player.nickname}`}
                                title={`Remove ${player.nickname}`}
                                onClick={() => onSelectPlayer(player)}
                            >
                                ×
                            </button>
                        )}
                    </li>
                ))}
            </ol>
        </section>
    );
}
