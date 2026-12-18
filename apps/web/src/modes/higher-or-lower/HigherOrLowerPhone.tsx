import { Side } from '@track-arcade/contracts';
import { useState } from 'react';
import styles from '../../player/player.module.css';
import ui from '../../ui/ui.module.css';
import { PhoneViewProps } from '../types';
import local from './higher-or-lower.module.css';

const SIDES: readonly Side[] = ['before', 'after'];

/** Phone, guessing and reveal: who is guessing, the before/after buttons for the active player, and the result. */
export function HigherOrLowerPhone({ state, playerId, nameOf, busy, onGuess }: PhoneViewProps) {
    const [pressed, setPressed] = useState<Side | null>(null);
    const comparisonYear = state.game.mode === 'higher-or-lower' ? state.game.comparisonYear : null;
    const result = state.phase === 'reveal' && state.lastResult?.mode === 'higher-or-lower' ? state.lastResult : null;
    const myTurn = state.phase === 'guessing' && state.activePlayerId === playerId;

    function guess(side: Side) {
        setPressed(side);
        onGuess({ mode: 'higher-or-lower', side });
    }

    if (result) {
        return (
            <div className={styles.message}>
                <p className={`${styles.result} ${result.correct ? styles.correct : styles.wrong}`}>
                    <span className={styles.icon} aria-hidden="true">
                        {result.correct ? '✓' : '✗'}
                    </span>{' '}
                    {result.correct ? 'Correct' : 'Wrong'}
                </p>
                <p>
                    {result.playerId === playerId ? 'You' : nameOf(result.playerId)} guessed {result.guess.side}{' '}
                    {result.previousYear}.
                </p>
                <p className={ui.muted}>
                    “{result.track.name}” came out in <strong>{result.track.releaseYear}</strong>.
                </p>
            </div>
        );
    }

    if (!myTurn) {
        return (
            <div className={styles.message}>
                <p className={ui.label}>Song {state.turnNumber}</p>
                <h2>{nameOf(state.activePlayerId)} is guessing</h2>
                <p className={ui.muted}>Before or after {comparisonYear}?</p>
            </div>
        );
    }

    return (
        <div className={local.turn}>
            <div className={styles.yourTurn}>
                <h2>Your turn!</h2>
                <p className={ui.muted}>Was this song released before or after…</p>
                <p className={styles.year}>{comparisonYear}</p>
            </div>
            <div className={styles.duel}>
                {SIDES.map((side) => (
                    <button
                        key={side}
                        type="button"
                        className={`${styles.duelButton} ${styles[side]} ${busy && pressed === side ? styles.chosen : ''}`}
                        disabled={busy}
                        onClick={() => guess(side)}
                    >
                        <span className={styles.duelLabel}>{side}</span>
                        <span className={styles.duelYear}>{comparisonYear}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}
