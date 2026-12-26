import {describe, expect, it} from 'vitest';

import type {FightItem, FightRecord, LiveItem, Sample} from '../../../src/shared/live';

import {availableMetrics, chartPoints, damageHistory, dayFigures, isMarked, MOST_SERIES, OTHER} from '../../../src/renderer/lib/damage-history';

// [item, damage] or [item, damage, slot]. Each copy gets an id of its own.
type Entry = [string, number, number?];

const fightItems = (entries: Entry[], team = 1): FightItem[] => entries.map(([key, damage, slot = 1], index) => ({
    before  : {},
    counters: {damageLog: damage, triggersLog: 3},
    id      : team * 1000 + index,
    item    : key,
    name    : key.toUpperCase(),
    slot,
    stars   : 0,
    stats   : {},
    team,
}));

const fight = (day: number, entries: Entry[], overrides: Partial<FightRecord> = {}): FightRecord => ({
    day,
    durationMs      : 10_000,
    enemyHpEnd      : 0,
    enemyMaxHp      : 500,
    enemyName       : 'Maelle',
    fatigue         : 0,
    items           : [...fightItems(entries), ...fightItems([['dagger', 999]], 2)],
    playerHpEnd     : 100,
    playerMaxHp     : 500,
    result          : 'win',
    startedAt       : day * 60_000,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    ...overrides,
});

const reading = (day: number, entries: Entry[], phase: Sample['phase'] = 'combat'): Sample => ({
    conceding       : false,
    day,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : {hp: 300, maxHp: 500},
    enemyName       : 'Maelle',
    fatigue         : 0,
    gold            : 0,
    income          : 0,
    inRun           : true,
    items           : fightItems(entries).map((item): LiveItem => ({...item, base: {}, buffs: [], price: 0, rarity: null})),
    lastMatch       : null,
    level           : 1,
    lives           : 10,
    luck            : 0,
    maxHp           : 500,
    mode            : 'casual',
    offers          : [],
    packs           : [],
    perk            : null,
    phase,
    player          : {hp: 400, maxHp: 500},
    potions         : [],
    rating          : null,
    reroll          : null,
    rewards         : [],
    slots           : [],
    speed           : 1,
    t               : 0,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    totalEnemyRating: null,
    trophies        : 0,
    xp              : 0,
    xpMax           : 0,
});

const line = (history: ReturnType<typeof damageHistory>, key: string): ReturnType<typeof damageHistory>['series'][number] | undefined => history.series
    .find((series) => series.key === key);

const colors = (history: ReturnType<typeof damageHistory>): Record<string, null | number> => Object.fromEntries(history.series.map((series) => [series.key, series.slot]));

