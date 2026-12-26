import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll, describe, expect, it} from 'vitest';

import {loadCatalog, readable} from '../../../src/main/game/catalog';

// A cut of the game's text file, with its own spellings.
const gameDir = mkdtempSync(join(tmpdir(), 'oaken-catalog-'));
mkdirSync(join(gameDir, 'locales'));
writeFileSync(join(gameDir, 'locales', 'en.json'), JSON.stringify({
    encounters: {
        enchanter         : 'Enchanter',
        enchanter2Name    : 'Enchant',
        enchanter2Text    : 'Upgrade a common or rare item for 15g (Max 2-star).',
        kingmidas         : 'King Midas',
        midasBlessing3Name: 'Lucky Blessing',
        midasBlessing3Text: 'Gain +10% luck and 3 guaranteed lucky rerolls.',
        perk24Name        : 'RARE FIND',
        priest            : 'Priest',
        priest1Name       : 'Healing Touch',
        priest1Text       : 'Increase your Max HP by 85% ({hp}) and gain +10 Gold.',
        priest2Name       : 'Blessing',
        priest2Text       : 'Gain +300 Max HP and +10 Income.',
        shady_dealer      : 'Shady Dealer',
        shadydealer2Name  : 'Listen, Kid..',
        shadydealer2Text  : 'Lose {stat1} rating points. Day 23: Gain +{stat2} rating points.',
        vlado             : 'Count Vlado',
        vlado2Name        : 'Gain Amulet',
    },
}));
const catalog = loadCatalog(gameDir, new Map());

afterAll(() => {
    rmSync(gameDir, {recursive: true});
});

describe('readable', () => {
    it('drops a bracketed number the game would fill in', () => {
        expect(readable('Increase your Max HP by 85% ({hp}) and gain +10 Gold.')).toBe('Increase your Max HP by 85% and gain +10 Gold.');
        expect(readable('Max HP +85%\uFF08{hp}\uFF09')).toBe('Max HP +85%');
    });

    it('writes any other number as a letter, one letter for each', () => {
        expect(readable('Lose {stat1} rating points. Day 23: Gain +{stat2} rating points.')).toBe('Lose X rating points. Day 23: Gain +Y rating points.');
        expect(readable('Give {stat} now and {stat} later.')).toBe('Give X now and X later.');
    });

    it('leaves plain text as it is', () => {
        expect(readable('Gain a Treasure Chest. (Sells for 28 gold and gives +2 Goblets)')).toBe('Gain a Treasure Chest. (Sells for 28 gold and gives +2 Goblets)');
    });
});

describe('catalog.encounter', () => {
    it('describes a skill by the game\'s own name for it, not by its key', () => {
        // The Priest's Blessing is "restoration" to the game, and "blessing" is the Enchanter's.
        expect(catalog.encounter('restoration')).toEqual({
            character: 'Priest',
            key      : 'restoration',
            name     : 'Blessing',
            text     : 'Gain +300 Max HP and +10 Income.',
        });
        expect(catalog.encounter('blessing')).toMatchObject({character: 'Enchanter', name: 'Enchant'});
    });

    it('answers under the key the game\'s record uses, whichever way the skill is named', () => {
        expect(catalog.encounter('enchant')).toEqual(catalog.encounter('blessing'));
        expect(catalog.encounter('enchant').key).toBe('blessing');
    });

    it('never shows a placeholder', () => {
        expect(catalog.encounter('healingTouch').text).toBe('Increase your Max HP by 85% and gain +10 Gold.');
        expect(catalog.encounter('shadydeal')).toEqual({
            character: 'Shady Dealer',
            key      : 'shadyDeal',
            name     : 'Listen, Kid..',
            text     : 'Lose X rating points. Day 23: Gain +Y rating points.',
        });
    });

    it('knows King Midas\'s blessings as his', () => {
        expect(catalog.encounter('midasBlessing3')).toMatchObject({character: 'King Midas', name: 'Lucky Blessing'});
    });

    it('has no description when the text file has none', () => {
        expect(catalog.encounter('gainHisAmulet')).toEqual({character: 'Count Vlado', key: 'gainHisAmulet', name: 'Gain Amulet', text: null});
    });

    it('falls back to the key for a skill it does not know, and without the game\'s files', () => {
        expect(catalog.encounter('seer_skill7')).toEqual({character: null, key: 'seer_skill7', name: 'Seer Skill7', text: null});
        expect(loadCatalog(null, new Map()).encounter('gainHisAmulet')).toEqual({character: null, key: 'gainHisAmulet', name: 'Gain His Amulet', text: null});
    });

    it('still names perks', () => {
        expect(catalog.perk('perk24')).toEqual({key: 'perk24', name: 'Rare Find'});
    });
});
