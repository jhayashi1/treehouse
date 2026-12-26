// Feeds captures through the recorder into a database, as if the tracker had been open
// while they were recorded. Captures of one run that was recorded in parts are joined.
//   bun run import-capture <database file> <game version> <capture file>...
import {readFileSync} from 'node:fs';

import type {Sample} from '../src/shared/live';

import {createRecorder} from '../src/main/recorder';
import {openDatabase} from '../src/main/storage/db';

const [databaseFile, version, ...captures] = process.argv.slice(2);
const db = openDatabase(databaseFile);
const before = db.countRuns();

for (const capture of captures) {
    const text = readFileSync(capture, 'utf8');
    const samples = text.slice(0, text.lastIndexOf('\n')).split('\n').filter(Boolean)
        // Older captures lack what the reader has learned to read since; newer ones replace these.
        .map((line): Sample => ({encounter: {characters: [], skills: []}, fatigue: 0, rewards: [], slots: [], speed: 1, ...JSON.parse(line) as Omit<Sample, 'encounter' | 'fatigue' | 'rewards' | 'slots' | 'speed'>}));
    // A fresh recorder for each file: the reader was restarted between them, so the last
    // reading of one file and the first of the next are not neighbours.
    const recorder = createRecorder(db, db.itemNames());
    for (const sample of samples) {
        recorder.push(sample, version);
    }
    console.log(`${capture}: ${String(samples.length)} readings`);
}

console.log(`runs: ${String(before)} before, ${String(db.countRuns())} after`);
for (const {items, run} of db.listRuns({}).slice(0, 4)) {
    console.log(
        `run ${String(run.id)}: ${run.source}, ${run.complete ? 'finished' : 'unfinished'}, ${run.mode}, days ${String(run.first_day ?? '?')}-${String(run.final_day)},`
        + ` trophies ${String(run.trophies)}, lives ${String(run.lives)}, gold +${String(run.gold_gained)} -${String(run.gold_spent)},`
        + ` ${String(items.length)} items in final build, ${String(db.runEvents(run.id).length)} events, ${String(db.runFights(run.id).length)} fights`
    );
}
db.close();
