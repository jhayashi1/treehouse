import {useSyncExternalStore} from 'react';

import type {Sample} from '../../shared/live';
import type {LiveState} from '../../shared/types';
import type {DamagePace} from './stage';

import {damagePace, isOutOfSight, recentReadings} from './stage';

// The latest reading of the running game, pushed from the main process a few times a second.

export interface LiveView extends LiveState {
    // The game has the run covered, so the items shown are the ones last seen.
    outOfSight: boolean;
    pace      : DamagePace | null;
}

let state: LiveView | null = null;
let readings: Sample[] = [];
const listeners = new Set<() => void>();

const publish = (next: LiveState): void => {
    const {sample} = next;
    const seen = state?.runId === next.runId ? state.sample : null;
    readings = recentReadings(readings, sample);
    const outOfSight = isOutOfSight(seen, sample);
    state = {
        ...next,
        outOfSight,
        pace  : damagePace(readings),
        sample: sample && outOfSight ? {...sample, items: seen.items, slots: seen.slots} : sample,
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
