import type {JSX} from 'react';

import {useState} from 'react';
import {CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {DamageHistory, DamageView, HistoryMetric} from '@/lib/damage-history';

import {ItemDetails} from '@/components/game/item-details';
import {ItemIcon} from '@/components/game/item-icon';
import {Section} from '@/components/section';
import {Segmented} from '@/components/segmented';
import {ChartContainer, ChartTooltip} from '@/components/ui/chart';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {availableMetrics, chartPoints, damageHistory, dayFigures, isMarked, METRIC_LABELS} from '@/lib/damage-history';
import {formatNumber, stars} from '@/lib/format';
import {statsInRun} from '@/lib/item-stats';
import {cn} from '@/lib/utils';

import type {FightRecord} from '../../../shared/live';
import type {BuildItem} from '../../../shared/types';

interface DamageChartProps {
    // The run's final build, for the stats of an item no recorded fight has stats for.
    build : BuildItem[];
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

// Five-point star centered at (0, 0) for marking where an item gained a star.
const STAR_PATH = 'M0 -11.5L2.88 -3.96L10.94 -3.56L4.66 1.52L6.76 9.3L0 4.9L-6.76 9.3L-4.66 1.52L-10.94 -3.56L-2.88 -3.96Z';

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
    const dayIndex = history.days.indexOf(day);
    const starredByKey = new Map(history.series.map((line) => [line.key, line.starred[dayIndex] ?? null]));
    return (
        <div className='min-w-40 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl'>
            <p className='mb-1 font-medium'>{`Day ${String(day)}`}</p>
            <ul className='flex flex-col gap-1'>
                {figures.map((figure) => {
                    const starred = starredByKey.get(figure.key) ?? null;
                    return (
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
                                {starred !== null && <span className='text-gold'>{stars(starred)}</span>}
                            </span>
                            <span className='font-mono font-medium tabular-nums'>{formatNumber(figure.value)}</span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

export const DamageChart = ({build, fights}: DamageChartProps): JSX.Element | null => {
    const metrics = availableMetrics(fights, null);
    const [selectedMetric, setSelectedMetric] = useState<HistoryMetric>('damage');
    const [includeBleed, setIncludeBleed] = useState(true);
    const [view, setView] = useState<DamageView>('each');
    const [focused, setFocused] = useState<null | string>(null);
    const metric = metrics.includes(selectedMetric) ? selectedMetric : (metrics[0] ?? 'damage');
    const history = damageHistory(fights, null, metric, includeBleed);
    if (history.series.length === 0) {
        return null;
    }

    const label = METRIC_LABELS[metric];
    const points = chartPoints(history, view);
    const config: ChartConfig = Object.fromEntries(
        history.series.map((line) => [`done:${line.key}`, {color: colorOf(line.slot), label: line.name}])
    );

    return (
        <Section
            action={(
                <div className='flex flex-wrap items-center gap-3'>
                    {metric === 'damage' && (
                        <label className='flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground select-none'>
                            <Switch
                                checked={includeBleed}
                                onCheckedChange={setIncludeBleed}
                            />
                            Include bleed
                        </label>
                    )}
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
                        axisLine={false}
                        tick={TICK}
                        tickFormatter={(value: number) => formatNumber(value)}
                        tickLine={false}
                        width={44}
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
                                    if (index === undefined || cx === undefined || cy === undefined) {
                                        return <g key={`${line.key}-${String(index ?? -1)}`} />;
                                    }
                                    const starred = line.starred[index] ?? null;
                                    if (starred !== null) {
                                        return (
                                            <g
                                                key={`${line.key}-${String(index)}`}
                                                opacity={dimmed ? 0.25 : 1}
                                                transform={`translate(${String(cx)}, ${String(cy)})`}
                                            >
                                                <title>{`${line.name} ${stars(starred)}`}</title>
                                                <path
                                                    d={STAR_PATH}
                                                    fill='var(--gold)'
                                                    stroke='var(--card)'
                                                    strokeLinejoin='round'
                                                    strokeWidth={1.5}
                                                />
                                            </g>
                                        );
                                    }
                                    if (!isMarked(line[view], index)) {
                                        return <g key={`${line.key}-${String(index)}`} />;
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
                    const button = (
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
                    );
                    return (
                        <li key={line.key}>
                            {line.item === null
                                ? button
                                : (
                                    <Tooltip>
                                        <TooltipTrigger asChild>{button}</TooltipTrigger>
                                        {/* Below, so that it does not cover the line it picks out. */}
                                        <TooltipContent side='bottom'>
                                            <ItemDetails
                                                name={line.name}
                                                stars={row?.stars ?? 0}
                                                stats={statsInRun(fights, build, {item: line.item, stars: row?.stars ?? 0})}
                                            />
                                        </TooltipContent>
                                    </Tooltip>
                                )}
                        </li>
                    );
                })}
            </ul>
        </Section>
    );
};
