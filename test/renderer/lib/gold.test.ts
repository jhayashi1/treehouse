import {describe, expect, it} from 'vitest';

import type {FightItem, FightRecord, RunEvent, RunEventType} from '../../../src/shared/live';

import {countRerolls, goldBreakdown, goldFlow, incomeByDay, purchasesOn, sumGold, topPurchases} from '../../../src/renderer/lib/gold';

// One event of a reading. Events that share t came from the same reading of the game.
const event = (t: number, day: number, type: RunEventType, gold: number, item: null | string = null): RunEvent => ({
    day,
    gold,
    item,
    name   : item,
    options: [],
    stars  : 0,
    t,
    type,
});

const NOTHING = {goldGained: null, goldSpent: null};

// One of the player's tower items with what it logged in a combat.
const made = (item: string, counters: Record<string, number>, overrides: Partial<FightItem> = {}): FightItem => ({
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

const fight = (day: number, items: FightItem[]): FightRecord => ({
    day,
    durationMs      : 20_000,
    enemyHpEnd      : 0,
    enemyMaxHp      : 500,
    enemyName       : 'Opponent',
    fatigue         : 0,
    items,
    playerHpEnd     : 100,
    playerMaxHp     : 500,
    result          : 'win',
    startedAt       : 0,
    totalDamage     : 0,
    totalDamageEnemy: 0,
});

// Two combats in which the hook made 30 gold and the diary 12, and the diary added income.
const FIGHTS = [
    fight(1, [made('hook', {goldLog: 18}), made('midasDiary', {goldLog: 5, incomeLog: 3}), made('hook', {goldLog: 99}, {team: 2})]),
    fight(2, [made('hook', {goldLog: 12}), made('midasDiary', {goldLog: 7, incomeLog: 4}), made('brassKnife', {goldLog: 50}, {slot: -1})]),
];

const parts = (breakdown: ReturnType<typeof goldBreakdown>): number => sumGold(breakdown.earned) + breakdown.combat.amount + breakdown.unaccounted.earned;

// Two days of a run: three purchases, a sale, a paid and a free reroll, and a level.
const RUN = [
    event(1, 1, 'offer', 0, 'boneClub'),
    event(2, 1, 'buy', -35, 'petalStaff'),
    event(3, 1, 'reroll', 0),
    event(4, 1, 'buy', -15, 'sturdyShield'),
    event(5, 2, 'income', 45),
    event(6, 2, 'reroll', -3),
    event(7, 2, 'sell', 7, 'sturdyShield'),
    event(8, 2, 'buy', -25, 'nobleSpear'),
    event(9, 2, 'level', -20),
    event(10, 2, 'gold', -4),
    event(11, 2, 'gold', 6),
];

describe('goldFlow', () => {
    it('sorts what was spent into items, rerolls, levels and the rest', () => {
        expect(goldFlow(RUN).spent).toEqual({items: 75, levels: 20, other: 4, rerolls: 3, upgrades: 0});
    });

    it('keeps what selling brought back apart from income and other gains', () => {
        expect(goldFlow(RUN).earned).toEqual({income: 45, other: 6, sold: 7});
    });

    it('counts a paid upgrade on its own, and one that cost nothing not at all', () => {
        const flow = goldFlow([event(1, 3, 'upgrade', -10, 'petalStaff'), event(2, 3, 'upgrade', 0, 'petalStaff')]);

        expect(flow.spent).toEqual({items: 0, levels: 0, other: 0, rerolls: 0, upgrades: 10});
    });
});

describe('purchasesOn', () => {
    it('takes copies of an item together, dearest first, and leaves other days and spending out', () => {
        const events = [
            ...RUN,
            event(12, 2, 'buy', -15, 'boneClub'),
            event(13, 2, 'buy', -15, 'boneClub'),
        ];

        expect(purchasesOn(events, 2)).toEqual([
            {cost: 30, count: 2, item: 'boneClub', name: 'boneClub'},
            {cost: 25, count: 1, item: 'nobleSpear', name: 'nobleSpear'},
        ]);
    });
});

describe('goldBreakdown', () => {
    it('adds its parts up to the totals when the run\'s own totals agree with the events', () => {
        const breakdown = goldBreakdown(RUN, [], {goldGained: 58, goldSpent: 102});

        expect(breakdown.unaccounted).toEqual({earned: 0, spent: 0});
        expect(breakdown.totalSpent).toBe(102);
        expect(breakdown.totalEarned).toBe(58);
        expect(sumGold(breakdown.spent)).toBe(breakdown.totalSpent);
    });

    it('splits the same figures by day', () => {
        const {days} = goldBreakdown(RUN, [], NOTHING);

        expect(days.map((day) => day.day)).toEqual([1, 2]);
        expect(days[0]).toMatchObject({earned: {income: 0, other: 0, sold: 0}, spent: {items: 50, levels: 0, other: 0, rerolls: 0}});
        expect(days[1]).toMatchObject({earned: {income: 45, other: 6, sold: 7}, spent: {items: 25, levels: 20, other: 4, rerolls: 3}});
    });

    it('counts an item bought onto an occupied slot at full price, and the sale as a sale', () => {
        // One move: 25 for the new item and 15 back for the old one. The run's totals only
        // saw gold go down by 10.
        const swap = [event(1, 2, 'buy', -25, 'nobleSpear'), event(1, 2, 'sell', 15, 'sturdyShield')];
        const breakdown = goldBreakdown(swap, [], {goldGained: 0, goldSpent: 10});

        expect(breakdown.spent.items).toBe(25);
        expect(breakdown.earned.sold).toBe(15);
        expect(breakdown.totalSpent).toBe(25);
        expect(breakdown.totalEarned).toBe(15);
        expect(breakdown.unaccounted).toEqual({earned: 0, spent: 0});
    });

    it('shows gold the events do not explain as unaccounted, inside the totals', () => {
        const breakdown = goldBreakdown(RUN, [], {goldGained: 70, goldSpent: 110});

        expect(breakdown.unaccounted).toEqual({earned: 12, spent: 8});
        expect(breakdown.totalSpent).toBe(110);
        expect(breakdown.totalEarned).toBe(70);
        expect(sumGold(breakdown.spent) + breakdown.unaccounted.spent).toBe(breakdown.totalSpent);
    });

    it('never takes gold away when the events explain more than the totals hold', () => {
        const breakdown = goldBreakdown(RUN, [], {goldGained: 10, goldSpent: 10});

        expect(breakdown.unaccounted).toEqual({earned: 0, spent: 0});
        expect(breakdown.totalSpent).toBe(102);
    });

    it('is all zeros for a run with no events', () => {
        expect(goldBreakdown([], [], NOTHING)).toEqual({
            combat     : {amount: 0, items: []},
            days       : [],
            earned     : {income: 0, other: 0, sold: 0},
            spent      : {items: 0, levels: 0, other: 0, rerolls: 0, upgrades: 0},
            totalEarned: 0,
            totalSpent : 0,
            unaccounted: {earned: 0, spent: 0},
        });
    });

    it('leaves everything unaccounted when a run has totals and no events', () => {
        const breakdown = goldBreakdown([], [], {goldGained: 90, goldSpent: 60});

        expect(breakdown.unaccounted).toEqual({earned: 90, spent: 60});
        expect(breakdown.totalSpent).toBe(60);
    });
});

describe('goldBreakdown with gold made in combat', () => {
    it('names the gold the player\'s tower items logged, out of what was unaccounted', () => {
        const breakdown = goldBreakdown(RUN, FIGHTS, {goldGained: 58 + 60, goldSpent: 102});

        expect(breakdown.combat).toEqual({
            amount: 42,
            items : [{amount: 30, item: 'hook', name: 'hook'}, {amount: 12, item: 'midasDiary', name: 'midasDiary'}],
        });
        expect(breakdown.unaccounted.earned).toBe(18);
        expect(breakdown.earned).toEqual({income: 45, other: 6, sold: 7});
        expect(breakdown.totalEarned).toBe(118);
        expect(parts(breakdown)).toBe(118);
    });

    it('takes the rest from other gains when the last of it landed after the combat', () => {
        // 36 of the 42 moved during combat and the last 6 arrived as the run's one other gain.
        const breakdown = goldBreakdown(RUN, FIGHTS, {goldGained: 58 + 36, goldSpent: 102});

        expect(breakdown.combat.amount).toBe(42);
        expect(breakdown.earned.other).toBe(0);
        expect(breakdown.unaccounted.earned).toBe(0);
        expect(breakdown.totalEarned).toBe(94);
        expect(parts(breakdown)).toBe(94);
    });

    it('never counts more than the run\'s total has room for', () => {
        // The items logged 42 and the run has only 10 unaccounted and 6 of other gains.
        const breakdown = goldBreakdown(RUN, FIGHTS, {goldGained: 58 + 10, goldSpent: 102});

        expect(breakdown.combat.amount).toBe(16);
        expect(breakdown.combat.items.map((item) => item.amount)).toEqual([30, 12]);
        expect(breakdown.earned).toEqual({income: 45, other: 0, sold: 7});
        expect(breakdown.unaccounted.earned).toBe(0);
        expect(breakdown.totalEarned).toBe(68);
        expect(parts(breakdown)).toBe(68);
    });

    it('leaves a run alone when none of its combats were recorded item by item', () => {
        const breakdown = goldBreakdown(RUN, [fight(1, []), fight(2, [made('hook', {damageLog: 40})])], {goldGained: 70, goldSpent: 110});

        expect(breakdown.combat).toEqual({amount: 0, items: []});
        expect(breakdown.earned.other).toBe(6);
        expect(breakdown.unaccounted).toEqual({earned: 12, spent: 8});
        expect(breakdown.totalEarned).toBe(70);
    });

    it('names it for a run with totals and no events', () => {
        const breakdown = goldBreakdown([], FIGHTS, {goldGained: 90, goldSpent: 60});

        expect(breakdown.combat.amount).toBe(42);
        expect(breakdown.unaccounted).toEqual({earned: 48, spent: 60});
        expect(breakdown.totalEarned).toBe(90);
    });

    it('counts none of it for a run with no totals and no events', () => {
        const breakdown = goldBreakdown([], FIGHTS, NOTHING);

        expect(breakdown.combat.amount).toBe(0);
        expect(breakdown.totalEarned).toBe(0);
    });
});

describe('incomeByDay', () => {
    it('gives each day\'s income with what items added in the combat of the day before', () => {
        const events = [event(5, 2, 'income', 45), event(9, 3, 'income', 52), event(12, 4, 'income', 52)];

        expect(incomeByDay(events, FIGHTS)).toEqual([
            {day: 2, fromItems: 3, paid: 45},
            {day: 3, fromItems: 4, paid: 52},
            {day: 4, fromItems: 0, paid: 52},
        ]);
    });

    it('adds up a day\'s income when it arrived in two parts, and skips a day with none', () => {
        expect(incomeByDay([event(5, 2, 'income', 40), event(6, 2, 'income', 5), event(9, 4, 'gold', 30)], [])).toEqual([{day: 2, fromItems: 0, paid: 45}]);
    });

    it('never shows items adding more than was paid', () => {
        expect(incomeByDay([event(5, 3, 'income', 2)], FIGHTS)).toEqual([{day: 3, fromItems: 2, paid: 2}]);
    });
});

describe('topPurchases', () => {
    it('lists the dearest purchases first, and only purchases', () => {
        expect(topPurchases(RUN, 2).map((purchase) => [purchase.item, purchase.gold])).toEqual([['petalStaff', -35], ['nobleSpear', -25]]);
    });

    it('puts the earlier of two purchases at the same price first', () => {
        const purchases = topPurchases([event(2, 1, 'buy', -20, 'wildfire'), event(1, 1, 'buy', -20, 'brewToday')], 5);

        expect(purchases.map((purchase) => purchase.item)).toEqual(['brewToday', 'wildfire']);
    });
});

describe('countRerolls', () => {
    it('tells the rerolls that cost gold from the free ones', () => {
        expect(countRerolls(RUN)).toEqual({free: 1, paid: 1});
        expect(countRerolls([])).toEqual({free: 0, paid: 0});
    });
});