describe('damageHistory', () => {
    it('has nothing to show before the first fight', () => {
        expect(damageHistory([], null)).toEqual({days: [], liveDay: null, rows: [], series: []});
        expect(damageHistory([], reading(1, [['staff', 0]], 'shop'))).toEqual({days: [], liveDay: null, rows: [], series: []});
    });

    it('gives each of the player\'s tower items a line, a day at a time and added up', () => {
        const history = damageHistory([fight(1, [['staff', 100], ['spear', 40]]), fight(2, [['staff', 150], ['spear', 10]])], null);

        expect(history.days).toEqual([1, 2]);
        expect(history.liveDay).toBeNull();
        expect(line(history, 'staff')).toMatchObject({each: [100, 150], name: 'STAFF', total: [100, 250]});
        expect(line(history, 'spear')).toMatchObject({each: [40, 10], total: [40, 50]});
        // The opponent's dagger is nobody's line.
        expect(history.series.map((series) => series.key)).toEqual(['staff', 'spear']);
    });

    it('adds copies of an item together, and counts their fight once', () => {
        const history = damageHistory([fight(1, [['bow', 30], ['bow', 50]]), fight(2, [['bow', 100]])], null);

        expect(line(history, 'bow')).toMatchObject({each: [80, 100], total: [80, 180]});
        expect(history.rows).toEqual([
            {average: 90, best: {damage: 100, day: 2}, fights: 2, item: 'bow', name: 'BOW', series: 'bow', share: 100, stars: 0, total: 180},
        ]);
    });

    it('leaves out the pouch, and items that never dealt damage', () => {
        const history = damageHistory([fight(1, [['staff', 100], ['shield', 0], ['tome', 60, -2]])], null);

        expect(history.series.map((series) => series.key)).toEqual(['staff']);
        expect(history.rows.map((row) => row.item)).toEqual(['staff']);
    });

    it('ranks the items, with each one\'s part of the damage, its average and its best day', () => {
        const history = damageHistory([
            fight(1, [['staff', 100], ['spear', 300]]),
            fight(2, [['staff', 500]]),
            fight(3, [['staff', 60], ['spear', 40]]),
        ], null);

        expect(history.rows.map(({average, best, fights, item, share, total}) => ({average, best, fights, item, share, total}))).toEqual([
            {average: 220, best: {damage: 500, day: 2}, fights: 3, item: 'staff', share: 66, total: 660},
            {average: 170, best: {damage: 300, day: 1}, fights: 2, item: 'spear', share: 34, total: 340},
        ]);
    });

    it('leaves a gap on a day an item sat out, and holds its total level across it', () => {
        const history = damageHistory([
            fight(1, [['staff', 100], ['spear', 30]]),
            fight(2, [['staff', 100]]),
            fight(3, [['staff', 100], ['spear', 50]]),
        ], null);

        expect(line(history, 'spear')).toMatchObject({each: [30, null, 50], total: [30, 30, 80]});
    });

    it('starts a line at the item\'s first fight and ends it at its last', () => {
        const history = damageHistory([
            fight(1, [['staff', 100], ['torch', 70]]),
            fight(2, [['staff', 100], ['torch', 20]]),
            fight(3, [['staff', 100], ['bow', 90]]),
            fight(4, [['staff', 100], ['bow', 10]]),
        ], null);

        // Sold after day 2.
        expect(line(history, 'torch')).toMatchObject({each: [70, 20, null, null], total: [70, 90, null, null]});
        // Bought on day 3.
        expect(line(history, 'bow')).toMatchObject({each: [null, null, 90, 10], total: [null, null, 90, 100]});
    });

    it('keeps a day with no fight on record on the axis', () => {
        const history = damageHistory([fight(2, [['staff', 100]]), fight(4, [['staff', 50]])], null);

        expect(history.days).toEqual([2, 3, 4]);
        expect(line(history, 'staff')).toMatchObject({each: [100, null, 50], total: [100, 100, 150]});
    });

    it('adds the days of two fights on one day together', () => {
        const history = damageHistory([fight(1, [['staff', 100]]), fight(1, [['staff', 20]], {startedAt: 90_000})], null);

        expect(line(history, 'staff')).toMatchObject({each: [120], total: [120]});
        expect(history.rows[0]).toMatchObject({average: 60, fights: 2});
    });
});

describe('damageHistory, with a fight under way', () => {
    const finished = [fight(1, [['staff', 100], ['spear', 40]])];

    it('makes the fight the latest day, in the totals but not in the fights or the average', () => {
        const history = damageHistory(finished, reading(2, [['staff', 30], ['bow', 20]]));

        expect(history.days).toEqual([1, 2]);
        expect(history.liveDay).toBe(2);
        expect(line(history, 'staff')).toMatchObject({each: [100, 30], total: [100, 130]});
        expect(line(history, 'spear')).toMatchObject({each: [40, null], total: [40, null]});
        expect(history.rows.map(({average, fights, item, total}) => ({average, fights, item, total}))).toEqual([
            {average: 100, fights: 1, item: 'staff', total: 130},
            {average: 40, fights: 1, item: 'spear', total: 40},
            {average: null, fights: 0, item: 'bow', total: 20},
        ]);
    });

    it('is all there is during the first fight of a run', () => {
        const history = damageHistory([], reading(1, [['staff', 12]]));

        expect(history).toMatchObject({days: [1], liveDay: 1});
        expect(line(history, 'staff')).toMatchObject({each: [12], total: [12]});
    });

    it('shows the day with no lines until an item has dealt damage', () => {
        expect(damageHistory([], reading(1, [['staff', 0]]))).toEqual({days: [1], liveDay: 1, rows: [], series: []});
    });

    it('keeps a fight that has ended until it is on record, and then counts it once', () => {
        // The counters stay on screen for a few seconds after the fight.
        const lingering = reading(2, [['staff', 60]], 'between');

        expect(damageHistory(finished, lingering)).toMatchObject({days: [1, 2], liveDay: 2});
        const recorded = damageHistory([...finished, fight(2, [['staff', 60]])], lingering);

        expect(recorded.liveDay).toBeNull();
        expect(line(recorded, 'staff')).toMatchObject({each: [100, 60], total: [100, 160]});
    });

    it('takes no fight from a reading outside one', () => {
        expect(damageHistory(finished, reading(2, [['staff', 0]], 'shop'))).toMatchObject({days: [1], liveDay: null});
        expect(damageHistory(finished, {...reading(2, [['staff', 5]]), day: null})).toMatchObject({days: [1], liveDay: null});
    });
});

