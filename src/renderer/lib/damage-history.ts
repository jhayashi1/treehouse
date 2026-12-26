import type {FightItem, FightRecord, Sample} from '../../shared/live';

import {percent} from './format';

// Shapes a run's fights, and the one under way, into the damage each item has dealt day by day.

export interface BestDay {
    damage: number;
    day   : number;
}

export interface DamageHistory {
    // Every day from the first fight to the latest, with the days that have no fight on record.
    days   : number[];
    // The day whose fight is not on record yet, or null when every fight shown is finished.
    liveDay: null | number;
    // Every item that has dealt damage, the most first.
    rows   : DamageRow[];
    // The lines to draw: the items with a color of their own in the order of their colors,
    // then all the others as one.
    series : DamageSeries[];
}

export interface DamageRow {
    // Over finished fights only, so that it does not sink each time a fight begins. Null
    // before the item has finished one.
    average: null | number;
    best   : BestDay;
    // Finished fights with the item in the tower.
    fights : number;
    item   : string;
    name   : string;
    // The key of the line that draws it.
    series : string;
    // Its part of all the damage by items, out of 100.
    share  : number;
    // The most stars it had in any fight.
    stars  : number;
    total  : number;
}

export interface DamageSeries {
    // The damage on each of the days, or null on a day the item did not fight.
    each : (null | number)[];
    // Null for the line that stands for all the other items.
    item : null | string;
    key  : string;
    name : string;
    // Which of the colors is the item's, counted from 0. Null for the other items.
    slot   : null | number;
    // The new star count on each day the item reached a higher star level than before, or null.
    starred: (null | number)[];
    // The damage so far on each of the days, from the item's first fight to its last.
    total  : (null | number)[];
}

export type DamageView = 'each' | 'total';

export const HISTORY_METRICS = [
    'damage',
    'shield',
    'heal',
    'triggers',
    'crits',
    'poison',
    'burn',
    'bleed',
    'shock',
    'gold',
    'maxhp',
    'cleansed',
] as const;

export type HistoryMetric = typeof HISTORY_METRICS[number];

export const METRIC_LABELS: Record<HistoryMetric, string> = {
    bleed   : 'Bleed inflicted',
    burn    : 'Burn inflicted',
    cleansed: 'Cleansed',
    crits   : 'Crits',
    damage  : 'Damage',
    gold    : 'Gold generated',
    heal    : 'Healing',
    maxhp   : 'Max HP gained',
    poison  : 'Poison inflicted',
    shield  : 'Shield',
    shock   : 'Shock inflicted',
    triggers: 'Triggers',
};

interface Bout {
    day  : number;
    items: BoutItem[];
    live : boolean;
}

type BoutItem = Pick<FightItem, 'counters' | 'item' | 'name' | 'slot' | 'stars' | 'team'>;

interface Kind {
    days      : Map<number, number>;
    fights    : number;
    finished  : number;
    item      : string;
    name      : string;
    stars     : number;
    starsByDay: Map<number, number>;
}

const PLAYER = 1;

// One for each color a line can have. More items than this share the line for the others.
export const MOST_SERIES = 6;

// A space cannot be in an item's key, so this is never mistaken for one.
export const OTHER = 'other items';

// Which item counters feed each chart metric. Damage includes both direct damage and
// bleed damage credited to the item, and its artillery bolts.
const METRIC_COUNTERS: Record<HistoryMetric, readonly string[]> = {
    bleed   : ['bleedLog'],
    burn    : ['burnLog'],
    cleansed: ['cleansedLog'],
    crits   : ['critsLog'],
    damage  : ['damageLog', 'bleedDamageLog', 'artilleryLog'],
    gold    : ['goldLog'],
    heal    : ['healLog'],
    maxhp   : ['maxhpLog'],
    poison  : ['poisonLog'],
    shield  : ['shieldLog'],
    shock   : ['shockLog'],
    triggers: ['triggersLog'],
};

const valueOf = (counters: Record<string, number>, metric: HistoryMetric, includeBleed = true): number => {
    if (metric === 'damage' && !includeBleed) {
        return counters.damageLog ?? 0;
    }
    return METRIC_COUNTERS[metric].reduce((sum, name) => sum + (counters[name] ?? 0), 0);
};

const inTower = (items: BoutItem[]): BoutItem[] => items.filter((item) => item.team === PLAYER && item.slot > 0);

