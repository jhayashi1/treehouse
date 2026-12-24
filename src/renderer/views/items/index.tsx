import type {JSX, ReactNode} from 'react';

import {useNavigate, useSearch} from '@tanstack/react-router';
import {Swords} from 'lucide-react';
import {motion} from 'motion/react';
import {useState} from 'react';

import type {ItemLens, ItemSortKey, ItemsView} from '@/lib/items';
import type {Sort} from '@/lib/sort';

import {ItemIcon} from '@/components/item-icon';
import {Page} from '@/components/page';
import {RunFilters} from '@/components/run-filters';
import {SearchInput} from '@/components/search-input';
import {Segmented} from '@/components/segmented';
import {SortHeader} from '@/components/sort-header';
import {StatIcon} from '@/components/stat-icon';
import {EmptyState, ErrorState} from '@/components/state';
import {Toolbar} from '@/components/toolbar';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Table, TableBody, TableCell, TableHeader, TableRow} from '@/components/ui/table';
import {WinRate} from '@/components/win-rate';
import {isFiltered, toRunFilter, useFilters} from '@/lib/filters';
import {formatNumber, percent, plural} from '@/lib/format';
import {HIGHLIGHT_RUNS, itemHighlights, itemsInLens, sortItems} from '@/lib/items';
import {onLanternMove} from '@/lib/lantern';
import {useItemStats, useRuns} from '@/lib/queries';
import {nextSort} from '@/lib/sort';
import {cn} from '@/lib/utils';

import type {ItemStat} from '../../../shared/types';

import {WIN_TROPHIES} from '../../../shared/types';
import {Inspector} from './inspector';

interface Column {
    // What the cell says, or null when there is nothing on record for it.
    cell  : (stat: ItemStat) => ReactNode;
    key   : ItemSortKey;
    label : ReactNode;
    lenses: ItemLens[];
    // Left out of the lens with everything in a narrow window. Another lens still has it.
    roomy? : boolean;
}

interface HighlightProps {
    featured?: boolean;
    label    : string;
    onOpen   : (item: string) => void;
    stat     : ItemStat;
    value    : string;
}

interface HighlightsProps {
    // The fewest runs the page is filtered to, which the best win rate goes by as well.
    min   : number;
    onOpen: (item: string) => void;
    stats : ItemStat[];
    // How many finished runs the figures are drawn from, once that is known.
    total : null | number;
}

interface ItemRowProps {
    // Every column is on show, so a narrow window needs some left out.
    all    : boolean;
    columns: Column[];
    onOpen : (item: string) => void;
    stat   : ItemStat;
}

interface ItemTableProps {
    onOpen: (item: string) => void;
    stats : ItemStat[];
}

// The amounts on offer, and "custom" for one typed in, which lights none of them.
type MinRuns = '0' | '2' | '3' | '5' | 'custom';

interface MinRunsFilterProps {
    min     : number;
    onChange: (min: number | undefined) => void;
}

const MIN_RUNS: {label: string; value: MinRuns}[] = [
    {label: 'Any runs', value: '0'},
    {label: '2+', value: '2'},
    {label: '3+', value: '3'},
    {label: '5+', value: '5'},
];

const MOST_RUNS = 9999;
const PAGE_ENTER = {duration: 0.22, ease: [0.22, 1, 0.36, 1]} as const;

// How many runs an item needs to be listed: one of the usual amounts, or any other typed in.
const MinRunsFilter = ({min, onChange}: MinRunsFilterProps): JSX.Element => {
    // What was last typed. It stays in the box while it is still the amount in force, so
    // that typing 5 on the way to 50 does not hand the 5 to the button beside it.
    const [typed, setTyped] = useState('');
    const preset = MIN_RUNS.find((option) => Number(option.value) === min)?.value;
    const shown = typed !== '' && Number(typed) === min ? typed : (preset === undefined ? String(min) : '');
    return (
        <div className='flex items-center gap-1.5'>
            <Segmented
                label='Fewest runs'
                onChange={(next) => {
                    setTyped('');
                    onChange(Number(next) || undefined);
                }}
                options={MIN_RUNS}
                value={preset ?? 'custom'}
            />
            <div className='relative'>
                <Input
                    aria-label='Fewest runs, another amount'
                    className={cn(
                        'h-[34px] w-20 bg-well pr-5 text-xs tabular-nums [appearance:textfield] md:text-xs dark:bg-well [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
                        shown !== '' && 'border-[var(--border-strong)] text-right text-foreground'
                    )}
                    inputMode='numeric'
                    max={MOST_RUNS}
                    min={1}
                    onChange={(event) => {
                        const amount = Math.min(Math.floor(Number(event.target.value)), MOST_RUNS);
                        setTyped(amount > 0 ? String(amount) : '');
                        onChange(amount > 0 ? amount : undefined);
                    }}
                    placeholder='Custom'
                    type='number'
                    value={shown}
                />
                {shown !== '' && <span className='pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground'>+</span>}
            </div>
        </div>
    );
};

