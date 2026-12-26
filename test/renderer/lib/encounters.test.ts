import {describe, expect, it} from 'vitest';

import type {RunEvent} from '../../../src/shared/live';
import type {EncounterInfo} from '../../../src/shared/types';

import {runEncounters, storyOfEvent, storyOfSkill} from '../../../src/renderer/lib/encounters';

const skill = (key: string, character: null | string = null): EncounterInfo => ({character, key, name: key, text: `What ${key} does.`});

const encounter = (name: null | string, keys: string[], picked: null | string = null): RunEvent => ({
    day    : 3,
    gold   : 0,
    item   : null,
    name,
    options: keys.map((key) => ({key, name: key, picked: key === picked, text: null})),
    stars  : 0,
    t      : 0,
    type   : 'encounter',
});

const bought: RunEvent = {...encounter(null, []), gold: -35, item: 'brewToday', name: 'Brew Today', type: 'buy'};

describe('runEncounters', () => {
    it('shows only the skill taken when the game\'s record is all there is', () => {
        expect(runEncounters([skill('benediction', 'Bishop')], [])).toEqual([{
            character: 'Bishop',
            options  : [{key: 'benediction', name: 'benediction', picked: true, text: 'What benediction does.'}],
        }]);
    });

    it('tells a taken skill with the live recording of its encounter', () => {
        const vlado = encounter('Count Vlado', ['gainHisAmulet', 'cursedArtifact'], 'gainHisAmulet');

        expect(runEncounters([skill('restoration', 'Priest'), skill('gainHisAmulet')], [bought, vlado])).toEqual([
            storyOfSkill(skill('restoration', 'Priest'), true),
            storyOfEvent(vlado),
        ]);
    });

    it('gives each recording to one taken skill when a skill is taken twice', () => {
        const first = {...encounter('Bishop', ['benediction', 'ascendence'], 'benediction'), day: 4};
        const second = {...encounter('Bishop', ['benediction', 'exaltation'], 'benediction'), day: 9};

        expect(runEncounters([skill('benediction'), skill('benediction'), skill('benediction')], [first, second])).toEqual([
            storyOfEvent(first),
            storyOfEvent(second),
            storyOfSkill(skill('benediction'), true),
        ]);
    });

    it('keeps a recorded encounter whose pick is not known, after the skills taken', () => {
        const undecided = encounter('Lyra', ['frozenCopy', 'northernOffering']);

        expect(runEncounters([], [undecided])).toEqual([{character: 'Lyra', options: undecided.options}]);
        expect(runEncounters([skill('vitality')], [undecided, bought])).toEqual([storyOfSkill(skill('vitality'), true), storyOfEvent(undecided)]);
    });
});
