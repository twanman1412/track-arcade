import { PlayerView, RoomState } from '@track-arcade/contracts';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';
import { Scoreboard } from './Scoreboard';
import { SongCard } from './SongCard';

interface HostStageProps {
    state: RoomState;
    onNext: () => void;
    /** When given, the scoreboard offers to remove each player. */
    onSelectPlayer?: (player: PlayerView) => void;
}

/** The TV view while a game is running. */
export function HostStage({ state, onNext, onSelectPlayer }: HostStageProps) {
    const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.nickname ?? '…';
    // Shim until the stage shows the mode's own view: Higher or Lower only.
    const result = state.phase === 'reveal' && state.lastResult?.mode === 'higher-or-lower' ? state.lastResult : null;
    const comparisonYear = state.game.mode === 'higher-or-lower' ? state.game.comparisonYear : null;
    const shownYear = result ? result.previousYear : comparisonYear;

    return (
        <div className={styles.stage}>
            <section className={styles.stageMain}>
                <p className={ui.label}>
                    Song {state.turnNumber} of {state.playlist.trackCount}
                </p>
                <h2 className={styles.turnTitle}>
                    {result ? (
                        <>
                            {nameOf(result.playerId)} guessed{' '}
                            <span className={styles[result.guess.side]}>{result.guess.side}</span>
                        </>
                    ) : (
                        <>
                            <span className={styles.activeName}>{nameOf(state.activePlayerId)}</span>, your turn
                        </>
                    )}
                </h2>

                <div className={styles.comparison}>
                    <p className={ui.label}>Released before or after</p>
                    <p className={styles.comparisonYear}>{shownYear}</p>
                </div>

                {state.currentTrack && (
                    <SongCard track={state.currentTrack} revealedYear={result?.track.releaseYear ?? null} />
                )}

                {result && (
                    <div className={styles.revealFooter}>
                        <p
                            className={`${styles.resultBanner} ${result.correct ? styles.resultCorrect : styles.resultWrong}`}
                            role="status"
                        >
                            <span className={styles.icon} aria-hidden="true">
                                {result.correct ? '✓' : '✗'}
                            </span>{' '}
                            {result.correct ? 'Correct! +1 point' : 'Wrong, no point'}
                        </p>
                        <Button size="large" onClick={onNext}>
                            Next song
                        </Button>
                        <p className={ui.muted}>or {nameOf(state.nextPlayerId)} taps “Next song” on their phone</p>
                    </div>
                )}
            </section>
            <Scoreboard state={state} onSelectPlayer={onSelectPlayer} />
        </div>
    );
}