const LENSES: {label: string; value: ItemLens}[] = [
    {label: 'All stats', value: 'all'},
    {label: 'Build results', value: 'build'},
    {label: 'Combat and shop', value: 'combat'},
];

const COLUMNS: Column[] = [
    {cell: (stat) => stat.runs, key: 'runs', label: 'Runs', lenses: ['all', 'build']},
    {
        cell: (stat) => (stat.runs > 0
            ? (
                <WinRate
                    bar={false}
                    className='mx-auto'
                    runs={stat.runs}
                    wins={stat.wins}
                />
            )
            : null),
        key   : 'winRate',
        label : 'Win rate',
        lenses: ['all', 'build'],
    },
    {
        cell: (stat) => (stat.runs > 0
            ? (
                <span className={cn('inline-flex items-center justify-center gap-1 font-semibold', stat.avgTrophies >= WIN_TROPHIES && 'text-gold')}>
                    <StatIcon
                        bare
                        className={cn('size-3.5', stat.avgTrophies < WIN_TROPHIES && 'opacity-65')}
                        stat='trophies'
                    />
                    {stat.avgTrophies.toFixed(1)}
                </span>
            )
            : null),
        key  : 'avgTrophies',
        label: (
            <span className='inline-flex items-center gap-1.5'>
                <StatIcon
                    bare
                    className='size-3.5'
                    stat='trophies'
                />
                Avg trophies
            </span>
        ),
        lenses: ['all', 'build'],
    },
    {
        cell : (stat) => (stat.runs > 0 ? stat.avgStars.toFixed(1) : null),
        key  : 'avgStars',
        label: (
            <span className='inline-flex items-center gap-1.5'>
                <StatIcon
                    bare
                    className='size-3.5'
                    stat='stars'
                />
                Avg stars
            </span>
        ),
        lenses: ['all', 'build'],
        roomy : true,
    },
    {cell: (stat) => (stat.pouchRuns > 0 ? stat.pouchRuns : null), key: 'pouchRuns', label: 'Only in the pouch', lenses: ['build']},
    {cell: (stat) => (stat.fights > 0 ? stat.fights : null), key: 'fights', label: 'Combats', lenses: ['combat']},
    {
        cell : (stat) => (stat.avgDamage === null ? null : formatNumber(stat.avgDamage)),
        key  : 'avgDamage',
        label: (
            <span className='inline-flex items-center gap-1.5'>
                <StatIcon
                    bare
                    className='size-3.5'
                    stat='damage'
                />
                Damage per combat
            </span>
        ),
        lenses: ['all', 'combat'],
    },
    {
        cell : (stat) => stat.avgTriggers?.toFixed(1),
        key  : 'avgTriggers',
        label: (
            <span className='inline-flex items-center gap-1.5'>
                <StatIcon
                    bare
                    className='size-3.5'
                    stat='triggers'
                />
                Triggers per combat
            </span>
        ),
        lenses: ['all', 'combat'],
        roomy : true,
    },
    {
        cell: (stat) => (stat.offered === 0
            ? null
            : (
                <>
                    {`${String(Math.round(percent(stat.bought, stat.offered)))}%`}
                    <span className='ml-1.5 text-xs text-muted-foreground'>{`${String(stat.bought)} of ${String(stat.offered)}`}</span>
                </>
            )),
        key   : 'pickRate',
        label : 'Bought when offered',
        lenses: ['all', 'combat'],
    },
    {
        cell : (stat) => stat.avgBuyDay?.toFixed(1),
        key  : 'avgBuyDay',
        label: (
            <span className='inline-flex items-center gap-1.5'>
                <StatIcon
                    bare
                    className='size-3.5'
                    stat='day'
                />
                Avg day first bought
            </span>
        ),
        lenses: ['all', 'combat'],
        roomy : true,
    },
];

