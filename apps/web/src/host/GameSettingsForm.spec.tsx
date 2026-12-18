import { GameSettings } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameSettingsForm } from './GameSettingsForm';

const CURRENT_YEAR = new Date().getFullYear();

function renderForm(
    settings: GameSettings = { mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 },
    disabled = false,
) {
    const changes: GameSettings[] = [];
    const view = render(
        <GameSettingsForm
            settings={settings}
            trackCount={10}
            disabled={disabled}
            onChange={(next) => changes.push(next)}
        />,
    );
    return { changes, rerender: view.rerender };
}

function targetInput(): HTMLInputElement {
    return screen.getByLabelText(/target score/i) as HTMLInputElement;
}

function yearInput(): HTMLInputElement {
    return screen.getByLabelText(/starting year/i) as HTMLInputElement;
}

function type(input: HTMLInputElement, value: string): void {
    fireEvent.change(input, { target: { value } });
}

describe('GameSettingsForm', () => {
    it('renders the given settings', () => {
        renderForm({ mode: 'higher-or-lower', targetScore: 7, startingYear: 1985 });

        expect(targetInput().value).toBe('7');
        expect(yearInput().value).toBe('1985');
    });

    it('limits the inputs to the allowed ranges', () => {
        renderForm();

        expect(targetInput()).toMatchObject({ type: 'number', min: '1', max: '50', step: '1' });
        expect(yearInput()).toMatchObject({ type: 'number', min: '1900', max: String(CURRENT_YEAR), step: '1' });
    });

    it('sends both fields when the target score changes to a valid value', () => {
        const { changes } = renderForm({ mode: 'higher-or-lower', targetScore: 10, startingYear: 1995 });

        type(targetInput(), '5');

        expect(changes).toEqual([{ mode: 'higher-or-lower', targetScore: 5, startingYear: 1995 }]);
        expect(targetInput().getAttribute('aria-invalid')).toBe('false');
    });

    it('sends both fields when the starting year changes to a valid value', () => {
        const { changes } = renderForm({ mode: 'higher-or-lower', targetScore: 8, startingYear: 2000 });

        type(yearInput(), '1985');

        expect(changes).toEqual([{ mode: 'higher-or-lower', targetScore: 8, startingYear: 1985 }]);
    });

    it('accepts the target score limits', () => {
        const { changes } = renderForm();

        type(targetInput(), '1');
        type(targetInput(), '50');

        expect(changes.map((s) => s.targetScore)).toEqual([1, 50]);
    });

    it('accepts the starting year limits', () => {
        const { changes } = renderForm();

        type(yearInput(), '1900');
        type(yearInput(), String(CURRENT_YEAR));

        expect(changes.map((s) => (s.mode === 'higher-or-lower' ? s.startingYear : null))).toEqual([
            1900,
            CURRENT_YEAR,
        ]);
    });

    it.each(['0', '51', '10.5', ''])('marks a target score of "%s" invalid and sends nothing', (value) => {
        const { changes } = renderForm();

        type(targetInput(), value);

        expect(changes).toEqual([]);
        expect(targetInput().getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByText('1 to 50')).toBeTruthy();
    });

    it.each(['1899', String(CURRENT_YEAR + 1), '1999.5'])(
        'marks a starting year of "%s" invalid and sends nothing',
        (value) => {
            const { changes } = renderForm();

            type(yearInput(), value);

            expect(changes).toEqual([]);
            expect(yearInput().getAttribute('aria-invalid')).toBe('true');
            expect(screen.getByText(`1900 to ${CURRENT_YEAR}`)).toBeTruthy();
        },
    );

    it('keeps the invalid draft so the host can keep typing', () => {
        renderForm();

        type(targetInput(), '');

        expect(targetInput().value).toBe('');
    });

    it('sends nothing while the other field is invalid', () => {
        const { changes } = renderForm();

        type(targetInput(), '51');
        type(yearInput(), '1985');

        expect(changes).toEqual([]);
    });

    it('resets the draft when new settings arrive', () => {
        const onChange = (): void => undefined;
        const { rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 });
        type(targetInput(), '51');

        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 3, startingYear: 1970 }}
                trackCount={10}
                onChange={onChange}
            />,
        );

        expect(targetInput().value).toBe('3');
        expect(yearInput().value).toBe('1970');
        expect(targetInput().getAttribute('aria-invalid')).toBe('false');
    });

    it('keeps a two-digit target score when the first digit comes back', () => {
        const { changes, rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 });
        type(targetInput(), '1');
        type(targetInput(), '15');

        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 1, startingYear: 2000 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );
        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 15, startingYear: 2000 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );

        expect(changes.map((s) => s.targetScore)).toEqual([1, 15]);
        expect(targetInput().value).toBe('15');
    });

    it('keeps the typed value while an earlier change comes back', () => {
        const { rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 });
        type(targetInput(), '1');
        type(targetInput(), '15');

        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 1, startingYear: 2000 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );

        expect(targetInput().value).toBe('15');
    });

    it("keeps the other field's draft when a change comes back", () => {
        const { rerender } = renderForm({ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 });
        type(targetInput(), '7');
        type(yearInput(), '198');

        rerender(
            <GameSettingsForm
                settings={{ mode: 'higher-or-lower', targetScore: 7, startingYear: 2000 }}
                trackCount={10}
                onChange={() => undefined}
            />,
        );

        expect(targetInput().value).toBe('7');
        expect(yearInput().value).toBe('198');
    });

    it('disables both inputs when disabled', () => {
        renderForm(undefined, true);

        expect(targetInput().disabled).toBe(true);
        expect(yearInput().disabled).toBe(true);
    });
});
