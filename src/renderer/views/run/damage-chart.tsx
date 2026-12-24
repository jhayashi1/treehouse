import type {JSX} from 'react';

import {useState} from 'react';
import {CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {DamageHistory, DamageView, HistoryMetric} from '@/lib/damage-history';

import {ItemIcon} from '@/components/item-icon';
import {Section} from '@/components/section';
import {Segmented} from '@/components/segmented';
import {ChartContainer, ChartTooltip} from '@/components/ui/chart';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {availableMetrics, chartPoints, damageHistory, dayFigures, isMarked, METRIC_LABELS} from '@/lib/damage-history';
import {formatNumber} from '@/lib/format';
import {cn} from '@/lib/utils';

import type {FightRecord} from '../../../shared/live';

interface DamageChartProps {
    fights: FightRecord[];
}

interface DayTooltipProps {
    active? : boolean;
    history : DamageHistory;
    label?  : number | string;
    view    : DamageView;
}

interface DotProps {
    cx?   : number;
    cy?   : number;
    index?: number;
}

const VIEWS: {label: string; value: DamageView}[] = [
    {label: 'Per day', value: 'each'},
    {label: 'Cumulative', value: 'total'},
];

const PALETTE = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--violet)',
];

const TICK = {fill: 'var(--muted-foreground)'};

const logTicks = (max: number): number[] => {
    const top = Math.max(10, 10 ** Math.ceil(Math.log10(Math.max(max, 1))));
    const ticks: number[] = [];
    for (let value = 1; value <= top; value *= 10) {
        ticks.push(value);
    }
    return ticks;
};

const colorOf = (slot: null | number): string => (slot === null ? 'var(--muted-foreground)' : PALETTE[slot % PALETTE.length]);

