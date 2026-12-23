import type {JSX} from 'react';

import {FilterX} from 'lucide-react';

import {FilterSelect} from '@/components/filter-select';
import {Button} from '@/components/ui/button';
import {isFiltered, RUN_MODES, toRunFilter, useFilters} from '@/lib/filters';
import {MODE_LABELS} from '@/lib/format';
import {useInsights} from '@/lib/queries';

import type {Named} from '../../shared/types';

interface RunFiltersProps {
    // On Runs, whose own filters are cleared by the same button.
    withOwn?: boolean;
}

const MODES = RUN_MODES.map((mode) => ({label: MODE_LABELS[mode], value: mode}));

// A value that no finished run has any more still needs a line of its own to be shown.
const toOptions = (known: Named[], value?: string): {label: string; value: string}[] => {
    const options = known.map(({key, name}) => ({label: name, value: key})).toSorted((a, b) => a.label.localeCompare(b.label));
    return value === undefined || options.some((option) => option.value === value) ? options : [...options, {label: value, value}];
};

// The filters every list shares. They stay as you move between Runs, Items and Insights, so
// each of those screens shows them.
export const RunFilters = ({withOwn = false}: RunFiltersProps): JSX.Element => {
    const {clear, filters, setFilters} = useFilters();
    const {data: groups} = useInsights({});
    return (
        <>
            <FilterSelect
                all='All modes'
                label='Game mode'
                onChange={(mode) => {
                    setFilters({mode});
                }}
                options={MODES}
                value={filters.mode}
            />
            <FilterSelect
                all='All perks'
                label='Perk'
                onChange={(perk) => {
                    setFilters({perk});
                }}
                options={toOptions(groups?.perks ?? [], filters.perk)}
                value={filters.perk}
            />
            <FilterSelect
                all='All packs'
                label='Pack'
                onChange={(pack) => {
                    setFilters({pack});
                }}
                options={toOptions(groups?.packs ?? [], filters.pack)}
                value={filters.pack}
            />
            {/* Only offered once chosen on Insights: a long list that is rarely the question. */}
            {filters.encounter !== undefined && (
                <FilterSelect
                    all='All encounters'
                    label='Encounter'
                    onChange={(encounter) => {
                        setFilters({encounter});
                    }}
                    options={toOptions(groups?.encounters ?? [], filters.encounter)}
                    value={filters.encounter}
                />
            )}
            {isFiltered(withOwn ? filters : toRunFilter(filters)) && (
                <Button
                    className='text-xs text-muted-foreground'
                    onClick={clear}
                    variant='ghost'
                >
                    <FilterX />
                    Clear filters
                </Button>
            )}
        </>
    );
};
