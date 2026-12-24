import {describe, expect, it} from 'vitest';

import type {FightItem, FightRecord} from '../../shared/live';
import type {BuildItem} from '../../shared/types';

import {ownStats, statsInRun} from './item-stats';

const item = (key: string, stars: number, stats: Record<string, number>, overrides: Partial<FightItem> = {}): FightItem => ({
    before  : stats,
    counters: {},
    id      : 1,
    item    : key,
    name    : key,
    slot    : 1,
    stars,
    stats,
    team    : 1,
    ...overrides,
});

const fight = (day: number, items: FightItem[]): FightRecord => ({
    day,
    durationMs      : 10_000,
    enemyHpEnd      : null,
    enemyMaxHp      : null,
    enemyName       : null,
    fatigue         : 0,
    items,
    playerHpEnd     : null,
    playerMaxHp     : null,
    result          : 'win',
    startedAt       : day,
    totalDamage     : 0,
    totalDamageEnemy: 0,
});

describe('ownStats', () => {
    it('leaves out what an item had for the fight only', () => {
        expect(ownStats({lasting: {damage: 65}, stats: {cooldown: 3, damage: 185}})).toEqual({cooldown: 3, damage: 65});
    });

    it('gives the stats as they stood for a record that does not tell the two apart', () => {
        expect(ownStats({stats: {damage: 185}})).toEqual({damage: 185});
    });
});

describe('statsInRun', () => {
    const fights = [
        fight(1, [item('staff', 0, {damage: 18})]),
        fight(3, [item('staff', 0, {damage: 20}), item('staff', 0, {damage: 99}, {team: 2})]),
        fight(4, [item('staff', 1, {damage: 40}, {lasting: {damage: 36}})]),
        fight(5, [item('staff', 1, {damage: 44}), item('old', 0, {})]),
    ];
    const build: BuildItem[] = [{item: 'old', price: 0, slot: 1, stars: 0, stats: {shield: 5}}, {item: 'staff', price: 0, slot: 2, stars: 1, stats: {damage: 50}}];

    it('takes the fight nearest the day, the later of two as near', () => {
        expect(statsInRun(fights, build, {day: 1, item: 'staff', stars: 0})).toEqual({damage: 18});
        expect(statsInRun(fights, build, {day: 2, item: 'staff', stars: 0})).toEqual({damage: 20});
        expect(statsInRun(fights, build, {day: 3, item: 'staff', stars: 1})).toEqual({damage: 36});
    });

    it('takes the latest fight when no day is given', () => {
        expect(statsInRun(fights, build, {item: 'staff', stars: 1})).toEqual({damage: 44});
        expect(statsInRun(fights, build, {item: 'staff', stars: 0})).toEqual({damage: 20});
    });

    it('falls back on the final build, and has nothing for an item on neither', () => {
        expect(statsInRun(fights, build, {item: 'old', stars: 0})).toEqual({shield: 5});
        expect(statsInRun(fights, build, {item: 'staff', stars: 2})).toBeUndefined();
        expect(statsInRun([], [], {item: 'staff', stars: 0})).toBeUndefined();
    });
});
