import type {JSX} from 'react';

import {Link, useNavigate} from '@tanstack/react-router';
import {History, Star} from 'lucide-react';
import {useState} from 'react';

import {ItemChip, PouchChip} from '@/components/item-chip';
import {ModeSelect} from '@/components/mode-select';
import {Page} from '@/components/page';
import {PerkIcon} from '@/components/perk-icon';
import {ResultBadge} from '@/components/result-badge';
import {StatIcon} from '@/components/stat-icon';
import {StatTile} from '@/components/stat-tile';
import {EmptyState, ErrorState} from '@/components/state';
import {BlurFade} from '@/components/ui/blur-fade';
import {Button} from '@/components/ui/button';
import {NumberTicker} from '@/components/ui/number-ticker';
import {Skeleton} from '@/components/ui/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {formatDate, isWin, MODE_LABELS, percent, runResult, winRateColor} from '@/lib/format';
import {useRuns, useStatus} from '@/lib/queries';

import type {RunMode, RunSummary} from '../../shared/types';

interface RunRowProps {
    run: RunSummary;
}

interface RunsProps {
    runs: RunSummary[];
}

const FULL_LIVES = 10;

const RunTotals = ({runs}: RunsProps): JSX.Element => {
    const finished = runs.filter((run) => run.complete);
    const wins = finished.filter(isWin);
    const trophies = finished.reduce((sum, run) => sum + (run.trophies ?? 0), 0);
    const winRate = Math.round(percent(wins.length, finished.length));
    const flawless = wins.filter((run) => run.lives === FULL_LIVES);
    return (
        <div className='grid grid-cols-4 gap-4'>
            <StatTile
                glow
                hint='Finished runs on record'
                label='Runs'
                value={<NumberTicker value={finished.length} />}
            />
            <StatTile
                accent={winRateColor(winRate)}
                glow
                hint={`${String(wins.length)} of ${String(finished.length)} reached 10 trophies`}
                label='Win rate'
                progress={winRate}
                value={(
                    <>
                        <NumberTicker value={winRate} />
                        %
                    </>
                )}
            />
            <StatTile
                glow
                hint='Out of 10 per run'
                label='Average trophies'
                value={(
                    <NumberTicker
                        decimalPlaces={1}
                        value={finished.length === 0 ? 0 : trophies / finished.length}
                    />
                )}
            />
            <StatTile
                glow
                hint='Wins without losing a life'
                label='Flawless wins'
                value={<NumberTicker value={flawless.length} />}
            />
        </div>
    );
};

const RunRow = ({run}: RunRowProps): JSX.Element => {
    const navigate = useNavigate();
    const tower = run.items.filter((item) => item.slot > 0);
    const pouch = run.items.filter((item) => item.slot <= 0);
    const params = {runId: String(run.id)};
    return (
        <TableRow
            className='cursor-pointer'
            onClick={(event) => {
                // The link and the chips in the row look after their own clicks.
                if (!(event.target as Element).closest('a, [tabindex]')) {
                    void navigate({params, to: '/runs/$runId'});
                }
            }}
        >
            <TableCell className='whitespace-nowrap'>
                <span className='inline-flex items-center gap-2'>
                    <Link
                        className='rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'
                        params={params}
                        to='/runs/$runId'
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
            </TableCell>
            <TableCell><ResultBadge result={runResult(run)} /></TableCell>
            <TableCell className='tabular-nums'>
                <span className='inline-flex items-center gap-1'>
                    <StatIcon stat='trophies' />
                    {run.trophies ?? '-'}
                </span>
            </TableCell>
            <TableCell className='tabular-nums'>
                <span className='inline-flex items-center gap-1'>
                    <StatIcon stat='lives' />
                    {run.lives ?? '-'}
                </span>
            </TableCell>
            <TableCell className='tabular-nums'>{run.finalDay ?? '-'}</TableCell>
            <TableCell className='whitespace-nowrap text-muted-foreground'>
                {run.mode === 'unknown' ? '-' : MODE_LABELS[run.mode]}
            </TableCell>
            <TableCell className='whitespace-nowrap text-muted-foreground'>
                {run.perk
                    ? (
                        <PerkIcon
                            name={run.perk.name}
                            perk={run.perk.key}
                        />
                    )
                    : '-'}
            </TableCell>
            <TableCell>
                <div className='flex flex-wrap gap-1'>
                    {tower.map((item) => (
                        <ItemChip
                            item={item}
                            key={item.slot}
                        />
                    ))}
                    {pouch.length > 0 && <PouchChip items={pouch} />}
                </div>
            </TableCell>
        </TableRow>
    );
};

const RunTable = ({runs}: RunsProps): JSX.Element => (
    <div className='mt-6 surface rounded-xl p-2'>
        <Table>
            <TableHeader>
                <TableRow className='hover:bg-transparent'>
                    <TableHead>Date</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead><StatIcon stat='trophies' /></TableHead>
                    <TableHead><StatIcon stat='lives' /></TableHead>
                    <TableHead><StatIcon stat='day' /></TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Perk</TableHead>
                    <TableHead>Final build</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {runs.map((run) => (
                    <RunRow
                        key={run.id}
                        run={run}
                    />
                ))}
            </TableBody>
        </Table>
    </div>
);

const RunsSkeleton = (): JSX.Element => (
    <div className='flex flex-col gap-6'>
        <div className='grid grid-cols-4 gap-4'>
            {['runs', 'win-rate', 'trophies', 'flawless'].map((tile) => (
                <Skeleton
                    className='h-32 rounded-xl'
                    key={tile}
                />
            ))}
        </div>
        <Skeleton className='h-96 rounded-xl' />
    </div>
);

export const Runs = (): JSX.Element => {
    const [mode, setMode] = useState<RunMode>();
    const runs = useRuns({mode});
    const {data: status} = useStatus();
    const actions = (
        <ModeSelect
            onChange={setMode}
            value={mode}
        />
    );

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

    if (runs.data.length === 0 && mode !== undefined) {
        return (
            <Page
                actions={actions}
                subtitle='Your run history'
                title='Runs'
            >
                <EmptyState
                    action={(
                        <Button
                            onClick={() => {
                                setMode(undefined);
                            }}
                        >
                            Show all modes
                        </Button>
                    )}
                    description='The mode is only known for runs recorded while the tracker was open. Runs read from the save file are listed under their own entry.'
                    icon={History}
                    title='No runs in this mode yet'
                />
            </Page>
        );
    }

    if (runs.data.length === 0) {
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

    return (
        <Page
            actions={actions}
            subtitle={`${String(runs.data.length)} runs, newest first. Open one for its gold, fights and purchases.`}
            title='Runs'
        >
            <BlurFade duration={0.25}>
                <RunTotals runs={runs.data} />
                <RunTable runs={runs.data} />
            </BlurFade>
        </Page>
    );
};
