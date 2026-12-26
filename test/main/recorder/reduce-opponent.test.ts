import {describe, expect, it} from 'vitest';

import type {FightRecord, LiveItem, Opponent, Sample} from '../../../src/shared/live';

import {initialState, reduce} from '../../../src/main/recorder/reduce';

const base: Sample = {
    conceding       : false,
    day             : 4,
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
    level           : 3,
    lives           : 10,
    luck            : 0,
    maxHp           : 500,
    mode            : 'casual',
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
    trophies        : 1,
    xp              : 12,
    xpMax           : 52,
};

const item = (id: number, key: string, overrides: Partial<LiveItem> = {}): LiveItem => ({
    base    : {},
    buffs   : [],
    counters: {},
    id,
    item    : key,
    name    : key,
    price   : 35,
    rarity  : 'Common',
    slot    : 1,
    stars   : 0,
    stats   : {},
    team    : 1,
    ...overrides,
});

// An invented opponent. Their Hook had 60 crit before the combat.
const opponent: Opponent = {
    day       : 4,
    dps       : {},
    encounters: [{day: 3, key: 'restoration'}],
    gold      : 4,
    income    : 65,
    items     : [
        {item: 'hook', price: 35, rotation: 0, slot: 9, stars: 0, stats: {cooldown: 2.9, crit: 60, damage: 15}},
        {item: 'spyglass', price: 30, rotation: 0, slot: 10, stars: 0, stats: {cooldown: 7, crit: 0, damage: 0}},
    ],
    level      : 3,
    lives      : 6,
    luck       : 1,
    maxHp      : 1300,
    name       : 'Mossbeard',
    perk       : 'perk22',
    rating     : 6400,
    shockDamage: 20,
    slots      : [],
    trophies   : 2,
};

const staff = item(100, 'petalStaff', {slot: 3, stats: {cooldown: 4, crit: 0, damage: 12}});
// The Hook as first read in the combat: a Spyglass beside it has already given it 15 crit.
const hook = item(900, 'hook', {lasting: {cooldown: 2.9, crit: 75, damage: 15, haste: 0}, slot: 9, stats: {cooldown: 2.9, crit: 75, damage: 15, haste: 0}, team: 2});

const fighting = (t: number, more: Partial<Sample> = {}): Partial<Sample> => ({
    enemy    : {hp: 900, maxHp: 1300},
    enemyName: 'Mossbeard',
    items    : [staff, hook],
    phase    : 'combat',
    t,
    ...more,
});

const fights = (samples: Partial<Sample>[]): FightRecord[] => {
    let state = initialState;
    const records: FightRecord[] = [];
    for (const overrides of samples) {
        const reduced = reduce(state, {...base, ...overrides});
        state = reduced.state;
        records.push(...reduced.actions.flatMap((action) => (action.kind === 'fight' ? [action.fight] : [])));
    }
    return records;
};

describe('the opponent of a fight', () => {
    it('is kept with the fight, through readings that no longer carry it', () => {
        const [fight] = fights([
            {items: [staff]},
            // The first reading of a fight can come before the opponent stands on screen.
            fighting(1000, {enemyName: null, items: [staff]}),
            fighting(1300, {opponent}),
            fighting(9000, {opponent: null}),
            fighting(15_000),
            {items: [staff, hook], phase: 'between', t: 15_300},
            {items: [staff], phase: 'between', t: 17_000, trophies: 2},
        ]);

        expect(fight.result).toBe('win');
        expect(fight.opponent).toEqual(opponent);
    });

    it('is missing from a fight that no reading gave one for, and is not handed on to the next', () => {
        const [first, second] = fights([
            {items: [staff]},
            fighting(1000, {opponent}),
            {items: [staff], phase: 'between', t: 9000, trophies: 2},
            {day: 5, items: [staff], t: 12_000, trophies: 2},
            fighting(20_000, {day: 5, trophies: 2}),
            {day: 5, items: [staff], phase: 'between', t: 29_000, trophies: 3},
        ]);

        expect(first.opponent).toEqual(opponent);
        expect(second.day).toBe(5);
        expect(second.opponent).toBeUndefined();
    });

    it('gives their items the stats they had before the combat', () => {
        const [fight] = fights([
            {items: [staff]},
            fighting(1000, {opponent}),
            {items: [staff], phase: 'between', t: 9000, trophies: 2},
        ]);

        // What the record leaves out, here haste, stays as first read.
        expect(fight.items.find((entry) => entry.item === 'hook')).toMatchObject({
            before : {cooldown: 2.9, crit: 60, damage: 15, haste: 0},
            lasting: {crit: 75},
            stats  : {crit: 75},
        });
    });

    it('leaves alone the player\'s items and any of theirs the record does not have in that slot', () => {
        const mine = item(101, 'hook', {slot: 9, stats: {crit: 5}});
        const moved = {...hook, id: 901, item: 'spyglass', slot: 11, stats: {crit: 33}};
        const [fight] = fights([
            {items: [staff, mine]},
            fighting(1000, {items: [staff, mine, hook, moved], opponent}),
            {items: [staff, mine], phase: 'between', t: 9000, trophies: 2},
        ]);

        expect(fight.items.find((entry) => entry.id === 101)?.before).toEqual({crit: 5});
        expect(fight.items.find((entry) => entry.id === 901)?.before).toEqual({crit: 33});
    });
});
