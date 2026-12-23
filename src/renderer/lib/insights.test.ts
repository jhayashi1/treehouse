import {describe, expect, it} from 'vitest';

import {groupHighlights, sortGroups} from './insights';

const group = (key: string, runs: number, wins: number, avgTrophies: number): {avgTrophies: number; key: string; name: string; runs: number; wins: number} => ({avgTrophies, key, name: key, runs, wins});

const rows = [group('lucky', 1, 1, 10), group('rareFind', 4, 3, 9.3), group('darkness', 3, 3, 9.9), group('gathering', 3, 1, 8)];

describe('sortGroups', () => {
    it('settles equal win rates by the number of runs', () => {
        expect(sortGroups(rows, {descending: true, key: 'winRate'}).map(({key}) => key)).toEqual(['darkness', 'lucky', 'rareFind', 'gathering']);
        expect(sortGroups(rows, {descending: false, key: 'name'})[0].key).toBe('darkness');
    });
});

describe('groupHighlights', () => {
    it('needs two runs for a best, but not for the most played', () => {
        const {played, trophies, winning} = groupHighlights(rows);

        expect([played?.key, trophies?.key, winning?.key]).toEqual(['rareFind', 'darkness', 'darkness']);
        expect(groupHighlights([rows[0]])).toMatchObject({played: rows[0], trophies: null, winning: null});
    });
});
