import {describe, expect, it} from 'vitest';

import {currentStats} from './stats';

describe('currentStats', () => {
    it('adds temporary bonuses onto permanent stats', () => {
        expect(currentStats({crit: 10, damage: 20}, {crit: 5, damage: 12})).toMatchObject({crit: 15, damage: 32});
    });

    it('uses cooldownTemp when set, and falls back to permanent cooldown otherwise', () => {
        expect(currentStats({cooldown: 2.9}, {cooldown: 2.5})).toMatchObject({cooldown: 2.5});
        expect(currentStats({cooldown: 2.9}, {cooldown: 0})).toMatchObject({cooldown: 2.9});
    });

    it('matches permanent stats outside a fight when additive temps are zero and cooldownTemp equals cooldown', () => {
        expect(currentStats({bleed: 2, cooldown: 2.9, damage: 20}, {bleed: 0, cooldown: 2.9, damage: 0}))
            .toMatchObject({bleed: 2, cooldown: 2.9, damage: 20});
    });
});
