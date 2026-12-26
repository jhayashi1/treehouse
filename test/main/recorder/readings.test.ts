import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {describe, expect, it} from 'vitest';

import type {ReadingChunk} from '../../../src/main/recorder/readings';
import type {Action} from '../../../src/main/recorder/reduce';
import type {LiveItem, Sample, ShopOffer} from '../../../src/shared/live';

import {createRecorder} from '../../../src/main/recorder/index';
import {CHUNK_MS, CHUNK_READINGS, createReadingLog, keepReadings, LEAD_MS, lineOf, pack, readStretches, unpack} from '../../../src/main/recorder/readings';
import {rederive} from '../../../src/main/recorder/rederive';
import {initialState, reduce} from '../../../src/main/recorder/reduce';
import {openDatabase} from '../../../src/main/storage/db';

const base: Sample = {
    conceding       : false,
    day             : 1,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : null,
    enemyName       : null,
    fatigue         : 0,
    gold            : 65,
    income          : 45,
    inRun           : true,
    items           : [],
    lastMatch       : null,
    level           : 1,
    lives           : 10,
    luck            : 0,
    maxHp           : 500,
    mode            : 'ranked',
    offers          : [],
    packs           : ['moon', 'witch'],
    perk            : 'perk24',
    phase           : 'shop',
    player          : {hp: 500, maxHp: 500},
    potions         : [],
    rating          : 6521,
    reroll          : {price: 3, rolls: 0},
    rewards         : [],
    slots           : [],
    speed           : 1,
    t               : 0,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    totalEnemyRating: null,
    trophies        : 0,
    xp              : 0,
    xpMax           : 52,
};

const staff: LiveItem = {
    base    : {},
    buffs   : [],
    counters: {},
    id      : 100,
    item    : 'petalStaff',
    name    : 'Petal Staff',
    price   : 30,
    rarity  : 'Common',
    slot    : 1,
    stars   : 0,
    stats   : {damage: 18},
    team    : 1,
};

const brew: LiveItem = {...staff, id: 200, item: 'brewToday', name: 'Brew Today', slot: 2};
const tome: LiveItem = {...staff, id: 300, item: 'huntersTome', name: 'Hunter\'s Tome', slot: 3};

const brewOffer: ShopOffer = {frozen: false, id: 2, item: 'brewToday', name: 'Brew Today', price: 35, rarity: 'Common', sale: 0};
const knifeOffer: ShopOffer = {...brewOffer, id: 9, item: 'moonKnife', name: 'Moon Knife'};

const at = (t: number, overrides: Partial<Sample> = {}): Sample => ({...base, ...overrides, t});
const menu = (t: number): Sample => at(t, {inRun: false, phase: 'menu'});

// A log that writes to a list, and the readings that list gives back for each run.
const collect = (): {chunks: (ReadingChunk & {runId: number})[]; log: ReturnType<typeof createReadingLog>; stored: (runId: number) => Sample[][]} => {
    const chunks: (ReadingChunk & {runId: number})[] = [];
    return {
        chunks,
        log: createReadingLog((runId, chunk) => {
            chunks.push({...chunk, runId});
        }),
        stored: (runId) => readStretches(chunks.filter((chunk) => chunk.runId === runId)),
    };
};

const actionsOf = (samples: Sample[]): Action[] => {
    let state = initialState;
    return samples.flatMap((sample) => {
        const reduced = reduce(state, sample);
        ({state} = reduced);
        return reduced.actions;
    });
};

describe('a reading\'s line', () => {
    it('is the whole reading when there is none before it or anything but the time differs', () => {
        const first = at(1000, {items: [staff]});
        expect(JSON.parse(lineOf(null, first))).toEqual(first);
        expect(JSON.parse(lineOf(first, at(1300, {gold: 64, items: [staff]})))).toEqual(at(1300, {gold: 64, items: [staff]}));
        // A change deep inside counts, as does a field this code has never heard of.
        const hit = at(1300, {items: [{...staff, counters: {damageLog: 18}}]});
        expect(JSON.parse(lineOf(first, hit))).toEqual(hit);
        const wider = {...first, t: 1300, weather: {sky: 'clear'}};
        expect(JSON.parse(lineOf(first, wider))).toEqual(wider);
        expect(lineOf(wider, {...wider, t: 1600})).toBe('300');
    });

    it('is the time since the last reading when nothing else differs', () => {
        expect(lineOf(at(1000, {items: [staff]}), at(1315, {items: [{...staff}]}))).toBe('315');
    });
});

