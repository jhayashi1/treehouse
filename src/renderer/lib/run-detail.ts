import type {FightRecord, FightResult, RunEvent} from '../../shared/live';
import type {GoldPoint} from '../../shared/types';

// Shapes one run's recorded data for the run detail page.

export interface DayRow {
    bought  : RunEvent[];
    day     : number;
    gained  : number;
    other   : RunEvent[];
    rerolls : number;
    results : FightResult[];
    spent   : number;
}

export interface GoldSeries {
    // Where each day begins on the x axis.
    dayStarts: number[];
    points   : GoldSeriesPoint[];
}

export interface GoldSeriesPoint {
    day  : number;
    gold : number;
    index: number;
}

export interface ItemTotal {
    counters: Record<string, number>;
    fights  : number;
    item    : string;
    name    : string;
}

const PLAYER = 1;

// One row per day: what was bought, what else happened, and how the day's fights went.
export const dayRows = (events: RunEvent[], fights: FightRecord[]): DayRow[] => {
    const days = [...new Set([...events.map((event) => event.day), ...fights.map((fight) => fight.day)])]
        .sort((a, b) => a - b);
    return days.map((day) => {
        const todays = events.filter((event) => event.day === day && event.type !== 'offer');
        return {
            bought : todays.filter((event) => event.type === 'buy'),
            day,
            gained : todays.reduce((sum, event) => sum + Math.max(event.gold, 0), 0),
            other  : todays.filter((event) => ['encounter', 'gain', 'level', 'lose', 'sell', 'upgrade'].includes(event.type)),
            rerolls: todays.filter((event) => event.type === 'reroll').length,
            results: fights.filter((fight) => fight.day === day).map((fight) => fight.result),
            spent  : todays.reduce((sum, event) => sum + Math.max(-event.gold, 0), 0),
        };
    });
};

// Adds up what each of the player's tower items did across every recorded fight.
export const itemTotals = (fights: FightRecord[]): ItemTotal[] => {
    const totals = new Map<string, ItemTotal>();
    for (const fight of fights) {
        const seen = new Set<string>();
        for (const item of fight.items.filter((entry) => entry.team === PLAYER && entry.slot > 0)) {
            const total = totals.get(item.item) ?? {counters: {}, fights: 0, item: item.item, name: item.name};
            for (const [name, value] of Object.entries(item.counters)) {
                total.counters[name] = (total.counters[name] ?? 0) + value;
            }
            // Two copies of an item in one fight still count as one fight for it.
            if (!seen.has(item.item)) {
                total.fights += 1;
                seen.add(item.item);
            }
            totals.set(item.item, total);
        }
    }
    return [...totals.values()].sort((a, b) => (b.counters.damageLog ?? 0) - (a.counters.damageLog ?? 0));
};

export const goldSeries = (gold: GoldPoint[]): GoldSeries => {
    const points = gold.map((point, index) => ({day: point.day, gold: point.gold, index}));
    const dayStarts = points.filter((point, index) => index === 0 || point.day !== points[index - 1].day)
        .map((point) => point.index);
    return {dayStarts, points};
};
