import {describe, expect, it} from 'vitest';

import type {RunEvent, RunEventType} from '../../shared/live';

import {countRerolls, goldBreakdown, goldFlow, sumGold, topPurchases} from './gold';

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
        expect(goldFlow(RUN).spent).toEqual({items: 75, levels: 20, other: 4, rerolls: 3});
    });

    it('keeps what selling brought back apart from income and other gains', () => {
        expect(goldFlow(RUN).earned).toEqual({income: 45, other: 6, sold: 7});
    });

    it('counts a paid upgrade with the rest, and one that cost nothing not at all', () => {
        const flow = goldFlow([event(1, 3, 'upgrade', -10, 'petalStaff'), event(2, 3, 'upgrade', 0, 'petalStaff')]);

        expect(flow.spent).toEqual({items: 0, levels: 0, other: 10, rerolls: 0});
    });
});

describe('goldBreakdown', () => {
    it('adds its parts up to the totals when the run\'s own totals agree with the events', () => {
        const breakdown = goldBreakdown(RUN, {goldGained: 58, goldSpent: 102});

        expect(breakdown.unaccounted).toEqual({earned: 0, spent: 0});
        expect(breakdown.totalSpent).toBe(102);
        expect(breakdown.totalEarned).toBe(58);
        expect(sumGold(breakdown.spent)).toBe(breakdown.totalSpent);
    });

    it('splits the same figures by day', () => {
        const {days} = goldBreakdown(RUN, NOTHING);

        expect(days.map((day) => day.day)).toEqual([1, 2]);
        expect(days[0]).toMatchObject({earned: {income: 0, other: 0, sold: 0}, spent: {items: 50, levels: 0, other: 0, rerolls: 0}});
        expect(days[1]).toMatchObject({earned: {income: 45, other: 6, sold: 7}, spent: {items: 25, levels: 20, other: 4, rerolls: 3}});
    });

    it('counts an item bought onto an occupied slot at full price, and the sale as a sale', () => {
        // One move: 25 for the new item and 15 back for the old one. The run's totals only
        // saw gold go down by 10.
        const swap = [event(1, 2, 'buy', -25, 'nobleSpear'), event(1, 2, 'sell', 15, 'sturdyShield')];
        const breakdown = goldBreakdown(swap, {goldGained: 0, goldSpent: 10});

        expect(breakdown.spent.items).toBe(25);
        expect(breakdown.earned.sold).toBe(15);
        expect(breakdown.totalSpent).toBe(25);
        expect(breakdown.totalEarned).toBe(15);
        expect(breakdown.unaccounted).toEqual({earned: 0, spent: 0});
    });

    it('shows gold the events do not explain as unaccounted, inside the totals', () => {
        const breakdown = goldBreakdown(RUN, {goldGained: 70, goldSpent: 110});

        expect(breakdown.unaccounted).toEqual({earned: 12, spent: 8});
        expect(breakdown.totalSpent).toBe(110);
        expect(breakdown.totalEarned).toBe(70);
        expect(sumGold(breakdown.spent) + breakdown.unaccounted.spent).toBe(breakdown.totalSpent);
    });

    it('never takes gold away when the events explain more than the totals hold', () => {
        const breakdown = goldBreakdown(RUN, {goldGained: 10, goldSpent: 10});

        expect(breakdown.unaccounted).toEqual({earned: 0, spent: 0});
        expect(breakdown.totalSpent).toBe(102);
    });

    it('is all zeros for a run with no events', () => {
        expect(goldBreakdown([], NOTHING)).toEqual({
            days       : [],
            earned     : {income: 0, other: 0, sold: 0},
            spent      : {items: 0, levels: 0, other: 0, rerolls: 0},
            totalEarned: 0,
            totalSpent : 0,
            unaccounted: {earned: 0, spent: 0},
        });
    });

    it('leaves everything unaccounted when a run has totals and no events', () => {
        const breakdown = goldBreakdown([], {goldGained: 90, goldSpent: 60});

        expect(breakdown.unaccounted).toEqual({earned: 90, spent: 60});
        expect(breakdown.totalSpent).toBe(60);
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
