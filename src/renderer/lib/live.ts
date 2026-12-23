import {useSyncExternalStore} from 'react';

import type {LiveState} from '../../shared/types';

// The latest reading of the running game, pushed from the main process a few times a second.

let state: LiveState | null = null;
const listeners = new Set<() => void>();

const publish = (next: LiveState): void => {
    state = next;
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

export const useLive = (): LiveState | null => useSyncExternalStore(subscribe, () => state);

const recording = (): LiveState | null => (state?.status.state === 'attached' && state.sample?.inRun ? state : null);

// The run being recorded and the day it is on, or null when none is. A screen that needs
// only one of these is not drawn again with every reading.
export const useLiveRunId = (): null | number => useSyncExternalStore(subscribe, () => recording()?.runId ?? null);

export const useLiveDay = (): null | number => useSyncExternalStore(subscribe, () => recording()?.sample?.day ?? null);
