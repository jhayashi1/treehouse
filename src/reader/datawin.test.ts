import {describe, expect, it} from 'vitest';

import {descendantsOf} from './datawin';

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
