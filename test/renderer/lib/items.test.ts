import {describe, expect, it} from 'vitest';

import type {ItemStat, RunSummary} from '../../../src/shared/types';

import {itemHighlights, itemPartners, itemsInLens, readItemsView, runsWithItem, sortItems} from '../../../src/renderer/lib/items';

const stat = (item: string, overrides: Partial<ItemStat>): ItemStat => ({
    avgBuyDay  : null,
    avgDamage  : null,
    avgStars   : 0,
    avgTriggers: null,
    avgTrophies: 0,
    bought     : 0,
    fights     : 0,
    item,
    name       : item,
    offered    : 0,
    pouchRuns  : 0,
    rarity     : null,
    runs       : 0,
    wins       : 0,
    ...overrides,
});

const run = (id: number, tower: string[], pouch: string[] = []): RunSummary => ({
    avgEnemyRating: null,
    complete      : true,
    conceded      : false,
    encounters    : [],
    endlessFrom   : null,
    favourite     : false,
    finalDay      : 10,
    firstDay      : null,
    goldGained    : null,
    goldSpent     : null,
    id,
    income        : null,
    items         : [...tower.map((item, index) => ({item, slot: index + 1})), ...pouch.map((item, index) => ({item, slot: -index - 1}))]
        .map(({item, slot}) => ({item, name: item, price: 0, rarity: null, slot, stars: 0, stats: {}})),
    level       : null,
    lives       : null,
    maxHp       : null,
    mode        : 'casual',
    packs       : [],
    perk        : null,
    playedOn    : '2026-12-23',
    ratingAfter : null,
    ratingBefore: null,
    source      : 'save',
    startedAt   : null,
    trophies    : 10,
});

const once = stat('once', {runs: 1, wins: 1});
const often = stat('often', {avgDamage: 40, runs: 9, wins: 6});
const better = stat('better', {runs: 3, wins: 3});
const offered = stat('offered', {offered: 4});

describe('sortItems', () => {
    it('puts items with no runs below a win rate of zero, whichever way the list runs', () => {
        const loser = stat('loser', {runs: 2, wins: 0});

        expect(sortItems([offered, loser, often], {descending: true, key: 'winRate'}).map(({item}) => item)).toEqual(['often', 'loser', 'offered']);
        expect(sortItems([loser, offered], {descending: false, key: 'winRate'}).map(({item}) => item)).toEqual(['offered', 'loser']);
    });

    it('settles ties by runs', () => {
        expect(sortItems([once, better], {descending: true, key: 'winRate'}).map(({item}) => item)).toEqual(['better', 'once']);
    });
});

describe('itemHighlights', () => {
    it('does not call an item the best on a few runs', () => {
        const {damage, played, winning} = itemHighlights([once, often, better, offered]);

        expect([damage?.item, played?.item, winning?.item]).toEqual(['often', 'often', 'often']);
        expect(itemHighlights([once, better])).toMatchObject({damage: null, winning: null});
    });

    it('takes the best win rate among items with as many runs as asked for', () => {
        const proven = stat('proven', {runs: 6, wins: 3});
        const lucky = stat('lucky', {runs: 2, wins: 2});

        expect(itemHighlights([proven, lucky]).winning?.item).toBe('proven');
        expect(itemHighlights([proven, lucky], 2).winning?.item).toBe('lucky');
        expect(itemHighlights([proven, lucky], 9).winning).toBeNull();
    });
});

describe('itemsInLens', () => {
    it('leaves out items that would be a row of blanks', () => {
        expect(itemsInLens([once, offered], 'build')).toEqual([once]);
        expect(itemsInLens([once, offered], 'combat')).toEqual([offered]);
        expect(itemsInLens([once, offered], 'all')).toHaveLength(2);
    });
});

describe('itemPartners', () => {
    const runs = [run(1, ['tome', 'staff', 'staff']), run(2, ['tome', 'staff', 'shield']), run(3, ['shield'], ['tome'])];

    it('counts the runs that had each item beside it in the tower', () => {
        expect(itemPartners(runs, 'tome').map((partner) => [partner.item.item, partner.runs])).toEqual([['staff', 2], ['shield', 1]]);
        expect(runsWithItem(runs, 'tome').map(({id}) => id)).toEqual([1, 2]);
    });
});

describe('readItemsView', () => {
    it('keeps what it knows and drops the rest', () => {
        expect(readItemsView({item: 'tome', lens: 'build', min: 3, name: 7})).toEqual({item: 'tome', lens: 'build', min: 3, name: '7'});
        expect(readItemsView({lens: 'sideways', min: 'many'})).toEqual({});
    });
});
