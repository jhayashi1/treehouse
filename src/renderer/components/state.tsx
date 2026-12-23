import type {LucideIcon} from 'lucide-react';
import type {JSX, ReactNode} from 'react';

import {CircleAlert} from 'lucide-react';

import {Button} from '@/components/ui/button';

interface EmptyStateProps {
    action?    : ReactNode;
    description: string;
    icon       : LucideIcon;
    title      : string;
}

interface ErrorStateProps {
    message: string;
    onRetry: () => void;
}

export const EmptyState = ({action, description, icon: Icon, title}: EmptyStateProps): JSX.Element => (
    <div className='surface mx-auto mt-10 flex max-w-xl flex-col items-center gap-4 rounded-2xl p-10 text-center'>
        <div className='flex size-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/12 text-primary'>
            <Icon className='size-7' />
        </div>
        <div>
            <h2 className='text-lg font-semibold tracking-tight'>{title}</h2>
            <p className='mt-1 text-sm text-balance text-muted-foreground'>{description}</p>
        </div>
        {action}
    </div>
);

export const ErrorState = ({message, onRetry}: ErrorStateProps): JSX.Element => (
    <EmptyState
        action={(
            <Button onClick={onRetry}>
                Try again
            </Button>
        )}
        description={message}
        icon={CircleAlert}
        title='That did not load'
    />
);
