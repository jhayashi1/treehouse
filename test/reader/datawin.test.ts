import {describe, expect, it} from 'vitest';

import {descendantsOf, packKey, typeKey} from '../../src/reader/datawin';

describe('descendantsOf', () => {
    // The same shape as the game: skills descend from a skill parent, which is itself a button.
    const objects = {
        names  : ['obj_buttonParent', 'obj_encounterSkillParent', 'obj_ascendence', 'obj_reroll', 'obj_ctrlGame', 'obj_benediction'],
        parents: [-100, 0, 1, 0, -100, 1],
    };

    it('finds the objects directly below the named one, but not the named one itself', () => {
        expect(descendantsOf(objects, 'obj_encounterSkillParent')).toEqual(new Set(['obj_ascendence', 'obj_benediction']));
    });

    it('follows the lineage through more than one level', () => {
        expect(descendantsOf(objects, 'obj_buttonParent'))
            .toEqual(new Set(['obj_ascendence', 'obj_benediction', 'obj_encounterSkillParent', 'obj_reroll']));
    });

    it('finds nothing for an object that is missing or has nothing below it', () => {
        expect(descendantsOf(objects, 'obj_missing').size).toBe(0);
        expect(descendantsOf(objects, 'obj_ctrlGame').size).toBe(0);
    });

    it('stops when the parents loop or point outside the list', () => {
        const broken = {names: ['obj_a', 'obj_b', 'obj_c', 'obj_d'], parents: [1, 0, 99, -100]};

        expect(descendantsOf(broken, 'obj_d').size).toBe(0);
        expect(descendantsOf(broken, 'obj_a')).toEqual(new Set(['obj_a', 'obj_b']));
    });
});

describe('typeKey', () => {
    it('names a type the way the pack of that name is, and nothing else', () => {
        expect(typeKey('spr_typeElven')).toBe('elven');
        expect(typeKey('spr_elvenBow')).toBeNull();
    });
});

describe('packKey', () => {
    it('names a pack by what follows obj_type, in lower case', () => {
        expect(packKey('obj_typeMoon')).toBe('moon');
        expect(packKey('obj_typeLesserPotion')).toBe('lesserpotion');
    });

    it('gives nothing for an object that is not named like a pack', () => {
        expect(packKey('obj_huntersTome')).toBeNull();
    });
});
