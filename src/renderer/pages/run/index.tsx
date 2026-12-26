import type {JSX} from 'react';

import {Link, useNavigate, useParams} from '@tanstack/react-router';
import {ArrowLeft, Info, SearchX, Trash2} from 'lucide-react';
import {motion} from 'motion/react';
import {useState} from 'react';

import {PerkIcon} from '@/components/game/perk-icon';
import {StatIcon} from '@/components/game/stat-icon';
import {Page} from '@/components/page';
import {Pill} from '@/components/pill';
import {ResultBadge} from '@/components/result-badge';
import {StatTile} from '@/components/stat-tile';
import {EmptyState, ErrorState} from '@/components/state';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {Switch} from '@/components/ui/switch';
import {buildDays} from '@/lib/build-history';
import {keepFilters} from '@/lib/filters';
import {formatDate, formatNumber, formatOptional, MODE_LABELS, percent, plural, runResult} from '@/lib/format';
import {countRerolls} from '@/lib/gold';
import {useRun} from '@/lib/queries';

import type {FightRecord} from '../../../shared/live';
import type {RunSummary} from '../../../shared/types';

import {WIN_TROPHIES} from '../../../shared/types';
import {Build} from './build';
import {Contribution} from './contribution';
import {DamageChart} from './damage-chart';
import {DpsChart} from './dps-chart';
import {Gold} from './gold';
import {History} from './history';
import {Timeline} from './timeline';

interface DeleteActionProps {
    runId: number;
}

interface FactsProps {
    fights : FightRecord[];
    rerolls: number;
    run    : RunSummary;
}

const BackLink = (): JSX.Element => (
    <Button
        asChild
        variant='secondary'
    >
        <Link
            search={keepFilters}
            to='/runs'
        >
            <ArrowLeft />
            All runs
        </Link>
    </Button>
);

const DeleteAction = ({runId}: DeleteActionProps): JSX.Element => {
    const navigate = useNavigate();
    const [confirming, setConfirming] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const onDelete = async (): Promise<void> => {
        setDeleting(true);
        try {
            if (await window.api.deleteRun(runId)) {
                await navigate({search: keepFilters, to: '/runs'});
            }
        } finally {
            setDeleting(false);
            setConfirming(false);
        }
    };

    if (confirming) {
        return (
            <div className='flex items-center gap-1.5'>
                <Button
                    disabled={deleting}
                    onClick={() => void onDelete()}
                    size='sm'
                    variant='destructive'
                >
                    Confirm delete
                </Button>
                <Button
                    disabled={deleting}
                    onClick={() => {
                        setConfirming(false);
                    }}
                    size='sm'
                    variant='secondary'
                >
                    Cancel
                </Button>
            </div>
        );
    }

    return (
        <Button
            onClick={() => {
                setConfirming(true);
            }}
            size='sm'
            variant='ghost'
        >
            <Trash2 />
            Delete
        </Button>
    );
};

const formatRatingHint = (before: null | number, after: null | number): string | undefined => {
    if (before === null || after === null) {
        return undefined;
    }
    const delta = after - before;
    const signed = `${delta > 0 ? '+' : ''}${formatNumber(delta)}`;
    return `${signed} rating (${formatNumber(before)} → ${formatNumber(after)})`;
};

const TrophyRack = ({trophies}: {trophies: number}): JSX.Element => (
    <span
        aria-label={`${String(trophies)} of ${String(WIN_TROPHIES)} trophies`}
        className='inline-flex items-center gap-0.5 rounded-[4px] px-1.5 py-1 well'
    >
        {Array.from({length: WIN_TROPHIES}, (_, index) => (
            <StatIcon
                bare
                className={index < trophies ? 'size-3.5' : 'size-3.5 opacity-25 grayscale'}
                key={`:${String(index)}`}
                stat='trophies'
            />
        ))}
    </span>
);

const PAGE_ENTER = {duration: 0.22, ease: [0.22, 1, 0.36, 1]} as const;

const RunFacts = ({fights, rerolls, run}: FactsProps): JSX.Element => {
    const won = fights.filter((fight) => fight.result === 'win').length;
    const lost = fights.filter((fight) => fight.result === 'loss').length;
    const recorded = run.source !== 'save';
    const dayHint = fights.length > 0 || run.avgEnemyRating !== null
        ? (
            <span className='flex flex-col gap-0.5'>
                {fights.length > 0 && (
                    <>
                        <span className='text-success'>{plural(won, 'win')}</span>
                        <span className='text-destructive'>{plural(lost, 'loss', 'losses')}</span>
                    </>
                )}
                {run.avgEnemyRating !== null && <span>{`Average opponent rating ${formatNumber(run.avgEnemyRating)}`}</span>}
            </span>
        )
        : undefined;
    return (
        <div className='grid grid-cols-3 gap-3 xl:grid-cols-6'>
            <StatTile
                accent='var(--gold)'
                glow
                hint={formatRatingHint(run.ratingBefore, run.ratingAfter)}
                icon={<StatIcon stat='trophies' />}
                label='Trophies'
                progress={percent(run.trophies ?? 0, WIN_TROPHIES)}
                value={run.trophies === null
                    ? `- / ${String(WIN_TROPHIES)}`
                    : `${String(run.trophies)} / ${String(WIN_TROPHIES)}`}
            />
            <StatTile
                icon={<StatIcon stat='lives' />}
                label='Lives left'
                value={formatOptional(run.lives)}
            />
            <StatTile
                hint={dayHint}
                icon={<StatIcon stat='day' />}
                label='Last day'
                value={formatOptional(run.finalDay)}
            />
            <StatTile
                icon={<StatIcon stat='level' />}
                label='Level'
                value={formatOptional(run.level)}
            />
            <StatTile
                icon={<StatIcon stat='maxhp' />}
                label='Max health'
                value={formatOptional(run.maxHp)}
            />
            {recorded
                ? (
                    <StatTile
                        hint={`${formatOptional(run.goldSpent)} spent, ${plural(rerolls, 'reroll')}`}
                        icon={<StatIcon stat='gold' />}
                        label='Gold gained'
                        value={formatOptional(run.goldGained)}
                    />
                )
                : (
                    <StatTile
                        hint='Gold each day'
                        icon={<StatIcon stat='income' />}
                        label='Income'
                        value={formatOptional(run.income)}
                    />
                )}
        </div>
    );
};

