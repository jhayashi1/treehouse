import {useSyncExternalStore} from 'react';

import type {DotDamage, Sample} from '../../shared/live';
import type {LiveState} from '../../shared/types';
import type {DamagePace} from './stage';

import {ARTILLERY_COUNTER} from '../../shared/artillery';
import {lastingBefore, statsBefore} from './gains';
import {damageDealt, damagePace, fightBolts, fightDots, fightFatigue, healthPace, isOak, isOutOfSight, recentReadings} from './stage';

// The latest reading of the running game, pushed from the main process a few times a second.

export interface LiveView extends LiveState {
    // The damage each side has dealt a second over the whole of the fight on screen.
    average   : DamagePace | null;
    // Each item's stats before the fight under way, by instance id.
    before       : ReadonlyMap<number, Record<string, number>>;
    // Each player item's lasting stats before the fight under way, by instance id.
    beforeLasting: ReadonlyMap<number, Record<string, number>>;
    // Net health change each second for each side over the last few seconds of combat.
    healthPace: DamagePace | null;
    // The game has the run covered, so the items shown are the ones last seen.
    outOfSight: boolean;
    pace      : DamagePace | null;
}

interface OakBaseline {
    counters   : ReadonlyMap<number, Record<string, number>>;
    enemyDots  : DotDamage;
    playerDots : DotDamage;
    totalDamage: number;
}

const ZERO_DOTS: DotDamage = {bleed: 0, burn: 0, poison: 0, shock: 0};

let state: LiveView | null = null;
let readings: Sample[] = [];
let before: ReadonlyMap<number, Record<string, number>> = new Map();
let beforeLasting: ReadonlyMap<number, Record<string, number>> = new Map();
let fatigue = 0;
// The fight's own clock, which runs with the game's speed, and the averages it gives.
let fightMs = 0;
let average: DamagePace | null = null;
let dots: {enemy: DotDamage; player: DotDamage} = {enemy: ZERO_DOTS, player: ZERO_DOTS};
let bolts: ReadonlyMap<number, number> = new Map();
let oakBaseline: null | OakBaseline = null;
const listeners = new Set<() => void>();

const subtractDots = (current: DotDamage, base: DotDamage): DotDamage => ({
    bleed : Math.max(0, current.bleed - base.bleed),
    burn  : Math.max(0, current.burn - base.burn),
    poison: Math.max(0, current.poison - base.poison),
    shock : Math.max(0, current.shock - base.shock),
});

const applyBaseline = (sample: Sample, base: OakBaseline): Sample => ({
    ...sample,
    enemy: sample.enemy && {...sample.enemy, dots: sample.enemy.dots && subtractDots(sample.enemy.dots, base.enemyDots)},
    items: sample.items.map((item) => {
        const carried = base.counters.get(item.id);
        if (!carried) {
            return item;
        }
        return {
            ...item,
            counters: Object.fromEntries(
                Object.entries(item.counters).map(([key, value]) => [key, Math.max(0, value - (carried[key] ?? 0))])
            ),
        };
    }),
    player     : sample.player && {...sample.player, dots: sample.player.dots && subtractDots(sample.player.dots, base.playerDots)},
    totalDamage: Math.max(0, sample.totalDamage - base.totalDamage),
});

const publish = (next: LiveState): void => {
    const raw = next.sample;
    const seen = state?.runId === next.runId ? state.sample : null;
    const againstOak = raw !== null && isOak(raw);
    const startingCombat = raw !== null && raw.phase === 'combat' && seen?.phase !== 'combat';
    if (!againstOak || !raw.inRun) {
        oakBaseline = null;
    } else if (startingCombat && seen?.day === raw.day) {
        // Fighting the Oak multiple times on the end screen can carry over totalDamage and
        // item counters from the previous Oak fight; snapshot them as the rematch baseline.
        oakBaseline = {
            counters   : new Map(raw.items.map((item) => [item.id, {...item.counters}])),
            enemyDots  : raw.enemy?.dots ?? ZERO_DOTS,
            playerDots : raw.player?.dots ?? ZERO_DOTS,
            totalDamage: raw.totalDamage,
        };
    } else if (oakBaseline && raw.totalDamage < oakBaseline.totalDamage) {
        // The game reset its own totals cleanly after combat started.
        oakBaseline = null;
    }
    const sample = raw && oakBaseline ? applyBaseline(raw, oakBaseline) : raw;
    readings = recentReadings(readings, sample);
    const outOfSight = isOutOfSight(seen, sample);
    fatigue = fightFatigue(fatigue, seen, sample);
    dots = fightDots(dots, seen, sample);
    // A run that is out of sight has no items to read, so what was known stands.
    // Hold pre-fight stats while the opponent's tower is still on screen after combat ends.
    if (sample && !outOfSight) {
        const fighting = sample.phase === 'combat' || sample.items.some((item) => item.team !== 1);
        // What an item gains as combat starts is counted from the stats it had before. Only
        // a rematch with the Oak, which has no shop before it, starts from its first reading.
        const fresh = startingCombat && againstOak;
        before = statsBefore(fresh ? new Map() : before, sample.items, fighting, sample.opponent);
        beforeLasting = lastingBefore(fresh ? new Map() : beforeLasting, sample.items, fighting);
    }
    // The average holds once the fight is over, for as long as the fight stays on screen.
    if (sample?.phase === 'combat') {
        fightMs = startingCombat || seen?.phase !== 'combat' ? 0 : fightMs + (sample.t - seen.t) * sample.speed;
        const dealt = damageDealt({...sample, fatigue});
        average = fightMs < 1000 ? null : {enemy: dealt.enemy / (fightMs / 1000), player: dealt.player / (fightMs / 1000)};
    } else if (!sample?.items.some((item) => item.team !== 1)) {
        average = null;
    }
    const withDots = sample && {
        ...sample,
        enemy : sample.enemy && {...sample.enemy, dots: dots.enemy},
        fatigue,
        player: sample.player && {...sample.player, dots: dots.player},
    };
    bolts = fightBolts(bolts, seen, withDots);
    const resolved = withDots && outOfSight
        ? {...withDots, items: seen.items, slots: seen.slots}
        : withDots && {
            ...withDots,
            items: withDots.items.map((item) => {
                const fired = bolts.get(item.id);
                return fired === undefined ? item : {...item, counters: {...item.counters, [ARTILLERY_COUNTER]: fired}};
            }),
        };
    state = {
        ...next,
        average,
        before,
        beforeLasting,
        healthPace: healthPace(readings),
        outOfSight,
        pace      : damagePace(readings),
        sample    : resolved,
    };
    for (const listener of listeners) {
        listener();
    }
};

const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

window.events.onLive(publish);
void window.api.live().then((initial) => {
    // A pushed reading that arrived first is newer than this one.
    if (!state) {
        publish(initial);
    }
});

export const useLive = (): LiveView | null => useSyncExternalStore(subscribe, () => state);

const recording = (): LiveView | null => (state?.status.state === 'attached' && state.sample?.inRun ? state : null);

// The run being recorded and the day it is on, or null when none is. A screen that needs
// only one of these is not drawn again with every reading.
export const useLiveRunId = (): null | number => useSyncExternalStore(subscribe, () => recording()?.runId ?? null);

export const useLiveDay = (): null | number => useSyncExternalStore(subscribe, () => recording()?.sample?.day ?? null);
