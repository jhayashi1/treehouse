import type {JSX} from 'react';

import {Area, AreaChart, CartesianGrid, ReferenceDot, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {Earning, Spending} from '@/lib/gold';
import type {GoldSeriesPoint} from '@/lib/run-detail';

import {Section} from '@/components/section';
import {ChartContainer, ChartTooltip, ChartTooltipContent} from '@/components/ui/chart';
import {formatNumber, percent, plural} from '@/lib/format';
import {countRerolls, EARNING, goldBreakdown, SPENDING} from '@/lib/gold';
import {goldSeries} from '@/lib/run-detail';

import type {RunEvent} from '../../../shared/live';
import type {GoldPoint, RunSummary} from '../../../shared/types';

interface GoldProps {
    events: RunEvent[];
    gold  : GoldPoint[];
    run   : Pick<RunSummary, 'firstDay' | 'goldGained' | 'goldSpent'>;
}

const CONFIG = {goldPlot: {color: 'var(--chart-4)', label: 'Gold'}} satisfies ChartConfig;

// The library's own grey is too dark to read on a card.
const TICK = {fill: 'var(--muted-foreground)'};

const logTicks = (max: number): number[] => {
    const top = Math.max(10, 10 ** Math.ceil(Math.log10(Math.max(max, 1))));
    const ticks: number[] = [];
    for (let value = 1; value <= top; value *= 10) {
        ticks.push(value);
    }
    return ticks;
};

const SPEND_STYLE: Record<Spending, {color: string; label: string}> = {
    items  : {color: 'var(--chart-4)', label: 'Items'},
    levels : {color: 'var(--violet)', label: 'Levels'},
    other  : {color: 'var(--chart-5)', label: 'Other'},
    rerolls: {color: 'var(--chart-2)', label: 'Rerolls'},
};

const EARN_LABELS: Record<Earning, string> = {
    income: 'income',
    other : 'other',
    sold  : 'sold',
};

export const Gold = ({events, gold, run}: GoldProps): JSX.Element => {
    const {dayStarts, peak, points} = goldSeries(gold);
    const plotted = points.map((point) => ({...point, goldPlot: Math.max(1, point.gold)}));
    const ticks = logTicks(peak?.gold ?? 10);
    const last = points.at(-1);
    const rerolls = countRerolls(events);
    const totalRerolls = rerolls.free + rerolls.paid;
    const breakdown = goldBreakdown(events, run);

    const spendParts = [
        ...SPENDING
            .filter((kind) => breakdown.spent[kind] > 0)
            .map((kind) => ({amount: breakdown.spent[kind], key: kind, ...SPEND_STYLE[kind]})),
        ...(breakdown.unaccounted.spent > 0
            ? [{amount: breakdown.unaccounted.spent, color: 'var(--muted-foreground)', key: 'unaccounted', label: 'Unaccounted'}]
            : []),
    ];

    const earnParts = [
        ...EARNING
            .filter((kind) => breakdown.earned[kind] > 0)
            .map((kind) => `${formatNumber(breakdown.earned[kind])} ${EARN_LABELS[kind]}`),
        ...(breakdown.unaccounted.earned > 0 ? [`${formatNumber(breakdown.unaccounted.earned)} unaccounted`] : []),
    ];

    const rerollNote = rerolls.free > 0
        ? `${plural(totalRerolls, 'reroll')} (${String(rerolls.free)} free)`
        : plural(totalRerolls, 'reroll');

    return (
        <Section
            action={peak && last && (
                <dl className='flex gap-4 text-xs text-muted-foreground tabular-nums'>
                    <div className='flex gap-1'>
                        <dt>Peak</dt>
                        <dd>
                            <span className='font-semibold text-gold'>{formatNumber(peak.gold)}</span>
                            {` on day ${String(peak.day)}`}
                        </dd>
                    </div>
                    <div className='flex gap-1'>
                        <dt>End</dt>
                        <dd className='font-semibold text-foreground'>{formatNumber(last.gold)}</dd>
                    </div>
                </dl>
            )}
            className='flex flex-col [&>:last-child]:flex [&>:last-child]:flex-1 [&>:last-child]:flex-col [&>:last-child]:gap-4'
            description={run.firstDay !== null && run.firstDay > 1
                ? `Recording began on day ${String(run.firstDay)}, so earlier days are missing.`
                : `Each step is a moment your gold changed. ${rerollNote} in all.`}
            title='Gold'
        >
            {points.length < 2
                ? <p className='text-sm text-muted-foreground'>Not enough of this run was recorded to draw its gold.</p>
                : (
                    <ChartContainer
                        className='aspect-auto min-h-52 w-full flex-1'
                        config={CONFIG}
                    >
                        <AreaChart
                            accessibilityLayer
                            data={plotted}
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
                                allowDataOverflow
                                axisLine={false}
                                domain={[1, ticks[ticks.length - 1]]}
                                scale='log'
                                tick={TICK}
                                tickFormatter={(value: number) => formatNumber(value)}
                                tickLine={false}
                                ticks={ticks}
                                width={44}
                            />
                            <ChartTooltip
                                content={(
                                    <ChartTooltipContent
                                        formatter={(_value, _name, item) => {
                                            const point = item.payload as GoldSeriesPoint | undefined;
                                            return point ? formatNumber(point.gold) : '';
                                        }}
                                        indicator='line'
                                        labelFormatter={(_label, payload) => {
                                            const point = payload[0]?.payload as GoldSeriesPoint | undefined;
                                            return point ? `Day ${String(point.day)}` : '';
                                        }}
                                    />
                                )}
                            />
                            <Area
                                dataKey='goldPlot'
                                fill='var(--chart-4)'
                                fillOpacity={0.1}
                                isAnimationActive={false}
                                stroke='var(--chart-4)'
                                strokeWidth={2}
                                type='stepAfter'
                            />
                            {peak && (
                                <ReferenceDot
                                    fill='var(--gold)'
                                    r={4}
                                    stroke='var(--card)'
                                    strokeWidth={2}
                                    x={peak.index}
                                    y={Math.max(1, peak.gold)}
                                />
                            )}
                        </AreaChart>
                    </ChartContainer>
                )}
            {spendParts.length > 0 && (
                <div className='flex flex-col gap-2 border-t border-border/50 pt-3'>
                    <div className='flex items-baseline justify-between gap-2 text-xs'>
                        <span className='font-medium text-muted-foreground'>Where gold went</span>
                        <span className='font-semibold tabular-nums'>{`${formatNumber(breakdown.totalSpent)} spent`}</span>
                    </div>
                    <div
                        aria-label='Gold spent breakdown'
                        className='flex h-2.5 overflow-hidden rounded-full bg-secondary'
                    >
                        {spendParts.map((part) => (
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
                        {spendParts.map((part) => (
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
                    {earnParts.length > 0 && (
                        <p className='text-xs text-muted-foreground tabular-nums'>
                            {`Earned ${formatNumber(breakdown.totalEarned)}: ${earnParts.join(' · ')}`}
                        </p>
                    )}
                </div>
            )}
        </Section>
    );
};
