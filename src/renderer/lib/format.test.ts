import {describe, expect, it} from 'vitest';

import type {RunEvent} from '../../shared/live';

import {describeEvent} from './format';

const encounter = (name: null | string, picked: null | string): RunEvent => ({
    day    : 3,
    gold   : 0,
    item   : null,
    name,
    options: ['Gain Amulet', 'Cursed Item'].map((skill) => ({key: skill, name: skill, picked: skill === picked, text: null})),
    stars  : 0,
    t      : 0,
    type   : 'encounter',
});

describe('describeEvent', () => {
    it('says which skill was taken in an encounter when that is known', () => {
        expect(describeEvent(encounter('Count Vlado', 'Gain Amulet'))).toEqual({amount: null, label: 'Met Count Vlado and took Gain Amulet'});
        expect(describeEvent(encounter(null, 'Cursed Item')).label).toBe('Encounter: took Cursed Item');
    });

    it('lists what an encounter offered when the pick is not known', () => {
        expect(describeEvent(encounter('Count Vlado', null)).label).toBe('Met Count Vlado, offered Gain Amulet or Cursed Item');
        expect(describeEvent(encounter(null, null)).label).toBe('Encounter: offered Gain Amulet or Cursed Item');
    });
});
