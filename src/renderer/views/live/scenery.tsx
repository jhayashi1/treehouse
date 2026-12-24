import type {JSX, ReactNode} from 'react';

import {useIcons} from '@/lib/queries';

export type Scene = 'encounter' | 'fight' | 'shop';

interface PanelProps {
    children: ReactNode;
    // What stands at the end of the heading's line.
    end?    : ReactNode;
    title   : ReactNode;
}

interface StageProps {
    children: ReactNode;
    label   : string;
    scene   : Scene;
}

// The game's own scenery behind whatever is happening, dimmed so that the panels in front
// stay easy to read. Without the game's pictures the plain page shows instead. What it
// holds starts at the top: the height a short scene leaves over goes to the day cards.
export const Stage = ({children, label, scene}: StageProps): JSX.Element => {
    const {data: icons} = useIcons();
    const key = `stage:${scene}`;
    return (
        <section
            aria-label={label}
            className='relative isolate flex flex-[1_0_auto] flex-col gap-3 border-b-3 border-well px-4 py-3 @min-[72rem]:px-6'
        >
            {icons && key in icons && (
                <div
                    className='absolute inset-0 -z-10 bg-cover bg-[position:center_62%] [image-rendering:pixelated] after:absolute after:inset-0 after:bg-linear-180 after:from-well/55 after:via-well/25 after:to-well/55'
                    style={{backgroundImage: `url(${icons[key]})`}}
                />
            )}
            {children}
        </section>
    );
};

export const Panel = ({children, end, title}: PanelProps): JSX.Element => (
    <section className='min-w-0 flex-1 rounded-md bg-card/95 p-2.5 @min-[56rem]:p-3'>
        <div className='flex min-h-8 items-center justify-between gap-3'>
            <h2 className='truncate text-base font-semibold'>{title}</h2>
            {end}
        </div>
        {children}
    </section>
);
