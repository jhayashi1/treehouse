import {describe, expect, it} from 'vitest';

import type {LiveItem} from '../../shared/live';

import {gainsBetween, gainsGiven, neighbourSlot, statsBefore} from './gains';

const item = (id: number, slot: number, stats: Record<string, number>, overrides: Partial<LiveItem> = {}): LiveItem => ({
    base    : {},
    buffs   : [],
    counters: {},
    id,
    item    : `item${String(id)}`,
    name    : `Item ${String(id)}`,
    price   : 0,
    rarity  : null,
    slot,
    stars   : 0,
    stats,
    team    : 1,
    ...overrides,
});

describe('gainsBetween', () => {
    it('lists the stats that changed, and only those both readings have', () => {
        expect(gainsBetween({cooldown: 6.2, damage: 30, multicast: 1}, {cooldown: 3.6, damage: 30, multicast: 4, shield: 5}))
            .toEqual([{from: 1, stat: 'multicast', to: 4}, {from: 6.2, stat: 'cooldown', to: 3.6}]);
    });

    it('ignores the noise of a stored fraction', () => {
        expect(gainsBetween({cooldown: 3.1}, {cooldown: 3.1000001})).toEqual([]);
    });
});

describe('neighbourSlot', () => {
    it('finds the slots around one, two to a row', () => {
        expect(neighbourSlot(5, 'above')).toBe(3);
        expect(neighbourSlot(3, 'below')).toBe(5);
        expect(neighbourSlot(3, 'right')).toBe(4);
        expect(neighbourSlot(4, 'left')).toBe(3);
    });

    it('stops at the edges of the tower', () => {
        expect(neighbourSlot(1, 'above')).toBeNull();
        expect(neighbourSlot(6, 'below')).toBeNull();
        expect(neighbourSlot(3, 'left')).toBeNull();
        expect(neighbourSlot(4, 'right')).toBeNull();
    });

    it('keeps to the opponent\'s tower for its slots, and has nothing beside a pouch slot', () => {
        expect(neighbourSlot(11, 'above')).toBe(9);
        expect(neighbourSlot(7, 'above')).toBeNull();
        expect(neighbourSlot(-2, 'above')).toBeNull();
    });
});

describe('gainsGiven', () => {
    const catcher = item(1, 5, {cooldown: 5.4}, {buffs: ['above'], item: 'dreamCatcher'});
    const launcher = item(2, 3, {cooldown: 3.6, damage: 30, multicast: 3});

    it('reads what an item has done off the neighbour it acts on, limited to the stats it gives', () => {
        const earlier = new Map([[2, {cooldown: 4, damage: 30, multicast: 0}]]);
        const axe = item(3, 1, {damage: 20}, {buffs: ['below'], item: 'diamondAxe'});
        const fragment = item(4, 5, {cooldown: 8}, {buffs: ['above'], item: 'lostFragment'});

        expect(gainsGiven(catcher, [catcher, launcher], earlier)).toEqual([{gains: [{from: 4, stat: 'cooldown', to: 3.6}], neighbour: launcher, where: 'above'}]);
        expect(gainsGiven(fragment, [fragment, launcher], earlier)).toEqual([{gains: [{from: 0, stat: 'multicast', to: 3}], neighbour: launcher, where: 'above'}]);
        expect(gainsGiven(axe, [axe, launcher], earlier)).toEqual([]);
    });

    it('says nothing when the neighbour has not changed, is missing, or is the other side\'s', () => {
        expect(gainsGiven(catcher, [catcher, launcher], new Map([[2, launcher.stats]]))).toEqual([]);
        expect(gainsGiven(catcher, [catcher], new Map())).toEqual([]);
        expect(gainsGiven(catcher, [catcher, {...launcher, team: 2}], new Map([[2, {cooldown: 4}]]))).toEqual([]);
    });
});

describe('statsBefore', () => {
    it('follows the stats outside a fight and holds them through one', () => {
        const shop = statsBefore(new Map(), [item(1, 1, {multicast: 18})], false);
        const fight = statsBefore(shop, [item(1, 1, {multicast: 21}), item(2, 7, {damage: 5}, {team: 2})], true);

        expect(fight.get(1)).toEqual({multicast: 18});
        expect(fight.get(2)).toEqual({damage: 5});
        expect(statsBefore(fight, [item(1, 1, {multicast: 21})], false).get(1)).toEqual({multicast: 21});
    });
});
