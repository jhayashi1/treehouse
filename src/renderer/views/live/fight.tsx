import type {JSX, ReactNode} from 'react';

import {useState} from 'react';

import type {Sort} from '@/lib/sort';
import type {Stat} from '@/lib/symbols';

import {GainChips} from '@/components/item-gains';
import {ItemIcon} from '@/components/item-icon';
import {SortButton, SortHeader} from '@/components/sort-header';
import {CounterChips} from '@/components/stat-figure';
import {StatIcon} from '@/components/stat-icon';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {describeCounter, formatFull, isOtherCounter, percent, stars} from '@/lib/format';
import {gainsGiven, gainsInFight} from '@/lib/gains';
import {ariaSort, nextSort, sortLiveItems} from '@/lib/sort';
import {artilleryItems, barSegments, barTotal, dotTotal} from '@/lib/stage';
import {cn} from '@/lib/utils';

import type {DotDamage, HpBar, LiveItem, SpecialSlot} from '../../../shared/live';

import {ITEM_COUNTERS} from '../../../shared/live';
import {Panel} from './scenery';

interface DamagePanelProps {
    // True while combat is actively ticking, enabling trigger flashes.
    active?       : boolean;
    // Each item's stats before this fight began, by instance id.
    before        : ReadonlyMap<number, Record<string, number>>;
    // Each player item's lasting stats before this fight began, by instance id.
    beforeLasting?: ReadonlyMap<number, Record<string, number>>;
    // Status damage (burn, poison, bleed, shock) dealt by this side.
    dots?         : DotDamage;
    // What fatigue has dealt to each side, which is in neither side's total.
    fatigue       : number;
    items         : LiveItem[];
    marked?       : null | number;
    onMark?       : (slot: null | number) => void;
    slots?        : SpecialSlot[];
    title         : ReactNode;
    // All the damage this side has done, which can be more than its items account for.
    total         : number;
}

interface HealthProps {
    // The damage this side has dealt each second over the whole fight so far.
    average   : null | number;
    // Null in the moments when the game is setting the fight up.
    bar       : HpBar | null;
    // What is known of this side beyond its name, to stand right beside it.
    beside?   : ReactNode;
    name      : string;
    // Net health change each second of the fight over the last few seconds (signed).
    netHealth?: null | number;
    // The damage this side deals each second of the fight, once there is enough of it to tell.
    pace      : null | number;
    theirs?   : boolean;
}

interface ItemRowProps {
    active        : boolean;
    before        : ReadonlyMap<number, Record<string, number>>;
    beforeLasting?: ReadonlyMap<number, Record<string, number>>;
    item          : LiveItem;
    marked        : null | number;
    most          : number;
    onMark?       : (slot: null | number) => void;
    tower         : LiveItem[];
}

const formatNetHealth = (value: number): string => {
    const rounded = Math.round(value);
    if (rounded > 0) {
        return `+${formatFull(rounded)} HP/s`;
    }
    if (rounded < 0) {
        return `-${formatFull(Math.abs(rounded))} HP/s`;
    }
    return '0 HP/s';
};

