import type {JSX, ReactNode} from 'react';

import {useState} from 'react';
import {Area, AreaChart, Bar, BarChart, BarStack, CartesianGrid, ReferenceDot, useXAxisScale, useYAxisScale, XAxis, YAxis} from 'recharts';

import type {ChartConfig} from '@/components/ui/chart';
import type {CombatGold, DayGold, DayIncome, GoldBreakdown, Spending} from '@/lib/gold';
import type {GoldSeries, GoldSeriesPoint, ItemAmount} from '@/lib/run-detail';

import {ItemIcon} from '@/components/game/item-icon';
import {Section} from '@/components/section';
import {Segmented} from '@/components/segmented';
import {ChartContainer, ChartTooltip} from '@/components/ui/chart';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {formatFull, formatNumber, percent} from '@/lib/format';
import {goldBreakdown, incomeByDay, purchasesOn, SPENDING, sumGold} from '@/lib/gold';
import {useIcons} from '@/lib/queries';
import {roundedStep} from '@/lib/rounded-step';
import {goldSeries} from '@/lib/run-detail';

import type {FightRecord, RunEvent} from '../../../shared/live';
import type {GoldPoint, RunSummary} from '../../../shared/types';

interface ChartProps {
    income: DayIncome[];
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

interface KeyProps {
    children: ReactNode;
    color   : string;
    // A line for the gold held, a bar for what a day paid.
    mark    : 'bar' | 'line';
}

interface LegendProps {
    income: DayIncome[];
}

interface MakerProps extends ItemAmount {
    // The only item that made any, so its amount is the figure beside it.
    alone: boolean;
}

interface ReadingProps {
    income?: DayIncome;
    point? : GoldSeriesPoint;
}

interface SpendingChartProps {
    days  : DayGold[];
    events: RunEvent[];
}

interface SpendingReadingProps {
    day?  : DayGold;
    events: RunEvent[];
}

interface SpentProps {
    breakdown: GoldBreakdown;
    children?: ReactNode;
}

type View = 'held' | 'spent';

const VIEWS: {label: string; value: View}[] = [
    {label: 'Held', value: 'held'},
    {label: 'Spent', value: 'spent'},
];

const GOLD = 'var(--chart-4)';
const INCOME = 'var(--chart-1)';
const FROM_ITEMS = 'var(--chart-3)';

const CONFIG = {gold: {color: GOLD, label: 'Gold'}} satisfies ChartConfig;

// The library's own grey is too dark to read on a card.
const TICK = {fill: 'var(--muted-foreground)'};

// Gold moves in jumps, so the line stays a step. Its corners are rounded by this many pixels.
const STEP = roundedStep(5);

// A day's income bar, in pixels: how wide it is, how round its top, the gap that parts what
// items added from the rest, and the least height that part is drawn at so it can be seen.
const BAR = 5;
const BAR_ROUND = 2;
const BAR_GAP = 2;
const BAR_LEAST = 2;

const SPEND_STYLE: Record<Spending, {color: string; label: string}> = {
    items   : {color: 'var(--chart-4)', label: 'Items'},
    levels  : {color: 'var(--violet)', label: 'Levels'},
    other   : {color: 'var(--chart-1)', label: 'Other'},
    rerolls : {color: 'var(--chart-5)', label: 'Rerolls'},
    upgrades: {color: 'var(--chart-3)', label: 'Upgrades'},
};

// The widest a day's spending bar is drawn, in pixels, and how round its top is.
const SPEND_BAR = 40;
const SPEND_ROUND = 4;

// An upright bar that is square at its foot and, when it is the top of its column, round there.
const column = (left: number, top: number, foot: number, round: number): string => {
    const right = left + BAR;
    const corner = Math.min(round, foot - top);
    return `M${String(left)},${String(foot)}V${String(top + corner)}Q${String(left)},${String(top)} ${String(left + corner)},${String(top)}`
        + `H${String(right - corner)}Q${String(right)},${String(top)} ${String(right)},${String(top + corner)}V${String(foot)}Z`;
};

// Each day's income as a thin bar where the day begins, on the gold line's own scale. What
// the player's items added to it is the top of the bar, in its own color.
const IncomeBars = ({income, series}: ChartProps): JSX.Element | null => {
    const x = useXAxisScale();
    const y = useYAxisScale();
    if (!x || !y) {
        return null;
    }
    return (
        <g aria-hidden>
            {income.map((day) => {
                const middle = x(series.points.find((point) => point.day === day.day)?.index);
                const foot = y(0);
                const top = y(day.paid);
                if (middle === undefined || foot === undefined || top === undefined) {
                    return null;
                }
                const left = middle - BAR / 2;
                const itemsFoot = day.fromItems > 0 ? Math.min(Math.max(y(day.paid - day.fromItems) ?? top, top + BAR_LEAST), foot) : top;
                const restTop = itemsFoot > top ? itemsFoot + BAR_GAP : top;
                return (
                    <g key={day.day}>
                        {restTop < foot && (
                            <path
                                d={column(left, restTop, foot, itemsFoot > top ? 0 : BAR_ROUND)}
                                fill={INCOME}
                            />
                        )}
                        {itemsFoot > top && (
                            <path
                                d={column(left, top, itemsFoot, BAR_ROUND)}
                                fill={FROM_ITEMS}
                            />
                        )}
                    </g>
                );
            })}
        </g>
    );
};

const Key = ({children, color, mark}: KeyProps): JSX.Element => (
    <li className='flex items-center gap-1.5'>
        <span
            className={mark === 'line' ? 'h-0.5 w-3 rounded-full' : 'h-2.5 w-1 rounded-t-[2px]'}
            style={{backgroundColor: color}}
        />
        {children}
    </li>
);

// Only once there is more than the gold line to tell apart.
const Legend = ({income}: LegendProps): JSX.Element | null => (income.length === 0
    ? null
    : (
        <ul className='flex flex-wrap items-center gap-x-3 gap-y-1'>
            <Key
                color={GOLD}
                mark='line'
            >
                Gold
            </Key>
            <Key
                color={INCOME}
                mark='bar'
            >
                Income
            </Key>
            {income.some((day) => day.fromItems > 0) && (
                <Key
                    color={FROM_ITEMS}
                    mark='bar'
                >
                    From items
                </Key>
            )}
        </ul>
    ));

// What the pointer is over: the gold held at that reading, and what its day paid.
const Reading = ({income, point}: ReadingProps): JSX.Element | null => {
    if (!point) {
        return null;
    }
    const rows = [
        {color: GOLD, label: 'Gold', value: point.gold},
        ...income ? [{color: INCOME, label: 'Income', value: income.paid}] : [],
        ...income && income.fromItems > 0 ? [{color: FROM_ITEMS, label: 'From items', value: income.fromItems}] : [],
    ];
    return (
        <div className='min-w-32 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl'>
            <p className='mb-1 font-medium'>{`Day ${String(point.day)}`}</p>
            <ul className='flex flex-col gap-1'>
                {rows.map((row) => (
                    <li
                        className='flex items-center justify-between gap-4'
                        key={row.label}
                    >
                        <span className='flex items-center gap-1.5 text-muted-foreground'>
                            <span
                                className='h-0.5 w-2.5 shrink-0 rounded-full'
                                style={{backgroundColor: row.color}}
                            />
                            {row.label}
                        </span>
                        <span className='font-mono font-medium tabular-nums'>{formatFull(row.value)}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
};

const GoldChart = ({income, series}: ChartProps): JSX.Element => {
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
                    content={({active, payload}) => {
                        const point = active ? payload[0]?.payload as GoldSeriesPoint | undefined : undefined;
                        return (
                            <Reading
                                income={income.find((day) => day.day === point?.day)}
                                point={point}
                            />
                        );
                    }}
                />
                <IncomeBars
                    income={income}
                    series={series}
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

// What the pointer is over: what the day's gold went on, and the items it bought.
const SpendingReading = ({day, events}: SpendingReadingProps): JSX.Element | null => {
    if (!day) {
        return null;
    }
    return (
        <div className='min-w-40 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl'>
            <p className='mb-1 flex justify-between gap-4 font-medium'>
                {`Day ${String(day.day)}`}
                <span className='font-mono tabular-nums'>{formatFull(sumGold(day.spent))}</span>
            </p>
            <ul className='flex flex-col gap-1'>
                {SPENDING.filter((kind) => day.spent[kind] > 0).map((kind) => (
                    <li key={kind}>
                        <span className='flex items-center justify-between gap-4'>
                            <span className='flex items-center gap-1.5 text-muted-foreground'>
                                <span
                                    className='size-2 shrink-0 rounded-full'
                                    style={{backgroundColor: SPEND_STYLE[kind].color}}
                                />
                                {SPEND_STYLE[kind].label}
                            </span>
                            <span className='font-mono font-medium tabular-nums'>{formatFull(day.spent[kind])}</span>
                        </span>
                        {kind === 'items' && (
                            <ul className='mt-1 flex flex-col gap-0.5 pl-3.5'>
                                {purchasesOn(events, day.day).map((purchase) => (
                                    <li
                                        className='flex items-center justify-between gap-4 text-muted-foreground'
                                        key={purchase.item}
                                    >
                                        <span className='flex items-center gap-1.5'>
                                            <ItemIcon
                                                className='size-4'
                                                item={purchase.item}
                                            />
                                            {purchase.count > 1 ? `${purchase.name} \u00d7${String(purchase.count)}` : purchase.name}
                                        </span>
                                        <span className='font-mono tabular-nums'>{formatFull(purchase.cost)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
};

// Each day's spending as one bar, in a color for each thing the gold went on. The breakdown
// under the chart names the colors.
const SpendingChart = ({days, events}: SpendingChartProps): JSX.Element => (
    <ChartContainer
        className='aspect-auto min-h-52 w-full flex-1'
        config={SPEND_STYLE}
    >
        <BarChart
            accessibilityLayer
            barCategoryGap='20%'
            data={days}
            margin={{bottom: 0, left: 0, right: 16, top: 12}}
        >
            <CartesianGrid vertical={false} />
            <XAxis
                axisLine={false}
                dataKey='day'
                minTickGap={16}
                tick={TICK}
                tickFormatter={(day: number) => `Day ${String(day)}`}
                tickLine={false}
            />
            <YAxis
                axisLine={false}
                tick={TICK}
                tickFormatter={(value: number) => formatNumber(value)}
                tickLine={false}
                width={40}
            />
            <ChartTooltip
                content={({active, payload}) => (
                    <SpendingReading
                        day={active ? payload[0]?.payload as DayGold | undefined : undefined}
                        events={events}
                    />
                )}
                cursor={{fill: 'var(--foreground)', fillOpacity: 0.05, stroke: 'none'}}
            />
            <BarStack radius={[SPEND_ROUND, SPEND_ROUND, 0, 0]}>
                {SPENDING.map((kind) => (
                    <Bar
                        dataKey={(day: DayGold) => day.spent[kind]}
                        fill={SPEND_STYLE[kind].color}
                        isAnimationActive={false}
                        key={kind}
                        maxBarSize={SPEND_BAR}
                        name={SPEND_STYLE[kind].label}
                        stroke='var(--card)'
                        strokeWidth={1}
                    />
                ))}
            </BarStack>
        </BarChart>
    </ChartContainer>
);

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
                <span className='text-xs font-semibold tabular-nums'>{`${formatNumber(breakdown.totalSpent)} spent`}</span>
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
    const [chosen, setChosen] = useState<View>('held');
    const series = goldSeries(gold);
    const breakdown = goldBreakdown(events, fights, run);
    const drawn = series.points.length > 1;
    // A day's income is drawn where the day begins, so only for the days on the chart.
    const income = incomeByDay(events, fights).filter((day) => drawn && series.points.some((point) => point.day === day.day));
    const {peak} = series;
    const hasSpending = sumGold(breakdown.spent) > 0;
    const view = hasSpending ? chosen : 'held';
    return (
        <Section
            action={(
                <div className='flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums'>
                    {view === 'held' && <Legend income={income} />}
                    {view === 'held' && peak && (
                        <dl className='flex gap-1'>
                            <dt>Peak</dt>
                            <dd>
                                <span className='font-semibold text-gold'>{formatNumber(peak.gold)}</span>
                                {` on day ${String(peak.day)}`}
                            </dd>
                        </dl>
                    )}
                    {hasSpending && (
                        <Segmented
                            label='Gold chart'
                            onChange={setChosen}
                            options={VIEWS}
                            tone='amber'
                            value={view}
                        />
                    )}
                </div>
            )}
            className='flex flex-col [&>:last-child]:flex [&>:last-child]:flex-1 [&>:last-child]:flex-col [&>:last-child]:gap-4'
            title='Gold'
        >
            {view === 'spent' && (
                <SpendingChart
                    days={breakdown.days}
                    events={events}
                />
            )}
            {view === 'held' && (drawn
                ? (
                    <GoldChart
                        income={income}
                        series={series}
                    />
                )
                : <p className='text-sm text-muted-foreground'>Not enough of this run was recorded to draw its gold.</p>)}
            <Spent breakdown={breakdown}>
                <Earned breakdown={breakdown} />
            </Spent>
        </Section>
    );
};
