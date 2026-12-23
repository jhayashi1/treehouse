import type {JSX, ReactNode} from 'react';

import {Link} from '@tanstack/react-router';

import type {DayRow} from '@/lib/run-detail';

import {EncounterArt, EncounterTooltip} from '@/components/encounter-chip';
import {ItemIcon} from '@/components/item-icon';
import {PackBadges} from '@/components/pack-badge';
import {StatIcon} from '@/components/stat-icon';
import {Button} from '@/components/ui/button';
import {Switch} from '@/components/ui/switch';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {storyOfEvent} from '@/lib/encounters';
import {keepFilters} from '@/lib/filters';
import {describeEvent, formatFull, stars} from '@/lib/format';
import {useIcons, useRun} from '@/lib/queries';
import {dayRows} from '@/lib/run-detail';
import {joinEvents, livesLost} from '@/lib/stage';
import {cn} from '@/lib/utils';

import type {RunEvent} from '../../../shared/live';
import type {Named} from '../../../shared/types';

interface CaptureSwitchProps {
    enabled: boolean;
}

interface DayCardProps {
    lost : number;
    row  : DayRow;
    runId: number;
    today: boolean;
}

interface DaysProps {
    day  : null | number;
    // The latest events, which can be newer than what the run's record held when it was read.
    live : RunEvent[];
    runId: number;
}

interface FootProps {
    children: ReactNode;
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

// Two rows of pictures. What does not fit is counted, so a card keeps its size all day.
const MOST_PAST = 4;
const MOST_TODAY = 14;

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

const MINI = 'relative z-10 flex h-8 shrink-0 items-center justify-center rounded-sm socket text-[0.625rem]';

// One thing that happened, as the picture of what it was about. Its sentence is the tooltip
// and what screen readers hear.
const Happening = ({event}: HappeningProps): JSX.Element => {
    const {data: icons = {}} = useIcons();
    const {amount, label} = describeEvent(event);
    if (event.type === 'encounter') {
        const picked = event.options.filter((option) => option.picked);
        return (
            <EncounterTooltip story={storyOfEvent(event)}>
                <li className={cn(MINI, 'min-w-8 gap-0.5 px-0.5')}>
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
                <li className={cn(MINI, 'w-8', event.type === 'sell' && 'opacity-45')}>
                    {event.item !== null && event.item in icons
                        ? (
                            <ItemIcon
                                className='size-7'
                                item={event.item}
                            />
                        )
                        : <span aria-hidden>{(event.name ?? '?').slice(0, 2)}</span>}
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

const Foot = ({children}: FootProps): JSX.Element => <span className='inline-flex items-center gap-1 whitespace-nowrap tabular-nums'>{children}</span>;

const Outcome = ({lost, row}: Pick<DayCardProps, 'lost' | 'row'>): JSX.Element | null => {
    if (row.results.includes('loss') || lost > 0) {
        return (
            <span className='inline-flex items-center gap-1 text-sm text-destructive tabular-nums'>
                <StatIcon
                    className='size-4.5'
                    label='Lost the fight'
                    stat='lives'
                />
                {lost > 0 && `-${String(lost)}`}
            </span>
        );
    }
    return row.results.includes('win')
        ? (
            <StatIcon
                className='size-4.5'
                label='Won the fight'
                stat='trophies'
            />
        )
        : null;
};

const DayCard = ({lost, row, runId, today}: DayCardProps): JSX.Element => {
    const things = [...row.bought, ...row.other.filter((event) => event.type !== 'level' && event.type !== 'lose')].toSorted((a, b) => a.t - b.t);
    const most = today ? MOST_TODAY : MOST_PAST;
    const shown = things.length > most ? things.slice(1 - most) : things;
    const level = row.other.findLast((event) => event.type === 'level')?.name ?? null;
    return (
        <li
            className={cn(
                'relative flex shrink-0 flex-col gap-2 rounded-md p-2 transition-colors focus-within:ring-2 focus-within:ring-ring',
                today ? 'min-w-76 flex-1 bg-accent hover:bg-accent/80' : 'w-23 bg-secondary hover:bg-accent/70'
            )}
        >
            <div className='flex h-5 items-center justify-between'>
                {/* The whole card is the link. */}
                <Link
                    aria-label={`Day ${String(row.day)}, open it in the run`}
                    className='text-base leading-5 font-semibold tabular-nums outline-none after:absolute after:inset-0'
                    params={{runId: String(runId)}}
                    search={(address) => ({...keepFilters(address), day: row.day})}
                    to='/runs/$runId'
                >
                    {today ? `Today, day ${String(row.day)}` : row.day}
                </Link>
                <Outcome
                    lost={lost}
                    row={row}
                />
            </div>
            <ul className='flex h-17 flex-wrap content-start gap-1 overflow-hidden'>
                {shown.map((event) => (
                    <Happening
                        event={event}
                        key={`${String(event.t)}:${event.type}:${event.item ?? ''}`}
                    />
                ))}
                {shown.length < things.length && (
                    <li className='flex h-8 w-8 items-center justify-center text-xs text-muted-foreground tabular-nums'>{`+${String(things.length - shown.length)}`}</li>
                )}
            </ul>
            <div className='flex h-4 items-center gap-2.5 text-xs text-muted-foreground'>
                {level !== null && (
                    <Foot>
                        <StatIcon
                            className='size-3.5'
                            label='Reached'
                            stat='level'
                        />
                        {today ? level : level.replace('level ', '')}
                    </Foot>
                )}
                {row.rerolls > 0 && (
                    <Foot>
                        <StatIcon
                            className='size-3.5'
                            stat='reroll'
                        />
                        {row.rerolls}
                    </Foot>
                )}
                {today && row.gained + row.spent > 0 && (
                    <Foot>
                        <StatIcon
                            className='size-3.5'
                            stat='gold'
                        />
                        {`${formatFull(row.gained)} in, ${formatFull(row.spent)} out`}
                    </Foot>
                )}
            </div>
        </li>
    );
};

export const Days = ({day, live, runId}: DaysProps): JSX.Element => {
    const {data: detail} = useRun(runId);
    const rows = dayRows(joinEvents(detail?.events ?? [], live), detail?.fights ?? []);
    const lost = livesLost(detail?.gold ?? []);
    const today = rows.find((row) => row.day === day) ?? {bought: [], day: day ?? 1, gained: 0, other: [], rerolls: 0, results: [], spent: 0};
    // Laid out from the right with today first, so the strip starts out showing the latest
    // days and is scrolled back to reach the first ones.
    return (
        <ol className='flex flex-row-reverse gap-1 overflow-x-auto pb-1'>
            {[today, ...rows.filter((row) => row !== today).toReversed()].map((row) => (
                <DayCard
                    key={row.day}
                    lost={lost.get(row.day) ?? 0}
                    row={row}
                    runId={runId}
                    today={row === today}
                />
            ))}
        </ol>
    );
};

// The run so far along the bottom of the page, with what stays the same all run on its heading.
export const Strip = ({children, enabled, packs, runId}: StripProps): JSX.Element => (
    <section
        aria-label='This run so far'
        className='shrink-0 px-4 pt-3 pb-3 @min-[72rem]:px-6'
    >
        <div className='mb-2 flex min-h-8 items-center gap-4'>
            <h2 className='shrink-0 text-base font-semibold'>This run so far</h2>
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
