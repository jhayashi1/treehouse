import {describe, expect, it} from 'vitest';

import type {RunEvent, RunEventType} from '../../shared/live';

import {describeCounter, describeEvent, describeHealth, otherCounters} from './format';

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

describe('describeCounter', () => {
    it('gives a counter its word and the symbol the game has for it', () => {
        expect(describeCounter('critsLog')).toEqual({label: 'Crits', name: 'critsLog', stat: 'crit'});
        expect(describeCounter('bleedDamageLog')).toEqual({label: 'Bleed damage', name: 'bleedDamageLog', stat: 'bleedDamage'});
    });

    it('leaves a counter the game has no symbol for as its word', () => {
        expect(describeCounter('triggersLog')).toEqual({label: 'Triggers', name: 'triggersLog', stat: null});
        expect(describeCounter('shockDmgLog').stat).toBeNull();
    });

    it('falls back to the game\'s own name for a counter it does not know', () => {
        expect(describeCounter('frostLog')).toEqual({label: 'frostLog', name: 'frostLog', stat: null});
    });
});

describe('otherCounters', () => {
    it('lists the counters above zero, without damage and triggers', () => {
        const counters = {burnLog: 0, damageLog: 120, healLog: 14, maxhpLog: 25, poisonLog: 39, triggersLog: 7};

        expect(otherCounters(counters)).toEqual([
            {label: 'Healing', name: 'healLog', stat: 'heal', value: 14},
            {label: 'Max HP', name: 'maxhpLog', stat: 'maxhp', value: 25},
            {label: 'Poison', name: 'poisonLog', stat: 'poison', value: 39},
        ]);
    });

    it('is empty for an item that only dealt damage', () => {
        expect(otherCounters({damageLog: 5, triggersLog: 1})).toEqual([]);
    });
});

const about = (type: RunEventType, overrides: Partial<RunEvent> = {}): RunEvent => ({
    day    : 2,
    gold   : 0,
    item   : 'petalStaff',
    name   : 'Petal Staff',
    options: [],
    stars  : 0,
    t      : 0,
    type,
    ...overrides,
});

describe('describeHealth', () => {
    it('says the total and what each part came from', () => {
        expect(describeHealth([{amount: 879, from: 'level 4', inFight: false}, {amount: 150, from: null, inFight: true}]))
            .toBe('+1,029 max health: level 4 +879, in the fight +150');
        expect(describeHealth([{amount: 15_000, from: 'Holy Water', inFight: false}])).toBe('+15,000 max health: Holy Water +15,000');
    });

    it('says only the total when nothing is known about where it came from', () => {
        expect(describeHealth([{amount: 40, from: null, inFight: false}])).toBe('+40 max health');
    });
});

describe('describeEvent for a potion', () => {
    it('names the item it was used on, when that is known', () => {
        const used: RunEvent = {day: 3, gold: 0, item: 'lesserDamagePotion', name: 'Lesser Damage Potion', options: [], stars: 0, t: 0, type: 'use'};

        expect(describeEvent(used).label).toBe('Used Lesser Damage Potion');
        expect(describeEvent({...used, on: {item: 'hook', name: 'Hook'}}).label).toBe('Used Lesser Damage Potion on Hook');
    });
});

describe('describeEvent', () => {
    it('says which skill was taken in an encounter when that is known', () => {
        expect(describeEvent(encounter('Count Vlado', 'Gain Amulet'))).toEqual({amount: null, label: 'Met Count Vlado and took Gain Amulet', suffix: '', verb: null});
        expect(describeEvent(encounter(null, 'Cursed Item')).label).toBe('Encounter: took Cursed Item');
    });

    it('lists what an encounter offered when the pick is not known', () => {
        expect(describeEvent(encounter('Count Vlado', null)).label).toBe('Met Count Vlado, offered Gain Amulet or Cursed Item');
        expect(describeEvent(encounter(null, null)).label).toBe('Encounter: offered Gain Amulet or Cursed Item');
    });

    it('keeps the words around an item apart from its name, so a picture can stand in for the name', () => {
        expect(describeEvent(about('buy', {gold: -35}))).toEqual({amount: '-35', label: 'Bought Petal Staff', suffix: '', verb: 'Bought'});
        expect(describeEvent(about('sell', {gold: 17}))).toEqual({amount: '+17', label: 'Sold Petal Staff', suffix: '', verb: 'Sold'});
        expect(describeEvent(about('gain'))).toMatchObject({label: 'Gained Petal Staff', verb: 'Gained'});
        expect(describeEvent(about('lose'))).toMatchObject({label: 'Lost Petal Staff', verb: 'Lost'});
        expect(describeEvent(about('upgrade', {stars: 2}))).toEqual({amount: null, label: 'Upgraded Petal Staff to \u2605\u2605', suffix: 'to \u2605\u2605', verb: 'Upgraded'});
    });

    it('has no verb for an event that is not about an item', () => {
        expect(describeEvent(about('level', {item: null, name: 'level 4'}))).toEqual({amount: null, label: 'Reached level 4', suffix: '', verb: null});
        expect(describeEvent(about('reroll', {gold: -3, item: null, name: null}))).toEqual({amount: '-3', label: 'Rerolled the shop', suffix: '', verb: null});
        expect(describeEvent(about('income', {gold: 45, item: null, name: null}))).toMatchObject({label: 'Income', verb: null});
        expect(describeEvent(about('gold', {gold: -8, item: null, name: null}))).toMatchObject({label: 'Gold spent', verb: null});
    });
});