// The fight that is not on record yet. A fight is written down a few seconds after it ends,
// once its result is known, and until then the game still shows its counters. Counters that
// linger after the day's fight is on record are that same fight, and are not counted twice.
const fightUnderWay = (fights: FightRecord[], sample: null | Sample, metric: HistoryMetric, includeBleed: boolean): Bout | null => {
    if (!sample || sample.day === null) {
        return null;
    }
    const {day} = sample;
    const items = inTower(sample.items);
    const settling = !fights.some((fight) => fight.day === day) && items.some((item) => valueOf(item.counters, metric, includeBleed) > 0);
    return sample.phase === 'combat' || settling ? {day, items, live: true} : null;
};

// Copies of an item count as one: they merge into an upgrade, which is a new copy again.
const kindsOf = (bouts: Bout[], metric: HistoryMetric, includeBleed: boolean): Kind[] => {
    const kinds = new Map<string, Kind>();
    for (const bout of bouts) {
        const seen = new Set<string>();
        for (const item of bout.items) {
            const kind = kinds.get(item.item) ?? {days: new Map<number, number>(), fights: 0, finished: 0, item: item.item, name: item.name, stars: 0, starsByDay: new Map<number, number>()};
            const value = valueOf(item.counters, metric, includeBleed);
            kind.days.set(bout.day, (kind.days.get(bout.day) ?? 0) + value);
            kind.name = item.name;
            kind.stars = Math.max(kind.stars, item.stars);
            kind.starsByDay.set(bout.day, Math.max(kind.starsByDay.get(bout.day) ?? 0, item.stars));
            if (!bout.live) {
                kind.finished += value;
                // Two copies in one fight are still one fight for the item.
                kind.fights += seen.has(item.item) ? 0 : 1;
            }
            seen.add(item.item);
            kinds.set(item.item, kind);
        }
    }
    return [...kinds.values()];
};

// The total so far on each day, held level over a day without a fight. It starts with the
// first fight and stops with the last, so the line of an item that was sold ends there.
const running = (each: (null | number)[]): (null | number)[] => {
    const first = each.findIndex((value) => value !== null);
    const last = each.findLastIndex((value) => value !== null);
    return each.map((_value, index) => (first === -1 || index < first || index > last
        ? null
        : each.slice(0, index + 1).reduce<number>((sum, value) => sum + (value ?? 0), 0)));
};

// The star level reached on each day the item exceeded its highest star count so far,
// or null on every other day.
const starredOn = (kind: Kind, days: number[]): (null | number)[] => {
    let best = 0;
    return days.map((day) => {
        const level = kind.starsByDay.get(day) ?? 0;
        if (level > best) {
            best = level;
            return level;
        }
        return null;
    });
};

const sumOf = (kind: Kind, upTo = Number.POSITIVE_INFINITY): number => [...kind.days].reduce((sum, [day, damage]) => sum + (day <= upTo ? damage : 0), 0);

// Which color each item has. The run is gone through a day at a time: an item takes the first
// free color on the day it joins the most damaging few, and gives it up on the day it drops
// out of them. An item's color therefore changes only when it leaves and comes back, and a
// new day can never repaint the items that stay.
const colorSlots = (kinds: Kind[], days: number[]): Map<string, number> => {
    const firstDay = (kind: Kind): number => Math.min(...kind.days.keys());
    return days.reduce((slots, day) => {
        const top = kinds
            .filter((kind) => sumOf(kind, day) > 0)
            .toSorted((a, b) => sumOf(b, day) - sumOf(a, day) || firstDay(a) - firstDay(b) || a.item.localeCompare(b.item))
            .slice(0, MOST_SERIES)
            .map((kind) => kind.item);
        const kept = new Map([...slots].filter(([item]) => top.includes(item)));
        for (const item of top.filter((entry) => !kept.has(entry))) {
            const taken = new Set(kept.values());
            kept.set(item, Array.from({length: MOST_SERIES}, (_slot, index) => index).find((slot) => !taken.has(slot)) ?? 0);
        }
        return kept;
    }, new Map<string, number>());
};

// Metrics that have at least one non-zero value on a player tower item in these fights.
export const availableMetrics = (fights: FightRecord[], sample: null | Sample): HistoryMetric[] => {
    const items = [
        ...fights.flatMap((fight) => inTower(fight.items)),
        ...(sample ? inTower(sample.items) : []),
    ];
    return HISTORY_METRICS.filter((metric) => items.some((item) => valueOf(item.counters, metric) > 0));
};

