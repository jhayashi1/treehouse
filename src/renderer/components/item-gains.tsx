import type {JSX} from 'react';

import type {Gain, NeighbourGain} from '@/lib/gains';

import {ItemIcon} from '@/components/item-icon';
import {StatIcon} from '@/components/stat-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {describeGain, formatChange} from '@/lib/format';
import {isStat} from '@/lib/symbols';
import {cn} from '@/lib/utils';

interface GainChipsProps {
    className?: string;
    // What changed on the neighbours this item acts on.
    given     : NeighbourGain[];
    // What changed on the item itself.
    own       : Gain[];
}

interface GainFigureProps {
    gain : Gain;
    // The item the change is on, when it is not the one the figure sits beside.
    on?  : NeighbourGain;
}

const WHERE = {above: 'above', below: 'below', left: 'to the left', right: 'to the right'};

const GainFigure = ({gain, on}: GainFigureProps): JSX.Element => {
    const sentence = `${on ? `${on.neighbour.name}, ${WHERE[on.where]}: ` : ''}${describeGain(gain)}`;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span
                    aria-label={sentence}
                    className='inline-flex items-center gap-0.5 whitespace-nowrap text-success'
                    role='img'
                >
                    {on && (
                        <ItemIcon
                            className='size-4'
                            item={on.neighbour.item}
                        />
                    )}
                    {isStat(gain.stat) && (
                        <StatIcon
                            bare
                            stat={gain.stat}
                        />
                    )}
                    <span className='tabular-nums'>{formatChange(gain)}</span>
                </span>
            </TooltipTrigger>
            <TooltipContent>{sentence}</TooltipContent>
        </Tooltip>
    );
};

// What a fight has changed for good on an item, and on the neighbours it acts on.
export const GainChips = ({className, given, own}: GainChipsProps): JSX.Element => (
    <span className={cn('inline-flex items-center gap-x-2', className)}>
        {own.map((gain) => (
            <GainFigure
                gain={gain}
                key={gain.stat}
            />
        ))}
        {given.flatMap((entry) => entry.gains.map((gain) => (
            <GainFigure
                gain={gain}
                key={`${entry.where}-${gain.stat}`}
                on={entry}
            />
        )))}
    </span>
);
