import type {JSX, ReactNode} from 'react';

import {Link} from '@tanstack/react-router';
import {ChevronDown, ChevronUp} from 'lucide-react';
import {useState} from 'react';

import type {DayRow} from '@/lib/run-detail';

import {EncounterArt, EncounterTooltip} from '@/components/game/encounter-chip';
import {ItemIcon} from '@/components/game/item-icon';
import {PackBadges} from '@/components/game/pack-badge';
import {PlayerName} from '@/components/game/player-name';
import {StatIcon} from '@/components/game/stat-icon';
import {Button} from '@/components/ui/button';
import {Switch} from '@/components/ui/switch';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {storyOfEvent} from '@/lib/encounters';
import {keepFilters} from '@/lib/filters';
import {describeEvent, describeHealth, describeIncome, formatFull, formatNumber, plural, stars} from '@/lib/format';
import {useIcons, useRun} from '@/lib/queries';
import {dayRows} from '@/lib/run-detail';
import {describeDayFight, joinEvents, livesLost} from '@/lib/stage';
import {cn} from '@/lib/utils';

import type {FightRecord, RunEvent} from '../../../shared/live';
import type {Named} from '../../../shared/types';

interface CaptureSwitchProps {
    enabled: boolean;
}

interface Combat {
    opponent: null | string;
    underWay: boolean;
}

interface DayCardProps {
    // The combat on screen, on today's card: who it is against, and whether it is still going.
    combat? : Combat | null;
    fights  : FightRecord[];
    lost    : number;
    // Told how much room the card's pictures have. Every card has the same, so one tells.
    measure?: (list: HTMLUListElement) => () => void;
    row     : DayRow;
    // How many rows of pictures fit.
    rows    : number;
    runId   : number;
    today   : boolean;
}

interface DaysProps {
    // The combat on screen, if there is one.
    combat: Combat | null;
    day  : null | number;
    // The latest events, which can be newer than what the run's record held when it was read.
    live : RunEvent[];
    runId: number;
}

interface FigureProps {
    children: ReactNode;
    // The figure in words: its tooltip, and what screen readers hear in place of the symbol.
    says    : string;
}

interface HappeningProps {
    event: RunEvent;
}

interface StripProps {
    children?: ReactNode;
    enabled  : boolean;
    packs    : Named[];
    runId    : null | number;
}

// A picture's frame and the gap to the next, in pixels, and how many fit across a card:
// a past day's, and today's at its narrowest. What does not fit is counted, so a card
// keeps its size all day.
const FRAME = 32;
const GAP = 4;
const ACROSS_PAST = 4;
const ACROSS_TODAY = 9;

export const CaptureSwitch = ({enabled}: CaptureSwitchProps): JSX.Element => (
    <label className='flex shrink-0 items-center gap-2 text-xs text-muted-foreground'>
        Live capture
        <Switch
            checked={enabled}
            onCheckedChange={(checked) => {
                void window.api.setLiveCapture(checked);
            }}
        />
    </label>
);

// The whole card is a link, and these stand above it so that they can be pointed at.
const MINI = 'relative z-10 flex size-8 shrink-0 items-center justify-center rounded-sm socket text-[0.625rem]';

// One thing that happened, as the picture of what it was about. Its sentence is the tooltip
// and what screen readers hear. A sold item is dimmed, one that cost nothing has a plus,
// and an upgrade has its stars.
const Happening = ({event}: HappeningProps): JSX.Element => {
    const {data: icons = {}} = useIcons();
    const {amount, label} = describeEvent(event);
    if (event.type === 'encounter') {
        const picked = event.options.filter((option) => option.picked);
        return (
            <EncounterTooltip story={storyOfEvent(event)}>
                <li className={cn(MINI, 'w-auto min-w-8 gap-0.5 px-0.75')}>
                    {(picked.length > 0 ? picked : event.options).map((option) => (
                        <EncounterArt
                            className='size-6.5'
                            icon={`encounter:${option.key}`}
                            key={option.key}
                        />
                    ))}
                    <span className='sr-only'>{label}</span>
                </li>
            </EncounterTooltip>
        );
    }
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <li className={cn(MINI, event.type === 'sell' && 'opacity-45')}>
                    {event.item !== null && event.item in icons
                        ? (
                            <ItemIcon
                                className='size-6.5'
                                item={event.item}
                            />
                        )
                        : <span aria-hidden>{(event.name ?? '?').slice(0, 2)}</span>}
                    {event.type === 'gain' && (
                        <span
                            aria-hidden
                            className='absolute top-0 right-0 flex size-2.5 items-center justify-center rounded-bl-sm bg-success text-[0.625rem] leading-none font-bold text-background'
                        >
                            +
                        </span>
                    )}
                    {event.type === 'use' && (
                        <span
                            aria-hidden
                            className='absolute top-0.5 right-0.5 size-2 rounded-full bg-violet'
                        />
                    )}
                    {event.stars > 0 && (
                        <span
                            aria-hidden
                            className='absolute inset-x-0 -bottom-0.5 text-center text-[0.625rem] leading-none text-gold [text-shadow:0_0_3px_#000,0_0_2px_#000]'
                        >
                            {stars(event.stars)}
                        </span>
                    )}
                    <span className='sr-only'>{label}</span>
                </li>
            </TooltipTrigger>
            <TooltipContent>{amount === null ? label : `${label}, ${amount} gold`}</TooltipContent>
        </Tooltip>
    );
};