describe('a chunk', () => {
    it('packs against the last whole reading before it and needs it to be read', () => {
        const before = JSON.stringify(at(1000, {items: [staff, brew], offers: [brewOffer]}));
        const lines = [JSON.stringify(at(1300, {gold: 30, items: [staff, brew], offers: [brewOffer]})), '300', '315'];

        expect(unpack(pack(lines, before), before)).toEqual(lines);
        expect(unpack(pack(lines, ''), '')).toEqual(lines);
        expect(pack(lines, before).length).toBeLessThan(pack(lines, '').length / 2);
        expect(() => unpack(pack(lines, before), '')).toThrow();
    });
});

describe('the reading log', () => {
    it('keeps nothing while there is no run', () => {
        const {chunks, log} = collect();
        log.add(menu(0), null);
        log.add(menu(300), null);
        log.flush();
        expect(chunks).toEqual([]);
    });

    it('gives a run the readings from just before it started', () => {
        const {chunks, log, stored} = collect();
        const readings = [menu(0), menu(1000), menu(LEAD_MS), at(LEAD_MS + 1000)];
        log.add(readings[0], null);
        log.add(readings[1], null);
        log.add(readings[2], null);
        log.add(readings[3], 7);

        // The lead is already older than a chunk may wait, so it is written with the start.
        expect(chunks).toMatchObject([{begins: true, count: 3, firstT: 1000, lastT: LEAD_MS + 1000, runId: 7}]);
        expect(stored(7)).toEqual([readings.slice(1)]);
    });

    it('writes a chunk once its first reading has waited long enough', () => {
        const {chunks, log, stored} = collect();
        const readings = [at(0), at(300), at(600, {gold: 30}), at(CHUNK_MS - 1, {gold: 30}), at(CHUNK_MS, {gold: 30}), at(CHUNK_MS + 300, {gold: 31})];
        for (const reading of readings.slice(0, 4)) {
            log.add(reading, 7);
        }
        expect(chunks).toEqual([]);
        log.add(readings[4], 7);
        expect(chunks).toMatchObject([{begins: true, count: 5, firstT: 0, lastT: CHUNK_MS}]);
        log.add(readings[5], 7);
        log.flush();
        expect(chunks).toMatchObject([{begins: true}, {begins: false, count: 1, firstT: CHUNK_MS + 300, lastT: CHUNK_MS + 300}]);
        expect(stored(7)).toEqual([readings]);
    });

    it('writes a chunk once it holds enough readings', () => {
        const {chunks, log, stored} = collect();
        const readings = Array.from({length: CHUNK_READINGS + 1}, (_, index) => at(index * 10, {gold: index % 3}));
        for (const reading of readings) {
            log.add(reading, 7);
        }
        expect(chunks).toMatchObject([{count: CHUNK_READINGS}]);
        log.flush();
        expect(stored(7)).toEqual([readings]);
    });

    it('reads a reading that only repeats the last one across a chunk boundary', () => {
        const {chunks, log, stored} = collect();
        const readings = [at(0, {items: [staff]}), at(300, {items: [staff]}), at(600, {items: [staff]}), at(900, {items: [staff, brew]})];
        log.add(readings[0], 7);
        log.add(readings[1], 7);
        log.flush();
        log.add(readings[2], 7);
        log.flush();
        log.add(readings[3], 7);
        log.flush();

        expect(chunks.map((chunk) => chunk.count)).toEqual([2, 1, 1]);
        // The chunk in the middle is a time and nothing else.
        expect(chunks[1].data.length).toBeLessThan(20);
        expect(stored(7)).toEqual([readings]);
    });

    it('writes what it holds as the run goes, with the reading that showed it going', () => {
        const {chunks, log, stored} = collect();
        log.add(at(0), 7);
        log.add(at(300, {endScreen: true, phase: 'end'}), 7);
        log.add(menu(600), null);
        log.add(menu(900), null);
        log.flush();

        expect(chunks).toMatchObject([{count: 3, runId: 7}]);
        expect(stored(7)).toEqual([[at(0), at(300, {endScreen: true, phase: 'end'}), menu(600)]]);
    });

    it('gives the reading that turns one run into the next to both, and starts the next from it', () => {
        const {log, stored} = collect();
        log.add(menu(0), null);
        log.add(at(300, {day: 9}), 7);
        log.add(at(600, {day: 10, endScreen: true, phase: 'end'}), 7);
        log.add(at(900, {day: 1}), 8);
        log.add(at(1200, {day: 1, gold: 60}), 8);
        log.flush();

        expect(stored(7)).toEqual([[menu(0), at(300, {day: 9}), at(600, {day: 10, endScreen: true, phase: 'end'}), at(900, {day: 1})]]);
        expect(stored(8)).toEqual([[at(900, {day: 1}), at(1200, {day: 1, gold: 60})]]);
    });

    it('starts a new stretch when a run is picked up again', () => {
        const {chunks, log, stored} = collect();
        log.add(at(0), 7);
        log.add(menu(300), null);
        log.add(menu(600), null);
        log.add(at(900), 7);
        log.flush();

        expect(chunks.map((chunk) => chunk.begins)).toEqual([true, true]);
        expect(stored(7)).toEqual([[at(0), menu(300)], [menu(600), at(900)]]);
    });

    it('holds on to readings whose write failed', () => {
        const chunks: ReadingChunk[] = [];
        let full = true;
        const log = createReadingLog((_runId, chunk) => {
            if (full) {
                throw new Error('disk full');
            }
            chunks.push(chunk);
        });
        log.add(at(0), 7);
        log.add(at(300, {gold: 30}), 7);
        expect(() => {
            log.flush();
        }).toThrow('disk full');
        full = false;
        log.add(at(600, {gold: 30}), 7);
        log.flush();

        expect(readStretches(chunks)).toEqual([[at(0), at(300, {gold: 30}), at(600, {gold: 30})]]);
    });
});

