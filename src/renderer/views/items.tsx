import type {JSX} from 'react';

import {ArrowDown, ArrowUp, ArrowUpDown, Search, Swords} from 'lucide-react';
import {useState} from 'react';

import type {Stat} from '@/lib/symbols';

import {ItemIcon} from '@/components/item-icon';
import {ModeSelect} from '@/components/mode-select';
import {Page} from '@/components/page';
import {StatLabel} from '@/components/stat-icon';
import {EmptyState, ErrorState} from '@/components/state';
import {BlurFade} from '@/components/ui/blur-fade';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Skeleton} from '@/components/ui/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {WinRate} from '@/components/win-rate';
import {formatNumber, percent} from '@/lib/format';
import {ALL_MODES, toFilter, useItemStats} from '@/lib/queries';

import type {ItemStat} from '../../shared/types';

interface Column {
    key  : SortKey;
    label: string;
    // The game's symbol for what the column counts, shown ahead of the label.
    stat?: Stat;
}

interface ItemRowProps {
    stat: ItemStat;
}

interface Sort {
    descending: boolean;
    key       : SortKey;
}

interface SortHeaderProps {
    column: Column;
    onSort: (key: SortKey) => void;
    sort  : Sort;
}

type SortKey = 'avgBuyDay' | 'avgDamage' | 'avgStars' | 'avgTriggers' | 'avgTrophies' | 'name' | 'pickRate' | 'runs' | 'winRate';

const ANY_RUNS = '0';

const MIN_RUN_OPTIONS = [ANY_RUNS, '2', '3', '5'];

const SUBTITLE = 'Results for items in your final tower, plus what they did in fights and the shop on runs recorded live.';

// The last four come from live recordings only.
const COLUMNS: Column[] = [
    {key: 'name', label: 'Item'},
    {key: 'runs', label: 'Runs'},
    {key: 'winRate', label: 'Win rate'},
    {key: 'avgTrophies', label: 'Avg trophies'},
    {key: 'avgStars', label: 'Avg stars'},
    {key: 'avgDamage', label: '/ fight', stat: 'damage'},
    {key: 'avgTriggers', label: 'Triggers / fight'},
    {key: 'pickRate', label: 'Bought when offered'},
    {key: 'avgBuyDay', label: 'Avg day bought'},
];

const sortValue = (stat: ItemStat, key: SortKey): number | string => {
    if (key === 'winRate') {
        return percent(stat.wins, stat.runs);
    }
    if (key === 'pickRate') {
        return stat.offered === 0 ? -1 : percent(stat.bought, stat.offered);
    }
    // Items with no figure sort below every item that has one.
    return stat[key] ?? -1;
};

const compare = (a: ItemStat, b: ItemStat, sort: Sort): number => {
    const left = sortValue(a, sort.key);
    const right = sortValue(b, sort.key);
    const order = typeof left === 'string' ? left.localeCompare(String(right)) : left - Number(right);
    return sort.descending ? -order : order;
};

const SortHeader = ({column, onSort, sort}: SortHeaderProps): JSX.Element => {
    const active = sort.key === column.key;
    const Icon = active ? (sort.descending ? ArrowDown : ArrowUp) : ArrowUpDown;
    return (
        <TableHead
            aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'}
            className='whitespace-normal'
        >
            <Button
                className='-ml-2 h-auto min-h-8 px-2 py-1 text-left leading-tight whitespace-normal'
                onClick={() => {
                    onSort(column.key);
                }}
                size='sm'
                variant='ghost'
            >
                {column.stat ? <StatLabel stat={column.stat}>{column.label}</StatLabel> : column.label}
                <Icon className={active ? 'size-3 text-primary' : 'size-3 text-muted-foreground'} />
            </Button>
        </TableHead>
    );
};

