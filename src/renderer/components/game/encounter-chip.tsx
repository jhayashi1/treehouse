import type {JSX, ReactNode} from 'react';

import type {EncounterStory} from '@/lib/encounters';

import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {storyOfSkill} from '@/lib/encounters';
import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {EncounterChoice} from '../../../shared/live';
import type {EncounterInfo} from '../../../shared/types';

import {skillSource} from '../../../shared/encounters';

interface ArtProps {
    className?: string;
    // The picture's key among the game's icons, e.g. encounter:benediction.
    icon      : string;
}

interface EncounterNameProps {
    skill: EncounterInfo;
}

interface EncounterTooltipProps {
    // What the tooltip belongs to. It has to be able to take keyboard focus.
    children: ReactNode;
    story   : EncounterStory;
}

interface OptionProps {
    option  : EncounterChoice;
    // Another skill was taken in its place.
    passedUp: boolean;
}

interface StoryProps {
    story: EncounterStory;
}

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

// A picture from the game, drawn only when the game has one. It always sits beside the
// name of what it shows, so it is hidden from screen readers.
export const EncounterArt = ({className, icon}: ArtProps): JSX.Element | null => {
    const {data: icons} = useIcons();
    return icons && icon in icons
        ? (
            <img
                alt=''
                className={cn('size-5 shrink-0 rounded-sm', className)}
                src={icons[icon]}
            />
        )
        : null;
};

// One row of the table of skills. The skill that was taken has a green border; the words
// say so too, for anyone who cannot see the colour.
const Option = ({option, passedUp}: OptionProps): JSX.Element => (
    <tr>
        <td className={cn('rounded-md border p-2', option.picked ? 'border-success' : 'border-current/15')}>
            <div className='flex gap-2'>
                <EncounterArt
                    className={cn('size-8', passedUp && 'opacity-60')}
                    icon={`encounter:${option.key}`}
                />
                <div className='min-w-0'>
                    <p className={option.picked ? 'font-semibold' : 'font-medium'}>
                        {option.name}
                        {option.picked && <span className='sr-only'>, taken</span>}
                    </p>
                    {option.text !== null && <p className='opacity-70'>{option.text}</p>}
                </div>
            </div>
        </td>
    </tr>
);

const Details = ({story}: StoryProps): JSX.Element => {
    const portrait = story.options.map((option) => skillSource(option.key)?.character).find((character) => character !== undefined);
    const decided = story.options.some((option) => option.picked);
    return (
        <div className='flex flex-col gap-2 py-1'>
            {story.character !== null && (
                <p className='flex items-center gap-2 font-medium'>
                    {portrait !== undefined && (
                        <EncounterArt
                            className='h-10 w-auto rounded-none'
                            icon={`character:${portrait}`}
                        />
                    )}
                    {story.character}
                </p>
            )}
            <table className='w-full border-separate border-spacing-x-0 border-spacing-y-1 text-left'>
                <caption className='sr-only'>{story.options.length > 1 ? 'Skills offered' : 'Skill taken'}</caption>
                <tbody>
                    {story.options.map((option) => (
                        <Option
                            key={option.key}
                            option={option}
                            passedUp={decided && !option.picked}
                        />
                    ))}
                </tbody>
            </table>
            {!decided && story.options.length > 1 && <p className='opacity-70'>The game records which one was taken when the run ends.</p>}
        </div>
    );
};

// Says what happened in an encounter when its child is hovered or focused: who was met,
// what each skill on offer does, and which one was taken.
export const EncounterTooltip = ({children, story}: EncounterTooltipProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent>
            <Details story={story} />
        </TooltipContent>
    </Tooltip>
);

// One encounter in a line of them: the skill taken, or the skills on offer and the
// character's name while the pick is not known.
export const EncounterChip = ({story}: StoryProps): JSX.Element => {
    const picked = story.options.find((option) => option.picked);
    return (
        <EncounterTooltip story={story}>
            <span
                className={cn('inline-flex h-6 items-center gap-1 rounded-md bg-secondary px-2 text-xs whitespace-nowrap text-secondary-foreground', FOCUS)}
                tabIndex={0}
            >
                <span className='-ml-1 inline-flex gap-0.5 empty:hidden'>
                    {(picked ? [picked] : story.options).map((option) => (
                        <EncounterArt
                            icon={`encounter:${option.key}`}
                            key={option.key}
                        />
                    ))}
                </span>
                {picked?.name ?? story.character ?? 'Encounter'}
            </span>
        </EncounterTooltip>
    );
};

// A skill's picture and name, for a table cell.
export const EncounterName = ({skill}: EncounterNameProps): JSX.Element => (
    <EncounterTooltip story={storyOfSkill(skill, false)}>
        <span
            className={cn('inline-flex items-center gap-2 rounded-sm align-middle', FOCUS)}
            tabIndex={0}
        >
            <EncounterArt
                className='size-6'
                icon={`encounter:${skill.key}`}
            />
            {skill.name}
        </span>
    </EncounterTooltip>
);

// A skill's picture alone, for a row of them, with what it does on hover or focus. Its name
// is written out while the game has no picture of it.
export const EncounterMark = ({skill}: EncounterNameProps): JSX.Element => {
    const {data: icons} = useIcons();
    const icon = `encounter:${skill.key}`;
    return (
        <EncounterTooltip story={storyOfSkill(skill, true)}>
            <span
                aria-label={skill.name}
                className={cn('inline-flex rounded-sm', FOCUS)}
                role='img'
                tabIndex={0}
            >
                {icons && icon in icons ? <EncounterArt icon={icon} /> : skill.name}
            </span>
        </EncounterTooltip>
    );
};
