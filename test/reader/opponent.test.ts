import {describe, expect, it} from 'vitest';

import {parseOpponent, toOpponent} from '../../src/reader/opponent';

// A record shaped like the game's, with an invented player. The game writes every number
// as text. The account id is not a real one.
const ACCOUNT_ID = '11111111111111111';

const hook = {
    bleed    : '0',
    burn     : '0',
    charges  : '0',
    cooldown : '2.90',
    crit     : '60',
    damage   : '15',
    heal     : '0',
    item     : 'obj_hook',
    lifesteal: '0',
    multicast: '0',
    poison   : '0',
    price    : '35',
    rotation : '0',
    shield   : '0',
    shock    : '0',
    slot     : '3',
    triple   : '1',
};

const record = {
    3         : hook,
    6         : {...hook, cooldown: '7', crit: '0', damage: '0', item: 'obj_spyglass', price: '30', slot: '6', triple: '0'},
    encounters: {1: 'spr_perk22', 3: 'spr_restoration', 4: 'spr_cash'},
    slotBuffs : {slot6: 'obj_slotTime'},
    statistics: {day: '4', dps_3: '30.5', dps_6: '27.50', dps_9: '31.25', dps_12: '35.75', dps_final: '44.5', maxhp: '1300'},
    stats     : {
        avatar   : '2',
        day      : '4',
        gold     : '4',
        income   : '65',
        level    : '3',
        lives    : '6',
        luck     : '1',
        maxhp    : '1300',
        miriel   : '0',
        name     : 'Mossbeard',
        rank     : '7',
        rating   : '6400',
        shockdmg : '20',
        steamId  : ACCOUNT_ID,
        title    : '0',
        towerskin: '0',
        trophies : '2',
    },
};

describe('parseOpponent', () => {
    it('reads the opponent the way the app names things', () => {
        expect(parseOpponent(JSON.stringify(record))).toEqual({
            day       : 4,
            dps       : {3: 30.5, 6: 27.5, 9: 31.25, 12: 35.75, final: 44.5},
            encounters: [{day: 3, key: 'restoration'}, {day: 4, key: 'cash'}],
            gold      : 4,
            income    : 65,
            items     : [
                {
                    item    : 'hook',
                    price   : 35,
                    rotation: 0,
                    slot    : 9,
                    stars   : 1,
                    stats   : {bleed: 0, burn: 0, charges: 0, cooldown: 2.9, crit: 60, damage: 15, heal: 0, lifesteal: 0, multicast: 0, poison: 0, shield: 0, shock: 0},
                },
                {
                    item    : 'spyglass',
                    price   : 30,
                    rotation: 0,
                    slot    : 12,
                    stars   : 0,
                    stats   : {bleed: 0, burn: 0, charges: 0, cooldown: 7, crit: 0, damage: 0, heal: 0, lifesteal: 0, multicast: 0, poison: 0, shield: 0, shock: 0},
                },
            ],
            level      : 3,
            lives      : 6,
            luck       : 1,
            maxHp      : 1300,
            name       : 'Mossbeard',
            perk       : 'perk22',
            rating     : 6400,
            shockDamage: 20,
            slots      : [{key: 'time', slot: 12}],
            trophies   : 2,
        });
    });

    it('never lets the account id or a field it does not know through', () => {
        const withMore = {
            ...record,
            3         : {...hook, ownerId: ACCOUNT_ID, somethingNew: 'kept by the game'},
            account   : {steamId: ACCOUNT_ID},
            encounters: {...record.encounters, steamId: ACCOUNT_ID},
            slotBuffs : {...record.slotBuffs, steamId: ACCOUNT_ID},
            statistics: {...record.statistics, steamId: ACCOUNT_ID},
            stats     : {...record.stats, somethingNew: 'kept by the game'},
            steamId   : ACCOUNT_ID,
        };
        const opponent = parseOpponent(JSON.stringify(withMore));
        const kept = JSON.stringify(opponent);

        expect(opponent).toEqual(parseOpponent(JSON.stringify(record)));
        expect(opponent).not.toHaveProperty('steamId');
        expect(kept).not.toContain(ACCOUNT_ID);
        expect(kept).not.toMatch(/steam/i);
        expect(kept).not.toContain('somethingNew');
        expect(kept).not.toContain('kept by the game');
        // The cosmetic choices and the fields whose meaning is not known stay behind too.
        expect(kept).not.toMatch(/avatar|title|towerskin|miriel|rank/);
    });

    it('has nothing for text that is not a record', () => {
        expect(parseOpponent('')).toBeNull();
        expect(parseOpponent('{"1":{"item":"obj_ho')).toBeNull();
        expect(parseOpponent('[]')).toBeNull();
        expect(parseOpponent('"Mossbeard"')).toBeNull();
        expect(parseOpponent('{}')).toBeNull();
        expect(parseOpponent('{"stats":"none"}')).toBeNull();
    });

    it('reads a record with parts missing or of the wrong kind', () => {
        const opponent = parseOpponent(JSON.stringify({
            1         : 'obj_hook',
            2         : {item: 'hook', triple: '1'},
            4         : {damage: 'plenty', item: 'obj_hook'},
            7         : hook,
            encounters: {2: 'spr_none', 3: 'restoration', 5: 'spr_cash', soon: 'spr_loot'},
            slotBuffs : {slot0: 'obj_slotTime', slot2: 'obj_hook', slot4: 'obj_slotNight'},
            stats     : {level: '', name: 12, rating: 'unranked'},
        }));

        expect(opponent).toMatchObject({
            dps       : {},
            encounters: [{day: 5, key: 'cash'}],
            level     : null,
            name      : null,
            perk      : null,
            rating    : null,
            slots     : [{key: 'night', slot: 10}],
        });
        // Only an entry in one of the six tower slots that names an object is an item.
        expect(opponent?.items).toEqual([{item: 'hook', price: 0, rotation: 0, slot: 10, stars: 0, stats: {}}]);
    });
});

describe('toOpponent', () => {
    it('gives back an opponent that was written down', () => {
        const opponent = parseOpponent(JSON.stringify(record));

        expect(toOpponent(JSON.parse(JSON.stringify(opponent)))).toEqual(opponent);
    });

    it('keeps only what belongs to an opponent', () => {
        const opponent = parseOpponent(JSON.stringify(record));
        const stored = {
            ...opponent,
            items  : [{...opponent?.items[0], steamId: ACCOUNT_ID}, {item: 'hook', slot: 3}, 'hook'],
            perk   : ACCOUNT_ID,
            slots  : [{key: 'time', slot: 12, steamId: ACCOUNT_ID}, {key: 'not a key', slot: 8}],
            steamId: ACCOUNT_ID,
        };
        const kept = toOpponent(stored);

        expect(kept).toEqual({...opponent, items: [opponent?.items[0]], perk: null});
        expect(JSON.stringify(kept)).not.toContain(ACCOUNT_ID);
    });

    it('has nothing for what is not an opponent at all', () => {
        expect(toOpponent(null)).toBeNull();
        expect(toOpponent('Mossbeard')).toBeNull();
        expect(toOpponent([])).toBeNull();
    });
});
