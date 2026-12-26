import {describe, expect, it} from 'vitest';

import type {Lens} from '../../../src/renderer/lib/run-detail';
import type {FightItem, FightRecord, RunEvent, RunEventType} from '../../../src/shared/live';

import {dayRows, dpsByDay, fightDamage, fightDps, goldSeries, itemAmounts, itemTotals, rankItems} from '../../../src/renderer/lib/run-detail';

const event = (day: number, type: RunEventType, gold: number, item: null | string = null): RunEvent => ({
    day,
    gold,
    item,
    name   : item,
    options: [],
    stars  : 0,
    t      : 0,
    type,
});

const fightItem = (item: string, counters: Record<string, number>, overrides: Partial<FightItem> = {}): FightItem => ({
    before: {},
    counters,
    id    : 0,
    item,
    name  : item,
    slot  : 1,
    stars : 0,
    stats : {},
    team  : 1,
    ...overrides,
});

const fight = (day: number, result: FightRecord['result'], items: FightItem[]): FightRecord => ({
    day,
    durationMs      : 20_000,
    enemyHpEnd      : 0,
    enemyMaxHp      : 500,
    enemyName       : 'Opponent',
    fatigue         : 0,
    items,
    playerHpEnd     : 100,
    playerMaxHp     : 500,
    result,
    startedAt       : 0,
    totalDamage     : 0,
    totalDamageEnemy: 0,
});

describe('fightDps', () => {
    it('averages each side\'s damage over the fight\'s own seconds', () => {
        expect(fightDps({...fight(2, 'win', []), fightMs: 40_000, totalDamage: 2000, totalDamageEnemy: 600})).toEqual({dealt: 50, taken: 15});
    });

    it('has nothing to say for a fight without its own clock, or one that barely began', () => {
        expect(fightDps({...fight(2, 'win', []), totalDamage: 2000})).toBeNull();
        expect(fightDps({...fight(2, 'win', []), fightMs: 400, totalDamage: 2000})).toBeNull();
    });
});

describe('dayRows', () => {
    it('lists an encounter with the day\'s other changes', () => {
        const [row] = dayRows([event(3, 'encounter', 0), event(3, 'income', 45)], []);

        expect(row.other.map((other) => other.type)).toEqual(['encounter']);
        expect(row.bought).toEqual([]);
    });

    it('adds up the max health gained in a day, by what gave it, with the fight\'s share last', () => {
        const [row] = dayRows(
            [
                {...event(4, 'health', 0), health: 879, name: 'level 4'},
                {...event(4, 'health', 0, 'holyWater'), health: 15_000, name: 'Holy Water'},
                {...event(4, 'health', 0), health: 40},
            ],
            [fight(4, 'win', [fightItem('bloodPact', {maxhpLog: 120}), fightItem('bloodPact', {maxhpLog: 30}), fightItem('wildfire', {maxhpLog: 999}, {team: 2})])]
        );

        expect(row.health).toEqual([
            {amount: 879, from: 'level 4', inFight: false},
            {amount: 15_000, from: 'Holy Water', inFight: false},
            {amount: 40, from: null, inFight: false},
            {amount: 150, from: null, inFight: true},
        ]);
        // They are listed with the day's other changes on the run's page.
        expect(row.other.map((other) => other.type)).toEqual(['health', 'health', 'health']);
    });

    it('lists the income the player\'s items added in a day\'s combat, most first', () => {
        const rows = dayRows(
            [event(5, 'income', 45)],
            [
                fight(5, 'win', [fightItem('brassKnife', {incomeLog: 2}), fightItem('midasDiary', {incomeLog: 17}), fightItem('nugget', {incomeLog: 9}, {team: 2})]),
                fight(6, 'win', [fightItem('midasDiary', {goldLog: 30})]),
            ]
        );

        expect(rows[0].income).toEqual([{amount: 17, item: 'midasDiary', name: 'midasDiary'}, {amount: 2, item: 'brassKnife', name: 'brassKnife'}]);
        expect(rows[1].income).toEqual([]);
    });

    it('summarises each day from its events and fights, leaving shop offers out', () => {
        const rows = dayRows(
            [
                event(2, 'offer', 0, 'boneClub'),
                event(2, 'buy', -35, 'brewToday'),
                event(2, 'reroll', -3),
                event(2, 'reroll', 0),
                event(3, 'income', 45),
                event(3, 'gain', 0, 'huntersTome'),
            ],
            [fight(2, 'loss', [])]
        );

        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({day: 2, freeRerolls: 1, gained: 0, rerolls: 2, results: ['loss'], spent: 38});
        expect(rows[0].bought.map((bought) => bought.item)).toEqual(['brewToday']);
        expect(rows[1]).toMatchObject({day: 3, gained: 45, results: [], spent: 0});
        expect(rows[1].other.map((other) => other.item)).toEqual(['huntersTome']);
    });
});

