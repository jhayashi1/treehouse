import type {JSX} from 'react';

import {ItemIcon} from '@/components/item-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

export interface InventoryItem {
    // Game object name without the obj_ prefix, e.g. huntersTome.
    item  : string;
    name  : string;
    price?: number;
    // Positive slots are the tower, the rest are the pouch.
    slot  : number;
    stars : number;
    stats?: Record<string, number>;
}

type CellSize = 'pouch' | 'tower';

interface InventoryProps {
    // The slot number of the top-left cell: 1 for your tower, 7 for an opponent's.
    firstSlot?: number;
    items     : InventoryItem[];
}

interface ItemCellProps {
    item: InventoryItem;
    size: CellSize;
}

interface ItemProps {
    item: InventoryItem;
}

// The tower is 2 wide and 3 high, numbered left to right, top to bottom.
const TOWER_CELLS = [0, 1, 2, 3, 4, 5];

const SIZES: Record<CellSize, {cell: string; icon: string; name: string}> = {
    pouch: {cell: 'size-12', icon: 'size-8', name: 'text-[0.625rem]'},
    tower: {cell: 'size-16', icon: 'size-12', name: 'text-xs'},
};

const ItemDetails = ({item}: ItemProps): JSX.Element => {
    const stats = Object.entries(item.stats ?? {}).filter(([, value]) => value !== 0);
    return (
        <div>
            <p className='font-medium'>
                {item.name}
                {item.stars > 0 && ` ${stars(item.stars)}`}
            </p>
            {item.price !== undefined && <p className='opacity-70'>{`Bought for ${String(item.price)} gold`}</p>}
            {stats.length > 0 && (
                <dl className='mt-2 grid grid-cols-[auto_auto] gap-x-4 tabular-nums'>
                    {stats.map(([stat, value]) => (
                        <div
                            className='contents'
                            key={stat}
                        >
                            <dt className='capitalize opacity-70'>{stat}</dt>
                            <dd className='text-right'>{value}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );
};

const ItemCell = ({item, size}: ItemCellProps): JSX.Element => {
    const {data: icons} = useIcons();
    const pictured = icons !== undefined && item.item in icons;
    const {cell, icon, name} = SIZES[size];
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <li
                    className={cn(cell, 'flex flex-col items-center justify-center rounded-md bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring')}
                    tabIndex={0}
                >
                    {pictured && (
                        <ItemIcon
                            className={icon}
                            item={item.item}
                        />
                    )}
                    {/* The name stands in for a missing picture, and is always there for screen readers. */}
                    <span className={pictured ? 'sr-only' : cn(name, 'line-clamp-2 px-1 text-center leading-tight wrap-anywhere')}>
                        {item.name}
                    </span>
                    {item.stars > 0 && <span className='text-xs leading-none text-gold'>{stars(item.stars)}</span>}
                </li>
            </TooltipTrigger>
            <TooltipContent>
                <ItemDetails item={item} />
            </TooltipContent>
        </Tooltip>
    );
};

const EmptyCell = (): JSX.Element => (
    <li className='size-16 rounded-md border border-border bg-background'>
        <span className='sr-only'>Empty slot</span>
    </li>
);

export const Inventory = ({firstSlot = 1, items}: InventoryProps): JSX.Element => {
    const pouch = items.filter((item) => item.slot <= 0);
    return (
        <div className='flex w-fit shrink-0 flex-col gap-4'>
            <ul className='grid w-fit grid-cols-2 gap-2'>
                {TOWER_CELLS.map((cell) => {
                    const item = items.find((candidate) => candidate.slot === firstSlot + cell);
                    return item
                        ? (
                            <ItemCell
                                item={item}
                                key={cell}
                                size='tower'
                            />
                        )
                        : <EmptyCell key={cell} />;
                })}
            </ul>
            {pouch.length > 0 && (
                <div>
                    <p className='text-xs font-medium tracking-wider text-muted-foreground uppercase'>Pouch</p>
                    {/* Pouch items have no positions and can share a slot number, so they are keyed by order. */}
                    <ul className='mt-2 flex max-w-54 flex-wrap gap-2'>
                        {pouch.map((item, index) => (
                            <ItemCell
                                item={item}
                                key={`${item.item}:${String(index)}`}
                                size='pouch'
                            />
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};
