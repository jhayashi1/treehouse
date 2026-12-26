import {describe, expect, it} from 'vitest';

import type {Sample} from '../../src/shared/live';

import {fatigueAtEnd, fatigueDealt} from '../../src/shared/fatigue';

// One reading with both health bars, the damage totals and the poison the player has taken.
const reading = (player: number, enemy: number, totalDamage: number, totalDamageEnemy: number, poison = 0): Sample => ({
    conceding       : false,
    day             : 1,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : {hp: enemy, maxHp: 20_000},
    enemyName       : null,
    fatigue         : 0,
    gold            : 0,
    income          : 0,
    inRun           : true,
    items           : [],
    lastMatch       : null,
    level           : 1,
    lives           : 10,
    luck            : 0,
    maxHp           : 20_000,
    mode            : 'ranked',
    offers          : [],
    packs           : [],
    perk            : null,
    phase           : 'combat',
    player          : {dots: {bleed: 0, burn: 0, poison, shock: 0}, hp: player, maxHp: 20_000},
    potions         : [],
    rating          : null,
    reroll          : null,
    rewards         : [],
    slots           : [],
    speed           : 2,
    t               : 0,
    totalDamage,
    totalDamageEnemy,
    totalEnemyRating: null,
    trophies        : 0,
    xp              : 0,
    xpMax           : 0,
});

describe('fatigueDealt', () => {
    it('is nothing before the first hit', () => {
        expect(fatigueDealt(2, 0)).toBe(0);
        expect(fatigueDealt(0, 0)).toBe(0);
    });

    it('adds up the hits landed at the first size', () => {
        expect(fatigueDealt(2, 1)).toBe(2);
        expect(fatigueDealt(2, 3)).toBe(6);
    });

    it('counts four hits of each size before the size doubles', () => {
        // 2 + 2 + 2 + 2, then the next hit is 4.
        expect(fatigueDealt(4, 0)).toBe(8);
        // Four each of 2, 4 and 8, then two of 16.
        expect(fatigueDealt(16, 2)).toBe(8 + 16 + 32 + 32);
        expect(fatigueDealt(256, 0)).toBe(4 * (2 + 4 + 8 + 16 + 32 + 64 + 128));
    });
});

// Each pair below is the last reading in a combat and the first after it, as read from the
// game over one run. What fatigue had really dealt was seen by a second, faster reader.
describe('fatigueAtEnd', () => {
    it('adds the hit that ended the combat when both sides lost exactly that and nothing else', () => {
        // Four each of 2, 4, 8 and 16 had landed; the next hit, of 32, felled both sides.
        expect(fatigueAtEnd(120, reading(28, 16, 364, 510), reading(-4, -16, 364, 510))).toBe(152);
        expect(fatigueAtEnd(1528, reading(218, 216, 1208, 0), reading(-38, -40, 1208, 0))).toBe(1784);
    });

    it('sets aside the damage the items dealt in the same moment', () => {
        // The player lost 66 with 2 dealt to them, the opponent 123 with 59: a hit of 64.
        expect(fatigueAtEnd(312, reading(328, 93, 413, 276), reading(262, -30, 472, 278))).toBe(376);
        expect(fatigueAtEnd(1784, reading(9774, 199, 1627, 4804), reading(9518, -158, 1728, 4804))).toBe(2040);
    });

    it('sets aside the poison the player took, which the damage total leaves out', () => {
        expect(fatigueAtEnd(120, reading(100, 16, 364, 510, 40), reading(58, -16, 364, 510, 50))).toBe(152);
    });

    it('counts the hit when one side lost exactly that and the other blocked part of it', () => {
        // A hit of 1024: the player lost 1044 with 20 dealt, the opponent only 754 with 30.
        expect(fatigueAtEnd(4088, reading(11_521, 489, 5239, 3253), reading(10_477, -265, 5269, 3273))).toBe(5112);
    });

    it('counts two hits when both landed since the last reading', () => {
        // The fourth hit of 64, then the first of 128.
        expect(fatigueAtEnd(440, reading(500, 150, 900, 300), reading(308, -42, 900, 300))).toBe(632);
    });

    it('adds nothing when one side lost no health that is not accounted for', () => {
        // The player fell to 120 damage, most of it blocked; the opponent lost nothing.
        expect(fatigueAtEnd(48, reading(12, 945, 1134, 8969), reading(-28, 945, 1134, 9089))).toBe(48);
    });

    it('adds nothing when what was lost is not what the next hits come to', () => {
        expect(fatigueAtEnd(120, reading(100, 100, 0, 0), reading(90, 90, 0, 0))).toBe(120);
    });

    it('adds nothing before fatigue has landed a hit', () => {
        expect(fatigueAtEnd(0, reading(100, 100, 0, 0), reading(98, 98, 0, 0))).toBe(0);
    });

    it('adds nothing when a bar is missing or the totals have already been cleared', () => {
        const before = reading(28, 16, 364, 510);

        expect(fatigueAtEnd(120, before, {...reading(-4, -16, 364, 510), enemy: null})).toBe(120);
        expect(fatigueAtEnd(120, before, reading(-4, -16, 0, 0))).toBe(120);
    });
});
