import { DEFAULT_GAME_SETTINGS, isGuessCorrect, isValidGameSettings, isValidNickname, normalizeNickname } from './game';

describe('isGuessCorrect', () => {
    it.each([
        ['before', 2000, 1995, true],
        ['before', 2000, 2005, false],
        ['after', 2000, 2005, true],
        ['after', 2000, 1995, false],
    ] as const)('%s %i with release %i -> %s', (guess, year, release, expected) => {
        expect(isGuessCorrect(guess, year, release)).toBe(expected);
    });

    it('counts a release in the comparison year as correct for both guesses', () => {
        expect(isGuessCorrect('before', 1999, 1999)).toBe(true);
        expect(isGuessCorrect('after', 1999, 1999)).toBe(true);
    });
});

describe('nicknames', () => {
    it('trims and collapses whitespace', () => {
        expect(normalizeNickname('  Big   Dave ')).toBe('Big Dave');
    });

    it('accepts 1 to 20 characters after normalizing', () => {
        expect(isValidNickname('A')).toBe(true);
        expect(isValidNickname('x'.repeat(20))).toBe(true);
        expect(isValidNickname('x'.repeat(21))).toBe(false);
        expect(isValidNickname('   ')).toBe(false);
        expect(isValidNickname(42)).toBe(false);
    });
});

describe('DEFAULT_GAME_SETTINGS', () => {
    it('cannot be changed by a room that uses it', () => {
        const settings = DEFAULT_GAME_SETTINGS as { targetScore: number };

        expect(() => {
            settings.targetScore = 3;
        }).toThrow(TypeError);
        expect(DEFAULT_GAME_SETTINGS.targetScore).toBe(10);
    });
});

describe('isValidGameSettings', () => {
    const now = new Date('2026-06-01');

    it('accepts the default settings', () => {
        expect(isValidGameSettings(DEFAULT_GAME_SETTINGS, now)).toBe(true);
    });

    it.each([1, 50])('accepts a target score of %i', (targetScore) => {
        expect(isValidGameSettings({ targetScore, startingYear: 2000 }, now)).toBe(true);
    });

    it.each([1900, 2026])('accepts a starting year of %i', (startingYear) => {
        expect(isValidGameSettings({ targetScore: 10, startingYear }, now)).toBe(true);
    });

    it.each([0, 51, -1, 10.5, '10'])('rejects a target score of %p', (targetScore) => {
        expect(isValidGameSettings({ targetScore, startingYear: 2000 }, now)).toBe(false);
    });

    it.each([1899, 2027, 1999.5])('rejects a starting year of %p', (startingYear) => {
        expect(isValidGameSettings({ targetScore: 10, startingYear }, now)).toBe(false);
    });

    it('rejects settings with a missing field', () => {
        expect(isValidGameSettings({ startingYear: 2000 }, now)).toBe(false);
        expect(isValidGameSettings({ targetScore: 10 }, now)).toBe(false);
    });

    it.each([null, 'settings', [10, 2000]])('rejects %p', (value) => {
        expect(isValidGameSettings(value, now)).toBe(false);
    });

    it('accepts an object with an extra field', () => {
        expect(isValidGameSettings({ targetScore: 10, startingYear: 2000, extra: true }, now)).toBe(true);
    });
});