describe('damageHistory, with more items than colors', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    // a deals the most and h the least.
    const crowded = fight(1, names.map((name, index): Entry => [name, 800 - index * 100]));

    it('gives the most damaging items a color each and draws the others as one line', () => {
        const history = damageHistory([crowded, fight(2, [['a', 10], ['g', 5]])], null);

        expect(history.series.map((series) => series.key)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', OTHER]);
        expect(history.series.slice(0, MOST_SERIES).map((series) => series.slot)).toEqual([0, 1, 2, 3, 4, 5]);
        // g and h together, with g alone on day 2.
        expect(line(history, OTHER)).toEqual({each: [300, 5], item: null, key: OTHER, name: 'Other items', slot: null, starred: [null, null], total: [300, 305]});
        expect(history.rows.filter((row) => row.series === OTHER).map((row) => row.item)).toEqual(['g', 'h']);
    });

    it('has no line for the others while every item has a color', () => {
        expect(damageHistory([fight(1, [['a', 5], ['b', 3]])], null).series.map((series) => series.key)).toEqual(['a', 'b']);
    });

    it('hands out the colors in the order the items first dealt damage, not by their rank today', () => {
        const history = damageHistory([fight(1, [['staff', 10]]), fight(2, [['staff', 10], ['spear', 500]])], null);

        expect(history.rows.map((row) => row.item)).toEqual(['spear', 'staff']);
        expect(colors(history)).toEqual({spear: 1, staff: 0});
    });

    it('keeps every item\'s color when a newcomer takes the place of the weakest', () => {
        const before = damageHistory([crowded], null);
        // h comes from last place to first. f, now seventh, gives up its color and h takes it.
        const after = damageHistory([crowded, fight(2, [['h', 5000]])], null);

        expect(colors(before)).toEqual({a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, [OTHER]: null});
        expect(colors(after)).toEqual({a: 0, b: 1, c: 2, d: 3, e: 4, h: 5, [OTHER]: null});
        expect(after.rows.filter((row) => row.series === OTHER).map((row) => row.item)).toEqual(['f', 'g']);
    });

    it('does not repaint the items that stay as the fight under way moves the ranks', () => {
        const early = damageHistory([crowded], reading(2, [['g', 50], ['c', 1]]));
        const late = damageHistory([crowded], reading(2, [['g', 2000], ['c', 1]]));

        // g passes f during the fight and takes the one color that came free.
        expect(colors(early)).toEqual({a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, [OTHER]: null});
        expect(colors(late)).toEqual({a: 0, b: 1, c: 2, d: 3, e: 4, g: 5, [OTHER]: null});
    });

    it('colors the same items the same way for either view', () => {
        const history = damageHistory([crowded, fight(2, [['a', 10], ['g', 5]])], null);

        expect(chartPoints(history, 'each').map((point) => Object.keys(point))).toEqual(chartPoints(history, 'total').map((point) => Object.keys(point)));
    });
});

describe('chartPoints', () => {
    it('is one row a day, with every line under its own name', () => {
        const history = damageHistory([fight(1, [['staff', 100], ['spear', 40]]), fight(2, [['staff', 150]])], null);

        expect(chartPoints(history, 'each')).toEqual([
            {day: 1, 'done:spear': 40, 'done:staff': 100, 'live:spear': null, 'live:staff': null},
            {day: 2, 'done:spear': null, 'done:staff': 150, 'live:spear': null, 'live:staff': null},
        ]);
        expect(chartPoints(history, 'total')[1]).toMatchObject({'done:spear': null, 'done:staff': 250});
    });

    it('draws the stretch into the fight under way apart from the finished days', () => {
        const fights = [fight(1, [['staff', 100]]), fight(2, [['staff', 150], ['spear', 40]])];
        const history = damageHistory(fights, reading(3, [['staff', 30], ['bow', 20]]));

        expect(chartPoints(history, 'total')).toEqual([
            {day: 1, 'done:bow': null, 'done:spear': null, 'done:staff': 100, 'live:bow': null, 'live:spear': null, 'live:staff': null},
            {day: 2, 'done:bow': null, 'done:spear': 40, 'done:staff': 250, 'live:bow': null, 'live:spear': 40, 'live:staff': 250},
            {day: 3, 'done:bow': null, 'done:spear': null, 'done:staff': null, 'live:bow': 20, 'live:spear': null, 'live:staff': 280},
        ]);
    });
});

