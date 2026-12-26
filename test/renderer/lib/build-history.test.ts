import {describe, expect, it} from 'vitest';

import type {FightRecord, RunEvent, RunEventType} from '../../../src/shared/live';
import type {DayBuild, DayItem} from '../../../src/shared/types';

import {buildChanges, buildDays, groupCopies, itemLanes} from '../../../src/renderer/lib/build-history';

const owned = (item: string, slot: number, stars = 0): DayItem => ({id: slot, item, name: item.toUpperCase(), rarity: null, slot, stars});

const event = (day: number, type: RunEventType, item: null | string, changes: Partial<RunEvent> = {}): RunEvent => ({
    day,
    gold   : 0,
    item,
    name   : item,
    options: [],
    stars  : 0,
    t      : day,
    type,
    ...changes,
});

const fight = (day: number, result: FightRecord['result']): FightRecord => ({
    day,
    durationMs      : 0,
    enemyHpEnd      : null,
    enemyMaxHp      : null,
    enemyName       : null,
    fatigue         : 0,
    items           : [],
    playerHpEnd     : null,
    playerMaxHp     : null,
    result,
    startedAt       : 0,
    totalDamage     : 0,
    totalDamageEnemy: 0,
});

const choice = (day: number, picked: string, passed: string[]): RunEvent => event(day, 'choice', null, {
    options: [picked, ...passed].map((key) => ({key, name: key, picked: key === picked, text: null})),
});

describe('buildDays', () => {
    it('picks out new items and new stars, and not items that only moved', () => {
        const builds: DayBuild[] = [
            {day: 1, items: [owned('hook', 1), owned('talon', 2)]},
            {day: 2, items: [owned('talon', 1, 1), owned('hook', 2), owned('hook', 3)]},
        ];
        const [first, second] = buildDays(builds, [], [fight(2, 'loss')]);
        expect([...first.settled]).toEqual([1, 2]);
        expect(first.result).toBeNull();
        expect([...second.settled]).toEqual([1, 3]);
        expect(second.result).toBe('loss');
    });

    it('calls nothing new on the first day of a run whose start was missed', () => {
        expect([...buildDays([{day: 4, items: [owned('hook', 1)]}], [], [])[0].settled]).toEqual([]);
    });

    it('leaves out potions and rewards sold the day they were taken', () => {
        const events = [
            event(1, 'buy', 'hook', {gold: -35}),
            event(1, 'buy', 'hook', {gold: -35}),
            event(1, 'buy', 'potion', {gold: -20}),
            event(1, 'gain', 'talon'),
            event(1, 'sell', 'talon', {gold: 15}),
        ];
        const [day] = buildDays([{day: 1, items: [owned('hook', 1), owned('hook', -2)]}, {day: 2, items: [owned('talon', 1)]}], events, []);
        expect(day.gained).toEqual([{count: 2, item: 'hook', name: 'HOOK', rarity: null}]);
        expect(day.sold).toEqual([]);
        expect(day.pouch).toHaveLength(1);
    });
});

describe('groupCopies', () => {
    it('takes like copies together, and keeps one with a star or a type of its own apart', () => {
        const items = [owned('hook', -2), owned('talon', -2), owned('hook', -2), owned('hook', -2, 1), {...owned('talon', -2), addedTypes: ['elven']}];
        expect(groupCopies(items).map(({count, item, stars}) => [item, stars, count])).toEqual([
            ['hook', 0, 2],
            ['talon', 0, 1],
            ['hook', 1, 1],
            ['talon', 0, 1],
        ]);
    });
});

describe('itemLanes', () => {
    it('does not count copies merging into one as another copy', () => {
        const builds: DayBuild[] = [{day: 1, items: [owned('hook', 1, 1), owned('hook', -2), owned('hook', -2)]}, {day: 2, items: [owned('hook', 1, 2)]}];
        const events = [
            event(2, 'buy', 'hook', {gold: -35, t: 1000}),
            ...[1, 0, 0].map((stars) => event(2, 'lose', 'hook', {stars, t: 1000})),
            event(2, 'gain', 'hook', {stars: 2, t: 1700}),
        ];
        expect(itemLanes(buildDays(builds, events, []), events)[0].cells[1]).toMatchObject({gained: 1, starred: true, stars: 2});
        expect(buildChanges(events, 2).map((change) => change.verb)).toEqual(['Bought', 'Upgraded']);
    });

    it('follows an item through the pouch and the tower until it is sold', () => {
        const builds: DayBuild[] = [
            {day: 1, items: [owned('hook', -2)]},
            {day: 2, items: [owned('hook', 1)]},
            {day: 3, items: [owned('talon', 1)]},
        ];
        const events = [event(1, 'buy', 'hook', {gold: -35}), event(3, 'sell', 'hook', {gold: 18}), event(3, 'gain', 'talon')];
        const [hook, talon] = itemLanes(buildDays(builds, events, []), events);
        expect(hook.gold).toBe(35);
        expect(hook.cells.map(({gained, left, where}) => ({gained, left, where}))).toEqual([
            {gained: 1, left: null, where: 'pouch'},
            {gained: 0, left: null, where: 'tower'},
            {gained: 0, left: {gold: 18, how: 'sold'}, where: 'none'},
        ]);
        expect(talon.gold).toBe(0);
        expect(talon.cells.map((cell) => cell.where)).toEqual(['none', 'none', 'tower']);
    });

    it('counts a star that was paid for as gold spent and not as another copy', () => {
        const builds: DayBuild[] = [{day: 8, items: [owned('hook', 1)]}, {day: 9, items: [owned('hook', 1, 1)]}];
        const events = [event(9, 'upgrade', 'hook', {gold: -25, stars: 1})];
        const [lane] = itemLanes(buildDays(builds, events, []), events);
        expect(lane.gold).toBe(25);
        expect(lane.cells[1]).toMatchObject({gained: 0, starred: true, stars: 1});
    });

    it('says an item was lost when it went with no sale', () => {
        const builds: DayBuild[] = [{day: 1, items: [owned('hook', 1)]}, {day: 2, items: [owned('talon', 1)]}];
        expect(itemLanes(buildDays(builds, [], []), [])[0].cells[1].left).toEqual({gold: 0, how: 'lost'});
    });
});

describe('buildChanges', () => {
    it('takes copies bought one by one together, and leaves out other days and offers', () => {
        const events = [
            event(1, 'buy', 'hook', {gold: -30}),
            event(2, 'offer', 'hook'),
            event(2, 'buy', 'hook', {gold: -35}),
            event(2, 'reroll', null, {gold: -2}),
            event(2, 'buy', 'hook', {gold: -20}),
            event(2, 'upgrade', 'hook', {stars: 1}),
        ];
        expect(buildChanges(events, 2).map(({count, gold, verb}) => ({count, gold, verb}))).toEqual([
            {count: 2, gold: -55, verb: 'Bought'},
            {count: 1, gold: 0, verb: 'Upgraded'},
        ]);
    });

    it('tells a reward once, with what was passed over', () => {
        const changes = buildChanges([choice(2, 'talon', ['anvil']), event(2, 'gain', 'talon'), event(2, 'gain', 'talon')], 2);
        expect(changes.map(({passed, verb}) => ({passed: passed.map((option) => option.key), verb}))).toEqual([
            {passed: ['anvil'], verb: 'Took'},
            {passed: [], verb: 'Gained'},
        ]);
    });
});
