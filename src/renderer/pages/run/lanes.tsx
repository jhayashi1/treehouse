import type {CSSProperties, JSX} from 'react';

import type {BuildDay, Lane, LaneCell} from '@/lib/build-history';

import {ItemHint} from '@/components/game/item-details';
import {ItemIcon} from '@/components/game/item-icon';
import {StatIcon} from '@/components/game/stat-icon';
import {formatNumber, plural, stars} from '@/lib/format';
import {cn} from '@/lib/utils';

import {DayHead} from './day-head';

interface CellProps {
    cell : LaneCell;
    // Whether the item was there the day before and the day after, so that its bar runs on.
    from : boolean;
    until: boolean;
}

interface LanesProps {
    days : BuildDay[];
    lanes: Lane[];
}

// A bar's brown by the stars on the item, dark enough at its lightest for text on it.
const FILLS = ['oklch(0.36 0.045 62)', 'oklch(0.44 0.065 66)', 'oklch(0.5 0.085 70)', 'oklch(0.55 0.1 72)'];

// The columns of names and of gold, and the least a day needs for what its bar says.
const NAMES = 168;
const GOLD = 64;
const DAY_LEAST = 61;

const fillOf = ({stars: tier, where}: LaneCell): CSSProperties => (where === 'tower' ? {backgroundColor: FILLS[Math.min(tier, FILLS.length - 1)]} : {});

const describeCell = ({gained, left, stars: tier, where}: LaneCell): string => [
    where === 'none' ? '' : `In the ${where}`,
    tier > 0 ? plural(tier, 'star') : '',
    gained > 0 ? `${String(gained)} gained` : '',
    left ? left.how : '',
].filter(Boolean).join(', ');

const Cell = ({cell, from, until}: CellProps): JSX.Element => {
    const {gained, left, starred, stars: tier, where} = cell;
    return (
        <td className='bg-well p-0'>
            <span className='sr-only'>{describeCell(cell)}</span>
            <span
                aria-hidden
                className={cn(
                    'flex h-6 items-center gap-1 px-1.5 text-xs whitespace-nowrap tabular-nums',
                    where === 'pouch' && 'border-y border-dashed border-muted-foreground/70',
                    where === 'pouch' && !from && 'border-l',
                    where === 'pouch' && !until && 'border-r',
                    !from && 'rounded-l-[4px]',
                    !until && 'rounded-r-[4px]'
                )}
                style={fillOf(cell)}
            >
                {gained > 0 && <span className='font-semibold'>{`+${String(gained)}`}</span>}
                {starred && <span className='text-gold'>{stars(tier)}</span>}
                {left && <span className='text-muted-foreground'>{left.how === 'sold' ? `Sold +${String(left.gold)}` : 'Lost'}</span>}
            </span>
        </td>
    );
};

const Legend = (): JSX.Element => (
    <ul className='mb-2 flex justify-end gap-4 text-xs text-muted-foreground'>
        <li className='flex items-center gap-2'>
            <span
                className='h-3 w-6 rounded-[3px]'
                style={{backgroundColor: FILLS[1]}}
            />
            Tower
        </li>
        <li className='flex items-center gap-2'>
            <span className='h-3 w-6 rounded-[3px] border border-dashed border-muted-foreground/70' />
            Pouch
        </li>
    </ul>
);

export const Lanes = ({days, lanes}: LanesProps): JSX.Element => (
    <>
        {lanes.some((lane) => lane.cells.some((cell) => cell.where === 'pouch')) && <Legend />}
        <div className='relative overflow-x-auto'>
            <table
                className='w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-1'
                style={{minWidth: NAMES + GOLD + days.length * DAY_LEAST}}
            >
                <colgroup>
                    <col style={{width: NAMES}} />
                    {days.map(({day}) => <col key={day} />)}
                    <col style={{width: GOLD}} />
                </colgroup>
                <thead>
                    <tr>
                        <td />
                        {days.map(({day, result}) => (
                            <th
                                className='pl-1.5 text-left align-top'
                                key={day}
                                scope='col'
                            >
                                <DayHead
                                    day={day}
                                    result={result}
                                />
                            </th>
                        ))}
                        <th
                            className='pr-3 align-top'
                            scope='col'
                        >
                            <span className='flex justify-end'>
                                <StatIcon
                                    label='Gold spent on it'
                                    stat='gold'
                                />
                            </span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {lanes.map((lane) => (
                        <tr
                            className='h-9'
                            key={lane.item}
                        >
                            <th
                                className='sticky left-0 z-10 rounded-l-md bg-well pr-2 pl-2 text-left text-[0.8125rem] font-medium'
                                scope='row'
                            >
                                <ItemHint
                                    className='flex min-w-0 items-center gap-2'
                                    name={lane.name}
                                    stars={0}
                                >
                                    <ItemIcon
                                        className='size-6'
                                        item={lane.item}
                                    />
                                    <span className='truncate'>{lane.name}</span>
                                </ItemHint>
                            </th>
                            {lane.cells.map((cell, index) => (
                                <Cell
                                    cell={cell}
                                    from={(lane.cells[index - 1]?.where ?? 'none') === cell.where}
                                    key={cell.day}
                                    until={(lane.cells[index + 1]?.where ?? 'none') === cell.where}
                                />
                            ))}
                            <td className='rounded-r-md bg-well pr-3 text-right text-[0.8125rem] font-semibold tabular-nums'>
                                {lane.gold > 0 ? formatNumber(lane.gold) : <span className='font-normal text-muted-foreground'>-</span>}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    </>
);
