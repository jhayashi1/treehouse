import type {JSX, ReactNode} from 'react';

import {Area, AreaChart, CartesianGrid, ReferenceDot, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {CombatGold, GoldBreakdown, Spending} from '@/lib/gold';
import type {GoldSeries, GoldSeriesPoint, ItemAmount} from '@/lib/run-detail';

import {ItemIcon} from '@/components/item-icon';
import {Section} from '@/components/section';
import {ChartContainer, ChartTooltip, ChartTooltipContent} from '@/components/ui/chart';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {formatFull, formatNumber, percent} from '@/lib/format';
import {goldBreakdown, SPENDING} from '@/lib/gold';
import {useIcons} from '@/lib/queries';
import {roundedStep} from '@/lib/rounded-step';
import {goldSeries} from '@/lib/run-detail';

import type {FightRecord, RunEvent} from '../../../shared/live';
import type {GoldPoint, RunSummary} from '../../../shared/types';

interface ChartProps {
    series: GoldSeries;
}

interface EarnedProps {
    breakdown: GoldBreakdown;
}

interface GoldProps {
    events: RunEvent[];
    fights: FightRecord[];
    gold  : GoldPoint[];
    run   : Pick<RunSummary, 'firstDay' | 'goldGained' | 'goldSpent'>;
}

interface MakerProps extends ItemAmount {
    // The only item that made any, so its amount is the figure beside it.
    alone: boolean;
}

interface SpentProps {
    breakdown: GoldBreakdown;
    children?: ReactNode;
}

const GOLD = 'var(--chart-4)';

const CONFIG = {gold: {color: GOLD, label: 'Gold'}} satisfies ChartConfig;

// The library's own grey is too dark to read on a card.
const TICK = {fill: 'var(--muted-foreground)'};

// Gold moves in jumps, so the line stays a step. Its corners are rounded by this many pixels.
const STEP = roundedStep(5);

const SPEND_STYLE: Record<Spending, {color: string; label: string}> = {
    items  : {color: 'var(--chart-4)', label: 'Items'},
    levels : {color: 'var(--violet)', label: 'Levels'},
    other  : {color: 'var(--chart-5)', label: 'Other'},
    rerolls: {color: 'var(--chart-2)', label: 'Rerolls'},
};

const GoldChart = ({series}: ChartProps): JSX.Element => {
    const {dayStarts, peak, points} = series;
    return (
        <ChartContainer
            className='aspect-auto min-h-52 w-full flex-1'
            config={CONFIG}
        >
            <AreaChart
                accessibilityLayer
                data={points}
                margin={{bottom: 0, left: 0, right: 16, top: 12}}
            >
                <CartesianGrid vertical={false} />
                <XAxis
                    axisLine={false}
                    dataKey='index'
                    domain={[0, points.length - 1]}
                    minTickGap={16}
                    tick={TICK}
                    tickFormatter={(index: number) => `Day ${String(points[index].day)}`}
                    tickLine={false}
                    ticks={dayStarts}
                    type='number'
                />
                <YAxis
                    axisLine={false}
                    tick={TICK}
                    tickFormatter={(value: number) => formatNumber(value)}
                    tickLine={false}
                    width={40}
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
                    fill={GOLD}
                    fillOpacity={0.1}
                    isAnimationActive={false}
                    stroke={GOLD}
                    strokeLinecap='round'
                    strokeLinejoin='round'
                    strokeWidth={2}
                    type={STEP}
                />
                {peak && (
                    <ReferenceDot
                        fill='var(--gold)'
                        r={4}
                        stroke='var(--card)'
                        strokeWidth={2}
                        x={peak.index}
                        y={peak.gold}
                    />
                )}
            </AreaChart>
        </ChartContainer>
    );
};

// One item's picture and the gold it made in combat. Its name is the tooltip, and stands in
// for the picture when the game's pictures cannot be had.
const Maker = ({alone, amount, item, name}: MakerProps): JSX.Element => {
    const {data: icons = {}} = useIcons();
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span className='ml-1.5 inline-flex items-center gap-0.5 align-middle'>
                    {item in icons
                        ? (
                            <>
                                <ItemIcon
                                    className='size-4'
                                    item={item}
                                />
                                <span className='sr-only'>{name}</span>
                            </>
                        )
                        : name}
                    {!alone && formatNumber(amount)}
                </span>
            </TooltipTrigger>
            <TooltipContent>{`${name} made ${formatFull(amount)} gold in combat`}</TooltipContent>
        </Tooltip>
    );
};

