import type {JSX, ReactNode} from 'react';

import {useNavigate, useSearch} from '@tanstack/react-router';
import {ChevronRight} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {Fragment, useState} from 'react';

import type {DayRow} from '@/lib/run-detail';
import type {Stat} from '@/lib/symbols';

import {EncounterChip} from '@/components/game/encounter-chip';
import {Inventory} from '@/components/game/inventory';
import {ItemHint} from '@/components/game/item-details';
import {GainChips} from '@/components/game/item-gains';
import {ItemIcon} from '@/components/game/item-icon';
import {OpponentFigures} from '@/components/game/opponent-figures';
import {PlayerName} from '@/components/game/player-name';
import {CounterChips, Gold} from '@/components/game/stat-figure';
import {StatIcon} from '@/components/game/stat-icon';
import {ResultBadge} from '@/components/result-badge';
import {Section} from '@/components/section';
import {storyOfEvent} from '@/lib/encounters';
import {describeEvent, formatDuration, formatFull, formatNumber, percent, plural, stars} from '@/lib/format';
import {gainsInFight} from '@/lib/gains';
import {statsInRun} from '@/lib/item-stats';
import {dayRows, fightDamage, fightDps} from '@/lib/run-detail';
import {cn} from '@/lib/utils';

import type {DotDamage, FightItem, FightRecord, RunEvent} from '../../../shared/live';
import type {BuildItem, OpponentText} from '../../../shared/types';

interface ColumnProps {
    children: ReactNode;
    end?    : ReactNode;
    title   : ReactNode;
}

interface DayProps {
    // Every recorded fight of the run and its final build, for the stats of an item that is only named.
    allFights: FightRecord[];
    build    : BuildItem[];
    fights   : FightRecord[];
    onToggle : () => void;
    open     : boolean;
    opponents: OpponentText;
    row      : DayRow;
}

interface FightProps {
    fight    : FightRecord;
    opponents: OpponentText;
}

interface HealthBarProps {
    // What stands under the bar. Null keeps the room for it, so that this bar stays level
    // with one that has something there.
    below? : ReactNode;
    // The damage this side dealt each second over the whole fight, when that is on record.
    dps    : null | number;
    hp     : number;
    maxHp  : number;
    name   : string;
    theirs?: boolean;
}

interface SideProps {
    // Your side's color, or the opponent's.
    color  : string;
    dots?  : DotDamage;
    fatigue: number;
    items  : FightItem[];
    // The slot of the item picked out in the tower above, and what to tell as a row is.
    marked : null | number;
    onMark : (slot: null | number) => void;
    owner  : ReactNode;
}

const DOT_ROWS: readonly {key: keyof DotDamage; label: string; stat: Stat}[] = [
    {key: 'burn', label: 'Burn', stat: 'burn'},
    {key: 'poison', label: 'Poison', stat: 'poison'},
    {key: 'bleed', label: 'Bleed', stat: 'bleedDamage'},
    {key: 'shock', label: 'Shock', stat: 'shock'},
];

interface TimelineProps {
    build      : BuildItem[];
    // The first day of endless play among the days shown, or null when there is none.
    endlessFrom: null | number;
    events     : RunEvent[];
    fights     : FightRecord[];
    opponents  : OpponentText;
}

const PLAYER = 1;
const ACCORDION_EASE = [0.22, 1, 0.36, 1] as const;

const Column = ({children, end, title}: ColumnProps): JSX.Element => (
    <div className='min-w-0'>
        <div className='flex items-center justify-between gap-2'>
            <h4 className='flex items-center gap-1.5 text-xs font-medium text-muted-foreground'>{title}</h4>
            {end}
        </div>
        <div className='mt-2'>{children}</div>
    </div>
);

const HealthBar = ({below, dps, hp, maxHp, name, theirs = false}: HealthBarProps): JSX.Element => {
    const remaining = Math.max(0, hp);
    const fill = Math.min(Math.max(percent(remaining, maxHp), 0), 100);
    return (
        <div className='min-w-0 flex-1'>
            <div className={cn('mb-1 flex items-baseline justify-between gap-2 text-xs tabular-nums', theirs && 'flex-row-reverse')}>
                <span className='flex min-w-0 items-baseline gap-2'>
                    <PlayerName className='truncate'>{name}</PlayerName>
                    {dps !== null && (
                        <span
                            className='shrink-0 text-muted-foreground'
                            title='Damage dealt each second, over the whole combat'
                        >
                            {`${formatFull(dps)} DPS`}
                        </span>
                    )}
                </span>
                <span className='shrink-0 text-muted-foreground'>
                    <span className='font-semibold text-foreground'>{formatFull(remaining)}</span>
                    {` / ${formatFull(maxHp)}`}
                </span>
            </div>
            <div
                aria-label={`${name} health remaining`}
                aria-valuemax={maxHp}
                aria-valuemin={0}
                aria-valuenow={remaining}
                className={cn('flex h-2.5 overflow-hidden rounded-full bg-secondary', theirs && 'justify-end')}
                role='meter'
            >
                <span
                    className='h-full rounded-full'
                    style={{
                        backgroundColor: theirs ? 'var(--theirs)' : 'var(--yours)',
                        width          : `${String(fill)}%`,
                    }}
                />
            </div>
            {below !== undefined && <div className={cn('mt-1.5 flex min-h-5 text-xs text-muted-foreground', theirs && 'justify-end')}>{below}</div>}
        </div>
    );
};

