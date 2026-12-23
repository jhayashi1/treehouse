import type {JSX} from 'react';

import {ItemDetails} from '@/components/item-details';
import {ItemIcon} from '@/components/item-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {SpecialSlot} from '../../shared/live';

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
    // An opponent's tower has slots 7 to 12, and what they paid is not shown.
    opponent?    : boolean;
    // Special slots of either tower. Those that sit on this tower's cells are drawn.
    specialSlots?: SpecialSlot[];
}

interface ItemCellProps {
    item    : InventoryItem;
    // The cell's place in the tower, 1 to 6.
    place?  : number;
    size    : CellSize;
    special?: SpecialSlot;
}

interface SpecialSlotProps {
    slot: SpecialSlot;
}

interface TowerCellProps extends EmptyCellProps {
    item?   : InventoryItem;
    special?: SpecialSlot;
}

// The tower is 2 wide and 3 high, numbered left to right, top to bottom.
const PLACES = [1, 2, 3, 4, 5, 6];

const OPPONENT_OFFSET = 6;

const SIZES: Record<CellSize, {cell: string; icon: string; name: string}> = {
    pouch: {cell: 'size-12', icon: 'size-8', name: 'text-[0.625rem]'},
    tower: {cell: 'size-16', icon: 'size-11', name: 'text-xs'},
};

const CELL = 'relative outline-none focus-visible:ring-2 focus-visible:ring-ring';
// The game's frames have square corners, and the cell's own background must not show
// outside them. The cell is its own layer so that the frame can sit behind its contents.
const SPECIAL_CELL = 'isolate rounded-xs bg-well';

const PLACE = 'absolute top-1 left-1.5 text-[0.625rem] leading-none text-muted-foreground';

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

export const SlotDetails = ({slot}: SpecialSlotProps): JSX.Element => (
    <div>
        <p className='font-medium'>{slot.name}</p>
        {slot.text !== null && <p className='text-muted-foreground'>{slot.text}</p>}
    </div>
);

const ItemCell = ({item, place, size, special}: ItemCellProps): JSX.Element => {
    const {data: icons} = useIcons();
    const pictured = icons !== undefined && item.item in icons;
    const {cell, icon, name} = SIZES[size];
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <li
                    className={cn(cell, CELL, special ? SPECIAL_CELL : 'socket rounded-xl', 'flex flex-col items-center justify-center')}
                    data-rarity={item.rarity?.toLowerCase()}
                    tabIndex={0}
                >
                    {special && <SlotFrame slot={special} />}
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
                    {special && <span className='sr-only'>{`, on the ${special.name}`}</span>}
                </li>
            </TooltipTrigger>
            <TooltipContent>
                <div className='flex flex-col gap-2'>
                    <ItemDetails {...item} />
                    {special && (
                        <div className='border-t border-border pt-2'>
                            <SlotDetails slot={special} />
                        </div>
                    )}
                </div>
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

const EmptySpecialCell = ({slot}: SpecialSlotProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>
            <li
                className={cn('size-16', CELL, SPECIAL_CELL)}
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

const TowerCell = ({item, place, special}: TowerCellProps): JSX.Element => {
    if (item) {
        return (
            <ItemCell
                item={item}
                place={place}
                size='tower'
                special={special}
            />
        );
    }
    return special ? <EmptySpecialCell slot={special} /> : <EmptyCell place={place} />;
};

export const Inventory = ({items: all, opponent = false, specialSlots = []}: InventoryProps): JSX.Element => {
    const items = opponent ? all.map((item) => ({...item, price: undefined})) : all;
    const offset = opponent ? OPPONENT_OFFSET : 0;
    const pouch = items.filter((item) => item.slot <= 0);
    return (
        <div className='flex w-fit shrink-0 flex-col gap-4'>
            <ul className='grid w-fit grid-cols-2 gap-2'>
                {PLACES.map((place) => (
                    <TowerCell
                        item={items.find((candidate) => candidate.slot === place + offset)}
                        key={place}
                        place={place}
                        special={specialSlots.find((candidate) => candidate.slot === place + offset)}
                    />
                ))}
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
