import {describe, expect, it} from 'vitest';

import type {Action, RunEnd} from '../../../src/main/recorder/reduce';
import type {EncounterCharacter, EncounterSkill, FightRecord, LiveItem, RunEvent, Sample, ShopOffer} from '../../../src/shared/live';

import {initialState, reduce} from '../../../src/main/recorder/reduce';

// The numbers below follow a real recording: day 2 shop with 65 gold, Brew Today bought
// for 35, a fight lost to a Poison Dagger, then day 3 with 45 income.

const base: Sample = {
    conceding       : false,
    day             : 2,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : null,
    enemyName       : null,
    fatigue         : 0,
    gold            : 65,
    income          : 45,
    inRun           : true,
    items           : [],
    lastMatch       : null,
    level           : 1,
    lives           : 10,
    luck            : 0,
    maxHp           : 500,
    mode            : 'casual',
    offers          : [],
    packs           : ['moon', 'witch'],
    perk            : 'perk24',
    phase           : 'shop',
    player          : {hp: 500, maxHp: 500},
    potions         : [],
    rating          : 6521,
    reroll          : {price: 3, rolls: 0},
    rewards         : [],
    slots           : [],
    speed           : 1,
    t               : 0,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    totalEnemyRating: null,
    trophies        : 1,
    xp              : 12,
    xpMax           : 52,
};

const item = (id: number, key: string, overrides: Partial<LiveItem> = {}): LiveItem => ({
    base    : {},
    buffs   : [],
    counters: {},
    id,
    item    : key,
    name    : key,
    price   : 35,
    rarity  : 'Common',
    slot    : 1,
    stars   : 0,
    stats   : {},
    team    : 1,
    ...overrides,
});

const offer = (id: number, key: string, price: number): ShopOffer => ({frozen: false, id, item: key, name: key, price, rarity: 'Common', sale: 0});

const staff = item(100, 'petalStaff');
const brew = item(200, 'brewToday', {slot: 2});
const shop = [offer(1, 'boneClub', 15), offer(2, 'brewToday', 35), offer(3, 'moonKnife', 30)];

const play = (samples: Partial<Sample>[]): Action[] => {
    let state = initialState;
    const actions: Action[] = [];
    for (const [index, overrides] of samples.entries()) {
        const reduced = reduce(state, {...base, t: index * 300, ...overrides});
        state = reduced.state;
        actions.push(...reduced.actions);
    }
    return actions;
};

// Events as "type:item:gold", leaving out the shop offers unless asked for.
const events = (actions: Action[], withOffers = false): string[] => actions
    .flatMap((action) => (action.kind === 'event' ? [action.event] : []))
    .filter((event) => withOffers || event.type !== 'offer')
    .map((event) => `${event.type}:${event.item ?? ''}:${String(event.gold)}`);

const fights = (actions: Action[]): FightRecord[] => actions.flatMap((action) => (action.kind === 'fight' ? [action.fight] : []));

const ends = (actions: Action[]): RunEnd[] => actions.flatMap((action) => (action.kind === 'end' ? [action.end] : []));

describe('run start', () => {
    it('opens a run with its mode, perk and packs, and logs the shop offers', () => {
        const actions = play([{items: [staff], offers: shop}]);

        expect(actions[0]).toEqual({
            kind : 'start',
            start: {day: 2, mode: 'casual', packs: ['moon', 'witch'], perk: 'perk24', rating: 6521, startedAt: 0, trophies: 1},
        });
        expect(events(actions, true)).toEqual(['offer:boneClub:0', 'offer:brewToday:0', 'offer:moonKnife:0']);
        expect(actions.some((action) => action.kind === 'snapshot')).toBe(true);
    });

    it('ignores readings where the run values are not readable yet', () => {
        expect(play([{day: null, gold: null}])).toEqual([]);
    });
});

describe('ranked rating', () => {
    it('adds back the stake a ranked run takes as it starts', () => {
        const [start] = play([{mode: 'ranked', rating: 6527}]);

        expect(start).toMatchObject({kind: 'start', start: {mode: 'ranked', rating: 6627}});
    });

    it('takes a rating read before the stake came off as the one the run began on', () => {
        const actions = play([{mode: 'ranked', rating: 6695}, {mode: 'ranked', rating: 6695}, {mode: 'ranked', rating: 6595}, {mode: 'ranked', rating: 6595}]);

        expect(actions.filter((action) => action.kind === 'startRating')).toEqual([{kind: 'startRating', rating: 6695}]);
    });

    it('reads nothing into a rating that moves otherwise, or on the end screen', () => {
        const moved = play([{mode: 'ranked', rating: 6595}, {mode: 'ranked', rating: 6573}, {mode: 'casual', rating: 6473}]);
        const scored = play([{mode: 'ranked', rating: 6595}, {endScreen: true, mode: 'ranked', phase: 'end', rating: 6495}]);

        expect([...moved, ...scored].filter((action) => action.kind === 'startRating')).toEqual([]);
    });

    it('has no rating to correct when none was read', () => {
        const [start] = play([{mode: 'ranked', rating: null}]);

        expect(start).toMatchObject({kind: 'start', start: {rating: null}});
    });
});

