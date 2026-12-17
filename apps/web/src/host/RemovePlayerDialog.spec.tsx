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
    it('rendersNothingWithoutAPlayer', () => {
        const { container } = renderDialog(null);

        expect(container.innerHTML).toBe('');
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('asksWhetherToRemoveThePlayerByNickname', () => {
        renderDialog(sam);

        const dialog = screen.getByRole('dialog', { name: 'Remove Sam from the game?' });
        expect(dialog.getAttribute('aria-modal')).toBe('true');
    });

    it('startsWithFocusOnCancel', () => {
        renderDialog(sam);

        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    });

    it('confirmsWithThePlayerIdOnRemove', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

        expect(onConfirm).toHaveBeenCalledWith('sam-id');
        expect(onCancel).not.toHaveBeenCalled();
    });

    it('cancelsOnCancelWithoutConfirming', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('cancelsOnEscapeWithoutConfirming', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('cancelsOnABackdropClickWithoutConfirming', () => {
        const { onConfirm, onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByTestId('remove-player-backdrop'));

        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('doesNotCancelOnAClickInsideTheDialog', () => {
        const { onCancel } = renderDialog(sam);

        fireEvent.click(screen.getByRole('dialog'));

        expect(onCancel).not.toHaveBeenCalled();
    });

    it('disablesRemoveWhileBusy', () => {
        const { onConfirm } = renderDialog(sam, true);

        const remove = screen.getByRole('button', { name: 'Remove' }) as HTMLButtonElement;
        fireEvent.click(remove);

        expect(remove.disabled).toBe(true);
        expect(onConfirm).not.toHaveBeenCalled();
    });
});
