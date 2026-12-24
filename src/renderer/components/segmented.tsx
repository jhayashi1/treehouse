import type {JSX, ReactNode} from 'react';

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

const ITEM = 'h-7 rounded-[4px] border border-transparent px-2.5 text-xs text-muted-foreground hover:bg-accent/60 active:bg-accent';

const TONES = {
    amber: 'data-[state=on]:border-primary/40 data-[state=on]:bg-primary data-[state=on]:font-semibold data-[state=on]:text-primary-foreground',
    quiet: 'data-[state=on]:border-[var(--border-strong)] data-[state=on]:bg-secondary data-[state=on]:text-foreground',
};

// A row of choices of which exactly one is always taken.
export const Segmented = <Value extends string>({className, label, onChange, options, tone = 'quiet', value}: SegmentedProps<Value>): JSX.Element => (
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
        {options.map((option) => (
            <ToggleGroupItem
                className={cn(ITEM, TONES[tone])}
                key={option.value}
                value={option.value}
            >
                {option.label}
            </ToggleGroupItem>
        ))}
    </ToggleGroup>
);