const SaveOnly = (): JSX.Element => (
    <p className='flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs text-muted-foreground surface'>
        <Info className='size-4 shrink-0 text-chart-1' />
        <span>
            {'This run was read from the save file, which keeps only how it ended. Runs you play while the tracker is open also get their gold, combats and purchases. '}
            <Link
                className='rounded-sm font-medium text-foreground underline underline-offset-4 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring'
                search={keepFilters}
                to='/live'
            >
                Go to Live
            </Link>
        </span>
    </p>
);

export const RunDetail = (): JSX.Element => {
    const {runId} = useParams({from: '/runs/$runId'});
    const detail = useRun(Number(runId));
    const [withEndless, setWithEndless] = useState(true);

    if (detail.isPending) {
        return (
            <Page
                actions={<BackLink />}
                title='Run'
            >
                <Skeleton className='h-96 rounded-xl' />
            </Page>
        );
    }

    if (detail.isError) {
        return (
            <Page
                actions={<BackLink />}
                title='Run'
            >
                <ErrorState
                    message={detail.error.message}
                    onRetry={() => void detail.refetch()}
                />
            </Page>
        );
    }

    if (!detail.data) {
        return (
            <Page
                actions={<BackLink />}
                title='Run'
            >
                <EmptyState
                    description="This run is no longer on record. It may have been joined with the game's own record of the same run."
                    icon={SearchX}
                    title='Run not found'
                />
            </Page>
        );
    }

    const {opponents, run} = detail.data;
    const {endlessFrom} = run;
    // The run as it was decided, and with the switch on what was played on after it.
    const upTo = <Row extends {day: number}>(rows: Row[], endless: boolean): Row[] => (endlessFrom === null || endless
        ? rows
        : rows.filter((row) => row.day < endlessFrom));
    const events = upTo(detail.data.events, withEndless);
    const fights = upTo(detail.data.fights, withEndless);
    const gold = upTo(detail.data.gold, withEndless);
    const days = buildDays(upTo(detail.data.builds, withEndless), events, fights);
    const recorded = run.source !== 'save';
    const rerollCounts = countRerolls(upTo(detail.data.events, false));
    const rerolls = rerollCounts.free + rerollCounts.paid;
    const build = (
        <Build
            days={days}
            events={events}
            fights={fights}
            run={run}
        />
    );
    return (
        <Page
            actions={(
                <div className='flex items-center gap-2'>
                    {endlessFrom !== null && (
                        <label className='mr-2 flex items-center gap-2 text-xs text-muted-foreground'>
                            Endless
                            <Switch
                                checked={withEndless}
                                onCheckedChange={setWithEndless}
                            />
                        </label>
                    )}
                    <DeleteAction runId={run.id} />
                    <BackLink />
                </div>
            )}
            before={(
                <span className='inline-flex items-center gap-2'>
                    {run.perk && (
                        <PerkIcon
                            className='size-8 rounded-[5px] border border-primary/35 shadow-sm'
                            name={run.perk.name}
                            perk={run.perk.key}
                        />
                    )}
                    <ResultBadge result={runResult(run)} />
                </span>
            )}
            tags={(
                <span className='inline-flex items-center gap-2'>
                    {run.mode !== 'unknown' && <Pill tone='muted'>{MODE_LABELS[run.mode]}</Pill>}
                    {run.trophies !== null && <TrophyRack trophies={run.trophies} />}
                </span>
            )}
            title={`Run on ${formatDate(run.playedOn)}`}
        >
            <motion.div
                animate={{opacity: 1, y: 0}}
                className='flex flex-col gap-4'
                initial={{opacity: 0, y: 6}}
                transition={PAGE_ENTER}
            >
                <RunFacts
                    fights={upTo(detail.data.fights, false)}
                    rerolls={rerolls}
                    run={run}
                />
                {!recorded && (
                    <>
                        <SaveOnly />
                        {build}
                    </>
                )}
                {recorded && (
                    <>
                        {/* The build needs only so much room, and the gold chart takes what is left. */}
                        <div className='grid grid-cols-[clamp(24rem,39%,32rem)_minmax(0,1fr)] gap-4'>
                            {build}
                            <Gold
                                events={events}
                                fights={fights}
                                gold={gold}
                                run={run}
                            />
                        </div>
                        {days.length > 0 && (
                            <History
                                build={run.items}
                                days={days}
                                events={events}
                                fights={fights}
                            />
                        )}
                        {fights.length > 0 && (
                            <Contribution
                                build={run.items}
                                fights={fights}
                            />
                        )}
                        {fights.length > 0 && (
                            <DamageChart
                                build={run.items}
                                fights={fights}
                            />
                        )}
                        {fights.length > 0 && <DpsChart fights={fights} />}
                        <Timeline
                            build={run.items}
                            endlessFrom={withEndless ? endlessFrom : null}
                            events={events}
                            fights={fights}
                            opponents={opponents}
                        />
                    </>
                )}
            </motion.div>
        </Page>
    );
};
