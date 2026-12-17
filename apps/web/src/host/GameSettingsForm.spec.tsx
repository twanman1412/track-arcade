import { GameSettings } from '@track-arcade/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameSettingsForm } from './GameSettingsForm';

const CURRENT_YEAR = new Date().getFullYear();

function renderForm(settings: GameSettings = { targetScore: 10, startingYear: 2000 }, disabled = false) {
    const changes: GameSettings[] = [];
    const view = render(
        <GameSettingsForm settings={settings} disabled={disabled} onChange={(next) => changes.push(next)} />,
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
    it('rendersTheGivenSettings', () => {
        renderForm({ targetScore: 7, startingYear: 1985 });

        expect(targetInput().value).toBe('7');
        expect(yearInput().value).toBe('1985');
    });

    it('limitsTheInputsToTheAllowedRanges', () => {
        renderForm();

        expect(targetInput()).toMatchObject({ type: 'number', min: '1', max: '50', step: '1' });
        expect(yearInput()).toMatchObject({ type: 'number', min: '1900', max: String(CURRENT_YEAR), step: '1' });
    });

    it('sendsBothFieldsWhenTheTargetScoreChangesToAValidValue', () => {
        const { changes } = renderForm({ targetScore: 10, startingYear: 1995 });

        type(targetInput(), '5');

        expect(changes).toEqual([{ targetScore: 5, startingYear: 1995 }]);
        expect(targetInput().getAttribute('aria-invalid')).toBe('false');
    });

    it('sendsBothFieldsWhenTheStartingYearChangesToAValidValue', () => {
        const { changes } = renderForm({ targetScore: 8, startingYear: 2000 });

        type(yearInput(), '1985');

        expect(changes).toEqual([{ targetScore: 8, startingYear: 1985 }]);
    });

    it('acceptsTheTargetScoreLimits', () => {
        const { changes } = renderForm();

        type(targetInput(), '1');
        type(targetInput(), '50');

        expect(changes.map((s) => s.targetScore)).toEqual([1, 50]);
    });

    it('acceptsTheStartingYearLimits', () => {
        const { changes } = renderForm();

        type(yearInput(), '1900');
        type(yearInput(), String(CURRENT_YEAR));

        expect(changes.map((s) => s.startingYear)).toEqual([1900, CURRENT_YEAR]);
    });

    it.each(['0', '51', '10.5', ''])('marksATargetScoreOf "%s" invalid and sends nothing', (value) => {
        const { changes } = renderForm();

        type(targetInput(), value);

        expect(changes).toEqual([]);
        expect(targetInput().getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByText('1 to 50')).toBeTruthy();
    });

    it.each(['1899', String(CURRENT_YEAR + 1), '1999.5'])(
        'marksAStartingYearOf "%s" invalid and sends nothing',
        (value) => {
            const { changes } = renderForm();

            type(yearInput(), value);

            expect(changes).toEqual([]);
            expect(yearInput().getAttribute('aria-invalid')).toBe('true');
            expect(screen.getByText(`1900 to ${CURRENT_YEAR}`)).toBeTruthy();
        },
    );

    it('keepsTheInvalidDraftSoTheHostCanKeepTyping', () => {
        renderForm();

        type(targetInput(), '');

        expect(targetInput().value).toBe('');
    });

    it('sendsNothingWhileTheOtherFieldIsInvalid', () => {
        const { changes } = renderForm();

        type(targetInput(), '51');
        type(yearInput(), '1985');

        expect(changes).toEqual([]);
    });

    it('resetsTheDraftWhenNewSettingsArrive', () => {
        const onChange = (): void => undefined;
        const { rerender } = renderForm({ targetScore: 10, startingYear: 2000 });
        type(targetInput(), '51');

        rerender(<GameSettingsForm settings={{ targetScore: 3, startingYear: 1970 }} onChange={onChange} />);

        expect(targetInput().value).toBe('3');
        expect(yearInput().value).toBe('1970');
        expect(targetInput().getAttribute('aria-invalid')).toBe('false');
    });

    it('keepsATwoDigitTargetScoreWhenTheFirstDigitComesBack', () => {
        const { changes, rerender } = renderForm({ targetScore: 10, startingYear: 2000 });
        type(targetInput(), '1');
        type(targetInput(), '15');

        rerender(<GameSettingsForm settings={{ targetScore: 1, startingYear: 2000 }} onChange={() => undefined} />);
        rerender(<GameSettingsForm settings={{ targetScore: 15, startingYear: 2000 }} onChange={() => undefined} />);

        expect(changes.map((s) => s.targetScore)).toEqual([1, 15]);
        expect(targetInput().value).toBe('15');
    });

    it('keepsTheTypedValueWhileAnEarlierChangeComesBack', () => {
        const { rerender } = renderForm({ targetScore: 10, startingYear: 2000 });
        type(targetInput(), '1');
        type(targetInput(), '15');

        rerender(<GameSettingsForm settings={{ targetScore: 1, startingYear: 2000 }} onChange={() => undefined} />);

        expect(targetInput().value).toBe('15');
    });

    it('keepsTheOtherFieldsDraftWhenAChangeComesBack', () => {
        const { rerender } = renderForm({ targetScore: 10, startingYear: 2000 });
        type(targetInput(), '7');
        type(yearInput(), '198');

        rerender(<GameSettingsForm settings={{ targetScore: 7, startingYear: 2000 }} onChange={() => undefined} />);

        expect(targetInput().value).toBe('7');
        expect(yearInput().value).toBe('198');
    });

    it('disablesBothInputsWhenDisabled', () => {
        renderForm(undefined, true);

        expect(targetInput().disabled).toBe(true);
        expect(yearInput().disabled).toBe(true);
    });
});
