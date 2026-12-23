import type {JSX} from 'react';

import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {RUN_MODES} from '@/lib/filters';
import {MODE_LABELS} from '@/lib/format';

import type {RunMode} from '../../shared/types';

interface ModeSelectProps {
    onChange: (mode?: RunMode) => void;
    value?  : RunMode;
}

const ALL = 'all';

export const ModeSelect = ({onChange, value}: ModeSelectProps): JSX.Element => (
    <Select
        onValueChange={(choice) => {
            onChange(RUN_MODES.find((mode) => mode === choice));
        }}
        value={value ?? ALL}
    >
        <SelectTrigger
            aria-label='Game mode'
            className='w-34'
        >
            <SelectValue />
        </SelectTrigger>
        <SelectContent>
            <SelectItem value={ALL}>All modes</SelectItem>
            {RUN_MODES.map((mode) => (
                <SelectItem
                    key={mode}
                    value={mode}
                >
                    {MODE_LABELS[mode]}
                </SelectItem>
            ))}
        </SelectContent>
    </Select>
);
