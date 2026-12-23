import type {JSX} from 'react';

import {ItemIcon} from '@/components/item-icon';
import {ItemStats} from '@/components/item-stats';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';

import type {RunItem} from '../../shared/types';

interface ItemChipProps {
    item: RunItem;
}

interface PouchChipProps {
    items: RunItem[];
}

const CHIP = 'inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const ItemChip = ({item}: ItemChipProps): JSX.Element => {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span
                    className={`${CHIP} bg-secondary text-secondary-foreground`}
                    tabIndex={0}
                >
                    <ItemIcon
                        className='-ml-1'
                        item={item.item}
                    />
                    {item.name}
                    {item.stars > 0 && <span className='text-gold'>{stars(item.stars)}</span>}
                </span>
            </TooltipTrigger>
            <TooltipContent>
                {/* The tooltip lays its children out in a row, so they are stacked in one block. */}
                <div>
                    <p className='font-medium'>{item.name}</p>
                    <p className='opacity-70'>{`Bought for ${String(item.price)} gold`}</p>
                    <ItemStats stats={item.stats} />
                </div>
            </TooltipContent>
        </Tooltip>
    );
};

export const PouchChip = ({items}: PouchChipProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>
            <span
                className={`${CHIP} text-muted-foreground`}
                tabIndex={0}
            >
                {`+${String(items.length)} in pouch`}
            </span>
        </TooltipTrigger>
        <TooltipContent>
            <div>
                {items.map((item, index) => (
                    <p
                        className='flex items-center gap-1'
                        key={`:${String(index)}`}
                    >
                        <ItemIcon
                            className='size-4'
                            item={item.item}
                        />
                        {item.name}
                        {item.stars > 0 && ` ${stars(item.stars)}`}
                    </p>
                ))}
            </div>
        </TooltipContent>
    </Tooltip>
);
