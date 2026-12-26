import {describe, expect, it} from 'vitest';

import type {FightRecord, LiveItem, RunEvent, Sample, SpecialSlot} from '../../../src/shared/live';

import {barSegments, barTotal, damageDealt, damagePace, describeDayFight, describeFight, fightBolts, fightFatigue, healthPace, isOak, isOutOfSight, itemDamage, joinEvents, livesLost, recentReadings, starsFromNextCopy, uncreditedDots} from '../../../src/renderer/lib/stage';

const item = (id: number, key: string, stars = 0): LiveItem => ({base: {}, buffs: [], counters: {}, id, item: key, name: key, price: 0, rarity: null, slot: id, stars, stats: {}, team: 1});

const reading = (t: number, player: number, enemy: number, overrides: Partial<Sample> = {}): Sample => ({
    conceding       : false,
    day             : 2,
    encounter       : {characters: [], skills: []},
    endScreen       : false,
    enemy           : {hp: enemy, maxHp: 1000},
    enemyName       : 'Maelle',
    fatigue         : 0,
    gold            : 0,
    income          : 0,
    inRun           : true,
    items           : [item(1, 'petalStaff')],
    lastMatch       : null,
    level           : 1,
    lives           : 10,
    luck            : 0,
    maxHp           : 1000,
    mode            : 'casual',
    offers          : [],
    packs           : [],
    perk            : null,
    phase           : 'combat',
    player          : {hp: player, maxHp: 1000},
    potions         : [],
    rating          : null,
    reroll          : null,
    rewards         : [],
    slots           : [],
    speed           : 1,
    t,
    totalDamage     : 0,
    totalDamageEnemy: 0,
    totalEnemyRating: null,
    trophies        : 0,
    xp              : 0,
    xpMax           : 0,
    ...overrides,
});

const collect = (samples: Sample[]): Sample[] => samples.reduce<Sample[]>(recentReadings, []);

describe('isOak', () => {
    it('knows the Oak by a health bar that holds nothing', () => {
        expect(isOak(reading(0, 1000, 0, {enemy: {hp: 0, maxHp: 0}, enemyName: null}))).toBe(true);
    });

    it('does not take a beaten opponent, or none at all, for the Oak', () => {
        expect(isOak(reading(0, 1000, 0))).toBe(false);
        expect(isOak(reading(0, 1000, 0, {enemy: null}))).toBe(false);
    });
});

describe('damagePace', () => {
    it('measures the damage each side deals a second, from the health the other side loses', () => {
        expect(damagePace(collect([reading(0, 1000, 1000), reading(2000, 800, 900)]))).toEqual({enemy: 100, player: 50});
    });

    it('counts the fight\'s own seconds, which pass twice as fast at double speed', () => {
        expect(damagePace(collect([reading(0, 1000, 1000, {speed: 2}), reading(2000, 800, 900, {speed: 2})]))).toEqual({enemy: 50, player: 25});
    });

    it('takes the game\'s own total when it is the larger, as when a shield soaks the damage', () => {
        const samples = [reading(0, 1000, 1000), reading(2000, 1000, 1000, {totalDamage: 300, totalDamageEnemy: 80})];

        expect(damagePace(collect(samples))).toEqual({enemy: 40, player: 150});
    });

    it('never goes below zero while a side heals', () => {
        expect(damagePace(collect([reading(0, 800, 900), reading(2000, 900, 1000)]))).toEqual({enemy: 0, player: 0});
    });

    it('looks no further back than a few seconds, and not into another fight', () => {
        const samples = [reading(0, 1000, 1000), reading(5000, 500, 900), reading(7000, 400, 700)];

        expect(damagePace(collect(samples))).toEqual({enemy: 50, player: 100});
        expect(damagePace(collect([samples[1], reading(7000, 1000, 1000, {day: 3})]))).toBeNull();
    });

    it('says nothing until there is a second to measure, or outside a fight', () => {
        expect(damagePace(collect([reading(0, 1000, 1000), reading(400, 900, 1000)]))).toBeNull();
        expect(collect([reading(0, 1000, 1000), reading(2000, 900, 900, {phase: 'shop'})])).toEqual([]);
    });
});