describe('itemTotals', () => {
    it('adds up the player\'s tower items across fights', () => {
        const totals = itemTotals([
            fight(1, 'win', [
                fightItem('wasps', {damageLog: 100, triggersLog: 4}),
                fightItem('airBlast', {damageLog: 30}),
                fightItem('poisonDagger', {damageLog: 999}, {team: 2}),
                fightItem('goblet', {damageLog: 5}, {slot: -2}),
            ]),
            fight(2, 'win', [fightItem('wasps', {damageLog: 250, triggersLog: 6}), fightItem('wasps', {damageLog: 50}, {stars: 1})]),
        ]);

        expect(totals.map((total) => total.item)).toEqual(['wasps', 'airBlast']);
        expect(totals[0]).toMatchObject({counters: {damageLog: 400, triggersLog: 10}, fights: 2, stars: 1});
    });
});

describe('itemAmounts', () => {
    it('adds up one counter for each of the player\'s tower items, leaving out those with none', () => {
        const amounts = itemAmounts([
            fight(1, 'win', [fightItem('hook', {goldLog: 18}), fightItem('midasDiary', {goldLog: 40}), fightItem('wasps', {damageLog: 100})]),
            fight(2, 'win', [fightItem('hook', {goldLog: 30}), fightItem('hook', {goldLog: 500}, {team: 2}), fightItem('goblet', {goldLog: 60}, {slot: -2})]),
        ], 'goldLog');

        expect(amounts).toEqual([{amount: 48, item: 'hook', name: 'hook'}, {amount: 40, item: 'midasDiary', name: 'midasDiary'}]);
    });
});

describe('rankItems', () => {
    it('ranks by what the lens looks at, so an item that only shields can come first', () => {
        const totals = itemTotals([fight(1, 'win', [
            fightItem('wasps', {damageLog: 100, shieldLog: 5, triggersLog: 4}),
            fightItem('stormguard', {healLog: 20, shieldLog: 300, triggersLog: 9}),
        ])]);
        const ranked = (lens: Lens): [string, number][] => rankItems(totals, lens).map((total) => [total.item, total.value]);

        expect(ranked('damage')).toEqual([['wasps', 100], ['stormguard', 0]]);
        expect(ranked('shield')).toEqual([['stormguard', 320], ['wasps', 5]]);
        expect(ranked('triggers')).toEqual([['stormguard', 9], ['wasps', 4]]);
    });
});

describe('goldSeries', () => {
    it('numbers the points and marks where each day starts', () => {
        const series = goldSeries([
            {day: 1, gold: 10, lives: 10, t: 0},
            {day: 1, gold: 4, lives: 10, t: 1},
            {day: 2, gold: 30, lives: 10, t: 2},
        ]);

        expect(series.points.map((point) => point.index)).toEqual([0, 1, 2]);
        expect(series.dayStarts).toEqual([0, 2]);
        expect(series.peak).toMatchObject({day: 2, gold: 30});
    });
});

