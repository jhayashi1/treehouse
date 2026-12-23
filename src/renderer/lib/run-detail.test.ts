import {describe, expect, it} from 'vitest';

import type {FightItem, FightRecord, RunEvent, RunEventType} from '../../shared/live';
import type {Lens} from './run-detail';

import {dayRows, goldSeries, itemTotals, rankItems} from './run-detail';

const event = (day: number, type: RunEventType, gold: number, item: null | string = null): RunEvent => ({
    day,
    gold,
    item,
    name   : item,
    options: [],
    stars  : 0,
    t      : 0,
    type,
});

const fightItem = (item: string, counters: Record<string, number>, overrides: Partial<FightItem> = {}): FightItem => ({
    counters,
    id   : 0,
    item,
    name : item,
    slot : 1,
    stars: 0,
    team : 1,
    ...overrides,
});

const fight = (day: number, result: FightRecord['result'], items: FightItem[]): FightRecord => ({
    day,
    durationMs      : 20_000,
    enemyHpEnd      : 0,
    enemyMaxHp      : 500,
    enemyName       : 'Opponent',
    items,
    playerHpEnd     : 100,
    playerMaxHp     : 500,
    result,
    startedAt       : 0,
    totalDamage     : 0,
    totalDamageEnemy: 0,
});

describe('dayRows', () => {
    it('lists an encounter with the day\'s other changes', () => {
        const [row] = dayRows([event(3, 'encounter', 0), event(3, 'income', 45)], []);

        expect(row.other.map((other) => other.type)).toEqual(['encounter']);
        expect(row.bought).toEqual([]);
    });

    it('summarises each day from its events and fights, leaving shop offers out', () => {
        const rows = dayRows(
            [
                event(2, 'offer', 0, 'boneClub'),
                event(2, 'buy', -35, 'brewToday'),
                event(2, 'reroll', -3),
                event(3, 'income', 45),
                event(3, 'gain', 0, 'huntersTome'),
            ],
            [fight(2, 'loss', [])]
        );

        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({day: 2, gained: 0, rerolls: 1, results: ['loss'], spent: 38});
        expect(rows[0].bought.map((bought) => bought.item)).toEqual(['brewToday']);
        expect(rows[1]).toMatchObject({day: 3, gained: 45, results: [], spent: 0});
        expect(rows[1].other.map((other) => other.item)).toEqual(['huntersTome']);
    });
});

describe('itemTotals', () => {
    it('adds up the player\'s tower items across fights', () => {
        const totals = itemTotals([
            fight(1, 'win', [
                fightItem('wasps', {damageLog: 100, triggersLog: 4}),
                fightItem('airBlast', {damageLog: 30}),
                fightItem('poisonDagger', {damageLog: 999}, {team: 2}),
                fightItem('goblet', {damageLog: 5}, {slot: -2}),
            ]),
            fight(2, 'win', [fightItem('wasps', {damageLog: 250, triggersLog: 6}), fightItem('wasps', {damageLog: 50}, {stars: 1})]),
        ]);

        expect(totals.map((total) => total.item)).toEqual(['wasps', 'airBlast']);
        expect(totals[0]).toMatchObject({counters: {damageLog: 400, triggersLog: 10}, fights: 2, stars: 1});
    });
});

describe('rankItems', () => {
    it('ranks by what the lens looks at, so an item that only shields can come first', () => {
        const totals = itemTotals([fight(1, 'win', [
            fightItem('wasps', {damageLog: 100, shieldLog: 5, triggersLog: 4}),
            fightItem('stormguard', {healLog: 20, shieldLog: 300, triggersLog: 9}),
        ])]);
        const ranked = (lens: Lens): [string, number][] => rankItems(totals, lens).map((total) => [total.item, total.value]);

        expect(ranked('damage')).toEqual([['wasps', 100], ['stormguard', 0]]);
        expect(ranked('shield')).toEqual([['stormguard', 320], ['wasps', 5]]);
        expect(ranked('triggers')).toEqual([['stormguard', 9], ['wasps', 4]]);
    });
});

describe('goldSeries', () => {
    it('numbers the points and marks where each day starts', () => {
        const series = goldSeries([
            {day: 1, gold: 10, lives: 10, t: 0},
            {day: 1, gold: 4, lives: 10, t: 1},
            {day: 2, gold: 30, lives: 10, t: 2},
        ]);

        expect(series.points.map((point) => point.index)).toEqual([0, 1, 2]);
        expect(series.dayStarts).toEqual([0, 2]);
        expect(series.peak).toMatchObject({day: 2, gold: 30});
    });
});
