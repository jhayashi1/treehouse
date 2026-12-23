import type {JSX, ReactNode} from 'react';

import {EncounterArt, EncounterTooltip} from '@/components/encounter-chip';
import {ItemIcon} from '@/components/item-icon';
import {storyOfSkill} from '@/lib/encounters';
import {stars} from '@/lib/format';
import {useIcons, useInsights} from '@/lib/queries';
import {starsFromNextCopy} from '@/lib/stage';

import type {EncounterCharacter, EncounterSkill, LiveItem, RunEvent, Sample, ShopOffer} from '../../../shared/live';
import type {EncounterInfo} from '../../../shared/types';

import {skillKey} from '../../../shared/encounters';
import {WonWith} from './shop';

interface CharacterProps {
    character: EncounterCharacter;
    // What is known of the skills on offer, found by name.
    known    : EncounterInfo[];
}

interface ChestProps {
    events : RunEvent[];
    items  : LiveItem[];
    rewards: ShopOffer[];
}

interface ChoiceProps {
    children: ReactNode;
}

interface EncounterProps {
    events: RunEvent[];
    known : EncounterInfo[];
    sample: Sample;
}

interface HeadingProps {
    icon?   : string;
    subtitle: string;
    title   : string;
}

interface RewardProps {
    makes : null | number;
    reward: ShopOffer;
}

interface SkillRecordProps {
    // The skill's key, as the game's own record of a run names it.
    skill: string;
}

const Heading = ({icon = '', subtitle, title}: HeadingProps): JSX.Element => {
    const {data: icons = {}} = useIcons();
    return (
        <div className='mb-2 flex items-center gap-3 rounded-md bg-card/95 px-3 py-2'>
            {icon in icons && (
                <img
                    alt=''
                    className='size-11'
                    src={icons[icon]}
                />
            )}
            <div className='min-w-0'>
                <h2 className='text-base font-semibold'>{title}</h2>
                <p className='text-xs text-muted-foreground'>{subtitle}</p>
            </div>
        </div>
    );
};

const Choices = ({children}: ChoiceProps): JSX.Element => <ul className='grid auto-cols-fr grid-flow-col gap-2 @min-[72rem]:gap-3'>{children}</ul>;

// Your finished runs that took the skill.
const SkillRecord = ({skill}: SkillRecordProps): JSX.Element => {
    const {data: groups} = useInsights({});
    const record = groups?.encounters.find((row) => row.key === skill);
    return (
        <span className='block text-xs text-muted-foreground tabular-nums'>
            {record ? `Won ${String(record.wins)} of ${String(record.runs)}` : 'Not tried'}
        </span>
    );
};

// Its text is the tooltip, as there is no room for six of them at once.
const Offered = ({skill}: {skill: EncounterInfo}): JSX.Element => (
    <EncounterTooltip story={storyOfSkill(skill, false)}>
        <div
            className='flex items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring @min-[56rem]:gap-2'
            tabIndex={0}
        >
            <EncounterArt
                className='size-6 @min-[56rem]:size-8'
                icon={`encounter:${skill.key}`}
            />
            <span className='min-w-0 text-xs leading-tight @min-[56rem]:text-[0.8125rem]'>
                {skill.name}
                <SkillRecord skill={skill.key} />
            </span>
        </div>
    </EncounterTooltip>
);

const Character = ({character, known}: CharacterProps): JSX.Element => (
    <li className='flex min-w-0 flex-col gap-2 rounded-md bg-card/95 p-2 @min-[72rem]:p-3'>
        <div className='h-28 overflow-hidden rounded-sm bg-well'>
            <EncounterArt
                className='size-full rounded-none object-cover object-top'
                icon={`character:${character.key}`}
            />
        </div>
        <h3 className='text-center text-base leading-tight font-semibold'>{character.name}</h3>
        <ul className='flex flex-col gap-2'>
            {character.skills.map((name) => {
                const skill = known.find((candidate) => candidate.name === name);
                return (
                    <li key={name}>
                        {skill ? <Offered skill={skill} /> : name}
                    </li>
                );
            })}
        </ul>
    </li>
);

const Skill = ({skill}: {skill: EncounterSkill}): JSX.Element => (
    <li className='flex min-w-0 flex-col items-center gap-2 rounded-md bg-card/95 p-4 text-center'>
        <EncounterArt
            className='size-16'
            icon={`encounter:${skill.key}`}
        />
        <h3 className='text-base leading-tight font-semibold'>{skill.name}</h3>
        {skill.text !== null && <p className='text-[0.8125rem] leading-snug'>{skill.text}</p>}
        <SkillRecord skill={skillKey(skill.key)} />
    </li>
);

// First the characters to choose between, then the two skills of the one chosen.
export const Encounter = ({events, known, sample}: EncounterProps): JSX.Element => {
    const {characters, skills} = sample.encounter;
    if (skills.length === 0) {
        return (
            <div className='min-w-0 flex-1'>
                <Heading
                    subtitle='Each offers two skills. The counts are your finished runs.'
                    title='Choose who to meet'
                />
                <Choices>
                    {characters.map((character) => (
                        <Character
                            character={character}
                            key={character.id}
                            known={known}
                        />
                    ))}
                </Choices>
            </div>
        );
    }
    const met = events.findLast((event) => event.type === 'encounter' && event.day === sample.day)?.name;
    return (
        <div className='min-w-0 flex-1'>
            <Heading
                subtitle='Take one. The counts are your finished runs.'
                title={met ? `${met} offers` : 'Choose a skill'}
            />
            <Choices>
                {skills.map((skill) => (
                    <Skill
                        key={skill.id}
                        skill={skill}
                    />
                ))}
            </Choices>
        </div>
    );
};

const Reward = ({makes, reward}: RewardProps): JSX.Element => (
    <li className='flex min-w-0 flex-col items-center gap-1.5 rounded-md bg-card/95 p-3 text-center'>
        <span
            className='flex size-16 items-center justify-center rounded-sm socket @min-[56rem]:size-22'
            data-rarity={reward.rarity?.toLowerCase()}
        >
            <ItemIcon
                className='size-[88%]'
                item={reward.item}
            />
        </span>
        <h3 className='text-sm leading-tight font-semibold'>{reward.name}</h3>
        {reward.rarity && <p className='text-xs text-muted-foreground'>{reward.rarity}</p>}
        {makes !== null && (
            <p className='text-xs'>
                {'Your third copy, makes '}
                <span className='text-gold'>{stars(makes)}</span>
            </p>
        )}
        <WonWith item={reward.item} />
    </li>
);

// A chest or a reward, kept apart from the shop: larger, and without prices because it is free.
export const Chest = ({events, items, rewards}: ChestProps): JSX.Element => {
    const latest = events.at(-1);
    return (
        <div className='min-w-0 flex-1'>
            <Heading
                icon='stage:chest'
                subtitle={latest?.type === 'upgrade' && latest.name !== null ? `You just made ${latest.name} ${stars(latest.stars)}` : 'It costs nothing.'}
                title='Pick one reward'
            />
            <Choices>
                {rewards.map((reward) => (
                    <Reward
                        key={reward.id}
                        makes={starsFromNextCopy(items, reward.item)}
                        reward={reward}
                    />
                ))}
            </Choices>
        </div>
    );
};
