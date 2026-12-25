import type {JSX, ReactNode} from 'react';

import {ItemDetails} from '@/components/item-details';
import {ItemIcon} from '@/components/item-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {SpecialSlot} from '../../../shared/live';

interface CellProps {
    active? : boolean;
    item?   : TowerItem;
    marked? : null | number;
    onMark? : (slot: null | number) => void;
    place   : number;
    slotId  : number;
    special?: SpecialSlot;
}

interface PouchProps {
    items: TowerItem[];
}

interface TowerItem {
    addedTypes?: string[];
    counters?  : Record<string, number>;
    item       : string;
    name       : string;
    price?     : number;
    rarity?    : null | string;
    slot       : number;
    stars      : number;
    stats?     : Record<string, number>;
}

interface TowerProps {
    active?  : boolean;
    items    : TowerItem[];
    label    : string;
    marked?  : null | number;
    onMark?  : (slot: null | number) => void;
    // An opponent's tower has slots 7 to 12, and what they paid is not shown.
    opponent?: boolean;
    slots?   : SpecialSlot[];
}

const PLACES = [1, 2, 3, 4, 5, 6];
const OPPONENT_OFFSET = 6;
const MOST_FRAME_STARS = 3;

// Measured on the game's picture of the tower, which is drawn 240 units wide here.
const units = (count: number): string => `calc(var(--t) * ${String(count)})`;
const BODY = {height: units(381), width: units(240)};
const CELLS = {height: units(252), left: units(33), top: units(29), width: units(174)};
const CELL = {height: units(81), width: units(81)};
const POUCH = {height: units(38), left: units(14), top: units(332), width: units(212)};
const POUCH_CELL = 34;
const POUCH_WIDTH = 206;

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

const Details = ({item, special}: Pick<CellProps, 'item' | 'special'>): JSX.Element => (
    <div className='flex flex-col gap-2'>
        {item && <ItemDetails {...item} />}
        {special && (
            <div className={cn(item && 'border-t border-border pt-2')}>
                <p className='font-medium'>{special.name}</p>
                {special.text !== null && <p className='text-muted-foreground'>{special.text}</p>}
            </div>
        )}
    </div>
);

const Hint = ({children, item, special}: Pick<CellProps, 'item' | 'special'> & {children: ReactNode}): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent>
            <Details
                item={item}
                special={special}
            />
        </TooltipContent>
    </Tooltip>
);

// The item's picture, or its name while the game's pictures are not available.
const Contents = ({className, item}: {className: string; item: TowerItem}): JSX.Element => {
    const {data: icons} = useIcons();
    const pictured = icons !== undefined && item.item in icons;
    return (
        <>
            {pictured && (
                <ItemIcon
                    className={className}
                    item={item.item}
                />
            )}
            <span className={pictured ? 'sr-only' : 'line-clamp-2 px-1 text-center text-[0.625rem] leading-tight wrap-anywhere'}>{item.name}</span>
        </>
    );
};

