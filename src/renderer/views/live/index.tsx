import type {JSX, ReactNode} from 'react';

import {Link} from '@tanstack/react-router';
import {ArrowRight} from 'lucide-react';
import {motion} from 'motion/react';
import {useState} from 'react';

import type {LiveView} from '@/lib/live';

import {OpponentFigures} from '@/components/opponent-figures';
import {PlayerName} from '@/components/player-name';
import {StatIcon} from '@/components/stat-icon';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {keepFilters} from '@/lib/filters';
import {formatFull, formatOptional, plural} from '@/lib/format';
import {useLive} from '@/lib/live';
import {useRun} from '@/lib/queries';
import {damageDealt, isOak} from '@/lib/stage';
import {cn} from '@/lib/utils';

import type {Sample} from '../../../shared/live';
import type {Scene} from './scenery';

import {WIN_TROPHIES} from '../../../shared/types';
import {Chest, Encounter} from './choices';
import {Days, Strip} from './days';
import {DamagePanel, Health} from './fight';
import {Idle} from './idle';
import {LastFight} from './last-fight';
import {Panel, Stage} from './scenery';
import {Shop} from './shop';
import {TopBar} from './top-bar';
import {Tower} from './tower';

type Facing = 'chest' | 'encounter' | 'nothing' | 'opponent' | 'shop';

interface FacingProps {
    live  : LiveView;
    sample: Sample;
}

interface LayoutProps {
    children: ReactNode;
}

interface PauseProps {
    outOfSight: boolean;
    runId     : null | number;
    sample    : Sample;
}

interface StatCellProps {
    icon? : ReactNode;
    label : string;
    note? : ReactNode;
    value : ReactNode;
}

const PLAYER = 1;

const SCENES: Record<Facing, Scene> = {
    chest    : 'shop',
    encounter: 'encounter',
    nothing  : 'fight',
    opponent : 'fight',
    shop     : 'shop',
};

const LABELS: Record<Facing, string> = {
    chest    : 'Reward',
    encounter: 'Encounter',
    nothing  : 'Your tower',
    opponent : 'Combat',
    shop     : 'Shop',
};

const whatFaces = ({encounter, items, offers, phase, rewards}: Sample): Facing => {
    if (rewards.length > 0) {
        return 'chest';
    }
    if (encounter.characters.length + encounter.skills.length > 0) {
        return 'encounter';
    }
    if (phase === 'combat' || items.some((item) => item.team !== PLAYER)) {
        return 'opponent';
    }
    return phase === 'shop' || offers.length > 0 ? 'shop' : 'nothing';
};

// The sizes of everything drawn to the game's measure hang on --t, which is one unit of the
// tower. The page is a container in both directions, so that the towers and the day cards
// can be sized by the room the window has. It is exactly as tall as the window and never scrolls: what
// is on it gives up height instead, the day cards first.
const Layout = ({children}: LayoutProps): JSX.Element => (
    <div className='h-full overflow-hidden stage-colors bg-background [container-type:size]'>
        <div className='flex h-full flex-col stage-measure'>{children}</div>
    </div>
);

const StatCell = ({icon, label, note, value}: StatCellProps): JSX.Element => (
    <div className='rounded-lg px-3 py-2.5 well'>
        <p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            {icon}
            {label}
        </p>
        <p className='mt-0.5 text-lg leading-6 font-semibold tabular-nums'>{value}</p>
        {note && <p className='mt-0.5 text-xs text-muted-foreground tabular-nums'>{note}</p>}
    </div>
);

