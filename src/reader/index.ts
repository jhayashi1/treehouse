import type {ReaderMessage, ReaderState} from '../shared/live';
import type {Session} from './session';

import {attach} from './session';

// Entry point of the reader process. It attaches to the game when it is running, sends
// a reading a few times a second, and goes back to waiting when the game closes.

const POLL_MS = 300;
const WAIT_MS = 3000;
const UNSUPPORTED_RETRY_MS = 15_000;

let session: null | Session = null;

const post = (message: ReaderMessage): void => {
    process.parentPort.postMessage(message);
};

const postStatus = (state: ReaderState, detail: string): void => {
    post({status: {detail, gameDir: session?.gameDir ?? null, state, version: session?.version ?? null}});
};

// Returns how long to wait before the next tick.
const connect = (): number => {
    try {
        session = attach();
    } catch (error) {
        postStatus('unsupported', error instanceof Error ? error.message : String(error));
        return UNSUPPORTED_RETRY_MS;
    }
    if (!session) {
        postStatus('waiting', 'Waiting for Oaken Tower to start');
        return WAIT_MS;
    }
    postStatus('attached', 'Reading the running game');
    return 0;
};

const tick = (): void => {
    if (!session) {
        setTimeout(tick, connect());
        return;
    }
    if (!session.isAlive()) {
        session.close();
        session = null;
        postStatus('waiting', 'Waiting for Oaken Tower to start');
        setTimeout(tick, WAIT_MS);
        return;
    }
    post({sample: session.sample()});
    setTimeout(tick, POLL_MS);
};

tick();