describe('healthPace', () => {
    it('measures signed net health change a second for each side, including healing gains', () => {
        expect(healthPace(collect([reading(0, 800, 1000), reading(2000, 900, 840)]))).toEqual({enemy: -80, player: 50});
    });

    it('reads zero when shields or healing hold health steady despite incoming damage', () => {
        const samples = [reading(0, 1000, 1000), reading(2000, 1000, 1000, {totalDamage: 300, totalDamageEnemy: 200})];

        expect(healthPace(collect(samples))).toEqual({enemy: 0, player: 0});
    });

    it('scales by combat speed', () => {
        expect(healthPace(collect([reading(0, 1000, 1000, {speed: 2}), reading(2000, 800, 900, {speed: 2})]))).toEqual({enemy: -25, player: -50});
    });

    it('says nothing until there is a second to measure', () => {
        expect(healthPace(collect([reading(0, 1000, 1000), reading(400, 900, 1000)]))).toBeNull();
    });
});

describe('damageDealt', () => {
    it('reads a side\'s damage from the health the other has lost, less what fatigue took', () => {
        expect(damageDealt(reading(0, 700, 400, {fatigue: 56, totalDamage: 300, totalDamageEnemy: 100}))).toEqual({enemy: 244, player: 544});
    });

    it('keeps the game\'s own total when healing hides the damage', () => {
        expect(damageDealt(reading(0, 1000, 950, {fatigue: 8, totalDamage: 300, totalDamageEnemy: 120}))).toEqual({enemy: 120, player: 300});
    });

    it('adds the poison the player has taken, which the game\'s total for the opponent leaves out', () => {
        const poisoned = {dots: {bleed: 0, burn: 30, poison: 200, shock: 0}, hp: 900, maxHp: 1000};

        expect(damageDealt(reading(0, 0, 950, {player: poisoned, totalDamage: 300, totalDamageEnemy: 120}))).toEqual({enemy: 320, player: 300});
        // The health lost shows the poison too, so it is not added to that.
        expect(damageDealt(reading(0, 0, 950, {player: {...poisoned, hp: 600}, totalDamage: 300, totalDamageEnemy: 120}))).toEqual({enemy: 400, player: 300});
    });
});

describe('damagePace with fatigue', () => {
    it('leaves fatigue out of both sides\' damage a second', () => {
        const samples = [reading(0, 1000, 1000), reading(2000, 800, 900, {fatigue: 40})];

        expect(damagePace(collect(samples))).toEqual({enemy: 80, player: 30});
    });
});

describe('isOutOfSight', () => {
    const before = reading(0, 1, 1, {phase: 'shop'});

    it('tells a covered run from one with nothing in it', () => {
        expect(isOutOfSight(before, reading(1, 1, 1, {items: [], phase: 'between'}))).toBe(true);
        expect(isOutOfSight(before, reading(1, 1, 1, {items: [], phase: 'shop'}))).toBe(false);
        expect(isOutOfSight(before, reading(1, 1, 1, {phase: 'between'}))).toBe(false);
        expect(isOutOfSight(null, reading(1, 1, 1, {items: [], phase: 'between'}))).toBe(false);
    });
});

describe('star upgrades', () => {
    it('takes three plain copies for one star, and a second starred copy for two', () => {
        const items = [item(1, 'dreamCatcher'), item(2, 'dreamCatcher'), item(3, 'morningStar', 1), item(4, 'morningStar'), item(5, 'morningStar'), item(6, 'goblet')];

        expect(starsFromNextCopy(items, 'dreamCatcher')).toBe(1);
        expect(starsFromNextCopy(items, 'morningStar')).toBe(2);
        expect(starsFromNextCopy(items, 'goblet')).toBeNull();
    });
});

