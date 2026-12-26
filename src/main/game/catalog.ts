import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

import type {EncounterInfo, Named} from '../../shared/types';

import {skillKey, skillSource} from '../../shared/encounters';

export interface Catalog {
    // Takes either way of naming a skill and answers under the key the game's record uses.
    encounter: (key: string) => EncounterInfo;
    item     : (key: string) => string;
    perk     : (key: string) => Named;
    // Null for an item no recorded shop has offered yet.
    rarity   : (key: string) => null | string;
}

interface Locale {
    encounters?: Partial<Record<string, string>>;
    item?      : Partial<Record<string, {name?: string; rarity?: string}>>;
    potions?   : Partial<Record<string, {name?: string}>>;
}

// The game keys its text by display name (hunter_s_tome) and its objects by code name
// (huntersTome), so both are compared with everything but letters and digits removed.
const normalize = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '');

// huntersTome -> Hunters Tome
export const prettify = (key: string): string => key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

// The game fills "{hp}" and the like with numbers while it runs. Here a bracketed one is
// dropped with its brackets, and any other reads as X, or Y for a second one.
export const readable = (text: string): string => {
    const seen: string[] = [];
    return text
        .replace(/\s*[(\uFF08]\{\w+\}[)\uFF09]/g, '')
        .replace(/\{(\w+)\}/g, (_, name: string) => {
            if (!seen.includes(name)) {
                seen.push(name);
            }
            return 'XYZ'.charAt(seen.indexOf(name)) || 'X';
        });
};

const titleCase = (text: string): string => text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

const readLocale = (gameDir: null | string): Locale => {
    const file = gameDir ? join(gameDir, 'locales', 'en.json') : '';
    return file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Locale : {};
};

export const loadCatalog = (gameDir: null | string, observedNames: Map<string, string>, observedRarities = new Map<string, string>()): Catalog => {
    const locale = readLocale(gameDir);

    const localeNames = new Map<string, string>();
    for (const [key, entry] of Object.entries({...locale.potions, ...locale.item})) {
        if (entry?.name) {
            localeNames.set(normalize(key), entry.name);
            localeNames.set(normalize(entry.name), entry.name);
        }
    }
    // The text file gives a rarity for the few items that no shop sells.
    const localeRarities = new Map(Object.entries(locale.item ?? {}).map(([key, entry]) => [normalize(key), entry?.rarity]));

    // The text file writes shady_dealer for the character and shadydealer1 for his skill.
    const encounterTexts = new Map(Object.entries(locale.encounters ?? {}).map(([key, text]) => [normalize(key), text]));
    const encounterText = (id: string): null | string => encounterTexts.get(normalize(id)) ?? null;

    return {
        encounter: (key): EncounterInfo => {
            const source = skillSource(key);
            const text = source ? encounterText(`${source.textId}Text`) : null;
            return {
                character: source ? encounterText(source.characterId) : null,
                key      : skillKey(key),
                name     : (source ? encounterText(`${source.textId}Name`) : null) ?? prettify(skillKey(key)),
                text     : text === null ? null : readable(text),
            };
        },
        item: (key) => observedNames.get(key) ?? localeNames.get(normalize(key)) ?? prettify(key),
        perk: (key): Named => {
            const name = locale.encounters?.[`${key}Name`];
            return {key, name: name ? titleCase(name) : prettify(key)};
        },
        rarity: (key) => observedRarities.get(key) ?? localeRarities.get(normalize(key)) ?? null,
    };
};
