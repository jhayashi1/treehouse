import {describe, expect, it} from 'vitest';

import {ITEM_STATS} from '../../shared/live';
import {isStat} from './symbols';

describe('isStat', () => {
    it('knows every stat an item can have', () => {
        expect(ITEM_STATS.filter((stat) => !isStat(stat))).toEqual([]);
    });

    it('turns down names the game has no symbol for', () => {
        expect(isStat('triggers')).toBe(false);
        expect(isStat('maxhp')).toBe(false);
        // Every object has a toString; it is not a stat.
        expect(isStat('toString')).toBe(false);
    });
});
