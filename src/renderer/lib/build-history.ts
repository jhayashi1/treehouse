import type {EncounterChoice, FightRecord, FightResult, RunEvent} from '../../shared/live';
import type {DayBuild, DayItem} from '../../shared/types';

import {describeEvent} from './format';

// Shapes how a run's build changed from day to day.

// One line of what a day did to the build. Copies bought one by one are one line.
export interface BuildChange {
    count : number;
    gold  : number;
    item  : string;
    name  : string;
    // For a reward, what else could have been taken.
    passed: EncounterChoice[];
    stars : number;
    // What follows the item's name, as the item a potion was used on.
    suffix: string;
    verb  : string;
}

export interface BuildDay extends DayBuild {
    // The items that joined the build, each once with how many copies.
    gained : ItemCount[];
    pouch  : DayItem[];
    result : FightResult | null;
    // The slots that hold something they did not the day before.
    settled: ReadonlySet<number>;
    sold   : ItemCount[];
    tower  : DayItem[];
}

export interface ItemCount {
    count : number;
    item  : string;
    name  : string;
    rarity: null | string;
}

// One item over the days of a run.
export interface Lane {
    cells: LaneCell[];
    // What its copies and stars cost.
    gold : number;
    item : string;
    name : string;
}

export interface LaneCell {
    day   : number;
    gained: number;
    // How the item left, on the day none of it was left.
    left  : null | {gold: number; how: 'lost' | 'sold'};
    // True on the day it reached those stars.
    starred: boolean;
    // The most stars a copy in the tower had, or in the pouch when none was in the tower.
    stars : number;
    where : 'none' | 'pouch' | 'tower';
}

const countItems = (events: RunEvent[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const {item} of events) {
        if (item !== null) {
            counts.set(item, (counts.get(item) ?? 0) + 1);
        }
    }
    return counts;
};

// How long the copies of a merge can be gone before the item they made is there.
const MERGE_MS = 1000;

// The copies lost to make the item gained here, when that is what the gain was.
const mergedInto = (gain: RunEvent, events: RunEvent[]): RunEvent[] => (gain.type === 'gain'
    ? events.filter((event) => event.type === 'lose' && event.item === gain.item && event.stars < gain.stars
        && event.t <= gain.t && gain.t - event.t <= MERGE_MS)
    : []);

// A day's events in order. A merge can be read in two halves, copies lost and then an item
// with more stars gained, and is told here as the upgrade it was.
const eventsOf = (events: RunEvent[], day: number): RunEvent[] => {
    const todays = events.filter((event) => event.day === day).toSorted((a, b) => a.t - b.t);
    const merged = new Set(todays.flatMap((event) => mergedInto(event, todays)));
    return todays
        .filter((event) => !merged.has(event))
        .map((event) => (mergedInto(event, todays).length > 0 ? {...event, type: 'upgrade'} : event));
};

// The slots of a tower whose item, or the stars on it, the tower before did not have.
// An item that only moved is not among them.
const settledSlots = (tower: DayItem[], before: DayItem[]): Set<number> => {
    const known = before.map((item) => `${item.item}:${String(item.stars)}`);
    return new Set(tower.filter((item) => {
        const place = known.indexOf(`${item.item}:${String(item.stars)}`);
        if (place !== -1) {
            known.splice(place, 1);
        }
        return place === -1;
    }).map((item) => item.slot));
};

// Each day's build with what changed in it. A reward sold the day it was taken cancels out,
// and a potion never joins the build, so neither counts as gained.
export const buildDays = (builds: DayBuild[], events: RunEvent[], fights: FightRecord[]): BuildDay[] => {
    const known = new Map(builds.flatMap((build) => build.items.map(({item, name, rarity}) => [item, {item, name, rarity}])));
    const listed = (counts: Map<string, number>, less: Map<string, number>): ItemCount[] => [...counts].flatMap(([key, total]) => {
        const item = known.get(key);
        const count = total - (less.get(key) ?? 0);
        return item && count > 0 ? [{...item, count}] : [];
    });
    return builds.map((build, index) => {
        const todays = eventsOf(events, build.day);
        // An upgrade that cost gold is a star bought for a copy already owned, so it adds none.
        const arrived = countItems(todays.filter((event) => event.type === 'buy' || event.type === 'gain'));
        const sold = countItems(todays.filter((event) => event.type === 'sell'));
        const tower = build.items.filter((item) => item.slot > 0);
        const before = index === 0 ? [] : builds[index - 1].items.filter((item) => item.slot > 0);
        // With the start of the run missing there is no telling what was new on its first day.
        const unknown = index === 0 && build.day > 1;
        return {
            ...build,
            gained : listed(arrived, sold),
            pouch  : build.items.filter((item) => item.slot <= 0),
            result : fights.findLast((fight) => fight.day === build.day)?.result ?? null,
            settled: unknown ? new Set() : settledSlots(tower, before),
            sold   : listed(sold, arrived),
            tower,
        };
    });
};

