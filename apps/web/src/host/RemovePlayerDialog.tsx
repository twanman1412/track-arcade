import { PlayerView } from '@track-arcade/contracts';
import { useEffect, useId } from 'react';
import { Button } from '../ui/Button';
import styles from './RemovePlayerDialog.module.css';

interface RemovePlayerDialogProps {
    /** The player to ask about, or null to show nothing. */
    player: PlayerView | null;
    /** While true, the removal is in flight and Remove is disabled. */
    busy?: boolean;
    onConfirm: (playerId: string) => void;
    onCancel: () => void;
}

/** Modal that asks the host to confirm removing a player from the room. */
export function RemovePlayerDialog({ player, busy, onConfirm, onCancel }: RemovePlayerDialogProps) {
    const titleId = useId();
    const playerId = player?.id;

    useEffect(() => {
        if (!playerId) return;

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onCancel();
        };
        document.addEventListener('keydown', onKeyDown);

        return () => document.removeEventListener('keydown', onKeyDown);
    }, [playerId, onCancel]);

    if (!player) return null;

    return (
        <div
            className={styles.backdrop}
            data-testid="remove-player-backdrop"
            onClick={(event) => {
                if (event.target === event.currentTarget) onCancel();
            }}
        >
            <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={titleId}>
                <h2 id={titleId} className={styles.question}>
                    Remove {player.nickname} from the game?
                </h2>
                <p className={styles.note}>Their score will be lost.</p>
                <div className={styles.actions}>
                    <Button variant="ghost" autoFocus onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button className={styles.remove} disabled={busy} onClick={() => onConfirm(player.id)}>
                        Remove
                    </Button>
                </div>
            </div>
        </div>
    );
}
