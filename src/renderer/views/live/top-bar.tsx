import type {JSX, ReactNode} from 'react';

import type {Stat} from '@/lib/symbols';

import {PerkIcon} from '@/components/perk-icon';
import {StatIcon} from '@/components/stat-icon';
import {formatFull, MODE_LABELS, percent} from '@/lib/format';

import type {Sample} from '../../../shared/live';
import type {Named} from '../../../shared/types';

import {WIN_TROPHIES} from '../../../shared/types';

interface FigureProps {
    children?: ReactNode;
    // Said after the number, and left out in a narrow window.
    note?    : string;
    stat     : Stat;
    value    : null | number;
}

interface TopBarProps {
    perk  : Named | null;
    sample: Sample;
}

const Figure = ({children, note, stat, value}: FigureProps): JSX.Element => (
    <span className='flex items-center gap-2 text-2xl leading-none font-semibold whitespace-nowrap tabular-nums'>
        <StatIcon
            className='size-7'
            stat={stat}
        />
        {value === null ? '-' : formatFull(value)}
        {note !== undefined && <span className='hidden text-xs font-normal text-muted-foreground @min-[56rem]:inline'>{note}</span>}
        {children}
    </span>
);

// The run's counts on one line, the way the game keeps them along the top of its screen.
export const TopBar = ({perk, sample}: TopBarProps): JSX.Element => {
    const {day, gold, income, level, lives, luck, maxHp, mode, rating, trophies, xp, xpMax} = sample;
    const experience = xp === null || xpMax === null ? null : `${formatFull(xp)} of ${formatFull(xpMax)} experience`;
    const extras = [
        maxHp === null ? null : `${formatFull(maxHp)} max health`,
        luck === null ? null : `luck ${formatFull(luck)}`,
    ].filter((extra) => extra !== null).join(', ');
    return (
        <header className='flex h-16 shrink-0 items-center gap-5 bg-well px-4 @min-[72rem]:gap-8 @min-[72rem]:px-6'>
            <h1 className='flex items-center gap-2 text-2xl leading-none font-semibold whitespace-nowrap tabular-nums'>
                <StatIcon
                    bare
                    className='size-7.5'
                    stat='day'
                />
                {`Day ${day === null ? '-' : String(day)}`}
            </h1>
            <Figure
                note={`of ${String(WIN_TROPHIES)}`}
                stat='trophies'
                value={trophies}
            />
            <Figure
                stat='lives'
                value={lives}
            />
            <Figure
                note={income === null ? undefined : `+${formatFull(income)} tomorrow`}
                stat='gold'
                value={gold}
            />
            <Figure
                stat='level'
                value={level}
            >
                {experience !== null && (
                    <span
                        aria-label={experience}
                        className='block h-2 w-18 overflow-hidden rounded-xs border border-input bg-black'
                        role='img'
                    >
                        <span
                            className='block h-full bg-[#e08bd8]'
                            style={{width: `${String(percent(xp ?? 0, xpMax ?? 0))}%`}}
                        />
                    </span>
                )}
            </Figure>
            <div className='ml-auto flex min-w-0 items-center gap-2.5'>
                <div className='min-w-0 text-right text-xs leading-tight text-muted-foreground'>
                    <p className='truncate text-sm font-semibold text-foreground'>{rating === null ? MODE_LABELS[mode] : `${MODE_LABELS[mode]}, ${formatFull(rating)}`}</p>
                    <p className='hidden truncate tabular-nums @min-[56rem]:block'>{extras}</p>
                </div>
                {perk && (
                    <PerkIcon
                        className='size-9'
                        name={perk.name}
                        perk={perk.key}
                    />
                )}
            </div>
        </header>
    );
};
