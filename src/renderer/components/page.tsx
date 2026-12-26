import type {JSX, ReactNode} from 'react';

import {cn} from '@/lib/utils';

interface PageProps {
    actions? : ReactNode;
    // Sits ahead of the title, for the one thing to know first.
    before?  : ReactNode;
    children : ReactNode;
    subtitle?: ReactNode;
    // Sits after the title, for what kind of thing it is.
    tags?    : ReactNode;
    title    : string;
}

export const Page = ({actions, before, children, subtitle, tags, title}: PageProps): JSX.Element => (
    <div className='flex h-full flex-col'>
        <header className={cn('page-header flex justify-between gap-6 px-6 pt-5 pb-4', subtitle ? 'items-end' : 'items-center')}>
            <div className='min-w-0'>
                <div className='flex flex-wrap items-center gap-2.5'>
                    {before}
                    <h1 className='font-display text-[1.625rem] leading-tight font-bold text-[#f6ecd9]'>{title}</h1>
                    {tags}
                </div>
                {subtitle && <div className='mt-1 text-xs text-muted-foreground'>{subtitle}</div>}
            </div>
            {actions}
        </header>
        {/* Positioned, so that text hidden for screen readers is laid out in here and not past the window's end. */}
        <div className='relative min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-6'>
            {children}
        </div>
    </div>
);
