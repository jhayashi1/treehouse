import type {JSX, ReactNode} from 'react';

import {Link, useNavigate, useSearch} from '@tanstack/react-router';
import {ArrowRight, Lightbulb} from 'lucide-react';
import {motion} from 'motion/react';
import {useState} from 'react';

import type {Filters} from '@/lib/filters';
import type {GroupKind, GroupSortKey} from '@/lib/insights';
import type {Sort} from '@/lib/sort';

import {EncounterName} from '@/components/encounter-chip';
import {PackBadge} from '@/components/pack-badge';
import {Page} from '@/components/page';
import {PerkLabel} from '@/components/perk-icon';
import {RunFilters} from '@/components/run-filters';
import {SortHeader} from '@/components/sort-header';
import {StatIcon} from '@/components/stat-icon';
import {StatTile} from '@/components/stat-tile';
import {EmptyState, ErrorState} from '@/components/state';
import {Toolbar} from '@/components/toolbar';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {WinRate} from '@/components/win-rate';
import {isFiltered, keepFilters, toRunFilter, useFilters} from '@/lib/filters';
import {percent, plural, winRateColor} from '@/lib/format';
import {groupHighlights, sortGroups} from '@/lib/insights';
import {useInsights} from '@/lib/queries';
import {nextSort} from '@/lib/sort';
import {cn} from '@/lib/utils';

import type {EncounterInfo, GroupStat} from '../../shared/types';

import {WIN_TROPHIES} from '../../shared/types';

interface GroupsProps<Row extends GroupStat> {
    empty  : string;
    // The filter that leaves only the runs behind a row.
    filter : (key: string) => Filters;
    heading: string;
    // What stands in the first cell of a row.
    name   : (row: Row) => ReactNode;
    rows   : Row[];
}

interface HighlightsProps<Row extends GroupStat> {
    name: (row: Row) => ReactNode;
    rows: Row[];
}

const NO_RECORD = 'Needs two runs with the same one';
const PAGE_ENTER = {duration: 0.22, ease: [0.22, 1, 0.36, 1]} as const;
const TAB_SPRING = {damping: 34, stiffness: 500, type: 'spring'} as const;

const Highlights = <Row extends GroupStat>({name, rows}: HighlightsProps<Row>): JSX.Element => {
    const {played, trophies, winning} = groupHighlights(rows);
    const rate = winning ? Math.round(percent(winning.wins, winning.runs)) : 0;
    return (
        <div className='grid grid-cols-3 gap-3'>
            <StatTile
                accent={winning ? winRateColor(rate) : undefined}
                hint={winning ? `Won ${String(winning.wins)} of ${plural(winning.runs, 'run')}, ${String(rate)}%` : NO_RECORD}
                label='Best win rate'
                value={winning ? name(winning) : '-'}
            />
            <StatTile
                hint={played ? `${plural(played.runs, 'run')}, ${played.avgTrophies.toFixed(1)} trophies on average` : undefined}
                label='Most played'
                value={played ? name(played) : '-'}
            />
            <StatTile
                hint={trophies ? `${trophies.avgTrophies.toFixed(1)} on average over ${plural(trophies.runs, 'run')}` : NO_RECORD}
                icon={<StatIcon stat='trophies' />}
                label='Most trophies'
                value={trophies ? name(trophies) : '-'}
            />
        </div>
    );
};

