import type {JSX, ReactNode} from 'react';

interface PageProps {
    actions? : ReactNode;
    children : ReactNode;
    subtitle : ReactNode;
    title    : string;
}

export const Page = ({actions, children, subtitle, title}: PageProps): JSX.Element => (
    <div className='flex h-full flex-col'>
        <header className='flex items-end justify-between gap-4 px-8 pt-8 pb-6'>
            <div>
                <h1 className='text-2xl font-semibold tracking-tight'>{title}</h1>
                <p className='mt-1 text-sm text-muted-foreground'>{subtitle}</p>
            </div>
            {actions}
        </header>
        <div className='min-h-0 flex-1 overflow-y-auto px-8 pb-8'>
            {children}
        </div>
    </div>
);
