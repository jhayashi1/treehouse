import {existsSync, readFileSync, watch} from 'node:fs';
import {basename, dirname} from 'node:path';

import type {Database, ImportOutcome} from '../storage/db';

import {readSave} from './decode';

export type ImportSummary = Record<ImportOutcome, number>;

const DEBOUNCE_MS = 750;

export const importSave = (db: Database, file: string): ImportSummary => {
    const summary: ImportSummary = {inserted: 0, known: 0, linked: 0};
    for (const match of readSave(readFileSync(file, 'utf8')).matches) {
        summary[db.importMatch(match)] += 1;
    }
    return summary;
};

// The game rewrites the whole file, so the folder is watched and changes are debounced.
export const watchSave = (file: string, onChange: () => void): (() => void) => {
    if (!existsSync(dirname(file))) {
        return () => undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watcher = watch(dirname(file), (_event, changed) => {
        if (changed !== basename(file)) {
            return;
        }
        clearTimeout(timer);
        timer = setTimeout(onChange, DEBOUNCE_MS);
    });
    return () => {
        clearTimeout(timer);
        watcher.close();
    };
};
