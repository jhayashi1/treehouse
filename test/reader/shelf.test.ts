import {describe, expect, it} from 'vitest';

import {standsOnShelf} from '../../src/reader/shelf';

// Where the game draws the shop's two shelves.
const SHELVES = [258, 454];

describe('standsOnShelf', () => {
    it('tells the shop\'s items from the choices drawn between its shelves', () => {
        expect(standsOnShelf(212, SHELVES, true)).toBe(true);
        expect(standsOnShelf(409, SHELVES, true)).toBe(true);
        expect(standsOnShelf(320, SHELVES, true)).toBe(false);
    });

    it('takes everything for the shop\'s in an open shop with no shelf in sight', () => {
        expect(standsOnShelf(320, [], true)).toBe(true);
    });

    it('takes nothing for the shop\'s while the shop is closed', () => {
        // Rare Find puts up three items on day 3 before the shop opens.
        expect(standsOnShelf(320, [], false)).toBe(false);
    });
});
