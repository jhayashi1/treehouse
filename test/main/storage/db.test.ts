import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {describe, expect, it} from 'vitest';

import type {RunEnd, RunStart} from '../../../src/main/recorder/reduce';
import type {Database} from '../../../src/main/storage/db';
import type {FightItem, FightRecord, RunEvent, RunEventType, ShopOffer} from '../../../src/shared/live';

import {parseMatch} from '../../../src/main/save/decode';
import {openDatabase} from '../../../src/main/storage/db';
import fixtures from '../save/fixtures/matches.json';

const win = parseMatch(fixtures.win, false);
const loss = parseMatch(fixtures.lossWithEmptySlot, false);

const startOf = (overrides: Partial<RunStart> = {}): RunStart => ({
    day      : 1,
    mode     : 'ranked',
    packs    : ['moon', 'witch'],
    perk     : win.perk,
    rating   : 6521,
    startedAt: Date.now() - 60_000,
    trophies : 0,
    ...overrides,
});

// An ending that agrees with the save file's record of the winning run.
const endOf = (overrides: Partial<RunEnd> = {}): RunEnd => ({
    avgEnemyRating: null,
    complete      : true,
    conceded      : false,
    day           : win.day,
    endedAt       : Date.now(),
    goldGained    : 400,
    goldSpent     : 380,
    income        : win.income,
    level         : win.level,
    lives         : win.lives,
    maxHp         : win.maxHp,
    perk          : win.perk,
    rating        : 6540,
    trophies      : win.trophies,
    ...overrides,
});

const event = (type: RunEventType, item: null | string, gold: number, day = 2): RunEvent => ({
    day,
    gold,
    item,
    name   : item,
    options: [],
    stars  : 0,
    t      : 1000,
    type,
});

const fightItem = (item: string, counters: Record<string, number>, overrides: Partial<FightItem> = {}): FightItem => ({
    before: {},
    counters,
    id    : 1,
    item,
    name  : item,
    slot  : 1,
    stars : 0,
    stats : {},
    team  : 1,
    ...overrides,
});

const fight = (items: FightItem[]): FightRecord => ({
    day             : 2,
    durationMs      : 26_300,
    enemyHpEnd      : 120,
    enemyMaxHp      : 658,
    enemyName       : 'Bocary',
    fatigue         : 0,
    items,
    playerHpEnd     : -8,
    playerMaxHp     : 500,
    result          : 'loss',
    startedAt       : 5000,
    totalDamage     : 390,
    totalDamageEnemy: 72,
});

const open = (): Database => openDatabase(':memory:');

describe('save import', () => {
    it('stores each match once and reports repeats as known', () => {
        const db = open();

        expect(db.importMatch(win)).toBe('inserted');
        expect(db.importMatch(loss)).toBe('inserted');
        expect(db.importMatch(win)).toBe('known');
        expect(db.countRuns()).toBe(2);

        const [stored] = db.listRuns({}).filter(({run}) => run.save_hash === win.hash);
        expect(stored.run).toMatchObject({complete: 1, final_day: win.day, source: 'save', trophies: win.trophies});
        expect(stored.items.map((item) => item.item)).toEqual(win.items.map((item) => item.item));
    });

    it('updates the favourite flag of a match it already has', () => {
        const db = open();
        db.importMatch(win);
        db.importMatch({...win, favourite: true});

        expect(db.listRuns({})[0].run.favourite).toBe(1);
    });
});

