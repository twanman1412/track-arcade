import { isGuessCorrect, isValidNickname, normalizeNickname } from './game';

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
