import {DatabaseSync} from 'node:sqlite';
import {describe, expect, it} from 'vitest';

import {REPAIR_DOUBLE_FALLS, REPAIR_EARLY_STAKES, REPAIR_PURCHASES} from '../../../src/main/storage/db';

// The events of one run, as "type:item:gold", after the repair has run over them.
const repaired = (events: [t: number, type: string, item: null | string, gold: number][]): string[] => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, run_id INTEGER NOT NULL, t INTEGER NOT NULL, day INTEGER NOT NULL, type TEXT NOT NULL, item TEXT, payload TEXT NOT NULL)');
    const insert = db.prepare('INSERT INTO events (run_id, t, day, type, item, payload) VALUES (1, ?, 3, ?, ?, ?)');
    for (const [t, type, item, gold] of events) {
        insert.run(t, type, item, JSON.stringify({gold, name: item, options: [], stars: type === 'upgrade' ? 1 : 0}));
    }
    db.exec(REPAIR_PURCHASES);
    const rows = db.prepare('SELECT type, item, payload FROM events ORDER BY id').all() as unknown as {item: null | string; payload: string; type: string}[];
    db.close();
    return rows.map((row) => `${row.type}:${row.item ?? ''}:${String((JSON.parse(row.payload) as {gold: number}).gold)}`);
};

describe('REPAIR_PURCHASES', () => {
    it('turns an item gained and gold lost in one reading back into a purchase', () => {
        expect(repaired([[100, 'income', null, 55], [200, 'gain', 'brassKnife', 0], [200, 'gold', null, -35]]))
            .toEqual(['income::55', 'buy:brassKnife:-35']);
    });

    it('turns a bought copy that merged at once into a purchase beside its upgrade', () => {
        expect(repaired([[300, 'upgrade', 'hook', 0], [300, 'gold', null, -35]])).toEqual(['upgrade:hook:0', 'buy:hook:-35']);
    });

    it('leaves alone a gain that cost nothing, gold that went elsewhere, and what cannot be paired', () => {
        const untouched: [number, string, null | string, number][] = [
            [100, 'gain', 'huntersTome', 0],
            [200, 'gold', null, -30],
            [300, 'gain', 'bock', 0],
            [300, 'gain', 'wasps', 0],
            [300, 'gold', null, -80],
            [400, 'gain', 'nugget', 0],
            [400, 'gold', null, 24],
            [500, 'buy', 'warbow', -30],
        ];

        expect(repaired(untouched)).toEqual(untouched.map(([, type, item, gold]) => `${type}:${item ?? ''}:${String(gold)}`));
    });

    it('carries no marker of the repair into the stored event', () => {
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, run_id INTEGER NOT NULL, t INTEGER NOT NULL, day INTEGER NOT NULL, type TEXT NOT NULL, item TEXT, payload TEXT NOT NULL)');
        db.exec('INSERT INTO events (run_id, t, day, type, item, payload) VALUES (1, 200, 3, \'gain\', \'brassKnife\', \'{"gold":0,"name":"Brass Knife","options":[],"stars":0}\'), (1, 200, 3, \'gold\', NULL, \'{"gold":-35,"name":null,"options":[],"stars":0}\')');
        db.exec(REPAIR_PURCHASES);
        const [row] = db.prepare('SELECT payload FROM events').all() as unknown as {payload: string}[];
        db.close();

        expect(JSON.parse(row.payload)).toEqual({gold: -35, name: 'Brass Knife', options: [], stars: 0});
    });
});

interface StoredFight {
    day    : number;
    enemy  : number;
    // Lives in the first reading of the day after, or null when the run has none.
    livesAfter: null | number;
    player : number;
    result : string;
}