describe('live runs', () => {
    it('keeps what was recorded and gives it back in order', () => {
        const db = open();
        const runId = db.startRun(startOf(), '0.6.5.2');
        db.addSnapshot(runId, {data: {items: [], lives: 10, offers: [], rolls: 0}, day: 2, gold: 65, phase: 'shop', t: 1000});
        db.addSnapshot(runId, {data: {items: [], lives: 10, offers: [], rolls: 0}, day: 2, gold: 30, phase: 'shop', t: 1300});
        db.addEvent(runId, event('offer', 'brewToday', 0));
        db.addEvent(runId, {...event('buy', 'brewToday', -35), stars: 1});
        db.addEvent(runId, {...event('level', null, -52), name: 'level 2'});
        db.addFight(runId, fight([
            fightItem('petalStaff', {damageLog: 120, poisonLog: 39, triggersLog: 7}),
            fightItem('poisonDagger', {damageLog: 72}, {slot: 7, team: 2}),
        ]));
        db.saveProgress(runId, endOf({day: 2, goldGained: 0, goldSpent: 35, lives: 9, trophies: 1}));

        const stored = db.getRun(runId);
        expect(stored?.run).toMatchObject({
            complete    : 0,
            final_day   : 2,
            first_day   : 1,
            game_version: '0.6.5.2',
            gold_spent  : 35,
            lives       : 9,
            mode        : 'ranked',
            packs       : '["moon","witch"]',
            source      : 'live',
        });
        expect(db.runGold(runId).map((point) => point.gold)).toEqual([65, 30]);
        expect(db.runEvents(runId)).toMatchObject([
            {gold: 0, item: 'brewToday', type: 'offer'},
            {day: 2, gold: -35, item: 'brewToday', stars: 1, type: 'buy'},
            {gold: -52, item: null, name: 'level 2', type: 'level'},
        ]);

        const [stored_fight] = db.runFights(runId);
        expect(stored_fight).toMatchObject({day: 2, durationMs: 26_300, enemyName: 'Bocary', playerHpEnd: -8, result: 'loss'});
        expect(stored_fight.items.map((item) => [item.item, item.team, item.counters.damageLog])).toEqual([
            ['petalStaff', 1, 120],
            ['poisonDagger', 2, 72],
        ]);
        expect(db.getRun(runId + 1)).toBeUndefined();
    });

    it('keeps the skills an encounter offered', () => {
        const db = open();
        const runId = db.startRun(startOf(), null);
        const options = [
            {key: 'gainHisAmulet', name: 'Gain Amulet', picked: false, text: 'Gain a 1-Star Nightquill.'},
            {key: 'cursedArtifact', name: 'Cursed Item', picked: false, text: null},
        ];
        db.addEvent(runId, {...event('encounter', null, 0), name: 'Count Vlado', options});
        db.addEvent(runId, event('buy', 'brewToday', -35));

        expect(db.runEvents(runId)).toEqual([
            {day: 2, gold: 0, item: null, name: 'Count Vlado', options, stars: 0, t: 1000, type: 'encounter'},
            {day: 2, gold: -35, item: 'brewToday', name: 'brewToday', options: [], stars: 0, t: 1000, type: 'buy'},
        ]);
    });

    it('reads events stored before encounters were recorded', () => {
        const folder = mkdtempSync(join(tmpdir(), 'treehouse-'));
        const file = join(folder, 'tracker.db');
        const before = openDatabase(file);
        const runId = before.startRun(startOf(), null);
        before.close();

        const raw = new DatabaseSync(file);
        raw.prepare('INSERT INTO events (run_id, t, day, type, item, payload) VALUES (?, 1000, 2, \'buy\', \'brewToday\', ?)')
            .run(runId, JSON.stringify({gold: -35, name: 'Brew Today', stars: 0}));
        raw.close();

        const db = openDatabase(file);
        const stored = db.runEvents(runId);
        db.close();
        rmSync(folder, {recursive: true});

        expect(stored).toEqual([{day: 2, gold: -35, item: 'brewToday', name: 'Brew Today', options: [], stars: 0, t: 1000, type: 'buy'}]);
    });

    it('adds up the gold reported along the way', () => {
        const db = open();
        const runId = db.startRun(startOf(), null);
        db.saveProgress(runId, endOf({goldGained: 0, goldSpent: 35}));
        db.saveProgress(runId, endOf({goldGained: 45, goldSpent: 3}));
        db.endRun(runId, endOf({goldGained: 5, goldSpent: 0}));

        expect(db.getRun(runId)?.run).toMatchObject({gold_gained: 50, gold_spent: 38});
    });

    // An unfinished run that had reached day 4 with 3 trophies.
    const partWay = (): {db: Database; first: number} => {
        const db = open();
        const first = db.startRun(startOf(), null);
        db.saveProgress(first, endOf({day: 4, trophies: 3}));
        return {db, first};
    };

    it('picks an unfinished run back up instead of starting a second one', () => {
        const {db, first} = partWay();

        // The perk can change during a run, so it does not have to match.
        expect(db.startRun(startOf({day: 4, perk: 'perk14', startedAt: Date.now(), trophies: 3}), null)).toBe(first);
    });

    it('starts a new run when the game is further back than the unfinished one, or in another mode', () => {
        const resumes = (start: Partial<RunStart>): boolean => {
            const {db, first} = partWay();
            return db.startRun(startOf(start), null) === first;
        };

        expect(resumes({day: 1, trophies: 0})).toBe(false);
        expect(resumes({day: 5, trophies: 2})).toBe(false);
        expect(resumes({day: 4, mode: 'casual', trophies: 3})).toBe(false);
        expect(resumes({day: 4, trophies: 3})).toBe(true);
    });

    it('starts a new run when the packs or the starting rating are not the unfinished one\'s', () => {
        const resumes = (start: Partial<RunStart>): boolean => {
            const {db, first} = partWay();
            return db.startRun(startOf({day: 4, trophies: 3, ...start}), null) === first;
        };

        expect(resumes({packs: ['moon', 'storm']})).toBe(false);
        expect(resumes({packs: ['moon']})).toBe(false);
        expect(resumes({rating: 6555})).toBe(false);
        // A run's packs do not change, but nothing says the game always lists them alike.
        expect(resumes({packs: ['witch', 'moon']})).toBe(true);
    });

    it('does not tell runs apart by packs or a rating that one of them was read without', () => {
        const resumes = (stored: Partial<RunStart>, start: Partial<RunStart>): boolean => {
            const db = open();
            const first = db.startRun(startOf(stored), null);
            return db.startRun(startOf(start), null) === first;
        };

        expect(resumes({}, {packs: [], rating: null})).toBe(true);
        expect(resumes({packs: [], rating: null}, {})).toBe(true);
    });

    it('keeps the perk up to date as it changes', () => {
        const {db, first} = partWay();
        db.saveProgress(first, endOf({day: 5, goldGained: 0, goldSpent: 0, perk: 'perk14', trophies: 3}));
        db.saveProgress(first, endOf({day: 5, goldGained: 0, goldSpent: 0, perk: null, trophies: 3}));

        expect(db.getRun(first)?.run.perk).toBe('perk14');
    });

    it('does not pick a finished run back up', () => {
        const db = open();
        const first = db.startRun(startOf(), null);
        db.endRun(first, endOf());

        expect(db.startRun(startOf({day: win.day}), null)).not.toBe(first);
    });
});

