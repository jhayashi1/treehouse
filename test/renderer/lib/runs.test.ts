import {describe, expect, it} from 'vitest';

import type {RunSummary} from '../../../src/shared/types';

import {matchRuns, runTotals} from '../../../src/renderer/lib/runs';

const run = (id: number, overrides: Partial<RunSummary> = {}): RunSummary => ({
    avgEnemyRating: null,
    complete      : true,
    conceded      : false,
    encounters    : [],
    endlessFrom   : null,
    favourite     : false,
    finalDay      : 12,
    firstDay      : null,
    goldGained    : null,
    goldSpent     : null,
    id,
    income        : null,
    items         : [],
    level         : null,
    lives         : 4,
    maxHp         : null,
    mode          : 'unknown',
    packs         : [],
    perk          : null,
    playedOn      : '2026-12-23',
    ratingAfter   : null,
    ratingBefore  : null,
    source        : 'save',
    startedAt     : null,
    trophies      : 10,
    ...overrides,
});

const knife = {item: 'brassKnife', name: 'Brass Knife', price: 0, rarity: null, slot: 1, stars: 0, stats: {}};

const live = run(4, {complete: false, source: 'live', trophies: 2});
const flawless = run(3, {items: [knife], lives: 10, source: 'both'});
const loss = run(2, {lives: 0, perk: {key: 'perk24', name: 'Rare Find'}, trophies: 6});
const win = run(1, {items: [knife], perk: {key: 'perk24', name: 'Rare Find'}});

describe('runTotals', () => {
    it('leaves a run that is still going out of every figure', () => {
        const totals = runTotals([live, flawless, loss, win]);

        expect(totals).toMatchObject({finished: 3, flawless: 1, form: ['win', 'loss', 'win'], wins: 2});
        expect(totals.trophies).toBeCloseTo(26 / 3);
        expect(runTotals([live])).toMatchObject({finished: 0, form: [], trophies: 0});
    });
});

describe('matchRuns', () => {
    const ids = (filters: Parameters<typeof matchRuns>[1]): number[] => matchRuns([live, flawless, loss, win], filters).map(({id}) => id);

    it('narrows by how a run ended and how it was recorded', () => {
        expect(ids({})).toEqual([4, 3, 2, 1]);
        expect(ids({result: 'win'})).toEqual([3, 1]);
        expect(ids({result: 'loss'})).toEqual([2]);
        // A run both recorded and matched to the save file has the full log.
        expect(ids({source: 'live'})).toEqual([4, 3]);
        expect(ids({source: 'save'})).toEqual([2, 1]);
    });

    it('finds every word of a search among the perk and the items', () => {
        expect(ids({search: 'KNIFE'})).toEqual([3, 1]);
        expect(ids({search: 'knife rare'})).toEqual([1]);
        expect(ids({search: 'nothing'})).toEqual([]);
    });
});
