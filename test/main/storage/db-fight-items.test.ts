import {describe, expect, it} from 'vitest';

import type {FightItem, FightRecord} from '../../../src/shared/live';

import {openDatabase} from '../../../src/main/storage/db';

const item = (overrides: Partial<FightItem> = {}): FightItem => ({
    before  : {damage: 40},
    counters: {damageLog: 300},
    id      : 1,
    item    : 'nightfall',
    name    : 'Nightfall',
    slot    : 1,
    stars   : 0,
    stats   : {damage: 185},
    team    : 1,
    ...overrides,
});

const fight = (items: FightItem[]): FightRecord => ({
    day             : 2,
    durationMs      : 20_000,
    enemyHpEnd      : 0,
    enemyMaxHp      : 600,
    enemyName       : 'Opponent',
    fatigue         : 0,
    items,
    playerHpEnd     : 300,
    playerMaxHp     : 500,
    result          : 'win',
    startedAt       : 5000,
    totalDamage     : 600,
    totalDamageEnemy: 200,
});

describe('fight items', () => {
    it('keeps what an item held on to apart from what it had for the fight', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'casual', packs: [], perk: null, rating: null, startedAt: 0, trophies: 0}, null);
        db.addFight(runId, fight([item({beforeLasting: {damage: 40}, lasting: {damage: 65}}), item({id: 2, item: 'boneClub', name: 'Bone Club'})]));

        const [stored] = db.runFights(runId);
        expect(stored.items[0]).toMatchObject({before: {damage: 40}, beforeLasting: {damage: 40}, lasting: {damage: 65}, stats: {damage: 185}});
        // A fight recorded before lasting values were kept has none to give back.
        expect(stored.items[1].beforeLasting).toBeUndefined();
        expect(stored.items[1].lasting).toBeUndefined();
        db.close();
    });

    it('keeps the types an item was given', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'casual', packs: [], perk: null, rating: null, startedAt: 0, trophies: 0}, null);
        db.addFight(runId, fight([item({addedTypes: ['elven', 'frosty']}), item({id: 2})]));

        const [stored] = db.runFights(runId);
        expect(stored.items[0].addedTypes).toEqual(['elven', 'frosty']);
        expect(stored.items[1]).not.toHaveProperty('addedTypes');
        db.close();
    });

    it('keeps how long a fight ran on its own clock, when that was recorded', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'casual', packs: [], perk: null, rating: null, startedAt: 0, trophies: 0}, null);
        db.addFight(runId, {...fight([item()]), fightMs: 40_000});
        db.addFight(runId, fight([item()]));

        const [timed, untimed] = db.runFights(runId);
        expect(timed.fightMs).toBe(40_000);
        expect(untimed).not.toHaveProperty('fightMs');
        db.close();
    });

    it('keeps cumulative combat damage checkpoints for average DPS graphs, when recorded', () => {
        const db = openDatabase(':memory:');
        const runId = db.startRun({day: 1, mode: 'casual', packs: [], perk: null, rating: null, startedAt: 0, trophies: 0}, null);
        const pace = [{dealt: 100, enemyHp: 500, ms: 2000, playerHp: 450, taken: 50}, {dealt: 600, enemyHp: 0, ms: 10_000, playerHp: 300, taken: 200}];
        db.addFight(runId, {...fight([item()]), pace});
        db.addFight(runId, fight([item()]));

        const [withPace, withoutPace] = db.runFights(runId);
        expect(withPace.pace).toEqual(pace);
        expect(withoutPace).not.toHaveProperty('pace');
        db.close();
    });
});
