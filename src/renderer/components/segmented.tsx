import type {JSX, ReactNode} from 'react';

import {motion} from 'motion/react';
import {useId} from 'react';

import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group';
import {cn} from '@/lib/utils';

interface SegmentedProps<Value extends string> {
    className?: string;
    // What is being chosen, for screen readers.
    label     : string;
    onChange  : (value: Value) => void;
    options   : {label: ReactNode; value: Value}[];
    // Amber for choosing what a view shows; quiet for narrowing it down.
    tone?     : 'amber' | 'quiet';
    value     : Value;
}

const ITEM = 'relative h-7 rounded-[4px] border border-transparent bg-transparent! px-2.5 text-xs text-muted-foreground data-[state=off]:hover:bg-accent/60! active:bg-accent!';

const THUMB = {
    amber: 'border-primary/40 bg-primary shadow-[0_1px_4px_oklch(0_0_0/30%)]',
    quiet: 'border-[var(--border-strong)] bg-secondary',
};

const TEXT = {
    amber: 'data-[state=on]:font-semibold data-[state=on]:text-primary-foreground',
    quiet: 'data-[state=on]:text-foreground',
};

const SLIDE = {damping: 34, stiffness: 500, type: 'spring'} as const;

// A row of choices of which exactly one is always taken.
export const Segmented = <Value extends string>({className, label, onChange, options, tone = 'quiet', value}: SegmentedProps<Value>): JSX.Element => {
    const groupId = useId();
    return (
        <ToggleGroup
            aria-label={label}
            className={cn('well shrink-0 rounded-[5px] p-[3px]', className)}
            onValueChange={(next) => {
                const chosen = options.find((option) => option.value === next);
                // Pressing the choice already taken would otherwise leave none.
                if (chosen) {
                    onChange(chosen.value);
                }
            }}
            spacing={1}
            type='single'
            value={value}
        >
            {options.map((option) => {
                const active = option.value === value;
                return (
                    <ToggleGroupItem
                        className={cn(ITEM, TEXT[tone])}
                        key={option.value}
                        value={option.value}
                    >
                        {active && (
                            <motion.span
                                aria-hidden
                                className={cn('pointer-events-none absolute inset-0 rounded-[4px] border', THUMB[tone])}
                                layoutId={`segmented-${groupId}`}
                                transition={SLIDE}
                            />
                        )}
                        <span className='relative z-10 inline-flex items-center gap-1.5'>{option.label}</span>
                    </ToggleGroupItem>
                );
            })}
        </ToggleGroup>
    );
};
