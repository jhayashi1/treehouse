import {describe, expect, it} from 'vitest';

import type {Catalog} from '../../src/main/game/catalog';
import type {RunEnd} from '../../src/main/recorder/reduce';
import type {EncounterChoice, RunEvent} from '../../src/shared/live';

import {loadCatalog} from '../../src/main/game/catalog';
import {parseMatch} from '../../src/main/save/decode';
import {openDatabase} from '../../src/main/storage/db';
import {runDetail} from '../../src/main/views';
import fixtures from './save/fixtures/matches.json';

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

// An ending that agrees with the game's record of the winning run.
const ending: RunEnd = {
    avgEnemyRating: null,
    complete      : true,
    conceded      : false,
    day           : win.day,
    endedAt       : 0,
    goldGained    : 0,
    goldSpent     : 0,
    income        : win.income,
    level         : win.level,
    lives         : win.lives,
    maxHp         : win.maxHp,
    perk          : win.perk,
    rating        : null,
    trophies      : win.trophies,
};

const picks = (events: RunEvent[]): string[][] => events
    .filter((event) => event.type === 'encounter')
    .map((event) => event.options.filter((choice) => choice.picked).map((choice) => choice.key));

describe('runDetail', () => {
    it('gives the build each day closed with, passing over a reading that hid the items', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'ranked', packs: [], perk: null, rating: null, startedAt: 0, trophies: 0}, null);
        const snapshot = (day: number, t: number, items: string[]): void => {
            db.addSnapshot(runId, {
                data : {items: items.map((item, index) => ({id: index, item, slot: index + 1, stars: 0})), lives: 10, offers: [], rolls: 0},
                day,
                gold : 0,
                phase: 'shop',
                t,
            });
        };
        snapshot(1, 0, []);
        snapshot(2, 1000, ['hook']);
        snapshot(2, 2000, ['hook', 'talon']);
        snapshot(2, 3000, []);

        const builds = runDetail(db, catalog, runId)?.builds.map(({day, items}) => ({day, items: items.map(({name, slot}) => ({name, slot}))}));
        expect(builds).toEqual([
            {day: 1, items: []},
            {day: 2, items: [{name: 'Hook', slot: 1}, {name: 'Talon', slot: 2}]},
        ]);
    });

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

        db.endRun(runId, {...ending, endedAt: Date.now()});
        expect(db.importMatch(win)).toBe('linked');

        const detail = runDetail(db, catalog, runId);
        expect(picks(detail?.events ?? [])).toEqual([['restoration'], ['ascendence'], ['benediction'], []]);
        // What is stored stays as it was recorded.
        expect(picks(db.runEvents(runId))).toEqual([[], [], [], []]);
    });

    it('matches a skill the live reader and the game\'s record name differently', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'ranked', packs: [], perk: win.perk, rating: null, startedAt: Date.now() - 60_000, trophies: 0}, null);
        // The reader calls the Enchanter's second skill by its object, and the record by its picture.
        db.addEvent(runId, encounter('Enchanter', ['discoverItem', 'enchant']));
        db.endRun(runId, {...ending, endedAt: Date.now()});
        expect(db.importMatch({...win, encounters: ['blessing']})).toBe('linked');

        const detail = runDetail(db, catalog, runId);
        expect(picks(detail?.events ?? [])).toEqual([['blessing']]);
        expect(detail?.run.encounters).toEqual([{character: null, key: 'blessing', name: 'Blessing', text: null}]);
    });

    it('marks and names the skills of an encounter that was recorded from its character alone', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'ranked', packs: [], perk: win.perk, rating: null, startedAt: Date.now() - 60_000, trophies: 0}, null);
        // Skills that were never read are stored under their keys, with those for names.
        db.addEvent(runId, encounter('Priest', ['healingTouch', 'restoration']));
        // Nothing could be told of this one but who was offered.
        db.addEvent(runId, encounter('Pirate or Katya', []));
        db.endRun(runId, {...ending, endedAt: Date.now()});
        expect(db.importMatch(win)).toBe('linked');

        const events = runDetail(db, catalog, runId)?.events ?? [];
        expect(events.map((event) => event.options)).toEqual([
            [
                {key: 'healingTouch', name: 'Healing Touch', picked: false, text: null},
                {key: 'restoration', name: 'Restoration', picked: true, text: null},
            ],
            [],
        ]);
    });

    it('describes an offered skill from the game\'s text file when it was recorded without its description', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'ranked', packs: [], perk: null, rating: null, startedAt: Date.now(), trophies: 0}, null);
        const read: EncounterChoice = {key: 'gainHisAmulet', name: 'Gain Amulet', picked: false, text: 'Gain a 1-Star Nightquill.'};
        db.addEvent(runId, {...encounter('Count Vlado', []), options: [read, option('cursedArtifact')]});
        const described: Catalog = {...catalog, encounter: (key) => ({character: 'Count Vlado', key, name: key, text: `From the text file: ${key}`})};

        expect(runDetail(db, described, runId)?.events.at(0)?.options.map((choice) => choice.text))
            .toEqual(['Gain a 1-Star Nightquill.', 'From the text file: cursedArtifact']);
    });
});
