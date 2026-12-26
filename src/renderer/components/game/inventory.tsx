import type {JSX} from 'react';

import {ItemDetails} from '@/components/game/item-details';
import {ItemIcon} from '@/components/game/item-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

export interface InventoryItem {
    // The types it was given on top of its own.
    addedTypes?: string[];
    // The stats it began a combat with, for a tower as a combat ended.
    before?: Record<string, number>;
    // Game object name without the obj_ prefix, e.g. huntersTome.
    item   : string;
    name   : string;
    price? : number;
    rarity?: null | string;
    // Positive slots are the tower, 7 to 12 on an opponent's. The rest are the pouch.
    slot  : number;
    stars : number;
    stats?: Record<string, number>;
}

type CellSize = 'pouch' | 'small' | 'tower';

interface EmptyCellProps {
    compact: boolean;
    place  : number;
}

interface InventoryProps {
    // Small cells without their numbers, for a tower beside what its items did. They are as
    // large as --cell says, where the page sets it.
    compact?: boolean;
    items   : InventoryItem[];
    // What the tower is called for screen readers.
    label?  : string;
    // The slot of the item to pick out.
    marked? : null | number;
    // Told the slot of the item pointed at or focused, and null once it no longer is.
    onMark? : (slot: null | number) => void;
    // The slots whose item is new there, or has gained a star.
    settled?: ReadonlySet<number>;
}

interface ItemCellProps extends Pick<InventoryProps, 'onMark'> {
    item    : InventoryItem;
    marked? : boolean;
    // The cell's place in the tower, 1 to 6.
    place?  : number;
    settled?: boolean;
    size    : CellSize;
}

// The tower is 2 wide and 3 high, numbered left to right, top to bottom.
const PLACES = [1, 2, 3, 4, 5, 6];

const STARS = 'text-xs leading-none text-gold';

// A tower's cells are larger where the container it is in has the room.
// A small cell has no room under the picture, so its stars lie over the picture's foot.
const SIZES: Record<CellSize, {cell: string; icon: string; name: string; stars: string}> = {
    pouch: {cell: 'size-12 rounded-xl', icon: 'size-8', name: 'text-[0.625rem]', stars: STARS},
    small: {cell: 'size-(--cell,2rem) rounded-md', icon: 'size-[calc(var(--cell,2rem)*0.75)]', name: 'text-[0.5rem]', stars: 'absolute inset-x-0 -bottom-0.5 text-center text-[length:calc(var(--cell,2rem)*0.28)] leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'},
    tower: {cell: 'size-16 rounded-xl @md:size-20', icon: 'size-11 @md:size-14', name: 'text-xs', stars: STARS},
};

const CELL = 'relative outline-none focus-visible:ring-2 focus-visible:ring-ring data-marked:ring-2 data-marked:ring-primary';
const PLACE = 'absolute top-1 left-1.5 text-[0.625rem] leading-none text-muted-foreground';

const ItemCell = ({item, marked = false, onMark, place, settled = false, size}: ItemCellProps): JSX.Element => {
    const {data: icons} = useIcons();
    const pictured = icons !== undefined && item.item in icons;
    const {cell, icon, name, stars: starred} = SIZES[size];
    const mark = (): void => onMark?.(item.slot);
    const unmark = (): void => onMark?.(null);
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <li
                    className={cn(cell, CELL, 'socket flex flex-col items-center justify-center')}
                    data-marked={marked || settled || undefined}
                    data-rarity={item.rarity?.toLowerCase()}
                    onBlur={unmark}
                    onFocus={mark}
                    onMouseEnter={mark}
                    onMouseLeave={unmark}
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
                    {settled && <span className='sr-only'>, new</span>}
                    {item.stars > 0 && <span className={starred}>{stars(item.stars)}</span>}
                </li>
            </TooltipTrigger>
            <TooltipContent>
                <ItemDetails {...item} />
            </TooltipContent>
        </Tooltip>
    );
};

const EmptyCell = ({compact, place}: EmptyCellProps): JSX.Element => (
    <li className={cn('well flex items-center justify-center border-dashed text-xs text-muted-foreground/60', compact ? 'size-(--cell,2rem) rounded-md' : 'size-16 rounded-xl @md:size-20')}>
        {!compact && <span aria-hidden>{place}</span>}
        <span className='sr-only'>{`Slot ${String(place)}, empty`}</span>
    </li>
);

export const Inventory = ({compact = false, items, label, marked, onMark, settled}: InventoryProps): JSX.Element => {
    const pouch = items.filter((item) => item.slot <= 0);
    return (
        <div className='flex w-fit shrink-0 flex-col gap-4'>
            <ul
                aria-label={label}
                className={cn('grid w-fit grid-cols-2', compact ? 'gap-1' : 'gap-2')}
            >
                {PLACES.map((place) => {
                    const item = items.find((candidate) => candidate.slot > 0 && (candidate.slot - 1) % PLACES.length + 1 === place);
                    return item
                        ? (
                            <ItemCell
                                item={item}
                                key={place}
                                marked={item.slot === marked}
                                onMark={onMark}
                                place={compact ? undefined : place}
                                settled={settled?.has(item.slot)}
                                size={compact ? 'small' : 'tower'}
                            />
                        )
                        : (
                            <EmptyCell
                                compact={compact}
                                key={place}
                                place={place}
                            />
                        );
                })}
            </ul>
            {pouch.length > 0 && (
                <div className='border-t pt-3'>
                    <p className='text-xs font-medium text-muted-foreground'>{`Pouch (${String(pouch.length)})`}</p>
                    {/* Pouch items have no positions and can share a slot number, so they are keyed by order. */}
                    <ul className='mt-2 flex max-w-34 flex-wrap @md:max-w-42 gap-2'>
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