const InCombat = ({amount, items}: CombatGold): JSX.Element => {
    const logged = items.reduce((sum, item) => sum + item.amount, 0);
    return (
        <span>
            <span title={logged > amount ? `Items logged ${formatFull(logged)} in combat, ${formatFull(amount)} of it in the run's total` : undefined}>
                {`${formatNumber(amount)} in combat`}
            </span>
            {items.map((item) => (
                <Maker
                    alone={items.length === 1 && logged === amount}
                    key={item.item}
                    {...item}
                />
            ))}
        </span>
    );
};

// Where the gold came from, on one line.
const Earned = ({breakdown}: EarnedProps): JSX.Element | null => {
    const {combat, earned, unaccounted} = breakdown;
    const parts: {key: string; part: ReactNode}[] = [
        {amount: earned.income, key: 'income', part: `${formatNumber(earned.income)} income`},
        {amount: earned.sold, key: 'sold', part: `${formatNumber(earned.sold)} sold`},
        {amount: combat.amount, key: 'combat', part: <InCombat {...combat} />},
        {amount: earned.other, key: 'other', part: `${formatNumber(earned.other)} other`},
        {amount: unaccounted.earned, key: 'unaccounted', part: `${formatNumber(unaccounted.earned)} unaccounted`},
    ].filter(({amount}) => amount > 0);
    return parts.length === 0
        ? null
        : (
            <p className='text-xs leading-5 text-muted-foreground tabular-nums'>
                {`Earned ${formatNumber(breakdown.totalEarned)}: `}
                {parts.map(({key, part}, index) => (
                    <span key={key}>
                        {index > 0 && ' · '}
                        {part}
                    </span>
                ))}
            </p>
        );
};

const Spent = ({breakdown, children}: SpentProps): JSX.Element | null => {
    const parts = [
        ...SPENDING
            .filter((kind) => breakdown.spent[kind] > 0)
            .map((kind) => ({amount: breakdown.spent[kind], key: kind, ...SPEND_STYLE[kind]})),
        ...(breakdown.unaccounted.spent > 0
            ? [{amount: breakdown.unaccounted.spent, color: 'var(--muted-foreground)', key: 'unaccounted', label: 'Unaccounted'}]
            : []),
    ];
    return parts.length === 0
        ? null
        : (
            <div className='flex flex-col gap-2 border-t border-border/50 pt-3'>
                <div className='flex items-baseline justify-between gap-2 text-xs'>
                    <span className='font-medium text-muted-foreground'>Where gold went</span>
                    <span className='font-semibold tabular-nums'>{`${formatNumber(breakdown.totalSpent)} spent`}</span>
                </div>
                <div
                    aria-label='Gold spent breakdown'
                    className='flex h-2.5 overflow-hidden rounded-full bg-secondary'
                >
                    {parts.map((part) => (
                        <span
                            className='h-full first:rounded-l-full last:rounded-r-full'
                            key={part.key}
                            style={{
                                backgroundColor: part.color,
                                width          : `${String(percent(part.amount, breakdown.totalSpent))}%`,
                            }}
                            title={`${part.label}: ${formatNumber(part.amount)} (${String(Math.round(percent(part.amount, breakdown.totalSpent)))}%)`}
                        />
                    ))}
                </div>
                <ul className='flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                    {parts.map((part) => (
                        <li
                            className='flex items-center gap-1.5 tabular-nums'
                            key={part.key}
                        >
                            <span
                                className='size-2 shrink-0 rounded-full'
                                style={{backgroundColor: part.color}}
                            />
                            <span>{part.label}</span>
                            <span className='font-medium text-foreground'>{formatNumber(part.amount)}</span>
                            <span>{`(${String(Math.round(percent(part.amount, breakdown.totalSpent)))}%)`}</span>
                        </li>
                    ))}
                </ul>
                {children}
            </div>
        );
};

export const Gold = ({events, fights, gold, run}: GoldProps): JSX.Element => {
    const series = goldSeries(gold);
    const breakdown = goldBreakdown(events, fights, run);
    const {peak} = series;
    return (
        <Section
            action={peak && (
                <dl className='flex gap-1 text-xs text-muted-foreground tabular-nums'>
                    <dt>Peak</dt>
                    <dd>
                        <span className='font-semibold text-gold'>{formatNumber(peak.gold)}</span>
                        {` on day ${String(peak.day)}`}
                    </dd>
                </dl>
            )}
            className='flex flex-col [&>:last-child]:flex [&>:last-child]:flex-1 [&>:last-child]:flex-col [&>:last-child]:gap-4'
            title='Gold'
        >
            {series.points.length < 2
                ? <p className='text-sm text-muted-foreground'>Not enough of this run was recorded to draw its gold.</p>
                : <GoldChart series={series} />}
            <Spent breakdown={breakdown}>
                <Earned breakdown={breakdown} />
            </Spent>
        </Section>
    );
};