describe('shop', () => {
    it('records a purchase when an offer leaves and gold drops', () => {
        const actions = play([
            {items: [staff], offers: shop},
            {gold: 30, items: [staff, brew], offers: [shop[0], shop[2]]},
            {gold: 30, items: [staff, brew], offers: [shop[0], shop[2]], t: 5000},
        ]);

        expect(events(actions)).toEqual(['buy:brewToday:-35']);
        const progress = actions.findLast((action) => action.kind === 'progress');
        expect(progress).toMatchObject({progress: {goldSpent: 35}});
    });

    it('records a reroll, and the new offers, when the shop refills', () => {
        const refilled = [offer(4, 'wildfire', 20), offer(5, 'nobleSpear', 25)];
        const actions = play([
            {offers: shop},
            {gold: 62, offers: refilled, reroll: {price: 3, rolls: 1}},
        ]);

        expect(events(actions)).toEqual(['reroll::-3']);
        expect(events(actions, true)).toContain('offer:wildfire:0');
    });

    // The next three follow a real run: the game keeps a bought item's offer on screen for a
    // moment, leaves old offers up after a reroll, and sells experience for gold.
    it('records a purchase while its offer is still listed, at the gold actually paid', () => {
        const actions = play([
            {gold: 37, items: [staff], offers: shop},
            {gold: 17, items: [staff, {...brew, price: 50}], offers: shop},
        ]);

        expect(events(actions)).toEqual(['buy:brewToday:-20']);
    });

    it('counts each press of the reroll button, whatever the offers do', () => {
        const actions = play([
            {gold: 64, offers: shop},
            {gold: 61, offers: shop, reroll: {price: 3, rolls: 1}},
            {gold: 58, offers: [...shop, offer(9, 'talon', 30)], reroll: {price: 3, rolls: 2}},
            {gold: 58, offers: [], phase: 'between', reroll: null},
            {gold: 58, offers: shop, reroll: {price: 3, rolls: 0}},
        ]);

        expect(events(actions)).toEqual(['reroll::-3', 'reroll::-3']);
    });

    it('records a level-up and what it cost', () => {
        const actions = play([
            {gold: 55, level: 1, offers: shop},
            {gold: 3, level: 2, maxHp: 658, offers: shop},
        ]);

        expect(events(actions)).toEqual(['level::-52', 'health::0']);
        expect(actions.find((action) => action.kind === 'event' && action.event.type === 'level'))
            .toMatchObject({event: {name: 'level 2'}});
    });

    const healthEvents = (actions: Action[]): RunEvent[] => actions.flatMap((action) => (action.kind === 'event' && action.event.type === 'health' ? [action.event] : []));

    it('puts max health gained down to the level that raised it, even a reading late', () => {
        const together = play([{level: 1, offers: shop}, {level: 2, maxHp: 658, offers: shop}]);
        const late = play([{level: 1, offers: shop}, {level: 2, offers: shop}, {level: 2, maxHp: 658, offers: shop}]);

        expect(healthEvents(together)).toMatchObject([{health: 158, item: null, name: 'level 2'}]);
        expect(healthEvents(late)).toMatchObject([{health: 158, name: 'level 2'}]);
    });

    it('puts max health gained down to the potion that was just used', () => {
        const water = {id: 502, item: 'holyWater', name: 'Holy Water', price: 30, rarity: 'Rare'};
        const actions = play([
            {items: [staff], potions: [water]},
            {items: [staff], maxHp: 15_500, potions: []},
        ]);

        expect(healthEvents(actions)).toMatchObject([{health: 15_000, item: 'holyWater', name: 'Holy Water'}]);
    });

    it('records max health gained with no cause in sight under no name, and never a loss', () => {
        const actions = play([
            {offers: shop},
            {maxHp: 540, offers: shop},
            {maxHp: 520, offers: shop},
        ]);

        expect(healthEvents(actions)).toMatchObject([{health: 40, item: null, name: null}]);
    });

    it('leaves max health that moves during a fight to the items\' own counters', () => {
        const fightReading = (t: number, maxHp: number): Partial<Sample> => ({enemy: {hp: 400, maxHp: 600}, maxHp, phase: 'combat', player: {hp: 300, maxHp}, t});
        const actions = play([
            {items: [staff], offers: shop},
            {...fightReading(1000, 500), items: [staff]},
            {...fightReading(5000, 620), items: [staff]},
        ]);

        expect(healthEvents(actions)).toEqual([]);
    });

    it('records a potion, which is used on the spot and never joins the tower', () => {
        const actions = play([
            {gold: 62, items: [staff], offers: [...shop, offer(22, 'phantomBrew', 60)]},
            {gold: 2, items: [staff], offers: shop},
        ]);

        expect(events(actions)).toEqual(['buy:phantomBrew:-60']);
    });

    it('records potion usage when a potion leaves inventory outside combat, and ignores covered screens', () => {
        const potion = {id: 500, item: 'lesserDamagePotion', name: 'Lesser Damage Potion', price: 15, rarity: 'Common'};
        const used = play([
            {items: [staff], potions: [potion]},
            {items: [staff], potions: []},
        ]);
        const covered = play([
            {items: [staff], phase: 'between', potions: [potion]},
            {items: [], phase: 'between', potions: []},
        ]);
        const toCombat = play([
            {items: [staff], phase: 'shop', potions: [potion]},
            {items: [staff], phase: 'combat', potions: []},
        ]);

        expect(events(used)).toEqual(['use:lesserDamagePotion:0']);
        expect(events(covered).filter((entry) => entry.startsWith('use:'))).toEqual([]);
        expect(events(toCombat)).toEqual([]);
    });

    it('says which item a potion was used on, when one item changed as it went', () => {
        const potion = {id: 503, item: 'lesserDamagePotion', name: 'Lesser Damage Potion', price: 15, rarity: 'Common'};
        const strong = {...staff, stats: {damage: 30}};
        const uses = (after: Partial<Sample>): RunEvent[] => play([{items: [{...staff, stats: {damage: 20}}, brew], potions: [potion]}, {...after, potions: []}])
            .flatMap((action) => (action.kind === 'event' && action.event.type === 'use' ? [action.event] : []));

        expect(uses({items: [strong, brew]})).toMatchObject([{item: 'lesserDamagePotion', on: {item: 'petalStaff', name: 'petalStaff'}}]);
        // Nothing changed, or more than one item did: it cannot be told.
        expect(uses({items: [{...staff, stats: {damage: 20}}, brew]})[0]).not.toHaveProperty('on');
        expect(uses({items: [strong, {...brew, stats: {damage: 5}}]})[0]).not.toHaveProperty('on');
    });

    it('says which item an essence gave its type to, and keeps the type in a snapshot and the combat', () => {
        const essence = {id: 504, item: 'elvenEssence', name: 'Elven Essence', price: 15, rarity: 'Common'};
        const elven = {...staff, addedTypes: ['elven']};
        const foe = item(900, 'poisonDagger', {slot: 7, team: 2});
        const actions = play([
            {items: [{...staff, addedTypes: []}, {...brew, addedTypes: []}], potions: [essence]},
            {items: [elven, {...brew, addedTypes: []}]},
            {items: [elven, {...brew, addedTypes: []}, foe], phase: 'combat'},
            // A type gained in the combat, as from a Rainbow Rod's own effect, counts too.
            {items: [elven, {...brew, addedTypes: ['moon']}, foe], phase: 'combat', t: 4000},
            {day: 3, items: [elven, {...brew, addedTypes: ['moon']}], t: 30_000},
        ]);

        expect(actions.flatMap((action) => (action.kind === 'event' && action.event.type === 'use' ? [action.event] : [])))
            .toMatchObject([{item: 'elvenEssence', on: {item: 'petalStaff'}}]);
        expect(actions.flatMap((action) => (action.kind === 'snapshot' ? [action.snapshot.data.items[0]?.addedTypes] : []))).toContainEqual(['elven']);
        const [combat] = actions.flatMap((action) => (action.kind === 'fight' ? [action.fight] : []));
        expect(combat.items.filter((entry) => entry.team === 1).map((entry) => entry.addedTypes)).toEqual([['elven'], ['moon']]);
    });

    it('records a potion purchased into inventory even outside a regular shop shelf', () => {
        const potion = {id: 501, item: 'lesserHealthPotion', name: 'Lesser Health Potion', price: 15, rarity: 'Common'};
        const actions = play([
            {gold: 50, items: [staff], phase: 'between', potions: []},
            {gold: 35, items: [staff], phase: 'between', potions: [potion]},
        ]);

        expect(events(actions)).toEqual(['buy:lesserHealthPotion:-15']);
    });

    it('records a free reroll, which swaps the offers without touching gold or the counter', () => {
        const swapped = [offer(41, 'talon', 30), offer(42, 'hook', 25), offer(43, 'wrench', 35)];
        const actions = play([
            {offers: shop},
            {offers: swapped},
        ]);

        expect(events(actions)).toEqual(['reroll::0']);
    });

    it('counts one reroll when the charge and the new offers arrive a reading apart', () => {
        const swapped = [offer(41, 'talon', 30), offer(42, 'hook', 25), offer(43, 'wrench', 35)];
        const actions = play([
            {gold: 64, offers: shop},
            {gold: 61, offers: shop, reroll: {price: 3, rolls: 1}},
            {gold: 61, offers: swapped, reroll: {price: 3, rolls: 1}},
        ]);

        expect(events(actions)).toEqual(['reroll::-3']);
    });

    it('records an offer being frozen once, and not one that arrives frozen', () => {
        const frozen = shop.map((entry) => ({...entry, frozen: true}));
        const carried = offer(9, 'moonKnife', 30);
        const actions = play([
            {offers: shop},
            {offers: frozen},
            {offers: shop},
            {offers: frozen},
            // The next day's shelf, with an offer carried over from this one.
            {day: 3, offers: [{...carried, frozen: true}]},
        ]);

        expect(events(actions)).toEqual(['freeze:boneClub:0', 'freeze:brewToday:0', 'freeze:moonKnife:0']);
    });

    it('records a shop item dropped onto an occupied slot as a purchase and a sale', () => {
        const bow = item(700, 'regularBow', {price: 15});
        const catcher = item(701, 'dreamCatcher', {price: 35});
        const listing = offer(51, 'dreamCatcher', 35);
        const actions = play([
            {gold: 34, items: [bow, staff], offers: [...shop, listing]},
            {gold: 7, items: [staff, catcher], offers: shop},
        ]);

        expect(events(actions)).toEqual(['buy:dreamCatcher:-35', 'sell:regularBow:8']);
    });

    // Run 28, day 13: an Ice Spear sold for 25 and a Lost Fragment bought for 60 in one move.
    // The spear and the gold went in one reading; the offer left and the item came in the next.
    const spear = item(300, 'iceSpear', {stars: 1});
    const fragment = offer(9, 'lostFragment', 60);
    const bought = item(301, 'lostFragment', {slot: -2});

    it('records a swap whose new item shows a reading after the gold as a purchase and a sale', () => {
        const actions = play([
            {gold: 57, items: [staff, spear], offers: [...shop, fragment]},
            {gold: 22, items: [staff], offers: [...shop, fragment]},
            {gold: 22, items: [staff, bought], offers: shop},
            {gold: 22, items: [staff, bought], offers: shop, t: 5000},
        ]);

        expect(events(actions)).toEqual(['buy:lostFragment:-60', 'sell:iceSpear:25']);
    });

    it('waits two readings for the new item of a swap', () => {
        const actions = play([
            {gold: 57, items: [staff, spear], offers: [...shop, fragment]},
            {gold: 22, items: [staff], offers: [...shop, fragment]},
            {gold: 22, items: [staff], offers: [...shop, fragment]},
            {gold: 22, items: [staff, bought], offers: shop},
        ]);

        expect(events(actions)).toEqual(['buy:lostFragment:-60', 'sell:iceSpear:25']);
    });

    it('records an item lost and gold spent when nothing is bought within a second of them', () => {
        const actions = play([
            {gold: 57, items: [staff, spear], offers: [...shop, fragment]},
            {gold: 22, items: [staff], offers: [...shop, fragment]},
            {gold: 22, items: [staff], offers: [...shop, fragment]},
            {gold: 22, items: [staff], offers: [...shop, fragment], t: 1500},
            // What is bought later is its own purchase.
            {gold: 7, items: [staff, item(302, 'boneClub', {slot: 2})], offers: [shop[1], shop[2], fragment], t: 4000},
        ]);

        expect(events(actions)).toEqual(['lose:iceSpear:0', 'gold::-35', 'buy:boneClub:-15']);
    });

    it('does not wait for a purchase once the shop has closed', () => {
        const actions = play([
            {gold: 57, items: [staff, spear], offers: [...shop, fragment]},
            {gold: 22, items: [staff], offers: [...shop, fragment]},
            {gold: 22, items: [staff], phase: 'between'},
        ]);

        expect(events(actions)).toEqual(['lose:iceSpear:0', 'gold::-35']);
    });

    it('does not treat the shop closing as purchases', () => {
        const actions = play([
            {offers: shop},
            {offers: [], phase: 'between'},
        ]);

        expect(events(actions)).toEqual([]);
    });

    it('records a sale when an item leaves and gold rises', () => {
        const actions = play([
            {items: [staff, brew]},
            {gold: 82, items: [staff]},
        ]);

        expect(events(actions)).toEqual(['sell:brewToday:17']);
    });

    it('records a star upgrade', () => {
        const actions = play([
            {items: [staff]},
            {items: [{...staff, stars: 1}]},
        ]);

        expect(events(actions)).toEqual(['upgrade:petalStaff:0']);
    });
});

