import { RoomState } from '@track-arcade/contracts';
import { useState } from 'react';
import { Button } from '../../ui/Button';
import ui from '../../ui/ui.module.css';
import player from '../../player/player.module.css';
import { PhoneViewProps } from '../types';
import { gapLabel } from './row';
import styles from './timeline.module.css';

interface Selection {
    /** The turn the gap was selected on, so a new turn starts without one. */
    readonly turnNumber: number;
    readonly gap: number;
}

/** Phone, guessing and reveal: the Row to place the song in, whose turn it is, or the result. */
export function TimelinePhone({ state, playerId, nameOf, busy, onGuess }: PhoneViewProps) {
    const [selection, setSelection] = useState<Selection | null>(null);
    const result = state.phase === 'reveal' && state.lastResult?.mode === 'timeline' ? state.lastResult : null;

    if (result) {
        return (
            <div className={player.message}>
                <p className={`${player.result} ${result.correct ? player.correct : player.wrong}`}>
                    <span className={player.icon} aria-hidden="true">
                        {result.correct ? '✓' : '✗'}
                    </span>{' '}
                    {result.correct ? 'Correct' : 'Wrong'}
                </p>
                <p>{result.playerId === playerId ? 'You' : nameOf(result.playerId)} placed the song.</p>
                <p className={ui.muted}>
                    “{result.track.name}” came out in <strong>{result.track.releaseYear}</strong>.
                </p>
            </div>
        );
    }

    if (state.phase !== 'guessing' || state.game.mode !== 'timeline') return null;

    if (state.activePlayerId !== playerId) {
        return (
            <div className={player.message}>
                <p className={ui.label}>Song {state.turnNumber}</p>
                <h2>{nameOf(state.activePlayerId)} is placing the song</h2>
                <p className={ui.muted}>Where in the row does it go?</p>
            </div>
        );
    }

    const selectedGap = selection?.turnNumber === state.turnNumber ? selection.gap : null;

    return (
        <div className={styles.placer}>
            <div className={player.yourTurn}>
                <h2>Your turn!</h2>
                <p className={ui.muted}>Tap where this song goes in the row.</p>
            </div>
            <PlacementList
                state={state}
                selectedGap={selectedGap}
                disabled={busy}
                onSelect={(gap) => setSelection({ turnNumber: state.turnNumber, gap })}
            />
            <div className={styles.placeBar}>
                <Button
                    size="large"
                    block
                    disabled={busy || selectedGap === null}
                    onClick={() => selectedGap !== null && onGuess({ mode: 'timeline', gap: selectedGap })}
                >
                    Place
                </Button>
            </div>
        </div>
    );
}

interface PlacementListProps {
    state: RoomState;
    selectedGap: number | null;
    disabled: boolean;
    onSelect: (gap: number) => void;
}

/** The Row as a vertical list, with a Gap button before, between and after its songs. */
function PlacementList({ state, selectedGap, disabled, onSelect }: PlacementListProps) {
    if (state.game.mode !== 'timeline') return null;

    const { row } = state.game;

    const gapButton = (gap: number) => (
        <li key={`gap-${gap}`}>
            <button
                type="button"
                className={`${styles.gap} ${selectedGap === gap ? styles.gapSelected : ''}`}
                aria-label={gapLabel(row, gap)}
                aria-pressed={selectedGap === gap}
                disabled={disabled}
                onClick={() => onSelect(gap)}
            >
                <span aria-hidden="true">{selectedGap === gap ? 'Here' : '+'}</span>
            </button>
        </li>
    );

    return (
        <ol className={styles.placementList} aria-label="Row">
            {gapButton(0)}
            {row.map((song, i) => [
                <li key={`song-${i}`} className={styles.line}>
                    <span className={styles.lineYear}>{song.releaseYear}</span> · {song.name} · {song.artists}
                </li>,
                gapButton(i + 1),
            ])}
        </ol>
    );
}
