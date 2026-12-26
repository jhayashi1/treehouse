import type {JSX, ReactNode} from 'react';

import {cn} from '@/lib/utils';

interface PlayerNameProps {
    children  : ReactNode;
    className?: string;
}

// A player's name, the user's or an opponent's, set apart from the words around it. It
// keeps the case the player gave it, even inside a heading that is set in capitals.
export const PlayerName = ({children, className}: PlayerNameProps): JSX.Element => (
    <span className={cn('player-name', className)}>{children}</span>
);