describe('matching a live run to its save record', () => {
    it('links the save record to the live run that just finished', () => {
        const db = open();
        const runId = db.startRun(startOf(), null);
        db.endRun(runId, endOf());

        expect(db.importMatch(win)).toBe('linked');
        expect(db.countRuns()).toBe(1);

        const stored = db.getRun(runId);
        expect(stored?.run).toMatchObject({complete: 1, rating_after: 6540, save_hash: win.hash, source: 'both'});
        expect(stored?.items).toHaveLength(win.items.length);
        expect(db.importMatch(win)).toBe('known');
    });

    it('folds in a save record that arrived before the live run was closed', () => {
        const db = open();
        const runId = db.startRun(startOf(), null);
        db.importMatch(win);
        expect(db.countRuns()).toBe(2);

        db.endRun(runId, endOf());

        expect(db.countRuns()).toBe(1);
        const stored = db.getRun(runId);
        expect(stored?.run).toMatchObject({mode: 'ranked', save_hash: win.hash, source: 'both'});
        expect(stored?.items).toHaveLength(win.items.length);
    });

    it('leaves older save records and unfinished or different runs alone', () => {
        const db = open();
        db.importMatch(win);
        // This run began after the record was first seen, so the record cannot be its own.
        const later = db.startRun(startOf({startedAt: Date.now() + 60_000}), null);
        db.endRun(later, endOf());
        expect(db.countRuns()).toBe(2);

        const other = open();
        const abandoned = other.startRun(startOf(), null);
        other.endRun(abandoned, endOf({complete: false}));
        const different = other.startRun(startOf({perk: 'perk99'}), null);
        other.endRun(different, endOf({trophies: win.trophies - 1}));

        expect(other.importMatch(win)).toBe('inserted');
        expect(other.countRuns()).toBe(3);
    });
});

