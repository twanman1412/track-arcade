import { GameSettings } from '@track-arcade/contracts';
import { readRememberedSettings, rememberedSettingsFor, rememberSettings } from './remembered-settings';

const KEY = 'track-arcade:settings';
const NOW = new Date('2026-06-01');

const HIGHER_OR_LOWER: GameSettings = { mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 };
const TIMELINE: GameSettings = { mode: 'timeline', targetScore: 12 };

function store(value: unknown): void {
    localStorage.setItem(KEY, JSON.stringify(value));
}

describe('remembered settings', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('reads back the settings it remembered', () => {
        rememberSettings(HIGHER_OR_LOWER);

        expect(readRememberedSettings(NOW)).toEqual(HIGHER_OR_LOWER);
    });

    it('reads back the last mode used', () => {
        rememberSettings(HIGHER_OR_LOWER);
        rememberSettings(TIMELINE);

        expect(readRememberedSettings(NOW)).toEqual(TIMELINE);
    });

    it('keeps the starting year when switching to Timeline and back', () => {
        rememberSettings(HIGHER_OR_LOWER);
        rememberSettings(TIMELINE);

        expect(rememberedSettingsFor('higher-or-lower', NOW)).toEqual(HIGHER_OR_LOWER);
    });

    it('gives the last settings of each mode', () => {
        rememberSettings(TIMELINE);
        rememberSettings(HIGHER_OR_LOWER);

        expect(rememberedSettingsFor('timeline', NOW)).toEqual(TIMELINE);
        expect(rememberedSettingsFor('higher-or-lower', NOW)).toEqual(HIGHER_OR_LOWER);
    });

    it('gives null for a mode never remembered', () => {
        rememberSettings(HIGHER_OR_LOWER);

        expect(rememberedSettingsFor('timeline', NOW)).toBeNull();
    });

    it('gives null when nothing is remembered', () => {
        expect(readRememberedSettings(NOW)).toBeNull();
        expect(rememberedSettingsFor('higher-or-lower', NOW)).toBeNull();
    });

    it('gives null for malformed JSON', () => {
        localStorage.setItem(KEY, '{not json');

        expect(readRememberedSettings(NOW)).toBeNull();
        expect(rememberedSettingsFor('higher-or-lower', NOW)).toBeNull();
    });

    it('gives null for remembered settings that are not valid', () => {
        store({ mode: 'timeline', byMode: { timeline: { mode: 'timeline', targetScore: 0 } } });

        expect(readRememberedSettings(NOW)).toBeNull();
    });

    it('gives null for remembered settings filed under another mode', () => {
        store({ mode: 'timeline', byMode: { timeline: HIGHER_OR_LOWER } });

        expect(readRememberedSettings(NOW)).toBeNull();
        expect(rememberedSettingsFor('timeline', NOW)).toBeNull();
    });

    it('gives null for an unknown remembered mode', () => {
        store({ mode: 'karaoke', byMode: { karaoke: { mode: 'karaoke', targetScore: 8 } } });

        expect(readRememberedSettings(NOW)).toBeNull();
    });

    it('keeps only the fields of the mode when remembering', () => {
        rememberSettings({ ...TIMELINE, startingYear: 1995 } as GameSettings);

        expect(JSON.parse(localStorage.getItem(KEY) ?? 'null')).toEqual({
            mode: 'timeline',
            byMode: { timeline: TIMELINE },
        });
    });

    it('keeps only the fields of the mode when reading', () => {
        store({ mode: 'higher-or-lower', byMode: { 'higher-or-lower': { ...HIGHER_OR_LOWER, extra: true } } });

        expect(readRememberedSettings(NOW)).toEqual(HIGHER_OR_LOWER);
    });

    describe('stored before game modes', () => {
        it('reads them as Higher or Lower', () => {
            store({ targetScore: 8, startingYear: 1995 });

            expect(readRememberedSettings(NOW)).toEqual(HIGHER_OR_LOWER);
            expect(rememberedSettingsFor('higher-or-lower', NOW)).toEqual(HIGHER_OR_LOWER);
            expect(rememberedSettingsFor('timeline', NOW)).toBeNull();
        });

        it('gives null for a target score out of range', () => {
            store({ targetScore: 0, startingYear: 1995 });

            expect(readRememberedSettings(NOW)).toBeNull();
        });

        it('gives null for a starting year after now', () => {
            store({ targetScore: 8, startingYear: 2027 });

            expect(readRememberedSettings(NOW)).toBeNull();
        });

        it('keeps them when Timeline is remembered next', () => {
            store({ targetScore: 8, startingYear: 1995 });

            rememberSettings(TIMELINE);

            expect(readRememberedSettings(NOW)).toEqual(TIMELINE);
            expect(rememberedSettingsFor('higher-or-lower', NOW)).toEqual(HIGHER_OR_LOWER);
        });
    });

    it('does not throw when storage is unavailable', () => {
        jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('blocked');
        });
        jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('blocked');
        });

        expect(() => rememberSettings(HIGHER_OR_LOWER)).not.toThrow();
        expect(readRememberedSettings(NOW)).toBeNull();
        expect(rememberedSettingsFor('timeline', NOW)).toBeNull();
    });
});