const Pause = ({outOfSight, runId, sample}: PauseProps): JSX.Element => {
    const {data: detail} = useRun(runId);
    const avgEnemyRating = sample.totalEnemyRating !== null && sample.totalEnemyRating > 0 && sample.day !== null && sample.day > 0
        ? Math.round(sample.totalEnemyRating / sample.day)
        : detail?.run.avgEnemyRating ?? null;

    // The end screen stays up behind a run that is played on, which is not over to look at.
    if (sample.phase === 'end' && (detail?.run.endlessFrom ?? null) === null) {
        const wonRun = (sample.trophies ?? 0) >= WIN_TROPHIES;
        const ratingBefore = detail?.run.ratingBefore ?? null;
        const ratingAfter = sample.rating ?? detail?.run.ratingAfter ?? null;
        const delta = ratingBefore !== null && ratingAfter !== null ? ratingAfter - ratingBefore : null;
        const fights = detail?.fights ?? [];
        const wins = fights.filter((fight) => fight.result === 'win').length;
        const losses = fights.filter((fight) => fight.result === 'loss').length;
        return (
            <Panel
                end={runId !== null && (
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
                            Full run report
                            <ArrowRight />
                        </Link>
                    </Button>
                )}
                title={wonRun ? 'Victory!' : 'Run finished'}
            >
                <div className='flex flex-col gap-3'>
                    <div className='grid grid-cols-2 gap-2.5'>
                        <StatCell
                            icon={(
                                <StatIcon
                                    bare
                                    className='size-4'
                                    stat='trophies'
                                />
                            )}
                            label='Result'
                            note={`Day ${formatOptional(sample.day)}`}
                            value={`${formatOptional(sample.trophies)} / ${String(WIN_TROPHIES)} trophies`}
                        />
                        {ratingAfter !== null && (
                            <StatCell
                                icon={(
                                    <StatIcon
                                        bare
                                        className='size-4'
                                        stat='trophies'
                                    />
                                )}
                                label='Rating'
                                note={delta === null ? undefined : (
                                    <span className={cn('font-semibold', delta > 0 && 'text-success', delta < 0 && 'text-destructive')}>
                                        {`${delta > 0 ? '+' : ''}${formatFull(delta)}`}
                                    </span>
                                )}
                                value={formatFull(ratingAfter)}
                            />
                        )}
                        {avgEnemyRating !== null && (
                            <StatCell
                                icon={(
                                    <StatIcon
                                        bare
                                        className='size-4'
                                        stat='damage'
                                    />
                                )}
                                label='Average opponent rating'
                                value={formatFull(avgEnemyRating)}
                            />
                        )}
                        {fights.length > 0 && (
                            <StatCell
                                icon={(
                                    <StatIcon
                                        bare
                                        className='size-4'
                                        stat='damage'
                                    />
                                )}
                                label='Combats'
                                note={detail?.run.goldSpent !== null && detail?.run.goldSpent !== undefined
                                    ? `${formatFull(detail.run.goldSpent)} gold spent`
                                    : undefined}
                                value={(
                                    <>
                                        <span className='text-success'>{plural(wins, 'win')}</span>
                                        {', '}
                                        <span className='text-destructive'>{plural(losses, 'loss', 'losses')}</span>
                                    </>
                                )}
                            />
                        )}
                    </div>
                    <p className='text-xs text-muted-foreground'>Its final build is saved automatically once the game writes it.</p>
                </div>
            </Panel>
        );
    }

    const left = Math.max(0, WIN_TROPHIES - (sample.trophies ?? 0));
    return (
        <Panel title={outOfSight ? `Preparing for day ${String(sample.day ?? '-')}` : 'Between rounds'}>
            <div className='flex flex-col gap-3'>
                <p className='text-sm text-muted-foreground'>
                    {outOfSight
                        ? 'Your tower is from a moment ago. It catches up when the combat starts.'
                        : 'The shop or your next opponent shows up here.'}
                </p>
                <div className='grid grid-cols-2 gap-2.5'>
                    <StatCell
                        icon={(
                            <StatIcon
                                bare
                                className='size-4'
                                stat='trophies'
                            />
                        )}
                        label='Trophies'
                        note={left === 0 ? 'Run won' : `${plural(left, 'win')} to go`}
                        value={`${formatOptional(sample.trophies)} / ${String(WIN_TROPHIES)}`}
                    />
                    <StatCell
                        icon={(
                            <StatIcon
                                bare
                                className='size-4'
                                stat='gold'
                            />
                        )}
                        label='Income tomorrow'
                        note={sample.gold !== null ? `${formatFull(sample.gold)} gold on hand` : undefined}
                        value={sample.income !== null ? `+${formatFull(sample.income)}` : '-'}
                    />
                    {avgEnemyRating !== null && (
                        <StatCell
                            icon={(
                                <StatIcon
                                    bare
                                    className='size-4'
                                    stat='damage'
                                />
                            )}
                            label='Average opponent rating'
                            value={formatFull(avgEnemyRating)}
                        />
                    )}
                    {sample.maxHp !== null && (
                        <StatCell
                            icon={(
                                <StatIcon
                                    bare
                                    className='size-4'
                                    stat='maxhp'
                                />
                            )}
                            label='Max health'
                            note={sample.luck !== null && sample.luck > 0 ? `Luck ${formatFull(sample.luck)}` : undefined}
                            value={formatFull(sample.maxHp)}
                        />
                    )}
                </div>
            </div>
        </Panel>
    );
};

const PANEL_ENTER = {duration: 0.22, ease: [0.22, 1, 0.36, 1]} as const;

