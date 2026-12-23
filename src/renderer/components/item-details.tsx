import type {JSX} from 'react';

import {StatIcon} from '@/components/stat-icon';
import {formatStat, stars} from '@/lib/format';
import {isStat} from '@/lib/symbols';

interface ItemDetailsProps {
    name  : string;
    // What was paid for it. Items that came free, and an opponent's, have none.
    price?: number;
    stars : number;
    stats?: Record<string, number>;
}

// What a tooltip says about one item: its name and stars, its price, and its stats above
// zero, each led by the game's symbol for it.
export const ItemDetails = ({name, price = 0, stars: tier, stats = {}}: ItemDetailsProps): JSX.Element => {
    const shown = Object.entries(stats).filter(([, value]) => value !== 0);
    return (
        <div>
            <p className='font-medium'>
                {name}
                {tier > 0 && <span className='ml-1 text-gold'>{stars(tier)}</span>}
            </p>
            {price > 0 && <p className='text-muted-foreground'>{`Bought for ${String(price)} gold`}</p>}
            {shown.length > 0 && (
                <dl className='mt-2 grid grid-cols-[auto_auto] items-center gap-x-4 gap-y-0.5 tabular-nums'>
                    {shown.map(([stat, value]) => (
                        <div
                            className='contents'
                            key={stat}
                        >
                            <dt className='flex'>
                                {isStat(stat)
                                    ? (
                                        <StatIcon
                                            bare
                                            stat={stat}
                                        />
                                    )
                                    : <span className='text-muted-foreground capitalize'>{stat}</span>}
                            </dt>
                            <dd className='text-right'>{formatStat(stat, value)}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );
};
