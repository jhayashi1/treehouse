import type {JSX, ReactNode} from 'react';

import {useState} from 'react';

import type {Stat} from '@/lib/symbols';

import {PerkIcon} from '@/components/game/perk-icon';
import {StatIcon} from '@/components/game/stat-icon';
import {formatFull, MODE_LABELS, percent} from '@/lib/format';
import {cn} from '@/lib/utils';

import type {Sample} from '../../../shared/live';
import type {Named} from '../../../shared/types';

import {WIN_TROPHIES} from '../../../shared/types';

interface DeltaState {
    delta: number;
    prev : null | number;
    seq  : number;
}

interface FigureProps {
    children?: ReactNode;
    // Show a brief floating delta when this count changes mid-run.
    delta?   : boolean;
    // Said after the number, and left out in a narrow window.
    note?    : string;
    stat     : Stat;
    value    : null | number;
}

interface TopBarProps {
    perk  : Named | null;
    sample: Sample;
}

const useValueDelta = (value: null | number, enabled: boolean): {delta: number; seq: number} => {
    const [state, setState] = useState<DeltaState>({delta: 0, prev: value, seq: 0});
    if (value !== state.prev) {
        const diff = enabled && value !== null && state.prev !== null ? value - state.prev : 0;
        setState({delta: diff, prev: value, seq: diff === 0 ? state.seq : state.seq + 1});
    }
    return {delta: state.delta, seq: state.seq};
};

const Figure = ({children, delta = false, note, stat, value}: FigureProps): JSX.Element => {
    const change = useValueDelta(value, delta);
    return (
        <span className='relative flex items-center gap-2 text-2xl leading-none font-semibold whitespace-nowrap tabular-nums'>
            <StatIcon
                className='size-7'
                stat={stat}
            />
            <span
                className={cn('inline-block', change.seq > 0 && 'stat-bump')}
                key={change.seq}
            >
                {value === null ? '-' : formatFull(value)}
            </span>
            {change.seq > 0 && change.delta !== 0 && (
                <span
                    aria-hidden
                    className={cn(
                        'pointer-events-none absolute -top-2 left-8 text-xs font-bold tabular-nums float-delta',
                        change.delta > 0 ? 'text-success' : 'text-destructive'
                    )}
                    key={`d:${String(change.seq)}`}
                >
                    {`${change.delta > 0 ? '+' : ''}${formatFull(change.delta)}`}
                </span>
            )}
            {note !== undefined && <span className='hidden text-xs font-normal text-muted-foreground @min-[56rem]:inline'>{note}</span>}
            {children}
        </span>
    );
};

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
                delta
                note={`of ${String(WIN_TROPHIES)}`}
                stat='trophies'
                value={trophies}
            />
            <Figure
                delta
                stat='lives'
                value={lives}
            />
            <Figure
                delta
                note={income === null ? undefined : `+${formatFull(income)} tomorrow`}
                stat='gold'
                value={gold}
            />
            <Figure
                delta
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
                            className='block h-full bg-[#e08bd8] transition-[width] duration-300 ease-out'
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