// Your tower keeps the left half in every phase. Only what faces it changes.
const Stand = ({live, sample}: FacingProps): JSX.Element => {
    const {average, before, beforeLasting, events, healthPace, outOfSight, pace, runId} = live;
    const [marked, setMarked] = useState<null | number>(null);
    const facing = whatFaces(sample);
    const mine = sample.items.filter((item) => item.team === PLAYER);
    const theirs = sample.items.filter((item) => item.team !== PLAYER);
    const oak = isOak(sample);
    const opponent = sample.enemyName ?? (oak ? 'The Oak' : 'Opponent');
    // The Oak's tower is filled with logs, which are only listed once they do something.
    const listed = theirs.filter((item) => item.slot > 0 && (!oak || Object.values(item.counters).some((value) => value > 0)));
    const fighting = facing === 'opponent';
    const inCombat = sample.phase === 'combat';
    return (
        <Stage
            label={LABELS[facing]}
            scene={SCENES[facing]}
        >
            {fighting && (
                <div className='flex gap-4'>
                    <Health
                        average={average?.player ?? null}
                        bar={sample.player}
                        name='You'
                        netHealth={healthPace?.player ?? null}
                        pace={pace?.player ?? null}
                    />
                    <Health
                        average={oak ? null : average?.enemy ?? null}
                        bar={oak ? null : sample.enemy}
                        beside={sample.opponent && live.opponent && (
                            <OpponentFigures
                                brief
                                className='shrink-0 flex-nowrap self-center text-xs game-lettering'
                                opponent={sample.opponent}
                                text={live.opponent}
                            />
                        )}
                        name={opponent}
                        netHealth={oak ? null : healthPace?.enemy ?? null}
                        pace={oak ? null : pace?.enemy ?? null}
                        theirs
                    />
                </div>
            )}
            <div className='grid min-h-0 flex-[1_1_auto] grid-cols-2 grid-rows-[minmax(0,1fr)] gap-4'>
                <div className='flex h-full min-w-0 items-start gap-2 @min-[72rem]:gap-3'>
                    <Tower
                        active={inCombat}
                        items={mine}
                        label='Your tower'
                        marked={fighting ? marked : null}
                        onMark={fighting ? setMarked : undefined}
                        slots={sample.slots}
                    />
                    {fighting
                        ? (
                            <DamagePanel
                                active={inCombat}
                                before={before}
                                beforeLasting={beforeLasting}
                                dots={sample.enemy?.dots}
                                fatigue={sample.fatigue}
                                items={mine.filter((item) => item.slot > 0)}
                                marked={marked}
                                onMark={setMarked}
                                slots={sample.slots}
                                title='Your damage'
                                total={damageDealt(sample).player}
                            />
                        )
                        : (
                            runId !== null && <LastFight runId={runId} />
                        )}
                </div>
                <motion.div
                    animate={{opacity: 1, y: 0}}
                    className='flex h-full min-w-0 items-start gap-2 @min-[72rem]:gap-3'
                    initial={{opacity: 0, y: 6}}
                    key={facing}
                    transition={PANEL_ENTER}
                >
                    {fighting && (
                        <>
                            <DamagePanel
                                active={inCombat}
                                before={before}
                                beforeLasting={beforeLasting}
                                dots={sample.player?.dots}
                                fatigue={sample.fatigue}
                                items={listed}
                                marked={marked}
                                onMark={setMarked}
                                slots={sample.slots}
                                title={sample.enemyName === null
                                    ? `${opponent}'s damage`
                                    : (
                                        <>
                                            <PlayerName>{sample.enemyName}</PlayerName>
                                            {'\'s damage'}
                                        </>
                                    )}
                                total={damageDealt(sample).enemy}
                            />
                            <Tower
                                active={inCombat}
                                items={theirs}
                                label={`${opponent}'s tower`}
                                marked={marked}
                                onMark={setMarked}
                                opponent
                                slots={sample.slots}
                            />
                        </>
                    )}
                    {facing === 'shop' && (
                        <Shop
                            items={mine}
                            sample={sample}
                        />
                    )}
                    {facing === 'chest' && (
                        <Chest
                            events={events}
                            items={mine}
                            rewards={sample.rewards}
                        />
                    )}
                    {facing === 'encounter' && (
                        <Encounter
                            events={events}
                            known={live.skills}
                            sample={sample}
                        />
                    )}
                    {facing === 'nothing' && (
                        <Pause
                            outOfSight={outOfSight}
                            runId={runId}
                            sample={sample}
                        />
                    )}
                </motion.div>
            </div>
        </Stage>
    );
};

export const Live = (): JSX.Element => {
    const live = useLive();
    if (!live) {
        return (
            <Layout>
                <h1 className='sr-only'>Live</h1>
                <Skeleton className='m-6 h-96 rounded-xl' />
            </Layout>
        );
    }

    const {enabled, events, packs, perk, runId, sample, status} = live;
    if (status.state !== 'attached' || !sample?.inRun) {
        return <Layout><Idle status={status} /></Layout>;
    }

    return (
        <Layout>
            <TopBar
                perk={perk}
                sample={sample}
            />
            <Stand
                live={live}
                sample={sample}
            />
            <Strip
                enabled={enabled}
                packs={packs}
                runId={runId}
            >
                {runId === null
                    ? <p className='text-sm text-muted-foreground'>What you buy, who you meet and how each combat goes shows up here, a card for each day.</p>
                    : (
                        <Days
                            combat={sample.items.some((item) => item.team !== PLAYER)
                                ? {opponent: sample.enemyName ?? (isOak(sample) ? 'the Oak' : null), underWay: sample.phase === 'combat'}
                                : null}
                            day={sample.day}
                            live={events}
                            runId={runId}
                        />
                    )}
            </Strip>
        </Layout>
    );
};
