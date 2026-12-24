import type {JSX, ReactNode} from 'react';

import {useNavigate, useSearch} from '@tanstack/react-router';
import {ChevronRight} from 'lucide-react';

import type {DayRow} from '@/lib/run-detail';

import {EncounterChip} from '@/components/encounter-chip';
import {GainChips} from '@/components/item-gains';
import {ItemIcon} from '@/components/item-icon';
import {ResultBadge} from '@/components/result-badge';
import {Section} from '@/components/section';
import {CounterChips, Gold} from '@/components/stat-figure';
import {StatIcon} from '@/components/stat-icon';
import {storyOfEvent} from '@/lib/encounters';
import {describeEvent, formatDuration, formatNumber, plural, stars} from '@/lib/format';
import {gainsBetween} from '@/lib/gains';
import {dayRows, fightDamage} from '@/lib/run-detail';
import {describeFight} from '@/lib/stage';
import {cn} from '@/lib/utils';

import type {FightItem, FightRecord, RunEvent} from '../../../shared/live';

interface ColumnProps {
    children: ReactNode;
    title   : ReactNode;
}

interface DayProps {
    fights  : FightRecord[];
    onToggle: () => void;
    open    : boolean;
    row     : DayRow;
}

interface FightProps {
    fight: FightRecord;
}

interface SideProps {
    // Your side's color, or the opponent's.
    color: string;
    items: FightItem[];
    owner: string;
}

interface TimelineProps {
    events: RunEvent[];
    fights: FightRecord[];
}

const PLAYER = 1;

const Column = ({children, title}: ColumnProps): JSX.Element => (
    <div className='min-w-0'>
        <h4 className='flex items-center gap-1.5 text-xs font-medium tracking-wider text-muted-foreground uppercase'>{title}</h4>
        <div className='mt-2'>{children}</div>
    </div>
);

const Side = ({color, items, owner}: SideProps): JSX.Element => (
    <Column
        title={(
            <>
                <span
                    className='size-2 rounded-full'
                    style={{backgroundColor: color}}
                />
                {owner}
            </>
        )}
    >
        {items.length === 0
            ? <p className='text-xs text-muted-foreground'>No items recorded.</p>
            : (
                <ul className='flex flex-col gap-1.5'>
                    {items.toSorted((a, b) => (b.counters.damageLog ?? 0) - (a.counters.damageLog ?? 0)).map((item) => (
                        <li
                            className='flex items-start justify-between gap-3 text-[0.8125rem]'
                            key={item.id}
                        >
                            <span className='flex min-w-0 items-start gap-2'>
                                <ItemIcon
                                    className='size-6'
                                    item={item.item}
                                />
                                <span className='min-w-0'>
                                    <span className='block leading-6'>
                                        {item.name}
                                        {item.stars > 0 && <span className='ml-1 text-gold'>{stars(item.stars)}</span>}
                                    </span>
                                    <span className='flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground empty:hidden'>
                                        <CounterChips
                                            className='empty:hidden'
                                            counters={item.counters}
                                        />
                                        {gainsBetween(item.before, item.stats).length > 0 && (
                                            <GainChips
                                                given={[]}
                                                own={gainsBetween(item.before, item.stats)}
                                            />
                                        )}
                                    </span>
                                </span>
                            </span>
                            <span className='shrink-0 leading-6 font-semibold tabular-nums'>{formatNumber(item.counters.damageLog ?? 0)}</span>
                        </li>
                    ))}
                </ul>
            )}
    </Column>
);

const Fight = ({fight}: FightProps): JSX.Element => {
    const inTower = fight.items.filter((item) => item.slot > 0);
    return (
        <div className='col-span-2'>
            <p className='mb-3 text-xs text-muted-foreground tabular-nums'>{`${describeFight(fight)}.`}</p>
            {inTower.length === 0
                ? <p className='rounded-lg p-3 text-xs text-muted-foreground well'>This fight was not recorded item by item.</p>
                : (
                    <div className='grid grid-cols-2 gap-6'>
                        <Side
                            color='var(--chart-1)'
                            items={inTower.filter((item) => item.team === PLAYER)}
                            owner='Damage by your items'
                        />
                        <Side
                            color='var(--chart-2)'
                            items={inTower.filter((item) => item.team !== PLAYER)}
                            owner={`Damage by ${fight.enemyName ?? 'the opponent'}`}
                        />
                    </div>
                )}
        </div>
    );
};

const Decisions = ({row}: Pick<DayProps, 'row'>): JSX.Element => {
    const encounters = row.other.filter((event) => event.type === 'encounter');
    const rest = [...row.bought, ...row.other.filter((event) => event.type !== 'encounter')].toSorted((a, b) => a.t - b.t);
    return (
        <Column title='Shop and decisions'>
            {encounters.length + rest.length === 0 && <p className='text-xs text-muted-foreground'>Nothing bought or changed.</p>}
            {encounters.length > 0 && (
                <div className='mb-2 flex flex-wrap gap-1'>
                    {encounters.map((event) => (
                        <EncounterChip
                            key={event.t}
                            story={storyOfEvent(event)}
                        />
                    ))}
                </div>
            )}
            <ul className='flex flex-col gap-1'>
                {rest.map((event) => {
                    const {amount, label} = describeEvent(event);
                    return (
                        <li
                            className='flex min-h-6 items-center justify-between gap-3 text-[0.8125rem]'
                            key={`${String(event.t)}:${event.type}:${event.item ?? ''}`}
                        >
                            <span className='flex min-w-0 items-center gap-2'>
                                {event.item !== null && (
                                    <ItemIcon
                                        className='size-5'
                                        item={event.item}
                                    />
                                )}
                                {label}
                            </span>
                            {amount && <Gold className='text-xs text-muted-foreground'>{amount}</Gold>}
                        </li>
                    );
                })}
            </ul>
            <p className='mt-2 border-t pt-2 text-xs text-muted-foreground tabular-nums'>
                {`${plural(row.rerolls, 'reroll')}, ${formatNumber(row.gained)} gold in and ${formatNumber(row.spent)} out`}
            </p>
        </Column>
    );
};