// Copies that are alike, down to their stars and the types they were given, taken together.
export const groupCopies = (items: DayItem[]): (DayItem & {count: number})[] => {
    const groups = new Map<string, DayItem & {count: number}>();
    for (const item of items) {
        const key = [item.item, item.stars, ...item.addedTypes ?? []].join(':');
        groups.set(key, {...item, count: (groups.get(key)?.count ?? 0) + 1});
    }
    return [...groups.values()];
};

const laneCells = (days: BuildDay[], events: RunEvent[], item: string): LaneCell[] => {
    const cells: LaneCell[] = [];
    for (const day of days) {
        const inTower = day.tower.filter((entry) => entry.item === item);
        const inPouch = day.pouch.filter((entry) => entry.item === item);
        const stars = Math.max(0, ...(inTower.length > 0 ? inTower : inPouch).map((entry) => entry.stars));
        const before = cells.at(-1);
        const where = inTower.length > 0 ? 'tower' : inPouch.length > 0 ? 'pouch' : 'none';
        const todays = events.filter((event) => event.day === day.day && event.item === item);
        const sales = todays.filter((event) => event.type === 'sell');
        const gone = where === 'none' && before !== undefined && before.where !== 'none';
        cells.push({
            day    : day.day,
            gained : day.gained.find((entry) => entry.item === item)?.count ?? 0,
            left   : gone ? {gold: sales.reduce((sum, event) => sum + event.gold, 0), how: sales.length > 0 ? 'sold' : 'lost'} : null,
            starred: stars > (before?.stars ?? 0),
            stars,
            where,
        });
    }
    return cells;
};

// A lane for every item that was part of the build as a day closed, in the order they came.
export const itemLanes = (days: BuildDay[], events: RunEvent[]): Lane[] => {
    const items = new Map(days.flatMap((day) => [...day.tower, ...day.pouch]).map((item) => [item.item, item.name]));
    return [...items].map(([item, name]) => ({
        cells: laneCells(days, events, item),
        gold : events
            .filter((event) => event.item === item && (event.type === 'buy' || event.type === 'upgrade'))
            .reduce((sum, event) => sum - event.gold, 0),
        item,
        name,
    }));
};

const CHANGES: ReadonlySet<RunEvent['type']> = new Set(['buy', 'gain', 'lose', 'sell', 'upgrade', 'use']);

// What a day did to the build, in the order it happened.
export const buildChanges = (events: RunEvent[], day: number): BuildChange[] => {
    const changes: BuildChange[] = [];
    // A reward is recorded as the choice and as the item arriving. The choice says it all.
    const taken: string[] = [];
    for (const event of eventsOf(events, day)) {
        const picked = event.type === 'choice' ? event.options.filter((option) => option.picked) : [];
        if (picked.length === 1) {
            const [{key, name}] = picked;
            taken.push(key);
            changes.push({count: 1, gold: event.gold, item: key, name, passed: event.options.filter((option) => !option.picked), stars: 0, suffix: '', verb: 'Took'});
            continue;
        }
        if (!CHANGES.has(event.type) || event.item === null) {
            continue;
        }
        if (event.type === 'gain' && taken.includes(event.item)) {
            taken.splice(taken.indexOf(event.item), 1);
            continue;
        }
        const {suffix, verb} = describeEvent(event);
        const same = event.type === 'buy' ? changes.find((change) => change.verb === verb && change.item === event.item) : undefined;
        if (same) {
            same.count += 1;
            same.gold += event.gold;
            continue;
        }
        changes.push({
            count : 1,
            gold  : event.gold,
            item  : event.item,
            name  : event.name ?? event.item,
            passed: [],
            stars : event.stars,
            suffix,
            verb  : verb ?? '',
        });
    }
    return changes;
};
