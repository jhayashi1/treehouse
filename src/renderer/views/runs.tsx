import type {JSX} from 'react';

import {Link, useNavigate} from '@tanstack/react-router';
import {History, Star, Trash2} from 'lucide-react';
import {useState} from 'react';

import type {ResultFilter, SourceFilter} from '@/lib/filters';

import {BuildStrip} from '@/components/build-strip';
import {Page} from '@/components/page';
import {PerkIcon} from '@/components/perk-icon';
import {Pill} from '@/components/pill';
import {ResultBadge} from '@/components/result-badge';
import {RunFilters} from '@/components/run-filters';
import {SearchInput} from '@/components/search-input';
import {Segmented} from '@/components/segmented';
import {StatIcon} from '@/components/stat-icon';
import {StatTile} from '@/components/stat-tile';
import {EmptyState, ErrorState} from '@/components/state';
import {Toolbar} from '@/components/toolbar';
import {BlurFade} from '@/components/ui/blur-fade';
import {Button} from '@/components/ui/button';
import {NumberTicker} from '@/components/ui/number-ticker';
import {Skeleton} from '@/components/ui/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {isFiltered, keepFilters, toRunFilter, useFilters} from '@/lib/filters';
import {formatDate, formatTime, MODE_LABELS, percent, plural, RESULT_LABELS, runResult, winRateColor} from '@/lib/format';
import {useLive, useLiveRunId} from '@/lib/live';
import {useRuns, useStatus} from '@/lib/queries';
import {matchRuns, runTotals} from '@/lib/runs';
import {cn} from '@/lib/utils';

import type {RunSummary} from '../../shared/types';

import {WIN_TROPHIES} from '../../shared/types';

type Choice<Value extends string> = 'all' | Value;

interface FormProps {
    form: ('loss' | 'win')[];
}

interface RunRowProps {
    isLive: boolean;
    run   : RunSummary;
}

interface RunsProps {
    runs: RunSummary[];
}

const PLAYER = 1;

const FULL_LIVES = 10;

const RESULTS: {label: string; value: Choice<ResultFilter>}[] = [
    {label: 'All results', value: 'all'},
    {label: 'Wins', value: 'win'},
    {label: 'Losses', value: 'loss'},
];

const SOURCES: {label: string; value: Choice<SourceFilter>}[] = [
    {label: 'All sources', value: 'all'},
    {label: 'Recorded live', value: 'live'},
    {label: 'Save file only', value: 'save'},
];

const RecentForm = ({form}: FormProps): JSX.Element => (
    <div className='flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-xs well'>
        <span className='text-muted-foreground'>{`Last ${String(form.length)}, newest first`}</span>
        <ol className='flex items-center gap-1'>
            {form.map((result, index) => (
                <li
                    className={cn(
                        'flex size-4.5 items-center justify-center rounded-[3px] border text-[0.625rem] font-bold',
                        result === 'win' ? 'border-success/35 bg-success/16 text-success' : 'border-destructive/35 bg-destructive/16 text-destructive'
                    )}
                    key={`:${String(index)}`}
                >
                    <span aria-hidden>{RESULT_LABELS[result].charAt(0)}</span>
                    <span className='sr-only'>{RESULT_LABELS[result]}</span>
                </li>
            ))}
        </ol>
    </div>
);

