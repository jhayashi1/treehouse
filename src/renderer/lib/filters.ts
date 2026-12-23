import {useNavigate, useSearch} from '@tanstack/react-router';

import type {RunFilter, RunMode} from '../../shared/types';

// What the lists are narrowed down to. It is kept in the address, so it stays as you move
// between screens and comes back with the Back button.
export interface Filters extends RunFilter {
    // Runs only: how the run ended.
    result?: ResultFilter;
    // Runs only: words to find in a run's items or perk.
    search?: string;
    // Runs only: whether it was recorded live or only read from the save file.
    source?: SourceFilter;
}

export type ResultFilter = 'loss' | 'win';

export type SourceFilter = 'live' | 'save';

interface FiltersControl {
    clear     : () => void;
    filters   : Filters;
    setFilters: (changes: Filters) => void;
}

export const RUN_MODES: RunMode[] = ['ranked', 'casual', 'duos', 'endless', 'unknown'];

const RESULTS: ResultFilter[] = ['win', 'loss'];

const SOURCES: SourceFilter[] = ['live', 'save'];

// The address reads a value that looks like a number as one.
const text = (value: unknown): string | undefined => (typeof value === 'string' || typeof value === 'number' ? String(value) || undefined : undefined);

export const readFilters = (address: Record<string, unknown>): Filters => ({
    encounter: text(address.encounter),
    mode     : RUN_MODES.find((mode) => mode === address.mode),
    pack     : text(address.pack),
    perk     : text(address.perk),
    result   : RESULTS.find((result) => result === address.result),
    search   : text(address.search),
    source   : SOURCES.find((source) => source === address.source),
});

// The part of the filters that every list shares and the database applies.
export const toRunFilter = ({encounter, mode, pack, perk}: Filters): RunFilter => ({encounter, mode, pack, perk});

// Everything but what one screen adds for itself, for links from one screen to another.
export const keepFilters = (address: Filters): Filters => readFilters({...address});

export const isFiltered = (filters: Filters): boolean => Object.values(filters).some((value) => value !== undefined);

// The filters in the address, and ways to change them that leave the rest of it alone.
export const useFilters = (): FiltersControl => {
    const filters = readFilters(useSearch({strict: false}));
    const navigate = useNavigate();
    const setFilters = (changes: Filters): void => {
        void navigate({replace: true, search: (address) => ({...address, ...changes}), to: '.'});
    };
    return {
        clear: (): void => {
            setFilters(readFilters({}));
        },
        filters,
        setFilters,
    };
};
