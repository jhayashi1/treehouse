import type {ItemStat, RunItem, RunSummary} from '../../shared/types';
import type {Sort} from './sort';

import {percent} from './format';

export interface ItemHighlights {
    // Most damage in a fight, on average. Null until a fight has been recorded.
    damage : ItemStat | null;
    played : ItemStat | null;
    // The best win rate among items with enough runs to mean something.
    winning: ItemStat | null;
}

export type ItemLens = 'all' | 'build' | 'combat';

export type ItemSortKey = 'avgBuyDay' | 'avgDamage' | 'avgStars' | 'avgTriggers' | 'avgTrophies' | 'fights' | 'name' | 'pickRate' | 'pouchRuns' | 'runs' | 'winRate';

// What the Items screen adds to the address: which item is opened, which columns are shown,
// and what the list is narrowed to.
export interface ItemsView {
    item?: string;
    lens?: ItemLens;
    min? : number;
    name?: string;
}

// Fewer runs say too little to be called the best at anything.
export const HIGHLIGHT_RUNS = 5;
const LENSES: ItemLens[] = ['build', 'combat'];
const PARTNERS = 4;

// The address reads a name made of digits as a number.
const text = (value: unknown): string | undefined => (typeof value === 'string' || typeof value === 'number' ? String(value) || undefined : undefined);

export const readItemsView = ({item, lens, min, name}: Record<string, unknown>): ItemsView => ({
    item: text(item),
    lens: LENSES.find((known) => known === lens),
    min : typeof min === 'number' && min > 0 ? min : undefined,
    name: text(name),
});

// The items that have something to show in a lens.
export const itemsInLens = (stats: ItemStat[], lens: ItemLens): ItemStat[] => {
    if (lens === 'build') {
        return stats.filter((stat) => stat.runs + stat.pouchRuns > 0);
    }
    return lens === 'combat' ? stats.filter((stat) => stat.fights + stat.offered > 0) : stats;
};

const sortValue = (stat: ItemStat, key: ItemSortKey): number | string => {
    // Items with no figure sort below every item that has one.
    if (stat.runs === 0 && ['avgStars', 'avgTrophies', 'winRate'].includes(key)) {
        return -1;
    }
    if (key === 'winRate') {
        return percent(stat.wins, stat.runs);
    }
    if (key === 'pickRate') {
        return stat.offered === 0 ? -1 : percent(stat.bought, stat.offered);
    }
    return stat[key] ?? -1;
};

export const sortItems = (stats: ItemStat[], sort: Sort<ItemSortKey>): ItemStat[] => stats.toSorted((a, b) => {
    const left = sortValue(a, sort.key);
    const right = sortValue(b, sort.key);
    const order = typeof left === 'string' ? left.localeCompare(String(right)) : left - Number(right);
    return (sort.descending ? -order : order) || b.runs - a.runs || a.name.localeCompare(b.name);
});

// The best win rate is taken among items with at least so many runs, so that a few lucky
// runs do not win it.
export const itemHighlights = (stats: ItemStat[], fewestRuns = HIGHLIGHT_RUNS): ItemHighlights => {
    const first = (candidates: ItemStat[], key: ItemSortKey): ItemStat | null => sortItems(candidates, {descending: true, key}).at(0) ?? null;
    return {
        damage : first(stats.filter((stat) => (stat.avgDamage ?? 0) > 0), 'avgDamage'),
        played : first(stats.filter((stat) => stat.runs > 0), 'runs'),
        winning: first(stats.filter((stat) => stat.runs >= fewestRuns), 'winRate'),
    };
};

const inTower = (run: RunSummary): RunItem[] => run.items.filter((item) => item.slot > 0);

export const runsWithItem = (runs: RunSummary[], item: string): RunSummary[] => runs
    .filter((run) => run.complete && inTower(run).some((owned) => owned.item === item));

// The items most often in the tower beside this one, with how many of those runs had each.
export const itemPartners = (runs: RunSummary[], item: string): {item: RunItem; runs: number}[] => {
    const partners = new Map<string, {item: RunItem; runs: number}>();
    for (const run of runsWithItem(runs, item)) {
        // A second copy in the same tower does not count twice.
        const others = new Map(inTower(run).map((owned) => [owned.item, owned]));
        others.delete(item);
        for (const [key, owned] of others) {
            partners.set(key, {item: owned, runs: (partners.get(key)?.runs ?? 0) + 1});
        }
    }
    return [...partners.values()]
        .toSorted((a, b) => b.runs - a.runs || a.item.name.localeCompare(b.item.name))
        .slice(0, PARTNERS);
};