// Each of these follows a moment from a real run. Three copies of an item merge into one
// new item with a star, and the game then offers one of three items as a free reward.
describe('star upgrades', () => {
    const first = item(501, 'stormguard', {slot: 4});
    const second = item(502, 'stormguard', {slot: -2});
    const oneStar = item(503, 'stormguard', {slot: 4, stars: 1});
    const listing = offer(21, 'stormguard', 40);

    it('records the purchase that completes a set, then the upgrade, and no lost copies', () => {
        const actions = play([
            {gold: 48, items: [staff, first, second], offers: [...shop, listing]},
            {gold: 8, items: [staff, oneStar], offers: shop},
        ]);

        expect(events(actions)).toEqual(['buy:stormguard:-40', 'upgrade:stormguard:0']);
        expect(actions.find((action) => action.kind === 'event' && action.event.type === 'upgrade'))
            .toMatchObject({event: {stars: 1}});
    });

    it('records a merge that nothing was bought for, as a potion that copies an item causes', () => {
        const actions = play([
            {gold: 11, items: [staff, oneStar, first, second]},
            {gold: 11, items: [staff, item(504, 'stormguard', {slot: 4, stars: 2})]},
        ]);

        expect(events(actions)).toEqual(['upgrade:stormguard:0']);
    });

    it('records the free reward as gained at once, and its sale', () => {
        const rewards = [offer(31, 'bock', 50), offer(32, 'soulsplitter', 50), offer(33, 'trigem', 50)];
        const actions = play([
            {gold: 8, items: [staff], offers: shop},
            {gold: 8, items: [staff], offers: shop, rewards},
            {gold: 8, items: [staff, item(600, 'bock', {slot: -2})], offers: shop},
            {gold: 33, items: [staff], offers: shop},
        ]);

        // The reward's three choices are on record too, with the one taken.
        expect(events(actions)).toEqual(['choice::0', 'gain:bock:0', 'sell:bock:25']);
    });

    it('records a star bought outright before the shop opens', () => {
        const actions = play([
            {gold: 150, items: [staff], phase: 'between'},
            {gold: 125, items: [{...staff, stars: 1}], phase: 'between'},
        ]);

        expect(events(actions)).toEqual(['upgrade:petalStaff:-25']);
    });
});

