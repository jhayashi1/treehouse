import type {GroupStat} from '../../shared/types';
import type {Sort} from './sort';

import {percent} from './format';

export interface GroupHighlights<Row extends GroupStat = GroupStat> {
    played  : null | Row;
    trophies: null | Row;
    winning : null | Row;
}

export type GroupKind = 'encounters' | 'packs' | 'perks';

export type GroupSortKey = 'avgTrophies' | 'losses' | 'name' | 'runs' | 'winRate' | 'wins';

const KINDS: GroupKind[] = ['encounters', 'packs'];

// Fewer runs say too little to be called the best at anything.
const HIGHLIGHT_RUNS = 5;

// The tab that is open is kept in the address, so that Back returns to it.
export const readGroupKind = ({tab}: Record<string, unknown>): {tab?: GroupKind} => ({tab: KINDS.find((kind) => kind === tab)});

// Ties go to whichever has more runs behind it.
export const sortGroups = <Row extends GroupStat>(rows: Row[], sort: Sort<GroupSortKey>): Row[] => rows.toSorted((a, b) => {
    const value = (row: Row): number => {
        if (sort.key === 'winRate') {
            return percent(row.wins, row.runs);
        }
        return sort.key === 'losses' ? row.runs - row.wins : row[sort.key as 'avgTrophies' | 'runs' | 'wins'];
    };
    const order = sort.key === 'name' ? a.name.localeCompare(b.name) : value(a) - value(b);
    return (sort.descending ? -order : order) || b.runs - a.runs || a.name.localeCompare(b.name);
});

export const groupHighlights = <Row extends GroupStat>(rows: Row[]): GroupHighlights<Row> => {
    const first = (candidates: Row[], key: GroupSortKey): null | Row => sortGroups(candidates, {descending: true, key}).at(0) ?? null;
    const tested = rows.filter((row) => row.runs >= HIGHLIGHT_RUNS);
    return {
        played  : first(rows, 'runs'),
        trophies: first(tested, 'avgTrophies'),
        winning : first(tested, 'winRate'),
    };
};
