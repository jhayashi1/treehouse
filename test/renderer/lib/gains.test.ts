import {describe, expect, it} from 'vitest';

import type {LiveItem, Opponent} from '../../../src/shared/live';

import {gainsBetween, gainsByStat, gainsGiven, gainsInFight, lastingBefore, neighbourSlot, statsBefore} from '../../../src/renderer/lib/gains';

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

    it('ignores lifesteal changes', () => {
        expect(gainsBetween({damage: 10, lifesteal: 1}, {damage: 10, lifesteal: 2})).toEqual([]);
    });
});

describe('gainsInFight', () => {
    it('tells what an item keeps from what it has for this fight only', () => {
        // Nightfall keeps the damage it gains as combat starts; a Warhorn's bonus goes with the fight.
        expect(gainsInFight({crit: 0, damage: 40}, {lasting: {crit: 15, damage: 65}, stats: {crit: 15, damage: 185}})).toEqual([
            {from: 40, kept: true, stat: 'damage', to: 65},
            {from: 65, kept: false, stat: 'damage', to: 185},
            {from: 0, kept: true, stat: 'crit', to: 15},
        ]);
    });

    it('does not take charges being used up for a loss', () => {
        expect(gainsInFight({charges: 4}, {lasting: {charges: 4}, stats: {charges: 1}})).toEqual([]);
        expect(gainsInFight({charges: 4}, {lasting: {charges: 6}, stats: {charges: 2}})).toEqual([{from: 4, kept: true, stat: 'charges', to: 6}]);
    });

    it('cannot tell the two apart in a record without lasting values', () => {
        expect(gainsInFight({damage: 40}, {stats: {damage: 185}})).toEqual([{from: 40, stat: 'damage', to: 185}]);
    });

    it('subtracts pre-fight temporary bonuses using beforeLasting', () => {
        // Shield Slot puts +25 in shieldTemp outside combat: lasting stays 0, stats stays 25.
        expect(gainsInFight({shield: 25}, {lasting: {shield: 0}, stats: {shield: 25}}, {shield: 0})).toEqual([]);
        // Melee Slot adds +91 in damageTemp while Bone Club permanently gains +54 (364 -> 418).
        expect(gainsInFight({damage: 455}, {lasting: {damage: 418}, stats: {damage: 509}}, {damage: 364}))
            .toEqual([{from: 455, kept: true, stat: 'damage', to: 509}]);
        // Both permanent (+54) and extra temporary (+29) changes are reported cleanly.
        expect(gainsInFight({damage: 455}, {lasting: {damage: 418}, stats: {damage: 538}}, {damage: 364})).toEqual([
            {from: 455, kept: true, stat: 'damage', to: 509},
            {from: 509, kept: false, stat: 'damage', to: 538},
        ]);
    });

    it('suppresses exact permanent/temporary cancellations when beforeLasting is missing', () => {
        // Legacy Shield Slot record: before=25, lasting=0, stats=25.
        expect(gainsInFight({shield: 25}, {lasting: {shield: 0}, stats: {shield: 25}})).toEqual([]);
        // Legacy Magic Slot record: before=2.25, lasting=3, stats=2.25.
        expect(gainsInFight({cooldown: 2.25}, {lasting: {cooldown: 3}, stats: {cooldown: 2.25}})).toEqual([]);
    });

    it('ignores lifesteal changes in combat', () => {
        expect(gainsInFight({damage: 20, lifesteal: 1}, {lasting: {damage: 20, lifesteal: 1}, stats: {damage: 20, lifesteal: 2}}, {damage: 20, lifesteal: 1})).toEqual([]);
    });
});

describe('gainsByStat', () => {
    it('makes one entry of a stat gained both ways, from before the fight to now', () => {
        const kept = {from: 40, kept: true, stat: 'damage', to: 65};
        const forNow = {from: 65, kept: false, stat: 'damage', to: 185};
        const crit = {from: 0, kept: true, stat: 'crit', to: 15};

        expect(gainsByStat([kept, forNow, crit])).toEqual([
            {from: 40, parts: [kept, forNow], stat: 'damage', to: 185},
            {from: 0, parts: [crit], stat: 'crit', to: 15},
        ]);
    });

    it('keeps a stat gained one way, or in a record that cannot say which, as it is', () => {
        const forNow = {from: 4, kept: false, stat: 'cooldown', to: 3.6};
        const unclear = {from: 40, stat: 'damage', to: 185};

        expect(gainsByStat([forNow])).toEqual([{from: 4, parts: [forNow], stat: 'cooldown', to: 3.6}]);
        expect(gainsByStat([unclear])).toEqual([{from: 40, parts: [unclear], stat: 'damage', to: 185}]);
        expect(gainsByStat([])).toEqual([]);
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

const NOBODY: Opponent = {
    day        : null,
    dps        : {},
    encounters : [],
    gold       : null,
    income     : null,
    items      : [],
    level      : null,
    lives      : null,
    luck       : null,
    maxHp      : null,
    name       : null,
    perk       : null,
    rating     : null,
    shockDamage: null,
    slots      : [],
    trophies   : null,
};

describe('statsBefore', () => {
    it('follows the stats outside a fight and holds them through one', () => {
        const shop = statsBefore(new Map(), [item(1, 1, {multicast: 18})], false);
        const fight = statsBefore(shop, [item(1, 1, {multicast: 21}), item(2, 7, {damage: 5}, {team: 2})], true);

        expect(fight.get(1)).toEqual({multicast: 18});
        expect(fight.get(2)).toEqual({damage: 5});
        expect(statsBefore(fight, [item(1, 1, {multicast: 21})], false).get(1)).toEqual({multicast: 21});
    });

    it('takes an opponent\'s item back to the stats in the game\'s record of them', () => {
        const theirs = item(2, 7, {crit: 75, haste: 0}, {team: 2});
        const opponent = {...NOBODY, items: [{item: 'item2', price: 35, rotation: 0, slot: 7, stars: 0, stats: {crit: 60}}]};
        const first = statsBefore(new Map(), [item(1, 7, {crit: 10}), theirs], true, opponent);

        // What the record leaves out stays as first read, and your own items are not theirs.
        expect(first.get(2)).toEqual({crit: 60, haste: 0});
        expect(first.get(1)).toEqual({crit: 10});
        // The record goes a moment before the tower does; what it said stands.
        expect(statsBefore(first, [{...theirs, stats: {crit: 90, haste: 0}}], true, null).get(2)).toEqual({crit: 60, haste: 0});
    });
});

describe('lastingBefore', () => {
    it('follows player items outside a fight, holds them through one, and omits opponent items', () => {
        const mine = item(1, 1, {shield: 25}, {lasting: {shield: 0}});
        const theirs = item(2, 7, {shield: 25}, {lasting: {shield: 0}, team: 2});
        const shop = lastingBefore(new Map(), [mine], false);
        const fight = lastingBefore(shop, [{...mine, lasting: {shield: 10}, stats: {shield: 35}}, theirs], true);

        expect(fight.get(1)).toEqual({shield: 0});
        expect(fight.has(2)).toBe(false);
        expect(lastingBefore(fight, [{...mine, lasting: {shield: 10}, stats: {shield: 35}}], false).get(1)).toEqual({shield: 10});
    });
});
