import type {EncounterChoice, RunEvent} from '../../shared/live';
import type {EncounterInfo} from '../../shared/types';

// What is known about one encounter, whichever record it comes from.
export interface EncounterStory {
    // The name of the character met.
    character: null | string;
    // The skills offered. When only the game's own record of the run is known, this is the
    // one skill that was taken.
    options  : EncounterChoice[];
}

export const storyOfEvent = (event: RunEvent): EncounterStory => ({character: event.name, options: event.options});

export const storyOfSkill = (skill: EncounterInfo, picked: boolean): EncounterStory => ({
    character: skill.character,
    options  : [{key: skill.key, name: skill.name, picked, text: skill.text}],
});

// Every encounter of a run. The skills taken come first, in the order the game's record
// lists them, each with the live recording of its encounter when there is one. Encounters
// that were recorded live and have no known pick follow.
export const runEncounters = (taken: EncounterInfo[], events: RunEvent[]): EncounterStory[] => {
    const left = events.filter((event) => event.type === 'encounter');
    const known = taken.map((skill) => {
        const index = left.findIndex((event) => event.options.some((option) => option.picked && option.key === skill.key));
        return index === -1 ? storyOfSkill(skill, true) : storyOfEvent(left.splice(index, 1)[0]);
    });
    return [...known, ...left.map(storyOfEvent)];
};