describe('statistics', () => {
    const seeded = (): Database => {
        const db = open();
        db.importMatch(win);
        db.importMatch(loss);
        const runId = db.startRun(startOf({mode: 'casual', packs: ['moon', 'flame'], perk: 'perk24'}), null);
        db.addEvent(runId, event('offer', 'brewToday', 0, 2));
        db.addEvent(runId, event('offer', 'brewToday', 0, 3));
        db.addEvent(runId, event('offer', 'boneClub', 0, 3));
        db.addEvent(runId, event('buy', 'brewToday', -35, 3));
        db.addFight(runId, fight([
            fightItem('petalStaff', {damageLog: 100, triggersLog: 4}),
            fightItem('goblet', {damageLog: 9}, {slot: -2}),
            fightItem('poisonDagger', {damageLog: 72}, {slot: 7, team: 2}),
        ]));
        db.addFight(runId, fight([fightItem('petalStaff', {damageLog: 300, triggersLog: 8})]));
        db.endRun(runId, endOf({lives: 0, trophies: 4}));
        return db;
    };

    it('counts an item once per run and splits tower from pouch', () => {
        const stats = seeded().buildStats({});
        const towerItems = new Set(win.items.filter((item) => item.slot > 0).map((item) => item.item));
        const [sample] = towerItems;
        const stat = stats.find((row) => row.item === sample);

        expect(stat?.runs).toBeGreaterThanOrEqual(1);
        expect(stat?.wins).toBeGreaterThanOrEqual(1);
        expect(stats.every((row) => row.wins <= row.runs && row.runs + row.pouchRuns >= 1)).toBe(true);
    });

    it('averages damage and triggers per fight for the player\'s tower items only', () => {
        expect(seeded().fightStats({})).toEqual([{avgDamage: 200, avgTriggers: 6, fights: 2, item: 'petalStaff'}]);
    });

    it('leaves what a run did in endless out of the figures across runs', () => {
        const db = seeded();
        const runId = db.listRuns({}).find(({run}) => run.source === 'live')?.run.id ?? 0;
        const before = {fights: db.fightStats({}), shop: db.shopStats({})};
        db.addFight(runId, {...fight([fightItem('petalStaff', {damageLog: 9000, triggersLog: 90}), fightItem('nugget', {damageLog: 1})]), day: 12});
        db.addEvent(runId, event('offer', 'nugget', 0, 12));
        db.addEvent(runId, event('buy', 'brewToday', -35, 12));
        expect(db.fightStats({})).not.toEqual(before.fights);

        db.markEndless(runId, 12);
        db.markEndless(runId, 14);

        expect(db.getRun(runId)?.run.endless_from).toBe(12);
        expect({fights: db.fightStats({}), shop: db.shopStats({})}).toEqual(before);
    });

    it('counts how often an item was offered and bought, and averages the day it was first bought per run', () => {
        const db = seeded();
        // Buying a second copy later in the same run should not shift the first-bought day.
        const liveRun = db.listRuns({}).find(({run}) => run.source === 'live');
        db.addEvent(liveRun?.run.id ?? 0, event('buy', 'brewToday', -35, 9));

        const stats = db.shopStats({});

        expect(stats.find((row) => row.item === 'brewToday')).toEqual({avgBuyDay: 3, bought: 2, item: 'brewToday', offered: 2});
        expect(stats.find((row) => row.item === 'boneClub')).toEqual({avgBuyDay: null, bought: 0, item: 'boneClub', offered: 1});
    });

    it('groups finished runs by perk, pack and encounter', () => {
        const db = seeded();

        const perks = db.groupStats('perk', {});
        expect(perks.reduce((sum, row) => sum + row.runs, 0)).toBe(3);
        expect(perks.reduce((sum, row) => sum + row.wins, 0)).toBe(1);

        expect(db.groupStats('packs', {})).toEqual([
            {avgTrophies: 4, key: 'flame', runs: 1, wins: 0},
            {avgTrophies: 4, key: 'moon', runs: 1, wins: 0},
        ]);
        expect(db.groupStats('encounters', {}).reduce((sum, row) => sum + row.runs, 0))
            .toBe(win.encounters.length + loss.encounters.length);
    });

    it('narrows every figure to one mode when asked', () => {
        const db = seeded();

        expect(db.listRuns({mode: 'casual'})).toHaveLength(1);
        expect(db.buildStats({mode: 'casual'})).toEqual([]);
        expect(db.fightStats({mode: 'ranked'})).toEqual([]);
        expect(db.shopStats({mode: 'casual'})).toHaveLength(2);
        expect(db.groupStats('perk', {mode: 'casual'})).toEqual([{avgTrophies: 4, key: 'perk24', runs: 1, wins: 0}]);
    });
});

describe('transactions', () => {
    it('undoes everything when the work fails, including transactional work inside it', () => {
        const db = open();

        expect(() => db.transaction(() => {
            db.importMatch(win);
            throw new Error('stop');
        })).toThrow('stop');
        expect(db.countRuns()).toBe(0);

        expect(db.transaction(() => db.importMatch(win))).toBe('inserted');
        expect(db.countRuns()).toBe(1);
    });
});

describe('item names', () => {
    it('remembers the newest name seen for an item', () => {
        const db = open();
        db.rememberItemName('huntersTome', 'Hunters Tome');
        db.rememberItemName('huntersTome', 'Hunter\'s Tome');

        expect(db.itemNames()).toEqual(new Map([['huntersTome', 'Hunter\'s Tome']]));
    });
});