const Cell = ({active = false, item, marked = null, onMark, place, slotId, special}: CellProps): JSX.Element => {
    const {data: icons = {}} = useIcons();
    const tier = item?.stars ?? 0;
    const frame = `stage:frame${String(Math.min(tier, MOST_FRAME_STARS))}`;
    const slot = special ? `slot:${special.key}` : '';
    const triggers = item?.counters?.triggersLog ?? 0;
    const linked = item !== undefined && marked === slotId;
    const cell = (
        <li
            className={cn(
                'group relative flex items-center justify-center rounded-sm transition-transform duration-200 ease-out',
                linked && 'z-10 cell-linked',
                FOCUS
            )}
            onBlur={item && onMark
                ? (): void => {
                    onMark(null);
                }
                : undefined}
            onFocus={item && onMark
                ? (): void => {
                    onMark(slotId);
                }
                : undefined}
            onMouseEnter={item && onMark
                ? (): void => {
                    onMark(slotId);
                }
                : undefined}
            onMouseLeave={item && onMark
                ? (): void => {
                    onMark(null);
                }
                : undefined}
            style={CELL}
            tabIndex={item || special ? 0 : undefined}
        >
            <span
                className={cn('absolute inset-[7%] rounded-xs', item ? 'socket socket-aura' : 'bg-well/70')}
                data-rarity={item?.rarity?.toLowerCase()}
            >
                {active && triggers > 0 && (
                    <span
                        aria-hidden
                        className='pointer-events-none absolute inset-0 rounded-xs trigger-pulse'
                        key={triggers}
                    />
                )}
            </span>
            {frame in icons
                ? (
                    <img
                        alt=''
                        className='absolute inset-0 size-full'
                        src={icons[frame]}
                    />
                )
                : <span className={cn('absolute inset-[4%] rounded-xs border-2', special ? 'border-dashed border-gold/80' : 'border-input')} />}
            {/* A special slot's art goes over the frame, because the frame also tells the stars. */}
            {slot in icons && (
                <img
                    alt=''
                    className='absolute -inset-[6%] size-[112%] max-w-none brightness-150'
                    src={icons[slot]}
                />
            )}
            {item
                ? (
                    <span className='relative flex size-[70%] items-center justify-center'>
                        <Contents
                            className='size-full tactile-sprite group-hover:-translate-y-0.5 group-hover:scale-105'
                            item={item}
                        />
                    </span>
                )
                : <span className='sr-only'>{special ? `${special.name}, empty` : `Slot ${String(place)}, empty`}</span>}
            {tier > 0 && (
                <>
                    <span
                        aria-hidden
                        className='absolute inset-x-0 bottom-0 text-center text-xs leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'
                    >
                        {stars(tier)}
                    </span>
                    <span className='sr-only'>{`, ${String(tier)} star`}</span>
                </>
            )}
            {item && special && <span className='sr-only'>{`, on the ${special.name}`}</span>}
        </li>
    );
    return item || special
        ? (
            <Hint
                item={item}
                special={special}
            >
                {cell}
            </Hint>
        )
        : cell;
};

// The pouch is the box at the tower's foot. Its items shrink once more than six are in it.
const Pouch = ({items}: PouchProps): JSX.Element => {
    const size = units(Math.min(POUCH_CELL, POUCH_WIDTH / items.length));
    return (
        <ul
            aria-label='Pouch'
            className='absolute flex items-center'
            style={POUCH}
        >
            {/* Pouch items have no positions and can share a slot number, so they are keyed by order. */}
            {items.map((item, index) => (
                <Hint
                    item={item}
                    key={`${item.item}:${String(index)}`}
                >
                    <li
                        className={cn('relative flex shrink-0 items-center justify-center overflow-hidden rounded-sm socket', FOCUS)}
                        data-rarity={item.rarity?.toLowerCase()}
                        style={{height: size, width: size}}
                        tabIndex={0}
                    >
                        <Contents
                            className='size-[88%]'
                            item={item}
                        />
                        {item.stars > 0 && (
                            <span className='absolute inset-x-0 bottom-0 text-center text-[0.5625rem] leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'>
                                {stars(item.stars)}
                            </span>
                        )}
                    </li>
                </Hint>
            ))}
        </ul>
    );
};

// A tower as the game draws it: two wide, three high, numbered left to right and top to
// bottom, on the game's own picture of one.
export const Tower = ({active = false, items: all, label, marked = null, onMark, opponent = false, slots = []}: TowerProps): JSX.Element => {
    const {data: icons = {}} = useIcons();
    const items = opponent ? all.map((item) => ({...item, price: undefined})) : all;
    const offset = opponent ? OPPONENT_OFFSET : 0;
    const pouch = items.filter((item) => item.slot <= 0);
    return (
        <div
            aria-label={label}
            className='relative shrink-0'
            role='group'
            style={BODY}
        >
            {'stage:tower' in icons
                ? (
                    <img
                        alt=''
                        className='absolute inset-0 size-full'
                        src={icons['stage:tower']}
                    />
                )
                : <div className='absolute inset-0 rounded-md border-2 border-input bg-secondary' />}
            <ul
                className='absolute grid grid-cols-2 place-content-between place-items-center'
                style={CELLS}
            >
                {PLACES.map((place) => {
                    const slotId = place + offset;
                    return (
                        <Cell
                            active={active}
                            item={items.find((item) => item.slot === slotId)}
                            key={place}
                            marked={marked}
                            onMark={onMark}
                            place={place}
                            slotId={slotId}
                            special={slots.find((slot) => slot.slot === slotId)}
                        />
                    );
                })}
            </ul>
            {pouch.length > 0 && <Pouch items={pouch} />}
        </div>
    );
};
