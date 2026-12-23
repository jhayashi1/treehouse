import type {JSX, ReactNode} from 'react';

import {Badge} from '@/components/ui/badge';
import {cn} from '@/lib/utils';

export type Tone = 'amber' | 'azure' | 'crimson' | 'emerald' | 'muted';

interface PillProps {
    children: ReactNode;
    // A dot ahead of the words; it pulses while something is going on.
    dot?    : 'pulse' | 'still';
    tone    : Tone;
}

interface StatusDotProps {
    className?: string;
    pulse?    : boolean;
}

const TONES: Record<Tone, string> = {
    amber  : 'border-primary/25 bg-primary/12 text-primary',
    azure  : 'border-chart-1/25 bg-chart-1/15 text-[color-mix(in_oklch,var(--chart-1),white_35%)]',
    crimson: 'border-destructive/25 bg-destructive/15 text-destructive',
    emerald: 'border-success/25 bg-success/12 text-success',
    muted  : 'border-border bg-well text-muted-foreground',
};

export const StatusDot = ({className, pulse = false}: StatusDotProps): JSX.Element => (
    <span className={cn('size-2 shrink-0 rounded-full bg-current', pulse && 'animate-pulse motion-reduce:animate-none', className)} />
);

export const Pill = ({children, dot, tone}: PillProps): JSX.Element => (
    <Badge className={TONES[tone]}>
        {dot && (
            <StatusDot
                className='size-1.5'
                pulse={dot === 'pulse'}
            />
        )}
        {children}
    </Badge>
);
