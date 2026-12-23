import type {JSX} from 'react';

import {ItemDetails} from '@/components/item-details';
import {ItemIcon} from '@/components/item-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

export interface InventoryItem {
    // Game object name without the obj_ prefix, e.g. huntersTome.
    item   : string;
    name   : string;
    price? : number;
    rarity?: null | string;
    // Positive slots are the tower, the rest are the pouch.
    slot  : number;
    stars : number;
    stats?: Record<string, number>;
}

type CellSize = 'pouch' | 'tower';

interface EmptyCellProps {
    place: number;
}

interface InventoryProps {
    items        : InventoryItem[];
}

interface ItemCellProps {
    item    : InventoryItem;
    // The cell's place in the tower, 1 to 6.
    place?  : number;
    size    : CellSize;
}

// The tower is 2 wide and 3 high, numbered left to right, top to bottom.
const PLACES = [1, 2, 3, 4, 5, 6];

const SIZES: Record<CellSize, {cell: string; icon: string; name: string}> = {
    pouch: {cell: 'size-12', icon: 'size-8', name: 'text-[0.625rem]'},
    tower: {cell: 'size-16', icon: 'size-11', name: 'text-xs'},
};

const CELL = 'relative outline-none focus-visible:ring-2 focus-visible:ring-ring';
const PLACE = 'absolute top-1 left-1.5 text-[0.625rem] leading-none text-muted-foreground';

const ItemCell = ({item, place, size}: ItemCellProps): JSX.Element => {
    const {data: icons} = useIcons();
    const pictured = icons !== undefined && item.item in icons;
    const {cell, icon, name} = SIZES[size];
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <li
                    className={cn(cell, CELL, 'socket rounded-xl flex flex-col items-center justify-center')}
                    data-rarity={item.rarity?.toLowerCase()}
                    tabIndex={0}
                >
                    {place !== undefined && (
                        <span
                            aria-hidden
                            className={PLACE}
                        >
                            {place}
                        </span>
                    )}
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
                <ItemDetails {...item} />
            </TooltipContent>
        </Tooltip>
    );
};

const EmptyCell = ({place}: EmptyCellProps): JSX.Element => (
    <li className='well flex size-16 items-center justify-center rounded-xl border-dashed text-xs text-muted-foreground/60'>
        <span aria-hidden>{place}</span>
        <span className='sr-only'>{`Slot ${String(place)}, empty`}</span>
    </li>
);

export const Inventory = ({items}: InventoryProps): JSX.Element => {
    const pouch = items.filter((item) => item.slot <= 0);
    return (
        <div className='flex w-fit shrink-0 flex-col gap-4'>
            <ul className='grid w-fit grid-cols-2 gap-2'>
                {PLACES.map((place) => {
                    const item = items.find((candidate) => candidate.slot === place);
                    return item
                        ? (
                            <ItemCell
                                item={item}
                                key={place}
                                place={place}
                                size='tower'
                            />
                        )
                        : (
                            <EmptyCell
                                key={place}
                                place={place}
                            />
                        );
                })}
            </ul>
            {pouch.length > 0 && (
                <div className='border-t pt-3'>
                    <p className='text-xs font-medium tracking-wider text-muted-foreground uppercase'>{`Pouch (${String(pouch.length)})`}</p>
                    {/* Pouch items have no positions and can share a slot number, so they are keyed by order. */}
                    <ul className='mt-2 flex max-w-34 flex-wrap gap-2'>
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
