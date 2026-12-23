import type {JSX} from 'react';

import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

interface PerkProps {
    // The size of the picture, e.g. size-10.
    className?: string;
    name      : string;
    // The key the game names the perk by, e.g. perk24.
    perk      : string;
}

const PICTURE = 'size-7 align-middle shrink-0 rounded-sm';

const usePerkPicture = (perk: string): null | string => {
    const {data: icons} = useIcons();
    const key = `perk:${perk}`;
    return icons && key in icons ? icons[key] : null;
};

// The perk's picture from the game, standing in for its name. The name stays as what
// screen readers hear and as the tooltip, and is written out while there is no picture.
export const PerkIcon = ({className, name, perk}: PerkProps): JSX.Element => {
    const picture = usePerkPicture(perk);
    return picture === null
        ? <span>{name}</span>
        : (
            <Tooltip>
                <TooltipTrigger asChild>
                    <span
                        aria-label={name}
                        className={cn('inline-flex', PICTURE, className)}
                        role='img'
                    >
                        <img
                            alt=''
                            className='size-full rounded-[inherit]'
                            src={picture}
                        />
                    </span>
                </TooltipTrigger>
                <TooltipContent>{name}</TooltipContent>
            </Tooltip>
        );
};

// The perk's picture with its name written beside it, for places with room for both.
export const PerkLabel = ({className, name, perk}: PerkProps): JSX.Element => {
    const picture = usePerkPicture(perk);
    return (
        <span className='inline-flex items-center gap-2 align-middle'>
            {picture !== null && (
                <img
                    alt=''
                    className={cn(PICTURE, className)}
                    src={picture}
                />
            )}
            {name}
        </span>
    );
};
