import type {LiveItem} from '../../shared/live';

import {itemDamage} from './stage';

export interface Sort<Key extends string = string> {
    descending: boolean;
    key       : Key;
}

// The order a click on a column's header leads to: the column already sorted by flips, and
// any other column starts in the direction that suits it.
export const nextSort = <Key extends string>(current: Sort<Key>, key: Key, descendingFirst: boolean): Sort<Key> => ({
    descending: current.key === key ? !current.descending : descendingFirst,
    key,
});

// What a header cell tells screen readers about the order, given whether the table is
// sorted by one of its columns.
export const ariaSort = (sort: Sort, active: boolean): 'ascending' | 'descending' | 'none' => {
    if (!active) {
        return 'none';
    }
    return sort.descending ? 'descending' : 'ascending';
};

// Tower slots in order, then the pouch.
const place = (item: LiveItem): number => (item.slot > 0 ? item.slot : 1000 - item.slot);

// A live table's items by name, by place, or by one of the game's counters (any other key).
// Items that tie stay in place order, so rows do not trade places while the numbers move.
export const sortLiveItems = (items: LiveItem[], sort: Sort): LiveItem[] => {
    const value = (item: LiveItem): number => {
        if (sort.key === 'place') {
            return place(item);
        }
        // The damage column shows all the damage in an item's bar.
        if (sort.key === 'damageLog') {
            return itemDamage(item.counters);
        }
        // Bleed sorts by bleed damage when present, falling back to bleed stacks.
        if (sort.key === 'bleedLog') {
            return (item.counters.bleedDamageLog ?? 0) || (item.counters.bleedLog ?? 0);
        }
        return item.counters[sort.key] ?? 0;
    };
    const direction = sort.descending ? -1 : 1;
    return items
        .toSorted((a, b) => place(a) - place(b))
        .toSorted((a, b) => direction * (sort.key === 'name' ? a.name.localeCompare(b.name) : value(a) - value(b)));
};
