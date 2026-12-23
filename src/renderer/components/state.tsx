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
    <div className='flex h-full min-h-80 flex-col items-center justify-center gap-4 text-center'>
        <div className='flex size-16 items-center justify-center rounded-2xl bg-card text-primary'>
            <Icon className='size-8' />
        </div>
        <div>
            <h2 className='text-lg font-semibold tracking-tight'>{title}</h2>
            <p className='mt-1 max-w-[65ch] text-sm text-muted-foreground'>{description}</p>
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
