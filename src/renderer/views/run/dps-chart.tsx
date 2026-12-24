import type {JSX} from 'react';

import {CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {DpsDayPoint} from '@/lib/run-detail';

import {Section} from '@/components/section';
import {ChartContainer, ChartTooltip} from '@/components/ui/chart';
import {formatFull, formatNumber} from '@/lib/format';
import {dpsByDay} from '@/lib/run-detail';

import type {FightRecord, FightResult} from '../../../shared/live';

interface DpsChartProps {
    fights: FightRecord[];
}

interface DpsTooltipProps {
    active? : boolean;
    payload?: {payload?: DpsDayPoint}[];
}

const TICK = {fill: 'var(--muted-foreground)'};

const CONFIG: ChartConfig = {
    dealt: {color: 'var(--success)', label: 'You'},
};

const VERBS: Record<FightResult, string> = {
    loss   : 'Lost to',
    unknown: 'Fought',
    win    : 'Beat',
};

const DpsTooltip = ({active, payload}: DpsTooltipProps): JSX.Element | null => {
    const point = payload?.at(0)?.payload;
    if (!active || !point) {
        return null;
    }
    const opponent = point.enemy ?? (point.oak ? 'the Oak' : 'Opponent');
    return (
        <div className='min-w-40 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl'>
            <p className='mb-1 font-medium'>
                {`Day ${String(point.day)} · ${VERBS[point.result]} ${opponent}`}
            </p>
            <p className='flex items-center justify-between gap-4 tabular-nums'>
                <span className='flex items-center gap-1.5 text-muted-foreground'>
                    <span
                        className='size-2 shrink-0 rounded-full'
                        style={{backgroundColor: 'var(--success)'}}
                    />
                    DPS
                </span>
                <span className='font-mono font-medium'>{`${formatFull(point.dealt)} DPS`}</span>
            </p>
        </div>
    );
};

export const DpsChart = ({fights}: DpsChartProps): JSX.Element | null => {
    const points = dpsByDay(fights);
    if (points.length === 0) {
        return null;
    }
    return (
        <Section title='DPS by day'>
            <ChartContainer
                className='aspect-auto h-56 w-full'
                config={CONFIG}
            >
                <LineChart
                    accessibilityLayer
                    data={points}
                    margin={{bottom: 0, left: 0, right: 16, top: 12}}
                >
                    <CartesianGrid vertical={false} />
                    <XAxis
                        axisLine={false}
                        dataKey='day'
                        tick={TICK}
                        tickFormatter={(day: number) => `Day ${String(day)}`}
                        tickLine={false}
                    />
                    <YAxis
                        axisLine={false}
                        tick={TICK}
                        tickFormatter={(value: number) => formatNumber(value)}
                        tickLine={false}
                        width={44}
                    />
                    <ChartTooltip content={<DpsTooltip />} />
                    <Line
                        dataKey='dealt'
                        dot={{fill: 'var(--success)', r: 3.5, stroke: 'var(--card)', strokeWidth: 1.5}}
                        isAnimationActive={false}
                        stroke='var(--success)'
                        strokeWidth={2}
                        type='monotone'
                    />
                </LineChart>
            </ChartContainer>
        </Section>
    );
};