describe('choices from a chest or a present', () => {
    const choices = [offer(60, 'iceSpear', 0), offer(61, 'maceStudy', 0), offer(62, 'nobleSpear', 0)];
    const recorded = (actions: Action[]): RunEvent[] => actions.flatMap((action) => (action.kind === 'event' && action.event.type === 'choice' ? [action.event] : []));
    const told = (event: RunEvent): string => `${event.item ?? '-'}: ${event.options.map((option) => `${option.key}${option.picked ? '*' : ''}`).join(' ')}`;

    it('records what was offered and what was taken, once the choices come down', () => {
        const spear = item(901, 'iceSpear');
        const actions = play([
            {items: [staff], offers: shop},
            {items: [staff], offers: shop, rewards: choices},
            {items: [staff], offers: shop, rewards: choices},
            {items: [staff, spear], offers: shop, rewards: []},
        ]);

        expect(recorded(actions).map(told)).toEqual(['-: iceSpear* maceStudy nobleSpear']);
    });

    // As seen in play: a present bought off the shelf is nowhere among the player's items,
    // and the presents open in the order they were bought.
    it('names the present each set of choices came from, in the order they were bought', () => {
        const presents = [offer(70, 'purplePresent', 20), offer(71, 'goldPresent', 25)];
        const second = [offer(63, 'flaskOfExcellence', 10), offer(64, 'goldVial', 5), offer(65, 'treasureChest', 55)];
        const third = [offer(66, 'cobaltSpear', 50), offer(67, 'doomGuide', 60)];
        const actions = play([
            {gold: 197, items: [staff], offers: presents},
            {gold: 177, items: [staff], offers: presents.slice(1)},
            {gold: 152, items: [staff], offers: []},
            {gold: 152, items: [staff], rewards: choices},
            {gold: 152, items: [staff, item(902, 'maceStudy')], rewards: second},
            {gold: 152, items: [staff, item(902, 'maceStudy'), item(903, 'treasureChest', {slot: -2})], rewards: third},
            {gold: 152, items: [staff, item(902, 'maceStudy'), item(903, 'treasureChest', {slot: -2}), item(904, 'doomGuide')], rewards: []},
        ]);

        expect(events(actions).filter((event) => event.startsWith('buy'))).toEqual(['buy:purplePresent:-20', 'buy:goldPresent:-25']);
        expect(recorded(actions).map(told)).toEqual([
            'purplePresent: iceSpear maceStudy* nobleSpear',
            'goldPresent: flaskOfExcellence goldVial treasureChest*',
            // No present was left to have opened for the third.
            '-: cobaltSpear doomGuide*',
        ]);
    });

    it('records an opened treasure chest with what was in it, not as a sale', () => {
        const chest = item(905, 'treasureChest', {name: 'Treasure Chest', slot: -2});
        const actions = play([
            {gold: 152, items: [staff, chest]},
            {gold: 180, items: [staff, item(906, 'goblet', {slot: -2}), item(907, 'goblet', {slot: -2})]},
        ]);

        expect(events(actions)).toEqual(['gain:goblet:0', 'gain:goblet:0', 'choice:treasureChest:28']);
        expect(recorded(actions).map(told)).toEqual(['treasureChest: goblet* goblet*']);
    });

    it('forgets a present that was not opened by the next day', () => {
        const actions = play([
            {gold: 100, items: [staff], offers: [offer(72, 'goldPresent', 25)]},
            {gold: 75, items: [staff], offers: []},
            {day: 3, gold: 120, items: [staff], rewards: choices},
            {day: 3, gold: 120, items: [staff, item(908, 'iceSpear')], rewards: []},
        ]);

        expect(recorded(actions).map(told)).toEqual(['-: iceSpear* maceStudy nobleSpear']);
    });

    it('takes a potion, or more stars on an item, for the choice as well', () => {
        const water = {id: 903, item: 'holyWater', name: 'Holy Water', price: 0, rarity: 'Rare'};
        const potionTaken = play([
            {items: [staff]},
            {items: [staff], rewards: [offer(63, 'holyWater', 0)]},
            {items: [staff], potions: [water], rewards: []},
        ]);
        const merged = play([
            {items: [staff]},
            {items: [staff], rewards: [offer(64, 'petalStaff', 0), offer(65, 'maceStudy', 0)]},
            {items: [{...staff, id: 904, stars: 1}], rewards: []},
        ]);

        expect(recorded(potionTaken).map(told)).toEqual(['-: holyWater*']);
        expect(recorded(merged).map(told)).toEqual(['-: petalStaff* maceStudy']);
    });

    // As read on day 3 of a run: the Noble Spear showed 0.7 s after the choices went.
    it('waits a moment for what was taken to show', () => {
        const actions = play([
            {items: [staff], phase: 'between', t: 0},
            {items: [staff], phase: 'between', rewards: choices, t: 300},
            {items: [staff], phase: 'between', t: 46_800},
            {items: [staff], phase: 'between', t: 47_100},
            {items: [staff, item(909, 'nobleSpear')], phase: 'between', t: 47_531},
            {items: [staff, item(909, 'nobleSpear')], phase: 'between', t: 49_000},
        ]);

        expect(recorded(actions).map(told)).toEqual(['-: iceSpear maceStudy nobleSpear*']);
    });

    it('records the choices once, with none taken, when the wait is over', () => {
        const gone = [{t: 600}, {t: 900}, {t: 1500}].map((at) => ({items: [staff], ...at}));
        const before = [{items: [staff], t: 0}, {items: [staff], rewards: choices, t: 300}];

        expect(recorded(play([...before, ...gone]))).toEqual([]);
        expect(recorded(play([...before, ...gone, {items: [staff], t: 1600}, {items: [staff], t: 1900}])).map(told))
            .toEqual(['-: iceSpear maceStudy nobleSpear']);
    });

    it('marks none taken when nothing new turns up, and starts over for a second set', () => {
        const second = [offer(70, 'warbow', 0), offer(71, 'bock', 0)];
        const actions = play([
            {items: [staff]},
            {items: [staff], rewards: choices},
            {items: [staff], rewards: second},
            {items: [staff, item(905, 'bock')], rewards: []},
        ]);

        expect(recorded(actions).map(told)).toEqual(['-: iceSpear maceStudy nobleSpear', '-: warbow bock*']);
    });
});

describe('items from outside the shop', () => {
    const tome = item(300, 'huntersTome', {slot: -2});

    it('counts an item once it has stayed for two seconds', () => {
        const actions = play([
            {items: [staff], phase: 'between'},
            {items: [staff, tome], phase: 'between', t: 300},
            {items: [staff, tome], phase: 'between', t: 1200},
            {items: [staff, tome], phase: 'between', t: 2400},
            {items: [staff, tome], phase: 'between', t: 3000},
        ]);

        expect(events(actions)).toEqual(['gain:huntersTome:0']);
    });

    it('ignores an item that flickers in and out, as opponent items do before a fight', () => {
        const dagger = item(400, 'poisonDagger', {slot: -2});
        const actions = play([
            {items: [staff], phase: 'between'},
            {items: [staff, dagger], phase: 'between'},
            {items: [staff, {...dagger, id: 401, slot: 7, team: 2}], phase: 'between'},
        ]);

        expect(events(actions)).toEqual([]);
    });
});