const DayTooltip = ({active, history, label, view}: DayTooltipProps): JSX.Element | null => {
    if (!active || label === undefined) {
        return null;
    }
    const day = Number(label);
    const figures = dayFigures(history, view, day);
    if (figures.length === 0) {
        return null;
    }
    const colors = new Map(history.series.map((line) => [line.key, colorOf(line.slot)]));
    return (
        <div className='min-w-40 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl'>
            <p className='mb-1 font-medium'>{`Day ${String(day)}`}</p>
            <ul className='flex flex-col gap-1'>
                {figures.map((figure) => (
                    <li
                        className='flex items-center justify-between gap-4'
                        key={figure.key}
                    >
                        <span className='flex items-center gap-1.5 text-muted-foreground'>
                            <span
                                className='size-2 shrink-0 rounded-full'
                                style={{backgroundColor: colors.get(figure.key)}}
                            />
                            {figure.name}
                        </span>
                        <span className='font-mono font-medium tabular-nums'>{formatNumber(figure.value)}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
};

export const DamageChart = ({fights}: DamageChartProps): JSX.Element | null => {
    const metrics = availableMetrics(fights, null);
    const [selectedMetric, setSelectedMetric] = useState<HistoryMetric>('damage');
    const [view, setView] = useState<DamageView>('each');
    const [focused, setFocused] = useState<null | string>(null);
    const metric = metrics.includes(selectedMetric) ? selectedMetric : (metrics[0] ?? 'damage');
    const history = damageHistory(fights, null, metric);
    if (history.series.length === 0) {
        return null;
    }

    const label = METRIC_LABELS[metric];
    const rawPoints = chartPoints(history, view);
    const maxVal = Math.max(1, ...history.series.flatMap((line) => line[view].filter((value): value is number => value !== null)));
    const ticks = logTicks(maxVal);
    // Log scale cannot plot 0; clamp to 1 while tooltips still read exact figures from dayFigures().
    const points = rawPoints.map((row) => Object.fromEntries(
        Object.entries(row).map(([key, value]) => [key, key === 'day' || value === null ? value : Math.max(1, value)])
    ));
    const config: ChartConfig = Object.fromEntries(
        history.series.map((line) => [`done:${line.key}`, {color: colorOf(line.slot), label: line.name}])
    );

    return (
        <Section
            action={(
                <div className='flex items-center gap-2'>
                    {metrics.length > 1 && (
                        <Select
                            onValueChange={(value) => {
                                setSelectedMetric(value as HistoryMetric);
                                setFocused(null);
                            }}
                            value={metric}
                        >
                            <SelectTrigger
                                aria-label='Chart stat'
                                className='h-8 w-38 bg-well text-xs dark:bg-well'
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {metrics.map((option) => (
                                    <SelectItem
                                        key={option}
                                        value={option}
                                    >
                                        {METRIC_LABELS[option]}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    <Segmented
                        label='Chart mode'
                        onChange={setView}
                        options={VIEWS}
                        tone='amber'
                        value={view}
                    />
                </div>
            )}
            description={view === 'each'
                ? `${label} for each tower item in every recorded fight.${metric === 'damage' ? ' Includes bleed damage.' : ''}`
                : `Running total of each tower item's ${label.toLowerCase()} across the run.`}
            title={`${label} by day`}
        >
            <ChartContainer
                className='aspect-auto h-64 w-full'
                config={config}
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
                        allowDataOverflow
                        axisLine={false}
                        domain={[1, ticks[ticks.length - 1]]}
                        scale='log'
                        tick={TICK}
                        tickFormatter={(value: number) => formatNumber(value)}
                        tickLine={false}
                        ticks={ticks}
                        width={48}
                    />
                    <ChartTooltip
                        content={({active, label}) => (
                            <DayTooltip
                                active={active}
                                history={history}
                                label={label}
                                view={view}
                            />
                        )}
                    />
                    {history.series.map((line) => {
                        const color = colorOf(line.slot);
                        const dimmed = focused !== null && focused !== line.key;
                        return (
                            <Line
                                connectNulls={false}
                                dataKey={`done:${line.key}`}
                                dot={({cx, cy, index}: DotProps) => {
                                    if (index === undefined || !isMarked(line[view], index) || cx === undefined || cy === undefined) {
                                        return <g key={`${line.key}-${String(index ?? -1)}`} />;
                                    }
                                    return (
                                        <circle
                                            cx={cx}
                                            cy={cy}
                                            fill={color}
                                            key={`${line.key}-${String(index)}`}
                                            opacity={dimmed ? 0.25 : 1}
                                            r={3.5}
                                            stroke='var(--card)'
                                            strokeWidth={1.5}
                                        />
                                    );
                                }}
                                isAnimationActive={false}
                                key={line.key}
                                stroke={color}
                                strokeDasharray={line.slot === null ? '4 4' : undefined}
                                strokeOpacity={dimmed ? 0.2 : 1}
                                strokeWidth={focused === line.key ? 3 : 2}
                                type='monotone'
                            />
                        );
                    })}
                </LineChart>
            </ChartContainer>
            <ul className='mt-3 flex flex-wrap gap-2'>
                {history.series.map((line) => {
                    const row = history.rows.find((entry) => entry.item === line.item);
                    const total = row?.total ?? line.total.findLast((value) => value !== null) ?? 0;
                    const active = focused === line.key;
                    return (
                        <li key={line.key}>
                            <button
                                className={cn(
                                    'flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-opacity well',
                                    focused !== null && !active && 'opacity-45'
                                )}
                                onBlur={() => {
                                    setFocused(null);
                                }}
                                onClick={() => {
                                    setFocused((current) => (current === line.key ? null : line.key));
                                }}
                                onFocus={() => {
                                    setFocused(line.key);
                                }}
                                onMouseEnter={() => {
                                    setFocused(line.key);
                                }}
                                onMouseLeave={() => {
                                    setFocused(null);
                                }}
                                type='button'
                            >
                                <span
                                    className='size-2 shrink-0 rounded-full'
                                    style={{backgroundColor: colorOf(line.slot)}}
                                />
                                {line.item !== null && (
                                    <ItemIcon
                                        className='size-4'
                                        item={line.item}
                                    />
                                )}
                                <span className='font-medium'>{line.name}</span>
                                <span className='text-muted-foreground tabular-nums'>{formatNumber(total)}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </Section>
    );
};
