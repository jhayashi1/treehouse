import type {FightRecord, RunEvent, RunEventType} from '../../shared/live';
import type {RunSummary} from '../../shared/types';
import type {ItemAmount} from './run-detail';

import {itemAmounts} from './run-detail';

// Works out where a run's gold went from the events recorded while it was played.

// What gold was spent on, in the order the parts are always shown. The order keeps colors
// that look alike from standing side by side.
export const SPENDING = ['items', 'upgrades', 'levels', 'rerolls', 'other'] as const;

export const EARNING = ['income', 'sold', 'other'] as const;

// Gold the player's items made in combat, where the recorder logs no events.
export interface CombatGold {
    // The part of it that is in the run's total.
    amount: number;
    // What each item logged, most first. Together they can come to more than the amount.
    items : ItemAmount[];
}

export interface DayGold extends GoldFlow {
    day: number;
}

// The gold paid as a day began.
export interface DayIncome {
    day      : number;
    // The part of it the player's items added in the combat of the day before.
    fromItems: number;
    paid     : number;
}

export type Earning = typeof EARNING[number];

export interface GoldBreakdown extends GoldFlow {
    combat     : CombatGold;
    days       : DayGold[];
    totalEarned: number;
    totalSpent : number;
    // Gold the run's own totals say moved and no event explains.
    unaccounted: {earned: number; spent: number};
}

// Both sides as positive amounts.
export interface GoldFlow {
    earned: Record<Earning, number>;
    spent : Record<Spending, number>;
}

// What was paid for one kind of item in a day.
export interface Purchase {
    cost : number;
    count: number;
    item : string;
    name : string;
}

export interface RerollCounts {
    free: number;
    paid: number;
}

export type Spending = typeof SPENDING[number];

// Experience shows as a level only in the moment it reaches one, and that event carries
// the gold paid in that moment. Gold that left with nothing to show for it is "other".
const SPENT_ON: Partial<Record<RunEventType, Spending>> = {buy: 'items', level: 'levels', reroll: 'rerolls', upgrade: 'upgrades'};

const EARNED_FROM: Partial<Record<RunEventType, Earning>> = {income: 'income', sell: 'sold'};

const sum = (amounts: number[]): number => amounts.reduce((total, amount) => total + amount, 0);

export const sumGold = (amounts: Record<string, number>): number => sum(Object.values(amounts));

// Every event counts at its own amount. An item dropped onto an occupied slot is recorded
// as a purchase at full price and a sale, so neither is taken off the other here.
export const goldFlow = (events: RunEvent[]): GoldFlow => {
    const flow: GoldFlow = {earned: {income: 0, other: 0, sold: 0}, spent: {items: 0, levels: 0, other: 0, rerolls: 0, upgrades: 0}};
    for (const event of events) {
        if (event.gold > 0) {
            flow.earned[EARNED_FROM[event.type] ?? 'other'] += event.gold;
        } else if (event.gold < 0) {
            flow.spent[SPENT_ON[event.type] ?? 'other'] -= event.gold;
        }
    }
    return flow;
};

const goldByDay = (events: RunEvent[]): DayGold[] => [...new Set(events.map((event) => event.day))]
    .sort((a, b) => a - b)
    .map((day) => ({day, ...goldFlow(events.filter((event) => event.day === day))}));

// The run's totals are kept reading by reading: each time the game is read, the gold gained
// or lost since the reading before. The events of one reading share its time, so they are
// netted the same way before the two are compared. Buying one item and selling another in
// one move, 25 out and 15 back, is 10 spent to the totals.
const seenByReading = (events: RunEvent[]): {gained: number; spent: number} => {
    const changes = new Map<number, number>();
    for (const event of events) {
        changes.set(event.t, (changes.get(event.t) ?? 0) + event.gold);
    }
    return {
        gained: sum([...changes.values()].map((change) => Math.max(change, 0))),
        spent : sum([...changes.values()].map((change) => Math.max(-change, 0))),
    };
};

// The whole run and each of its days. Gold that moved with no event to explain it, between
// two readings, is kept apart as unaccounted and is part of the totals, so the parts always
// add up to them.
// Gold made during combat has no events either, but the items that made it logged it. It is
// named from what would otherwise be unaccounted first, then from the other gains, since the
// last of it can land just after the combat and be recorded as one. It never counts for more
// than those two hold, so the total stays the run's own.
export const goldBreakdown = (events: RunEvent[], fights: FightRecord[], recorded: Pick<RunSummary, 'goldGained' | 'goldSpent'>): GoldBreakdown => {
    const flow = goldFlow(events);
    const seen = seenByReading(events);
    const unexplained = {
        earned: Math.max((recorded.goldGained ?? 0) - seen.gained, 0),
        spent : Math.max((recorded.goldSpent ?? 0) - seen.spent, 0),
    };
    const items = itemAmounts(fights, 'goldLog');
    const logged = sum(items.map((item) => item.amount));
    const fromUnexplained = Math.min(logged, unexplained.earned);
    const fromOther = Math.min(logged - fromUnexplained, flow.earned.other);
    return {
        combat     : {amount: fromUnexplained + fromOther, items},
        days       : goldByDay(events),
        earned     : {...flow.earned, other: flow.earned.other - fromOther},
        spent      : flow.spent,
        totalEarned: sumGold(flow.earned) + unexplained.earned,
        totalSpent : sumGold(flow.spent) + unexplained.spent,
        unaccounted: {earned: unexplained.earned - fromUnexplained, spent: unexplained.spent},
    };
};

// What each day's income came to. A day whose income was not seen arriving is left out.
export const incomeByDay = (events: RunEvent[], fights: FightRecord[]): DayIncome[] => {
    const paid = new Map<number, number>();
    for (const event of events.filter((entry) => entry.type === 'income')) {
        paid.set(event.day, (paid.get(event.day) ?? 0) + event.gold);
    }
    return [...paid]
        .sort(([a], [b]) => a - b)
        .map(([day, amount]) => ({
            day,
            fromItems: Math.min(sum(itemAmounts(fights.filter((fight) => fight.day === day - 1), 'incomeLog').map((item) => item.amount)), amount),
            paid     : amount,
        }));
};

// The items bought on a day, dearest first, with copies of one item taken together.
export const purchasesOn = (events: RunEvent[], day: number): Purchase[] => {
    const bought = new Map<string, Purchase>();
    for (const event of events) {
        if (event.day === day && event.type === 'buy' && event.gold < 0 && event.item !== null) {
            const {cost, count} = bought.get(event.item) ?? {cost: 0, count: 0};
            bought.set(event.item, {cost: cost - event.gold, count: count + 1, item: event.item, name: event.name ?? event.item});
        }
    }
    return [...bought.values()].sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name));
};

// The purchases that cost the most, dearest first.
export const topPurchases = (events: RunEvent[], count: number): RunEvent[] => events
    .filter((event) => event.type === 'buy' && event.gold < 0)
    .toSorted((a, b) => a.gold - b.gold || a.t - b.t)
    .slice(0, count);

export const countRerolls = (events: RunEvent[]): RerollCounts => {
    const rerolls = events.filter((event) => event.type === 'reroll');
    const paid = rerolls.filter((event) => event.gold < 0).length;
    return {free: rerolls.length - paid, paid};
};