describe('fights', () => {
    const dagger = item(401, 'poisonDagger', {slot: 7, team: 2});
    const fighting = (t: number, staffCounters: Record<string, number>, daggerDamage: number, playerHp: number): Partial<Sample> => ({
        enemy           : {hp: 658 - staffCounters.poisonLog, maxHp: 658},
        enemyName       : 'Bocary',
        fatigue         : 0,
        items           : [{...staff, counters: staffCounters}, {...dagger, counters: {damageLog: daggerDamage}}],
        phase           : 'combat',
        player          : {hp: playerHp, maxHp: 500},
        t,
        totalDamage     : staffCounters.poisonLog * 10,
        totalDamageEnemy: daggerDamage,
    });

    it('keeps the highest counters seen and reads a lost life as a loss', () => {
        const actions = play([
            {items: [staff], offers: shop},
            fighting(1000, {poisonLog: 4, triggersLog: 1}, 8, 489),
            fighting(20_000, {poisonLog: 33, triggersLog: 6}, 64, 95),
            fighting(27_000, {poisonLog: 39, triggersLog: 7}, 72, -8),
            // Counters are still readable right after the fight, then reset.
            {items: [{...staff, counters: {poisonLog: 39, triggersLog: 7}}], phase: 'between', t: 27_300},
            {items: [{...staff, counters: {poisonLog: 0, triggersLog: 0}}], lives: 9, phase: 'between', t: 29_000},
        ]);

        const [fight] = fights(actions);
        expect(fights(actions)).toHaveLength(1);
        expect(fight).toMatchObject({
            day             : 2,
            durationMs      : 26_300,
            enemyName       : 'Bocary',
            playerHpEnd     : -8,
            result          : 'loss',
            totalDamage     : 390,
            totalDamageEnemy: 72,
        });
        expect(fight.items.find((entry) => entry.item === 'petalStaff')?.counters).toEqual({poisonLog: 39, triggersLog: 7});
        expect(fight.items.find((entry) => entry.item === 'poisonDagger')).toMatchObject({counters: {damageLog: 72}, team: 2});
    });

    it('keeps what fatigue dealt, and each item\'s stats as the fight began and ended', () => {
        const growing = (cooldown: number, counters: Record<string, number>): LiveItem => ({...staff, counters, stats: {cooldown}});
        const actions = play([
            {items: [growing(4, {})], offers: shop},
            {...fighting(1000, {poisonLog: 4}, 8, 489), items: [growing(4, {poisonLog: 4})]},
            {...fighting(20_000, {poisonLog: 33}, 64, 95), fatigue: 14, items: [growing(3.2, {poisonLog: 33})]},
            // After the fight fatigue reads nothing again and the game may put stats back.
            {items: [growing(4, {poisonLog: 33})], phase: 'between', t: 20_300},
            {items: [growing(4, {})], lives: 9, phase: 'between', t: 22_000},
        ]);

        const [fight] = fights(actions);
        expect(fight.fatigue).toBe(14);
        expect(fight.items.find((entry) => entry.item === 'petalStaff')).toMatchObject({before: {cooldown: 4}, stats: {cooldown: 3.2}});
    });

    it('adds the hit of fatigue that ended the fight, which no reading in combat shows', () => {
        const actions = play([
            {items: [staff]},
            fighting(1000, {poisonLog: 4}, 8, 489),
            {...fighting(20_000, {poisonLog: 33}, 64, 28), enemy: {hp: 16, maxHp: 658}, fatigue: 120},
            // The game's count is gone with the combat. Both bars are down by the next hit, of 32.
            {enemy: {hp: -16, maxHp: 658}, items: [staff], phase: 'between', player: {hp: -4, maxHp: 500}, t: 20_300, totalDamage: 330, totalDamageEnemy: 64},
            {items: [staff], phase: 'between', t: 22_000, trophies: 2},
        ]);

        expect(fights(actions)[0].fatigue).toBe(152);
    });

    it('takes the game\'s own count of fatigue when it outlasts the fight by a reading', () => {
        const actions = play([
            {items: [staff]},
            {...fighting(1000, {poisonLog: 4}, 8, 489), fatigue: 1016},
            {fatigue: 1272, items: [staff], phase: 'between', t: 1300},
            {items: [staff], phase: 'between', t: 3000, trophies: 2},
        ]);

        expect(fights(actions)[0].fatigue).toBe(1272);
    });

    it('counts what an item gains as combat starts, and tells what it keeps from what is for the fight', () => {
        const blade = (damage: number, lasting: number, counters: Record<string, number> = {}): LiveItem => ({...staff, counters, lasting: {damage: lasting}, stats: {damage}});
        const actions = play([
            {items: [blade(40, 40)], offers: shop},
            // Out of sight while the fight loads, then already grown in the first reading of it.
            {items: [], phase: 'between', t: 600},
            {...fighting(1000, {poisonLog: 4}, 8, 489), items: [blade(65, 65, {poisonLog: 4})]},
            {...fighting(20_000, {poisonLog: 33}, 64, 95), items: [blade(185, 65, {poisonLog: 33})]},
            // The fight-only part is gone again once it is over.
            {items: [blade(65, 65, {poisonLog: 33})], phase: 'between', t: 20_300},
            {items: [blade(65, 65)], lives: 9, phase: 'between', t: 22_000},
        ]);

        expect(fights(actions)[0].items.find((entry) => entry.item === 'petalStaff')).toMatchObject({before: {damage: 40}, lasting: {damage: 65}, stats: {damage: 185}});
    });

    it('times a fight on its own clock, which runs twice as fast at double speed', () => {
        const timed = (speed: number): FightRecord => fights(play([
            {items: [staff], offers: shop},
            {...fighting(1000, {poisonLog: 4}, 8, 489), speed},
            {...fighting(11_000, {poisonLog: 33}, 64, 95), speed},
            {...fighting(21_000, {poisonLog: 39}, 72, -8), speed},
            {items: [staff], lives: 9, phase: 'between', t: 23_000},
        ]))[0];

        expect(timed(1).fightMs).toBe(20_000);
        expect(timed(2).fightMs).toBe(40_000);
    });

    it('records cumulative damage checkpoints along the fight\'s own clock, including at double speed', () => {
        const actions = play([
            {items: [staff], offers: shop},
            {...fighting(1000, {poisonLog: 0}, 0, 500), speed: 2, totalDamage: 0, totalDamageEnemy: 0},
            {...fighting(1300, {poisonLog: 3}, 30, 480), speed: 2, totalDamage: 30, totalDamageEnemy: 20},
            {...fighting(2000, {poisonLog: 12}, 120, 400), speed: 2, totalDamage: 120, totalDamageEnemy: 100},
            {...fighting(3000, {poisonLog: 30}, 300, 200), speed: 2, totalDamage: 300, totalDamageEnemy: 300},
            {items: [staff], phase: 'between', t: 3500, totalDamage: 450, totalDamageEnemy: 320, trophies: 2},
        ]);

        expect(fights(actions)[0].pace).toEqual([
            {dealt: 120, enemyHp: 646, ms: 2000, playerHp: 400, taken: 100},
            {dealt: 450, enemyHp: 628, ms: 4000, playerHp: 200, taken: 320},
        ]);
    });

    it('keeps a fight\'s counters when a later reading no longer has them', () => {
        const actions = play([
            {items: [staff]},
            fighting(1000, {poisonLog: 4, triggersLog: 2}, 8, 489),
            {items: [staff], phase: 'between', t: 9000, trophies: 2},
        ]);

        const [fight] = fights(actions);
        expect(fight.items.find((entry) => entry.item === 'petalStaff')?.counters).toEqual({poisonLog: 4, triggersLog: 2});
    });

    it('takes the final totals and the last blow from the reading just after combat', () => {
        const actions = play([
            {items: [staff]},
            fighting(1000, {poisonLog: 4}, 64, 95),
            // Combat has just ended: the totals are final and the bar shows the killing blow.
            {items: [staff], phase: 'between', player: {hp: -139, maxHp: 500}, t: 2000, totalDamage: 1843, totalDamageEnemy: 80},
            // A moment later everything is cleared and the bar has refilled.
            {items: [staff], lives: 7, phase: 'between', t: 4000},
        ]);

        expect(fights(actions)).toMatchObject([{playerHpEnd: -139, result: 'loss', totalDamage: 1843, totalDamageEnemy: 80}]);
    });

    it('takes the last ticks of status damage from the readings just after combat', () => {
        const dots = (burn: number, shock: number): {bleed: number; burn: number; poison: number; shock: number} => ({bleed: 0, burn, poison: 0, shock});
        const actions = play([
            {items: [staff]},
            {...fighting(1000, {poisonLog: 4}, 64, 95), enemy: {dots: dots(40, 0), hp: 618, maxHp: 658}, player: {dots: dots(15, 280), hp: 95, maxHp: 500}},
            // The bars still stand, with the ticks that landed as the combat ended.
            {enemy: {dots: dots(44, 0), hp: -30, maxHp: 658}, items: [staff], phase: 'between', player: {dots: dots(15, 300), hp: 75, maxHp: 500}, t: 1300},
            // Then the player's bar is made anew for the next day and reads nothing.
            {items: [staff], phase: 'between', player: {dots: dots(0, 0), hp: 500, maxHp: 500}, t: 3000, trophies: 2},
        ]);

        expect(fights(actions)).toMatchObject([{enemyDots: dots(44, 0), playerDots: dots(15, 300)}]);
    });

    it('reads a gained trophy as a win', () => {
        const actions = play([
            {items: [staff]},
            fighting(1000, {poisonLog: 4}, 8, 489),
            {items: [staff], phase: 'between', t: 9000, trophies: 2},
        ]);

        expect(fights(actions).map((fight) => fight.result)).toEqual(['win']);
    });

    it('falls back to the health bars when lives and trophies never move', () => {
        const actions = play([
            {items: [staff]},
            fighting(1000, {poisonLog: 4}, 8, -3),
            {items: [staff], phase: 'between', t: 2000},
            {items: [staff], phase: 'between', t: 18_000},
        ]);

        expect(fights(actions).map((fight) => fight.result)).toEqual(['loss']);
    });

    // Both sides at or below nothing, as fatigue leaves them. Every such combat on record
    // was a win: a trophy came, 6.2 and 8.5 s later in the two that were stored as losses.
    const bothFall = {...fighting(1000, {poisonLog: 4}, 8, -20), enemy: {hp: -87, maxHp: 658}};
    const results = (actions: Action[]): string[] => actions.flatMap((action) => (action.kind === 'result' ? [`${action.result}@${String(action.startedAt)}`] : []));

    it('waits for the trophy when both sides fall, however long the game takes over it', () => {
        const actions = play([
            {items: [staff]},
            bothFall,
            {items: [staff], phase: 'between', t: 2000},
            {items: [staff], phase: 'between', t: 8000},
            {items: [staff], phase: 'between', t: 10_500, trophies: 2},
        ]);

        expect(fights(actions).map((fight) => fight.result)).toEqual(['win']);
        expect(results(actions)).toEqual([]);
    });

    it('reads both sides falling as a win when lives and trophies never move', () => {
        const actions = play([
            {items: [staff]},
            bothFall,
            {items: [staff], phase: 'between', t: 2000},
            {day: 3, items: [staff], phase: 'between', t: 4000},
        ]);

        expect(fights(actions).map((fight) => fight.result)).toEqual(['win']);
    });

    it('corrects a result told from the health bars when a life is lost after all', () => {
        const actions = play([
            {items: [staff]},
            bothFall,
            {items: [staff], phase: 'between', t: 2000},
            // The game is slow to move on, and the bars have to speak for the result.
            {items: [staff], phase: 'between', t: 18_000},
            {items: [staff], lives: 9, phase: 'between', t: 25_000},
            {day: 3, items: [staff], lives: 9, phase: 'between', t: 25_600},
        ]);

        expect(fights(actions).map((fight) => fight.result)).toEqual(['win']);
        expect(results(actions)).toEqual(['loss@1000']);
    });

    it('leaves a result told from the health bars alone when the trophy agrees with it', () => {
        const actions = play([
            {items: [staff]},
            bothFall,
            {items: [staff], phase: 'between', t: 2000},
            {items: [staff], phase: 'between', t: 18_000},
            {items: [staff], phase: 'between', t: 25_000, trophies: 2},
        ]);

        expect(fights(actions).map((fight) => fight.result)).toEqual(['win']);
        expect(results(actions)).toEqual([]);
    });

    it('corrects a result by the trophy that arrives with the next day', () => {
        const actions = play([
            {items: [staff]},
            fighting(1000, {poisonLog: 4}, 8, 489),
            {items: [staff], phase: 'between', t: 2000},
            {items: [staff], phase: 'between', t: 18_000},
            {day: 3, items: [staff], phase: 'between', t: 25_000, trophies: 2},
        ]);

        expect(fights(actions).map((fight) => fight.result)).toEqual(['unknown']);
        expect(results(actions)).toEqual(['win@1000']);
    });

    it('does not put a life lost on a later day down to a fight that is over', () => {
        const actions = play([
            {items: [staff]},
            bothFall,
            {items: [staff], phase: 'between', t: 2000},
            {items: [staff], phase: 'between', t: 18_000},
            {day: 3, items: [staff], phase: 'between', t: 25_000},
            {day: 3, items: [staff], lives: 9, phase: 'shop', t: 30_000},
        ]);

        expect(results(actions)).toEqual([]);
    });

    it('does not log gold that moves during a fight as an event', () => {
        const actions = play([
            {items: [staff]},
            {...fighting(1000, {poisonLog: 4}, 8, 489), gold: 70},
        ]);

        expect(events(actions)).toEqual([]);
    });
});

