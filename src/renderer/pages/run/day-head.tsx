import type {JSX} from 'react';

import {Link} from '@tanstack/react-router';

import {RESULT_LABELS} from '@/lib/format';
import {cn} from '@/lib/utils';

import type {FightResult} from '../../../shared/live';

interface DayHeadProps {
    day   : number;
    result: FightResult | null;
}

const RESULT_COLORS: Record<FightResult, string> = {
    loss   : 'text-destructive',
    unknown: 'text-muted-foreground',
    win    : 'text-success',
};

// A day and how its combat went. It opens that day in the list further down the page.
export const DayHead = ({day, result}: DayHeadProps): JSX.Element => (
    <Link
        className='inline-flex flex-col rounded-sm text-left text-xs leading-4 font-semibold whitespace-nowrap outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring'
        replace
        resetScroll={false}
        search={(address) => ({...address, day})}
        to='.'
    >
        {`Day ${String(day)}`}
        {result && <span className={cn('font-normal', RESULT_COLORS[result])}>{RESULT_LABELS[result]}</span>}
    </Link>
);
