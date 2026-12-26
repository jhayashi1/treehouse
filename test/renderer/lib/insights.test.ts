import {describe, expect, it} from 'vitest';

import {groupHighlights, sortGroups} from '../../../src/renderer/lib/insights';

const group = (key: string, runs: number, wins: number, avgTrophies: number): {avgTrophies: number; key: string; name: string; runs: number; wins: number} => ({avgTrophies, key, name: key, runs, wins});

const rows = [group('lucky', 1, 1, 10), group('rareFind', 4, 3, 9.3), group('darkness', 3, 3, 9.9), group('gathering', 3, 1, 8)];

describe('sortGroups', () => {
    it('settles equal win rates by the number of runs', () => {
        expect(sortGroups(rows, {descending: true, key: 'winRate'}).map(({key}) => key)).toEqual(['darkness', 'lucky', 'rareFind', 'gathering']);
        expect(sortGroups(rows, {descending: false, key: 'name'})[0].key).toBe('darkness');
    });

    it('sorts by wins and by losses, which are the runs not won', () => {
        expect(sortGroups(rows, {descending: true, key: 'wins'}).map(({key}) => key)).toEqual(['rareFind', 'darkness', 'gathering', 'lucky']);
        expect(sortGroups(rows, {descending: true, key: 'losses'}).map(({key}) => key)).toEqual(['gathering', 'rareFind', 'darkness', 'lucky']);
    });
});

describe('groupHighlights', () => {
    it('needs five runs for a best, but not for the most played', () => {
        const proven = {...rows[0], key: 'proven', runs: 5, wins: 3};
        const lucky = {...rows[0], avgTrophies: 10, key: 'lucky', runs: 4, wins: 4};
        const {trophies, winning} = groupHighlights([lucky, proven]);

        expect([trophies?.key, winning?.key]).toEqual(['proven', 'proven']);
        expect(groupHighlights([lucky])).toMatchObject({played: lucky, trophies: null, winning: null});
    });
});
