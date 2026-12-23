import type {JSX} from 'react';

import {Link} from '@tanstack/react-router';
import {Gamepad2, PowerOff, Radio, TriangleAlert} from 'lucide-react';
import {useState} from 'react';

import type {EventText} from '@/lib/format';
import type {Sort} from '@/lib/sort';

import {EncounterTooltip} from '@/components/encounter-chip';
import {Inventory} from '@/components/inventory';
import {ItemIcon} from '@/components/item-icon';
import {PackBadges} from '@/components/pack-badge';
import {Page} from '@/components/page';
import {PerkIcon} from '@/components/perk-icon';
import {Fact, Section} from '@/components/section';
import {SortButton, SortHeader} from '@/components/sort-header';
import {CounterChips, StatFigure} from '@/components/stat-figure';
import {StatIcon} from '@/components/stat-icon';
import {EmptyState} from '@/components/state';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {Switch} from '@/components/ui/switch';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {storyOfEvent} from '@/lib/encounters';
import {describeCounter, describeEvent, formatNumber, formatOptional, isOtherCounter, MODE_LABELS, stars} from '@/lib/format';
import {useLive} from '@/lib/live';
import {useIcons} from '@/lib/queries';
import {ariaSort, nextSort, sortLiveItems} from '@/lib/sort';

import type {HpBar, LiveItem, Phase, ReaderStatus, RunEvent, Sample, ShopOffer} from '../../shared/live';
import type {Named} from '../../shared/types';

import {ITEM_COUNTERS} from '../../shared/live';
import {WIN_TROPHIES} from '../../shared/types';

interface CaptureSwitchProps {
    enabled: boolean;
}

interface ChoicesProps {
    packs: Named[];
    perk : Named | null;
}

interface FeedLineProps {
    event: RunEvent;
    text : EventText;
}

interface FeedProps {
    events: RunEvent[];
}

interface HealthBarProps {
    bar  : HpBar;
    color: string;
    label: string;
}

interface IdleProps {
    status: ReaderStatus;
}

interface ItemsTableProps {
    items: LiveItem[];
}

interface OffersProps {
    // Chest and reward choices cost nothing, so no price is shown for them.
    free? : boolean;
    offers: ShopOffer[];
}

interface SampleProps {
    sample: Sample;
}

const PLAYER = 1;

// The opponent's tower is slots 7 to 12, laid out like yours.
const OPPONENT_FIRST_SLOT = 7;

const PHASE_LABELS: Record<Phase, string> = {
    between: 'Between rounds',
    combat : 'In a fight',
    end    : 'Run over',
    menu   : 'In the menu',
    shop   : 'In the shop',
};

const CaptureSwitch = ({enabled}: CaptureSwitchProps): JSX.Element => (
    <label className='flex shrink-0 items-center gap-2 text-sm text-muted-foreground'>
        Live capture
        <Switch
            checked={enabled}
            onCheckedChange={(checked) => {
                void window.api.setLiveCapture(checked);
            }}
        />
    </label>
);

// What the run was set up with: the perk taken and the packs in play. An endless run can
// have eight packs, so in a narrow window they wrap onto a second line.
const Choices = ({packs, perk}: ChoicesProps): JSX.Element => (
    <div className='flex min-w-0 items-center gap-3'>
        {perk && (
            <PerkIcon
                className='size-9'
                name={perk.name}
                perk={perk.key}
            />
        )}
        <PackBadges packs={packs} />
    </div>
);

const Idle = ({status}: IdleProps): JSX.Element => {
    if (status.state === 'off') {
        return (
            <EmptyState
                action={(
                    <Button
                        onClick={() => {
                            void window.api.setLiveCapture(true);
                        }}
                    >
                        Turn on live capture
                    </Button>
                )}
                description='With live capture on, the tracker follows your run as you play: what you buy, what each item does in every fight, and where your gold goes. It only reads from the game and never changes it.'
                icon={PowerOff}
                title='Live capture is off'
            />
        );
    }
    if (status.state === 'unsupported') {
        return (
            <EmptyState
                description={`This version of Oaken Tower could not be read: ${status.detail}. Finished runs are still imported from the save file.`}
                icon={TriangleAlert}
                title='Live capture is not available'
            />
        );
    }
    if (status.state === 'waiting') {
        return (
            <EmptyState
                description='Start Oaken Tower and this page will follow your run as you play.'
                icon={Gamepad2}
                title='Waiting for the game'
            />
        );
    }
    return (
        <EmptyState
            description='The game is running. Start a run and it will be recorded here as you play.'
            icon={Radio}
            title='Connected to Oaken Tower'
        />
    );
};