// A short run: from the menu into a shop, a purchase, an item that turns up between
// phases and only counts once it has stayed two seconds, a combat, and the end screen.
const playedRun = (now: number): Sample[] => {
    const gained: Partial<Sample> = {gold: 30, items: [staff, brew, tome], phase: 'between'};
    return [
        menu(now - LEAD_MS - 5000),
        menu(now - 600),
        menu(now - 300),
        at(now, {items: [staff], offers: [brewOffer]}),
        at(now + 300, {items: [staff], offers: [brewOffer]}),
        at(now + 600, {gold: 30, items: [staff, brew]}),
        ...[900, 1200, 1500, 1800, 2100, 2400, 2700, 3000].map((offset) => at(now + offset, gained)),
        at(now + 3300, {
            ...gained,
            enemy      : {hp: 400, maxHp: 658},
            enemyName  : 'Bocary',
            items      : [{...staff, counters: {damageLog: 258, triggersLog: 7}}, brew, tome],
            phase      : 'combat',
            totalDamage: 258,
        }),
        at(now + 3600, {...gained, inRun: false}),
        at(now + 3900, {...gained, trophies: 1}),
        at(now + 9000, {...gained, trophies: 1}),
        at(now + 20_000, {...gained, day: 10, endScreen: true, lives: 4, phase: 'end', trophies: 10}),
        at(now + 21_000, {...gained, day: 10, endScreen: true, lives: 4, phase: 'end', rating: 6560, trophies: 10}),
        menu(now + 22_000),
        menu(now + 22_300),
    ];
};

