import { Guess, RoomState } from '@track-arcade/contracts';
import { useEffect, useState } from 'react';
import { modeEntry } from '../modes/registry';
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
    const [pending, setPending] = useState<'guess' | 'next' | null>(null);
    const [error, setError] = useState<string | null>(null);

    // A new turn or phase clears any pending action.
    useEffect(() => {
        setPending(null);
        setError(null);
    }, [state.phase, state.turnNumber]);

    async function act(kind: 'guess' | 'next', action: () => Promise<void>) {
        setPending(kind);
        setError(null);
        try {
            await action();
        } catch (err) {
            setPending(null);
            setError((err as Error).message);
        }
    }

    const PhoneView = modeEntry(state.game.mode).PhoneView;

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
                        <p className={ui.muted}>{modeEntry(state.settings.mode).lobbyLine(state.settings)}</p>
                        <p className={ui.muted}>
                            {state.players.length} {state.players.length === 1 ? 'player' : 'players'} joined
                        </p>
                    </div>
                )}

                {(state.phase === 'guessing' || state.phase === 'reveal') && (
                    <PhoneView
                        state={state}
                        playerId={playerId}
                        nameOf={nameOf}
                        busy={pending !== null}
                        onGuess={(guess) => void act('guess', () => onGuess(guess))}
                    />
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
