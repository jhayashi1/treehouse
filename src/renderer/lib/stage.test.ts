import {describe, expect, it} from 'vitest';

import type {FightRecord, LiveItem, RunEvent, Sample} from '../../shared/live';

import {describeFight, healthPace, isOutOfSight, joinEvents, livesLost, oneCopyAway, recentReadings, starsFromNextCopy} from './stage';

const item = (id: number, key: string, stars = 0): LiveItem => ({counters: {}, id, item: key, name: key, price: 0, rarity: null, slot: id, stars, stats: {}, team: 1});

const reading = (t: number, player: number, enemy: number, overrides: Partial<Sample> = {}): Sample => ({
    day             : 2,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : {hp: enemy, maxHp: 1000},
    enemyName       : 'Maelle',
    gold            : 0,
    income          : 0,
    inRun           : true,
    items           : [item(1, 'petalStaff')],
    lastMatch       : null,
    level           : 1,
    lives           : 10,
    luck            : 0,
    maxHp           : 1000,
    mode            : 'casual',
    offers          : [],
    packs           : [],
    perk            : null,
    phase           : 'combat',
    player          : {hp: player, maxHp: 1000},
    rating          : null,
    reroll          : null,
    rewards         : [],
    slots           : [],
    t,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    trophies        : 0,
    xp              : 0,
    xpMax           : 0,
    ...overrides,
});

const collect = (samples: Sample[]): Sample[] => samples.reduce<Sample[]>(recentReadings, []);

describe('healthPace', () => {
    it('measures how fast each side loses health', () => {
        expect(healthPace(collect([reading(0, 1000, 1000), reading(2000, 800, 1100)]))).toEqual({enemy: -50, player: 100});
    });

    it('looks no further back than a few seconds, and not into another fight', () => {
        const samples = [reading(0, 1000, 1000), reading(5000, 500, 900), reading(7000, 400, 700)];

        expect(healthPace(collect(samples))).toEqual({enemy: 100, player: 50});
        expect(healthPace(collect([samples[1], reading(7000, 1000, 1000, {day: 3})]))).toBeNull();
    });

    it('says nothing until there is a second to measure, or outside a fight', () => {
        expect(healthPace(collect([reading(0, 1000, 1000), reading(400, 900, 1000)]))).toBeNull();
        expect(collect([reading(0, 1000, 1000), reading(2000, 900, 900, {phase: 'shop'})])).toEqual([]);
    });
});

describe('isOutOfSight', () => {
    const before = reading(0, 1, 1, {phase: 'shop'});

    it('tells a covered run from one with nothing in it', () => {
        expect(isOutOfSight(before, reading(1, 1, 1, {items: [], phase: 'between'}))).toBe(true);
        expect(isOutOfSight(before, reading(1, 1, 1, {items: [], phase: 'shop'}))).toBe(false);
        expect(isOutOfSight(before, reading(1, 1, 1, {phase: 'between'}))).toBe(false);
        expect(isOutOfSight(null, reading(1, 1, 1, {items: [], phase: 'between'}))).toBe(false);
    });
});

describe('star upgrades', () => {
    it('takes three plain copies for one star, and a second starred copy for two', () => {
        const items = [item(1, 'dreamCatcher'), item(2, 'dreamCatcher'), item(3, 'morningStar', 1), item(4, 'morningStar'), item(5, 'morningStar'), item(6, 'goblet')];

        expect(starsFromNextCopy(items, 'dreamCatcher')).toBe(1);
        expect(starsFromNextCopy(items, 'morningStar')).toBe(2);
        expect(starsFromNextCopy(items, 'goblet')).toBeNull();
        expect(oneCopyAway(items).map(({item: best, makes}) => [best.id, makes])).toEqual([[1, 1], [3, 2]]);
    });
});

describe('describeFight', () => {
    const fight: FightRecord = {day: 1, durationMs: 9200, enemyHpEnd: 0, enemyMaxHp: 500, enemyName: null, items: [], playerHpEnd: 300, playerMaxHp: 500, result: 'win', startedAt: 0, totalDamage: 0, totalDamageEnemy: 0};

    it('says how long it took and how close it was', () => {
        expect(describeFight(fight)).toBe('Won in 9 seconds with 60% health left');
        expect(describeFight({...fight, enemyHpEnd: 100, result: 'loss'})).toBe('Lost in 9 seconds, they had 20% health left');
        expect(describeFight({...fight, playerHpEnd: null})).toBe('Won in 9 seconds');
        expect(describeFight({...fight, durationMs: 900, result: 'unknown'})).toBe('Not seen to the end, after 1 second');
    });
});

describe('joinEvents', () => {
    it('adds only what is newer than the record', () => {
        const event = (t: number): RunEvent => ({day: 1, gold: 0, item: null, name: null, options: [], stars: 0, t, type: 'reroll'});

        expect(joinEvents([event(1), event(2)], [event(2), event(3)]).map(({t}) => t)).toEqual([1, 2, 3]);
        expect(joinEvents([], [event(5)]).map(({t}) => t)).toEqual([5]);
    });
});

describe('livesLost', () => {
    it('finds each loss, including one first seen the next day', () => {
        const point = (day: number, lives: number): {day: number; gold: number; lives: number; t: number} => ({day, gold: 0, lives, t: 0});

        expect([...livesLost([point(1, 10), point(1, 10), point(2, 8), point(2, 8), point(3, 8), point(3, 5)])]).toEqual([[1, 2], [3, 3]]);
    });
});
