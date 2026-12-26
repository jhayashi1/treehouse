import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {describe, expect, it} from 'vitest';

import type {RunStart} from '../../../src/main/recorder/reduce';
import type {FightRecord, Opponent} from '../../../src/shared/live';

import {openDatabase} from '../../../src/main/storage/db';

// An invented opponent, in the shape the reader gives.
const opponent: Opponent = {
    day        : 4,
    dps        : {3: 30.5, final: 44.5},
    encounters : [{day: 3, key: 'restoration'}, {day: 4, key: 'cash'}],
    gold       : 4,
    income     : 65,
    items      : [{item: 'hook', price: 35, rotation: 0, slot: 9, stars: 1, stats: {cooldown: 2.9, crit: 60, damage: 15}}],
    level      : 3,
    lives      : 6,
    luck       : 1,
    maxHp      : 1300,
    name       : 'Mossbeard',
    perk       : 'perk22',
    rating     : 6400,
    shockDamage: 20,
    slots      : [{key: 'time', slot: 12}],
    trophies   : 2,
};

const fight = (overrides: Partial<FightRecord> = {}): FightRecord => ({
    day             : 4,
    durationMs      : 20_000,
    enemyHpEnd      : 0,
    enemyMaxHp      : 1300,
    enemyName       : 'Mossbeard',
    fatigue         : 0,
    items           : [],
    playerHpEnd     : 300,
    playerMaxHp     : 500,
    result          : 'win',
    startedAt       : 5000,
    totalDamage     : 1300,
    totalDamageEnemy: 200,
    ...overrides,
});

const start: RunStart = {day: 1, mode: 'casual', packs: [], perk: null, rating: null, startedAt: 0, trophies: 0};

describe('a fight\'s opponent', () => {
    it('comes back as it was stored, and a fight without one has none', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun(start, null);
        db.addFight(runId, fight({opponent}));
        db.addFight(runId, fight({day: 5}));

        const [withOpponent, without] = db.runFights(runId);
        expect(withOpponent.opponent).toEqual(opponent);
        expect(without).not.toHaveProperty('opponent');
        db.close();
    });

    it('is stored without anything that does not belong to an opponent', () => {
        const folder = mkdtempSync(join(tmpdir(), 'treehouse-opponent-'));
        const file = join(folder, 'runs.db');
        const db = openDatabase(file);
        const runId = db.startRun(start, null);
        // What a careless caller could hand over: the game's record spread into the opponent.
        const careless = {...opponent, items: [{...opponent.items[0], steamId: '11111111111111111'}], steamId: '11111111111111111'};
        db.addFight(runId, fight({opponent: careless}));
        expect(db.runFights(runId)[0].opponent).toEqual(opponent);
        db.close();

        const raw = new DatabaseSync(file);
        const row = raw.prepare('SELECT opponent FROM fights').get() as {opponent: string};
        raw.close();
        rmSync(folder, {force: true, recursive: true});
        expect(JSON.parse(row.opponent)).toEqual(opponent);
        expect(row.opponent).not.toMatch(/steam|11111111111111111/i);
    });

    it('is read back field by field, whatever the stored text holds', () => {
        const folder = mkdtempSync(join(tmpdir(), 'treehouse-opponent-'));
        const file = join(folder, 'runs.db');
        const db = openDatabase(file);
        const runId = db.startRun(start, null);
        db.addFight(runId, fight());
        db.addFight(runId, fight({day: 5}));
        db.close();

        const raw = new DatabaseSync(file);
        raw.prepare('UPDATE fights SET opponent = ? WHERE day = 4').run(JSON.stringify({...opponent, level: 'high', steamId: '11111111111111111'}));
        raw.prepare('UPDATE fights SET opponent = ? WHERE day = 5').run('"not an opponent"');
        raw.close();

        const reopened = openDatabase(file);
        const [changed, broken] = reopened.runFights(runId);
        reopened.close();
        rmSync(folder, {force: true, recursive: true});
        expect(changed.opponent).toEqual({...opponent, level: null});
        expect(broken).not.toHaveProperty('opponent');
    });
});
