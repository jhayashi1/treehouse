import {describe, expect, it} from 'vitest';

import type {LiveItem, Sample, ShopOffer} from '../../../src/shared/live';

import {createRecorder} from '../../../src/main/recorder/index';
import {parseMatch} from '../../../src/main/save/decode';
import {openDatabase} from '../../../src/main/storage/db';
import fixtures from '../save/fixtures/matches.json';

const win = parseMatch(fixtures.win, false);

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
    stats   : {},
    team    : 1,
};

const brew: LiveItem = {...staff, id: 200, item: 'brewToday', name: 'Brew Today', slot: 2};

const brewOffer: ShopOffer = {frozen: false, id: 2, item: 'brewToday', name: 'Brew Today', price: 35, rarity: 'Common', sale: 0};

describe('recorder', () => {
    it('writes a whole run to the database and joins it to the game\'s own record', () => {
        const db = openDatabase(':memory:');
        const names = new Map<string, string>();
        const recorder = createRecorder(db, names);
        const now = Date.now();
        const push = (offset: number, overrides: Partial<Sample>): boolean => recorder
            .push({...base, t: now + offset, ...overrides}, '0.6.5.2');

        expect(push(0, {inRun: false, phase: 'menu'})).toBe(false);
        expect(recorder.runId()).toBeNull();

        expect(push(300, {items: [staff], offers: [brewOffer]})).toBe(true);
        const runId = recorder.runId();
        expect(runId).not.toBeNull();

        push(600, {gold: 30, items: [staff, brew]});
        push(1000, {
            enemy           : {hp: 400, maxHp: 658},
            enemyName       : 'Bocary',
            fatigue         : 0,
            gold            : 30,
            items           : [{...staff, counters: {damageLog: 258, triggersLog: 7}}, brew],
            phase           : 'combat',
            totalDamage     : 258,
            totalDamageEnemy: 40,
        });
        expect(push(9000, {gold: 30, items: [staff, brew], phase: 'between', trophies: 1})).toBe(true);

        expect(recorder.recentEvents().map((event) => event.type)).toEqual(['buy']);

        // The last fight is won, the end screen shows, and the game writes its record.
        push(20_000, {
            day      : win.day,
            endScreen: true,
            gold     : 30,
            items    : [staff, brew],
            lastMatch: fixtures.win,
            lives    : win.lives,
            phase    : 'end',
            trophies : win.trophies,
        });
        expect(recorder.runId()).toBe(runId);
        expect(db.countRuns()).toBe(1);

        const stored = db.getRun(runId ?? 0);
        expect(stored?.run).toMatchObject({
            complete     : 1,
            game_version : '0.6.5.2',
            gold_spent   : 35,
            mode         : 'ranked',
            rating_before: 6621,
            save_hash    : win.hash,
            source       : 'both',
            trophies     : win.trophies,
        });
        expect(stored?.items).toHaveLength(win.items.length);
        expect(db.runEvents(runId ?? 0).map((event) => event.type)).toEqual(['offer', 'buy']);
        expect(db.runFights(runId ?? 0)).toMatchObject([{enemyName: 'Bocary', result: 'win', totalDamage: 258}]);
        expect(names.get('brewToday')).toBe('Brew Today');
        expect(db.itemNames().get('petalStaff')).toBe('Petal Staff');

        // Staying on the end screen, then leaving it, adds nothing and clears runId.
        push(21_000, {day: win.day, endScreen: true, lastMatch: fixtures.win, phase: 'end', trophies: win.trophies});
        push(22_000, {inRun: false, lastMatch: fixtures.win, phase: 'menu'});
        expect(recorder.runId()).toBeNull();
        expect(db.countRuns()).toBe(1);
    });

    it('stores an encounter and shows it in the feed', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        const bishop = {id: 720, key: 'chooseBishop', name: 'Bishop', skills: ['Benediction', 'Ascendence']};
        const skills = [
            {id: 730, key: 'benediction', name: 'Benediction', text: null},
            {id: 731, key: 'ascendence', name: 'Ascendence', text: null},
        ];

        recorder.push({...base, phase: 'between'}, null);
        recorder.push({...base, encounter: {characters: [bishop], skills: []}, phase: 'between', t: 1000}, null);
        recorder.push({...base, encounter: {characters: [], skills}, phase: 'between', t: 2000}, null);
        recorder.push({...base, phase: 'between', t: 3000}, null);

        const expected = {
            name   : 'Bishop',
            options: [{key: 'benediction', name: 'Benediction', picked: false, text: null}, {key: 'ascendence', name: 'Ascendence', picked: false, text: null}],
            type   : 'encounter',
        };
        expect(recorder.recentEvents()).toMatchObject([expected]);
        expect(db.runEvents(recorder.runId() ?? 0)).toMatchObject([expected]);
    });

    it('stores an encounter whose skills were never read', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        const priest = {id: 720, key: 'choosePriest', name: 'Priest', skills: ['Healing Touch', 'Blessing']};

        recorder.push({...base, phase: 'between'}, null);
        recorder.push({...base, encounter: {characters: [priest], skills: []}, phase: 'between', t: 1000}, null);
        recorder.push({...base, phase: 'between', t: 3000}, null);
        recorder.push({...base, phase: 'between', t: 5200}, null);

        const expected = {
            name   : 'Priest',
            options: [{key: 'healingTouch', name: 'healingTouch', picked: false, text: null}, {key: 'restoration', name: 'restoration', picked: false, text: null}],
            type   : 'encounter',
        };
        expect(db.runEvents(recorder.runId() ?? 0)).toMatchObject([expected]);
        expect(recorder.recentEvents()).toMatchObject([expected]);
    });

    it('ignores a match record that cannot be decoded', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());

        expect(recorder.push({...base, inRun: false, lastMatch: 'not a record', phase: 'menu'}, null)).toBe(false);
        expect(db.countRuns()).toBe(0);
    });

    it('stores the rating a ranked run began on when the stake comes off after its first reading', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());

        recorder.push({...base, day: 1, mode: 'ranked', rating: 6695, t: 0}, null);
        const id = recorder.runId() ?? 0;
        expect(db.getRun(id)?.run.rating_before).toBe(6795);

        expect(recorder.push({...base, day: 1, mode: 'ranked', rating: 6595, t: 1000}, null)).toBe(true);
        expect(db.getRun(id)?.run.rating_before).toBe(6695);

        // Picked up again by a restarted app, it is the same run.
        const restarted = createRecorder(db, new Map());
        restarted.push({...base, day: 2, mode: 'ranked', rating: 6595, t: 2000}, null);
        expect(restarted.runId()).toBe(id);
        expect(db.countRuns()).toBe(1);
    });

    it('records endless days against the run they follow, which stays as it was decided', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        const now = Date.now();
        const push = (offset: number, overrides: Partial<Sample>): boolean => recorder.push({...base, t: now + offset, ...overrides}, null);
        const on = (day: number, more: Partial<Sample>): Partial<Sample> => ({day, endScreen: true, gold: 126, items: [staff], phase: 'end', trophies: 10, ...more});

        push(0, {day: 13, gold: 61, items: [staff], trophies: 9});
        const id = recorder.runId() ?? 0;
        push(1000, on(13, {gold: 61, rating: 6555}));
        const asDecided = db.getRun(id)?.run;
        expect(asDecided).toMatchObject({complete: 1, endless_from: null, final_day: 13, rating_after: 6555, trophies: 10});

        push(2000, on(14, {gold: 161, offers: [brewOffer], phase: 'shop'}));
        push(3000, on(14, {items: [staff, brew], phase: 'shop'}));
        push(4000, on(15, {gold: 400, rating: 6400, trophies: 11}));
        expect(recorder.runId()).toBe(id);
        expect(db.getRun(id)?.run).toEqual({...asDecided, endless_from: 14});
        expect(db.runEvents(id).filter((event) => event.day === 14).map((event) => event.type)).toEqual(['offer', 'income', 'buy']);

        // A restarted app finds the run that is being played on, and no other.
        const restarted = createRecorder(db, new Map());
        restarted.push({...base, ...on(15, {gold: 400}), t: now + 5000}, null);
        restarted.push({...base, ...on(16, {gold: 500, offers: [brewOffer], phase: 'shop'}), t: now + 6000}, null);
        expect(restarted.runId()).toBe(id);
        expect(db.getRun(id)?.run.endless_from).toBe(14);

        push(7000, {inRun: false, phase: 'menu'});
        push(11_000, {inRun: false, phase: 'menu'});
        push(12_000, {inRun: false, phase: 'menu'});
        expect(recorder.runId()).toBeNull();
        expect(db.countRuns()).toBe(1);
    });

    it('records no endless play it cannot put to the last run on record', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        const on = (day: number, more: Partial<Sample>): Sample => ({...base, day, endScreen: true, phase: 'end', t: Date.now(), trophies: 10, ...more});

        recorder.push({...base, day: 13, packs: ['flame'], t: Date.now() - 2000, trophies: 9}, null);
        recorder.push(on(13, {packs: ['flame'], t: Date.now() - 1000}), null);

        const restarted = createRecorder(db, new Map());
        restarted.push(on(15, {}), null);
        expect(restarted.push(on(16, {offers: [brewOffer], phase: 'shop'}), null)).toBe(false);
        expect(restarted.runId()).toBeNull();
        expect(db.listRuns({}).map(({run}) => run.endless_from)).toEqual([null]);
    });

    it('records average enemy rating and updates rating_after when the end screen finishes scoring', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());

        recorder.push({...base, day: 1, rating: 6545, t: 0, totalEnemyRating: 7000}, null);
        const id = recorder.runId();
        expect(id).not.toBeNull();

        // First end-screen frame still has the old rating; a second later the server updates it.
        recorder.push({...base, day: 11, endScreen: true, lives: 0, phase: 'end', rating: 6545, t: 1000, totalEnemyRating: 81_092, trophies: 5}, null);
        expect(recorder.runId()).toBe(id);
        expect(recorder.push({...base, day: 11, endScreen: true, lives: 0, phase: 'end', rating: 6523, t: 2000, totalEnemyRating: 81_092, trophies: 5}, null)).toBe(true);
        expect(db.getRun(id ?? 0)?.run).toMatchObject({avg_enemy_rating: 7372, rating_after: 6523, rating_before: 6645});

        // Leaving the end screen clears runId.
        recorder.push({...base, inRun: false, phase: 'menu', t: 3000}, null);
        expect(recorder.runId()).toBeNull();
    });

    it('records a conceded run as complete and conceded when leaving after obj_concede', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());

        recorder.push({...base, day: 2, lives: 9, rating: 6465, t: 0, trophies: 0}, null);
        const id = recorder.runId();
        recorder.push({...base, conceding: true, day: 2, lives: 9, rating: 6465, t: 1000, trophies: 0}, null);
        recorder.push({...base, inRun: false, phase: 'menu', rating: 6440, t: 2000}, null);
        recorder.push({...base, inRun: false, phase: 'menu', rating: 6440, t: 6000}, null);

        expect(db.getRun(id ?? 0)?.run).toMatchObject({complete: 1, conceded: 1, lives: 9, rating_after: 6440, rating_before: 6565, trophies: 0});
    });

    it('stores max health gained with its amount and what it came from', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        recorder.push({...base, items: [staff], level: 1, maxHp: 500, t: 0}, null);
        recorder.push({...base, gold: 3, items: [staff], level: 2, maxHp: 658, t: 500}, null);

        expect(db.runEvents(recorder.runId() ?? 0).filter((event) => event.type === 'health')).toMatchObject([{health: 158, name: 'level 2'}]);
        // An event that is not about health carries no health figure.
        expect(db.runEvents(recorder.runId() ?? 0).find((event) => event.type === 'level')).not.toHaveProperty('health');
    });

    it('puts a stored result right when a life is lost after the bars had spoken for it', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        const fighting = {enemy: {hp: -87, maxHp: 658}, enemyName: 'Bocary', items: [staff], phase: 'combat' as const, player: {hp: -20, maxHp: 500}};

        recorder.push({...base, items: [staff], t: 0}, null);
        recorder.push({...base, ...fighting, t: 1000}, null);
        recorder.push({...base, items: [staff], phase: 'between', t: 2000}, null);
        recorder.push({...base, items: [staff], phase: 'between', t: 18_000}, null);
        const runId = recorder.runId() ?? 0;
        expect(db.runFights(runId).map((fight) => fight.result)).toEqual(['win']);

        expect(recorder.push({...base, items: [staff], lives: 9, phase: 'between', t: 25_000}, null)).toBe(true);
        expect(db.runFights(runId).map((fight) => fight.result)).toEqual(['loss']);
    });

    it('carries a run on when the app is restarted in the middle of it', () => {
        const db = openDatabase(':memory:');
        const first = createRecorder(db, new Map());
        first.push({...base, day: 3, items: [staff], offers: [brewOffer], t: 0}, null);
        first.push({...base, day: 3, gold: 30, items: [staff, brew], t: 500}, null);
        const runId = first.runId();
        const offersLogged = (): number => db.runEvents(runId ?? 0).filter((event) => event.type === 'offer').length;
        expect(offersLogged()).toBe(1);

        // A new recorder, as after a restart, meets the same shop a moment later.
        const second = createRecorder(db, new Map());
        second.push({...base, day: 3, gold: 30, items: [staff, brew], offers: [brewOffer], t: 60_000}, null);

        expect(second.runId()).toBe(runId);
        expect(db.countRuns()).toBe(1);
        expect(second.recentEvents().map((event) => event.type)).toEqual(['buy']);
        // The shelf it finds was already logged, and what is offered next still counts.
        expect(offersLogged()).toBe(1);
        second.push({...base, day: 3, gold: 30, items: [staff, brew], offers: [brewOffer, {...brewOffer, id: 9, item: 'moonKnife', name: 'Moon Knife'}], t: 60_500}, null);
        expect(offersLogged()).toBe(2);
    });

    it('opens a run of its own for one begun after another was left on its first day', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());

        recorder.push({...base, items: [staff], t: 0}, null);
        const left = recorder.runId();
        // Back to the menu, and long enough for the run to count as left.
        recorder.push({...base, inRun: false, phase: 'menu', t: 1000}, null);
        recorder.push({...base, inRun: false, phase: 'menu', t: 5000}, null);
        recorder.push({...base, inRun: false, phase: 'menu', t: 6000}, null);
        expect(recorder.runId()).toBeNull();

        recorder.push({...base, packs: ['storm', 'flame'], rating: 6421, t: 9000}, null);

        expect(recorder.runId()).not.toBe(left);
        expect(db.countRuns()).toBe(2);
        expect(db.getRun(left ?? 0)?.run).toMatchObject({complete: 0, packs: '["moon","witch"]', rating_before: 6621});
        expect(db.getRun(recorder.runId() ?? 0)?.run).toMatchObject({packs: '["storm","flame"]', rating_before: 6521});
    });

    it('switches to a fresh runId and clears recentEvents when starting a new run straight from the end screen', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());

        recorder.push({...base, day: 1, items: [staff], offers: [brewOffer], t: 0}, null);
        const firstId = recorder.runId();
        expect(firstId).not.toBeNull();
        recorder.push({...base, day: 1, gold: 30, items: [staff, brew], t: 500}, null);
        expect(recorder.recentEvents().map((event) => event.type)).toEqual(['buy']);

        // Run finishes on day 10 with 10 trophies.
        recorder.push({...base, day: 10, endScreen: true, lives: 4, phase: 'end', t: 1000, trophies: 10}, null);
        expect(recorder.runId()).toBe(firstId);

        // Next run begins directly on day 1 without a menu frame in between.
        expect(recorder.push({...base, day: 1, endScreen: false, gold: 50, items: [], lives: 10, phase: 'shop', t: 2000, trophies: 0}, null)).toBe(true);
        const secondId = recorder.runId();
        expect(secondId).not.toBeNull();
        expect(secondId).not.toBe(firstId);
        expect(recorder.recentEvents()).toEqual([]);
        expect(db.countRuns()).toBe(2);
    });

    it('keeps the player\'s standing in each snapshot, and reads an older one without it', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        recorder.push({...base, items: [staff], t: 0}, null);
        recorder.push({...base, gold: 55, income: 50, items: [staff], level: 2, luck: 3, maxHp: 560, t: 500, xp: 4, xpMax: 60}, null);
        const runId = recorder.runId() ?? 0;

        expect(db.runSnapshots(runId).map(({data, gold}) => ({...data, gold}))).toEqual([
            {gold: 65, income: 45, items: [{id: 100, item: 'petalStaff', slot: 1, stars: 0}], level: 1, lives: 10, luck: 0, maxHp: 500, offers: [], rolls: 0, trophies: 0, xp: 0, xpMax: 52},
            {gold: 55, income: 50, items: [{id: 100, item: 'petalStaff', slot: 1, stars: 0}], level: 2, lives: 10, luck: 3, maxHp: 560, offers: [], rolls: 0, trophies: 0, xp: 4, xpMax: 60},
        ]);

        // As stored before the standing was kept.
        db.addSnapshot(runId, {data: {items: [], lives: 9, offers: [], rolls: 1}, day: 2, gold: 40, phase: 'shop', t: 900});
        const older = db.runSnapshots(runId).at(-1);
        expect(older).toEqual({data: {items: [], lives: 9, offers: [], rolls: 1}, day: 2, gold: 40, phase: 'shop', t: 900});
        expect(older?.data.level).toBeUndefined();
        expect(older?.data.trophies).toBeUndefined();
    });

    it('marks where its record of a run begins, breaks off and carries on', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        const menu = (t: number): Sample => ({...base, inRun: false, phase: 'menu', t});

        // Met on day 3, left for the menu on day 4, and found again on day 6.
        recorder.push({...base, day: 3, items: [staff], t: 1000}, null);
        const runId = recorder.runId() ?? 0;
        recorder.push({...base, day: 4, gold: 110, items: [staff], t: 2000}, null);
        recorder.push(menu(3000), null);
        recorder.push(menu(7000), null);
        recorder.push({...base, day: 6, gold: 200, items: [staff], t: 60_000}, null);
        expect(recorder.runId()).toBe(runId);

        // A restarted app leaves no mark as it goes, and says what was last on record as it returns.
        const restarted = createRecorder(db, new Map());
        restarted.push({...base, day: 8, gold: 300, items: [staff], t: 90_000}, null);
        expect(restarted.runId()).toBe(runId);

        expect(db.runMarks(runId)).toEqual([
            {day: 3, kind: 'attached', sinceDay: null, sinceT: null, t: 1000},
            {day: 4, kind: 'left', sinceDay: null, sinceT: null, t: 3000},
            {day: 6, kind: 'rejoined', sinceDay: 4, sinceT: 2000, t: 60_000},
            {day: 8, kind: 'rejoined', sinceDay: 6, sinceT: 60_000, t: 90_000},
        ]);

        // A run played to its end is not left: its end is on the run itself.
        restarted.push({...base, day: 9, endScreen: true, items: [staff], phase: 'end', t: 95_000, trophies: 10}, null);
        expect(db.getRun(runId)?.run.complete).toBe(1);
        expect(db.runMarks(runId)).toHaveLength(4);

        db.deleteRun(runId);
        expect(db.runMarks(runId)).toEqual([]);
    });

    it('marks endless play picked up after a restart, and the leaving of it', () => {
        const db = openDatabase(':memory:');
        const recorder = createRecorder(db, new Map());
        const on = (day: number, t: number, more: Partial<Sample>): Sample => ({...base, day, endScreen: true, items: [staff], phase: 'end', t, trophies: 10, ...more});
        const now = Date.now();

        recorder.push({...base, day: 13, items: [staff], t: now, trophies: 9}, null);
        const runId = recorder.runId() ?? 0;
        recorder.push(on(13, now + 1000, {}), null);
        // Played on with the app open: one unbroken record.
        recorder.push(on(14, now + 2000, {offers: [brewOffer], phase: 'shop'}), null);
        expect(db.runMarks(runId).map((mark) => mark.kind)).toEqual(['attached']);

        const restarted = createRecorder(db, new Map());
        restarted.push(on(15, now + 5000, {}), null);
        restarted.push(on(16, now + 6000, {offers: [brewOffer], phase: 'shop'}), null);
        restarted.push({...base, inRun: false, phase: 'menu', t: now + 7000}, null);
        restarted.push({...base, inRun: false, phase: 'menu', t: now + 11_000}, null);

        expect(db.runMarks(runId).map(({day, kind, t}) => ({day, kind, t: t - now}))).toEqual([
            {day: 13, kind: 'attached', t: 0},
            {day: 16, kind: 'rejoined', t: 6000},
            {day: 16, kind: 'left', t: 7000},
        ]);
    });
});
