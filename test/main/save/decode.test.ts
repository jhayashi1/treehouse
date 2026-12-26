import {describe, expect, it} from 'vitest';

import {decodeMatchBlob, parseIni, parseMatch, readSave} from '../../../src/main/save/decode';
import fixtures from './fixtures/matches.json';

const packSave = (inner: string): string => `[save1]\r\nstring="${Buffer.from(inner).toString('base64')}"\r\n`;

describe('parseIni', () => {
    it('reads sections and strips quotes', () => {
        const ini = parseIni('[default]\r\nrating="6521.000000"\r\nlanguage="en"\r\n[stats]\r\nruns="3"\r\n');

        expect(ini.default).toEqual({language: 'en', rating: '6521.000000'});
        expect(ini.stats).toEqual({runs: '3'});
    });
});

describe('decodeMatchBlob', () => {
    it('yields JSON with the trailing buffer padding removed', () => {
        const json = decodeMatchBlob(fixtures.win);

        expect(json.endsWith('}')).toBe(true);
        expect(Object.keys(JSON.parse(json) as object)).toContain('__playerhp');
    });
});

describe('parseMatch', () => {
    it('reads the run result and player stats', () => {
        const match = parseMatch(fixtures.win, false);

        expect(match).toMatchObject({
            day     : 12,
            gold    : 28,
            income  : 95,
            level   : 9,
            lives   : 10,
            maxHp   : 21244,
            playedOn: '2026-12-23',
            trophies: 10,
        });
        expect(match.hash).toMatch(/^[0-9a-f]{40}$/);
    });

    it('separates the perk from the encounter choices', () => {
        const match = parseMatch(fixtures.win, false);

        expect(match.perk).toBe('perk24');
        expect(match.encounters).toEqual([
            'restoration',
            'freerolls',
            'requestArtifact',
            'lifesurge',
            'ascendence',
            'benediction',
        ]);
    });

    it('lists tower items in slot order before pouch items', () => {
        const match = parseMatch(fixtures.win, false);

        expect(match.items.map((item) => item.slot)).toEqual([1, 2, 3, 4, 5, 6, -2]);
        expect(match.items[0]).toMatchObject({item: 'huntersTome', price: 80, stars: 2});
        expect(match.items[0].stats).toMatchObject({cooldown: 1, crit: 420, damage: 601});
    });

    it('skips slots that hold no item', () => {
        const match = parseMatch(fixtures.lossWithEmptySlot, false);

        expect(match.trophies).toBe(9);
        expect(match.lives).toBe(0);
        expect(match.items).toHaveLength(9);
        expect(match.items.every((item) => item.item !== '')).toBe(true);
    });
});

describe('readSave', () => {
    const inner = [
        '[default]',
        'rating="6521.000000"',
        '[history]',
        `match1="${fixtures.win}"`,
        `match2="${fixtures.lossWithEmptySlot}"`,
        `favourite1="${fixtures.lossWithEmptySlot}"`,
        'favourite2=""',
    ].join('\r\n');

    it('returns matches oldest first with favourites flagged once', () => {
        const save = readSave(packSave(inner));

        expect(save.rating).toBe(6521);
        expect(save.matches.map((match) => [match.trophies, match.favourite])).toEqual([[9, true], [10, false]]);
    });

    it('rejects a file without the packed save entry', () => {
        expect(() => readSave('[other]\r\nkey="value"\r\n')).toThrow('no [save1] string entry');
    });
});