const Side = ({color, dots, fatigue, items, marked, onMark, owner}: SideProps): JSX.Element => {
    const itemBleed = items.reduce((sum, item) => sum + (item.counters.bleedDamageLog ?? 0), 0);
    const itemShock = items.reduce((sum, item) => sum + (item.counters.shockDmgLog ?? 0), 0);
    const effectiveDots: DotDamage = {
        bleed : Math.max(dots?.bleed ?? 0, itemBleed),
        burn  : dots?.burn ?? 0,
        poison: dots?.poison ?? 0,
        shock : Math.max(dots?.shock ?? 0, itemShock),
    };
    const activeDots = DOT_ROWS.filter((row) => effectiveDots[row.key] > 0);
    return (
        <Column
            end={items.length > 0 && (
                <span className='flex shrink-0 items-center gap-3 text-xs font-medium text-muted-foreground'>
                    <span className='flex w-12 justify-end'>
                        <StatIcon
                            className='size-4'
                            stat='triggers'
                        />
                    </span>
                    <span className='flex w-14 justify-end'>
                        <StatIcon
                            className='size-4'
                            stat='damage'
                        />
                    </span>
                </span>
            )}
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
            {items.length === 0 && activeDots.length === 0 && fatigue === 0
                ? <p className='text-xs text-muted-foreground'>No items recorded.</p>
                : (
                    <ul className='flex flex-col gap-1.5'>
                        {items.toSorted((a, b) => (b.counters.damageLog ?? 0) - (a.counters.damageLog ?? 0)).map((item) => (
                            <li
                                className='-mx-1.5 flex items-start justify-between gap-3 rounded-md px-1.5 text-[0.8125rem] data-marked:bg-foreground/8'
                                data-marked={item.slot === marked || undefined}
                                key={item.id}
                                onBlur={() => {
                                    onMark(null);
                                }}
                                onFocus={() => {
                                    onMark(item.slot);
                                }}
                                onMouseEnter={() => {
                                    onMark(item.slot);
                                }}
                                onMouseLeave={() => {
                                    onMark(null);
                                }}
                            >
                                {/* The picture's column is there without the game's pictures too, so that the figures stay under the name. */}
                                <span className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-2'>
                                    <ItemHint
                                        addedTypes={item.addedTypes}
                                        before={item.before}
                                        className='col-span-2 grid grid-cols-subgrid'
                                        name={item.name}
                                        stars={item.stars}
                                        stats={item.stats}
                                    >
                                        <span className='flex'>
                                            <ItemIcon
                                                className='size-6'
                                                item={item.item}
                                            />
                                        </span>
                                        <span className='leading-6'>
                                            {item.name}
                                            {item.stars > 0 && <span className='ml-1 text-gold'>{stars(item.stars)}</span>}
                                        </span>
                                    </ItemHint>
                                    <span className='col-start-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground empty:hidden'>
                                        <CounterChips
                                            className='empty:hidden'
                                            counters={item.counters}
                                        />
                                        {gainsInFight(item.before, item, item.beforeLasting).length > 0 && (
                                            <GainChips
                                                given={[]}
                                                own={gainsInFight(item.before, item, item.beforeLasting)}
                                            />
                                        )}
                                    </span>
                                </span>
                                <span className='flex shrink-0 items-baseline gap-3 tabular-nums'>
                                    <span
                                        className='w-12 text-right text-xs leading-6 text-muted-foreground'
                                        title='Triggers'
                                    >
                                        {formatNumber(item.counters.triggersLog ?? 0)}
                                    </span>
                                    <span className='w-14 text-right leading-6 font-semibold'>{formatNumber(item.counters.damageLog ?? 0)}</span>
                                </span>
                            </li>
                        ))}
                        {activeDots.map((row) => (
                            <li
                                className='flex items-center justify-between gap-3 border-t border-border/40 pt-1 text-[0.8125rem] first-of-type:mt-0.5'
                                key={row.key}
                            >
                                <span className='flex items-center gap-2 font-medium'>
                                    <span className='flex size-6 items-center justify-center'>
                                        <StatIcon
                                            bare
                                            className='size-4'
                                            stat={row.stat}
                                        />
                                    </span>
                                    {row.label}
                                </span>
                                <span className='w-14 text-right font-semibold tabular-nums'>{formatNumber(effectiveDots[row.key])}</span>
                            </li>
                        ))}
                        {fatigue > 0 && (
                            <li className='flex items-center justify-between gap-3 border-t border-border/40 pt-1 text-[0.8125rem]'>
                                <span className='flex items-center gap-2 font-medium'>
                                    <span className='flex size-6 items-center justify-center'>
                                        <StatIcon
                                            bare
                                            className='size-4'
                                            stat='fatigue'
                                        />
                                    </span>
                                    Fatigue
                                </span>
                                <span className='w-14 text-right font-semibold tabular-nums'>{formatNumber(fatigue)}</span>
                            </li>
                        )}
                    </ul>
                )}
        </Column>
    );
};