const Vitals = ({sample}: SampleProps): JSX.Element => (
    <div className='grid grid-cols-6 gap-4'>
        <Fact
            icon={<StatIcon stat='day' />}
            label='Day'
            value={formatOptional(sample.day)}
        />
        <Fact
            hint={sample.income === null ? undefined : `+${formatNumber(sample.income)} each day`}
            icon={<StatIcon stat='gold' />}
            label='Gold'
            value={formatOptional(sample.gold)}
        />
        <Fact
            icon={<StatIcon stat='lives' />}
            label='Lives'
            value={formatOptional(sample.lives)}
        />
        <Fact
            icon={<StatIcon stat='trophies' />}
            label='Trophies'
            value={`${formatOptional(sample.trophies)} / ${String(WIN_TROPHIES)}`}
        />
        <Fact
            hint={sample.xp === null || sample.xpMax === null ? undefined : `${formatNumber(sample.xp)} / ${formatNumber(sample.xpMax)} XP`}
            label='Level'
            value={formatOptional(sample.level)}
        />
        <Fact
            label='Max health'
            value={formatOptional(sample.maxHp)}
        />
    </div>
);

const HealthBar = ({bar, color, label}: HealthBarProps): JSX.Element => {
    const share = bar.maxHp > 0 ? Math.min(Math.max(bar.hp / bar.maxHp, 0), 1) : 0;
    return (
        <div>
            <div className='flex items-baseline justify-between gap-4 text-sm'>
                <span className='flex items-center gap-2'>
                    <span
                        className='size-2 rounded-full'
                        style={{backgroundColor: color}}
                    />
                    {label}
                </span>
                <span className='text-muted-foreground tabular-nums'>
                    {`${formatNumber(Math.max(bar.hp, 0))} / ${formatNumber(bar.maxHp)}`}
                </span>
            </div>
            <div className='mt-2 h-2 overflow-hidden rounded-full bg-muted'>
                <div
                    className='h-full rounded-full transition-[width] duration-200'
                    style={{backgroundColor: color, width: `${String(share * 100)}%`}}
                />
            </div>
        </div>
    );
};

const Fight = ({sample}: SampleProps): JSX.Element | null => {
    if (!sample.player || !sample.enemy) {
        return null;
    }
    const opponent = sample.enemyName ?? 'Opponent';
    return (
        <Section
            description={(
                <span className='flex gap-4'>
                    <StatFigure
                        label='Damage'
                        stat='damage'
                        suffix='dealt'
                        value={sample.totalDamage}
                    />
                    <StatFigure
                        label='Damage'
                        stat='damage'
                        suffix='taken'
                        value={sample.totalDamageEnemy}
                    />
                </span>
            )}
            title={`Fighting ${opponent}`}
        >
            <div className='grid grid-cols-2 gap-8'>
                <HealthBar
                    bar={sample.player}
                    color='var(--chart-1)'
                    label='You'
                />
                <HealthBar
                    bar={sample.enemy}
                    color='var(--chart-2)'
                    label={opponent}
                />
            </div>
        </Section>
    );
};

