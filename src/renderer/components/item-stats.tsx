import type {JSX} from 'react';

import {StatIcon} from '@/components/stat-icon';
import {isStat} from '@/lib/symbols';

interface ItemStatsProps {
    // An item's stats by the game's names for them, e.g. damage or cooldown.
    stats: Record<string, number>;
}

// An item's stats above zero, each led by the game's symbol for it. Null when it has none.
export const ItemStats = ({stats}: ItemStatsProps): JSX.Element | null => {
    const shown = Object.entries(stats).filter(([, value]) => value !== 0);
    if (shown.length === 0) {
        return null;
    }
    return (
        <dl className='mt-2 grid grid-cols-[auto_auto] items-center gap-x-4 gap-y-0.5 tabular-nums'>
            {shown.map(([stat, value]) => (
                <div
                    className='contents'
                    key={stat}
                >
                    <dt className='flex'>
                        {isStat(stat) ? <StatIcon stat={stat} /> : <span className='capitalize opacity-70'>{stat}</span>}
                    </dt>
                    <dd className='text-right'>{value}</dd>
                </div>
            ))}
        </dl>
    );
};
