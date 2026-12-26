import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';

import {openDatabase} from '../../src/main/storage/db';
import {resolveUserDataDir, USER_DATA_DIR_NAME} from '../../src/main/user-data';

describe('resolveUserDataDir', () => {
    const folders: string[] = [];

    const makeTempAppData = (): string => {
        const folder = mkdtempSync(join(tmpdir(), 'treehouse-appdata-'));
        folders.push(folder);
        return folder;
    };

    afterEach(() => {
        for (const folder of folders.splice(0)) {
            rmSync(folder, {force: true, recursive: true});
        }
    });

    it('returns the treehouse folder on a fresh install', () => {
        const appData = makeTempAppData();
        const resolved = resolveUserDataDir(appData);

        expect(resolved).toBe(join(appData, USER_DATA_DIR_NAME));
        expect(existsSync(resolved)).toBe(false);
    });

    it('migrates an existing oaken-tracker folder and preserves its SQLite database', () => {
        const appData = makeTempAppData();
        const legacy = join(appData, 'oaken-tracker');
        mkdirSync(legacy, {recursive: true});

        const legacyDbPath = join(legacy, 'tracker.db');
        const db = openDatabase(legacyDbPath);
        const runId = db.startRun({
            day      : 1,
            mode     : 'ranked',
            packs    : ['moon'],
            perk     : 'test-perk',
            rating   : 6500,
            startedAt: 1_700_000_000_000,
            trophies : 0,
        }, '1.0');
        db.close();
        writeFileSync(join(legacy, 'settings.json'), JSON.stringify({liveCapture: false}));

        const resolved = resolveUserDataDir(appData);

        expect(resolved).toBe(join(appData, 'treehouse'));
        expect(existsSync(legacy)).toBe(false);
        expect(existsSync(join(resolved, 'tracker.db'))).toBe(true);
        expect(readFileSync(join(resolved, 'settings.json'), 'utf8')).toBe('{"liveCapture":false}');

        const migratedDb = openDatabase(join(resolved, 'tracker.db'));
        try {
            expect(migratedDb.countRuns()).toBe(1);
            expect(migratedDb.getRun(runId)?.run.perk).toBe('test-perk');
        } finally {
            migratedDb.close();
        }
    });

    it('does not overwrite an existing treehouse folder even if oaken-tracker also exists', () => {
        const appData = makeTempAppData();
        const legacy = join(appData, 'oaken-tracker');
        const target = join(appData, 'treehouse');
        mkdirSync(legacy, {recursive: true});
        mkdirSync(target, {recursive: true});

        writeFileSync(join(legacy, 'settings.json'), JSON.stringify({liveCapture: false}));
        writeFileSync(join(target, 'settings.json'), JSON.stringify({liveCapture: true}));

        const resolved = resolveUserDataDir(appData);

        expect(resolved).toBe(target);
        expect(readFileSync(join(target, 'settings.json'), 'utf8')).toBe('{"liveCapture":true}');
        expect(existsSync(legacy)).toBe(true);
    });
});