const Highlight = ({featured = false, label, onOpen, stat, value}: HighlightProps): JSX.Element => (
    <button
        className={cn(
            'group flex min-w-0 items-center gap-3.5 rounded-md p-3.5 text-left transition-colors outline-none lantern-card hover:border-[var(--border-strong)] hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring active:bg-accent',
            featured ? 'surface-featured' : 'surface'
        )}
        onClick={() => {
            onOpen(stat.item);
        }}
        onPointerMove={onLanternMove}
        type='button'
    >
        <span
            className='flex size-12 shrink-0 items-center justify-center rounded-md socket socket-aura'
            data-rarity={stat.rarity?.toLowerCase()}
        >
            <ItemIcon
                className='size-9 tactile-sprite group-hover:-translate-y-0.5 group-hover:scale-105'
                item={stat.item}
            />
        </span>
        <span className='min-w-0'>
            <span className='block truncate text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase'>{label}</span>
            <span className='mt-0.5 block truncate text-sm font-semibold tabular-nums'>
                {stat.name}
                <span className='mx-2 font-normal text-muted-foreground'>|</span>
                {value}
            </span>
        </span>
    </button>
);

const Highlights = ({min, onOpen, stats, total}: HighlightsProps): JSX.Element | null => {
    const fewest = min > 0 ? min : HIGHLIGHT_RUNS;
    const {damage, played, winning} = itemHighlights(stats, fewest);
    const rate = (stat: ItemStat): string => `${String(Math.round(percent(stat.wins, stat.runs)))}%`;
    if (!damage && !played && !winning) {
        return null;
    }
    return (
        <div className='grid grid-cols-3 gap-3'>
            {winning && (
                <Highlight
                    featured
                    label={`Best win rate (${String(fewest)}+)`}
                    onOpen={onOpen}
                    stat={winning}
                    value={`${rate(winning)} WR`}
                />
            )}
            {played && (
                <Highlight
                    label='Most played'
                    onOpen={onOpen}
                    stat={played}
                    value={total === null ? plural(played.runs, 'run') : `${String(played.runs)} / ${plural(total, 'run')}`}
                />
            )}
            {damage && (
                <Highlight
                    label='Highest damage done'
                    onOpen={onOpen}
                    stat={damage}
                    value={`${formatNumber(damage.avgDamage ?? 0)} Damage`}
                />
            )}
        </div>
    );
};

const ItemRow = ({all, columns, onOpen, stat}: ItemRowProps): JSX.Element => (
    <TableRow
        className='h-12 cursor-pointer tactile-row'
        onClick={() => {
            onOpen(stat.item);
        }}
    >
        <TableCell className='pl-4'>
            <span className='flex items-center gap-2.5'>
                <span
                    className='flex size-8 shrink-0 items-center justify-center rounded-lg socket'
                    data-rarity={stat.rarity?.toLowerCase()}
                >
                    <ItemIcon
                        className='size-6 tactile-sprite'
                        item={stat.item}
                    />
                </span>
                <button
                    aria-haspopup='dialog'
                    className='rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'
                    onClick={(event) => {
                        event.stopPropagation();
                        onOpen(stat.item);
                    }}
                    type='button'
                >
                    {stat.name}
                </button>
            </span>
        </TableCell>
        {columns.map((column) => (
            <TableCell
                className={cn('text-center tabular-nums', column.roomy && all && 'max-xl:hidden')}
                key={column.key}
            >
                {column.cell(stat) ?? <span className='text-muted-foreground/50'>-</span>}
            </TableCell>
        ))}
    </TableRow>
);

const useItemsView = (): {setView: (changes: ItemsView) => void; view: ItemsView} => {
    const navigate = useNavigate();
    return {
        setView: (changes): void => {
            void navigate({replace: true, resetScroll: false, search: (address) => ({...address, ...changes}), to: '.'});
        },
        view: useSearch({from: '/items'}),
    };
};

