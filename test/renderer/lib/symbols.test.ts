import {describe, expect, it} from 'vitest';

import {isStat} from '../../../src/renderer/lib/symbols';
import {ITEM_STATS} from '../../../src/shared/live';

describe('isStat', () => {
    it('knows every stat an item can have', () => {
        expect(ITEM_STATS.filter((stat) => !isStat(stat))).toEqual([]);
    });

    it('turns down names the game has no symbol for', () => {
        expect(isStat('frost')).toBe(false);
        // Every object has a toString; it is not a stat.
        expect(isStat('toString')).toBe(false);
    });
});