const Totals = ({runs}: RunsProps): JSX.Element => {
    const liveRunId = useLiveRunId();
    const {finished, flawless, trophies, wins} = runTotals(runs);
    const winRate = Math.round(percent(wins, finished));
    const open = runs.length - finished;
    const recording = runs.some((run) => run.id === liveRunId);
    return (
        <div className='grid grid-cols-4 gap-3'>
            <StatTile
                glow
                hint={open === 0 ? undefined : `+${String(open)} ${recording ? 'being recorded now' : 'left unfinished'}`}
                label='Finished runs'
                value={<NumberTicker value={finished} />}
            />
            <StatTile
                accent={finished === 0 ? undefined : winRateColor(winRate)}
                glow
                hint={`${String(wins)} of ${String(finished)} won`}
                label='Win rate'
                progress={winRate}
                value={finished === 0
                    ? '-'
                    : (
                        <>
                            <NumberTicker value={winRate} />
                            %
                        </>
                    )}
            />
            <StatTile
                accent='var(--gold)'
                glow
                icon={<StatIcon stat='trophies' />}
                label='Average trophies'
                value={(
                    <NumberTicker
                        decimalPlaces={1}
                        value={trophies}
                    />
                )}
            />
            <StatTile
                glow
                icon={<StatIcon stat='lives' />}
                label='Flawless wins'
                value={<NumberTicker value={flawless} />}
            />
        </div>
    );
};

const RunsToolbar = ({runs}: RunsProps): JSX.Element => {
    const {filters, setFilters} = useFilters();
    return (
        <>
            <Toolbar
                end={(
                    <p className='text-xs text-muted-foreground tabular-nums'>
                        {`Showing ${String(matchRuns(runs, filters).length)} of ${plural(runs.length, 'run')}`}
                    </p>
                )}
            >
                <Segmented
                    label='Result'
                    onChange={(result) => {
                        setFilters({result: result === 'all' ? undefined : result});
                    }}
                    options={RESULTS}
                    value={filters.result ?? 'all'}
                />
                <Segmented
                    label='Source'
                    onChange={(source) => {
                        setFilters({source: source === 'all' ? undefined : source});
                    }}
                    options={SOURCES}
                    value={filters.source ?? 'all'}
                />
            </Toolbar>
            <Toolbar>
                <SearchInput
                    label='Search items and perks'
                    onChange={(search) => {
                        setFilters({search: search || undefined});
                    }}
                    value={filters.search ?? ''}
                />
                <RunFilters withOwn />
            </Toolbar>
        </>
    );
};

// The game adds the final build when the run is over, so until then the tower comes from
// the running game.
const LiveBuild = (): JSX.Element => {
    const live = useLive();
    return <BuildStrip items={(live?.sample?.items ?? []).filter((item) => item.team === PLAYER)} />;
};

const SourceBadge = ({run}: {run: RunSummary}): JSX.Element => (
    <Pill tone={run.source === 'save' ? 'muted' : 'azure'}>{run.source === 'save' ? 'Build only' : 'Full log'}</Pill>
);