describe('describeFight', () => {
    const fight: FightRecord = {day: 1, durationMs: 9200, enemyHpEnd: 0, enemyMaxHp: 500, enemyName: null, fatigue: 0, items: [], playerHpEnd: 300, playerMaxHp: 500, result: 'win', startedAt: 0, totalDamage: 0, totalDamageEnemy: 0};

    it('says how long it took and how close it was', () => {
        expect(describeFight(fight)).toBe('Won in 9 seconds with 60% health left');
        expect(describeFight({...fight, enemyHpEnd: 100, result: 'loss'})).toBe('Lost in 9 seconds, they had 20% health left');
        expect(describeFight({...fight, playerHpEnd: null})).toBe('Won in 9 seconds');
        expect(describeFight({...fight, durationMs: 900, result: 'unknown'})).toBe('Not seen to the end, after 1 second');
    });
});

describe('describeDayFight', () => {
    const fight: FightRecord = {day: 1, durationMs: 9200, enemyHpEnd: 0, enemyMaxHp: 500, enemyName: 'Maelle', fatigue: 0, items: [], playerHpEnd: 300, playerMaxHp: 500, result: 'win', startedAt: 0, totalDamage: 0, totalDamageEnemy: 0};

    it('names the opponent and the result, going by the day\'s last fight', () => {
        expect(describeDayFight([fight])).toEqual({opponent: 'Maelle', words: 'Beat'});
        expect(describeDayFight([fight, {...fight, enemyName: 'Bocary', result: 'loss'}])).toEqual({opponent: 'Bocary', words: 'Lost to'});
        expect(describeDayFight([{...fight, enemyName: null, result: 'unknown'}])).toEqual({opponent: null, words: 'Fought an opponent'});
        expect(describeDayFight([])).toBeNull();
    });
});

describe('joinEvents', () => {
    it('adds only what is newer than the record', () => {
        const event = (t: number): RunEvent => ({day: 1, gold: 0, item: null, name: null, options: [], stars: 0, t, type: 'reroll'});

        expect(joinEvents([event(1), event(2)], [event(2), event(3)]).map(({t}) => t)).toEqual([1, 2, 3]);
        expect(joinEvents([], [event(5)]).map(({t}) => t)).toEqual([5]);
    });
});

describe('livesLost', () => {
    it('finds each loss, including one first seen the next day', () => {
        const point = (day: number, lives: number): {day: number; gold: number; lives: number; t: number} => ({day, gold: 0, lives, t: 0});

        expect([...livesLost([point(1, 10), point(1, 10), point(2, 8), point(2, 8), point(3, 8), point(3, 5)])]).toEqual([[1, 2], [3, 3]]);
    });
});

describe('barSegments', () => {
    it('splits an item\'s combat output into colored health-unit segments', () => {
        const counters = {bleedDamageLog: 407, damageLog: 198, healLog: 50, shieldLog: 280, triggersLog: 18};

        expect(barSegments(counters).map(({key, value}) => [key, value])).toEqual([
            ['damageLog', 198],
            ['bleedDamageLog', 407],
            ['shieldLog', 280],
            ['healLog', 50],
        ]);
        expect(barTotal(counters)).toBe(935);
    });
});

describe('itemDamage', () => {
    it('counts every kind of damage in the bar and leaves out shield, healing and max health', () => {
        expect(itemDamage({artilleryLog: 795, bleedDamageLog: 161, bleedLog: 13, damageLog: 800, healLog: 50, maxhpLog: 30, shieldLog: 280, shockDmgLog: 40, triggersLog: 16})).toBe(1796);
        expect(itemDamage({triggersLog: 3})).toBe(0);
    });
});

describe('uncreditedDots', () => {
    const items: {counters: Record<string, number>}[] = [{counters: {bleedDamageLog: 100, shockDmgLog: 38}}, {counters: {bleedDamageLog: 61}}];

    it('leaves the status damage no item is credited with', () => {
        expect(uncreditedDots(items, {bleed: 161, burn: 20, poison: 30, shock: 9124})).toEqual({bleed: 0, burn: 20, poison: 30, shock: 9086});
    });

    it('is nothing when the items log more than the health bar, or there is no bar', () => {
        expect(uncreditedDots(items, {bleed: 150, burn: 0, poison: 0, shock: 0})).toEqual({bleed: 0, burn: 0, poison: 0, shock: 0});
        expect(uncreditedDots(items)).toEqual({bleed: 0, burn: 0, poison: 0, shock: 0});
    });
});

