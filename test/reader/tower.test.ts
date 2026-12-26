import {describe, expect, it} from 'vitest';

import {slotAt, specialSlotKey, towerSlot} from '../../src/reader/tower';

describe('specialSlotKey', () => {
    it('drops the object prefix and lower-cases the first letter', () => {
        expect(specialSlotKey('obj_slotNight')).toBe('night');
        expect(specialSlotKey('obj_slotMulticast')).toBe('multicast');
    });
});

describe('slotAt', () => {
    it('numbers the player\'s slots 1 to 6, left to right and top to bottom', () => {
        const drawn = [[165, 237], [305, 237], [165, 377], [305, 377], [165, 517], [305, 517]];
        expect(drawn.map(([x, y]) => slotAt(x, y))).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('numbers the opponent\'s slots 7 to 12', () => {
        const drawn = [[1060, 237], [1200, 237], [1060, 377], [1200, 377], [1060, 517], [1200, 517]];
        expect(drawn.map(([x, y]) => slotAt(x, y))).toEqual([7, 8, 9, 10, 11, 12]);
    });

    // Both seen in the running game: a Night Slot on slot 5 and a Time Slot on slot 7.
    it('takes the nearest slot when a special slot sits a pixel off', () => {
        expect(slotAt(165, 516)).toBe(5);
        expect(slotAt(1060, 236)).toBe(7);
    });
});

describe('towerSlot', () => {
    it('trusts the slot the game names', () => {
        expect(towerSlot(5, 1060, 236)).toBe(5);
        expect(towerSlot(12, 0, 0)).toBe(12);
    });

    it('falls back to the position when no usable slot is named', () => {
        expect(towerSlot(null, 165, 516)).toBe(5);
        expect(towerSlot(0, 1200, 377)).toBe(10);
        expect(towerSlot(13, 305, 237)).toBe(2);
        expect(towerSlot(2.5, 305, 517)).toBe(6);
    });
});
