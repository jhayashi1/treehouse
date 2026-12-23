import type {JSX} from 'react';

import {Search} from 'lucide-react';

import {Input} from '@/components/ui/input';

interface SearchInputProps {
    label   : string;
    onChange: (value: string) => void;
    value   : string;
}

export const SearchInput = ({label, onChange, value}: SearchInputProps): JSX.Element => (
    <div className='relative'>
        <Search className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground' />
        <Input
            aria-label={label}
            className='w-56 bg-well pl-8 text-xs md:text-xs dark:bg-well'
            onChange={(event) => {
                onChange(event.target.value);
            }}
            placeholder={label}
            type='search'
            value={value}
        />
    </div>
);
