import type {JSX} from 'react';

import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

interface ItemIconProps {
    className?: string;
    // Game object name without the obj_ prefix, e.g. huntersTome.
    item      : string;
}

// The item's picture from the game. It always sits beside the item's name, so it is
// hidden from screen readers. While no icons are available nothing is drawn; once they
// are, an item without one keeps an empty space so that names still line up.
export const ItemIcon = ({className, item}: ItemIconProps): JSX.Element | null => {
    const {data: icons} = useIcons();
    if (!icons || Object.keys(icons).length === 0) {
        return null;
    }
    const size = cn('size-5 shrink-0', className);
    return item in icons
        ? (
            <img
                alt=''
                className={size}
                src={icons[item]}
            />
        )
        : <span className={size} />;
};
