import type {JSX, ReactNode} from 'react';

import {PackBadge} from '@/components/game/pack-badge';
import {StatIcon} from '@/components/game/stat-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {formatStat, stars} from '@/lib/format';
import {gainsBetween} from '@/lib/gains';
import {isStat} from '@/lib/symbols';
import {cn} from '@/lib/utils';

interface ItemDetailsProps {
    // The types it was given on top of its own, e.g. elven.
    addedTypes?: string[];
    // The stats it began a combat with. A stat that changed in it is shown with where it started.
    before?: Record<string, number>;
    name   : string;
    // What was paid for it. Items that came free, and an opponent's, have none.
    price? : number;
    stars  : number;
    stats? : Record<string, number>;
}

interface ItemHintProps extends ItemDetailsProps {
    // What stands for the item on the page: its picture, its name or both.
    children  : ReactNode;
    className?: string;
}

// What a tooltip says about one item: its name and stars, its price, the types it was given,
// and its stats above zero, each led by the game's symbol for it.
export const ItemDetails = ({addedTypes = [], before = {}, name, price = 0, stars: tier, stats = {}}: ItemDetailsProps): JSX.Element => {
    const started = new Map(gainsBetween(before, stats).map((gain) => [gain.stat, gain.from]));
    const shown = Object.entries(stats).filter(([stat, value]) => value !== 0 || started.has(stat));
    return (
        <div>
            <p className='font-medium'>
                {name}
                {tier > 0 && <span className='ml-1 text-gold'>{stars(tier)}</span>}
            </p>
            {price > 0 && <p className='text-muted-foreground'>{`Bought for ${String(price)} gold`}</p>}
            {addedTypes.length > 0 && (
                <p className='mt-1 flex flex-wrap items-center gap-1'>
                    {addedTypes.map((type) => (
                        <PackBadge
                            key={type}
                            name={type.charAt(0).toUpperCase() + type.slice(1)}
                            pack={type}
                        />
                    ))}
                </p>
            )}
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
                            <dd className='text-right'>
                                {started.has(stat) && <span className='text-muted-foreground'>{`${formatStat(stat, started.get(stat) ?? 0)} → `}</span>}
                                {formatStat(stat, value)}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );
};

// An item's picture or name with its details on hover and on keyboard focus.
export const ItemHint = ({children, className, ...details}: ItemHintProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>
            <span
                className={cn('rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
                tabIndex={0}
            >
                {children}
            </span>
        </TooltipTrigger>
        <TooltipContent>
            <ItemDetails {...details} />
        </TooltipContent>
    </Tooltip>
);
