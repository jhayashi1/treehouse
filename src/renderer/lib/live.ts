import {useSyncExternalStore} from 'react';

import type {Sample} from '../../shared/live';
import type {LiveState} from '../../shared/types';
import type {DamagePace} from './stage';

import {statsBefore} from './gains';
import {damagePace, fightFatigue, isOutOfSight, recentReadings} from './stage';

// The latest reading of the running game, pushed from the main process a few times a second.

export interface LiveView extends LiveState {
    // Each item's stats before the fight under way, by instance id.
    before    : ReadonlyMap<number, Record<string, number>>;
    // The game has the run covered, so the items shown are the ones last seen.
    outOfSight: boolean;
    pace      : DamagePace | null;
}

let state: LiveView | null = null;
let readings: Sample[] = [];
let before: ReadonlyMap<number, Record<string, number>> = new Map();
let fatigue = 0;
const listeners = new Set<() => void>();

const publish = (next: LiveState): void => {
    const {sample} = next;
    const seen = state?.runId === next.runId ? state.sample : null;
    readings = recentReadings(readings, sample);
    const outOfSight = isOutOfSight(seen, sample);
    fatigue = fightFatigue(fatigue, seen, sample);
    // A run that is out of sight has no items to read, so what was known stands.
    // Hold pre-fight stats while the opponent's tower is still on screen after combat ends.
    if (sample && !outOfSight) {
        const fighting = sample.phase === 'combat' || sample.items.some((item) => item.team !== 1);
        before = statsBefore(before, sample.items, fighting);
    }
    const resolved = sample && outOfSight
        ? {...sample, fatigue, items: seen.items, slots: seen.slots}
        : sample && {...sample, fatigue};
    state = {
        ...next,
        before,
        outOfSight,
        pace  : damagePace(readings),
        sample: resolved,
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
