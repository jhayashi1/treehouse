import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

import type {Named} from '../shared/types';

export interface Catalog {
    encounter: (key: string) => Named;
    item     : (key: string) => string;
    perk     : (key: string) => Named;
}

interface Locale {
    encounters?: Partial<Record<string, string>>;
    item?      : Partial<Record<string, {name?: string}>>;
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

const titleCase = (text: string): string => text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

const readLocale = (gameDir: null | string): Locale => {
    const file = gameDir ? join(gameDir, 'locales', 'en.json') : '';
    return file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Locale : {};
};

export const loadCatalog = (gameDir: null | string, observedNames: Map<string, string>): Catalog => {
    const locale = readLocale(gameDir);

    const localeNames = new Map<string, string>();
    for (const [key, entry] of Object.entries({...locale.potions, ...locale.item})) {
        if (entry?.name) {
            localeNames.set(normalize(key), entry.name);
            localeNames.set(normalize(entry.name), entry.name);
        }
    }

    return {
        encounter: (key) => ({key, name: prettify(key)}),
        item     : (key) => observedNames.get(key) ?? localeNames.get(normalize(key)) ?? prettify(key),
        perk     : (key): Named => {
            const name = locale.encounters?.[`${key}Name`];
            return {key, name: name ? titleCase(name) : prettify(key)};
        },
    };
};
