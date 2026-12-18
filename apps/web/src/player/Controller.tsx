import { Guess, RoomState, Side } from '@track-arcade/contracts';
import { useEffect, useState } from 'react';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import styles from './player.module.css';

interface ControllerProps {
    state: RoomState;
    playerId: string;
    onGuess: (guess: Guess) => Promise<void>;
    onNext: () => Promise<void>;
    onLeave: () => void;
}

/** The phone screen during a game. Renders purely from the room state. */
export function Controller({ state, playerId, onGuess, onNext, onLeave }: ControllerProps) {
    const me = state.players.find((p) => p.id === playerId);
    const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.nickname ?? '…';
    const [pending, setPending] = useState<Side | 'next' | null>(null);
    const [error, setError] = useState<string | null>(null);

    // A new turn or phase clears any pending action.
    useEffect(() => {
        setPending(null);
        setError(null);
    }, [state.phase, state.turnNumber]);

    async function act(kind: Side | 'next', action: () => Promise<void>) {
        setPending(kind);
        setError(null);
        try {
            await action();
        } catch (err) {
            setPending(null);
            setError((err as Error).message);
        }
    }

    const myTurn = state.phase === 'guessing' && state.activePlayerId === playerId;
    // Shim until the phone shows the mode's own view: Higher or Lower only.
    const result = state.lastResult?.mode === 'higher-or-lower' ? state.lastResult : null;
    const comparisonYear = state.game.mode === 'higher-or-lower' ? state.game.comparisonYear : null;

    return (
        <div className={styles.controller}>
            <header className={styles.controllerHeader}>
                <div>
                    <p className={ui.label}>Room {state.code}</p>
                    <p className={styles.nickname}>{me?.nickname}</p>
                </div>
                <div className={styles.myScore} aria-label={`Your score: ${me?.score ?? 0}`}>
                    <span className={ui.label}>Score</span>
                    <span className={styles.myScoreValue}>{me?.score ?? 0}</span>
                </div>
            </header>

            <section className={styles.controllerBody}>
                {state.phase === 'lobby' && (
                    <div className={styles.message}>
                        <h2>You&apos;re in!</h2>
                        <p className={ui.muted}>Waiting for the host to start the game.</p>
                        <p className={ui.muted}>
                            First to {state.settings.targetScore}{' '}
                            {state.settings.targetScore === 1 ? 'point' : 'points'}
                            {state.settings.mode === 'higher-or-lower' && ` · starts at ${state.settings.startingYear}`}
                        </p>
                        <p className={ui.muted}>
                            {state.players.length} {state.players.length === 1 ? 'player' : 'players'} joined
                        </p>
                    </div>
                )}

                {state.phase === 'guessing' && !myTurn && (
                    <div className={styles.message}>
                        <p className={ui.label}>Song {state.turnNumber}</p>
                        <h2>{nameOf(state.activePlayerId)} is guessing</h2>
                        <p className={ui.muted}>Before or after {comparisonYear}?</p>
                    </div>
                )}

                {myTurn && (
                    <div className={styles.yourTurn}>
                        <h2>Your turn!</h2>
                        <p className={ui.muted}>Was this song released before or after…</p>
                        <p className={styles.year}>{comparisonYear}</p>
                    </div>
                )}

                {state.phase === 'reveal' && result && (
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
                )}

                {state.phase === 'ended' && (
                    <div className={styles.message}>
                        <h2 className={state.winnerIds.includes(playerId) ? styles.winner : undefined}>
                            {state.winnerIds.includes(playerId)
                                ? 'You win!'
                                : state.winnerIds.length > 0
                                  ? `${state.winnerIds.map(nameOf).join(' & ')} ${state.winnerIds.length > 1 ? 'win' : 'wins'}`
                                  : 'Game over'}
                        </h2>
                        <p className={ui.muted}>You scored {me?.score ?? 0}. The host can start a new game.</p>
                    </div>
                )}
            </section>

            <footer className={styles.dock}>
                {error && (
                    <p className={ui.error} role="alert">
                        {error}
                    </p>
                )}
                {myTurn && (
                    <div className={styles.duel}>
                        {(['before', 'after'] as const).map((side) => (
                            <button
                                key={side}
                                type="button"
                                className={`${styles.duelButton} ${styles[side]} ${pending === side ? styles.chosen : ''}`}
                                disabled={pending !== null}
                                onClick={() => void act(side, () => onGuess({ mode: 'higher-or-lower', side }))}
                            >
                                <span className={styles.duelLabel}>{side}</span>
                                <span className={styles.duelYear}>{comparisonYear}</span>
                            </button>
                        ))}
                    </div>
                )}
                {state.phase === 'reveal' &&
                    (state.nextPlayerId === playerId ? (
                        <>
                            <p className={ui.muted}>You&apos;re up next.</p>
                            <Button
                                size="large"
                                block
                                disabled={pending !== null}
                                onClick={() => void act('next', onNext)}
                            >
                                Next song
                            </Button>
                        </>
                    ) : (
                        <p className={ui.muted}>Waiting for {nameOf(state.nextPlayerId)} to continue…</p>
                    ))}
                <Button variant="ghost" block onClick={onLeave}>
                    Leave game
                </Button>
            </footer>
        </div>
    );
}
