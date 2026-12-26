import {describe, expect, it} from 'vitest';

import {currentStats} from '../../src/reader/stats';

describe('currentStats', () => {
    it('adds temporary bonuses onto permanent stats', () => {
        expect(currentStats({crit: 10, damage: 20}, {crit: 5, damage: 12})).toMatchObject({crit: 15, damage: 32});
    });

    it('uses cooldownTemp when set, and falls back to permanent cooldown otherwise', () => {
        expect(currentStats({cooldown: 2.9}, {cooldown: 2.5}, 1, true)).toMatchObject({cooldown: 2.5});
        expect(currentStats({cooldown: 2.9}, {cooldown: 0}, 1, true)).toMatchObject({cooldown: 2.9});
    });

    it('undoes the combat speed multiplier on cooldownTemp during a fight at 2x speed', () => {
        expect(currentStats({cooldown: 2.9}, {cooldown: 1.45}, 2, true)).toMatchObject({cooldown: 2.9});
        expect(currentStats({cooldown: 2.9}, {cooldown: 1.25}, 2, true)).toMatchObject({cooldown: 2.5});
        // Outside combat, cooldownTemp is not divided by speedup even when 2x is selected.
        expect(currentStats({cooldown: 2.9}, {cooldown: 2.9}, 2, false)).toMatchObject({cooldown: 2.9});
    });

    it('uses chargesTemp as remaining charges in combat and permanent charges outside combat', () => {
        expect(currentStats({charges: 4}, {charges: 4}, 1, false)).toMatchObject({charges: 4});
        expect(currentStats({charges: 4}, {charges: 2}, 1, true)).toMatchObject({charges: 2});
        expect(currentStats({charges: 4}, {charges: 0}, 1, true)).toMatchObject({charges: 0});
        expect(currentStats({charges: 4}, {charges: 5}, 1, true)).toMatchObject({charges: 5});
    });

    it('matches permanent stats outside a fight when additive temps are zero and cooldownTemp equals cooldown', () => {
        expect(currentStats({bleed: 2, cooldown: 2.9, damage: 20}, {bleed: 0, cooldown: 2.9, damage: 0}))
            .toMatchObject({bleed: 2, cooldown: 2.9, damage: 20});
    });
});
