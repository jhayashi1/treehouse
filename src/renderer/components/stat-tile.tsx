import type {JSX} from 'react';

import {MagicCard} from '@/components/ui/magic-card';
import {NumberTicker} from '@/components/ui/number-ticker';

interface StatTileProps {
    decimals?: number;
    hint     : string;
    label    : string;
    suffix?  : string;
    value    : number;
}

export const StatTile = ({decimals = 0, hint, label, suffix, value}: StatTileProps): JSX.Element => (
    <div className='rounded-xl'>
        <MagicCard
            className='rounded-xl'
            gradientColor='oklch(0.8 0.14 78 / 0.08)'
            gradientFrom='oklch(0.8 0.14 78)'
            gradientOpacity={1}
            gradientSize={160}
            gradientTo='oklch(0.74 0.13 20)'
        >
            <div className='p-6'>
                <p className='text-xs font-medium tracking-wider text-muted-foreground uppercase'>{label}</p>
                <p className='mt-2 text-3xl font-semibold tracking-tight tabular-nums'>
                    <NumberTicker
                        className='tracking-tight'
                        decimalPlaces={decimals}
                        value={value}
                    />
                    {suffix}
                </p>
                <p className='mt-1 text-xs text-muted-foreground'>{hint}</p>
            </div>
        </MagicCard>
    </div>
);
