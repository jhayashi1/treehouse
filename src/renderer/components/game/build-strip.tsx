import type {JSX, ReactNode} from 'react';

import type {InventoryItem} from '@/components/game/inventory';

import {ItemDetails} from '@/components/game/item-details';
import {ItemIcon} from '@/components/game/item-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {stars} from '@/lib/format';
import {useIcons} from '@/lib/queries';

interface BuildStripProps {
    items: InventoryItem[];
}

interface HintProps {
    children: ReactNode;
    hint    : ReactNode;
}

interface SocketProps {
    item: InventoryItem;
}

const Hint = ({children, hint}: HintProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
);

const Socket = ({item}: SocketProps): JSX.Element => {
    const {data: icons} = useIcons();
    return (
        <Hint hint={<ItemDetails {...item} />}>
            <li
                className='relative flex size-8 shrink-0 items-center justify-center rounded-lg socket text-[0.625rem]'
                data-rarity={item.rarity?.toLowerCase()}
            >
                {icons && item.item in icons
                    ? (
                        <ItemIcon
                            className='size-6'
                            item={item.item}
                        />
                    )
                    : <span aria-hidden>{item.name.slice(0, 2)}</span>}
                <span className='sr-only'>{item.stars > 0 ? `${item.name}, ${String(item.stars)} star` : item.name}</span>
                {item.stars > 0 && (
                    <span
                        aria-hidden
                        className='absolute right-0.5 -bottom-1 text-[0.625rem] leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'
                    >
                        {stars(item.stars)}
                    </span>
                )}
            </li>
        </Hint>
    );
};

// A final build on one line: the tower's items in order, then how many more sat in the pouch.
export const BuildStrip = ({items}: BuildStripProps): JSX.Element => {
    const tower = items.filter((item) => item.slot > 0).toSorted((a, b) => a.slot - b.slot);
    const pouch = items.filter((item) => item.slot <= 0);
    return (
        <ul className='flex w-fit items-center gap-1 xl:gap-1.5'>
            {tower.map((item) => (
                <Socket
                    item={item}
                    key={item.slot}
                />
            ))}
            {pouch.length > 0 && (
                <Hint
                    hint={(
                        <div className='flex flex-col gap-1'>
                            <p className='text-muted-foreground'>In the pouch</p>
                            {pouch.map((item, index) => (
                                <p
                                    className='flex items-center gap-1.5'
                                    key={`${item.item}:${String(index)}`}
                                >
                                    <ItemIcon item={item.item} />
                                    {item.name}
                                    {item.stars > 0 && <span className='text-gold'>{stars(item.stars)}</span>}
                                </p>
                            ))}
                        </div>
                    )}
                >
                    <li className='px-1 text-xs text-muted-foreground tabular-nums'>
                        {`+${String(pouch.length)}`}
                        <span className='sr-only'> in the pouch</span>
                    </li>
                </Hint>
            )}
        </ul>
    );
};