const Fight = ({fight, opponents}: FightProps): JSX.Element => {
    const [marked, setMarked] = useState<null | number>(null);
    const inTower = fight.items.filter((item) => item.slot > 0);
    const mine = inTower.filter((item) => item.team === PLAYER);
    const theirs = inTower.filter((item) => item.team !== PLAYER);
    const hasBars = fight.playerHpEnd !== null && fight.playerMaxHp !== null && fight.enemyHpEnd !== null && fight.enemyMaxHp !== null;
    const dps = fightDps(fight);
    return (
        <div className='col-span-2'>
            <div className='mb-4 flex items-center gap-4'>
                {hasBars && (
                    <HealthBar
                        below={fight.opponent ? null : undefined}
                        dps={dps?.dealt ?? null}
                        hp={fight.playerHpEnd ?? 0}
                        maxHp={fight.playerMaxHp ?? 1}
                        name='You'
                    />
                )}
                {/* The towers face each other across the clock, as they do in the game. */}
                {mine.length > 0 && (
                    <Inventory
                        compact
                        items={mine}
                        label='Your tower'
                        marked={marked}
                        onMark={setMarked}
                    />
                )}
                <span
                    className='inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary px-2 py-1 text-xs font-medium text-muted-foreground tabular-nums'
                    title={`Combat lasted ${formatDuration(fight.durationMs)}`}
                >
                    <StatIcon
                        bare
                        className='size-3.5'
                        stat='cooldown'
                    />
                    {formatDuration(fight.durationMs)}
                </span>
                {theirs.length > 0 && (
                    <Inventory
                        compact
                        items={theirs}
                        label={`${fight.enemyName ?? 'The opponent'}'s tower`}
                        marked={marked}
                        onMark={setMarked}
                    />
                )}
                {hasBars && (
                    <HealthBar
                        below={fight.opponent && (
                            <OpponentFigures
                                className='justify-end'
                                opponent={fight.opponent}
                                text={opponents}
                            />
                        )}
                        dps={dps?.taken ?? null}
                        hp={fight.enemyHpEnd ?? 0}
                        maxHp={fight.enemyMaxHp ?? 1}
                        name={fight.enemyName ?? 'Opponent'}
                        theirs
                    />
                )}
            </div>
            {inTower.length === 0
                ? <p className='rounded-lg p-3 text-xs text-muted-foreground well'>This combat was not recorded item by item.</p>
                : (
                    <div className='grid grid-cols-2 gap-6'>
                        <Side
                            color='var(--yours)'
                            dots={fight.enemyDots}
                            fatigue={fight.fatigue}
                            items={mine}
                            marked={marked}
                            onMark={setMarked}
                            owner='Damage by your items'
                        />
                        <Side
                            color='var(--theirs)'
                            dots={fight.playerDots}
                            fatigue={fight.fatigue}
                            items={theirs}
                            marked={marked}
                            onMark={setMarked}
                            owner={fight.enemyName === null
                                ? 'Damage by the opponent'
                                : (
                                    <>
                                        {'Damage by '}
                                        <PlayerName>{fight.enemyName}</PlayerName>
                                    </>
                                )}
                        />
                    </div>
                )}
        </div>
    );
};

