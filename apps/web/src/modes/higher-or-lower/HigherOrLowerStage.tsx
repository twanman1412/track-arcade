import styles from '../../host/host.module.css';
import { SongCard } from '../../host/SongCard';
import ui from '../../ui/ui.module.css';
import { StageViewProps } from '../types';

/** Big screen, guessing and reveal: the turn title, the comparison year and the song. */
export function HigherOrLowerStage({ state, nameOf }: StageViewProps) {
    const result = state.phase === 'reveal' && state.lastResult?.mode === 'higher-or-lower' ? state.lastResult : null;
    const comparisonYear = state.game.mode === 'higher-or-lower' ? state.game.comparisonYear : null;
    // At the reveal the game has moved on to the song's year; show the year the player guessed against.
    const shownYear = result ? result.previousYear : comparisonYear;

    return (
        <>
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
        </>
    );
}
