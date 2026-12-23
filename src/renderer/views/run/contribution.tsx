import type {JSX} from 'react';

import {useState} from 'react';

import type {Lens} from '@/lib/run-detail';

import {ItemIcon} from '@/components/item-icon';
import {Section} from '@/components/section';
import {Segmented} from '@/components/segmented';
import {CounterChips} from '@/components/stat-figure';
import {formatNumber, percent, plural, stars} from '@/lib/format';
import {itemTotals, rankItems} from '@/lib/run-detail';

import type {FightRecord} from '../../../shared/live';

interface ContributionProps {
    fights: FightRecord[];
}

const LENSES: {label: string; value: Lens}[] = [
    {label: 'Damage', value: 'damage'},
    {label: 'Shield and healing', value: 'shield'},
    {label: 'Triggers', value: 'triggers'},
];

const COLORS: Record<Lens, string> = {
    damage  : 'var(--chart-1)',
    shield  : 'var(--chart-3)',
    triggers: 'var(--violet)',
};

const NOTES: Record<Lens, string> = {
    damage  : 'Totals across every recorded fight. The game counts poison, burn and bleed damage for a whole side, not for an item, so it is not in these figures.',
    shield  : 'Shield given and health healed, added up across every recorded fight.',
    triggers: 'How often each item went off, added up across every recorded fight.',
};

export const Contribution = ({fights}: ContributionProps): JSX.Element => {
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
            description={NOTES[lens]}
            title='What each item did'
        >
            {ranked.length === 0
                ? <p className='text-sm text-muted-foreground'>None of the fights were recorded item by item.</p>
                : (
                    <ol className='flex flex-col gap-1.5'>
                        {ranked.map((total) => (
                            <li
                                className='grid grid-cols-[minmax(9rem,13rem)_minmax(5rem,1fr)_4rem_4rem_minmax(8rem,17rem)] items-center gap-x-4 rounded-lg px-3 py-1.5 text-sm well'
                                key={total.item}
                            >
                                <span className='flex min-w-0 items-center gap-2 font-medium'>
                                    <ItemIcon
                                        className='size-7'
                                        item={total.item}
                                    />
                                    <span className='truncate'>{total.name}</span>
                                    {total.stars > 0 && <span className='shrink-0 text-gold'>{stars(total.stars)}</span>}
                                </span>
                                <span className='h-2 overflow-hidden rounded-full bg-secondary'>
                                    <span
                                        className='block h-full rounded-full'
                                        style={{backgroundColor: COLORS[lens], width: `${String(percent(total.value, most))}%`}}
                                    />
                                </span>
                                <span className='text-right font-semibold tabular-nums'>{formatNumber(total.value)}</span>
                                <span className='text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums'>{plural(total.fights, 'fight')}</span>
                                <CounterChips
                                    className='justify-end text-xs text-muted-foreground'
                                    counters={total.counters}
                                />
                            </li>
                        ))}
                    </ol>
                )}
        </Section>
    );
};