const Decisions = ({allFights, build, row}: Pick<DayProps, 'allFights' | 'build' | 'row'>): JSX.Element => {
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
                    const what = (
                        <>
                            {event.item !== null && (
                                <ItemIcon
                                    className='size-5'
                                    item={event.item}
                                />
                            )}
                            {label}
                        </>
                    );
                    return (
                        <li
                            className='flex min-h-6 items-center justify-between gap-3 text-[0.8125rem]'
                            key={`${String(event.t)}:${event.type}:${event.item ?? ''}`}
                        >
                            {event.type === 'health' && (
                                <span className='flex min-w-0 items-center gap-2'>
                                    <StatIcon
                                        className='size-5'
                                        stat='maxhp'
                                    />
                                    <span className='tabular-nums'>{`+${formatFull(event.health ?? 0)}`}</span>
                                    {event.name !== null && <span className='truncate text-muted-foreground'>{event.name}</span>}
                                </span>
                            )}
                            {event.type !== 'health' && event.item === null && <span className='flex min-w-0 items-center gap-2'>{what}</span>}
                            {event.type !== 'health' && event.item !== null && (
                                <ItemHint
                                    className='flex min-w-0 items-center gap-2'
                                    name={event.name ?? event.item}
                                    stars={event.stars}
                                    stats={statsInRun(allFights, build, {day: event.day, item: event.item, stars: event.stars})}
                                >
                                    {what}
                                </ItemHint>
                            )}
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

const Day = ({allFights, build, fights, onToggle, open, opponents, row}: DayProps): JSX.Element => {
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
                    <span className='flex min-w-0 items-center gap-2'>
                        {fights[0]
                            ? (
                                <>
                                    <span className='truncate'>
                                        <span className='text-muted-foreground'>{'against '}</span>
                                        {fights[0].enemyName === null ? 'an opponent' : <PlayerName>{fights[0].enemyName}</PlayerName>}
                                    </span>
                                    <span className='inline-flex shrink-0 items-center gap-1 text-muted-foreground'>
                                        <StatIcon
                                            bare
                                            className='size-3.5'
                                            stat='cooldown'
                                        />
                                        {formatDuration(fights[0].durationMs)}
                                    </span>
                                </>
                            )
                            : <span className='text-muted-foreground'>No combat recorded</span>}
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
            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        animate={{height: 'auto', opacity: 1}}
                        className='overflow-hidden'
                        exit={{height: 0, opacity: 0}}
                        id={panel}
                        initial={{height: 0, opacity: 0}}
                        // A day opened from further up the page has its height only now.
                        onAnimationComplete={() => {
                            if (open) {
                                document.getElementById(panel)?.closest('li')?.scrollIntoView({block: 'nearest'});
                            }
                        }}
                        transition={{duration: 0.22, ease: ACCORDION_EASE}}
                    >
                        <div className='grid grid-cols-3 gap-6 border-t px-4 py-3.5'>
                            <div className='col-span-2 flex flex-col gap-5'>
                                {fights.length === 0 && <p className='text-xs text-muted-foreground'>No combat was recorded on this day.</p>}
                                {fights.map((fight) => (
                                    <Fight
                                        fight={fight}
                                        key={fight.startedAt}
                                        opponents={opponents}
                                    />
                                ))}
                            </div>
                            <Decisions
                                allFights={allFights}
                                build={build}
                                row={row}
                            />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </li>
    );
};

// Each day once: how its fight went, and what was bought and spent. One day at a time opens
// out, and which one is in the address so that a link can point at it.
export const Timeline = ({build, endlessFrom, events, fights, opponents}: TimelineProps): JSX.Element => {
    const {day: open} = useSearch({from: '/runs/$runId'});
    const navigate = useNavigate();
    const rows = dayRows(events, fights).toReversed();
    return (
        <Section title='Day by day'>
            {rows.length === 0
                ? <p className='text-sm text-muted-foreground'>Nothing has been recorded yet.</p>
                : (
                    <ol className='flex flex-col gap-1.5'>
                        {rows.map((row, index) => (
                            <Fragment key={row.day}>
                                {/* The newest day is first, so this stands under the endless days. */}
                                {endlessFrom !== null && row.day < endlessFrom && (rows[index - 1]?.day ?? 0) >= endlessFrom && (
                                    <li className='flex items-center gap-3 px-1 py-1 text-xs text-muted-foreground'>
                                        <span className='h-px flex-1 bg-border' />
                                        {`Endless from day ${String(endlessFrom)}`}
                                        <span className='h-px flex-1 bg-border' />
                                    </li>
                                )}
                                <Day
                                    allFights={fights}
                                    build={build}
                                    fights={fights.filter((fight) => fight.day === row.day)}
                                    onToggle={() => {
                                        void navigate({
                                            replace    : true,
                                            resetScroll: false,
                                            search     : (address) => ({...address, day: open === row.day ? undefined : row.day}),
                                            to         : '.',
                                        });
                                    }}
                                    open={open === row.day}
                                    opponents={opponents}
                                    row={row}
                                />
                            </Fragment>
                        ))}
                    </ol>
                )}
        </Section>
    );
};
