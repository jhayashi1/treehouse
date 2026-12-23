import type {LucideIcon} from 'lucide-react';
import type {JSX} from 'react';

import {Coins, Heart, Sun, Trophy} from 'lucide-react';

import {useIcons} from '@/lib/queries';
import {cn} from '@/lib/utils';

type Stat = 'day' | 'gold' | 'lives' | 'trophies';

interface StatIconProps {
    className?: string;
    stat      : Stat;
}

interface StatSymbol {
    fallback: LucideIcon;
    label   : string;
    tint    : string;
}

const SYMBOLS: Record<Stat, StatSymbol> = {
    day     : {fallback: Sun, label: 'Day', tint: 'text-gold'},
    gold    : {fallback: Coins, label: 'Gold', tint: 'text-gold'},
    lives   : {fallback: Heart, label: 'Lives', tint: 'text-destructive'},
    trophies: {fallback: Trophy, label: 'Trophies', tint: 'text-gold'},
};

// The game's own symbol for one of a run's figures, standing in for the word. The word
// stays as the name screen readers hear and as the hover title. Until the game's pictures
// are available a plain drawn icon is shown instead.
export const StatIcon = ({className, stat}: StatIconProps): JSX.Element => {
    const {data: icons} = useIcons();
    const {fallback: Fallback, label, tint} = SYMBOLS[stat];
    const key = `ui:${stat}`;
    return (
        <span
            aria-label={label}
            className={cn('inline-flex size-4 shrink-0', className)}
            role='img'
            title={label}
        >
            {icons && key in icons
                ? (
                    <img
                        alt=''
                        className='size-full'
                        src={icons[key]}
                    />
                )
                : <Fallback className={cn('size-full', tint)} />}
        </span>
    );
};
