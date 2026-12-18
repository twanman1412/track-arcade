import { GameModeId, GameSettings } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameSettingsForm } from './GameSettingsForm';
import { rememberedSettingsFor } from './remembered-settings';

jest.mock('./remembered-settings');

// A fake for the host device's remembered settings: what each mode was last played with.
let remembered: Partial<Record<GameModeId, GameSettings>> = {};

beforeEach(() => {
    remembered = {};
    jest.mocked(rememberedSettingsFor).mockImplementation((mode) => remembered[mode] ?? null);
});

function renderForm(
    settings: GameSettings = { mode: 'higher-or-lower', targetScore: 10 },
    disabled = false,
    trackCount = 10,
) {
    const changes: GameSettings[] = [];
    const view = render(
        <GameSettingsForm
            settings={settings}
            trackCount={trackCount}
            disabled={disabled}
            onChange={(next) => changes.push(next)}
        />,
    );
    return { changes, rerender: view.rerender };
}

function modeOption(name: RegExp): HTMLInputElement {
    return screen.getByRole('radio', { name }) as HTMLInputElement;
}

function targetInput(): HTMLInputElement {
    return screen.getByLabelText(/target score/i) as HTMLInputElement;
}

function type(input: HTMLInputElement, value: string): void {
    fireEvent.change(input, { target: { value } });
}

