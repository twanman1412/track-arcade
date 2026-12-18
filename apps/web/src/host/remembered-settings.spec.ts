import { readRememberedSettings, rememberSettings } from './remembered-settings';

const KEY = 'track-arcade:settings';
const NOW = new Date('2026-06-01');

describe('remembered settings', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('reads back the settings it remembered', () => {
        rememberSettings({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });

        expect(readRememberedSettings(NOW)).toEqual({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });
    });

    it('gives null when nothing is remembered', () => {
        expect(readRememberedSettings(NOW)).toBeNull();
    });

    it('gives null for malformed JSON', () => {
        localStorage.setItem(KEY, '{not json');

        expect(readRememberedSettings(NOW)).toBeNull();
    });

    it('gives null for a target score out of range', () => {
        localStorage.setItem(KEY, JSON.stringify({ targetScore: 0, startingYear: 1995 }));

        expect(readRememberedSettings(NOW)).toBeNull();
    });

    it('gives null for a starting year after now', () => {
        localStorage.setItem(KEY, JSON.stringify({ targetScore: 8, startingYear: 2027 }));

        expect(readRememberedSettings(NOW)).toBeNull();
    });

    it('keeps only the target score and the starting year', () => {
        localStorage.setItem(KEY, JSON.stringify({ targetScore: 8, startingYear: 1995, extra: true }));

        expect(readRememberedSettings(NOW)).toEqual({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 });
    });

    it('does not throw when storage is unavailable', () => {
        jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('blocked');
        });
        jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('blocked');
        });

        expect(() => rememberSettings({ mode: 'higher-or-lower', targetScore: 8, startingYear: 1995 })).not.toThrow();
        expect(readRememberedSettings(NOW)).toBeNull();
    });
});
