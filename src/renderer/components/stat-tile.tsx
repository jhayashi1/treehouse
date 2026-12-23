import type {JSX, ReactNode} from 'react';

import {MagicCard} from '@/components/ui/magic-card';
import {cn} from '@/lib/utils';

interface StatTileProps {
    // The color of the number and its bar, for a figure that stands for something good, bad or gold.
    accent?  : string;
    // Lights the card up under the pointer. For screens that do not update by themselves.
    glow?    : boolean;
    hint?    : ReactNode;
    icon?    : ReactNode;
    label    : string;
    // How full the bar under the number is, from 0 to 100. Left out, there is no bar.
    progress?: number;
    value    : ReactNode;
}

const TILE = 'h-full rounded-xl p-3.5';

// One labelled number. The label is always written out; an icon beside it is decoration.
export const StatTile = ({accent, glow = false, hint, icon, label, progress, value}: StatTileProps): JSX.Element => {
    const content = (
        <>
            <p className='flex h-4 items-center gap-1.5 text-xs font-medium tracking-wider text-muted-foreground uppercase'>
                {icon && (
                    <span
                        aria-hidden
                        className='inline-flex shrink-0 *:size-4'
                    >
                        {icon}
                    </span>
                )}
                <span className='truncate'>{label}</span>
            </p>
            <div
                className='mt-2.5 truncate text-2xl leading-none font-semibold tracking-tight tabular-nums'
                style={{color: accent}}
            >
                {value}
            </div>
            {progress !== undefined && (
                <div className='mt-2.5 h-1.5 overflow-hidden rounded-full bg-well'>
                    <div
                        className='h-full rounded-full'
                        style={{backgroundColor: accent ?? 'var(--primary)', width: `${String(Math.min(Math.max(progress, 0), 100))}%`}}
                    />
                </div>
            )}
            {hint && <div className='mt-2 truncate text-xs text-muted-foreground tabular-nums'>{hint}</div>}
        </>
    );
    if (!glow) {
        return <div className={cn('surface min-w-0', TILE)}>{content}</div>;
    }
    return (
        <div className='min-w-0 rounded-xl'>
            <MagicCard
                className='h-full rounded-xl'
                gradientColor='oklch(0.79 0.145 76 / 0.08)'
                gradientFrom='oklch(0.79 0.145 76)'
                gradientOpacity={1}
                gradientSize={160}
                gradientTo='oklch(0.6 0.12 60)'
            >
                <div className={TILE}>{content}</div>
            </MagicCard>
        </div>
    );
};