// One side's health in the game's color for it. The real bar snaps immediately so the
// reading is never behind, while a translucent trail bar eases behind it on hits.
export const Health = ({average, bar, beside, name, netHealth = null, pace, theirs = false}: HealthProps): JSX.Element => {
    const netRounded = netHealth === null ? null : Math.round(netHealth);
    const fill = bar ? `${String(Math.min(Math.max(percent(bar.hp, bar.maxHp), 0), 100))}%` : '0%';
    return (
        <div className='min-w-0 flex-1'>
            <div className={cn('flex h-7 items-baseline gap-3', theirs && 'flex-row-reverse')}>
                <h2 className='truncate px-1 text-lg game-lettering'>{name}</h2>
                {beside}
                {pace !== null && (
                    <span
                        className='shrink-0 px-1 text-xs tabular-nums game-lettering'
                        title='Damage dealt each second of the combat, over the last few seconds'
                    >
                        {`${formatFull(Math.round(pace))} DPS`}
                    </span>
                )}
                {average !== null && (
                    <span
                        className='shrink-0 px-1 text-xs tabular-nums game-lettering'
                        title='Damage dealt each second, over the whole combat so far'
                    >
                        {`${formatFull(Math.round(average))} avg`}
                    </span>
                )}
                {netHealth !== null && netRounded !== null && (
                    <span
                        className={cn(
                            'shrink-0 px-1 text-xs tabular-nums game-lettering',
                            netRounded > 0 && 'text-success',
                            netRounded < 0 && 'text-destructive'
                        )}
                        title='Net health change each second of the combat, over the last few seconds (includes shielding, healing, status, and fatigue)'
                    >
                        {formatNetHealth(netHealth)}
                    </span>
                )}
            </div>
            <div
                aria-label={`${name}, health`}
                aria-valuemax={bar?.maxHp ?? 0}
                aria-valuemin={0}
                aria-valuenow={Math.max(bar?.hp ?? 0, 0)}
                className={cn('relative flex h-9 overflow-hidden rounded-md border-3 border-black/70 bg-well', theirs && 'justify-end')}
                role='meter'
            >
                {bar && (
                    <>
                        <span
                            aria-hidden
                            className={cn(
                                'pointer-events-none absolute inset-y-0 bg-[#f6d99a]/65 transition-[width] delay-75 duration-500 ease-out',
                                theirs ? 'right-0' : 'left-0'
                            )}
                            style={{width: fill}}
                        />
                        <span
                            className='relative z-10 h-full bg-linear-180 from-white/25 from-14% to-transparent to-14%'
                            style={{
                                backgroundColor: theirs ? 'var(--theirs)' : 'var(--yours)',
                                width          : fill,
                            }}
                        />
                        <span className='absolute inset-0 z-20 flex items-center justify-center gap-2 text-xl leading-none tabular-nums game-lettering lining-nums'>
                            {formatFull(Math.max(bar.hp, 0))}
                            <span className='text-sm'>{`of ${formatFull(bar.maxHp)}`}</span>
                        </span>
                    </>
                )}
            </div>
        </div>
    );
};

