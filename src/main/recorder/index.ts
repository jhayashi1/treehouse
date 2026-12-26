import type {RunEvent, Sample} from '../../shared/live';
import type {SaveMatch} from '../../shared/types';
import type {Database} from '../storage/db';
import type {Action} from './reduce';

import {parseMatch} from '../save/decode';
import {initialState, reduce} from './reduce';

export interface Recorder {
    // Feeds one reading in. Returns true when stored data changed in a way the views show.
    push        : (sample: Sample, version: null | string) => boolean;
    recentEvents: () => RunEvent[];
    runId       : () => null | number;
}

const RECENT_EVENTS = 40;

// Applies the reducer's actions to the database. Everything one reading produces is
// written in a single transaction.
export const createRecorder = (db: Database, observedNames: Map<string, string>): Recorder => {
    let state = initialState;
    let runId: null | number = null;
    // Keeps the just-finished run id while the end screen is up, so Live still shows its
    // day strip and can record an async rating update that arrives a moment after endScreen.
    let endedRunId: null | number = null;
    let recent: RunEvent[] = [];
    // The items a run picked back up had already logged as offered on the day it is on.
    // The shelf is read again as the run is rejoined, and must not count twice.
    let offeredBefore = new Set<string>();

    const rememberName = (item: null | string, name: null | string): void => {
        if (item && name && observedNames.get(item) !== name) {
            observedNames.set(item, name);
            db.rememberItemName(item, name);
        }
    };

    // The game's own record of a finished run. A record read while the game is still
    // writing it will not decode; the finished one differs, so it comes round again.
    const decode = (blob: string): null | SaveMatch => {
        try {
            return parseMatch(blob, false);
        } catch {
            return null;
        }
    };

    const importBlob = (blob: string): boolean => {
        const match = decode(blob);
        if (match) {
            db.importMatch(match);
        }
        return match !== null;
    };

    const apply = (action: Action, version: null | string): boolean => {
        if (action.kind === 'match') {
            return importBlob(action.blob);
        }
        if (action.kind === 'start') {
            runId = db.startRun(action.start, version);
            endedRunId = null;
            // A run that was already under way, as when the app is restarted in the middle
            // of one, carries on from what is on record: its feed, and the offers it has seen.
            const earlier = db.runEvents(runId);
            recent = earlier.filter((event) => event.type !== 'offer').slice(-RECENT_EVENTS);
            offeredBefore = new Set(earlier.flatMap((event) => (event.type === 'offer' && event.day === action.start.day && event.item ? [event.item] : [])));
            return true;
        }
        if (action.kind === 'rating') {
            if (endedRunId !== null) {
                db.updateRating(endedRunId, action.rating);
                return true;
            }
            return false;
        }
        if (action.kind === 'endless') {
            // The run whose end screen is up. After the app is restarted that is the last
            // one on record, if this can be it.
            const decided = endedRunId ?? db.decidedRun(action.day, action.packs, action.t) ?? null;
            if (decided !== null) {
                db.markEndless(decided, action.day);
                // Found again on record after a restart, not carried on from the end screen.
                if (decided !== endedRunId) {
                    db.addMark(decided, 'rejoined', action.t, action.day);
                }
            }
            runId = decided;
            endedRunId = decided;
            return decided !== null;
        }
        if (runId === null) {
            return false;
        }
        switch (action.kind) {
            case 'end':
                db.endRun(runId, action.end);
                endedRunId = runId;
                runId = null;
                return true;
            case 'event':
                if (action.event.type === 'offer' && action.event.item && offeredBefore.has(action.event.item)) {
                    return false;
                }
                db.addEvent(runId, action.event);
                rememberName(action.event.item, action.event.name);
                // Shop offers are kept for pick rates but would drown out the feed.
                if (action.event.type !== 'offer') {
                    recent = [...recent, action.event].slice(-RECENT_EVENTS);
                }
                return false;
            case 'fight':
                db.addFight(runId, action.fight);
                for (const item of action.fight.items) {
                    rememberName(item.item, item.name);
                }
                return true;
            case 'left':
                db.addMark(runId, 'left', action.t, action.day);
                endedRunId = runId;
                runId = null;
                return true;
            case 'progress':
                db.saveProgress(runId, action.progress);
                return false;
            case 'result':
                db.setFightResult(runId, action.startedAt, action.result);
                return true;
            case 'snapshot':
                db.addSnapshot(runId, action.snapshot);
                return false;
            case 'startRating':
                db.setStartRating(runId, action.rating);
                return true;
        }
    };

    return {
        push: (sample, version): boolean => {
            const reduced = reduce(state, sample);
            state = reduced.state;
            if (!state.ended && !state.run) {
                endedRunId = null;
            }
            if (reduced.actions.length === 0) {
                return false;
            }
            const changed = db.transaction(() => reduced.actions.map((action) => apply(action, version)).some(Boolean));
            // Only the reading that rejoins a run reads its shelf a second time.
            offeredBefore = new Set();
            return changed;
        },
        recentEvents: () => recent,
        runId       : () => runId ?? endedRunId,
    };
};
