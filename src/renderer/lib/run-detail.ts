import type {FightRecord, FightResult, RunEvent} from '../../shared/live';
import type {GoldPoint} from '../../shared/types';

// Shapes one run's recorded data for the run detail page.

export interface DayRow {
    bought     : RunEvent[];
    day        : number;
    // The rerolls that cost nothing, which are among the day's rerolls.
    freeRerolls: number;
    gained     : number;
    // The max health gained that day, by what gave it. What items added in the day's fight
    // comes last, under no name.
    health     : HealthGain[];
    // The income the player's items added in the day's combat, most first.
    income     : ItemAmount[];
    other      : RunEvent[];
    rerolls    : number;
    results    : FightResult[];
    spent      : number;
}

export interface GoldSeries {
    // Where each day begins on the x axis.
    dayStarts: number[];
    // The most gold held at once, or null for a run with no readings.
    peak     : GoldSeriesPoint | null;
    points   : GoldSeriesPoint[];
}

export interface GoldSeriesPoint {
    day  : number;
    gold : number;
    index: number;
}

export interface HealthGain {
    amount: number;
    // The level or potion it came from, or null when that was not seen or it was a fight.
    from  : null | string;
    inFight: boolean;
}

// What one of the player's items made of something, as in the gold it logged in combat.
export interface ItemAmount {
    amount: number;
    item  : string;
    name  : string;
}

export interface ItemTotal {
    counters: Record<string, number>;
    fights  : number;
    item    : string;
    name    : string;
    // The most stars it had in any of the fights.
    stars   : number;
}

// What the items are compared by.
export type Lens = 'damage' | 'shield' | 'triggers';

const PLAYER = 1;

// One row per day: what was bought, what else happened, and how the day's fights went.
export const dayRows = (events: RunEvent[], fights: FightRecord[]): DayRow[] => {
    const days = [...new Set([...events.map((event) => event.day), ...fights.map((fight) => fight.day)])]
        .sort((a, b) => a - b);
    return days.map((day) => {
        const todays = events.filter((event) => event.day === day && event.type !== 'offer');
        const rerolls = todays.filter((event) => event.type === 'reroll');
        const inFights = fights.filter((fight) => fight.day === day)
            .flatMap((fight) => fight.items.filter((item) => item.team === PLAYER))
            .reduce((sum, item) => sum + (item.counters.maxhpLog ?? 0), 0);
        return {
            bought     : todays.filter((event) => event.type === 'buy'),
            day,
            freeRerolls: rerolls.filter((event) => event.gold === 0).length,
            gained     : todays.reduce((sum, event) => sum + Math.max(event.gold, 0), 0),
            health     : [
                ...todays.filter((event) => event.type === 'health').map((event) => ({amount: event.health ?? 0, from: event.name, inFight: false})),
                ...inFights > 0 ? [{amount: inFights, from: null, inFight: true}] : [],
            ],
            income : itemAmounts(fights.filter((fight) => fight.day === day), 'incomeLog'),
            other  : todays.filter((event) => ['choice', 'encounter', 'gain', 'health', 'level', 'lose', 'sell', 'upgrade', 'use'].includes(event.type)),
            rerolls: rerolls.length,
            results: fights.filter((fight) => fight.day === day).map((fight) => fight.result),
            spent  : todays.reduce((sum, event) => sum + Math.max(-event.gold, 0), 0),
        };
    });
};

// The damage each side dealt for each second of the fight, over the whole of it. The
// seconds are the fight's own, so the game's speed setting does not change the figure.
// Null for a fight recorded before its clock was kept, or too short to say.
export const fightDps = (fight: FightRecord): FightDamage | null => {
    const seconds = (fight.fightMs ?? 0) / 1000;
    const {dealt, taken} = fightDamage(fight);
    return seconds < 1 ? null : {dealt: dealt / seconds, taken: taken / seconds};
};

