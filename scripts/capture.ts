// Writes what the live reader sees to a file, one reading per line, so a real play session
// can be replayed through the recorder later. Read-only; opens no window.
//   bun run capture        records until the run is over, the game closes, or two hours pass
// The file lands in out/captures. A reading is written only when something in it changed.
import {createWriteStream, mkdirSync} from 'node:fs';
import {join} from 'node:path';

import {attach} from '../src/reader/session';

const POLL_MS = 300;
const MAX_MS = 2 * 60 * 60 * 1000;
// How long the game has to sit outside a run before the session counts as over: a short
// while once the end screen has been seen, much longer if it never was.
const AFTER_END_MS = 15_000;
const IDLE_MS = 5 * 60 * 1000;

const session = attach();
if (!session) {
    console.log('Oaken Tower is not running.');
    process.exit(1);
}

const folder = join(import.meta.dirname, '..', 'out', 'captures');
mkdirSync(folder, {recursive: true});
const file = join(folder, `run-${new Date().toISOString().replaceAll(/[:.]/g, '-')}.jsonl`);
const output = createWriteStream(file);
console.log(`recording game ${String(session.version)} to ${file}`);

const started = Date.now();
let lastWritten = '';
let written = 0;
let sawRun = false;
let sawEndScreen = false;
let outOfRunSince: null | number = null;

const finish = (reason: string): void => {
    console.log(`${reason}: ${String(written)} readings over ${String(Math.round((Date.now() - started) / 60_000))} minutes`);
    session.close();
    output.end();
};

const tick = (): void => {
    if (!session.isAlive()) {
        finish('the game closed');
        return;
    }
    const sample = session.sample();
    const {t, ...state} = sample;
    const line = JSON.stringify(state);
    if (line !== lastWritten) {
        output.write(`${JSON.stringify(sample)}\n`);
        lastWritten = line;
        written += 1;
    }

    if (sample.inRun) {
        sawRun = true;
        sawEndScreen ||= sample.endScreen;
        outOfRunSince = null;
    } else {
        outOfRunSince ??= t;
    }
    const idle = outOfRunSince === null ? 0 : t - outOfRunSince;
    if (sawRun && idle > (sawEndScreen ? AFTER_END_MS : IDLE_MS)) {
        finish('the run is over');
    } else if (Date.now() - started > MAX_MS) {
        finish('two hours passed');
    } else {
        setTimeout(tick, POLL_MS);
    }
};

tick();
