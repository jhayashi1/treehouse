import type {RunEvent, RunEventType} from '../../shared/live';
import type {RunSummary} from '../../shared/types';

// Works out where a run's gold went from the events recorded while it was played.

// What gold was spent on, in the order the parts are always shown.
export const SPENDING = ['items', 'rerolls', 'levels', 'other'] as const;

export const EARNING = ['income', 'sold', 'other'] as const;

export interface DayGold extends GoldFlow {
    day: number;
}

export type Earning = typeof EARNING[number];

export interface GoldBreakdown extends GoldFlow {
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

export interface RerollCounts {
    free: number;
    paid: number;
}

export type Spending = typeof SPENDING[number];

// Experience shows as a level only in the moment it reaches one, and that event carries
// the gold paid in that moment. Gold that left with nothing to show for it, a paid upgrade
// included, is "other".
const SPENT_ON: Partial<Record<RunEventType, Spending>> = {buy: 'items', level: 'levels', reroll: 'rerolls'};

const EARNED_FROM: Partial<Record<RunEventType, Earning>> = {income: 'income', sell: 'sold'};

const sum = (amounts: number[]): number => amounts.reduce((total, amount) => total + amount, 0);

export const sumGold = (amounts: Record<string, number>): number => sum(Object.values(amounts));

// Every event counts at its own amount. An item dropped onto an occupied slot is recorded
// as a purchase at full price and a sale, so neither is taken off the other here.
export const goldFlow = (events: RunEvent[]): GoldFlow => {
    const flow: GoldFlow = {earned: {income: 0, other: 0, sold: 0}, spent: {items: 0, levels: 0, other: 0, rerolls: 0}};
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

// The whole run and each of its days. Gold that moved with no event to explain it, during
// a fight or between two readings, is kept apart as unaccounted and is part of the totals,
// so the parts always add up to them.
export const goldBreakdown = (events: RunEvent[], recorded: Pick<RunSummary, 'goldGained' | 'goldSpent'>): GoldBreakdown => {
    const flow = goldFlow(events);
    const seen = seenByReading(events);
    const unaccounted = {
        earned: Math.max((recorded.goldGained ?? 0) - seen.gained, 0),
        spent : Math.max((recorded.goldSpent ?? 0) - seen.spent, 0),
    };
    return {
        ...flow,
        days       : goldByDay(events),
        totalEarned: sumGold(flow.earned) + unaccounted.earned,
        totalSpent : sumGold(flow.spent) + unaccounted.spent,
        unaccounted,
    };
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
