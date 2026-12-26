import {describe, expect, it} from 'vitest';

import {readFilters, toRunFilter} from '../../../src/renderer/lib/filters';

describe('readFilters', () => {
    it('keeps what it knows and drops everything else', () => {
        expect(readFilters({day: 3, mode: 'ranked', perk: 'perk24', result: 'win', source: 'live'}))
            .toMatchObject({mode: 'ranked', perk: 'perk24', result: 'win', source: 'live'});
        expect(Object.values(readFilters({item: 'x', mode: 'chess', perk: '', result: 'draw', source: 'cloud'})).filter(Boolean)).toEqual([]);
    });

    it('reads a search for a number as text', () => {
        expect(readFilters({search: 42}).search).toBe('42');
    });
});

describe('toRunFilter', () => {
    it('gives the database only the parts it applies', () => {
        expect(toRunFilter({mode: 'casual', pack: 'storm', result: 'win', search: 'knife', source: 'save'}))
            .toEqual({encounter: undefined, mode: 'casual', pack: 'storm', perk: undefined});
    });
});
