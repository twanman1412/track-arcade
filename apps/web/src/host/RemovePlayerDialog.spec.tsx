import { PlayerView } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { RemovePlayerDialog } from './RemovePlayerDialog';

const sam: PlayerView = { id: 'sam-id', nickname: 'Sam', score: 4, connected: false };

function renderDialog(player: PlayerView | null, busy?: boolean) {
    const handlers = {
        onConfirm: jest.fn(),
        onCancel: jest.fn(),
    };
    const result = render(<RemovePlayerDialog player={player} busy={busy} {...handlers} />);

    return { ...handlers, ...result };
}

describe('RemovePlayerDialog', () => {
    it('renders nothing without a player', () => {
        const { container } = renderDialog(null);

        expect(container.innerHTML).toBe('');
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('asks whether to remove the player by nickname', () => {
        renderDialog(sam);

        const dialog = screen.getByRole('dialog', { name: 'Remove Sam from the game?' });
        expect(dialog.getAttribute('aria-modal')).toBe('true');
    });

    it('starts with focus on Cancel', () => {
        renderDialog(sam);

        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    });

    it('confirms with the player id on Remove', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

        expect(onConfirm).toHaveBeenCalledWith('sam-id');
        expect(onCancel).not.toHaveBeenCalled();
    });

    it('cancels on Cancel without confirming', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('cancels on Escape without confirming', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('cancels on a backdrop click without confirming', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByTestId('remove-player-backdrop'));

        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('does not cancel on a click inside the dialog', () => {
        const { onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByRole('dialog'));

        expect(onCancel).not.toHaveBeenCalled();
    });

    it('disables Remove while busy', () => {
        const { onConfirm } = renderDialog(sam, true);

        const remove = screen.getByRole('button', { name: 'Remove' }) as HTMLButtonElement;
        fireEvent.click(remove);

        expect(remove.disabled).toBe(true);
        expect(onConfirm).not.toHaveBeenCalled();
    });
});
