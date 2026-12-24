import type {JSX} from 'react';

import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {percent, winRateColor} from '@/lib/format';
import {cn} from '@/lib/utils';

interface WinRateProps {
    // Without the bar, for a table where the bar reads as part of the column beside it.
    bar?      : boolean;
    className?: string;
    runs      : number;
    wins      : number;
}

// Sits beside a column that already gives the number of runs, so the count of wins is
// left to the hover text. The bar of a single run is faint: one result says little.
export const WinRate = ({bar = true, className, runs, wins}: WinRateProps): JSX.Element => {
    const rate = Math.round(percent(wins, runs));
    const color = winRateColor(rate);
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <div className={cn('flex w-fit items-center gap-2 tabular-nums', className)}>
                    {bar && (
                        <div className='h-1.5 w-16 flex-1 overflow-hidden rounded-full bg-well'>
                            <div
                                className={cn('h-full rounded-full transition-[width] duration-400 ease-out', runs === 1 && 'opacity-50')}
                                style={{backgroundColor: color, width: `${String(rate)}%`}}
                            />
                        </div>
                    )}
                    <span
                        className='w-10 text-right font-semibold'
                        style={{color}}
                    >
                        {`${String(rate)}%`}
                    </span>
                </div>
            </TooltipTrigger>
            <TooltipContent>{`Won ${String(wins)} of ${String(runs)}`}</TooltipContent>
        </Tooltip>
    );
};
