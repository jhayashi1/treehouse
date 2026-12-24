import type {JSX, ReactNode} from 'react';

import {cn} from '@/lib/utils';

interface SectionProps {
    action?     : ReactNode;
    children?   : ReactNode;
    className?  : string;
    description?: ReactNode;
    title       : ReactNode;
}

export const Section = ({action, children, className, description, title}: SectionProps): JSX.Element => (
    <section className={cn('surface min-w-0 rounded-md p-4', className)}>
        <div className={cn('flex flex-wrap justify-between gap-x-4 gap-y-2', description ? 'items-start' : 'items-center')}>
            <div className='min-w-60 flex-1'>
                <h2 className='font-display flex items-center gap-2 text-base font-bold text-[#f4dfb9]'>{title}</h2>
                {description && <div className='mt-1 max-w-[65ch] text-xs text-muted-foreground'>{description}</div>}
            </div>
            {action}
        </div>
        {children && <div className='mt-3.5'>{children}</div>}
    </section>
);
