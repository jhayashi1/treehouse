import type {JSX} from 'react';

import {ItemIcon} from '@/components/item-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {SpecialSlot} from '../../shared/live';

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
    firstSlot?   : number;
    items        : InventoryItem[];
    // Special slots of either tower. Those that sit on this tower's cells are drawn.
    specialSlots?: SpecialSlot[];
}

interface ItemCellProps {
    item    : InventoryItem;
    size    : CellSize;
    special?: SpecialSlot;
}

interface ItemProps {
    item: InventoryItem;
}

interface SpecialSlotProps {
    slot: SpecialSlot;
}

interface TowerCellProps {
    item?   : InventoryItem;
    special?: SpecialSlot;
}

// The tower is 2 wide and 3 high, numbered left to right, top to bottom.
const TOWER_CELLS = [0, 1, 2, 3, 4, 5];

const SIZES: Record<CellSize, {cell: string; icon: string; name: string}> = {
    pouch: {cell: 'size-12', icon: 'size-8', name: 'text-[0.625rem]'},
    tower: {cell: 'size-16', icon: 'size-12', name: 'text-xs'},
};

const CELL = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';
// The game's frames have square corners, and the cell's own background must not show
// outside them. The cell is its own layer so that the frame can sit behind its contents.
const SPECIAL_CELL = 'relative isolate rounded-xs';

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

// What marks a cell as a special slot, drawn behind whatever the cell holds: a faint gold
// wash, and over it the frame the game draws around that kind of slot. In the game's
// picture the frame sits a little way in from the edges, so the picture is made that much
// larger than the cell and the frame lands on the cell's own edge. Some of the frames are
// very dark, which is why the wash is always there. Without the game's pictures a dashed
// border stands in for the frame.
const SlotFrame = ({slot}: SpecialSlotProps): JSX.Element => {
    const {data: icons} = useIcons();
    const key = `slot:${slot.key}`;
    const pictured = icons !== undefined && key in icons;
    return (
        <span className={cn('pointer-events-none absolute inset-0 -z-10 rounded-xs bg-gold/10', !pictured && 'border-2 border-dashed border-gold/80')}>
            {pictured && (
                <img
                    alt=''
                    className='absolute -top-2 -left-2 size-20 max-w-none'
                    src={icons[key]}
                />
            )}
        </span>
    );
};

const SlotDetails = ({slot}: SpecialSlotProps): JSX.Element => (
    <div>
        <p className='font-medium'>{slot.name}</p>
        {slot.text !== null && <p className='opacity-70'>{slot.text}</p>}
    </div>
);

const ItemCell = ({item, size, special}: ItemCellProps): JSX.Element => {
    const {data: icons} = useIcons();
    const pictured = icons !== undefined && item.item in icons;
    const {cell, icon, name} = SIZES[size];
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <li
                    className={cn(cell, CELL, special ? SPECIAL_CELL : 'rounded-md', 'flex flex-col items-center justify-center bg-muted')}
                    tabIndex={0}
                >
                    {special && <SlotFrame slot={special} />}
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
                    {special && <span className='sr-only'>{`, on the ${special.name}`}</span>}
                </li>
            </TooltipTrigger>
            <TooltipContent>
                <div className='flex flex-col gap-2'>
                    <ItemDetails item={item} />
                    {special && (
                        <div className='border-t border-background/20 pt-2'>
                            <SlotDetails slot={special} />
                        </div>
                    )}
                </div>
            </TooltipContent>
        </Tooltip>
    );
};

const EmptyCell = (): JSX.Element => (
    <li className='size-16 rounded-md border border-border bg-background'>
        <span className='sr-only'>Empty slot</span>
    </li>
);

const EmptySpecialCell = ({slot}: SpecialSlotProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>
            <li
                className={cn('size-16 bg-background', CELL, SPECIAL_CELL)}
                tabIndex={0}
            >
                <SlotFrame slot={slot} />
                <span className='sr-only'>{`${slot.name}, empty`}</span>
            </li>
        </TooltipTrigger>
        <TooltipContent>
            <SlotDetails slot={slot} />
        </TooltipContent>
    </Tooltip>
);

const TowerCell = ({item, special}: TowerCellProps): JSX.Element => {
    if (item) {
        return (
            <ItemCell
                item={item}
                size='tower'
                special={special}
            />
        );
    }
    return special ? <EmptySpecialCell slot={special} /> : <EmptyCell />;
};

export const Inventory = ({firstSlot = 1, items, specialSlots = []}: InventoryProps): JSX.Element => {
    const pouch = items.filter((item) => item.slot <= 0);
    return (
        <div className='flex w-fit shrink-0 flex-col gap-4'>
            <ul className='grid w-fit grid-cols-2 gap-2'>
                {TOWER_CELLS.map((cell) => (
                    <TowerCell
                        item={items.find((candidate) => candidate.slot === firstSlot + cell)}
                        key={cell}
                        special={specialSlots.find((candidate) => candidate.slot === firstSlot + cell)}
                    />
                ))}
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
