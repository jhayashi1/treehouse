import type {JSX} from 'react';

import {EncounterMark} from '@/components/game/encounter-chip';
import {PerkIcon} from '@/components/game/perk-icon';
import {StatIcon} from '@/components/game/stat-icon';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {formatFull} from '@/lib/format';
import {cn} from '@/lib/utils';

import type {Opponent} from '../../../shared/live';
import type {OpponentText} from '../../../shared/types';

interface OpponentFiguresProps {
    // Without the skills they took, for a single line with a name to leave room for.
    brief?    : boolean;
    className?: string;
    opponent  : Opponent;
    // The game's words for the opponent's perk and skills.
    text      : OpponentText;
}

// What the game's record says of an opponent, to stand beside their name: their perk, their
// level, their rating and the skills they took, in the game's own pictures.
export const OpponentFigures = ({brief = false, className, opponent, text}: OpponentFiguresProps): JSX.Element => {
    const perk = text.perks.find((known) => known.key === opponent.perk);
    return (
        <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums', className)}>
            {perk && (
                <PerkIcon
                    className='size-5'
                    name={perk.name}
                    perk={perk.key}
                />
            )}
            {opponent.level !== null && (
                <span className='inline-flex items-center gap-1'>
                    <StatIcon stat='level' />
                    {formatFull(opponent.level)}
                </span>
            )}
            {opponent.rating !== null && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <span
                            aria-label={`Rating ${formatFull(opponent.rating)}`}
                            className='rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
                            tabIndex={0}
                        >
                            {formatFull(opponent.rating)}
                        </span>
                    </TooltipTrigger>
                    <TooltipContent>Rating</TooltipContent>
                </Tooltip>
            )}
            {!brief && (
                <span className='inline-flex flex-wrap gap-0.5 empty:hidden'>
                    {opponent.encounters.map((encounter) => (
                        <EncounterMark
                            key={`${String(encounter.day)}:${encounter.key}`}
                            skill={text.skills.find((known) => known.key === encounter.key) ?? {character: null, key: encounter.key, name: encounter.key, text: null}}
                        />
                    ))}
                </span>
            )}
        </span>
    );
};
