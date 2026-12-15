import { useEffect } from 'react';
import { request, useRoomState } from '../lib/socket';
import { Button } from '../ui/Button';
import { Centered, ConnectionStatus } from '../ui/common';
import ui from '../ui/ui.module.css';
import { Controller } from './Controller';
import { JoinForm } from './JoinForm';
import { usePlayerSession } from './use-player-session';

export function PlayerPage({ initialCode }: { initialCode: string }) {
    const { session, notice, join, leave, drop } = usePlayerSession();
    const { state, closedReason, reset } = useRoomState();

    const inRoom = !!session && state?.code === session.code;
    const removed = inRoom && !state.players.some((p) => p.id === session.playerId);

    useEffect(() => {
        if (removed) {
            drop('You were away too long and left the game. Join again to keep playing.');
            reset();
        }
    }, [removed, drop, reset]);

    useEffect(() => {
        if (closedReason && session) {
            drop(closedReason);
            reset();
        }
    }, [closedReason, session, drop, reset]);

    return (
        <main className={`${ui.page} ${ui.narrow}`}>
            <ConnectionStatus />
            {!session ? (
                <JoinForm initialCode={initialCode} notice={notice} onJoin={join} />
            ) : inRoom && !removed ? (
                <Controller
                    state={state}
                    playerId={session.playerId}
                    onGuess={async (guess) => void (await request('player:guess', { guess }))}
                    onNext={async () => void (await request('turn:next'))}
                    onLeave={() => {
                        leave();
                        reset();
                    }}
                />
            ) : (
                <Centered>
                    <p className={ui.muted}>Joining room {session.code}…</p>
                    <Button variant="ghost" onClick={leave}>
                        Join a different room
                    </Button>
                </Centered>
            )}
        </main>
    );
}
