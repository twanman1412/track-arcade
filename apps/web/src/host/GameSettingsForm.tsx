import {
    DEFAULT_SETTINGS_BY_MODE,
    GAME_SETTINGS_LIMITS,
    GameSettings,
    isValidGameSettings,
} from '@track-arcade/contracts';
import { useId, useState } from 'react';
import ui from '../ui/ui.module.css';
import styles from './GameSettingsForm.module.css';

interface GameSettingsFormProps {
    /** The room's current settings. New values replace whatever the host is typing, except echoes of its own changes. */
    settings: GameSettings;
    /** The songs in the room's playlist: a mode that needs more is disabled. */
    trackCount: number;
    disabled?: boolean;
    /** Called with the whole settings whenever the host's input forms valid settings. */
    onChange: (settings: GameSettings) => void;
}

interface Draft {
    targetScore: string;
    startingYear: string;
}

function draftOf(settings: GameSettings): Draft {
    return { targetScore: String(settings.targetScore), startingYear: String(startingYearOf(settings)) };
}

// Shim until the form has a mode picker: it edits Higher or Lower settings only.
function startingYearOf(settings: GameSettings): number {
    return settings.mode === 'higher-or-lower'
        ? settings.startingYear
        : DEFAULT_SETTINGS_BY_MODE['higher-or-lower'].startingYear;
}

function sameSettings(a: GameSettings, b: GameSettings): boolean {
    return a.mode === b.mode && a.targetScore === b.targetScore && startingYearOf(a) === startingYearOf(b);
}

function numberOf(text: string): number {
    return text.trim() === '' ? Number.NaN : Number(text);
}

function isWholeWithin(text: string, min: number, max: number): boolean {
    const value = numberOf(text);
    return Number.isInteger(value) && value >= min && value <= max;
}

/**
 * The host's controls for the target score and the starting year. Keeps a local draft so the host can type
 * freely, and reports only valid settings. It sends no requests itself.
 */
export function GameSettingsForm({ settings, disabled, onChange }: GameSettingsFormProps) {
    const [draft, setDraft] = useState<Draft>(() => draftOf(settings));
    const [shown, setShown] = useState<GameSettings>(settings);
    // Settings this form reported and the server has not echoed back yet, oldest first.
    const [sent, setSent] = useState<GameSettings[]>([]);
    const id = useId();

    // When the server's settings change (by value: every room:state is a new object), reset the draft,
    // unless the change is the echo of something the host typed: the draft already holds it or a later edit.
    if (!sameSettings(shown, settings)) {
        const echoed = sent.findIndex((candidate) => sameSettings(candidate, settings));
        setShown(settings);
        if (echoed === -1) {
            setSent([]);
            setDraft(draftOf(settings));
        } else {
            setSent(sent.slice(echoed + 1));
        }
    }

    const maxYear = new Date().getFullYear();
    const { targetScore: target, startingYear: year } = GAME_SETTINGS_LIMITS;
    const targetValid = isWholeWithin(draft.targetScore, target.min, target.max);
    const yearValid = isWholeWithin(draft.startingYear, year.min, maxYear);

    function update(next: Draft): void {
        setDraft(next);

        const candidate = {
            mode: 'higher-or-lower',
            targetScore: numberOf(next.targetScore),
            startingYear: numberOf(next.startingYear),
        };
        if (isValidGameSettings(candidate, new Date())) {
            setSent((pending) => [...pending, candidate]);
            onChange(candidate);
        }
    }

    return (
        <div className={styles.settings}>
            <label className={ui.field}>
                <span className={ui.label}>Target score</span>
                <input
                    className={`${ui.input} ${styles.input}`}
                    type="number"
                    inputMode="numeric"
                    min={target.min}
                    max={target.max}
                    step={1}
                    value={draft.targetScore}
                    disabled={disabled}
                    aria-invalid={!targetValid}
                    aria-describedby={targetValid ? undefined : `${id}-target-hint`}
                    onChange={(e) => update({ ...draft, targetScore: e.target.value })}
                />
                {!targetValid && (
                    <span id={`${id}-target-hint`} className={styles.hint}>
                        {`${target.min} to ${target.max}`}
                    </span>
                )}
            </label>
            <label className={ui.field}>
                <span className={ui.label}>Starting year</span>
                <input
                    className={`${ui.input} ${styles.input}`}
                    type="number"
                    inputMode="numeric"
                    min={year.min}
                    max={maxYear}
                    step={1}
                    value={draft.startingYear}
                    disabled={disabled}
                    aria-invalid={!yearValid}
                    aria-describedby={yearValid ? undefined : `${id}-year-hint`}
                    onChange={(e) => update({ ...draft, startingYear: e.target.value })}
                />
                {!yearValid && (
                    <span id={`${id}-year-hint`} className={styles.hint}>
                        {`${year.min} to ${maxYear}`}
                    </span>
                )}
            </label>
        </div>
    );
}
