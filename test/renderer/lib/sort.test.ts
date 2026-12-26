import {describe, expect, it} from 'vitest';

import type {LiveItem} from '../../../src/shared/live';

import {ariaSort, nextSort, sortLiveItems} from '../../../src/renderer/lib/sort';

const item = (id: number, name: string, slot: number, counters: Record<string, number> = {}): LiveItem => ({
    base  : {},
    buffs : [],
    counters,
    id,
    item  : name.toLowerCase(),
    name,
    price : 0,
    rarity: null,
    slot,
    stars : 0,
    stats : {},
    team  : 1,
});

const ids = (items: LiveItem[]): number[] => items.map((entry) => entry.id);

describe('nextSort', () => {
    it('flips the direction when the same column is clicked again', () => {
        expect(nextSort({descending: true, key: 'damageLog'}, 'damageLog', true)).toEqual({descending: false, key: 'damageLog'});
        expect(nextSort({descending: false, key: 'name'}, 'name', false)).toEqual({descending: true, key: 'name'});
    });

    it('starts another column in the direction asked for', () => {
        expect(nextSort({descending: false, key: 'place'}, 'damageLog', true)).toEqual({descending: true, key: 'damageLog'});
        expect(nextSort({descending: true, key: 'damageLog'}, 'name', false)).toEqual({descending: false, key: 'name'});
    });
});

describe('ariaSort', () => {
    it('names the direction only for the column the table is sorted by', () => {
        expect(ariaSort({descending: true, key: 'damageLog'}, true)).toBe('descending');
        expect(ariaSort({descending: false, key: 'damageLog'}, true)).toBe('ascending');
        expect(ariaSort({descending: true, key: 'damageLog'}, false)).toBe('none');
    });
});

describe('sortLiveItems', () => {
    // Given out of order: a pouch item, then tower slots 3, 1 and 2.
    const items = [
        item(1, 'Potion', 0),
        item(2, 'Whip', 3, {bleedLog: 4, damageLog: 30}),
        item(3, 'Dagger', 1, {damageLog: 30, poisonLog: 9}),
        item(4, 'Axe', 2, {damageLog: 80}),
    ];

    it('puts tower slots in order and the pouch last by default', () => {
        expect(ids(sortLiveItems(items, {descending: false, key: 'place'}))).toEqual([3, 4, 2, 1]);
        expect(ids(sortLiveItems(items, {descending: true, key: 'place'}))).toEqual([1, 2, 4, 3]);
    });

    it('orders by name', () => {
        expect(ids(sortLiveItems(items, {descending: false, key: 'name'}))).toEqual([4, 3, 1, 2]);
    });

    it('orders by a counter and keeps ties in place order either way round', () => {
        expect(ids(sortLiveItems(items, {descending: true, key: 'damageLog'}))).toEqual([4, 3, 2, 1]);
        expect(ids(sortLiveItems(items, {descending: false, key: 'damageLog'}))).toEqual([1, 3, 2, 4]);
    });

    it('orders damage by all the damage in the bar', () => {
        const bow = item(5, 'Bow', 4, {artilleryLog: 60, bleedDamageLog: 10, damageLog: 5, shieldLog: 500, shockDmgLog: 4});

        expect(ids(sortLiveItems([...items, bow], {descending: true, key: 'damageLog'}))).toEqual([4, 5, 3, 2, 1]);
    });

    it('counts a counter an item lacks as zero', () => {
        expect(ids(sortLiveItems(items, {descending: true, key: 'poisonLog'}))).toEqual([3, 4, 2, 1]);
        expect(ids(sortLiveItems(items, {descending: true, key: 'cleansedLog'}))).toEqual([3, 4, 2, 1]);
    });

    it('leaves the list it was given as it was', () => {
        sortLiveItems(items, {descending: true, key: 'damageLog'});

        expect(ids(items)).toEqual([1, 2, 3, 4]);
    });
});
