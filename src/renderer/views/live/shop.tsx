import type {JSX} from 'react';

import {Link} from '@tanstack/react-router';

import {ItemIcon} from '@/components/item-icon';
import {Pill} from '@/components/pill';
import {StatIcon} from '@/components/stat-icon';
import {keepFilters} from '@/lib/filters';
import {formatFull, plural, stars} from '@/lib/format';
import {useItemStats, useRun} from '@/lib/queries';
import {describeFight, plainCopies, starsFromNextCopy} from '@/lib/stage';
import {cn} from '@/lib/utils';

import type {LiveItem, Sample, ShopOffer} from '../../../shared/live';

import {Panel} from './scenery';

interface LastFightProps {
    runId: number;
}

interface OfferProps {
    gold : null | number;
    items: LiveItem[];
    offer: ShopOffer;
}

interface PriceProps {
    gold : null | number;
    price: number;
}

interface ShopProps {
    items : LiveItem[];
    sample: Sample;
}

interface WonWithProps {
    item: string;
}

const Stars = ({count}: {count: number}): JSX.Element => (
    <span className='text-gold'>
        <span aria-hidden>{stars(count)}</span>
        <span className='sr-only'>{plural(count, 'star')}</span>
    </span>
);

// How the last fight went, linking to that day of the run. Nothing is drawn before the
// run's first fight.
export const LastFight = ({runId}: LastFightProps): JSX.Element | null => {
    const {data: detail} = useRun(runId);
    const fight = detail?.fights.at(-1);
    if (!fight) {
        return null;
    }
    return (
        <Panel title='Last combat'>
            <Link
                className='flex items-center gap-2 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring'
                params={{runId: String(runId)}}
                search={(address) => ({...keepFilters(address), day: fight.day})}
                to='/runs/$runId'
            >
                <StatIcon
                    bare
                    label={`Day ${String(fight.day)}`}
                    stat={fight.result === 'loss' ? 'lives' : 'trophies'}
                />
                {describeFight(fight)}
            </Link>
        </Panel>
    );
};

const Price = ({gold, price}: PriceProps): JSX.Element => {
    const short = gold === null ? 0 : price - gold;
    return (
        <span className='shrink-0 text-right'>
            <span className={cn('inline-flex items-center gap-1 text-base leading-6 @min-[56rem]:gap-1.5 @min-[56rem]:text-lg font-semibold tabular-nums', short > 0 && 'text-muted-foreground')}>
                {formatFull(price)}
                <StatIcon
                    className='size-4 @min-[56rem]:size-5'
                    stat='gold'
                />
            </span>
            {short > 0 && <span className='block text-xs text-muted-foreground tabular-nums'>{`${formatFull(short)} short`}</span>}
        </span>
    );
};

// Your finished runs that ended with the item, when there are any.
export const WonWith = ({item}: WonWithProps): JSX.Element | null => {
    const {data: stats} = useItemStats({});
    const record = stats?.find((stat) => stat.item === item);
    return record && record.runs > 0
        ? <span className='text-xs text-muted-foreground tabular-nums'>{`Won ${String(record.wins)} of ${String(record.runs)} with it`}</span>
        : null;
};

const Offer = ({gold, items, offer}: OfferProps): JSX.Element => {
    const makes = starsFromNextCopy(items, offer.item);
    const held = plainCopies(items, offer.item);
    return (
        <li
            className={cn(
                'flex min-h-16 items-center gap-1.5 @min-[56rem]:gap-2.5 rounded-md bg-secondary/60 px-2 py-1.5',
                makes !== null && 'col-span-full min-h-20 bg-accent shadow-[inset_3px_0_var(--primary)]'
            )}
        >
            <span
                className={cn('flex shrink-0 items-center justify-center rounded-sm socket', makes === null ? 'size-8 @min-[56rem]:size-10 @min-[72rem]:size-12' : 'size-14')}
                data-rarity={offer.rarity?.toLowerCase()}
            >
                <ItemIcon
                    className='size-[88%]'
                    item={offer.item}
                />
            </span>
            <span className='min-w-0 flex-1'>
                <span className={cn('line-clamp-2 leading-tight font-semibold wrap-break-word', makes === null ? 'text-sm' : 'text-base')}>{offer.name}</span>
                <span className='mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground'>
                    {makes === null && offer.rarity}
                    {makes === null && held > 0 && <span>{`${String(held)} of 3 held`}</span>}
                    {makes !== null && (
                        <span className='text-foreground'>
                            {'Your third copy. Buying it makes '}
                            <Stars count={makes} />
                        </span>
                    )}
                    {makes !== null && <WonWith item={offer.item} />}
                    {offer.sale > 0 && <Pill tone='emerald'>Sale</Pill>}
                    {offer.frozen && <StatIcon stat='freeze' />}
                </span>
            </span>
            <Price
                gold={gold}
                price={offer.price}
            />
        </li>
    );
};

// The shelf, with whatever finishes a set of copies first and largest.
export const Shop = ({items, sample}: ShopProps): JSX.Element => {
    const {gold, offers, reroll} = sample;
    const completes = (offer: ShopOffer): boolean => starsFromNextCopy(items, offer.item) !== null;
    return (
        <Panel
            end={reroll && (
                <span className='flex shrink-0 items-center gap-2 text-xs text-muted-foreground tabular-nums'>
                    {(reroll.lucky ?? 0) > 0 && (
                        <Pill tone='amber'>
                            <StatIcon
                                bare
                                className='size-3.5'
                                stat='lucky'
                            />
                            {plural(reroll.lucky ?? 0, 'lucky reroll')}
                        </Pill>
                    )}
                    {(reroll.free ?? 0) > 0 && <Pill tone='emerald'>{`${formatFull(reroll.free ?? 0)} free`}</Pill>}
                    <span className='inline-flex items-center gap-1.5'>
                        <StatIcon
                            bare
                            label=''
                            stat='reroll'
                        />
                        {reroll.price > 0 ? `Reroll costs ${formatFull(reroll.price)}` : 'Free reroll'}
                        {reroll.price > 0 && <StatIcon stat='gold' />}
                        {reroll.rolls > 0 && <span className='hidden @min-[60rem]:inline'>{`(${plural(reroll.rolls, 'reroll')} so far)`}</span>}
                    </span>
                </span>
            )}
            title='In the shop'
        >
            {offers.length === 0
                ? <p className='text-xs text-muted-foreground'>The shelf is empty. New items show here when you reroll.</p>
                : (
                    <ul className='mt-1 grid grid-cols-2 gap-x-2 gap-y-1'>
                        {[...offers.filter(completes), ...offers.filter((offer) => !completes(offer))].map((offer) => (
                            <Offer
                                gold={gold}
                                items={items}
                                key={offer.id}
                                offer={offer}
                            />
                        ))}
                    </ul>
                )}
        </Panel>
    );
};