const Groups = <Row extends GroupStat>({empty, filter, heading, name, rows}: GroupsProps<Row>): JSX.Element => {
    const [sort, setSort] = useState<Sort<GroupSortKey>>({descending: true, key: 'winRate'});
    const onSort = (key: GroupSortKey): void => {
        setSort((current) => nextSort(current, key, key !== 'name'));
    };
    if (rows.length === 0) {
        return <p className='rounded-md p-6 text-sm text-muted-foreground surface'>{empty}</p>;
    }
    return (
        <div className='flex flex-col gap-3'>
            <Highlights
                name={name}
                rows={rows}
            />
            <div className='overflow-hidden rounded-md surface'>
                <Table>
                    <TableHeader>
                        <TableRow className='hover:bg-transparent'>
                            <SortHeader
                                className='pl-4'
                                column='name'
                                onSort={onSort}
                                sort={sort}
                            >
                                {heading}
                            </SortHeader>
                            <SortHeader
                                align='center'
                                column='runs'
                                onSort={onSort}
                                sort={sort}
                            >
                                Runs
                            </SortHeader>
                            <SortHeader
                                align='center'
                                column='wins'
                                onSort={onSort}
                                sort={sort}
                            >
                                Wins
                            </SortHeader>
                            <SortHeader
                                align='center'
                                column='losses'
                                onSort={onSort}
                                sort={sort}
                            >
                                Losses
                            </SortHeader>
                            <SortHeader
                                align='center'
                                column='winRate'
                                onSort={onSort}
                                sort={sort}
                            >
                                Win rate
                            </SortHeader>
                            <SortHeader
                                align='center'
                                column='avgTrophies'
                                onSort={onSort}
                                sort={sort}
                            >
                                <span className='inline-flex items-center gap-1.5'>
                                    <StatIcon
                                        bare
                                        className='size-3.5'
                                        stat='trophies'
                                    />
                                    Avg trophies
                                </span>
                            </SortHeader>
                            <TableHead className='pr-4'><span className='sr-only'>Its runs</span></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sortGroups(rows, sort).map((row) => (
                            <TableRow
                                className='h-13 tactile-row'
                                key={row.key}
                            >
                                <TableCell className='pl-4 font-medium'>{name(row)}</TableCell>
                                <TableCell className='text-center tabular-nums'>{row.runs}</TableCell>
                                <TableCell className='text-center text-success tabular-nums'>{row.wins}</TableCell>
                                <TableCell className='text-center text-destructive tabular-nums'>{row.runs - row.wins}</TableCell>
                                <TableCell>
                                    <WinRate
                                        bar={false}
                                        className='mx-auto'
                                        runs={row.runs}
                                        wins={row.wins}
                                    />
                                </TableCell>
                                <TableCell className={cn('text-center font-semibold tabular-nums', row.avgTrophies >= WIN_TROPHIES && 'text-gold')}>
                                    <span className='inline-flex items-center justify-center gap-1'>
                                        <StatIcon
                                            bare
                                            className={cn('size-3.5', row.avgTrophies < WIN_TROPHIES && 'opacity-65')}
                                            stat='trophies'
                                        />
                                        {row.avgTrophies.toFixed(1)}
                                    </span>
                                </TableCell>
                                <TableCell className='pr-4 text-right'>
                                    <Button
                                        asChild
                                        size='sm'
                                        variant='secondary'
                                    >
                                        <Link
                                            aria-label={`See the runs with ${row.name}`}
                                            search={(address) => ({...keepFilters(address), ...filter(row.key)})}
                                            to='/runs'
                                        >
                                            See runs
                                            <ArrowRight />
                                        </Link>
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
};

export const Insights = (): JSX.Element => {
    const {filters} = useFilters();
    const insights = useInsights(toRunFilter(filters));
    const {tab = 'perks'} = useSearch({from: '/insights'});
    const navigate = useNavigate();

    if (insights.isPending) {
        return (
            <Page title='Insights'>
                <Skeleton className='h-96 rounded-xl' />
            </Page>
        );
    }

    if (insights.isError) {
        return (
            <Page title='Insights'>
                <ErrorState
                    message={insights.error.message}
                    onRetry={() => void insights.refetch()}
                />
            </Page>
        );
    }

    const {encounters, packs, perks} = insights.data;
    if (!isFiltered(toRunFilter(filters)) && perks.length + packs.length + encounters.length === 0) {
        return (
            <Page title='Insights'>
                <EmptyState
                    description='Once a finished run is on record, this page compares your results by the perk you took, the packs in play and the encounters you chose.'
                    icon={Lightbulb}
                    title='Nothing to compare yet'
                />
            </Page>
        );
    }

    const tabs: {count: number; kind: GroupKind; label: string}[] = [
        {count: perks.length, kind: 'perks', label: 'Perks'},
        {count: packs.length, kind: 'packs', label: 'Packs'},
        {count: encounters.length, kind: 'encounters', label: 'Encounters'},
    ];
    return (
        <Page title='Insights'>
            <motion.div
                animate={{opacity: 1, y: 0}}
                initial={{opacity: 0, y: 6}}
                transition={PAGE_ENTER}
            >
                <Tabs
                    className='gap-3'
                    onValueChange={(next) => {
                        const chosen = tabs.find(({kind}) => kind === next)?.kind;
                        void navigate({replace: true, search: (address) => ({...address, tab: chosen === 'perks' ? undefined : chosen}), to: '.'});
                    }}
                    value={tab}
                >
                    <Toolbar
                        end={(
                            <TabsList className='h-9! gap-1 well'>
                                {tabs.map(({count, kind, label}) => {
                                    const active = tab === kind;
                                    return (
                                        <TabsTrigger
                                            className='relative bg-transparent! px-2.5 text-xs data-active:border-transparent! data-active:bg-transparent! data-active:text-primary-foreground! data-active:shadow-none!'
                                            key={kind}
                                            value={kind}
                                        >
                                            {active && (
                                                <motion.span
                                                    aria-hidden
                                                    className='pointer-events-none absolute inset-0 rounded-md border border-primary/40 bg-primary shadow-[0_1px_4px_oklch(0_0_0/30%)]'
                                                    layoutId='insights-active-tab'
                                                    transition={TAB_SPRING}
                                                />
                                            )}
                                            <span className='relative z-10'>{`${label} (${String(count)})`}</span>
                                        </TabsTrigger>
                                    );
                                })}
                            </TabsList>
                        )}
                    >
                        <RunFilters />
                    </Toolbar>
                    <TabsContent value='perks'>
                        <Groups
                            empty='No finished runs with a known perk match these filters.'
                            filter={(perk) => ({perk})}
                            heading='Perk'
                            name={(row) => (
                                <PerkLabel
                                    name={row.name}
                                    perk={row.key}
                                />
                            )}
                            rows={perks}
                        />
                    </TabsContent>
                    <TabsContent value='packs'>
                        <Groups
                            empty='Packs are only known for runs recorded while the tracker was open. None match these filters yet.'
                            filter={(pack) => ({pack})}
                            heading='Pack'
                            name={(row) => (
                                <PackBadge
                                    name={row.name}
                                    pack={row.key}
                                />
                            )}
                            rows={packs}
                        />
                    </TabsContent>
                    <TabsContent value='encounters'>
                        <Groups
                            empty="Encounters come from the game's own record of a finished run. None match these filters yet."
                            filter={(encounter) => ({encounter})}
                            heading='Encounter'
                            name={(row: EncounterInfo & GroupStat) => <EncounterName skill={row} />}
                            rows={encounters}
                        />
                    </TabsContent>
                </Tabs>
            </motion.div>
        </Page>
    );
};
