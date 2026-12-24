import {DatabaseSync} from 'node:sqlite';
import {describe, expect, it} from 'vitest';

import {REPAIR_PURCHASES} from './db';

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
