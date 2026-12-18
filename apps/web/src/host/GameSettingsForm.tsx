import {
    DEFAULT_SETTINGS_BY_MODE,
    GAME_MODES,
    GAME_SETTINGS_LIMITS,
    GameModeId,
    GameSettings,
    isValidGameSettings,
    pickGameSettings,
} from '@track-arcade/contracts';
import { useId, useState } from 'react';
import { modeEntry } from '../modes/registry';
import { SettingsField } from '../modes/types';
import ui from '../ui/ui.module.css';
import styles from './GameSettingsForm.module.css';
import { rememberedSettingsFor } from './remembered-settings';

interface GameSettingsFormProps {
    /** The room's current settings. New values replace whatever the host is typing, except echoes of its own changes. */
    settings: GameSettings;
    /** The songs in the room's playlist: a mode that needs more is disabled. */
    trackCount: number;
    disabled?: boolean;
    /** Called with the whole settings whenever the host's input forms valid settings. */
    onChange: (settings: GameSettings) => void;
}

/** What the host has typed: the target score and the chosen mode's own fields, by key, as text. */
interface Draft {
    mode: GameModeId;
    targetScore: string;
    fields: Readonly<Record<string, string>>;
}

/** The value of one of a mode's own fields. The registry names only numeric fields of that mode's settings. */
function fieldValue(settings: GameSettings, key: string): unknown {
    return (settings as unknown as Record<string, unknown>)[key];
}

function draftOf(settings: GameSettings): Draft {
    const fields: Record<string, string> = {};
    for (const field of modeEntry(settings.mode).fields) {
        fields[field.key] = String(fieldValue(settings, field.key));
    }

    return { mode: settings.mode, targetScore: String(settings.targetScore), fields };
}

function sameSettings(a: GameSettings, b: GameSettings): boolean {
    if (a.mode !== b.mode || a.targetScore !== b.targetScore) return false;

    return modeEntry(a.mode).fields.every((field) => fieldValue(a, field.key) === fieldValue(b, field.key));
}

function numberOf(text: string): number {
    return text.trim() === '' ? Number.NaN : Number(text);
}

function isWholeWithin(text: string, min: number, max: number): boolean {
    const value = numberOf(text);
    return Number.isInteger(value) && value >= min && value <= max;
}

/** The settings the draft forms, or null when they are not valid. */
function settingsOf(draft: Draft, now: Date): GameSettings | null {
    const candidate: Record<string, unknown> = { mode: draft.mode, targetScore: numberOf(draft.targetScore) };
    for (const [key, text] of Object.entries(draft.fields)) {
        candidate[key] = numberOf(text);
    }

    return isValidGameSettings(candidate, now) ? pickGameSettings(candidate) : null;
}

/**
 * The host's controls for the game mode, the target score and the chosen mode's own fields. Keeps a local
 * draft so the host can type freely, and reports only valid settings. It sends no requests and writes no storage.
 */
export function GameSettingsForm({ settings, trackCount, disabled, onChange }: GameSettingsFormProps) {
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

    const now = new Date();
    const target = GAME_SETTINGS_LIMITS.targetScore;
    const targetValid = isWholeWithin(draft.targetScore, target.min, target.max);

    function update(next: Draft): void {
        setDraft(next);

        const candidate = settingsOf(next, new Date());
        if (candidate) {
            setSent((pending) => [...pending, candidate]);
            onChange(candidate);
        }
    }

    function chooseMode(mode: GameModeId): void {
        const base = rememberedSettingsFor(mode) ?? DEFAULT_SETTINGS_BY_MODE[mode];
        update({ ...draftOf(base), targetScore: draft.targetScore });
    }

    return (
        <div className={styles.settings}>
            <fieldset className={styles.modes} disabled={disabled}>
                <legend className={ui.label}>Game mode</legend>
                {GAME_MODES.map((mode) => {
                    const entry = modeEntry(mode);
                    const tooShort = trackCount < entry.minimumTracks;
                    const hintId = `${id}-${mode}-hint`;

                    return (
                        <label key={mode} className={styles.mode}>
                            <input
                                className={styles.radio}
                                type="radio"
                                name={`${id}-mode`}
                                value={mode}
                                checked={draft.mode === mode}
                                disabled={disabled || tooShort}
                                aria-describedby={`${id}-${mode}-description${tooShort ? ` ${hintId}` : ''}`}
                                onChange={() => chooseMode(mode)}
                            />
                            <span className={styles.modeText}>
                                <span className={styles.modeName}>{entry.name}</span>
                                <span id={`${id}-${mode}-description`} className={styles.modeDescription}>
                                    {entry.description}
                                </span>
                                {tooShort && (
                                    <span id={hintId} className={styles.modeHint}>
                                        {`Needs at least ${entry.minimumTracks} songs`}
                                    </span>
                                )}
                            </span>
                        </label>
                    );
                })}
            </fieldset>
            <NumberField
                id={`${id}-target`}
                label="Target score"
                min={target.min}
                max={target.max}
                value={draft.targetScore}
                valid={targetValid}
                disabled={disabled}
                onChange={(value) => update({ ...draft, targetScore: value })}
            />
            {modeEntry(draft.mode).fields.map((field: SettingsField) => {
                const max = field.max(now);
                const value = draft.fields[field.key] ?? '';

                return (
                    <NumberField
                        key={field.key}
                        id={`${id}-${field.key}`}
                        label={field.label}
                        min={field.min}
                        max={max}
                        value={value}
                        valid={isWholeWithin(value, field.min, max)}
                        disabled={disabled}
                        onChange={(next) => update({ ...draft, fields: { ...draft.fields, [field.key]: next } })}
                    />
                );
            })}
        </div>
    );
}

interface NumberFieldProps {
    id: string;
    label: string;
    min: number;
    max: number;
    value: string;
    valid: boolean;
    disabled?: boolean;
    onChange: (value: string) => void;
}

/** A whole-number input with its label and, while the value is out of range, a hint with the range. */
function NumberField({ id, label, min, max, value, valid, disabled, onChange }: NumberFieldProps) {
    return (
        <label className={ui.field}>
            <span className={ui.label}>{label}</span>
            <input
                className={`${ui.input} ${styles.input}`}
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                step={1}
                value={value}
                disabled={disabled}
                aria-invalid={!valid}
                aria-describedby={valid ? undefined : `${id}-hint`}
                onChange={(e) => onChange(e.target.value)}
            />
            {!valid && (
                <span id={`${id}-hint`} className={styles.hint}>
                    {`${min} to ${max}`}
                </span>
            )}
        </label>
    );
}