const Day = ({fights, onToggle, open, row}: DayProps): JSX.Element => {
    const panel = `day-${String(row.day)}`;
    const dealt = fights.reduce((sum, fight) => sum + fightDamage(fight).dealt, 0);
    const taken = fights.reduce((sum, fight) => sum + fightDamage(fight).taken, 0);
    return (
        <li
            className={cn('scroll-my-4 rounded-lg well', open && 'border-primary/35!')}
            // A link to one day of a run lands on that day.
            ref={open
                ? (element): void => {
                    element?.scrollIntoView({block: 'nearest'});
                }
                : undefined}
        >
            <h3>
                <button
                    aria-controls={panel}
                    aria-expanded={open}
                    className='grid w-full grid-cols-[1rem_3.5rem_4.5rem_minmax(6rem,1fr)_10.5rem_9.5rem_9rem] items-center gap-x-3 rounded-lg px-3 py-2.5 text-left text-[0.8125rem] tabular-nums outline-none hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/6 max-xl:grid-cols-[1rem_3.5rem_4.5rem_minmax(5rem,1fr)_10rem_9rem]'
                    onClick={onToggle}
                    type='button'
                >
                    <ChevronRight className={cn('size-4 text-primary transition-transform motion-reduce:transition-none', open && 'rotate-90')} />
                    <span className='font-semibold'>{`Day ${String(row.day)}`}</span>
                    <span>{fights[0] && <ResultBadge result={fights[0].result} />}</span>
                    <span className='truncate'>
                        {fights[0]
                            ? (
                                <>
                                    <span className='text-muted-foreground'>{'against '}</span>
                                    {fights[0].enemyName ?? 'an opponent'}
                                    <span className='text-muted-foreground'>{`, ${formatDuration(fights[0].durationMs)}`}</span>
                                </>
                            )
                            : <span className='text-muted-foreground'>No fight recorded</span>}
                    </span>
                    <span className='text-right text-muted-foreground'>
                        {fights.length > 0 && (
                            <>
                                <span className='font-medium text-foreground'>{formatNumber(dealt)}</span>
                                {' dealt, '}
                                <span className='font-medium text-foreground'>{formatNumber(taken)}</span>
                                {' taken'}
                            </>
                        )}
                    </span>
                    <span className='text-right text-muted-foreground max-xl:hidden'>
                        {`${String(row.bought.length)} bought, ${plural(row.rerolls, 'reroll')}`}
                    </span>
                    <span className='flex justify-end gap-2'>
                        {row.gained > 0 && <span className='text-success'>{`+${formatNumber(row.gained)}`}</span>}
                        {row.spent > 0 && <span className='text-destructive'>{`-${formatNumber(row.spent)}`}</span>}
                        {row.gained + row.spent > 0 && <StatIcon stat='gold' />}
                    </span>
                </button>
            </h3>
            {open && (
                <div
                    className='grid grid-cols-3 gap-6 border-t px-4 py-3.5'
                    id={panel}
                >
                    <div className='col-span-2 flex flex-col gap-5'>
                        {fights.length === 0 && <p className='text-xs text-muted-foreground'>No fight was recorded on this day.</p>}
                        {fights.map((fight) => (
                            <Fight
                                fight={fight}
                                key={fight.startedAt}
                            />
                        ))}
                    </div>
                    <Decisions row={row} />
                </div>
            )}
        </li>
    );
};

// Each day once: how its fight went, and what was bought and spent. One day at a time opens
// out, and which one is in the address so that a link can point at it.
export const Timeline = ({events, fights}: TimelineProps): JSX.Element => {
    const {day: open} = useSearch({from: '/runs/$runId'});
    const navigate = useNavigate();
    const rows = dayRows(events, fights).toReversed();
    return (
        <Section
            description='Newest first. Open a day for what each item did in its fight, and what you bought before it.'
            title='Day by day'
        >
            {rows.length === 0
                ? <p className='text-sm text-muted-foreground'>Nothing has been recorded yet.</p>
                : (
                    <ol className='flex flex-col gap-1.5'>
                        {rows.map((row) => (
                            <Day
                                fights={fights.filter((fight) => fight.day === row.day)}
                                key={row.day}
                                onToggle={() => {
                                    void navigate({
                                        replace    : true,
                                        resetScroll: false,
                                        search     : (address) => ({...address, day: open === row.day ? undefined : row.day}),
                                        to         : '.',
                                    });
                                }}
                                open={open === row.day}
                                row={row}
                            />
                        ))}
                    </ol>
                )}
        </Section>
    );
};
