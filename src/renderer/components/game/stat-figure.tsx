import type {JSX, ReactNode} from 'react';

import type {Stat} from '@/lib/symbols';

import {StatIcon} from '@/components/game/stat-icon';
import {formatNumber, otherCounters} from '@/lib/format';
import {cn} from '@/lib/utils';

interface CounterChipsProps {
    className?: string;
    // The game's combat-log counters for one item, e.g. poisonLog.
    counters  : Record<string, number>;
}

interface GoldProps {
    // The amount, already written the way it should read.
    children  : ReactNode;
    className?: string;
}

interface StatFigureProps {
    label  : string;
    // Null when the game has no symbol for this figure, which then keeps its word.
    stat   : null | Stat;
    // A short word after the number, e.g. "dealt".
    suffix?: string;
    value  : number;
}

// A number led by the game's symbol for what it counts.
const StatFigure = ({label, stat, suffix, value}: StatFigureProps): JSX.Element => (
    <span className='inline-flex items-center gap-1 whitespace-nowrap'>
        {stat
            ? (
                <StatIcon
                    className='size-5'
                    label={label}
                    stat={stat}
                />
            )
            : label}
        <span className='tabular-nums'>{formatNumber(value)}</span>
        {suffix}
    </span>
);

// An amount of gold, followed by the game's coin.
export const Gold = ({children, className}: GoldProps): JSX.Element => (
    <span className={cn('inline-flex shrink-0 items-center gap-1 tabular-nums', className)}>
        {children}
        <StatIcon stat='gold' />
    </span>
);

// What an item did in a fight besides damage and triggers, one figure for each counter.
export const CounterChips = ({className, counters}: CounterChipsProps): JSX.Element => (
    <span className={cn('inline-flex flex-wrap items-center gap-x-3 gap-y-1 align-middle', className)}>
        {otherCounters(counters).map((counter) => (
            <StatFigure
                key={counter.name}
                label={counter.label}
                stat={counter.stat}
                value={counter.value}
            />
        ))}
    </span>
);