export const damageHistory = (
    fights: FightRecord[],
    sample: null | Sample,
    metric: HistoryMetric = 'damage',
    includeBleed = true
): DamageHistory => {
    const live = fightUnderWay(fights, sample, metric, includeBleed);
    const bouts = [...fights.map((fight): Bout => ({day: fight.day, items: inTower(fight.items), live: false})), ...(live ? [live] : [])];
    if (bouts.length === 0) {
        return {days: [], liveDay: null, rows: [], series: []};
    }
    const firstDay = Math.min(...bouts.map((bout) => bout.day));
    const lastDay = Math.max(...bouts.map((bout) => bout.day));
    const days = Array.from({length: lastDay - firstDay + 1}, (_day, index) => firstDay + index);
    const kinds = kindsOf(bouts, metric, includeBleed).filter((kind) => sumOf(kind) > 0);
    const slots = colorSlots(kinds, days);
    const all = kinds.reduce((sum, kind) => sum + sumOf(kind), 0);
    const eachOf = (kind: Kind): (null | number)[] => days.map((day) => kind.days.get(day) ?? null);

    const colored = kinds
        .filter((kind) => slots.has(kind.item))
        .toSorted((a, b) => (slots.get(a.item) ?? 0) - (slots.get(b.item) ?? 0))
        .map((kind): DamageSeries => ({
            each   : eachOf(kind),
            item   : kind.item,
            key    : kind.item,
            name   : kind.name,
            slot   : slots.get(kind.item) ?? null,
            starred: starredOn(kind, days),
            total  : running(eachOf(kind)),
        }));
    const others = kinds.filter((kind) => !slots.has(kind.item)).map(eachOf);
    const otherEach = days.map((_day, index) => (others.some((each) => each[index] !== null)
        ? others.reduce((sum, each) => sum + (each[index] ?? 0), 0)
        : null));

    return {
        days,
        liveDay: live?.day ?? null,
        rows   : kinds
            .map((kind): DamageRow => ({
                average: kind.fights === 0 ? null : kind.finished / kind.fights,
                best   : [...kind.days].reduce<BestDay>((best, [day, damage]) => (damage > best.damage ? {damage, day} : best), {damage: 0, day: firstDay}),
                fights : kind.fights,
                item   : kind.item,
                name   : kind.name,
                series : slots.has(kind.item) ? kind.item : OTHER,
                share  : percent(sumOf(kind), all),
                stars  : kind.stars,
                total  : sumOf(kind),
            }))
            .toSorted((a, b) => b.total - a.total || a.name.localeCompare(b.name) || a.item.localeCompare(b.item)),
        series: others.length === 0
            ? colored
            : [...colored, {each: otherEach, item: null, key: OTHER, name: 'Other items', slot: null, starred: days.map(() => null), total: running(otherEach)}],
    };
};

// A line's marker goes where the line alone would not show: on its last point, and on a
// point with no neighbor to join to.
export const isMarked = (values: (null | number)[], index: number): boolean => values[index] !== null
    && (index === values.findLastIndex((value) => value !== null) || ((values[index - 1] ?? null) === null && (values[index + 1] ?? null) === null));

// The chart's rows, one for each day. Every line is in two parts, so that the stretch into
// the fight under way can be drawn apart from the finished days: `done:` holds the finished
// days, `live:` the day under way and the one before it.
export const chartPoints = ({days, liveDay, series}: DamageHistory, view: DamageView): Record<string, null | number>[] => {
    const liveIndex = liveDay === null ? -1 : days.indexOf(liveDay);
    return days.map((day, index) => Object.fromEntries([
        ['day', day],
        ...series.flatMap((line): [string, null | number][] => [
            [`done:${line.key}`, index === liveIndex ? null : line[view][index]],
            [`live:${line.key}`, liveIndex !== -1 && index >= liveIndex - 1 ? line[view][index] : null],
        ]),
    ]));
};

// What a day's tooltip lists: the lines that have a figure on that day, the highest first.
export const dayFigures = ({days, series}: DamageHistory, view: DamageView, day: number): {key: string; name: string; value: number}[] => {
    const index = days.indexOf(day);
    return series
        .flatMap((line) => {
            const value = line[view][index] ?? null;
            return value === null ? [] : [{key: line.key, name: line.name, value}];
        })
        .toSorted((a, b) => b.value - a.value);
};
