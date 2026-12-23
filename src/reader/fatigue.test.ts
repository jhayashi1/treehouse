import {describe, expect, it} from 'vitest';

import {fatigueDealt} from './fatigue';

describe('fatigueDealt', () => {
    it('is nothing before the first hit', () => {
        expect(fatigueDealt(2, 0)).toBe(0);
        expect(fatigueDealt(0, 0)).toBe(0);
    });

    it('adds up the hits landed at the first size', () => {
        expect(fatigueDealt(2, 1)).toBe(2);
        expect(fatigueDealt(2, 3)).toBe(6);
    });

    it('counts four hits of each size before the size doubles', () => {
        // 2 + 2 + 2 + 2, then the next hit is 4.
        expect(fatigueDealt(4, 0)).toBe(8);
        // Four each of 2, 4 and 8, then two of 16.
        expect(fatigueDealt(16, 2)).toBe(8 + 16 + 32 + 32);
        expect(fatigueDealt(256, 0)).toBe(4 * (2 + 4 + 8 + 16 + 32 + 64 + 128));
    });
});
