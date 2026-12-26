import type {JSX, ReactNode} from 'react';

import {ChevronLeft, ChevronRight} from 'lucide-react';
import {useState} from 'react';

import type {BuildDay} from '@/lib/build-history';

import {EncounterChip} from '@/components/game/encounter-chip';
import {Inventory} from '@/components/game/inventory';
import {ItemHint} from '@/components/game/item-details';
import {ItemIcon} from '@/components/game/item-icon';
import {PackBadges} from '@/components/game/pack-badge';
import {PerkLabel} from '@/components/game/perk-icon';
import {Gold} from '@/components/game/stat-figure';
import {Section} from '@/components/section';
import {Button} from '@/components/ui/button';
import {buildChanges} from '@/lib/build-history';
import {runEncounters} from '@/lib/encounters';
import {formatNumber, RESULT_LABELS} from '@/lib/format';
import {statsInRun, withAddedTypes} from '@/lib/item-stats';
import {cn} from '@/lib/utils';

import type {FightRecord, FightResult, RunEvent} from '../../../shared/live';
import type {RunSummary} from '../../../shared/types';

interface BuildProps {
    // Empty for a run that was not recorded.
    days  : BuildDay[];
    events: RunEvent[];
    fights: FightRecord[];
    run   : RunSummary;
}

interface ChangesProps extends Pick<BuildProps, 'events' | 'fights' | 'run'> {
    day: number;
}

interface DaysProps {
    days  : BuildDay[];
    onPick: (day: number) => void;
    shown : number;
}

interface FactProps {
    children: ReactNode;
    label   : string;
}

const RESULT_EDGES: Record<FightResult, string> = {
    loss   : 'border-b-destructive',
    unknown: 'border-b-muted-foreground',
    win    : 'border-b-success',
};

const Fact = ({children, label}: FactProps): JSX.Element => (
    <div>
        <dt className='mb-1.5 text-xs font-medium text-muted-foreground'>{label}</dt>
        <dd className='text-sm'>{children}</dd>
    </div>
);

const Facts = ({events, run}: Pick<BuildProps, 'events' | 'run'>): JSX.Element => {
    const encounters = runEncounters(run.encounters, events);
    return (
        <>
            {run.perk && (
                <Fact label='Perk'>
                    <PerkLabel
                        className='size-9'
                        name={run.perk.name}
                        perk={run.perk.key}
                    />
                </Fact>
            )}
            {run.packs.length > 0 && <Fact label='Packs'><PackBadges packs={run.packs} /></Fact>}
            {encounters.length > 0 && (
                <Fact label='Encounters'>
                    <span className='flex flex-wrap gap-1'>
                        {/* A skill can be taken twice in one run, so the chips are keyed by order. */}
                        {encounters.map((story, index) => (
                            <EncounterChip
                                key={`:${String(index)}`}
                                story={story}
                            />
                        ))}
                    </span>
                </Fact>
            )}
        </>
    );
};

const Days = ({days, onPick, shown}: DaysProps): JSX.Element => (
    <div
        aria-label='Day'
        className='mb-4 grid grid-cols-[repeat(auto-fill,minmax(1.5rem,1fr))] gap-1'
        role='group'
    >
        {days.map(({day, result}) => (
            <button
                aria-label={[`Day ${String(day)}`, result && RESULT_LABELS[result]].filter(Boolean).join(', ')}
                aria-pressed={day === shown}
                className={cn(
                    'h-8 rounded-[4px] border border-b-[3px] bg-well text-xs font-semibold tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground',
                    result && RESULT_EDGES[result]
                )}
                key={day}
                onClick={() => {
                    onPick(day);
                }}
                type='button'
            >
                {day}
            </button>
        ))}
    </div>
);

