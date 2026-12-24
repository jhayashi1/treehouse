import type {FightRecord, RunEvent, Sample} from '../../shared/live';

import {initialState, reduce} from './reduce';

export interface Rederived {
    events: RunEvent[];
    fights: FightRecord[];
}

// What today's rules make of a run's stored readings: the events and combats the recorder
// would write if it met the same readings now. It writes nothing.
export const rederive = (stretches: Sample[][]): Rederived => {
    const events: RunEvent[] = [];
    const fights: FightRecord[] = [];
    for (const stretch of stretches) {
        // The recorder met each stretch with nothing in mind, and so does this.
        let state = initialState;
        // A stretch is one run's: what comes before its start is the lead-up to it, and what
        // comes after its end, or after another start, is the next run's.
        // A run that is decided can still be played on in endless, which is part of it.
        let stage: 'after' | 'before' | 'decided' | 'during' = 'before';
        for (const sample of stretch) {
            const reduced = reduce(state, sample);
            ({state} = reduced);
            // As in the recorder, a run that is rejoined reads its shelf a second time, and
            // the offers already logged for that day are not logged again.
            let logged: string[] = [];
            for (const action of reduced.actions) {
                if (action.kind === 'start') {
                    const {day} = action.start;
                    logged = events.flatMap((event) => (event.type === 'offer' && event.day === day && event.item ? [event.item] : []));
                    stage = stage === 'before' ? 'during' : 'after';
                } else if (action.kind === 'end') {
                    stage = stage === 'during' ? 'decided' : 'after';
                } else if (action.kind === 'endless') {
                    stage = stage === 'decided' ? 'during' : 'after';
                } else if (action.kind === 'left') {
                    stage = 'after';
                } else if (stage === 'during' && action.kind === 'event') {
                    const {event} = action;
                    if (event.type !== 'offer' || event.item === null || !logged.includes(event.item)) {
                        events.push(event);
                    }
                } else if (stage === 'during' && action.kind === 'fight') {
                    fights.push(action.fight);
                }
            }
        }
    }
    return {events, fights};
};