const RunRow = ({isLive, run}: RunRowProps): JSX.Element => {
    const navigate = useNavigate();
    const link = {params: {runId: String(run.id)}, search: keepFilters, to: '/runs/$runId'} as const;
    const [confirming, setConfirming] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const onDelete = async (): Promise<void> => {
        setDeleting(true);
        try {
            await window.api.deleteRun(run.id);
        } finally {
            setDeleting(false);
            setConfirming(false);
        }
    };
    const flawless = run.trophies === WIN_TROPHIES && run.lives === FULL_LIVES;
    return (
        <TableRow
            className={cn('group h-13 cursor-pointer has-[a:focus-visible]:bg-muted/50', flawless && 'flawless-row')}
            onClick={(event) => {
                // The link and delete controls handle their own clicks, and the build is there to be looked at.
                if (!(event.target as Element).closest('a, button, ul')) {
                    void navigate(link);
                }
            }}
        >
            <TableCell className='pl-4'>
                <span className='flex items-center gap-1.5'>
                    <Link
                        className='rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'
                        {...link}
                    >
                        {formatDate(run.playedOn)}
                    </Link>
                    {run.favourite && (
                        <Star
                            aria-label='Favourite'
                            className='size-3 fill-gold text-gold'
                        />
                    )}
                </span>
                {run.startedAt !== null && <span className='block text-xs text-muted-foreground'>{formatTime(run.startedAt)}</span>}
            </TableCell>
            <TableCell>
                {isLive
                    ? (
                        <Pill
                            dot='pulse'
                            tone='amber'
                        >
                            Live
                        </Pill>
                    )
                    : <ResultBadge result={runResult(run)} />}
            </TableCell>
            <TableCell className={cn('text-right font-semibold tabular-nums', run.trophies === WIN_TROPHIES && 'text-gold')}>
                <span className='inline-flex items-center justify-end gap-1'>
                    {run.trophies !== null && (
                        <StatIcon
                            bare
                            className={cn('size-3.5', run.trophies !== WIN_TROPHIES && 'opacity-65')}
                            stat='trophies'
                        />
                    )}
                    {`${String(run.trophies ?? '-')}/${String(WIN_TROPHIES)}`}
                </span>
            </TableCell>
            <TableCell className={cn('text-right font-semibold tabular-nums', run.lives === FULL_LIVES && 'text-success', run.lives === 0 && 'text-destructive')}>
                <span className='inline-flex items-center justify-end gap-1'>
                    {run.lives !== null && (
                        <StatIcon
                            bare
                            className={cn('size-3.5', run.lives === 0 && 'opacity-45 grayscale')}
                            stat='lives'
                        />
                    )}
                    {run.lives === null ? '-' : `${String(run.lives)}/${String(FULL_LIVES)}`}
                </span>
            </TableCell>
            <TableCell className='text-right text-muted-foreground tabular-nums'>
                <span className='inline-flex items-center justify-end gap-1'>
                    {run.finalDay !== null && (
                        <StatIcon
                            bare
                            className='size-3.5 opacity-80'
                            stat='day'
                        />
                    )}
                    {run.finalDay ?? '-'}
                </span>
            </TableCell>
            <TableCell>
                <span className='flex gap-x-2 gap-y-0.5 max-xl:flex-col xl:items-center'>
                    {run.mode !== 'unknown' && MODE_LABELS[run.mode]}
                    <SourceBadge run={run} />
                </span>
            </TableCell>
            <TableCell className='text-muted-foreground'>
                {run.perk
                    ? (
                        <PerkIcon
                            name={run.perk.name}
                            perk={run.perk.key}
                        />
                    )
                    : '-'}
            </TableCell>
            <TableCell className='relative pr-4'>
                {isLive && run.items.length === 0 ? <LiveBuild /> : <BuildStrip items={run.items} />}
                {!isLive && (confirming
                    ? (
                        <span className='absolute top-1/2 right-3 inline-flex -translate-y-1/2 items-center gap-1 rounded-md bg-card/95 p-1 shadow-sm'>
                            <Button
                                disabled={deleting}
                                onClick={() => void onDelete()}
                                size='xs'
                                variant='destructive'
                            >
                                Delete
                            </Button>
                            <Button
                                disabled={deleting}
                                onClick={() => {
                                    setConfirming(false);
                                }}
                                size='xs'
                                variant='secondary'
                            >
                                Cancel
                            </Button>
                        </span>
                    )
                    : (
                        <Button
                            aria-label={`Delete run from ${formatDate(run.playedOn)}`}
                            className='absolute top-1/2 right-3 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100'
                            onClick={() => {
                                setConfirming(true);
                            }}
                            size='icon-xs'
                            variant='ghost'
                        >
                            <Trash2 />
                        </Button>
                    ))}
            </TableCell>
        </TableRow>
    );
};

