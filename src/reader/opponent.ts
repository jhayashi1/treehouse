import type {Opponent, OpponentEncounter, OpponentItem, OpponentSlot} from '../shared/live';

import {ITEM_STATS} from '../shared/live';
import {specialSlotKey} from './tower';

// The game holds the opponent's own record of their run as JSON, with every number written
// as text:
//   "1" to "6"  the item in each tower slot in use: item, triple, price, rotation, its stats
//   encounters  day -> the picture of what was taken that day: the perk on day 1, then skills
//   slotBuffs   slot1 to slot6 -> the special slot's object
//   statistics  the dps_ figures
//   stats       the player's numbers, their name, and their account id (steamId)
// Both functions here build an Opponent field by field from the names below. Nothing is
// copied whole or passed through, so the account id and anything the game adds later stay
// behind.

type Dict = Record<string, unknown>;

const TOWER = [1, 2, 3, 4, 5, 6];
// The opponent's tower is numbered 7 to 12 in a combat.
const OPPONENT_SLOTS = [7, 8, 9, 10, 11, 12];
const DPS = ['3', '6', '9', '12', 'final'];
const OBJECT = /^obj_(\w+)$/;
const PICTURE = /^spr_(\w+)$/;
const PERK = /^perk\d+$/;
const SLOT_OBJECT = /^obj_slot\w+$/;
const KEY = /^\w+$/;

const isDict = (value: unknown): value is Dict => typeof value === 'object' && value !== null && !Array.isArray(value);

const dict = (value: unknown): Dict => (isDict(value) ? value : {});

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value as unknown[] : []);

const num = (value: unknown): null | number => {
    const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
};

const text = (value: unknown): null | string => (typeof value === 'string' && value !== '' ? value : null);

// A name the app uses as a key: an item, a skill, a special slot.
const key = (value: unknown): null | string => (typeof value === 'string' && KEY.test(value) ? value : null);

// The named numbers of an object, leaving out any it does not have.
const numbers = (value: unknown, names: readonly string[], prefix = ''): Record<string, number> => {
    const source = dict(value);
    return Object.fromEntries(names.flatMap((name) => {
        const found = num(source[`${prefix}${name}`]);
        return found === null ? [] : [[name, found]];
    }));
};

const recordItem = (value: unknown, place: number): OpponentItem[] => {
    const entry = dict(value);
    const object = OBJECT.exec(text(entry.item) ?? '');
    return object
        ? [{
            item    : object[1],
            price   : num(entry.price) ?? 0,
            rotation: num(entry.rotation) ?? 0,
            slot    : place + TOWER.length,
            stars   : num(entry.triple) ?? 0,
            stats   : numbers(entry, ITEM_STATS),
        }]
        : [];
};

const recordSlot = (value: unknown, place: number): OpponentSlot[] => {
    const object = text(value);
    return object !== null && SLOT_OBJECT.test(object) ? [{key: specialSlotKey(object), slot: place + TOWER.length}] : [];
};

// What was taken on each day, the perk included, earliest first.
const recordTaken = (value: unknown): OpponentEncounter[] => Object.entries(dict(value))
    .flatMap(([day, picture]): OpponentEncounter[] => {
        const taken = PICTURE.exec(text(picture) ?? '')?.[1];
        const on = num(day);
        return taken === undefined || taken === 'none' || on === null ? [] : [{day: on, key: taken}];
    })
    .sort((a, b) => a.day - b.day);

// Reads the game's record. Null for text that is not a record: one read while the game was
// replacing it will not parse.
export const parseOpponent = (json: string): null | Opponent => {
    let record: unknown;
    try {
        record = JSON.parse(json);
    } catch {
        return null;
    }
    if (!isDict(record) || !isDict(record.stats)) {
        return null;
    }
    const {stats} = record;
    const buffs = dict(record.slotBuffs);
    const taken = recordTaken(record.encounters);
    return {
        day        : num(stats.day),
        dps        : numbers(record.statistics, DPS, 'dps_'),
        encounters : taken.filter((entry) => !PERK.test(entry.key)),
        gold       : num(stats.gold),
        income     : num(stats.income),
        items      : TOWER.flatMap((place) => recordItem(record[String(place)], place)),
        level      : num(stats.level),
        lives      : num(stats.lives),
        luck       : num(stats.luck),
        maxHp      : num(stats.maxhp),
        name       : text(stats.name),
        perk       : taken.find((entry) => PERK.test(entry.key))?.key ?? null,
        rating     : num(stats.rating),
        shockDamage: num(stats.shockdmg),
        slots      : TOWER.flatMap((place) => recordSlot(buffs[`slot${String(place)}`], place)),
        trophies   : num(stats.trophies),
    };
};

const storedItem = (value: unknown): OpponentItem[] => {
    const entry = dict(value);
    const item = key(entry.item);
    const slot = num(entry.slot);
    return item === null || slot === null || !OPPONENT_SLOTS.includes(slot)
        ? []
        : [{
            item,
            price   : num(entry.price) ?? 0,
            rotation: num(entry.rotation) ?? 0,
            slot,
            stars   : num(entry.stars) ?? 0,
            stats   : numbers(entry.stats, ITEM_STATS),
        }];
};

const storedSlot = (value: unknown): OpponentSlot[] => {
    const entry = dict(value);
    const name = key(entry.key);
    const slot = num(entry.slot);
    return name === null || slot === null || !OPPONENT_SLOTS.includes(slot) ? [] : [{key: name, slot}];
};

const storedEncounter = (value: unknown): OpponentEncounter[] => {
    const entry = dict(value);
    const name = key(entry.key);
    const day = num(entry.day);
    return name === null || day === null ? [] : [{day, key: name}];
};

// An opponent that was written down earlier, as when one is stored or read back. What comes
// in is not trusted to have the right shape, or to have only what belongs in it.
export const toOpponent = (value: unknown): null | Opponent => {
    if (!isDict(value)) {
        return null;
    }
    const perk = key(value.perk);
    return {
        day        : num(value.day),
        dps        : numbers(value.dps, DPS),
        encounters : list(value.encounters).flatMap(storedEncounter),
        gold       : num(value.gold),
        income     : num(value.income),
        items      : list(value.items).flatMap(storedItem),
        level      : num(value.level),
        lives      : num(value.lives),
        luck       : num(value.luck),
        maxHp      : num(value.maxHp),
        name       : text(value.name),
        perk       : perk !== null && PERK.test(perk) ? perk : null,
        rating     : num(value.rating),
        shockDamage: num(value.shockDamage),
        slots      : list(value.slots).flatMap(storedSlot),
        trophies   : num(value.trophies),
    };
};