describe('GameSettingsForm', () => {
    it('renders the given settings', () => {
        renderForm({ mode: 'higher-or-lower', targetScore: 7 });

        expect(modeOption(/higher or lower/i).checked).toBe(true);
        expect(targetInput().value).toBe('7');
    });

    it('shows the mode picker and only the target score for Higher or Lower', () => {
        renderForm({ mode: 'higher-or-lower', targetScore: 10 });

        expect(screen.getAllByRole('radio')).toHaveLength(2);
        expect(screen.getAllByRole('spinbutton')).toEqual([targetInput()]);
        expect(screen.queryByLabelText(/starting year/i)).toBeNull();
    });

    it('limits the target score to the allowed range', () => {
        renderForm();

        expect(targetInput()).toMatchObject({ type: 'number', min: '1', max: '50', step: '1' });
    });

    it('sends the settings when the target score changes to a valid value', () => {
        const { changes } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });

        type(targetInput(), '5');

        expect(changes).toEqual([{ mode: 'higher-or-lower', targetScore: 5 }]);
        expect(targetInput().getAttribute('aria-invalid')).toBe('false');
    });

    it('sends settings that arrived with a starting year without it', () => {
        const withYear = { mode: 'higher-or-lower', targetScore: 10, startingYear: 1995 } as GameSettings;
        const { changes } = renderForm(withYear);

        type(targetInput(), '6');

        expect(changes).toEqual([{ mode: 'higher-or-lower', targetScore: 6 }]);
    });

    it('accepts the target score limits', () => {
        const { changes } = renderForm();

        type(targetInput(), '1');
        type(targetInput(), '50');

        expect(changes.map((s) => s.targetScore)).toEqual([1, 50]);
    });

    it.each(['0', '51', '10.5', ''])('marks a target score of "%s" invalid and sends nothing', (value) => {
        const { changes } = renderForm();

        type(targetInput(), value);

        expect(changes).toEqual([]);
        expect(targetInput().getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByText('1 to 50')).toBeTruthy();
    });

    it('keeps the invalid draft so the host can keep typing', () => {
        renderForm();

        type(targetInput(), '');

        expect(targetInput().value).toBe('');
    });

    it('resets the draft when new settings arrive', () => {
        const { rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });
        type(targetInput(), '51');

        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 3 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );

        expect(targetInput().value).toBe('3');
        expect(targetInput().getAttribute('aria-invalid')).toBe('false');
    });

    it('keeps a two-digit target score when the first digit comes back', () => {
        const { changes, rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });
        type(targetInput(), '1');
        type(targetInput(), '15');

        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 1 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );
        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 15 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );

        expect(changes.map((s) => s.targetScore)).toEqual([1, 15]);
        expect(targetInput().value).toBe('15');
    });

    it('keeps the typed value while an earlier change comes back', () => {
        const { rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });
        type(targetInput(), '1');
        type(targetInput(), '15');

        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 1 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );

        expect(targetInput().value).toBe('15');
    });

    it('disables the target score and the mode picker when disabled', () => {
        renderForm(undefined, true);

        expect(targetInput().disabled).toBe(true);
        expect(modeOption(/higher or lower/i).disabled).toBe(true);
        expect(modeOption(/timeline/i).disabled).toBe(true);
    });

    describe('mode picker', () => {
        it('offers every mode with its name and description, the current one chosen', () => {
            renderForm({ mode: 'timeline', targetScore: 10 });

            expect(screen.getAllByRole('radio')).toHaveLength(2);
            expect(modeOption(/higher or lower/i).checked).toBe(false);
            expect(modeOption(/timeline/i).checked).toBe(true);
            expect(
                screen.getByText('Guess whether each song came out before or after the year on screen.'),
            ).toBeTruthy();
            expect(screen.getByText('Take turns placing each song in a shared row, in release order.')).toBeTruthy();
        });

        it('shows only the target score for Timeline', () => {
            renderForm({ mode: 'timeline', targetScore: 6 });

            expect(screen.getAllByRole('spinbutton')).toEqual([targetInput()]);
            expect(targetInput().value).toBe('6');
        });

        it('disables every mode with a hint when the playlist has 1 song', () => {
            renderForm(undefined, false, 1);

            expect(modeOption(/higher or lower/i).disabled).toBe(true);
            expect(modeOption(/timeline/i).disabled).toBe(true);
            expect(screen.getAllByText('Needs at least 2 songs')).toHaveLength(2);
        });

        it('enables every mode when the playlist has 2 songs', () => {
            renderForm(undefined, false, 2);

            expect(modeOption(/higher or lower/i).disabled).toBe(false);
            expect(modeOption(/timeline/i).disabled).toBe(false);
            expect(screen.queryByText('Needs at least 2 songs')).toBeNull();
        });

        it('reports the new mode at once, keeping the target score typed', () => {
            const { changes } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });
            type(targetInput(), '7');

            fireEvent.click(modeOption(/timeline/i));

            expect(changes).toEqual([
                { mode: 'higher-or-lower', targetScore: 7 },
                { mode: 'timeline', targetScore: 7 },
            ]);
            expect(modeOption(/timeline/i).checked).toBe(true);
            expect(targetInput().value).toBe('7');
        });

        it('keeps the target score typed over the remembered one of the new mode', () => {
            remembered['higher-or-lower'] = { mode: 'higher-or-lower', targetScore: 3 };
            const { changes } = renderForm({ mode: 'timeline', targetScore: 8 });

            fireEvent.click(modeOption(/higher or lower/i));

            expect(targetInput().value).toBe('8');
            expect(changes).toEqual([{ mode: 'higher-or-lower', targetScore: 8 }]);
        });

        it('switches mode but reports nothing while the target score is invalid', () => {
            const { changes } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });
            type(targetInput(), '51');

            fireEvent.click(modeOption(/timeline/i));

            expect(changes).toEqual([]);
            expect(modeOption(/timeline/i).checked).toBe(true);
            expect(targetInput().value).toBe('51');
            expect(targetInput().getAttribute('aria-invalid')).toBe('true');
        });

        it('reports the new mode once the target score becomes valid', () => {
            const { changes } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });
            type(targetInput(), '51');
            fireEvent.click(modeOption(/timeline/i));

            type(targetInput(), '5');

            expect(changes).toEqual([{ mode: 'timeline', targetScore: 5 }]);
        });

        it('keeps the chosen mode when its change comes back', () => {
            const { rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });
            fireEvent.click(modeOption(/timeline/i));
            type(targetInput(), '4');

            rerender(
                <GameSettingsForm
                    settings={{ mode: 'timeline', targetScore: 10 }}
                    trackCount={10}
                    onChange={() => undefined}
                />,
            );

            expect(modeOption(/timeline/i).checked).toBe(true);
            expect(targetInput().value).toBe('4');
        });

        it('follows a mode change from the server', () => {
            const { rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10 });

            rerender(
                <GameSettingsForm
                    settings={{ mode: 'timeline', targetScore: 3 }}
                    trackCount={10}
                    onChange={() => undefined}
                />,
            );

            expect(modeOption(/timeline/i).checked).toBe(true);
            expect(targetInput().value).toBe('3');
        });
    });
});