// The results of one run's fights after the repair has run over them. The run began with
// ten lives; each fight is stored with the lives held as it began.
const resultsAfterRepair = (trophies: number, fights: StoredFight[], complete = 1): string[] => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
        CREATE TABLE runs (id INTEGER PRIMARY KEY, complete INTEGER NOT NULL, trophies INTEGER);
        CREATE TABLE fights (id INTEGER PRIMARY KEY, run_id INTEGER NOT NULL, day INTEGER NOT NULL, started_at INTEGER NOT NULL, result TEXT NOT NULL, player_hp_end INTEGER, enemy_hp_end INTEGER);
        CREATE TABLE snapshots (id INTEGER PRIMARY KEY, run_id INTEGER NOT NULL, t INTEGER NOT NULL, day INTEGER NOT NULL, data TEXT NOT NULL);
    `);
    db.prepare('INSERT INTO runs (id, complete, trophies) VALUES (1, ?, ?)').run(complete, trophies);
    const addFight = db.prepare('INSERT INTO fights (run_id, day, started_at, result, player_hp_end, enemy_hp_end) VALUES (1, ?, ?, ?, ?, ?)');
    const addSnapshot = db.prepare('INSERT INTO snapshots (run_id, t, day, data) VALUES (1, ?, ?, ?)');
    let lives = 10;
    for (const fight of fights) {
        addSnapshot.run(fight.day * 1000, fight.day, JSON.stringify({lives}));
        addFight.run(fight.day, fight.day * 1000, fight.result, fight.player, fight.enemy);
        lives = fight.livesAfter ?? lives;
        if (fight.livesAfter !== null) {
            addSnapshot.run(fight.day * 1000 + 900, fight.day + 1, JSON.stringify({lives}));
        }
    }
    db.exec(REPAIR_DOUBLE_FALLS);
    const rows = db.prepare('SELECT result FROM fights ORDER BY id').all() as unknown as {result: string}[];
    db.close();
    return rows.map((row) => row.result);
};

describe('REPAIR_DOUBLE_FALLS', () => {
    const won: StoredFight = {day: 1, enemy: -30, livesAfter: 10, player: 240, result: 'win'};
    const lost: StoredFight = {day: 2, enemy: 310, livesAfter: 9, player: -12, result: 'loss'};
    // Run 29, day 3: both sides fell, no life was lost, and the run has a trophy more than wins.
    const misread: StoredFight = {day: 3, enemy: -87, livesAfter: 9, player: -20, result: 'loss'};

    it('turns a loss in which both sides fell, no life was lost and a trophy came into a win', () => {
        expect(resultsAfterRepair(2, [won, lost, misread])).toEqual(['win', 'loss', 'win']);
    });

    it('leaves it alone when the run has no trophy that the wins do not account for', () => {
        expect(resultsAfterRepair(1, [won, lost, misread])).toEqual(['win', 'loss', 'loss']);
    });

    it('leaves it alone when a life was lost, or the opponent was still standing', () => {
        expect(resultsAfterRepair(2, [won, lost, {...misread, livesAfter: 8}])).toEqual(['win', 'loss', 'loss']);
        expect(resultsAfterRepair(2, [won, lost, {...misread, enemy: 5}])).toEqual(['win', 'loss', 'loss']);
    });

    it('leaves it alone when what came after was not seen', () => {
        expect(resultsAfterRepair(2, [won, lost, {...misread, livesAfter: null}])).toEqual(['win', 'loss', 'loss']);
    });

    it('leaves a run alone that is unfinished or has a day with no fight on record', () => {
        expect(resultsAfterRepair(2, [won, lost, misread], 0)).toEqual(['win', 'loss', 'loss']);
        expect(resultsAfterRepair(2, [won, misread])).toEqual(['win', 'loss']);
    });

    it('repairs every such fight of a run only when the trophies account for all of them', () => {
        const second = {...misread, day: 4};

        expect(resultsAfterRepair(3, [won, lost, misread, second])).toEqual(['win', 'loss', 'win', 'win']);
        expect(resultsAfterRepair(2, [won, lost, misread, second])).toEqual(['win', 'loss', 'loss', 'loss']);
    });
});

// The rating each run began on, after the repair, given what each began and ended on.
const startsAfterRepair = (runs: [mode: string, before: number, after: number][]): number[] => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE runs (id INTEGER PRIMARY KEY, mode TEXT, source TEXT, started_at INTEGER, ended_at INTEGER, rating_before INTEGER, rating_after INTEGER)');
    const insert = db.prepare('INSERT INTO runs (mode, source, started_at, ended_at, rating_before, rating_after) VALUES (?, \'live\', ?, ?, ?, ?)');
    for (const [index, [mode, before, after]] of runs.entries()) {
        insert.run(mode, index * 1000, index * 1000 + 900, before, after);
    }
    db.exec(REPAIR_EARLY_STAKES);
    const rows = db.prepare('SELECT rating_before FROM runs ORDER BY id').all() as unknown as {rating_before: number}[];
    db.close();
    return rows.map((row) => row.rating_before);
};

describe('REPAIR_EARLY_STAKES', () => {
    it('takes the stake back off a ranked run that reads exactly that much above the run before it', () => {
        expect(startsAfterRepair([['ranked', 6710, 6695], ['ranked', 6795, 6673], ['ranked', 6673, 6690]])).toEqual([6710, 6695, 6673]);
    });

    it('leaves alone a first run, a run that follows on, any other gap and a run that is not ranked', () => {
        expect(startsAfterRepair([['ranked', 6795, 6673], ['ranked', 6673, 6690], ['ranked', 6700, 6710], ['casual', 6810, 6810]])).toEqual([6795, 6673, 6700, 6810]);
    });
});
