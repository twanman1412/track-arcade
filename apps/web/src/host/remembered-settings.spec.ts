import { GameSettings } from '@track-arcade/contracts';
import { readRememberedSettings, rememberedSettingsFor, rememberSettings } from './remembered-settings';

const KEY = 'track-arcade:settings';

const HIGHER_OR_LOWER: GameSettings = { mode: 'higher-or-lower', targetScore: 8 };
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

        expect(readRememberedSettings()).toEqual(HIGHER_OR_LOWER);
    });

    it('reads back the last mode used', () => {
        rememberSettings(HIGHER_OR_LOWER);
        rememberSettings(TIMELINE);

        expect(readRememberedSettings()).toEqual(TIMELINE);
    });

    it('keeps the Higher or Lower settings when switching to Timeline and back', () => {
        rememberSettings(HIGHER_OR_LOWER);
        rememberSettings(TIMELINE);

        expect(rememberedSettingsFor('higher-or-lower')).toEqual(HIGHER_OR_LOWER);
    });

    it('gives the last settings of each mode', () => {
        rememberSettings(TIMELINE);
        rememberSettings(HIGHER_OR_LOWER);

        expect(rememberedSettingsFor('timeline')).toEqual(TIMELINE);
        expect(rememberedSettingsFor('higher-or-lower')).toEqual(HIGHER_OR_LOWER);
    });

    it('gives null for a mode never remembered', () => {
        rememberSettings(HIGHER_OR_LOWER);

        expect(rememberedSettingsFor('timeline')).toBeNull();
    });

    it('gives null when nothing is remembered', () => {
        expect(readRememberedSettings()).toBeNull();
        expect(rememberedSettingsFor('higher-or-lower')).toBeNull();
    });

    it('gives null for malformed JSON', () => {
        localStorage.setItem(KEY, '{not json');

        expect(readRememberedSettings()).toBeNull();
        expect(rememberedSettingsFor('higher-or-lower')).toBeNull();
    });

    it('gives null for remembered settings that are not valid', () => {
        store({ mode: 'timeline', byMode: { timeline: { mode: 'timeline', targetScore: 0 } } });

        expect(readRememberedSettings()).toBeNull();
    });

    it('gives null for remembered settings filed under another mode', () => {
        store({ mode: 'timeline', byMode: { timeline: HIGHER_OR_LOWER } });

        expect(readRememberedSettings()).toBeNull();
        expect(rememberedSettingsFor('timeline')).toBeNull();
    });

    it('gives null for an unknown remembered mode', () => {
        store({ mode: 'karaoke', byMode: { karaoke: { mode: 'karaoke', targetScore: 8 } } });

        expect(readRememberedSettings()).toBeNull();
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

        expect(readRememberedSettings()).toEqual(HIGHER_OR_LOWER);
    });

    it.each([1995, 1899, 2027])('drops a stored starting year of %i and keeps the target score', (startingYear) => {
        store({ mode: 'higher-or-lower', byMode: { 'higher-or-lower': { ...HIGHER_OR_LOWER, startingYear } } });

        expect(readRememberedSettings()).toEqual(HIGHER_OR_LOWER);
        expect(rememberedSettingsFor('higher-or-lower')).toEqual(HIGHER_OR_LOWER);
    });

    it('gives null for an invalid target score beside a stored starting year', () => {
        store({
            mode: 'higher-or-lower',
            byMode: { 'higher-or-lower': { mode: 'higher-or-lower', targetScore: 51, startingYear: 1995 } },
        });

        expect(readRememberedSettings()).toBeNull();
    });

    describe('stored before game modes', () => {
        it('reads them as Higher or Lower', () => {
            store({ targetScore: 8, startingYear: 1995 });

            expect(readRememberedSettings()).toEqual(HIGHER_OR_LOWER);
            expect(rememberedSettingsFor('higher-or-lower')).toEqual(HIGHER_OR_LOWER);
            expect(rememberedSettingsFor('timeline')).toBeNull();
        });

        it('gives null for a target score out of range', () => {
            store({ targetScore: 0, startingYear: 1995 });

            expect(readRememberedSettings()).toBeNull();
        });

        it.each([1899, 2027])('drops a starting year of %i that used to be invalid', (startingYear) => {
            store({ targetScore: 8, startingYear });

            expect(readRememberedSettings()).toEqual(HIGHER_OR_LOWER);
        });

        it('reads them without a starting year', () => {
            store({ targetScore: 8 });

            expect(readRememberedSettings()).toEqual(HIGHER_OR_LOWER);
        });

        it('keeps them when Timeline is remembered next', () => {
            store({ targetScore: 8, startingYear: 1995 });

            rememberSettings(TIMELINE);

            expect(readRememberedSettings()).toEqual(TIMELINE);
            expect(rememberedSettingsFor('higher-or-lower')).toEqual(HIGHER_OR_LOWER);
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
        expect(readRememberedSettings()).toBeNull();
        expect(rememberedSettingsFor('timeline')).toBeNull();
    });
});