const Changes = ({day, events, fights, run}: ChangesProps): JSX.Element => {
    const changes = buildChanges(events, day);
    if (changes.length === 0) {
        return <p className='flex-1 text-xs text-muted-foreground'>Nothing bought or changed.</p>;
    }
    return (
        <ul className='relative max-h-64 min-w-0 flex-1 overflow-y-auto fade-more'>
            {changes.map((change, index) => (
                <li
                    className='flex min-h-7 items-center gap-2 text-[0.8125rem]'
                    key={`:${String(index)}`}
                >
                    <ItemHint
                        className='flex min-w-0 flex-1 items-center gap-2'
                        name={change.name}
                        stars={change.stars}
                        stats={statsInRun(fights, run.items, {day, item: change.item, stars: change.stars})}
                    >
                        <ItemIcon item={change.item} />
                        <span className='min-w-0'>
                            <span className='text-muted-foreground'>{`${change.verb} `}</span>
                            {change.name}
                            {change.suffix && <span className='text-muted-foreground'>{` ${change.suffix}`}</span>}
                            {change.count > 1 && <span className='text-muted-foreground'>{` \u00d7${String(change.count)}`}</span>}
                        </span>
                    </ItemHint>
                    {change.passed.map((option) => (
                        <ItemHint
                            key={option.key}
                            name={option.name}
                            stars={0}
                        >
                            <ItemIcon
                                className='opacity-60 grayscale'
                                item={option.key}
                            />
                            <span className='sr-only'>{`over ${option.name}`}</span>
                        </ItemHint>
                    ))}
                    {change.gold !== 0 && (
                        <Gold className={cn('text-xs', change.gold > 0 ? 'text-success' : 'text-destructive')}>
                            {`${change.gold > 0 ? '+' : ''}${formatNumber(change.gold)}`}
                        </Gold>
                    )}
                </li>
            ))}
        </ul>
    );
};

// The build the run ended on, and for a recorded run the one each day before it closed with.
export const Build = ({days, events, fights, run}: BuildProps): JSX.Element => {
    const [picked, setPicked] = useState<null | number>(null);
    const last = days.findLastIndex(({day}) => run.endlessFrom === null || day < run.endlessFrom);
    const found = days.findIndex(({day}) => day === picked);
    const at = found === -1 ? last : found;
    const day = at === -1 ? undefined : days[at];

    if (!day) {
        return (
            <Section
                className='@container'
                title='Final build'
            >
                <div className='flex items-start gap-5'>
                    {run.items.length > 0 && <Inventory items={withAddedTypes(run.items, fights)} />}
                    <dl className='flex min-w-0 flex-1 flex-col gap-4'>
                        <Facts
                            events={events}
                            run={run}
                        />
                    </dl>
                </div>
            </Section>
        );
    }

    // The game's own record of the build it ended on has what each item cost.
    const items = at === last && run.items.length > 0
        ? withAddedTypes(run.items, fights)
        : day.items.map((item) => ({...item, stats: statsInRun(fights, run.items, {day: day.day, item: item.item, stars: item.stars})}));
    return (
        <Section
            action={(
                <span className='flex gap-1'>
                    <Button
                        aria-label='Day before'
                        disabled={at === 0}
                        onClick={() => {
                            setPicked(days[at - 1].day);
                        }}
                        size='icon-sm'
                        variant='secondary'
                    >
                        <ChevronLeft />
                    </Button>
                    <Button
                        aria-label='Day after'
                        disabled={at === days.length - 1}
                        onClick={() => {
                            setPicked(days[at + 1].day);
                        }}
                        size='icon-sm'
                        variant='secondary'
                    >
                        <ChevronRight />
                    </Button>
                </span>
            )}
            className='@container'
            title={at === last && run.complete ? 'Final build' : `Build on day ${String(day.day)}`}
        >
            <Days
                days={days}
                onPick={setPicked}
                shown={day.day}
            />
            <div className='flex items-start gap-5'>
                <Inventory
                    items={items}
                    settled={day.settled}
                />
                <Changes
                    day={day.day}
                    events={events}
                    fights={fights}
                    run={run}
                />
            </div>
            <dl className='mt-4 flex flex-wrap gap-x-6 gap-y-3 border-t pt-3 empty:hidden'>
                <Facts
                    events={events}
                    run={run}
                />
            </dl>
        </Section>
    );
};
