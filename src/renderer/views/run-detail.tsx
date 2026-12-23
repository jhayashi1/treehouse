import type {JSX} from 'react';

import {Link, useParams} from '@tanstack/react-router';
import {ArrowLeft, ChevronDown, ChevronRight, SearchX} from 'lucide-react';
import {useState} from 'react';
import {Area, AreaChart, CartesianGrid, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {GoldSeriesPoint} from '@/lib/run-detail';

import {EncounterChip} from '@/components/encounter-chip';
import {Inventory} from '@/components/inventory';
import {ItemIcon} from '@/components/item-icon';
import {PackBadges} from '@/components/pack-badge';
import {Page} from '@/components/page';
import {PerkIcon, PerkLabel} from '@/components/perk-icon';
import {ResultBadge} from '@/components/result-badge';
import {Fact, Section} from '@/components/section';
import {CounterChips} from '@/components/stat-figure';
import {StatIcon, StatLabel} from '@/components/stat-icon';
import {EmptyState, ErrorState} from '@/components/state';
import {Button} from '@/components/ui/button';
import {ChartContainer, ChartTooltip, ChartTooltipContent} from '@/components/ui/chart';
import {Skeleton} from '@/components/ui/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {runEncounters, storyOfEvent} from '@/lib/encounters';
import {
    describeEvent,
    formatDate,
    formatDuration,
    formatNumber,
    formatOptional,
    MODE_LABELS,
    RESULT_LABELS,
    runResult,
    stars
} from '@/lib/format';
import {useRun} from '@/lib/queries';
import {dayRows, goldSeries, itemTotals} from '@/lib/run-detail';

import type {FightItem, FightRecord, RunEvent} from '../../shared/live';
import type {GoldPoint, RunSummary} from '../../shared/types';

import {WIN_TROPHIES} from '../../shared/types';

interface BuildProps {
    events: RunEvent[];
    run   : RunSummary;
}

interface EventsProps {
    events: RunEvent[];
}

interface FightProps {
    fight: FightRecord;
}

interface FightSideProps {
    items: FightItem[];
    title: string;
}

interface FightsProps {
    fights: FightRecord[];
}

interface GoldChartProps {
    gold: GoldPoint[];
}

interface RunProps {
    run: RunSummary;
}

interface TimelineProps {
    events: RunEvent[];
    fights: FightRecord[];
}

const PLAYER = 1;

const goldConfig = {gold: {color: 'var(--chart-4)', label: 'Gold'}} satisfies ChartConfig;

const BackLink = (): JSX.Element => (
    <Button
        asChild
        variant='ghost'
    >
        <Link to='/runs'>
            <ArrowLeft />
            All runs
        </Link>
    </Button>
);

const RunFacts = ({run}: RunProps): JSX.Element => (
    <div className='grid auto-cols-fr grid-flow-col gap-4'>
        <Fact
            label='Result'
            value={RESULT_LABELS[runResult(run)]}
        />
        <Fact
            icon={<StatIcon stat='trophies' />}
            label='Trophies'
            value={`${formatOptional(run.trophies)} / ${String(WIN_TROPHIES)}`}
        />
        <Fact
            icon={<StatIcon stat='lives' />}
            label='Lives left'
            value={formatOptional(run.lives)}
        />
        <Fact
            icon={<StatIcon stat='day' />}
            label='Last day'
            value={formatOptional(run.finalDay)}
        />
        {run.goldGained !== null && (
            <Fact
                icon={(
                    <>
                        <StatIcon stat='gold' />
                        <span className='ml-1'>gained</span>
                    </>
                )}
                label='Gold gained'
                value={formatNumber(run.goldGained)}
            />
        )}
        {run.goldSpent !== null && (
            <Fact
                icon={(
                    <>
                        <StatIcon stat='gold' />
                        <span className='ml-1'>spent</span>
                    </>
                )}
                label='Gold spent'
                value={formatNumber(run.goldSpent)}
            />
        )}
    </div>
);

const Build = ({events, run}: BuildProps): JSX.Element => {
    const facts = [
        {
            label: 'Perk',
            value: run.perk
                ? (
                    <PerkLabel
                        className='size-9'
                        name={run.perk.name}
                        perk={run.perk.key}
                    />
                )
                : '',
        },
        {label: 'Packs', value: run.packs.length > 0 ? <PackBadges packs={run.packs} /> : ''},
    ].filter((fact) => fact.value !== '');
    const encounters = runEncounters(run.encounters, events);
    return (
        <Section title='Final build'>
            {/* The empty-state sentence takes the whole row, so the facts wrap below it. */}
            <div className='flex flex-wrap items-start gap-x-8 gap-y-4'>
                {run.items.length === 0
                    ? (
                        <p className='w-full text-sm text-muted-foreground'>
                            The final build is added when the game saves its own record of the run.
                        </p>
                    )
                    : <Inventory items={run.items} />}
                {facts.length + encounters.length > 0 && (
                    <dl className='grid min-w-0 flex-1 grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm'>
                        {facts.map((fact) => (
                            <div
                                className='contents'
                                key={fact.label}
                            >
                                <dt className='text-muted-foreground'>{fact.label}</dt>
                                <dd>{fact.value}</dd>
                            </div>
                        ))}
                        {encounters.length > 0 && (
                            <>
                                <dt className='leading-6 text-muted-foreground'>Encounters</dt>
                                {/* A skill can be taken twice in one run, so the chips are keyed by order. */}
                                <dd className='flex flex-wrap gap-1'>
                                    {encounters.map((story, index) => (
                                        <EncounterChip
                                            key={`:${String(index)}`}
                                            story={story}
                                        />
                                    ))}
                                </dd>
                            </>
                        )}
                    </dl>
                )}
            </div>
        </Section>
    );
};

const GoldChart = ({gold}: GoldChartProps): JSX.Element => {
    const {dayStarts, points} = goldSeries(gold);
    if (points.length < 2) {
        return <p className='text-sm text-muted-foreground'>Not enough of this run was recorded to draw its gold.</p>;
    }
    return (
        <ChartContainer
            className='aspect-auto h-56 w-full'
            config={goldConfig}
        >
            <AreaChart
                accessibilityLayer
                data={points}
                margin={{bottom: 0, left: 0, right: 16, top: 8}}
            >
                <CartesianGrid vertical={false} />
                <XAxis
                    axisLine={false}
                    dataKey='index'
                    domain={[0, points.length - 1]}
                    minTickGap={16}
                    tickFormatter={(index: number) => `Day ${String(points[index].day)}`}
                    tickLine={false}
                    ticks={dayStarts}
                    type='number'
                />
                <YAxis
                    axisLine={false}
                    tickFormatter={(value: number) => formatNumber(value)}
                    tickLine={false}
                    width={48}
                />
                <ChartTooltip
                    content={(
                        <ChartTooltipContent
                            indicator='line'
                            labelFormatter={(_label, payload) => {
                                const point = payload[0]?.payload as GoldSeriesPoint | undefined;
                                return point ? `Day ${String(point.day)}` : '';
                            }}
                        />
                    )}
                />
                <Area
                    dataKey='gold'
                    fill='var(--chart-4)'
                    fillOpacity={0.1}
                    isAnimationActive={false}
                    stroke='var(--chart-4)'
                    strokeWidth={2}
                    type='stepAfter'
                />
            </AreaChart>
        </ChartContainer>
    );
};

const Contribution = ({fights}: FightsProps): JSX.Element => {
    const totals = itemTotals(fights);
    const most = Math.max(1, ...totals.map((total) => total.counters.damageLog ?? 0));
    return (
        <Table>
            <TableHeader>
                <TableRow className='hover:bg-transparent'>
                    <TableHead>Item</TableHead>
                    <TableHead className='text-right'>Fights</TableHead>
                    <TableHead>
                        <StatIcon
                            className='size-5 align-middle'
                            stat='damage'
                        />
                    </TableHead>
                    <TableHead className='text-right'><StatLabel stat='damage'>per fight</StatLabel></TableHead>
                    <TableHead className='text-right'>Triggers</TableHead>
                    <TableHead>Also</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {totals.map((total) => {
                    const damage = total.counters.damageLog ?? 0;
                    return (
                        <TableRow key={total.item}>
                            <TableCell className='font-medium'>
                                <span className='inline-flex items-center gap-2 align-middle'>
                                    <ItemIcon
                                        className='size-6'
                                        item={total.item}
                                    />
                                    {total.name}
                                </span>
                            </TableCell>
                            <TableCell className='text-right tabular-nums'>{total.fights}</TableCell>
                            <TableCell>
                                <div className='flex items-center gap-2 tabular-nums'>
                                    <div className='h-2 w-40'>
                                        <div
                                            className='h-full rounded-r-sm'
                                            style={{backgroundColor: 'var(--chart-1)', width: `${String((damage / most) * 100)}%`}}
                                        />
                                    </div>
                                    {formatNumber(damage)}
                                </div>
                            </TableCell>
                            <TableCell className='text-right tabular-nums'>{formatNumber(damage / total.fights)}</TableCell>
                            <TableCell className='text-right tabular-nums'>{formatNumber(total.counters.triggersLog ?? 0)}</TableCell>
                            <TableCell className='text-muted-foreground'><CounterChips counters={total.counters} /></TableCell>
                        </TableRow>
                    );
                })}
            </TableBody>
        </Table>
    );
};

const FightSide = ({items, title}: FightSideProps): JSX.Element => (
    <div>
        <p className='text-xs font-medium tracking-wider text-muted-foreground uppercase'>{title}</p>
        <ul className='mt-2 flex flex-col gap-1'>
            {items.map((item) => (
                <li
                    className='flex items-center justify-between gap-4 text-sm'
                    key={item.id}
                >
                    <span className='flex items-center'>
                        <ItemIcon
                            className='mr-2'
                            item={item.item}
                        />
                        {item.name}
                        {item.stars > 0 && <span className='ml-1 text-gold'>{stars(item.stars)}</span>}
                        <CounterChips
                            className='ml-2 text-xs text-muted-foreground'
                            counters={item.counters}
                        />
                    </span>
                    <span className='shrink-0 tabular-nums'>{formatNumber(item.counters.damageLog ?? 0)}</span>
                </li>
            ))}
        </ul>
    </div>
);

const FightRow = ({fight}: FightProps): JSX.Element => {
    const [open, setOpen] = useState(false);
    const Chevron = open ? ChevronDown : ChevronRight;
    const opponent = fight.enemyName ?? 'Opponent';
    const byDamage = (a: FightItem, b: FightItem): number => (b.counters.damageLog ?? 0) - (a.counters.damageLog ?? 0);
    const inTower = fight.items.filter((item) => item.slot > 0);
    return (
        <>
            <TableRow>
                <TableCell className='w-8'>
                    <Button
                        aria-expanded={open}
                        aria-label={open ? 'Hide the items in this fight' : 'Show the items in this fight'}
                        className='size-6'
                        onClick={() => {
                            setOpen(!open);
                        }}
                        size='icon'
                        variant='ghost'
                    >
                        <Chevron />
                    </Button>
                </TableCell>
                <TableCell className='tabular-nums'>{fight.day}</TableCell>
                <TableCell>{opponent}</TableCell>
                <TableCell><ResultBadge result={fight.result} /></TableCell>
                <TableCell className='text-right tabular-nums'>{formatDuration(fight.durationMs)}</TableCell>
                <TableCell className='text-right tabular-nums'>{formatNumber(fight.totalDamage)}</TableCell>
                <TableCell className='text-right tabular-nums'>{formatNumber(fight.totalDamageEnemy)}</TableCell>
            </TableRow>
            {open && (
                <TableRow className='hover:bg-transparent'>
                    <TableCell />
                    <TableCell colSpan={6}>
                        <div className='grid grid-cols-2 gap-8 py-2'>
                            <FightSide
                                items={inTower.filter((item) => item.team === PLAYER).toSorted(byDamage)}
                                title='Damage by your items'
                            />
                            <FightSide
                                items={inTower.filter((item) => item.team !== PLAYER).toSorted(byDamage)}
                                title={`Damage by ${opponent}'s items`}
                            />
                        </div>
                    </TableCell>
                </TableRow>
            )}
        </>
    );
};

const Fights = ({fights}: FightsProps): JSX.Element => (
    <Table>
        <TableHeader>
            <TableRow className='hover:bg-transparent'>
                <TableHead />
                <TableHead><StatIcon stat='day' /></TableHead>
                <TableHead>Opponent</TableHead>
                <TableHead>Result</TableHead>
                <TableHead className='text-right'>Length</TableHead>
                <TableHead className='text-right'><StatLabel stat='damage'>dealt</StatLabel></TableHead>
                <TableHead className='text-right'><StatLabel stat='damage'>taken</StatLabel></TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            {fights.map((fight) => (
                <FightRow
                    fight={fight}
                    key={fight.startedAt}
                />
            ))}
        </TableBody>
    </Table>
);

// A day's encounters as chips, then everything else that happened as words.
const OtherChanges = ({events}: EventsProps): JSX.Element => {
    const words = events.filter((event) => event.type !== 'encounter').map((event) => describeEvent(event).label).join('; ');
    return (
        <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
            {events.filter((event) => event.type === 'encounter').map((event) => (
                <EncounterChip
                    key={event.t}
                    story={storyOfEvent(event)}
                />
            ))}
            {words !== '' && <span>{words}</span>}
        </div>
    );
};

const Timeline = ({events, fights}: TimelineProps): JSX.Element => (
    <Table>
        <TableHeader>
            <TableRow className='hover:bg-transparent'>
                <TableHead><StatIcon stat='day' /></TableHead>
                <TableHead>Fight</TableHead>
                <TableHead>Bought</TableHead>
                <TableHead>Other changes</TableHead>
                <TableHead className='text-right'>Rerolls</TableHead>
                <TableHead className='text-right'>
                    <span className='inline-flex items-center gap-1'>
                        <StatIcon stat='gold' />
                        in
                    </span>
                </TableHead>
                <TableHead className='text-right'>
                    <span className='inline-flex items-center gap-1'>
                        <StatIcon stat='gold' />
                        out
                    </span>
                </TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            {dayRows(events, fights).map((row) => (
                <TableRow key={row.day}>
                    <TableCell className='tabular-nums'>{row.day}</TableCell>
                    <TableCell>{row.results.map((result) => RESULT_LABELS[result]).join(', ')}</TableCell>
                    <TableCell className='whitespace-normal'>
                        {row.bought.map((bought) => bought.name ?? bought.item).join(', ')}
                    </TableCell>
                    <TableCell className='whitespace-normal text-muted-foreground'>
                        <OtherChanges events={row.other} />
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>{row.rerolls}</TableCell>
                    <TableCell className='text-right tabular-nums'>{formatNumber(row.gained)}</TableCell>
                    <TableCell className='text-right tabular-nums'>{formatNumber(row.spent)}</TableCell>
                </TableRow>
            ))}
        </TableBody>
    </Table>
);

export const RunDetail = (): JSX.Element => {
    const {runId} = useParams({from: '/runs/$runId'});
    const detail = useRun(Number(runId));

    if (detail.isPending) {
        return (
            <Page
                actions={<BackLink />}
                subtitle='Loading this run'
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
                subtitle='One run in detail'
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
                subtitle='One run in detail'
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

    const {events, fights, gold, run} = detail.data;
    const recordedLive = run.source !== 'save';
    return (
        <Page
            actions={<BackLink />}
            subtitle={(
                <span className='flex items-center gap-2'>
                    {MODE_LABELS[run.mode]}
                    {run.perk && (
                        <PerkIcon
                            className='size-5'
                            name={run.perk.name}
                            perk={run.perk.key}
                        />
                    )}
                </span>
            )}
            title={`Run on ${formatDate(run.playedOn)}`}
        >
            <div className='flex flex-col gap-4'>
                <RunFacts run={run} />
                <Build
                    events={events}
                    run={run}
                />
                {!recordedLive && (
                    <Section
                        description='This run was read from the save file, which keeps only the final build. Runs you play while the tracker is open also get their gold, fights and purchases.'
                        title='No turn-by-turn record'
                    >
                        <Button
                            asChild
                            variant='secondary'
                        >
                            <Link to='/live'>Go to Live</Link>
                        </Button>
                    </Section>
                )}
                {recordedLive && (
                    <>
                        <Section
                            description={run.firstDay !== null && run.firstDay > 1
                                ? `Recording began on day ${String(run.firstDay)}, so earlier days are missing.`
                                : 'Each step is a moment your gold changed, from the first day to the last.'}
                            title='Gold'
                        >
                            <GoldChart gold={gold} />
                        </Section>
                        {fights.length > 0 && (
                            <>
                                <Section
                                    description="Totals across every recorded fight, from the game's own combat log. Damage from poison, burn and bleed is counted by the game per side, not per item, so it is not in these figures."
                                    title='What each item did'
                                >
                                    <Contribution fights={fights} />
                                </Section>
                                <Section title='Fights'>
                                    <Fights fights={fights} />
                                </Section>
                            </>
                        )}
                        <Section title='Day by day'>
                            <Timeline
                                events={events}
                                fights={fights}
                            />
                        </Section>
                    </>
                )}
            </div>
        </Page>
    );
};
