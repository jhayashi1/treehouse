import type {JSX, ReactNode} from 'react';

import {motion} from 'motion/react';

import {onLanternMove} from '@/lib/lantern';
import {cn} from '@/lib/utils';

interface StatTileProps {
    // The color of the number and its bar, for a figure that stands for something good, bad or gold.
    accent?  : string;
    // Frames the plaque with a recessed brass double-bevel for focal figures.
    glow?    : boolean;
    hint?    : ReactNode;
    icon?    : ReactNode;
    label    : string;
    // How full the bar under the number is, from 0 to 100. Left out, there is no bar.
    progress?: number;
    value    : ReactNode;
}

const BAR_EASE = [0.22, 1, 0.36, 1] as const;

// One labelled number. The label is always written out; an icon beside it is decoration.
export const StatTile = ({accent, glow = false, hint, icon, label, progress, value}: StatTileProps): JSX.Element => (
    <div
        className={cn('h-full min-w-0 rounded-md p-3.5 lantern-card', glow ? 'surface-featured' : 'surface')}
        onPointerMove={onLanternMove}
    >
        <p className='flex h-4 items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase'>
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
            className='mt-2 truncate text-2xl leading-none font-bold tracking-tight tabular-nums'
            style={{color: accent}}
        >
            {value}
        </div>
        {progress !== undefined && (
            <div className='mt-2.5 h-1.5 overflow-hidden rounded-[2px] well'>
                <motion.div
                    animate={{width: `${String(Math.min(Math.max(progress, 0), 100))}%`}}
                    className='h-full rounded-[2px]'
                    initial={{width: 0}}
                    style={{backgroundColor: accent ?? 'var(--primary)'}}
                    transition={{duration: 0.45, ease: BAR_EASE}}
                />
            </div>
        )}
        {hint && <div className='mt-2 text-xs leading-4 text-muted-foreground tabular-nums'>{hint}</div>}
    </div>
);