const RunTable = ({runs}: RunsProps): JSX.Element => {
    const {clear, filters} = useFilters();
    const liveRunId = useLiveRunId();
    const visible = matchRuns(runs, filters);
    return (
        <div className='overflow-hidden rounded-md surface'>
            <Table>
                <TableHeader>
                    <TableRow className='hover:bg-transparent'>
                        <TableHead className='pl-4'>Played</TableHead>
                        <TableHead>Result</TableHead>
                        <TableHead className='text-right'>
                            <span className='inline-flex items-center justify-end gap-1.5'>
                                <StatIcon
                                    bare
                                    className='size-3.5'
                                    stat='trophies'
                                />
                                Trophies
                            </span>
                        </TableHead>
                        <TableHead className='text-right'>
                            <span className='inline-flex items-center justify-end gap-1.5'>
                                <StatIcon
                                    bare
                                    className='size-3.5'
                                    stat='lives'
                                />
                                Lives
                            </span>
                        </TableHead>
                        <TableHead className='text-right'>
                            <span className='inline-flex items-center justify-end gap-1.5'>
                                <StatIcon
                                    bare
                                    className='size-3.5'
                                    stat='day'
                                />
                                Day
                            </span>
                        </TableHead>
                        <TableHead>Mode</TableHead>
                        <TableHead>Perk</TableHead>
                        <TableHead className='pr-4'>Final tower</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {visible.map((run) => (
                        <RunRow
                            isLive={run.id === liveRunId}
                            key={run.id}
                            run={run}
                        />
                    ))}
                </TableBody>
            </Table>
            {visible.length === 0 && (
                <div className='flex flex-col items-center gap-4 py-16 text-center'>
                    <div>
                        <p className='text-sm font-medium'>No runs match these filters</p>
                        <p className='mt-1 max-w-[60ch] text-xs text-balance text-muted-foreground'>
                            The mode and the packs are only known for runs recorded while the tracker was open.
                        </p>
                    </div>
                    <Button
                        onClick={clear}
                        variant='secondary'
                    >
                        Clear filters
                    </Button>
                </div>
            )}
        </div>
    );
};

const RunsSkeleton = (): JSX.Element => (
    <div className='flex flex-col gap-5'>
        <div className='grid grid-cols-4 gap-3'>
            {['runs', 'win-rate', 'trophies', 'flawless'].map((tile) => (
                <Skeleton
                    className='h-28 rounded-xl'
                    key={tile}
                />
            ))}
        </div>
        <Skeleton className='h-96 rounded-xl' />
    </div>
);

const countRuns = (runs: RunSummary[]): string => {
    const {finished} = runTotals(runs);
    const open = runs.length - finished;
    return `${plural(finished, 'finished run')}${open === 0 ? '' : ` and ${String(open)} unfinished`}, newest first. Open one for its gold, fights and purchases.`;
};

export const Runs = (): JSX.Element => {
    const {filters} = useFilters();
    const runs = useRuns(toRunFilter(filters));
    const {data: status} = useStatus();

    if (runs.isPending) {
        return (
            <Page
                subtitle='Loading your run history'
                title='Runs'
            >
                <RunsSkeleton />
            </Page>
        );
    }

    if (runs.isError) {
        return (
            <Page
                subtitle='Your run history'
                title='Runs'
            >
                <ErrorState
                    message={runs.error.message}
                    onRetry={() => void runs.refetch()}
                />
            </Page>
        );
    }

    if (runs.data.length === 0 && !isFiltered(filters)) {
        return (
            <Page
                subtitle='Your run history'
                title='Runs'
            >
                <EmptyState
                    description={status?.saveFound
                        ? 'Finish a run in Oaken Tower and it will appear here, with its final build and result.'
                        : `No save file was found at ${status?.savePath ?? 'the usual location'}. Play Oaken Tower once and your runs will appear here.`}
                    icon={History}
                    title='No runs yet'
                />
            </Page>
        );
    }

    const {form} = runTotals(runs.data);
    return (
        <Page
            actions={form.length > 0 && <RecentForm form={form} />}
            subtitle={countRuns(runs.data)}
            title='Runs'
        >
            <BlurFade
                className='flex flex-col gap-5'
                duration={0.25}
            >
                <Totals runs={runs.data} />
                <div className='flex flex-col gap-3'>
                    <RunsToolbar runs={runs.data} />
                    <RunTable runs={runs.data} />
                </div>
            </BlurFade>
        </Page>
    );
};