describe('fightFatigue', () => {
    it('holds the fight\'s peak fatigue while the opponent is still on screen after combat ends', () => {
        const enemyItem = item(9, 'dagger');
        const combat = reading(5, 1246, 0, {enemyName: 'SirLanzelot', fatigue: 2529, items: [item(1, 'spear'), {...enemyItem, team: 2}], phase: 'combat'});
        const afterFight = {...combat, fatigue: 0, phase: 'between' as const};
        const nextShop = reading(6, 1246, 0, {enemyName: null, fatigue: 0, items: [item(1, 'spear')], phase: 'shop'});

        const peak = fightFatigue(0, null, combat);
        expect(peak).toBe(2529);
        expect(fightFatigue(peak, combat, afterFight)).toBe(2529);
        expect(fightFatigue(peak, afterFight, nextShop)).toBe(0);
    });

    it('adds the hit that ended the fight, which shows only in the health both sides lost', () => {
        const towers = [item(1, 'spear'), {...item(9, 'dagger'), team: 2}];
        const combat = reading(5, 28, 16, {fatigue: 120, items: towers, totalDamage: 364, totalDamageEnemy: 510});
        const afterFight = reading(6, -4, -16, {items: towers, phase: 'between', totalDamage: 364, totalDamageEnemy: 510});

        expect(fightFatigue(120, combat, afterFight)).toBe(152);
        expect(fightFatigue(152, afterFight, {...afterFight, t: 7})).toBe(152);
    });

    it('takes the game\'s own count when it is still there after the fight', () => {
        const towers = [item(1, 'spear'), {...item(9, 'dagger'), team: 2}];
        const combat = reading(5, 237, 169, {fatigue: 1016, items: towers});

        expect(fightFatigue(1016, combat, {...combat, fatigue: 1272, phase: 'between'})).toBe(1272);
    });
});

describe('fightBolts', () => {
    const slots: SpecialSlot[] = [{key: 'artillery', name: 'Artillery Slot', slot: 1, team: 1, text: null}];
    const bow = (counters: Record<string, number>): LiveItem => ({...item(1, 'arcaneBow'), counters, ranged: true});
    const foe = {...item(7, 'stake'), team: 2};
    const at = (phase: Sample['phase'], totalDamage: number, counters: Record<string, number>, items = [bow(counters), foe]): Sample => reading(0, 1000, 1000, {items, phase, slots, totalDamage});

    it('holds the highest figure while hits are logged before they land', () => {
        const first = at('combat', 60, {damageLog: 20, triggersLog: 2});
        const second = at('combat', 60, {damageLog: 40, triggersLog: 4});
        const bolts = fightBolts(new Map(), null, first);

        expect([...bolts.values()]).toEqual([40]);
        expect([...fightBolts(bolts, first, second).values()]).toEqual([40]);
    });

    it('counts the first reading after combat and then stands until the towers are gone', () => {
        const last = at('combat', 60, {damageLog: 20, triggersLog: 2});
        const ended = at('between', 100, {damageLog: 20, triggersLog: 4});
        const cleared = at('between', 100, {damageLog: 0, triggersLog: 4});
        const bolts = fightBolts(new Map(), last, ended);

        expect([...bolts.values()]).toEqual([80]);
        expect(fightBolts(bolts, ended, cleared)).toBe(bolts);
        expect(fightBolts(bolts, cleared, at('shop', 0, {}, [bow({})])).size).toBe(0);
    });

    it('starts again with a new combat', () => {
        const over = at('between', 100, {damageLog: 20, triggersLog: 4});

        expect(fightBolts(new Map([[1, 80]]), over, at('combat', 0, {})).size).toBe(0);
    });
});