const ItemsTable = ({items}: ItemsTableProps): JSX.Element => {
    const [sort, setSort] = useState<Sort>({descending: false, key: 'place'});
    const onSort = (key: string): void => {
        // Names and places read best from the top; a counter is asked for its largest first.
        setSort((current) => nextSort(current, key, key !== 'name' && key !== 'place'));
    };
    // A counter stays in the header while the table is sorted by it, even once a new fight has cleared it.
    const others = ITEM_COUNTERS
        .filter((name) => isOtherCounter(name) && (sort.key === name || items.some((item) => (item.counters[name] ?? 0) > 0)))
        .map(describeCounter);
    return (
        <Table>
            <TableHeader>
                <TableRow className='hover:bg-transparent'>
                    <SortHeader
                        column='name'
                        onSort={onSort}
                        sort={sort}
                    >
                        Item
                    </SortHeader>
                    <SortHeader
                        column='place'
                        onSort={onSort}
                        sort={sort}
                    >
                        Place
                    </SortHeader>
                    <SortHeader
                        align='right'
                        column='damageLog'
                        onSort={onSort}
                        sort={sort}
                    >
                        <StatIcon
                            className='size-5'
                            stat='damage'
                        />
                    </SortHeader>
                    <SortHeader
                        align='right'
                        column='triggersLog'
                        onSort={onSort}
                        sort={sort}
                    >
                        Triggers
                    </SortHeader>
                    <TableHead aria-sort={ariaSort(sort, others.some((counter) => counter.name === sort.key))}>
                        {/* With many counters the sort buttons wrap under the label and the table keeps its width. */}
                        <span className='flex flex-wrap items-center gap-x-1'>
                            Also this fight
                            {others.map((counter) => (
                                <SortButton
                                    column={counter.name}
                                    key={counter.name}
                                    onSort={onSort}
                                    sort={sort}
                                >
                                    {counter.stat
                                        ? (
                                            <StatIcon
                                                className='size-5'
                                                label={counter.label}
                                                stat={counter.stat}
                                            />
                                        )
                                        : counter.label}
                                </SortButton>
                            ))}
                        </span>
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {sortLiveItems(items, sort).map((item) => (
                    <TableRow key={item.id}>
                        <TableCell className='font-medium'>
                            <span className='inline-flex items-center gap-2 align-middle'>
                                <ItemIcon
                                    className='size-6'
                                    item={item.item}
                                />
                                {item.name}
                            </span>
                            {item.stars > 0 && <span className='ml-1 text-gold'>{stars(item.stars)}</span>}
                        </TableCell>
                        <TableCell className='text-muted-foreground'>
                            {item.slot > 0 ? `Tower ${String(item.slot)}` : 'Pouch'}
                        </TableCell>
                        <TableCell className='text-right tabular-nums'>{formatNumber(item.counters.damageLog ?? 0)}</TableCell>
                        <TableCell className='text-right tabular-nums'>{formatNumber(item.counters.triggersLog ?? 0)}</TableCell>
                        <TableCell className='text-muted-foreground'><CounterChips counters={item.counters} /></TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
};

const Offers = ({free = false, offers}: OffersProps): JSX.Element => (
    <ul className='flex flex-col gap-2'>
        {offers.map((offer) => (
            <li
                className='flex items-center justify-between gap-4 text-sm'
                key={offer.id}
            >
                <span className='flex items-center gap-2'>
                    <ItemIcon item={offer.item} />
                    {offer.name}
                    {!free && offer.sale > 0 && <Badge className='bg-success/15 text-success'>Sale</Badge>}
                </span>
                {!free && (
                    <span className='inline-flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums'>
                        {formatNumber(offer.price)}
                        <StatIcon stat='gold' />
                    </span>
                )}
            </li>
        ))}
    </ul>
);

// What happened, in words. An item's picture stands where its name would be, and an
// encounter says what was on offer when it is hovered or focused.
const FeedLine = ({event, text}: FeedLineProps): JSX.Element => {
    const {data: icons} = useIcons();
    if (event.type === 'encounter') {
        return (
            <EncounterTooltip story={storyOfEvent(event)}>
                <span
                    className='rounded-sm underline decoration-muted-foreground decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring'
                    tabIndex={0}
                >
                    {text.label}
                </span>
            </EncounterTooltip>
        );
    }
    if (text.verb === null || event.item === null || !icons || !(event.item in icons)) {
        return <span>{text.label}</span>;
    }
    const name = event.name ?? event.item;
    return (
        <span className='inline-flex items-center gap-1'>
            {text.verb}
            <span
                aria-label={name}
                className='inline-flex'
                role='img'
                title={name}
            >
                <ItemIcon item={event.item} />
            </span>
            {text.suffix}
        </span>
    );
};

const Feed = ({events}: FeedProps): JSX.Element => {
    if (events.length === 0) {
        return (
            <p className='text-sm text-muted-foreground'>
                Purchases, rewards and gold changes show up here as they happen.
            </p>
        );
    }
    return (
        <ol className='flex flex-col gap-2'>
            {events.toReversed().map((event) => {
                const text = describeEvent(event);
                return (
                    <li
                        className='flex items-baseline justify-between gap-4 text-sm'
                        key={`${String(event.t)}:${event.type}:${event.item ?? ''}:${String(event.gold)}`}
                    >
                        <FeedLine
                            event={event}
                            text={text}
                        />
                        <span className='inline-flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums'>
                            {text.amount ?? event.day}
                            <StatIcon stat={text.amount ? 'gold' : 'day'} />
                        </span>
                    </li>
                );
            })}
        </ol>
    );
};

export const Live = (): JSX.Element => {
    const live = useLive();

    if (!live) {
        return (
            <Page
                subtitle='Checking for the game'
                title='Live'
            >
                <Skeleton className='h-96 rounded-xl' />
            </Page>
        );
    }

    const {enabled, events, packs, perk, runId, sample, status} = live;
    if (status.state !== 'attached' || !sample?.inRun) {
        return (
            <Page
                actions={<CaptureSwitch enabled={enabled} />}
                subtitle={status.detail}
                title='Live'
            >
                <Idle status={status} />
            </Page>
        );
    }

    const mine = sample.items.filter((item) => item.team === PLAYER);
    const theirs = sample.items.filter((item) => item.team !== PLAYER);
    return (
        <Page
            actions={(
                // Takes the width the title leaves, so the packs wrap before the title does.
                <div className='flex min-w-0 flex-1 items-center justify-end gap-6'>
                    <Choices
                        packs={packs}
                        perk={perk}
                    />
                    <CaptureSwitch enabled={enabled} />
                </div>
            )}
            subtitle={`${PHASE_LABELS[sample.phase]}, ${MODE_LABELS[sample.mode].toLowerCase()} run`}
            title='Live'
        >
            <div className='flex flex-col gap-4'>
                <Vitals sample={sample} />
                {sample.phase === 'combat' && <Fight sample={sample} />}
                <div className='grid grid-cols-3 items-start gap-4'>
                    <div className='col-span-2 flex flex-col gap-4'>
                        <div className='grid auto-cols-fr grid-flow-col gap-4'>
                            <Section title='Your tower'>
                                <Inventory
                                    items={mine}
                                    specialSlots={sample.slots}
                                />
                            </Section>
                            {theirs.length > 0 && (
                                <Section title={`${sample.enemyName ?? 'Opponent'}'s tower`}>
                                    <Inventory
                                        firstSlot={OPPONENT_FIRST_SLOT}
                                        items={theirs}
                                        specialSlots={sample.slots}
                                    />
                                </Section>
                            )}
                        </div>
                        <Section
                            description="The numbers are the game's own combat log for the current fight. They reset when the next day starts."
                            title='Your items'
                        >
                            <ItemsTable items={mine} />
                        </Section>
                        {theirs.length > 0 && (
                            <Section title={`${sample.enemyName ?? 'Opponent'}'s items`}>
                                <ItemsTable items={theirs} />
                            </Section>
                        )}
                    </div>
                    <div className='flex flex-col gap-4'>
                        {sample.rewards.length > 0 && (
                            <Section
                                description='Pick one in the game. It costs nothing.'
                                title='Chest'
                            >
                                <Offers
                                    free
                                    offers={sample.rewards}
                                />
                            </Section>
                        )}
                        {sample.offers.length > 0 && (
                            <Section title='In the shop'>
                                <Offers offers={sample.offers} />
                            </Section>
                        )}
                        <Section
                            action={runId !== null && (
                                <Button
                                    asChild
                                    size='sm'
                                    variant='secondary'
                                >
                                    <Link
                                        params={{runId: String(runId)}}
                                        to='/runs/$runId'
                                    >
                                        Open run
                                    </Link>
                                </Button>
                            )}
                            title='This run so far'
                        >
                            <Feed events={events} />
                        </Section>
                    </div>
                </div>
            </div>
        </Page>
    );
};
