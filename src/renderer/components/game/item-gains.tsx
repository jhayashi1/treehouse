import type {JSX} from 'react';

import {Infinity as Lasting} from 'lucide-react';

import type {Gain, NeighbourGain, StatGain} from '@/lib/gains';

import {ItemIcon} from '@/components/game/item-icon';
import {StatIcon} from '@/components/game/stat-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {describeGain, formatChange, formatStat, gainMarker} from '@/lib/format';
import {gainsByStat} from '@/lib/gains';
import {isStat, STAT_LABELS} from '@/lib/symbols';
import {cn} from '@/lib/utils';

interface GainChipsProps {
    className?: string;
    // What changed on the neighbours this item acts on.
    given     : NeighbourGain[];
    // What changed on the item itself.
    own       : Gain[];
}

interface GainFigureProps {
    gain : StatGain;
    // The item the change is on, when it is not the one the figure sits beside.
    on?  : NeighbourGain;
}

const WHERE = {above: 'above', below: 'below', left: 'to the left', right: 'to the right'};

const toneOf = (kept?: boolean): string => (kept ? 'text-gold' : 'text-success');

// Where the stat started, each part of the change on a line of its own, and where it stands.
const Breakdown = ({gain, on}: GainFigureProps): JSX.Element => (
    <div className='grid grid-cols-[auto_auto_auto] items-center gap-x-2 gap-y-1 tabular-nums'>
        <p className='col-span-3 flex items-center gap-1.5 font-semibold'>
            {isStat(gain.stat) && (
                <StatIcon
                    bare
                    stat={gain.stat}
                />
            )}
            {isStat(gain.stat) ? STAT_LABELS[gain.stat] : gain.stat}
        </p>
        {on && (
            <p className='col-span-3 flex items-center gap-1.5 text-muted-foreground'>
                <ItemIcon
                    className='size-4'
                    item={on.neighbour.item}
                />
                {`${on.neighbour.name}, ${WHERE[on.where]}`}
            </p>
        )}
        <span className='col-start-1 text-muted-foreground'>Before</span>
        <span className='text-right'>{formatStat(gain.stat, gain.from)}</span>
        {gain.parts.map((part) => (
            <div
                className='contents'
                key={String(part.kept)}
            >
                <span className='col-start-1 text-muted-foreground'>{`${formatStat(part.stat, part.from)} → ${formatStat(part.stat, part.to)}`}</span>
                <span className={cn('text-right font-semibold', toneOf(part.kept))}>{formatChange(part)}</span>
                <span className={cn('flex items-center gap-1', toneOf(part.kept))}>
                    {gainMarker(part.kept)}
                    {part.kept && <Lasting className='size-3 shrink-0' />}
                </span>
            </div>
        ))}
        <span className='col-start-1 text-muted-foreground'>Now</span>
        <span className='text-right font-semibold'>{formatStat(gain.stat, gain.to)}</span>
    </div>
);

// One stat's whole change. Gold with the lasting mark when the item keeps all of it, green
// when all of it is for this combat, and the plain text colour behind a mark of both colours
// when it is some of each: the mark's shape tells the three apart without the colours.
const GainFigure = ({gain, on}: GainFigureProps): JSX.Element => {
    const kept = gain.parts.some((part) => part.kept);
    const forNow = gain.parts.some((part) => !part.kept);
    const sentence = `${on ? `${on.neighbour.name}, ${WHERE[on.where]}: ` : ''}${describeGain(gain)}`;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span
                    aria-label={sentence}
                    className={cn(
                        'inline-flex items-center gap-0.5 rounded-sm whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        kept && forNow ? 'text-foreground' : toneOf(kept)
                    )}
                    role='img'
                    tabIndex={0}
                >
                    {kept && !forNow && <Lasting className='size-3 shrink-0' />}
                    {kept && forNow && <span className='mr-0.5 size-2 shrink-0 rounded-full bg-linear-90 from-gold from-50% to-success to-50%' />}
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
            <TooltipContent>
                <Breakdown
                    gain={gain}
                    on={on}
                />
            </TooltipContent>
        </Tooltip>
    );
};

// What a combat has changed on an item, and on the neighbours it acts on, one figure for
// each stat. Each figure's tooltip tells what is kept from what is for this combat only.
export const GainChips = ({className, given, own}: GainChipsProps): JSX.Element => (
    <span className={cn('inline-flex items-center gap-x-2', className)}>
        {gainsByStat(own).map((gain) => (
            <GainFigure
                gain={gain}
                key={gain.stat}
            />
        ))}
        {given.flatMap((entry) => gainsByStat(entry.gains).map((gain) => (
            <GainFigure
                gain={gain}
                key={`${entry.where}-${gain.stat}`}
                on={entry}
            />
        )))}
    </span>
);