describe('days', () => {
    it('labels gold arriving just after a new day as income', () => {
        const actions = play([
            {gold: 30, phase: 'between'},
            {day: 3, gold: 30, phase: 'between', t: 1000},
            {day: 3, gold: 75, phase: 'between', t: 1600},
            {day: 3, gold: 80, phase: 'between', t: 9000},
        ]);

        expect(events(actions)).toEqual(['income::45', 'gold::5']);
    });
});

describe('run end', () => {
    it('finishes the run on the end screen and does not reopen it while that screen stays up', () => {
        const actions = play([
            {day: 12, lives: 4, trophies: 9},
            {day: 12, endScreen: true, lives: 4, phase: 'end', trophies: 10},
            {day: 12, endScreen: true, lives: 4, phase: 'end', trophies: 10},
            {inRun: false, lastMatch: 'blob', phase: 'menu', rating: 6540},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(1);
        expect(ends(actions)).toHaveLength(1);
        expect(ends(actions)[0]).toMatchObject({complete: true, day: 12, lives: 4, trophies: 10});
        expect(actions.at(-1)).toEqual({blob: 'blob', kind: 'match'});
    });

    it('records no run when it first sees the game on the end screen of one', () => {
        const actions = play([
            {day: 13, endScreen: true, lastMatch: 'blob', lives: 4, phase: 'end', trophies: 10},
            {day: 13, endScreen: true, lastMatch: 'blob', lives: 4, phase: 'end', trophies: 10},
            {inRun: false, lastMatch: 'blob', phase: 'menu'},
            {day: 1, gold: 55, lives: 10, phase: 'between', trophies: 0},
        ]);

        // The game's record of the finished run is passed on once; the next run starts normally.
        expect(actions.slice(0, 2)).toEqual([{blob: 'blob', kind: 'match'}, expect.objectContaining({kind: 'start'})]);
        expect(ends(actions)).toEqual([]);
    });

    it('keeps recording through the moment the game drops out of sight as a fight loads', () => {
        const actions = play([
            {day: 3, gold: 16, offers: shop},
            {day: 3, gold: 16, inRun: false, phase: 'menu'},
            {day: 3, gold: 16, phase: 'between'},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(1);
        expect(ends(actions)).toEqual([]);
    });

    it('closes a run and opens another when the day or the trophies go backwards', () => {
        const actions = play([
            {day: 6, lives: 5, trophies: 3},
            {day: 1, gold: 55, lives: 10, phase: 'between', trophies: 0},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(2);
        expect(ends(actions)).toHaveLength(1);
        expect(ends(actions)[0]).toMatchObject({complete: false, day: 6, lives: 5, trophies: 3});
    });

    it('opens no run when quitting to the menu puts the day, trophies and lives back', () => {
        const actions = play([
            {day: 9, items: [staff], offers: shop, trophies: 6},
            {day: 13, endScreen: true, items: [staff], lives: 0, phase: 'end', trophies: 7},
            // The game resets its numbers a moment before the run drops out of sight.
            {day: 1, endScreen: false, items: [], lives: 10, mode: 'casual', phase: 'between', trophies: 0},
            {day: 1, endScreen: false, inRun: false, items: [], lives: 10, phase: 'menu', trophies: 0},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(1);
    });

    it('opens no run on a last empty reading as the game shuts down after the menu', () => {
        const actions = play([
            {day: 13, lives: 5, trophies: 10},
            {day: 13, endScreen: true, lives: 5, phase: 'end', trophies: 10},
            {day: 1, inRun: false, items: [], lives: 10, packs: [], phase: 'menu', trophies: 0},
            {day: 1, items: [], lives: 10, packs: [], phase: 'between', trophies: 0},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(1);
    });

    it('closes a run left early with its own numbers when an empty reading comes first', () => {
        const actions = play([
            {day: 5, lives: 7, trophies: 3},
            {day: 1, items: [], lives: 10, packs: [], phase: 'between', trophies: 0},
            {day: 1, inRun: false, items: [], lives: 10, packs: [], phase: 'menu', t: 5000, trophies: 0},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(1);
        expect(ends(actions)).toHaveLength(1);
        expect(ends(actions)[0]).toMatchObject({complete: false, day: 5, lives: 7, trophies: 3});
    });

    it('opens a run as soon as its packs are read, before its first shop', () => {
        const actions = play([
            {day: 1, inRun: false, items: [], packs: [], phase: 'menu'},
            {day: 1, items: [], packs: [], phase: 'between'},
            {day: 1, items: [], packs: ['arcane'], phase: 'between'},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(1);
    });

    it('opens a new run straight from the end screen without seeing the menu, while still ignoring post-win Oak fights', () => {
        const actions = play([
            {day: 10, lives: 4, trophies: 9},
            {day: 10, endScreen: true, lives: 4, phase: 'end', trophies: 10},
            // Bonus Oak fight from the end screen keeps the finished day and trophies.
            {day: 10, endScreen: false, lives: 4, phase: 'combat', trophies: 10},
            {day: 10, endScreen: true, lives: 4, phase: 'end', trophies: 10},
            // Starting a new run directly (no menu frame observed in between) resets to day 1.
            {day: 1, endScreen: false, gold: 55, lives: 10, phase: 'shop', trophies: 0},
        ]);

        expect(actions.filter((action) => action.kind === 'start')).toHaveLength(2);
        expect(ends(actions)).toHaveLength(1);
    });

    it('leaves a run unfinished when the player goes back to the menu mid-run', () => {
        const actions = play([
            {day: 5, lives: 7, trophies: 3},
            {inRun: false, phase: 'menu'},
            {inRun: false, phase: 'menu', t: 5000},
        ]);

        expect(ends(actions)[0]).toMatchObject({complete: false, day: 5, lives: 7, trophies: 3});
    });

    it('counts a run as finished when it ends with no lives left', () => {
        const actions = play([
            {day: 9, lives: 1, trophies: 6},
            {day: 9, lives: 0, phase: 'between', trophies: 6},
            {inRun: false, phase: 'menu'},
            {inRun: false, phase: 'menu', t: 5000},
        ]);

        expect(ends(actions)[0]).toMatchObject({complete: true, lives: 0});
    });

    it('reports the game\'s newest match record only when it changes', () => {
        const actions = play([
            {inRun: false, lastMatch: 'old', phase: 'menu'},
            {inRun: false, lastMatch: 'old', phase: 'menu'},
            {inRun: false, lastMatch: 'new', phase: 'menu'},
        ]);

        expect(actions).toEqual([{blob: 'old', kind: 'match'}, {blob: 'new', kind: 'match'}]);
    });
});

// From a real run: three characters between days, Count Vlado chosen a moment later, and
// his two skills on screen for about a second before one was taken.
describe('endless', () => {
    const dagger = item(401, 'poisonDagger', {slot: 7, team: 2});
    // A run decided on day 13 with its tenth trophy, the end screen staying up from there on.
    const decided: Partial<Sample>[] = [
        {day: 13, gold: 61, items: [staff], phase: 'between', trophies: 9},
        {day: 13, endScreen: true, gold: 61, items: [staff], phase: 'end', trophies: 10},
    ];
    const on = (day: number, more: Partial<Sample>): Partial<Sample> => ({day, endScreen: true, gold: 126, items: [staff, brew], phase: 'end', trophies: 10, ...more});
    const kinds = (actions: Action[]): string[] => actions.map((action) => action.kind);

    it('carries a decided run on through the days played after it, and leaves what it was decided on alone', () => {
        const actions = play([
            ...decided,
            // The day moves on behind the end screen before the next shop opens.
            {day: 14, endScreen: true, gold: 61, items: [staff], phase: 'end', trophies: 10},
            on(14, {gold: 161, items: [staff], offers: shop, phase: 'shop'}),
            on(14, {offers: [shop[0], shop[2]], phase: 'shop'}),
            on(14, {enemy: {hp: 400, maxHp: 658}, enemyName: 'Bocary', items: [staff, brew, dagger], phase: 'combat', totalDamage: 258}),
            on(14, {enemy: {hp: -4, maxHp: 658}, enemyName: 'Bocary', items: [staff, brew, dagger], phase: 'combat', totalDamage: 662}),
            on(14, {}),
            on(15, {}),
            {inRun: false, phase: 'menu', t: 10_000},
            {inRun: false, phase: 'menu', t: 14_000},
        ]);
        const from = actions.findIndex((action) => action.kind === 'endless');

        expect(ends(actions)).toHaveLength(1);
        expect(ends(actions)[0]).toMatchObject({complete: true, day: 13, trophies: 10});
        expect(actions[from]).toMatchObject({day: 14, kind: 'endless', packs: ['moon', 'witch']});
        expect(kinds(actions.slice(0, from))).toContain('end');
        expect(kinds(actions.slice(from + 1)).filter((kind) => !['event', 'snapshot'].includes(kind))).toEqual(['fight', 'left']);
        expect(events(actions.slice(from))).toEqual(['income::100', 'buy:brewToday:-35']);
        expect(fights(actions)).toMatchObject([{day: 14, enemyName: 'Bocary', result: 'win'}]);
    });

    it('reads nothing into the day moving on behind an end screen that is then left', () => {
        const actions = play([
            ...decided,
            {day: 14, endScreen: true, gold: 61, items: [staff], phase: 'end', trophies: 10},
            {inRun: false, phase: 'menu', t: 10_000},
        ]);

        expect(kinds(actions)).not.toContain('endless');
        expect(kinds(actions)).not.toContain('left');
    });

    it('takes up endless play it comes in on, from the next day that opens', () => {
        const actions = play([
            on(15, {phase: 'shop'}),
            on(15, {}),
            on(16, {gold: 226, offers: shop, phase: 'shop'}),
            on(16, {gold: 211, offers: shop.slice(1), phase: 'shop'}),
        ]);

        expect(kinds(actions)).not.toContain('start');
        expect(actions.find((action) => action.kind === 'endless')).toMatchObject({day: 16});
        expect(events(actions)).toEqual(['buy:boneClub:-15']);
    });

    it('closes endless and opens the next run when one begins without the menu being seen', () => {
        const actions = play([
            ...decided,
            on(14, {offers: shop, phase: 'shop'}),
            // Quitting puts the numbers back a moment before a new run has a shop.
            {day: 1, gold: 55, items: [], lives: 10, phase: 'between', trophies: 0},
            {day: 1, gold: 55, items: [], lives: 10, offers: shop, phase: 'shop', trophies: 0},
        ]);

        expect(kinds(actions).filter((kind) => ['end', 'endless', 'left', 'start'].includes(kind))).toEqual(['start', 'end', 'endless', 'left', 'start']);
    });
});

describe('encounters', () => {
    const vlado: EncounterCharacter = {id: 700, key: 'chooseDraven', name: 'Count Vlado', skills: ['Gain Amulet', 'Cursed Item']};
    const lyra: EncounterCharacter = {id: 701, key: 'chooseLyra', name: 'Lyra', skills: ['Restoration', 'Free Rolls']};
    const celestia: EncounterCharacter = {id: 702, key: 'chooseCelestia', name: 'Celestia', skills: ['Life Surge', 'Request Artifact']};
    const bishop: EncounterCharacter = {id: 720, key: 'chooseBishop', name: 'Bishop', skills: ['Benediction', 'Ascendence']};
    const amulet: EncounterSkill = {id: 710, key: 'gainHisAmulet', name: 'Gain Amulet', text: 'Gain a 1-Star Nightquill.'};
    const cursed: EncounterSkill = {id: 711, key: 'cursedArtifact', name: 'Cursed Item', text: 'Discover a Cursed Item.'};
    const benediction: EncounterSkill = {id: 730, key: 'benediction', name: 'Benediction', text: null};
    const ascendence: EncounterSkill = {id: 731, key: 'ascendence', name: 'Ascendence', text: null};

    const between = (characters: EncounterCharacter[], skills: EncounterSkill[]): Partial<Sample> => ({encounter: {characters, skills}, phase: 'between'});

    const encounters = (actions: Action[]): RunEvent[] => actions
        .flatMap((action) => (action.kind === 'event' && action.event.type === 'encounter' ? [action.event] : []));

    it('records the chosen character with the two skills they offer', () => {
        const actions = play([
            between([], []),
            between([vlado, lyra, celestia], []),
            between([lyra, celestia], [amulet, cursed]),
            between([], []),
        ]);

        expect(encounters(actions)).toEqual([{
            day    : 2,
            gold   : 0,
            item   : null,
            name   : 'Count Vlado',
            options: [
                {key: 'gainHisAmulet', name: 'Gain Amulet', picked: false, text: 'Gain a 1-Star Nightquill.'},
                {key: 'cursedArtifact', name: 'Cursed Item', picked: false, text: 'Discover a Cursed Item.'},
            ],
            stars: 0,
            t    : 600,
            type : 'encounter',
        }]);
    });

    it('records an encounter with a single character', () => {
        const actions = play([
            between([], []),
            between([bishop], []),
            between([], [benediction, ascendence]),
            between([], []),
        ]);

        expect(encounters(actions)).toMatchObject([{name: 'Bishop', options: [{key: 'benediction'}, {key: 'ascendence'}]}]);
    });

    it('records the skills once however long they stay on screen', () => {
        const actions = play([
            between([vlado, lyra, celestia], []),
            between([lyra, celestia], [amulet, cursed]),
            between([lyra, celestia], [amulet, cursed]),
            between([], [amulet, cursed]),
            between([], [amulet, cursed]),
            between([], []),
        ]);

        expect(encounters(actions)).toHaveLength(1);
    });

    it('records nothing while the characters stand, or have only just gone', () => {
        const actions = play([
            between([], []),
            between([vlado, lyra, celestia], []),
            between([vlado, lyra, celestia], []),
            between([], []),
            between([], []),
        ]);

        expect(encounters(actions)).toEqual([]);
    });

    // A skill can be taken before a reading has seen the pair. The character chosen leaves at
    // once and the others stand a moment longer, as was watched on days 4, 6 and 9 of a run.
    it('records an encounter whose skills were never read, from the character that left first', () => {
        const actions = play([
            between([], []),
            between([vlado, lyra, celestia], []),
            between([lyra, celestia], []),
            between([lyra, celestia], []),
            between([], []),
            {...between([], []), t: 3500},
            {...between([], []), t: 9000},
        ]);

        expect(encounters(actions)).toEqual([{
            day    : 2,
            gold   : 0,
            item   : null,
            name   : 'Count Vlado',
            // The skills this character offers, under the names the game's record uses.
            options: [
                {key: 'cursedArtifact', name: 'cursedArtifact', picked: false, text: null},
                {key: 'gainHisAmulet', name: 'gainHisAmulet', picked: false, text: null},
            ],
            stars: 0,
            t    : 3500,
            type : 'encounter',
        }]);
    });

    it('records an encounter with a single character whose skills were never read', () => {
        const actions = play([
            between([bishop], []),
            between([], []),
            {...between([], []), t: 2700},
        ]);

        expect(encounters(actions)).toMatchObject([{name: 'Bishop', options: [{key: 'exaltation', picked: false}, {key: 'benediction', picked: false}]}]);
    });

    it('names every character offered, and no skills, when it cannot tell which was chosen', () => {
        const actions = play([
            between([vlado, lyra], []),
            between([], []),
            {...between([], []), t: 2700},
        ]);

        expect(encounters(actions)).toMatchObject([{name: 'Count Vlado or Lyra', options: []}]);
    });

    it('records a character it has no skills on file for by name alone', () => {
        const stranger: EncounterCharacter = {id: 740, key: 'chooseStranger', name: 'Stranger', skills: ['One', 'Other']};
        const actions = play([
            between([stranger], []),
            between([], []),
            {...between([], []), t: 2700},
        ]);

        expect(encounters(actions)).toMatchObject([{name: 'Stranger', options: []}]);
    });

    it('does not take the characters passed over, who stand on after the skills are read, for another encounter', () => {
        const actions = play([
            between([vlado, lyra], []),
            between([lyra], [amulet, cursed]),
            between([lyra], []),
            between([], []),
            {...between([], []), t: 4000},
            {...between([], []), t: 9000},
        ]);

        expect(encounters(actions).map((event) => event.name)).toEqual(['Count Vlado']);
    });

    it('still reads the skills when they show up after the characters have gone, and records them once', () => {
        const actions = play([
            between([vlado, lyra], []),
            between([lyra], []),
            between([], []),
            {...between([], [amulet, cursed]), t: 1500},
            {...between([], []), t: 1800},
            {...between([], []), t: 9000},
        ]);

        expect(encounters(actions)).toMatchObject([{name: 'Count Vlado', options: [{name: 'Gain Amulet'}, {name: 'Cursed Item'}]}]);
    });

    it('remembers the chosen character when the skills show up a reading late', () => {
        const actions = play([
            between([vlado, lyra, celestia], []),
            between([lyra, celestia], []),
            between([], []),
            between([], [amulet, cursed]),
        ]);

        expect(encounters(actions)).toMatchObject([{name: 'Count Vlado'}]);
    });

    it('names the character that offers both skills when another offers one of them', () => {
        const rival: EncounterCharacter = {...lyra, skills: ['Cursed Item', 'Free Rolls']};
        const actions = play([
            between([rival, vlado, celestia], []),
            between([rival, celestia], [cursed, amulet]),
        ]);

        expect(encounters(actions)).toMatchObject([{name: 'Count Vlado'}]);
    });

    it('leaves the name out when the character was never seen', () => {
        const actions = play([
            between([], []),
            between([], [amulet, cursed]),
        ]);

        expect(encounters(actions)).toMatchObject([{name: null, options: [{name: 'Gain Amulet'}, {name: 'Cursed Item'}]}]);
    });

    it('records each encounter of a run, with only its own characters to name it by', () => {
        const actions = play([
            between([vlado, lyra, celestia], []),
            between([lyra, celestia], [amulet, cursed]),
            between([], []),
            {day: 3, phase: 'between'},
            // A skill with the same name comes back without the character who offers it.
            {...between([], [{...cursed, id: 811}, {...benediction, id: 830}]), day: 3},
            {...between([bishop], []), day: 4},
            {...between([], [benediction, ascendence]), day: 4},
        ]);

        expect(encounters(actions).map((event) => [event.day, event.name])).toEqual([[2, 'Count Vlado'], [3, null], [4, 'Bishop']]);
    });

    it('gives every other event no options', () => {
        const actions = play([
            {items: [staff], offers: shop},
            {gold: 30, items: [staff, brew], offers: [shop[0], shop[2]]},
        ]);
        const others = actions.flatMap((action) => (action.kind === 'event' ? [action.event] : []));

        expect(others.map((event) => event.type)).toEqual(['offer', 'offer', 'offer', 'buy']);
        expect(others.every((event) => event.options.length === 0)).toBe(true);
    });
});