// Adds up what each of the player's tower items did across every recorded fight.
export const itemTotals = (fights: FightRecord[]): ItemTotal[] => {
    const totals = new Map<string, ItemTotal>();
    for (const fight of fights) {
        const seen = new Set<string>();
        for (const item of fight.items.filter((entry) => entry.team === PLAYER && entry.slot > 0)) {
            const total = totals.get(item.item) ?? {counters: {}, fights: 0, item: item.item, name: item.name, stars: 0};
            total.stars = Math.max(total.stars, item.stars);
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
    return [...totals.values()];
};

// What each of the player's tower items logged under one of the game's counters across
// these fights, most first.
export const itemAmounts = (fights: FightRecord[], counter: string): ItemAmount[] => itemTotals(fights)
    .map(({counters, item, name}) => ({amount: counters[counter] ?? 0, item, name}))
    .filter(({amount}) => amount > 0)
    .toSorted((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

const LENS_COUNTERS: Record<Lens, string[]> = {
    damage  : ['damageLog', 'bleedDamageLog', 'shockDmgLog', 'artilleryLog'],
    shield  : ['shieldLog', 'healLog', 'maxhpLog'],
    triggers: ['triggersLog'],
};

// The items ranked by one of the lenses, each with what it amounts to.
export const rankItems = (totals: ItemTotal[], lens: Lens): (ItemTotal & {value: number})[] => totals
    .map((total) => ({...total, value: LENS_COUNTERS[lens].reduce((sum, name) => sum + (total.counters[name] ?? 0), 0)}))
    .toSorted((a, b) => b.value - a.value || b.fights - a.fights || a.name.localeCompare(b.name));

export const goldSeries = (gold: GoldPoint[]): GoldSeries => {
    const points = gold.map((point, index) => ({day: point.day, gold: point.gold, index}));
    const dayStarts = points.filter((point, index) => index === 0 || point.day !== points[index - 1].day)
        .map((point) => point.index);
    const peak = points.reduce<GoldSeriesPoint | null>((best, point) => (best === null || point.gold > best.gold ? point : best), null);
    return {dayStarts, peak, points};
};

export interface DpsDayPoint {
    day   : number;
    dealt : number;
    enemy : null | string;
    oak   : boolean;
    result: FightResult;
    taken : null | number;
}

export interface FightDamage {
    dealt: number;
    taken: number;
}

const healthLost = (maxHp: null | number, hpEnd: null | number): number => (maxHp === null || hpEnd === null ? 0 : maxHp - hpEnd);

// Damage in a fight, each way. The game's total for the opponent leaves out the poison the
// player took, which the player's own bar counts, so that is added. The health bars are a
// second floor, for fights recorded before status damage was kept: what one side lost is at
// least what the other dealt. They are only trusted when the losing side's bar reads empty,
// which rules out a bar that was read wrongly.
export const fightDamage = (fight: FightRecord): FightDamage => {
    const loserHp = {loss: fight.playerHpEnd, unknown: null, win: fight.enemyHpEnd}[fight.result];
    const trusted = loserHp !== null && loserHp <= 0;
    return {
        dealt: Math.max(fight.totalDamage, trusted ? healthLost(fight.enemyMaxHp, fight.enemyHpEnd) : 0),
        taken: Math.max(fight.totalDamageEnemy + (fight.playerDots?.poison ?? 0), trusted ? healthLost(fight.playerMaxHp, fight.playerHpEnd) : 0),
    };
};

// Whole-combat average DPS for each day that has a timed combat on record.
// When a day has more than one timed combat, the last one speaks for the day.
export const dpsByDay = (fights: FightRecord[]): DpsDayPoint[] => {
    const byDay = new Map<number, DpsDayPoint>();
    for (const fight of fights) {
        const dps = fightDps(fight);
        if (!dps) {
            continue;
        }
        const oak = fight.enemyMaxHp === 0;
        byDay.set(fight.day, {
            day   : fight.day,
            dealt : Math.round(dps.dealt),
            enemy : fight.enemyName,
            oak,
            result: fight.result,
            taken : oak ? null : Math.round(dps.taken),
        });
    }
    return [...byDay.values()].sort((a, b) => a.day - b.day);
};
