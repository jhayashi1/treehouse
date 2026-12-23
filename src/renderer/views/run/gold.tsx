import type {JSX} from 'react';

import {Area, AreaChart, CartesianGrid, ReferenceDot, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {GoldSeriesPoint} from '@/lib/run-detail';

import {Section} from '@/components/section';
import {ChartContainer, ChartTooltip, ChartTooltipContent} from '@/components/ui/chart';
import {formatNumber, plural} from '@/lib/format';
import {goldSeries} from '@/lib/run-detail';

import type {GoldPoint} from '../../../shared/types';

interface GoldProps {
    // The day the recording began on, when that is known.
    firstDay: null | number;
    gold    : GoldPoint[];
    rerolls : number;
}

const CONFIG = {gold: {color: 'var(--chart-4)', label: 'Gold'}} satisfies ChartConfig;

// The library's own grey is too dark to read on a card.
const TICK = {fill: 'var(--muted-foreground)'};

export const Gold = ({firstDay, gold, rerolls}: GoldProps): JSX.Element => {
    const {dayStarts, peak, points} = goldSeries(gold);
    const last = points.at(-1);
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
            className='flex flex-col [&>:last-child]:flex-1'
            description={firstDay !== null && firstDay > 1
                ? `Recording began on day ${String(firstDay)}, so earlier days are missing.`
                : `Each step is a moment your gold changed. ${plural(rerolls, 'reroll')} in all.`}
            title='Gold'
        >
            {points.length < 2
                ? <p className='text-sm text-muted-foreground'>Not enough of this run was recorded to draw its gold.</p>
                : (
                    <ChartContainer
                        className='aspect-auto h-full min-h-56 w-full'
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
                                    y={peak.gold}
                                />
                            )}
                        </AreaChart>
                    </ChartContainer>
                )}
        </Section>
    );
};
