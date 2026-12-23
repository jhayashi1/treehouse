import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';

import type {BuildItem, SaveMatch} from '../../shared/types';

export interface SaveData {
    // Oldest first, so inserting in order keeps newer matches at higher row ids.
    matches: SaveMatch[];
    rating : number;
}

type Ini = Partial<Record<string, Section>>;

type Section = Partial<Record<string, string>>;

const STAT_KEYS = [
    'damage',
    'crit',
    'shield',
    'heal',
    'poison',
    'burn',
    'bleed',
    'shock',
    'multicast',
    'cooldown',
    'charges',
    'lifesteal',
    'haste',
    'slow',
];

const num = (value: string | undefined): number => (value ? Number(value) : 0);

export const parseIni = (text: string): Ini => {
    const ini: Ini = {};
    let section: Section = {};
    for (const line of text.split(/\r?\n/)) {
        const header = /^\[(.+)\]$/.exec(line);
        if (header) {
            section = {};
            ini[header[1]] = section;
            continue;
        }
        const eq = line.indexOf('=');
        if (eq <= 0) {
            continue;
        }
        const raw = line.slice(eq + 1);
        section[line.slice(0, eq)] = raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw;
    }
    return ini;
};

// otSave.ini is `[save1] string="<base64 of the real INI>"`.
const decodeSaveFile = (text: string): Ini => {
    const packed = parseIni(text).save1?.string;
    if (!packed) {
        throw new Error('otSave.ini has no [save1] string entry');
    }
    return parseIni(Buffer.from(packed, 'base64').toString('utf8'));
};

// A match record is JSON, zlib-compressed, base64-encoded, then reversed.
export const decodeMatchBlob = (blob: string): string => {
    const base64 = blob.split('').reverse().join('');
    const inflated = inflateSync(Buffer.from(base64, 'base64')).toString('utf8');
    const end = inflated.lastIndexOf('}');
    if (end < 0) {
        throw new Error('match record holds no JSON object');
    }
    return inflated.slice(0, end + 1);
};

const parseItem = (key: string, json: string): BuildItem | null => {
    const entry = JSON.parse(json) as Section;
    if (!entry.item) {
        return null;
    }
    return {
        item : entry.item.replace(/^obj_/, ''),
        price: num(entry.price),
        slot : Number(entry.slot ?? key),
        stars: num(entry.triple),
        stats: Object.fromEntries(STAT_KEYS.map((stat) => [stat, num(entry[stat])])),
    };
};

// Tower slots (positive) first in order, then pouch slots (negative) nearest first.
const bySlot = (a: BuildItem, b: BuildItem): number => {
    if (a.slot > 0 !== b.slot > 0) {
        return a.slot > 0 ? -1 : 1;
    }
    return Math.abs(a.slot) - Math.abs(b.slot);
};

const isPerk = (choice: string): boolean => /^perk\d+$/.test(choice);

export const parseMatch = (blob: string, favourite: boolean): SaveMatch => {
    const json = decodeMatchBlob(blob);
    const record = JSON.parse(json) as Record<string, string>;
    const player = JSON.parse(record.__playerhp) as Section;

    const choices = Object.keys(player)
        .filter((key) => /^enc\d+$/.test(key))
        .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)))
        .map((key) => (player[key] ?? '').replace(/^spr_/, ''))
        .filter((choice) => choice !== '' && choice !== 'none');

    const items = Object.entries(record)
        .filter(([key]) => key !== '__playerhp')
        .map(([key, value]) => parseItem(key, value))
        .filter((item) => item !== null)
        .sort(bySlot);

    const pad = (value: string | undefined): string => (value ?? '').padStart(2, '0');

    return {
        day       : num(player.day),
        encounters: choices.filter((choice) => !isPerk(choice)),
        favourite,
        gold      : num(player.gold),
        hash      : createHash('sha1').update(json).digest('hex'),
        income    : num(player.income),
        items,
        json,
        level     : num(player.level),
        lives     : num(player.lives),
        luck      : num(player.luck),
        maxHp     : num(player.maxhp),
        perk      : choices.find(isPerk) ?? null,
        playedOn  : `${player.year ?? ''}-${pad(player.month)}-${pad(player.date)}`,
        trophies  : num(player.trophies),
    };
};

export const readSave = (text: string): SaveData => {
    const ini = decodeSaveFile(text);
    const history = ini.history ?? {};
    const blobs = (prefix: string): string[] => Object.keys(history)
        .filter((key) => key.startsWith(prefix))
        .sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)))
        .map((key) => history[key] ?? '')
        .filter((blob) => blob !== '');

    const byHash = new Map<string, SaveMatch>();
    for (const blob of blobs('favourite')) {
        const match = parseMatch(blob, true);
        byHash.set(match.hash, match);
    }
    for (const blob of blobs('match')) {
        const match = parseMatch(blob, false);
        const starred = byHash.delete(match.hash);
        byHash.set(match.hash, {...match, favourite: starred});
    }

    return {matches: [...byHash.values()], rating: num(ini.default?.rating)};
};
