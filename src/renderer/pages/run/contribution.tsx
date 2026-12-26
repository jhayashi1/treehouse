import type {JSX} from 'react';

import {motion} from 'motion/react';
import {useState} from 'react';

import type {Lens} from '@/lib/run-detail';

import {ItemHint} from '@/components/game/item-details';
import {ItemIcon} from '@/components/game/item-icon';
import {CounterChips} from '@/components/game/stat-figure';
import {Section} from '@/components/section';
import {Segmented} from '@/components/segmented';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {formatFull, formatNumber, percent, plural, stars} from '@/lib/format';
import {statsInRun} from '@/lib/item-stats';
import {itemTotals, rankItems} from '@/lib/run-detail';

import type {FightRecord} from '../../../shared/live';
import type {BuildItem} from '../../../shared/types';

interface ContributionProps {
    // The run's final build, for the stats of an item no recorded fight has stats for.
    build : BuildItem[];
    fights: FightRecord[];
}

const LENSES: {label: string; value: Lens}[] = [
    {label: 'Damage', value: 'damage'},
    {label: 'Shield and healing', value: 'shield'},
    {label: 'Triggers', value: 'triggers'},
];

const SEGMENTS: Record<Lens, readonly {color: string; key: string; label: string}[]> = {
    damage: [
        {color: 'oklch(0.72 0.17 50)', key: 'damageLog', label: 'Damage'},
        {color: 'oklch(0.64 0.21 25)', key: 'bleedDamageLog', label: 'Bleed damage'},
        {color: 'var(--violet)', key: 'shockDmgLog', label: 'Shock damage'},
        {color: 'oklch(0.86 0.05 70)', key: 'artilleryLog', label: 'Artillery'},
    ],
    shield: [
        {color: 'var(--chart-1)', key: 'shieldLog', label: 'Shield'},
        {color: 'var(--gold)', key: 'healLog', label: 'Healing'},
        {color: 'var(--success)', key: 'maxhpLog', label: 'Max HP gained'},
    ],
    triggers: [
        {color: 'var(--violet)', key: 'triggersLog', label: 'Triggers'},
    ],
};

const BAR_EASE = [0.22, 1, 0.36, 1] as const;

export const Contribution = ({build, fights}: ContributionProps): JSX.Element => {
    const [lens, setLens] = useState<Lens>('damage');
    const ranked = rankItems(itemTotals(fights), lens);
    const most = Math.max(1, ...ranked.map((total) => total.value));
    return (
        <Section
            action={(
                <Segmented
                    label='Compare items by'
                    onChange={setLens}
                    options={LENSES}
                    tone='amber'
                    value={lens}
                />
            )}
            title='Item breakdown'
        >
            {ranked.length === 0
                ? <p className='text-sm text-muted-foreground'>None of the combats were recorded item by item.</p>
                : (
                    <ol className='flex flex-col gap-1.5'>
                        {ranked.map((total) => {
                            const activeSegments = SEGMENTS[lens]
                                .map((segment) => ({...segment, amount: total.counters[segment.key] ?? 0}))
                                .filter((segment) => segment.amount > 0);
                            const bar = (
                                <span className='flex h-2 overflow-hidden rounded-full bg-secondary'>
                                    {activeSegments.map((segment) => (
                                        <motion.span
                                            animate={{width: `${String(percent(segment.amount, most))}%`}}
                                            className='block h-full first:rounded-l-full last:rounded-r-full'
                                            initial={{width: 0}}
                                            key={segment.key}
                                            style={{backgroundColor: segment.color}}
                                            transition={{duration: 0.42, ease: BAR_EASE}}
                                        />
                                    ))}
                                </span>
                            );
                            return (
                                <li
                                    className='group grid grid-cols-[minmax(9rem,13rem)_minmax(5rem,1fr)_4rem_4rem_minmax(8rem,17rem)] items-center gap-x-4 rounded-lg px-3 py-1.5 text-sm well tactile-row'
                                    key={total.item}
                                >
                                    <ItemHint
                                        className='flex min-w-0 items-center gap-2 justify-self-start font-medium'
                                        name={total.name}
                                        stars={total.stars}
                                        stats={statsInRun(fights, build, total)}
                                    >
                                        <ItemIcon
                                            className='size-7 tactile-sprite'
                                            item={total.item}
                                        />
                                        <span className='truncate'>{total.name}</span>
                                        {total.stars > 0 && <span className='shrink-0 text-gold'>{stars(total.stars)}</span>}
                                    </ItemHint>
                                    {activeSegments.length > 0
                                        ? (
                                            <Tooltip>
                                                <TooltipTrigger asChild>{bar}</TooltipTrigger>
                                                <TooltipContent>
                                                    <ul className='flex flex-col gap-1 tabular-nums'>
                                                        {activeSegments.map((segment) => (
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
                                                                <span className='font-semibold'>{formatFull(segment.amount)}</span>
                                                            </li>
                                                        ))}
                                                        {activeSegments.length > 1 && (
                                                            <li className='flex items-center justify-between gap-4 border-t border-border/40 pt-1'>
                                                                <span className='text-muted-foreground'>Total</span>
                                                                <span className='font-semibold'>{formatFull(total.value)}</span>
                                                            </li>
                                                        )}
                                                    </ul>
                                                </TooltipContent>
                                            </Tooltip>
                                        )
                                        : bar}
                                    <span className='text-right font-semibold tabular-nums'>{formatNumber(total.value)}</span>
                                    <span className='text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums'>{plural(total.fights, 'combat')}</span>
                                    <CounterChips
                                        className='justify-end text-xs text-muted-foreground'
                                        counters={total.counters}
                                    />
                                </li>
                            );
                        })}
                    </ol>
                )}
        </Section>
    );
};
