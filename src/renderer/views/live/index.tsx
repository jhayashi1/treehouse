import type {JSX, ReactNode} from 'react';

import type {LiveView} from '@/lib/live';

import {Skeleton} from '@/components/ui/skeleton';
import {useLive} from '@/lib/live';
import {damageDealt} from '@/lib/stage';

import type {Sample} from '../../../shared/live';
import type {Scene} from './scenery';

import {Chest, Encounter} from './choices';
import {Days, Strip} from './days';
import {DamagePanel, Health} from './fight';
import {Idle} from './idle';
import {Panel, Stage} from './scenery';
import {LastFight, Shop} from './shop';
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
    sample    : Sample;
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
    opponent : 'Fight',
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
// tower. The page is a container in both directions, so that the day cards can be sized by
// the height the window has.
const Layout = ({children}: LayoutProps): JSX.Element => (
    <div className='h-full overflow-y-auto stage-colors bg-background [container-type:size]'>
        <div className='flex min-h-full flex-col [--t:0.58px] @min-[56rem]:[--t:0.74px] @min-[72rem]:[--t:1px]'>{children}</div>
    </div>
);

const Pause = ({outOfSight, sample}: PauseProps): JSX.Element => {
    if (sample.phase === 'end') {
        return (
            <Panel title='The run is over'>
                <p className='text-sm text-muted-foreground'>Its final build is added once the game has saved it.</p>
            </Panel>
        );
    }
    return outOfSight
        ? (
            <Panel title={`Preparing for day ${String(sample.day ?? '-')}`}>
                <p className='text-sm text-muted-foreground'>Your tower is from a moment ago. It catches up when the fight starts.</p>
            </Panel>
        )
        : (
            <Panel title='Between rounds'>
                <p className='text-sm text-muted-foreground'>The shop or your next opponent shows up here.</p>
            </Panel>
        );
};

// Your tower keeps the left half in every phase. Only what faces it changes.
const Stand = ({live, sample}: FacingProps): JSX.Element => {
    const {before, events, outOfSight, pace, runId} = live;
    const facing = whatFaces(sample);
    const mine = sample.items.filter((item) => item.team === PLAYER);
    const theirs = sample.items.filter((item) => item.team !== PLAYER);
    const opponent = sample.enemyName ?? 'Opponent';
    const fighting = facing === 'opponent';
    return (
        <Stage
            label={LABELS[facing]}
            scene={SCENES[facing]}
        >
            {fighting && (
                <div className='flex gap-4'>
                    <Health
                        bar={sample.player}
                        name='You'
                        pace={pace?.player ?? null}
                    />
                    <Health
                        bar={sample.enemy}
                        name={opponent}
                        pace={pace?.enemy ?? null}
                        theirs
                    />
                </div>
            )}
            <div className='grid grid-cols-2 items-start gap-4'>
                <div className='flex min-w-0 items-start gap-2 @min-[72rem]:gap-3'>
                    <Tower
                        items={mine}
                        label='Your tower'
                        slots={sample.slots}
                    />
                    {fighting
                        ? (
                            <DamagePanel
                                before={before}
                                fatigue={sample.fatigue}
                                items={mine.filter((item) => item.slot > 0)}
                                title='Your damage'
                                total={damageDealt(sample).player}
                            />
                        )
                        : (
                            runId !== null && <LastFight runId={runId} />
                        )}
                </div>
                <div className='flex min-w-0 items-start gap-2 @min-[72rem]:gap-3'>
                    {fighting && (
                        <>
                            <DamagePanel
                                before={before}
                                fatigue={sample.fatigue}
                                items={theirs.filter((item) => item.slot > 0)}
                                title={`${opponent}'s damage`}
                                total={damageDealt(sample).enemy}
                            />
                            <Tower
                                items={theirs}
                                label={`${opponent}'s tower`}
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
                            sample={sample}
                        />
                    )}
                </div>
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
                    ? <p className='text-sm text-muted-foreground'>What you buy, who you meet and how each fight goes shows up here, a card for each day.</p>
                    : (
                        <Days
                            day={sample.day}
                            live={events}
                            runId={runId}
                        />
                    )}
            </Strip>
        </Layout>
    );
};
