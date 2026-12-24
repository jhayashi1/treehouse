import type {JSX} from 'react';

import type {Tone} from '@/components/pill';
import type {Result} from '@/lib/format';

import {Pill} from '@/components/pill';
import {RESULT_LABELS} from '@/lib/format';

interface ResultBadgeProps {
    result: Result;
}

const TONES: Record<Result, Tone> = {
    conceded  : 'crimson',
    loss      : 'crimson',
    unfinished: 'muted',
    unknown   : 'muted',
    win       : 'emerald',
};

export const ResultBadge = ({result}: ResultBadgeProps): JSX.Element => (
    <Pill tone={TONES[result]}>{RESULT_LABELS[result]}</Pill>
);