// A symbol and its number. The words for the two are the tooltip and the accessible name.
const Figure = ({children, says}: FigureProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>
            <span
                aria-label={says}
                className='relative z-10 inline-flex items-center gap-1 whitespace-nowrap tabular-nums'
                role='img'
            >
                {children}
            </span>
        </TooltipTrigger>
        <TooltipContent>{says}</TooltipContent>
    </Tooltip>
);

const Outcome = ({lost, row}: Pick<DayCardProps, 'lost' | 'row'>): JSX.Element | null => {
    if (row.results.includes('loss') || lost > 0) {
        return (
            <Figure says={lost > 0 ? `Lost ${plural(lost, 'life', 'lives')}` : 'Lost the combat'}>
                <StatIcon
                    bare
                    className='size-4.5'
                    stat='lives'
                />
                {lost > 0 && <span className='text-sm text-destructive'>{`-${String(lost)}`}</span>}
            </Figure>
        );
    }
    return row.results.includes('win')
        ? (
            <Figure says='Won the combat'>
                <StatIcon
                    bare
                    className='size-4.5'
                    stat='trophies'
                />
            </Figure>
        )
        : null;
};

// The day's counts along the foot of its card: the level reached and the rerolls, then
// the gold that came in and went out and the income items added in combat. A card is
// widened by figures too long for it, so that they never run into the next day's.
const Tally = ({row, today}: Pick<DayCardProps, 'row' | 'today'>): JSX.Element => {
    const level = row.other.findLast((event) => event.type === 'level')?.name ?? null;
    const when = today ? 'today' : 'that day';
    const free = row.freeRerolls > 0 ? `, ${String(row.freeRerolls)} of them free` : '';
    return (
        <div className='grid h-8.5 w-max shrink-0 grid-rows-2 items-center gap-y-0.5 text-xs leading-4 text-muted-foreground'>
            <div className='flex items-center gap-2.5'>
                {level !== null && (
                    <Figure says={`Reached ${level}`}>
                        <StatIcon
                            bare
                            className='size-3.5'
                            stat='level'
                        />
                        {level.replace('level ', '')}
                    </Figure>
                )}
                {row.health.length > 0 && (
                    <Figure says={describeHealth(row.health)}>
                        <StatIcon
                            bare
                            className='size-3.5'
                            stat='maxhp'
                        />
                        {`+${formatNumber(row.health.reduce((sum, gain) => sum + gain.amount, 0))}`}
                    </Figure>
                )}
                {row.rerolls > 0 && (
                    <Figure says={`${plural(row.rerolls, 'reroll')} ${when}${free}`}>
                        <StatIcon
                            bare
                            className='size-3.5'
                            stat='reroll'
                        />
                        {row.rerolls}
                    </Figure>
                )}
            </div>
            <div className='flex items-center gap-2'>
                {row.gained + row.spent > 0 && (
                    <Figure says={`${formatFull(row.gained)} gold received and ${formatFull(row.spent)} spent ${when}`}>
                        <StatIcon
                            bare
                            className='size-3.5'
                            stat='gold'
                        />
                        <span className='inline-flex items-center text-success'>
                            <ChevronUp
                                aria-hidden
                                className='size-3.5'
                            />
                            {formatFull(row.gained)}
                        </span>
                        <span className='inline-flex items-center text-destructive'>
                            <ChevronDown
                                aria-hidden
                                className='size-3.5'
                            />
                            {formatFull(row.spent)}
                        </span>
                    </Figure>
                )}
                {row.income.length > 0 && (
                    <Figure says={describeIncome(row.income)}>
                        <StatIcon
                            bare
                            className='size-3.5'
                            stat='income'
                        />
                        {`+${formatNumber(row.income.reduce((sum, gain) => sum + gain.amount, 0))}`}
                    </Figure>
                )}
            </div>
        </div>
    );
};