describe('stored readings', () => {
    it('come back in order across chunks and replay to the same actions', () => {
        const db = openDatabase(':memory:');
        const recorder = keepReadings(createRecorder(db, new Map()), db);
        const samples = playedRun(Date.now());
        let runId: null | number = null;
        for (const sample of samples) {
            recorder.push(sample, null);
            runId ??= recorder.runId();
        }
        expect(runId).not.toBeNull();

        // All but the menu reading from long before the run and the one after it had gone.
        const stored = db.runReadings(runId ?? 0);
        expect(stored).toEqual([samples.slice(1, -1)]);
        expect(db.readingBytes()).toBeGreaterThan(0);

        const original = actionsOf(samples);
        expect(original.map((action) => action.kind)).toContain('fight');
        expect(original.flatMap((action) => (action.kind === 'event' ? [action.event.type] : []))).toEqual(['offer', 'buy', 'gain']);
        expect(actionsOf(stored.flat())).toEqual(original);

        const again = rederive(stored);
        expect(again.events).toEqual(db.runEvents(runId ?? 0));
        expect(again.fights).toMatchObject([{enemyName: 'Bocary', result: 'win', totalDamage: 258}]);
        expect(db.runFights(runId ?? 0)).toMatchObject([{enemyName: 'Bocary', result: 'win', totalDamage: 258}]);
    });

    it('are numbered in order within their run, also after a restart', () => {
        const folder = mkdtempSync(join(tmpdir(), 'treehouse-'));
        const file = join(folder, 'tracker.db');
        const db = openDatabase(file);
        const now = Date.now();
        const first = keepReadings(createRecorder(db, new Map()), db);
        first.push(at(now, {items: [staff], offers: [brewOffer]}), null);
        first.push(at(now + 300, {gold: 30, items: [staff, brew]}), null);
        first.push(at(now + 600, {gold: 30, items: [staff, brew]}), null);
        const runId = first.runId() ?? 0;
        first.flush();

        // A new recorder, as after a restart, meets the same shop and one more offer.
        const second = keepReadings(createRecorder(db, new Map()), db);
        second.push(at(now + 60_000, {gold: 30, items: [staff, brew], offers: [brewOffer, knifeOffer]}), null);
        second.push(at(now + 60_300, {gold: 30, items: [staff, brew], offers: [brewOffer, knifeOffer]}), null);
        second.flush();
        expect(second.runId()).toBe(runId);

        const stretches = db.runReadings(runId);
        expect(stretches.map((stretch) => stretch.map((sample) => sample.t - now))).toEqual([[0, 300, 600], [60_000, 60_300]]);
        // Replayed as two stretches, the shelf read again on rejoining is not logged twice.
        expect(rederive(stretches).events).toEqual(db.runEvents(runId));
        expect(db.runEvents(runId).map((event) => event.type)).toEqual(['offer', 'buy', 'offer']);
        db.close();

        const raw = new DatabaseSync(file, {readOnly: true});
        const rows = raw.prepare('SELECT seq, first_t - ? AS first, last_t - ? AS last, count, begins, LENGTH(data) AS bytes FROM run_readings WHERE run_id = ? ORDER BY rowid')
            .all(now, now, runId);
        raw.close();
        expect(rows).toMatchObject([
            {begins: 1, count: 1, first: 0, last: 0, seq: 0},
            {begins: 0, count: 2, first: 300, last: 600, seq: 1},
            {begins: 1, count: 1, first: 60_000, last: 60_000, seq: 2},
            {begins: 0, count: 1, first: 60_300, last: 60_300, seq: 3},
        ]);

        // Opened to be read, the database gives the readings back and takes no writes.
        const reading = openDatabase(file, true);
        expect(reading.runReadings(runId)).toEqual(stretches);
        expect(reading.readingBytes()).toBe(rows.reduce((sum, row) => sum + Number(row.bytes), 0));
        expect(() => reading.deleteRun(runId)).toThrow('readonly');
        reading.close();
        rmSync(folder, {recursive: true});
    });

    it('go when their run is deleted, and nothing more is kept for it', () => {
        const db = openDatabase(':memory:');
        const recorder = keepReadings(createRecorder(db, new Map()), db);
        const now = Date.now();
        recorder.push(at(now, {items: [staff]}), null);
        recorder.push(at(now + 300, {gold: 30, items: [staff]}), null);
        const runId = recorder.runId() ?? 0;
        expect(db.runReadings(runId)).toHaveLength(1);
        expect(db.readingBytes()).toBeGreaterThan(0);

        expect(db.deleteRun(runId)).toBe(true);
        expect(db.runReadings(runId)).toEqual([]);
        expect(db.readingBytes()).toBe(0);

        // The reading still waiting belongs to a run that is no longer there.
        recorder.flush();
        expect(db.runReadings(runId)).toEqual([]);
        expect(db.readingBytes()).toBe(0);
    });

    it('keeps a second run apart from the first when one follows the other', () => {
        const db = openDatabase(':memory:');
        const recorder = keepReadings(createRecorder(db, new Map()), db);
        const now = Date.now();
        recorder.push(at(now, {items: [staff], offers: [brewOffer]}), null);
        const firstId = recorder.runId() ?? 0;
        recorder.push(at(now + 300, {day: 10, endScreen: true, lives: 4, phase: 'end', trophies: 10}), null);
        recorder.push(at(now + 600, {gold: 50, offers: [knifeOffer]}), null);
        const secondId = recorder.runId() ?? 0;
        recorder.push(at(now + 900, {gold: 15, items: [{...staff, id: 400, item: 'moonKnife', name: 'Moon Knife'}]}), null);
        recorder.flush();
        expect(secondId).not.toBe(firstId);

        expect(db.runReadings(firstId).flat().map((sample) => sample.t - now)).toEqual([0, 300, 600]);
        expect(db.runReadings(secondId).flat().map((sample) => sample.t - now)).toEqual([600, 900]);
        // The reading both runs hold is the second run's start and nothing of the first's.
        expect(rederive(db.runReadings(firstId)).events).toEqual(db.runEvents(firstId));
        expect(rederive(db.runReadings(secondId)).events).toEqual(db.runEvents(secondId));
        expect(db.runEvents(secondId).map((event) => event.type)).toEqual(['offer', 'buy']);
    });
});