describe('filters', () => {
    // Two recorded runs that differ in every part a filter can ask for.
    const twoRuns = (): {db: Database; other: number; storm: number} => {
        const db = open();
        const storm = db.startRun(startOf({mode: 'casual', packs: ['storm', 'arcane'], perk: 'perk1'}), null);
        db.addEvent(storm, event('offer', 'brewToday', 0));
        db.addFight(storm, fight([fightItem('petalStaff', {damageLog: 100})]));
        db.endRun(storm, endOf({perk: 'perk1'}));
        const other = db.startRun(startOf({packs: ['moon'], perk: 'perk2'}), null);
        db.addEvent(other, event('offer', 'wildfire', 0));
        db.addFight(other, fight([fightItem('sturdyShield', {damageLog: 5})]));
        db.endRun(other, endOf({perk: 'perk2', trophies: 3}));
        return {db, other, storm};
    };

    it('narrows every list to the runs with a perk or a pack', () => {
        const {db, other, storm} = twoRuns();

        for (const filter of [{perk: 'perk1'}, {pack: 'arcane'}, {mode: 'casual', pack: 'storm', perk: 'perk1'}] as const) {
            expect(db.listRuns(filter).map(({run}) => run.id)).toEqual([storm]);
            expect(db.fightStats(filter).map((row) => row.item)).toEqual(['petalStaff']);
            expect(db.shopStats(filter).map((row) => row.item)).toEqual(['brewToday']);
            expect(db.groupStats('perk', filter).map((row) => row.key)).toEqual(['perk1']);
        }
        expect(db.listRuns({pack: 'moon'}).map(({run}) => run.id)).toEqual([other]);
        expect(db.listRuns({pack: 'moon', perk: 'perk1'})).toEqual([]);
        // A pack's own row and the packs it was played with, all from the one matching run.
        expect(db.groupStats('packs', {pack: 'storm'}).map((row) => row.key).sort()).toEqual(['arcane', 'storm']);
    });

    it('narrows to runs that took an encounter, and leaves out runs with none on record', () => {
        const {db} = twoRuns();
        db.importMatch({...win, hash: 'unmatched', lives: 1});
        const [taken] = win.encounters;

        expect(db.listRuns({encounter: taken}).map(({run}) => run.source)).toEqual(['save']);
        expect(db.buildStats({encounter: taken}).length).toBeGreaterThan(0);
        expect(db.listRuns({encounter: 'neverTaken'})).toEqual([]);
    });
});

describe('item rarities', () => {
    it('learns them from what recorded shops had on offer', () => {
        const db = open();
        const runId = db.startRun(startOf(), null);
        const offer = (item: string, rarity: null | string): ShopOffer => ({frozen: false, id: 1, item, name: item, price: 20, rarity, sale: 0});
        const offers = [offer('wildfire', 'Rare'), offer('brewToday', null)];
        db.addSnapshot(runId, {data: {items: [], lives: 10, offers, rolls: 0}, day: 1, gold: 60, phase: 'shop', t: 1});
        db.addSnapshot(runId, {data: {items: [], lives: 10, offers, rolls: 0}, day: 1, gold: 50, phase: 'shop', t: 2});

        expect([...db.itemRarities()]).toEqual([['wildfire', 'Rare']]);
    });
});

describe('deleteRun', () => {
    it('deletes a live run and cascades its events, fights and snapshots', () => {
        const db = open();
        const runId = db.startRun(startOf(), null);
        db.addEvent(runId, event('buy', 'brewToday', -35));
        db.addSnapshot(runId, {data: {items: [], lives: 10, offers: [], rolls: 0}, day: 1, gold: 30, phase: 'shop', t: 1});
        db.endRun(runId, endOf());

        expect(db.deleteRun(runId)).toBe(true);
        expect(db.deleteRun(runId)).toBe(false);
        expect(db.getRun(runId)).toBeUndefined();
        expect(db.runEvents(runId)).toEqual([]);
        expect(db.runGold(runId)).toEqual([]);
    });

    it('prevents a deleted save-file run from being re-imported', () => {
        const db = open();
        expect(db.importMatch(win)).toBe('inserted');
        const [{run}] = db.listRuns({});

        expect(db.deleteRun(run.id)).toBe(true);
        expect(db.countRuns()).toBe(0);
        expect(db.importMatch(win)).toBe('known');
        expect(db.countRuns()).toBe(0);
    });
});
