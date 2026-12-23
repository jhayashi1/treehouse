import type {JSX} from 'react';

import {percent} from '@/lib/format';

interface WinRateProps {
    runs: number;
    wins: number;
}

// Sits beside a column that already gives the number of runs, so the count of wins is
// left to the hover text.
export const WinRate = ({runs, wins}: WinRateProps): JSX.Element => {
    const rate = percent(wins, runs);
    return (
        <div
            className='flex items-center gap-2 tabular-nums'
            title={`Won ${String(wins)} of ${String(runs)}`}
        >
            <div className='h-1 w-16 overflow-hidden rounded-full bg-muted'>
                <div
                    className='h-full rounded-full bg-success'
                    style={{width: `${String(rate)}%`}}
                />
            </div>
            {`${String(Math.round(rate))}%`}
        </div>
    );
};