const ItemRow = ({stat}: ItemRowProps): JSX.Element => (
    <TableRow>
        <TableCell className='font-medium'>
            <span className='inline-flex items-center gap-2 align-middle'>
                <ItemIcon
                    className='size-6'
                    item={stat.item}
                />
                {stat.name}
            </span>
            {stat.pouchRuns > 0 && (
                <span className='ml-2 text-xs font-normal text-muted-foreground'>
                    {`+${String(stat.pouchRuns)} in pouch`}
                </span>
            )}
        </TableCell>
        <TableCell className='tabular-nums'>{stat.runs}</TableCell>
        <TableCell>
            {stat.runs > 0 && (
                <WinRate
                    runs={stat.runs}
                    wins={stat.wins}
                />
            )}
        </TableCell>
        <TableCell className='tabular-nums'>{stat.runs > 0 ? stat.avgTrophies.toFixed(1) : '-'}</TableCell>
        <TableCell className='tabular-nums'>{stat.runs > 0 ? stat.avgStars.toFixed(1) : '-'}</TableCell>
        <TableCell className='tabular-nums'>{stat.avgDamage === null ? '-' : formatNumber(stat.avgDamage)}</TableCell>
        <TableCell className='tabular-nums'>{stat.avgTriggers === null ? '-' : stat.avgTriggers.toFixed(1)}</TableCell>
        <TableCell className='tabular-nums'>
            {stat.offered === 0
                ? '-'
                : (
                    <>
                        {`${String(Math.round(percent(stat.bought, stat.offered)))}%`}
                        <span className='ml-2 text-muted-foreground'>{`${String(stat.bought)} of ${String(stat.offered)}`}</span>
                    </>
                )}
        </TableCell>
        <TableCell className='tabular-nums'>{stat.avgBuyDay === null ? '-' : stat.avgBuyDay.toFixed(1)}</TableCell>
    </TableRow>
);

export const Items = (): JSX.Element => {
    const [mode, setMode] = useState(ALL_MODES);
    const stats = useItemStats(toFilter(mode));
    const [search, setSearch] = useState('');
    const [minRuns, setMinRuns] = useState(ANY_RUNS);
    const [sort, setSort] = useState<Sort>({descending: true, key: 'runs'});

    const onSort = (key: SortKey): void => {
        setSort((current) => ({descending: current.key === key ? !current.descending : key !== 'name', key}));
    };

    const clearFilters = (): void => {
        setSearch('');
        setMinRuns(ANY_RUNS);
        setMode(ALL_MODES);
    };

    if (stats.isPending) {
        return (
            <Page
                subtitle='Loading item results'
                title='Items'
            >
                <Skeleton className='h-96 rounded-xl' />
            </Page>
        );
    }

    if (stats.isError) {
        return (
            <Page
                subtitle={SUBTITLE}
                title='Items'
            >
                <ErrorState
                    message={stats.error.message}
                    onRetry={() => void stats.refetch()}
                />
            </Page>
        );
    }

    if (stats.data.length === 0 && mode === ALL_MODES) {
        return (
            <Page
                subtitle={SUBTITLE}
                title='Items'
            >
                <EmptyState
                    description='Once a run is on record, every item from its final build shows up here with its win rate.'
                    icon={Swords}
                    title='No items yet'
                />
            </Page>
        );
    }

    const query = search.trim().toLowerCase();
    const visible = stats.data
        .filter((stat) => stat.runs >= Number(minRuns))
        .filter((stat) => stat.name.toLowerCase().includes(query))
        .sort((a, b) => compare(a, b, sort));

    return (
        <Page
            actions={(
                <div className='flex items-center gap-2'>
                    <div className='relative'>
                        <Search className='pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground' />
                        <Input
                            aria-label='Search items'
                            className='w-56 pl-8'
                            onChange={(event) => {
                                setSearch(event.target.value);
                            }}
                            placeholder='Search items'
                            value={search}
                        />
                    </div>
                    <ModeSelect
                        onChange={setMode}
                        value={mode}
                    />
                    <Select
                        onValueChange={setMinRuns}
                        value={minRuns}
                    >
                        <SelectTrigger
                            aria-label='Minimum runs'
                            className='w-48'
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {MIN_RUN_OPTIONS.map((option) => (
                                <SelectItem
                                    key={option}
                                    value={option}
                                >
                                    {option === ANY_RUNS ? 'Any number of runs' : `${option}+ runs`}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            subtitle={SUBTITLE}
            title='Items'
        >
            <BlurFade duration={0.25}>
                <div className='rounded-xl bg-card p-2'>
                    <Table>
                        <TableHeader>
                            <TableRow className='hover:bg-transparent'>
                                {COLUMNS.map((column) => (
                                    <SortHeader
                                        column={column}
                                        key={column.key}
                                        onSort={onSort}
                                        sort={sort}
                                    />
                                ))}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {visible.map((stat) => (
                                <ItemRow
                                    key={stat.item}
                                    stat={stat}
                                />
                            ))}
                        </TableBody>
                    </Table>
                    {visible.length === 0 && (
                        <div className='flex flex-col items-center gap-4 py-16 text-center'>
                            <p className='text-sm text-muted-foreground'>No items match these filters.</p>
                            <Button
                                onClick={clearFilters}
                                variant='secondary'
                            >
                                Clear filters
                            </Button>
                        </div>
                    )}
                </div>
            </BlurFade>
        </Page>
    );
};