const ItemRow = ({active, before, beforeLasting, item, marked, most, onMark, tower}: ItemRowProps): JSX.Element => {
    const damage = item.counters.damageLog ?? 0;
    const triggers = item.counters.triggersLog ?? 0;
    const linked = marked === item.slot;
    const own = gainsInFight(before.get(item.id) ?? item.stats, item, beforeLasting?.get(item.id));
    const given = gainsGiven(item, tower, before, beforeLasting);
    const segments = barSegments(item.counters);
    const bar = (
        <span className='absolute right-0 bottom-0.5 left-10.5 flex h-1.5 overflow-hidden rounded-full bg-well'>
            {segments.map((segment) => (
                <span
                    className='block h-full transition-[width] duration-150 ease-out first:rounded-l-full last:rounded-r-full'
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
        <TableRow
            className={cn('group relative isolate h-13 border-0 transition-colors hover:bg-foreground/4', linked && 'row-linked')}
            onBlur={onMark
                ? (): void => {
                    onMark(null);
                }
                : undefined}
            onFocus={onMark
                ? (): void => {
                    onMark(item.slot);
                }
                : undefined}
            onMouseEnter={onMark
                ? (): void => {
                    onMark(item.slot);
                }
                : undefined}
            onMouseLeave={onMark
                ? (): void => {
                    onMark(null);
                }
                : undefined}
        >
            {/* The name takes what the figures leave over, and is cut short before a figure is. */}
            <TableCell className='w-full max-w-0 pt-0.5 pr-0 pb-2.5 pl-0'>
                {active && triggers > 0 && (
                    <span
                        aria-hidden
                        className='pointer-events-none absolute inset-0 -z-10 rounded-sm row-hit-flash'
                        key={triggers}
                    />
                )}
                <span className='flex items-center gap-2.5'>
                    <span
                        className='relative flex size-8 shrink-0 items-center justify-center rounded-sm socket'
                        data-rarity={item.rarity?.toLowerCase()}
                    >
                        <ItemIcon
                            className='size-7 tactile-sprite group-hover:-translate-y-0.5 group-hover:scale-105'
                            item={item.item}
                        />
                        {item.stars > 0 && (
                            <span className='absolute inset-x-0 -bottom-0.5 text-center text-[0.625rem] leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'>
                                {stars(item.stars)}
                            </span>
                        )}
                    </span>
                    <span className='min-w-0'>
                        <span className='block truncate text-sm leading-5 font-semibold'>{item.name}</span>
                        {/*
                          * What the item did and gained runs under its name across the whole row,
                          * with the row's numbers on the name's line. A figure that still does not
                          * fit wraps out of sight whole: half a number reads as another number.
                          */}
                        <span className='block h-5' />
                        <span className='absolute top-6 right-0 left-10.5 flex h-5 flex-wrap content-start items-center gap-x-2 overflow-hidden text-xs leading-5 text-muted-foreground empty:hidden'>
                            <CounterChips
                                className='contents'
                                counters={item.counters}
                            />
                            {(own.length > 0 || given.length > 0) && (
                                <GainChips
                                    className='contents'
                                    given={given}
                                    own={own}
                                />
                            )}
                        </span>
                    </span>
                </span>
            </TableCell>
            <TableCell className='hidden pt-0.5 pr-0 pb-2.5 pl-3 text-right align-top leading-5 text-muted-foreground tabular-nums @min-[60rem]:table-cell'>
                {formatFull(triggers)}
            </TableCell>
            <TableCell className={cn('pt-0.5 pr-0 pb-2.5 pl-3 text-right align-top text-base leading-5 tabular-nums', damage > 0 ? 'font-semibold' : 'text-muted-foreground')}>
                {formatFull(damage)}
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
            </TableCell>
        </TableRow>
    );
};

const DOT_ROWS: readonly {key: keyof DotDamage; label: string; stat: Stat}[] = [
    {key: 'burn', label: 'Burn', stat: 'burn'},
    {key: 'poison', label: 'Poison', stat: 'poison'},
    {key: 'bleed', label: 'Bleed', stat: 'bleedDamage'},
    {key: 'shock', label: 'Shock', stat: 'shock'},
];

// What each item in one tower has done so far, beside that tower.
export const DamagePanel = ({active = false, before, beforeLasting, dots, fatigue, items, marked = null, onMark, slots = [], title, total}: DamagePanelProps): JSX.Element => {
    const [sort, setSort] = useState<Sort>({descending: true, key: 'damageLog'});
    const onSort = (key: string): void => {
        // Names read best from the top; a counter is asked for its largest first.
        setSort((current) => nextSort(current, key, key !== 'name'));
    };
    // A counter stays on offer while the table is sorted by it, even once a new fight has cleared it.
    // Bleed and bleed damage share a single bleed sort icon.
    const others = ITEM_COUNTERS
        .filter((name) => isOtherCounter(name)
            && name !== 'bleedDamageLog'
            && (sort.key === name
                || items.some((item) => (item.counters[name] ?? 0) > 0
                    || (name === 'bleedLog' && (item.counters.bleedDamageLog ?? 0) > 0))))
        .map(describeCounter);
    const most = Math.max(1, ...items.map((item) => barTotal(item.counters)));
    const itemTotal = items.reduce((sum, item) => sum + (item.counters.damageLog ?? 0), 0);
    const itemBleed = items.reduce((sum, item) => sum + (item.counters.bleedDamageLog ?? 0), 0);
    const itemShock = items.reduce((sum, item) => sum + (item.counters.shockDmgLog ?? 0), 0);
    // Fall back to item-level bleed/shock totals when the HP bar does not track them (e.g. Oak dummy).
    const effectiveDots: DotDamage = {
        bleed : Math.max(dots?.bleed ?? 0, itemBleed),
        burn  : dots?.burn ?? 0,
        poison: dots?.poison ?? 0,
        shock : Math.max(dots?.shock ?? 0, itemShock),
    };
    const activeDots = DOT_ROWS.filter((row) => effectiveDots[row.key] > 0);
    const displayTotal = Math.max(total, itemTotal + dotTotal(effectiveDots));
    const uncredited = Math.max(0, displayTotal - itemTotal - dotTotal(effectiveDots));
    const artillery = artilleryItems(items, slots);
    return (
        <Panel
            end={(
                <span className='flex shrink-0 items-center gap-1.5 text-xl font-semibold tabular-nums'>
                    <StatIcon
                        className='size-5.5'
                        stat='damage'
                    />
                    {formatFull(displayTotal)}
                </span>
            )}
            title={title}
        >
            {/* The columns are as wide as their figures, which have no upper limit late in a run. */}
            <Table>
                <TableHeader
                    className='[&_button]:mx-0 [&_button]:min-h-6 [&_tr:first-child_button]:pr-0 [&_tr:first-child_button]:pl-1 [&_button]:text-xs [&_tr]:border-0'
                    hidden={items.length === 0}
                >
                    <TableRow className='hover:bg-transparent'>
                        <SortHeader
                            className='h-7 p-0 pl-9.5'
                            column='name'
                            onSort={onSort}
                            sort={sort}
                        >
                            Item
                        </SortHeader>
                        <SortHeader
                            align='right'
                            className='hidden h-7 min-w-12 p-0 @min-[60rem]:table-cell @min-[72rem]:min-w-18'
                            column='triggersLog'
                            onSort={onSort}
                            sort={sort}
                        >
                            <StatIcon
                                className='size-4'
                                stat='triggers'
                            />
                        </SortHeader>
                        <SortHeader
                            align='right'
                            className='h-7 min-w-19 p-0 @min-[60rem]:min-w-20'
                            column='damageLog'
                            onSort={onSort}
                            sort={sort}
                        >
                            <StatIcon
                                className='size-4'
                                stat='damage'
                            />
                        </SortHeader>
                    </TableRow>
                    <TableRow className='hover:bg-transparent'>
                        <TableHead
                            aria-sort={ariaSort(sort, others.some((counter) => counter.name === sort.key))}
                            className='h-7 p-0 pl-10.5 normal-case'
                            colSpan={3}
                        >
                            <span className='flex flex-wrap items-center'>
                                <span className={cn('sr-only text-xs font-normal', others.length > 0 && '@min-[72rem]:not-sr-only @min-[72rem]:mr-1')}>Effects</span>
                                {others.map((counter) => (
                                    <SortButton
                                        className='gap-0.5 px-0.5 @min-[72rem]:px-1'
                                        column={counter.name}
                                        key={counter.name}
                                        onSort={onSort}
                                        quiet
                                        sort={sort}
                                    >
                                        {counter.stat
                                            ? (
                                                <StatIcon
                                                    label={counter.label}
                                                    stat={counter.stat}
                                                />
                                            )
                                            : counter.label}
                                    </SortButton>
                                ))}
                            </span>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {sortLiveItems(items, sort).map((item) => (
                        <ItemRow
                            active={active}
                            before={before}
                            beforeLasting={beforeLasting}
                            item={item}
                            key={item.id}
                            marked={marked}
                            most={most}
                            onMark={onMark}
                            tower={items}
                        />
                    ))}
                    {activeDots.map((row) => (
                        <TableRow
                            className='h-9 border-0 hover:bg-transparent'
                            key={row.key}
                        >
                            <TableCell className='w-full max-w-0 py-0 pr-0 pl-10.5 text-sm leading-4 font-semibold'>
                                <span className='inline-flex items-center gap-1.5'>
                                    <StatIcon
                                        bare
                                        className='size-4'
                                        stat={row.stat}
                                    />
                                    {row.label}
                                </span>
                            </TableCell>
                            <TableCell className='hidden @min-[60rem]:table-cell' />
                            <TableCell className='py-0 pr-0 pl-3 text-right text-base font-semibold tabular-nums'>{formatFull(effectiveDots[row.key])}</TableCell>
                        </TableRow>
                    ))}
                    {fatigue > 0 && (
                        <TableRow className='h-9 border-0 hover:bg-transparent'>
                            <TableCell className='w-full max-w-0 py-0 pr-0 pl-10.5 text-sm leading-4 font-semibold'>
                                <span className='inline-flex items-center gap-1.5'>
                                    <StatIcon
                                        bare
                                        className='size-4'
                                        stat='fatigue'
                                    />
                                    Fatigue
                                </span>
                            </TableCell>
                            <TableCell className='hidden @min-[60rem]:table-cell' />
                            <TableCell className='py-0 pr-0 pl-3 text-right text-base font-semibold tabular-nums'>{formatFull(fatigue)}</TableCell>
                        </TableRow>
                    )}
                    {uncredited > 0 && (
                        <TableRow className='h-9 border-0 hover:bg-transparent'>
                            <TableCell className='w-full max-w-0 py-0 pr-0 pl-10.5 text-sm leading-4 font-semibold'>
                                {artillery.length > 0
                                    ? (
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <span
                                                    className='cursor-help underline decoration-muted-foreground/50 decoration-dotted underline-offset-3 outline-none focus-visible:ring-2 focus-visible:ring-ring'
                                                    tabIndex={0}
                                                >
                                                    Other damage
                                                </span>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                {`Includes Artillery Slot bolts from ${artillery.map((item) => item.name).join(', ')} (and any bleed they trigger), which the game does not log separately.`}
                                            </TooltipContent>
                                        </Tooltip>
                                    )
                                    : 'Other damage'}
                            </TableCell>
                            <TableCell className='hidden @min-[60rem]:table-cell' />
                            <TableCell className='py-0 pr-0 pl-3 text-right text-base font-semibold tabular-nums'>{formatFull(uncredited)}</TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </Panel>
    );
};