describe('isMarked', () => {
    it('marks the end of a line and a point that stands alone', () => {
        const values = [10, null, 20, 30, null];

        expect(values.map((_value, index) => isMarked(values, index))).toEqual([true, false, false, true, false]);
        expect(isMarked([5], 0)).toBe(true);
    });
});

describe('dayFigures', () => {
    it('lists a day\'s lines from the highest down, without the ones that have no figure', () => {
        const history = damageHistory([fight(1, [['staff', 100], ['spear', 400]]), fight(2, [['staff', 500]])], null);

        expect(dayFigures(history, 'each', 1)).toEqual([{key: 'spear', name: 'SPEAR', value: 400}, {key: 'staff', name: 'STAFF', value: 100}]);
        expect(dayFigures(history, 'each', 2)).toEqual([{key: 'staff', name: 'STAFF', value: 500}]);
        expect(dayFigures(history, 'total', 2)).toEqual([{key: 'staff', name: 'STAFF', value: 600}]);
    });
});

describe('bleed damage and alternate metrics', () => {
    it('includes bleedDamageLog in the damage metric', () => {
        const bleedFight = fight(1, [], {
            items: [
                {before: {}, counters: {bleedDamageLog: 80, bleedLog: 12, damageLog: 120, triggersLog: 4}, id: 1, item: 'handOfBlood', name: 'Hand of Blood', slot: 1, stars: 0, stats: {}, team: 1},
                {before: {}, counters: {bleedDamageLog: 45, bleedLog: 6, damageLog: 0, triggersLog: 3}, id: 2, item: 'bloodPact', name: 'Blood Pact', slot: 2, stars: 0, stats: {}, team: 1},
            ],
        });

        const withBleed = damageHistory([bleedFight], null, 'damage', true);
        const withoutBleed = damageHistory([bleedFight], null, 'damage', false);

        expect(line(withBleed, 'handOfBlood')?.each).toEqual([200]);
        expect(line(withBleed, 'bloodPact')?.each).toEqual([45]);
        expect(line(withoutBleed, 'handOfBlood')?.each).toEqual([120]);
        expect(line(withoutBleed, 'bloodPact')).toBeUndefined();
    });

    it('tracks other stats such as shielding, healing, triggers and poison inflicted', () => {
        const mixed = fight(1, [], {
            items: [
                {before: {}, counters: {damageLog: 100, healLog: 50, poisonLog: 18, shieldLog: 240, triggersLog: 7}, id: 1, item: 'petalStaff', name: 'Petal Staff', slot: 1, stars: 0, stats: {}, team: 1},
            ],
        });

        expect(availableMetrics([mixed], null)).toEqual(['damage', 'shield', 'heal', 'triggers', 'poison']);
        expect(line(damageHistory([mixed], null, 'shield'), 'petalStaff')?.each).toEqual([240]);
        expect(line(damageHistory([mixed], null, 'heal'), 'petalStaff')?.each).toEqual([50]);
        expect(line(damageHistory([mixed], null, 'triggers'), 'petalStaff')?.each).toEqual([7]);
        expect(line(damageHistory([mixed], null, 'poison'), 'petalStaff')?.each).toEqual([18]);
    });
});

describe('damageHistory star markers', () => {
    it('marks each day an item reaches a higher star level than before', () => {
        const makeItem = (item: string, damage: number, stars: number): FightItem => ({
            before  : {},
            counters: {damageLog: damage},
            id      : 1,
            item,
            name    : item.toUpperCase(),
            slot    : 1,
            stars,
            stats   : {},
            team    : 1,
        });
        const history = damageHistory([
            fight(1, [], {items: [makeItem('staff', 100, 0), makeItem('spear', 50, 1)]}),
            fight(2, [], {items: [makeItem('staff', 150, 1), makeItem('spear', 60, 1)]}),
            fight(3, [], {items: [makeItem('staff', 200, 1)]}),
            fight(4, [], {items: [makeItem('staff', 300, 2), makeItem('spear', 70, 0)]}),
        ], null);

        expect(line(history, 'staff')?.starred).toEqual([null, 1, null, 2]);
        expect(line(history, 'spear')?.starred).toEqual([1, null, null, null]);
    });
});
