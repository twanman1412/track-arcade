import {
    DEFAULT_GAME_SETTINGS,
    DEFAULT_SETTINGS_BY_MODE,
    GAME_MODES,
    GameSettings,
    isGuessCorrect,
    isTimelinePlacementCorrect,
    isValidGameSettings,
    isValidNickname,
    normalizeNickname,
    pickGameSettings,
} from './game';

describe('isGuessCorrect', () => {
    it.each([
        ['before', 2000, 1995, true],
        ['before', 2000, 2005, false],
        ['after', 2000, 2005, true],
        ['after', 2000, 1995, false],
    ] as const)('%s %i with release %i -> %s', (side, year, release, expected) => {
        expect(isGuessCorrect(side, year, release)).toBe(expected);
    });

    it('counts a release in the comparison year as correct for both sides', () => {
        expect(isGuessCorrect('before', 1999, 1999)).toBe(true);
        expect(isGuessCorrect('after', 1999, 1999)).toBe(true);
    });
});

describe('isTimelinePlacementCorrect', () => {
    const rowOf = (years: number[]): { releaseYear: number }[] => years.map((releaseYear) => ({ releaseYear }));

    it('accepts a later song after the only song in the row', () => {
        expect(isTimelinePlacementCorrect(rowOf([1985]), 1, 1991)).toBe(true);
    });

    it('rejects a later song before the only song in the row', () => {
        expect(isTimelinePlacementCorrect(rowOf([1985]), 0, 1991)).toBe(false);
    });

    it.each([
        [0, false],
        [1, true],
        [2, true],
        [3, false],
    ])('places a 1985 song in [1979, 1985, 1991] at gap %i -> %s', (gap, expected) => {
        expect(isTimelinePlacementCorrect(rowOf([1979, 1985, 1991]), gap, 1985)).toBe(expected);
    });

    it('accepts a song of the same year on either side of its neighbour', () => {
        expect(isTimelinePlacementCorrect(rowOf([1985]), 0, 1985)).toBe(true);
        expect(isTimelinePlacementCorrect(rowOf([1985]), 1, 1985)).toBe(true);
    });

    it('accepts an earlier song before the first song', () => {
        expect(isTimelinePlacementCorrect(rowOf([1985, 1991]), 0, 1979)).toBe(true);
    });

    it('rejects a song between neighbours it does not fit between', () => {
        expect(isTimelinePlacementCorrect(rowOf([1979, 1985, 1991]), 1, 1995)).toBe(false);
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

describe('GAME_MODES', () => {
    it('lists every mode with Higher or Lower first', () => {
        expect(GAME_MODES).toEqual(['higher-or-lower', 'timeline']);
    });
});

describe('DEFAULT_GAME_SETTINGS', () => {
    it('is Higher or Lower to 10 points from 2000', () => {
        expect(DEFAULT_GAME_SETTINGS).toEqual({ mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 });
    });

    it('cannot be changed by a room that uses it', () => {
        const settings = DEFAULT_GAME_SETTINGS as { targetScore: number };

        expect(() => {
            settings.targetScore = 3;
        }).toThrow(TypeError);
        expect(DEFAULT_GAME_SETTINGS.targetScore).toBe(10);
    });
});

describe('DEFAULT_SETTINGS_BY_MODE', () => {
    it('holds the defaults of each mode', () => {
        expect(DEFAULT_SETTINGS_BY_MODE).toEqual({
            'higher-or-lower': { mode: 'higher-or-lower', targetScore: 10, startingYear: 2000 },
            timeline: { mode: 'timeline', targetScore: 10 },
        });
    });

    it('has valid settings for every mode', () => {
        for (const mode of GAME_MODES) {
            expect(isValidGameSettings(DEFAULT_SETTINGS_BY_MODE[mode], new Date('2026-06-01'))).toBe(true);
        }
    });

    it('cannot be changed', () => {
        const byMode = DEFAULT_SETTINGS_BY_MODE as unknown as { timeline: { targetScore: number } };

        expect(() => {
            byMode.timeline.targetScore = 3;
        }).toThrow(TypeError);
        expect(() => {
            byMode.timeline = { targetScore: 3 };
        }).toThrow(TypeError);
        expect(DEFAULT_SETTINGS_BY_MODE.timeline.targetScore).toBe(10);
    });
});

describe('isValidGameSettings', () => {
    const now = new Date('2026-06-01');
    const higherOrLower = (fields: Record<string, unknown>): Record<string, unknown> => ({
        mode: 'higher-or-lower',
        targetScore: 10,
        startingYear: 2000,
        ...fields,
    });
    const timeline = (fields: Record<string, unknown>): Record<string, unknown> => ({
        mode: 'timeline',
        targetScore: 10,
        ...fields,
    });

    it('accepts the default settings', () => {
        expect(isValidGameSettings(DEFAULT_GAME_SETTINGS, now)).toBe(true);
    });

    it('accepts Timeline settings', () => {
        expect(isValidGameSettings({ mode: 'timeline', targetScore: 10 }, now)).toBe(true);
    });

    it('accepts Timeline settings with an extra starting year', () => {
        expect(isValidGameSettings({ mode: 'timeline', targetScore: 10, startingYear: 2000 }, now)).toBe(true);
    });

    it('rejects settings without a mode', () => {
        expect(isValidGameSettings({ targetScore: 10, startingYear: 2000 }, now)).toBe(false);
    });

    it.each(['bingo', 42, null])('rejects an unknown mode %p', (mode) => {
        expect(isValidGameSettings(higherOrLower({ mode }), now)).toBe(false);
    });

    it('rejects Higher or Lower settings without a starting year', () => {
        expect(isValidGameSettings({ mode: 'higher-or-lower', targetScore: 10 }, now)).toBe(false);
    });

    it.each([1, 50])('accepts a target score of %i in both modes', (targetScore) => {
        expect(isValidGameSettings(higherOrLower({ targetScore }), now)).toBe(true);
        expect(isValidGameSettings(timeline({ targetScore }), now)).toBe(true);
    });

    it.each([0, 51, -1, 10.5, '10', undefined])('rejects a target score of %p in both modes', (targetScore) => {
        expect(isValidGameSettings(higherOrLower({ targetScore }), now)).toBe(false);
        expect(isValidGameSettings(timeline({ targetScore }), now)).toBe(false);
    });

    it.each([1900, 2026])('accepts a starting year of %i', (startingYear) => {
        expect(isValidGameSettings(higherOrLower({ startingYear }), now)).toBe(true);
    });

    it.each([1899, 2027, 1999.5, '2000'])('rejects a starting year of %p', (startingYear) => {
        expect(isValidGameSettings(higherOrLower({ startingYear }), now)).toBe(false);
    });

    it('ignores an invalid field that belongs to another mode', () => {
        expect(isValidGameSettings(timeline({ startingYear: 1 }), now)).toBe(true);
    });

    it.each([null, 'settings', [10, 2000]])('rejects %p', (value) => {
        expect(isValidGameSettings(value, now)).toBe(false);
    });

    it('accepts an object with an extra field', () => {
        expect(isValidGameSettings(higherOrLower({ extra: true }), now)).toBe(true);
    });
});

describe('pickGameSettings', () => {
    it('keeps the base fields and the starting year of Higher or Lower', () => {
        const settings = { mode: 'higher-or-lower', targetScore: 5, startingYear: 1990, extra: true } as GameSettings;

        expect(pickGameSettings(settings)).toEqual({ mode: 'higher-or-lower', targetScore: 5, startingYear: 1990 });
    });

    it('drops another mode’s fields and extra fields from Timeline settings', () => {
        const settings = { mode: 'timeline', targetScore: 5, startingYear: 1990, extra: true } as GameSettings;

        expect(pickGameSettings(settings)).toEqual({ mode: 'timeline', targetScore: 5 });
    });

    it('returns a copy', () => {
        const settings: GameSettings = { mode: 'timeline', targetScore: 5 };

        const picked = pickGameSettings(settings);

        expect(picked).not.toBe(settings);
    });
});