describe('fightDamage', () => {
    const lostToPoison = {...fight(12, 'loss', []), playerHpEnd: -40, playerMaxHp: 21_204, totalDamage: 13_630, totalDamageEnemy: 1380};

    it('counts the health a side lost when the game\'s total leaves out poison', () => {
        expect(fightDamage(lostToPoison)).toEqual({dealt: 13_630, taken: 21_244});
    });

    it('keeps the game\'s totals when the health bars cannot be trusted', () => {
        // A lost fight whose own health bar still reads full was read wrongly.
        expect(fightDamage({...lostToPoison, playerHpEnd: 21_204})).toEqual({dealt: 13_630, taken: 1380});
        expect(fightDamage({...lostToPoison, playerHpEnd: null})).toEqual({dealt: 13_630, taken: 1380});
        expect(fightDamage({...lostToPoison, result: 'unknown'})).toEqual({dealt: 13_630, taken: 1380});
    });

    it('never reports less than the game\'s own total, as when a shield soaked the damage', () => {
        const won = {...fight(3, 'win', []), enemyHpEnd: -5, enemyMaxHp: 500, playerHpEnd: 480, playerMaxHp: 500, totalDamage: 900, totalDamageEnemy: 300};

        expect(fightDamage(won)).toEqual({dealt: 900, taken: 300});
    });

    // Run 25, day 10: won with 13,170 health left of 15,117, having taken 200 of poison.
    const poisoned = {
        ...fight(10, 'win', []),
        enemyHpEnd      : -120,
        enemyMaxHp      : 9000,
        playerDots      : {bleed: 0, burn: 1107, poison: 200, shock: 40},
        playerHpEnd     : 13_170,
        playerMaxHp     : 15_117,
        totalDamage     : 9400,
        totalDamageEnemy: 2347,
    };

    it('adds the poison the player took, which the game\'s total for the opponent leaves out', () => {
        expect(fightDamage(poisoned)).toEqual({dealt: 9400, taken: 2547});
        // Burn, bleed and shock are in the game's total already.
        expect(fightDamage({...poisoned, playerDots: {bleed: 300, burn: 1107, poison: 0, shock: 40}}).taken).toBe(2347);
    });

    it('does not add the poison to the health lost, which already shows it', () => {
        // Run 25, day 11: lost to poison alone. The bar lost 29,388 and the total read 0.
        const lost = {...fight(11, 'loss', []), playerDots: {bleed: 0, burn: 0, poison: 23_745, shock: 0}, playerHpEnd: -3941, playerMaxHp: 25_447, totalDamageEnemy: 0};

        expect(fightDamage(lost).taken).toBe(29_388);
    });

    it('counts that poison in the damage the opponent dealt a second', () => {
        expect(fightDps({...poisoned, fightMs: 20_000})).toEqual({dealt: 470, taken: 127.35});
    });
});

describe('dpsByDay', () => {
    it('returns rounded whole-combat DPS per day, skipping untimed fights and omitting opponent DPS for the Oak', () => {
        const points = dpsByDay([
            {...fight(2, 'loss', []), enemyHpEnd: 190, enemyMaxHp: 600, enemyName: 'Opponent B', fightMs: 10_000, playerHpEnd: 0, playerMaxHp: 500, totalDamage: 410, totalDamageEnemy: 505},
            {...fight(1, 'win', []), enemyMaxHp: 500, enemyName: 'Opponent A', fightMs: 20_000, playerHpEnd: 290, playerMaxHp: 500, totalDamage: 620, totalDamageEnemy: 210},
            {...fight(3, 'win', []), enemyMaxHp: 700, enemyName: 'Untimed', totalDamage: 700, totalDamageEnemy: 100},
            {...fight(4, 'win', []), enemyMaxHp: 0, enemyName: null, fightMs: 10_000, totalDamage: 2500, totalDamageEnemy: 0},
        ]);

        expect(points).toEqual([
            {day: 1, dealt: 31, enemy: 'Opponent A', oak: false, result: 'win', taken: 11},
            {day: 2, dealt: 41, enemy: 'Opponent B', oak: false, result: 'loss', taken: 51},
            {day: 4, dealt: 250, enemy: null, oak: true, result: 'win', taken: null},
        ]);
    });

    it('uses the last timed combat when a day has more than one', () => {
        const points = dpsByDay([
            {...fight(5, 'loss', []), enemyMaxHp: 500, enemyName: 'First', fightMs: 10_000, playerHpEnd: 100, playerMaxHp: 500, totalDamage: 200, totalDamageEnemy: 400},
            {...fight(5, 'win', []), enemyMaxHp: 500, enemyName: 'Second', fightMs: 10_000, playerHpEnd: 200, playerMaxHp: 500, totalDamage: 500, totalDamageEnemy: 300},
        ]);

        expect(points).toEqual([{day: 5, dealt: 50, enemy: 'Second', oak: false, result: 'win', taken: 30}]);
    });
});
