import type {JSX, ReactNode} from 'react';

interface ToolbarProps {
    children: ReactNode;
    // Sits at the far end, for a count or a choice of view.
    end?    : ReactNode;
}

// The row of filters directly above the content they narrow down.
export const Toolbar = ({children, end}: ToolbarProps): JSX.Element => (
    <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
        <div className='flex flex-wrap items-center gap-2'>{children}</div>
        {end}
    </div>
);
