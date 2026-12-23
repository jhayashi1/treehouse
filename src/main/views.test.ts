import {describe, expect, it} from 'vitest';

import type {EncounterChoice, RunEvent} from '../shared/live';

import {loadCatalog} from './catalog';
import {openDatabase} from './db';
import {parseMatch} from './save/decode';
import fixtures from './save/fixtures/matches.json';
import {runDetail} from './views';

// The game's record of this run lists, in order: restoration, freerolls, requestArtifact,
// lifesurge, ascendence, benediction.
const win = parseMatch(fixtures.win, false);

const catalog = loadCatalog(null, new Map());

const option = (key: string): EncounterChoice => ({key, name: key, picked: false, text: null});

const encounter = (name: string, keys: string[]): RunEvent => ({
    day    : 2,
    gold   : 0,
    item   : null,
    name,
    options: keys.map(option),
    stars  : 0,
    t      : 1000,
    type   : 'encounter',
});

const picks = (events: RunEvent[]): string[][] => events
    .filter((event) => event.type === 'encounter')
    .map((event) => event.options.filter((choice) => choice.picked).map((choice) => choice.key));

describe('runDetail', () => {
    it('marks the skill taken in each encounter once the game\'s own record is known', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'ranked', packs: [], perk: win.perk, rating: null, startedAt: Date.now() - 60_000, trophies: 0}, null);
        db.addEvent(runId, encounter('Lyra', ['freerolls', 'restoration']));
        db.addEvent(runId, {...encounter('Lyra', []), gold: -35, item: 'brewToday', name: 'brewToday', type: 'buy'});
        // The same two skills offered twice, and a different one taken each time.
        db.addEvent(runId, encounter('Bishop', ['benediction', 'ascendence']));
        db.addEvent(runId, encounter('Bishop', ['benediction', 'ascendence']));
        db.addEvent(runId, encounter('Count Vlado', ['gainHisAmulet', 'cursedArtifact']));

        expect(picks(runDetail(db, catalog, runId)?.events ?? [])).toEqual([[], [], [], []]);

        db.endRun(runId, {
            complete  : true,
            day       : win.day,
            endedAt   : Date.now(),
            goldGained: 0,
            goldSpent : 0,
            income    : win.income,
            level     : win.level,
            lives     : win.lives,
            maxHp     : win.maxHp,
            perk      : win.perk,
            rating    : null,
            trophies  : win.trophies,
        });
        expect(db.importMatch(win)).toBe('linked');

        const detail = runDetail(db, catalog, runId);
        expect(picks(detail?.events ?? [])).toEqual([['restoration'], ['ascendence'], ['benediction'], []]);
        // What is stored stays as it was recorded.
        expect(picks(db.runEvents(runId))).toEqual([[], [], [], []]);
    });
});
