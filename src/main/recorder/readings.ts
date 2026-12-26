import {isDeepStrictEqual} from 'node:util';
import {constants, deflateSync, inflateSync} from 'node:zlib';

import type {Sample} from '../../shared/live';
import type {Database} from '../storage/db';
import type {Recorder} from './index';

// Keeps each run's readings as the reader gave them, so that the rules which turn readings
// into events and combats can be run again over a run that has already been played.
//
// A run's readings are stored as chunks of lines. A line is a whole reading as JSON or, for
// a reading that differs from the one before it only in its time, the milliseconds between
// the two. Every reading is there, so a replay sees time pass exactly as the recorder did.

export interface ReadingChunk {
    // True on the first chunk of a stretch: the recorder began following the run at these
    // readings, so they are replayed from the reducer's initial state, and the chunk can be
    // read without the one before it.
    begins: boolean;
    // How many readings the chunk holds, whole or not.
    count : number;
    data  : Uint8Array;
    firstT: number;
    lastT : number;
}

export interface ReadingLog {
    // Takes a reading, and the run the recorder has it down to once it is in.
    add  : (sample: Sample, runId: null | number) => void;
    // Writes the readings still held in memory.
    flush: () => void;
}

export interface ReadingRecorder extends Recorder {
    flush: () => void;
}

// Readings wait in memory until this many are held or the oldest has waited this long, so
// a crash loses a few seconds of them at most.
export const CHUNK_READINGS = 32;
export const CHUNK_MS = 5000;
// A run is also given the readings from this long before the recorder took it to have
// started: they are what a rule about how runs start would have to go on.
export const LEAD_MS = 30_000;

export const lineOf = (previous: null | Sample, sample: Sample): string => (previous !== null && isDeepStrictEqual({...previous, t: sample.t}, sample)
    ? String(sample.t - previous.t)
    : JSON.stringify(sample));

const isWhole = (line: string): boolean => line.startsWith('{');

// One reading changes little from the last, so a chunk is compressed against the last whole
// reading written before it. That keeps a chunk of a few readings as small as if it were
// part of one long stream: without it a run takes three to five times the space.
const withDictionary = (dictionary: string): {dictionary?: Buffer} => (dictionary === '' ? {} : {dictionary: Buffer.from(dictionary)});

// The highest level takes no longer on chunks this small and saves up to a seventh.
export const pack = (lines: string[], dictionary: string): Uint8Array => deflateSync(lines.join('\n'), {...withDictionary(dictionary), level: constants.Z_BEST_COMPRESSION});

export const unpack = (data: Uint8Array, dictionary: string): string[] => inflateSync(data, withDictionary(dictionary)).toString().split('\n');

// A run's chunks, in order, as the readings they hold: one list for each stretch the
// recorder followed the run without a break.
export const readStretches = (chunks: Pick<ReadingChunk, 'begins' | 'data'>[]): Sample[][] => {
    const stretches: Sample[][] = [];
    let dictionary = '';
    for (const chunk of chunks) {
        if (chunk.begins) {
            stretches.push([]);
            dictionary = '';
        }
        const stretch = stretches[stretches.length - 1];
        for (const line of unpack(chunk.data, dictionary)) {
            if (isWhole(line)) {
                stretch.push(JSON.parse(line) as Sample);
                dictionary = line;
            } else {
                const previous = stretch[stretch.length - 1];
                stretch.push({...previous, t: previous.t + Number(line)});
            }
        }
    }
    return stretches;
};

export const createReadingLog = (write: (runId: number, chunk: ReadingChunk) => void): ReadingLog => {
    let runId: null | number = null;
    // The latest readings that no run has taken, oldest first.
    let lead: Sample[] = [];
    // The run's readings not yet written.
    let pending: Sample[] = [];
    // The last reading written in the stretch under way, and the last one written whole.
    let written: null | Sample = null;
    let dictionary = '';

    const flush = (): void => {
        if (runId === null || pending.length === 0) {
            return;
        }
        const lines = pending.map((sample, index) => lineOf(index === 0 ? written : pending[index - 1], sample));
        const last = pending[pending.length - 1];
        write(runId, {begins: written === null, count: pending.length, data: pack(lines, dictionary), firstT: pending[0].t, lastT: last.t});
        dictionary = lines.findLast(isWhole) ?? dictionary;
        written = last;
        pending = [];
    };

    return {
        add: (sample, next): void => {
            if (runId !== null) {
                pending = [...pending, sample];
            }
            if (next !== runId) {
                // The reading that moves the recorder from one run to another is the last of
                // the one and the first of the other. Only a run that follows no other has
                // unclaimed readings before it.
                flush();
                const before = runId === null ? lead.filter((earlier) => sample.t - earlier.t <= LEAD_MS) : [];
                pending = next === null ? [] : [...before, sample];
                lead = [];
                runId = next;
                written = null;
                dictionary = '';
            } else if (runId === null) {
                lead = [...lead.filter((earlier) => sample.t - earlier.t <= LEAD_MS), sample];
            }
            if (pending.length >= CHUNK_READINGS || (pending.length > 0 && sample.t - pending[0].t >= CHUNK_MS)) {
                flush();
            }
        },
        flush,
    };
};

// A recorder that also keeps every reading it is given for the run the reading belongs to.
export const keepReadings = (recorder: Recorder, db: Database): ReadingRecorder => {
    const log = createReadingLog(db.addReadings);
    return {
        ...recorder,
        flush: log.flush,
        push : (sample, version): boolean => {
            const changed = recorder.push(sample, version);
            log.add(sample, recorder.runId());
            // What the views now show is on disk together with the readings that led to it.
            if (changed) {
                log.flush();
            }
            return changed;
        },
    };
};
