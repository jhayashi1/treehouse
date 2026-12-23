import type {JSX} from 'react';

import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {cn} from '@/lib/utils';

interface FilterSelectProps<Value extends string> {
    // What the choice of no filter is called, e.g. "All modes".
    all     : string;
    // What is being filtered by, for screen readers.
    label   : string;
    onChange: (value?: Value) => void;
    options : {label: string; value: Value}[];
    value?  : Value;
}

const ALL = '*';

export const FilterSelect = <Value extends string>({all, label, onChange, options, value}: FilterSelectProps<Value>): JSX.Element => (
    <Select
        onValueChange={(choice) => {
            onChange(options.find((option) => option.value === choice)?.value);
        }}
        value={value ?? ALL}
    >
        <SelectTrigger
            aria-label={label}
            className={cn('w-30 bg-well text-xs dark:bg-well', value !== undefined && 'border-primary/40 text-primary')}
        >
            <SelectValue />
        </SelectTrigger>
        <SelectContent>
            <SelectItem value={ALL}>{all}</SelectItem>
            {options.map((option) => (
                <SelectItem
                    key={option.value}
                    value={option.value}
                >
                    {option.label}
                </SelectItem>
            ))}
        </SelectContent>
    </Select>
);
