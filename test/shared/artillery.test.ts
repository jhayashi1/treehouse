import {describe, expect, it} from 'vitest';

import type {LiveItem, SpecialSlot} from '../../src/shared/live';

import {ARTILLERY_COUNTER, artilleryShooters, creditBolts} from '../../src/shared/artillery';

const item = (id: number, slot: number, counters: Record<string, number>, extra: Partial<LiveItem> = {}): LiveItem => ({
    base: {}, buffs: [], counters, id, item: 'arcaneBow', name: 'Amethyst Bow', price: 0, ranged: true, rarity: null, slot, stars: 0, stats: {}, team: 1, ...extra,
});
const slot = (key: string, place: number, team = 1): SpecialSlot => ({key, name: key, slot: place, team, text: null});
const bolts = (items: LiveItem[]): (number | undefined)[] => items.map(({counters}) => counters[ARTILLERY_COUNTER]);

describe('artilleryShooters', () => {
    it('finds ranged items on an Artillery Slot in either tower', () => {
        const items = [
            item(1, 5, {}),
            item(2, 3, {}),
            item(3, 6, {}, {ranged: false}),
            item(4, 2, {}, {ranged: undefined}),
            item(5, 9, {}, {team: 2}),
        ];
        const slots = [slot('artillery', 5), slot('night', 3), slot('artillery', 6), slot('artillery', 2), slot('artillery', 9, 2)];

        expect([...artilleryShooters({items, slots})]).toEqual([1, 5]);
    });
});

describe('creditBolts', () => {
    // The end of a real combat, which the game's own end screen agrees with item by item.
    it('credits the bow with what the logs leave out', () => {
        const items = [
            item(1, 1, {bleedDamageLog: 6091, bleedLog: 276, damageLog: 1728, triggersLog: 54}),
            item(2, 2, {bleedLog: 3, triggersLog: 3}),
            item(3, 6, {bleedDamageLog: 2044, damageLog: 160, poisonLog: 64, triggersLog: 16}),
            item(4, 5, {bleedDamageLog: 536, damageLog: 120, triggersLog: 4}),
            item(5, 3, {bleedDamageLog: 270, damageLog: 36, triggersLog: 3}),
        ];
        const enemyDots = {bleed: 8941, burn: 0, poison: 264, shock: 0};

        expect(bolts(creditBolts(items, new Set([1]), {enemyDots, totalDamage: 30_846, totalDamageEnemy: 1994})))
            .toEqual([19_597, undefined, undefined, undefined, undefined]);
    });

    it('credits no more than the bolts could have done', () => {
        const items = [item(1, 1, {damageLog: 50, triggersLog: 5})];

        expect(bolts(creditBolts(items, new Set([1]), {totalDamage: 1000, totalDamageEnemy: 0}))).toEqual([100]);
    });

    it('shares between two shooters by how often each triggered', () => {
        const items = [item(1, 1, {triggersLog: 6}), item(2, 2, {triggersLog: 2})];

        expect(bolts(creditBolts(items, new Set([1, 2]), {totalDamage: 160, totalDamageEnemy: 0}))).toEqual([120, 40]);
    });

    it('leaves the poison out of the opponent\'s total, as the game does', () => {
        const items = [item(1, 7, {damageLog: 30, triggersLog: 2}, {team: 2})];
        const playerDots = {bleed: 0, burn: 10, poison: 500, shock: 0};

        expect(bolts(creditBolts(items, new Set([1]), {playerDots, totalDamage: 0, totalDamageEnemy: 80}))).toEqual([40]);
    });

    it('keeps the highest figure seen, and adds none without a shooter', () => {
        const held = [item(1, 1, {[ARTILLERY_COUNTER]: 90, damageLog: 100, triggersLog: 5})];

        expect(bolts(creditBolts(held, new Set([1]), {totalDamage: 120, totalDamageEnemy: 0}))).toEqual([90]);
        expect(bolts(creditBolts([item(1, 1, {triggersLog: 5})], new Set(), {totalDamage: 120, totalDamageEnemy: 0}))).toEqual([undefined]);
    });
});
