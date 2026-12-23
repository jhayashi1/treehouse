import type {JSX} from 'react';

import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {MODE_LABELS} from '@/lib/format';
import {ALL_MODES, RUN_MODES} from '@/lib/queries';

interface ModeSelectProps {
    onChange: (mode: string) => void;
    value   : string;
}

export const ModeSelect = ({onChange, value}: ModeSelectProps): JSX.Element => (
    <Select
        onValueChange={onChange}
        value={value}
    >
        <SelectTrigger
            aria-label='Game mode'
            className='w-40'
        >
            <SelectValue />
        </SelectTrigger>
        <SelectContent>
            <SelectItem value={ALL_MODES}>All modes</SelectItem>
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