const ItemTable = ({onOpen, stats}: ItemTableProps): JSX.Element => {
    const {clear} = useFilters();
    const {setView, view: {lens = 'all', min = 0, name = ''}} = useItemsView();
    const [sort, setSort] = useState<Sort<ItemSortKey>>({descending: true, key: 'runs'});
    const columns = COLUMNS.filter((column) => column.lenses.includes(lens));
    // A lens that lacks the column sorted by falls back to its first one.
    const shownSort = sort.key === 'name' || columns.some((column) => column.key === sort.key) ? sort : {descending: true, key: columns[0].key};
    const query = name.trim().toLowerCase();
    const visible = sortItems(itemsInLens(stats, lens).filter((stat) => stat.runs >= min && stat.name.toLowerCase().includes(query)), shownSort);
    const onSort = (key: ItemSortKey): void => {
        setSort(nextSort(shownSort, key, key !== 'name'));
    };
    return (
        <>
            <Toolbar
                end={(
                    <Segmented
                        label='Columns'
                        onChange={(next) => {
                            setView({lens: next === 'all' ? undefined : next});
                        }}
                        options={LENSES}
                        tone='amber'
                        value={lens}
                    />
                )}
            >
                <SearchInput
                    label='Search items'
                    onChange={(next) => {
                        setView({name: next || undefined});
                    }}
                    value={name}
                />
                <MinRunsFilter
                    min={min}
                    onChange={(next) => {
                        setView({min: next});
                    }}
                />
            </Toolbar>
            <Toolbar end={<p className='text-xs text-muted-foreground tabular-nums'>{`Showing ${plural(visible.length, 'item')}`}</p>}>
                <RunFilters />
            </Toolbar>
            <div className='overflow-hidden rounded-md surface'>
                <Table>
                    <TableHeader>
                        <TableRow className='hover:bg-transparent'>
                            <SortHeader
                                className='pl-4'
                                column='name'
                                onSort={onSort}
                                sort={shownSort}
                            >
                                Item
                            </SortHeader>
                            {columns.map((column) => (
                                <SortHeader
                                    align='center'
                                    className={cn(column.roomy && lens === 'all' && 'max-xl:hidden')}
                                    column={column.key}
                                    key={column.key}
                                    onSort={onSort}
                                    sort={shownSort}
                                >
                                    {column.label}
                                </SortHeader>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {visible.map((stat) => (
                            <ItemRow
                                all={lens === 'all'}
                                columns={columns}
                                key={stat.item}
                                onOpen={onOpen}
                                stat={stat}
                            />
                        ))}
                    </TableBody>
                </Table>
                {visible.length === 0 && (
                    <div className='flex flex-col items-center gap-4 py-16 text-center'>
                        <p className='text-sm font-medium'>No items match these filters</p>
                        <Button
                            onClick={() => {
                                clear();
                                setView({min: undefined, name: undefined});
                            }}
                            variant='secondary'
                        >
                            Clear filters
                        </Button>
                    </div>
                )}
            </div>
        </>
    );
};

export const Items = (): JSX.Element => {
    const {filters} = useFilters();
    const stats = useItemStats(toRunFilter(filters));
    const runs = useRuns(toRunFilter(filters));
    const {setView, view} = useItemsView();
    const onOpen = (item: string | undefined): void => {
        setView({item});
    };

    if (stats.isPending) {
        return (
            <Page title='Items'>
                <Skeleton className='h-96 rounded-xl' />
            </Page>
        );
    }

    if (stats.isError) {
        return (
            <Page title='Items'>
                <ErrorState
                    message={stats.error.message}
                    onRetry={() => void stats.refetch()}
                />
            </Page>
        );
    }

    if (stats.data.length === 0 && !isFiltered(toRunFilter(filters))) {
        return (
            <Page title='Items'>
                <EmptyState
                    description='Once a run is on record, every item from its final build shows up here with its win rate.'
                    icon={Swords}
                    title='No items yet'
                />
            </Page>
        );
    }

    return (
        <Page title='Items'>
            <motion.div
                animate={{opacity: 1, y: 0}}
                className='flex flex-col gap-3'
                initial={{opacity: 0, y: 6}}
                transition={PAGE_ENTER}
            >
                <Highlights
                    min={view.min ?? 0}
                    onOpen={onOpen}
                    stats={stats.data}
                    total={runs.data ? runs.data.filter((run) => run.complete).length : null}
                />
                <ItemTable
                    onOpen={onOpen}
                    stats={stats.data}
                />
            </motion.div>
            <Inspector
                item={view.item}
                onChange={onOpen}
                stats={stats.data}
            />
        </Page>
    );
};
