import { PlayerView, RoomState } from '@track-arcade/contracts';
import { modeEntry } from '../modes/registry';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import styles from './host.module.css';
import { Scoreboard } from './Scoreboard';

interface HostStageProps {
    state: RoomState;
    onNext: () => void;
    /** When given, the scoreboard offers to remove each player. */
    onSelectPlayer?: (player: PlayerView) => void;
}

/** The TV view while a game is running. */
export function HostStage({ state, onNext, onSelectPlayer }: HostStageProps) {
    const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.nickname ?? '…';
    const entry = modeEntry(state.game.mode);
    const StageView = entry.StageView;
    const result = state.phase === 'reveal' ? state.lastResult : null;

    return (
        <div className={styles.stage}>
            <section className={styles.stageMain}>
                <p className={ui.label}>
                    Song {state.turnNumber} of {entry.turnCount(state.playlist)}
                </p>

                <StageView state={state} nameOf={nameOf} />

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