const DayCard = ({combat = null, fights, lost, measure, row, rows, runId, today}: DayCardProps): JSX.Element => {
    const against = describeDayFight(fights);
    // A combat that is going on, or that has ended and is not on record yet, speaks for today
    // before the day's last result does.
    const fighting = combat !== null && (combat.underWay || !against);
    const said = fighting
        ? {opponent: combat.opponent, words: combat.opponent === null ? 'In combat' : 'In combat with'}
        : against ?? {opponent: null, words: today ? 'No combat yet' : ''};
    const things = [...row.bought, ...row.other.filter((event) => !['choice', 'health', 'level', 'lose'].includes(event.type))].toSorted((a, b) => a.t - b.t);
    const most = rows * (today ? ACROSS_TODAY : ACROSS_PAST);
    const shown = things.length > most ? things.slice(1 - most) : things;
    return (
        <li
            className={cn(
                'relative flex h-[calc(100cqh-0.75rem)] shrink-0 flex-col gap-1 rounded-md p-2 transition-colors focus-within:ring-2 focus-within:ring-ring',
                today ? 'min-w-88 flex-1 bg-accent hover:bg-accent/80' : 'w-min min-w-40 bg-secondary hover:bg-accent/70'
            )}
        >
            <div>
                <div className='flex h-5 items-center justify-between gap-2'>
                    {/* The whole card is the link. */}
                    <Link
                        aria-label={`Day ${String(row.day)}, open it in the run`}
                        className='inline-flex items-center gap-1.5 text-base leading-5 font-semibold whitespace-nowrap tabular-nums outline-none after:absolute after:inset-0'
                        params={{runId: String(runId)}}
                        search={(address) => ({...keepFilters(address), day: row.day})}
                        to='/runs/$runId'
                    >
                        <StatIcon
                            bare
                            className='size-4'
                            stat='day'
                        />
                        {today ? `Today, day ${String(row.day)}` : `Day ${String(row.day)}`}
                    </Link>
                    <Outcome
                        lost={lost}
                        row={row}
                    />
                </div>
                <p className='h-4 w-0 min-w-full truncate text-xs leading-4 text-muted-foreground'>
                    {said.words}
                    {said.opponent && <PlayerName className='ml-1'>{said.opponent}</PlayerName>}
                </p>
            </div>
            <ul
                className='flex min-h-0 flex-1 flex-wrap content-start gap-1 overflow-hidden'
                ref={measure}
            >
                {shown.map((event) => (
                    <Happening
                        event={event}
                        key={`${String(event.t)}:${event.type}:${event.item ?? ''}`}
                    />
                ))}
                {shown.length < things.length && (
                    <li className='flex size-8 items-center justify-center text-xs text-muted-foreground tabular-nums'>{`+${String(things.length - shown.length)}`}</li>
                )}
            </ul>
            <Tally
                row={row}
                today={today}
            />
        </li>
    );
};

export const Days = ({combat, day, live, runId}: DaysProps): JSX.Element => {
    const {data: detail} = useRun(runId);
    // The height the pictures have in a card, which follows the window's.
    const [room, setRoom] = useState(0);
    const measure = (list: HTMLUListElement): (() => void) => {
        const observer = new ResizeObserver(([entry]) => {
            setRoom(entry.contentRect.height);
        });
        observer.observe(list);
        return () => {
            observer.disconnect();
        };
    };
    const fights = detail?.fights ?? [];
    const rows = dayRows(joinEvents(detail?.events ?? [], live), fights);
    const lost = livesLost(detail?.gold ?? []);
    const today = rows.find((row) => row.day === day) ?? {bought: [], day: day ?? 1, freeRerolls: 0, gained: 0, health: [], income: [], other: [], rerolls: 0, results: [], spent: 0};
    // Laid out from the right with today first, so the strip starts out showing the latest
    // days and is scrolled back to reach the first ones. Its height leaves room for the
    // scrollbar a long run brings, so that nothing moves when it appears. The cards take
    // their height from the box around them, which gives some up when the stage needs it.
    return (
        <div className='h-[calc(var(--day-card)+0.75rem)] min-h-35 shrink day-card-size [container-type:size]'>
            <ol className='flex h-full flex-row-reverse gap-1.5 overflow-x-auto'>
                {[today, ...rows.filter((row) => row !== today).toReversed()].map((row) => (
                    <DayCard
                        combat={row === today ? combat : null}
                        fights={fights.filter((fight) => fight.day === row.day)}
                        key={row.day}
                        lost={lost.get(row.day) ?? 0}
                        measure={row === today ? measure : undefined}
                        row={row}
                        rows={Math.max(1, Math.floor((room + GAP) / (FRAME + GAP)))}
                        runId={runId}
                        today={row === today}
                    />
                ))}
            </ol>
        </div>
    );
};

// The run so far along the bottom of the page, with what stays the same all run on its heading.
export const Strip = ({children, enabled, packs, runId}: StripProps): JSX.Element => (
    <section
        aria-label='This run so far'
        className='flex min-h-49 flex-[0_1000_auto] flex-col px-4 py-2 @min-[72rem]:px-6'
    >
        <div className='mb-2 flex min-h-8 shrink-0 items-center gap-4'>
            <h2 className='sr-only'>This run so far</h2>
            <PackBadges packs={packs} />
            <div className='ml-auto flex shrink-0 items-center gap-3'>
                <CaptureSwitch enabled={enabled} />
                {runId !== null && (
                    <Button
                        asChild
                        size='sm'
                        variant='secondary'
                    >
                        <Link
                            params={{runId: String(runId)}}
                            search={keepFilters}
                            to='/runs/$runId'
                        >
                            Open run
                        </Link>
                    </Button>
                )}
            </div>
        </div>
        {children}
    </section>
);
