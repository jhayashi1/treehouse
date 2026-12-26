import type {JSX} from 'react';

import {Link} from '@tanstack/react-router';
import {ArrowRight} from 'lucide-react';
import {useState} from 'react';
import {CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {Stat} from '@/lib/symbols';

import {ItemHint} from '@/components/game/item-details';
import {GainChips} from '@/components/game/item-gains';
import {ItemIcon} from '@/components/game/item-icon';
import {OpponentFigures} from '@/components/game/opponent-figures';
import {PlayerName} from '@/components/game/player-name';
import {CounterChips} from '@/components/game/stat-figure';
import {StatIcon} from '@/components/game/stat-icon';
import {Segmented} from '@/components/segmented';
import {ChartContainer, ChartTooltip} from '@/components/ui/chart';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {keepFilters} from '@/lib/filters';
import {formatDuration, formatFull, formatNumber, otherCounters, percent, stars} from '@/lib/format';
import {gainsInFight} from '@/lib/gains';
import {useRun} from '@/lib/queries';
import {fightDamage, fightDps} from '@/lib/run-detail';
import {barSegments, barTotal} from '@/lib/stage';
import {cn} from '@/lib/utils';

import type {DotDamage, FightItem, FightPace, FightRecord} from '../../../shared/live';

import {Panel} from './scenery';

type ChartMode = 'dps' | 'hp';

interface ChartPoint {
    enemy? : number;
    player : number;
    seconds: number;
}

interface CombatChartProps {
    enemyMaxHp : null | number;
    oak        : boolean;
    opponent   : string;
    pace       : FightPace[];
    playerMaxHp: null | number;
}

interface CombatTooltipProps {
    active? : boolean;
    mode    : ChartMode;
    oak     : boolean;
    opponent: string;
    payload?: {payload?: ChartPoint}[];
}

interface HealthMeterProps {
    hp     : number;
    maxHp  : number;
    name   : JSX.Element | string;
    theirs?: boolean;
}

interface ItemRowProps {
    item: FightItem;
    most: number;
}

interface LastFightProps {
    runId: number;
}

type Side = 'enemy' | 'player';

const PLAYER = 1;

const VERBS: Record<FightRecord['result'], string> = {
    loss   : 'Lost to',
    unknown: 'Fought',
    win    : 'Beat',
};

const DOT_ROWS: readonly {key: keyof DotDamage; label: string; stat: Stat}[] = [
    {key: 'burn', label: 'Burn', stat: 'burn'},
    {key: 'poison', label: 'Poison', stat: 'poison'},
    {key: 'bleed', label: 'Bleed', stat: 'bleedDamage'},
    {key: 'shock', label: 'Shock', stat: 'shock'},
];

const TICK = {fill: 'var(--muted-foreground)', fontSize: 10};

const CHART_CONFIG: ChartConfig = {
    enemy : {color: 'var(--theirs)', label: 'Opponent'},
    player: {color: 'var(--yours)', label: 'You'},
};

const CombatTooltip = ({active, mode, oak, opponent, payload}: CombatTooltipProps): JSX.Element | null => {
    const point = payload?.at(0)?.payload;
    if (!active || !point) {
        return null;
    }
    const unit = mode === 'dps' ? 'DPS' : 'HP';
    return (
        <div className='min-w-36 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl'>
            <p className='mb-1 font-medium tabular-nums'>{`${String(Math.round(point.seconds))}s`}</p>
            <ul className='flex flex-col gap-1 tabular-nums'>
                <li className='flex items-center justify-between gap-4'>
                    <span className='flex items-center gap-1.5 text-muted-foreground'>
                        <span
                            className='size-2 shrink-0 rounded-full'
                            style={{backgroundColor: 'var(--yours)'}}
                        />
                        You
                    </span>
                    <span className='font-mono font-medium'>{`${formatFull(point.player)} ${unit}`}</span>
                </li>
                {!oak && point.enemy !== undefined && (
                    <li className='flex items-center justify-between gap-4'>
                        <span className='flex items-center gap-1.5 text-muted-foreground'>
                            <span
                                className='size-2 shrink-0 rounded-full'
                                style={{backgroundColor: 'var(--theirs)'}}
                            />
                            {opponent}
                        </span>
                        <span className='font-mono font-medium'>{`${formatFull(point.enemy)} ${unit}`}</span>
                    </li>
                )}
            </ul>
        </div>
    );
};

const CombatChart = ({enemyMaxHp, oak, opponent, pace, playerMaxHp}: CombatChartProps): JSX.Element | null => {
    const [mode, setMode] = useState<ChartMode>('dps');
    if (pace.length < 2) {
        return null;
    }
    const hasHp = pace.some((point) => point.playerHp !== undefined);
    const activeMode: ChartMode = hasHp ? mode : 'dps';
    const points: ChartPoint[] = activeMode === 'dps'
        ? pace.map((point) => {
            const seconds = point.ms / 1000;
            return {
                enemy  : Math.round(point.taken / seconds),
                player : Math.round(point.dealt / seconds),
                seconds: Math.round(seconds * 10) / 10,
            };
        })
        : [
            ...playerMaxHp === null
                ? []
                : [{
                    ...oak || enemyMaxHp === null ? {} : {enemy: enemyMaxHp},
                    player : playerMaxHp,
                    seconds: 0,
                }],
            ...pace.flatMap((point): ChartPoint[] => (point.playerHp === undefined
                ? []
                : [{
                    ...oak || point.enemyHp === undefined ? {} : {enemy: point.enemyHp},
                    player : point.playerHp,
                    seconds: Math.round((point.ms / 1000) * 10) / 10,
                }])),
        ];
    return (
        <div className='flex flex-col gap-1.5 rounded-md px-2.5 py-2 well'>
            <div className='flex items-center justify-between gap-2 text-xs'>
                {hasHp
                    ? (
                        <Segmented
                            label='Combat chart'
                            onChange={setMode}
                            options={[
                                {label: 'Avg DPS', value: 'dps'},
                                {label: 'HP', value: 'hp'},
                            ]}
                            value={activeMode}
                        />
                    )
                    : <span className='font-medium text-muted-foreground'>Average DPS</span>}
                <span className='flex shrink-0 items-center gap-2.5 text-muted-foreground'>
                    <span className='inline-flex items-center gap-1'>
                        <span
                            className='size-2 rounded-full'
                            style={{backgroundColor: 'var(--yours)'}}
                        />
                        You
                    </span>
                    {!oak && (
                        <span className='inline-flex items-center gap-1'>
                            <span
                                className='size-2 rounded-full'
                                style={{backgroundColor: 'var(--theirs)'}}
                            />
                            Opponent
                        </span>
                    )}
                </span>
            </div>
            <ChartContainer
                className='aspect-auto h-24 w-full'
                config={CHART_CONFIG}
            >
                <LineChart
                    data={points}
                    margin={{bottom: 0, left: 0, right: 6, top: 4}}
                >
                    <CartesianGrid
                        strokeDasharray='3 3'
                        vertical={false}
                    />
                    <XAxis
                        axisLine={false}
                        dataKey='seconds'
                        domain={['dataMin', 'dataMax']}
                        minTickGap={24}
                        tick={TICK}
                        tickFormatter={(value: number) => `${String(Math.round(value))}s`}
                        tickLine={false}
                        type='number'
                    />
                    <YAxis
                        axisLine={false}
                        tick={TICK}
                        tickFormatter={(value: number) => formatNumber(value)}
                        tickLine={false}
                        width={32}
                    />
                    <ChartTooltip
                        content={(
                            <CombatTooltip
                                mode={activeMode}
                                oak={oak}
                                opponent={opponent}
                            />
                        )}
                    />
                    <Line
                        dataKey='player'
                        dot={false}
                        isAnimationActive={false}
                        stroke='var(--yours)'
                        strokeWidth={2}
                        type='monotone'
                    />
                    {!oak && (
                        <Line
                            dataKey='enemy'
                            dot={false}
                            isAnimationActive={false}
                            stroke='var(--theirs)'
                            strokeWidth={2}
                            type='monotone'
                        />
                    )}
                </LineChart>
            </ChartContainer>
        </div>
    );
};

const HealthMeter = ({hp, maxHp, name, theirs = false}: HealthMeterProps): JSX.Element => {
    const remaining = Math.max(0, hp);
    const fill = Math.min(Math.max(percent(remaining, maxHp), 0), 100);
    return (
        <div className='flex flex-col gap-1'>
            <div className='flex items-baseline justify-between gap-2 text-xs tabular-nums'>
                <span className='min-w-0 truncate font-medium'>{name}</span>
                <span className='shrink-0 text-muted-foreground'>
                    <span className={cn(remaining > 0 && 'font-semibold text-foreground')}>{formatFull(remaining)}</span>
                    {` / ${formatFull(maxHp)}`}
                </span>
            </div>
            <div
                aria-valuemax={maxHp}
                aria-valuemin={0}
                aria-valuenow={remaining}
                className='flex h-1.5 overflow-hidden rounded-full bg-secondary'
                role='meter'
            >
                <span
                    className='h-full rounded-full'
                    style={{
                        backgroundColor: theirs ? 'var(--theirs)' : 'var(--yours)',
                        width          : `${String(fill)}%`,
                    }}
                />
            </div>
        </div>
    );
};

const ItemRow = ({item, most}: ItemRowProps): JSX.Element => {
    const damage = item.counters.damageLog ?? 0;
    const triggers = item.counters.triggersLog ?? 0;
    const own = gainsInFight(item.before, item, item.beforeLasting);
    const hasChips = otherCounters(item.counters).length > 0 || own.length > 0;
    const segments = barSegments(item.counters);
    const bar = (
        <span className='mt-1 flex h-1.5 overflow-hidden rounded-full bg-well'>
            {segments.map((segment) => (
                <span
                    className='block h-full first:rounded-l-full last:rounded-r-full'
                    key={segment.key}
                    style={{
                        backgroundColor: segment.color,
                        width          : `${String(percent(segment.value, most))}%`,
                    }}
                />
            ))}
        </span>
    );
    return (
        <li className='flex items-start gap-2 rounded-sm py-1'>
            <ItemHint
                addedTypes={item.addedTypes}
                before={item.before}
                className='relative flex size-7 shrink-0 items-center justify-center rounded-sm socket'
                name={item.name}
                stars={item.stars}
                stats={item.stats}
            >
                <ItemIcon
                    className='size-6'
                    item={item.item}
                />
                {item.stars > 0 && (
                    <span className='absolute inset-x-0 -bottom-0.5 text-center text-[0.625rem] leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'>
                        {stars(item.stars)}
                    </span>
                )}
            </ItemHint>
            <div className='min-w-0 flex-1'>
                <div className='flex items-baseline justify-between gap-2'>
                    <ItemHint
                        addedTypes={item.addedTypes}
                        before={item.before}
                        className='min-w-0 truncate text-xs leading-5 font-semibold'
                        name={item.name}
                        stars={item.stars}
                        stats={item.stats}
                    >
                        {item.name}
                    </ItemHint>
                    <span className='flex shrink-0 items-baseline gap-2.5 text-xs tabular-nums'>
                        <span
                            className='hidden w-8 text-right text-muted-foreground @min-[60rem]:inline'
                            title='Triggers'
                        >
                            {formatNumber(triggers)}
                        </span>
                        <span className={cn('min-w-10 text-right', damage > 0 ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                            {formatNumber(damage)}
                        </span>
                    </span>
                </div>
                {hasChips && (
                    <div className='mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground'>
                        <CounterChips
                            className='contents'
                            counters={item.counters}
                        />
                        {own.length > 0 && (
                            <GainChips
                                className='contents'
                                given={[]}
                                own={own}
                            />
                        )}
                    </div>
                )}
                {segments.length > 0
                    ? (
                        <Tooltip>
                            <TooltipTrigger asChild>{bar}</TooltipTrigger>
                            <TooltipContent>
                                <ul className='flex flex-col gap-1 tabular-nums'>
                                    {segments.map((segment) => (
                                        <li
                                            className='flex items-center justify-between gap-4'
                                            key={segment.key}
                                        >
                                            <span className='flex items-center gap-1.5'>
                                                <span
                                                    className='size-2 shrink-0 rounded-full'
                                                    style={{backgroundColor: segment.color}}
                                                />
                                                {segment.label}
                                            </span>
                                            <span className='font-semibold'>{formatFull(segment.value)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </TooltipContent>
                        </Tooltip>
                    )
                    : bar}
            </div>
        </li>
    );
};

// Full breakdown of the last recorded combat, linking to that day of the run.
// Nothing is drawn before the run's first combat.
export const LastFight = ({runId}: LastFightProps): JSX.Element | null => {
    const {data: detail} = useRun(runId);
    const [view, setView] = useState<{side: Side; startedAt: number}>({side: 'player', startedAt: 0});
    const fight = detail?.fights.at(-1);
    if (!detail || !fight) {
        return null;
    }

    const oak = fight.enemyMaxHp === 0;
    const inTower = fight.items.filter((item) => item.slot > 0);
    const mine = inTower.filter((item) => item.team === PLAYER);
    const theirs = inTower.filter((item) => item.team !== PLAYER && (!oak || Object.values(item.counters).some((value) => value > 0)));
    const side: Side = view.startedAt === fight.startedAt && (view.side === 'player' || theirs.length > 0) ? view.side : 'player';
    const items = (side === 'player' ? mine : theirs)
        .toSorted((a, b) => (b.counters.damageLog ?? 0) - (a.counters.damageLog ?? 0) || barTotal(b.counters) - barTotal(a.counters));
    const most = Math.max(1, ...items.map((item) => barTotal(item.counters)));

    const dots = side === 'player' ? fight.enemyDots : fight.playerDots;
    const itemBleed = items.reduce((sum, item) => sum + (item.counters.bleedDamageLog ?? 0), 0);
    const itemShock = items.reduce((sum, item) => sum + (item.counters.shockDmgLog ?? 0), 0);
    const effectiveDots: DotDamage = {
        bleed : Math.max(dots?.bleed ?? 0, itemBleed),
        burn  : dots?.burn ?? 0,
        poison: dots?.poison ?? 0,
        shock : Math.max(dots?.shock ?? 0, itemShock),
    };
    const activeDots = DOT_ROWS.filter((row) => effectiveDots[row.key] > 0);

    const damage = fightDamage(fight);
    const dps = fightDps(fight);
    const hasPlayerBar = fight.playerHpEnd !== null && fight.playerMaxHp !== null;
    const hasEnemyBar = !oak && fight.enemyHpEnd !== null && fight.enemyMaxHp !== null;
    const opponentLabel = fight.enemyName === null
        ? (oak ? 'the Oak' : 'an opponent')
        : <PlayerName>{fight.enemyName}</PlayerName>;

    return (
        <Panel
            end={(
                <Link
                    className='inline-flex shrink-0 items-center gap-1 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring'
                    params={{runId: String(runId)}}
                    search={(address) => ({...keepFilters(address), day: fight.day})}
                    to='/runs/$runId'
                >
                    {`Day ${String(fight.day)}`}
                    <ArrowRight className='size-3.5' />
                </Link>
            )}
            title='Last combat'
        >
            <div className='mt-1 flex flex-col gap-2.5'>
                <div className='flex flex-col gap-1'>
                    <div className='flex items-center justify-between gap-2 text-xs'>
                        <span className='flex min-w-0 items-center gap-1.5 truncate'>
                            <StatIcon
                                bare
                                label={`Day ${String(fight.day)}`}
                                stat={fight.result === 'loss' ? 'lives' : 'trophies'}
                            />
                            <span className='truncate'>
                                {`${VERBS[fight.result]} `}
                                {opponentLabel}
                            </span>
                        </span>
                        <span
                            className='inline-flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums'
                            title={`Combat lasted ${formatDuration(fight.durationMs)}`}
                        >
                            <StatIcon
                                bare
                                className='size-3.5'
                                stat='cooldown'
                            />
                            {formatDuration(fight.durationMs)}
                        </span>
                    </div>
                    {fight.opponent && detail.opponents && (
                        <OpponentFigures
                            brief
                            className='text-xs text-muted-foreground'
                            opponent={fight.opponent}
                            text={detail.opponents}
                        />
                    )}
                </div>

                <div className='flex flex-col gap-2 rounded-md px-2.5 py-2 well'>
                    {hasPlayerBar && (
                        <HealthMeter
                            hp={fight.playerHpEnd ?? 0}
                            maxHp={fight.playerMaxHp ?? 1}
                            name='You'
                        />
                    )}
                    {hasEnemyBar && (
                        <HealthMeter
                            hp={fight.enemyHpEnd ?? 0}
                            maxHp={fight.enemyMaxHp ?? 1}
                            name={fight.enemyName === null ? 'Opponent' : <PlayerName>{fight.enemyName}</PlayerName>}
                            theirs
                        />
                    )}
                    <div className={cn('grid text-xs tabular-nums', oak ? 'grid-cols-1' : 'grid-cols-2 divide-x divide-border/50', (hasPlayerBar || hasEnemyBar) && 'border-t border-border/50 pt-1.5')}>
                        <div className={cn('flex items-center justify-between gap-1.5', !oak && 'pr-2.5')}>
                            <span className='text-muted-foreground'>Dealt</span>
                            <span className='inline-flex items-center gap-1 font-semibold'>
                                <StatIcon
                                    bare
                                    className='size-3.5'
                                    stat='damage'
                                />
                                {formatNumber(damage.dealt)}
                                {dps && (
                                    <span
                                        className='font-normal text-muted-foreground'
                                        title='Damage dealt each second, over the whole combat'
                                    >
                                        {`(${formatNumber(Math.round(dps.dealt))}/s)`}
                                    </span>
                                )}
                            </span>
                        </div>
                        {!oak && (
                            <div className='flex items-center justify-between gap-1.5 pl-2.5'>
                                <span className='text-muted-foreground'>Taken</span>
                                <span className='inline-flex items-center gap-1 font-semibold'>
                                    <StatIcon
                                        bare
                                        className='size-3.5'
                                        stat='damage'
                                    />
                                    {formatNumber(damage.taken)}
                                    {dps && (
                                        <span
                                            className='font-normal text-muted-foreground'
                                            title='Damage taken each second, over the whole combat'
                                        >
                                            {`(${formatNumber(Math.round(dps.taken))}/s)`}
                                        </span>
                                    )}
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {fight.pace && (
                    <CombatChart
                        enemyMaxHp={fight.enemyMaxHp}
                        oak={oak}
                        opponent={fight.enemyName ?? 'Opponent'}
                        pace={fight.pace}
                        playerMaxHp={fight.playerMaxHp}
                    />
                )}

                {(mine.length > 0 || theirs.length > 0 || activeDots.length > 0 || fight.fatigue > 0) && (
                    <div className='flex flex-col gap-1'>
                        <div className='flex items-center justify-between gap-2'>
                            {theirs.length > 0
                                ? (
                                    <Segmented
                                        label='Combat side'
                                        onChange={(next) => {
                                            setView({side: next, startedAt: fight.startedAt});
                                        }}
                                        options={[
                                            {label: 'You', value: 'player'},
                                            {label: oak ? 'The Oak' : 'Opponent', value: 'enemy'},
                                        ]}
                                        value={side}
                                    />
                                )
                                : <span className='text-xs font-medium text-muted-foreground'>Your items</span>}
                            <span className='flex shrink-0 items-center gap-2.5 text-muted-foreground'>
                                <span className='hidden w-8 justify-end @min-[60rem]:flex'>
                                    <StatIcon
                                        className='size-3.5'
                                        stat='triggers'
                                    />
                                </span>
                                <span className='flex min-w-10 justify-end'>
                                    <StatIcon
                                        className='size-3.5'
                                        stat='damage'
                                    />
                                </span>
                            </span>
                        </div>
                        <ul className='flex flex-col divide-y divide-border/30'>
                            {items.map((item) => (
                                <ItemRow
                                    item={item}
                                    key={item.id}
                                    most={most}
                                />
                            ))}
                            {activeDots.map((row) => (
                                <li
                                    className='flex items-center justify-between gap-2 py-1 text-xs'
                                    key={row.key}
                                >
                                    <span className='inline-flex items-center gap-1.5 font-medium'>
                                        <span className='flex size-7 items-center justify-center'>
                                            <StatIcon
                                                bare
                                                className='size-4'
                                                stat={row.stat}
                                            />
                                        </span>
                                        {row.label}
                                    </span>
                                    <span className='min-w-10 text-right font-semibold tabular-nums'>{formatNumber(effectiveDots[row.key])}</span>
                                </li>
                            ))}
                            {fight.fatigue > 0 && (
                                <li className='flex items-center justify-between gap-2 py-1 text-xs'>
                                    <span className='inline-flex items-center gap-1.5 font-medium'>
                                        <span className='flex size-7 items-center justify-center'>
                                            <StatIcon
                                                bare
                                                className='size-4'
                                                stat='fatigue'
                                            />
                                        </span>
                                        Fatigue
                                    </span>
                                    <span className='min-w-10 text-right font-semibold tabular-nums'>{formatNumber(fight.fatigue)}</span>
                                </li>
                            )}
                        </ul>
                    </div>
                )}
            </div>
        </Panel>
    );
};
