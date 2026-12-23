import type {JSX} from 'react';

import type {Result} from '@/lib/format';

import {Badge} from '@/components/ui/badge';
import {RESULT_LABELS} from '@/lib/format';

interface ResultBadgeProps {
    result: Result;
}

const STYLES: Record<Result, string> = {
    loss      : 'bg-destructive/15 text-destructive',
    unfinished: 'bg-muted text-muted-foreground',
    unknown   : 'bg-muted text-muted-foreground',
    win       : 'bg-success/15 text-success',
};

export const ResultBadge = ({result}: ResultBadgeProps): JSX.Element => (
    <Badge className={STYLES[result]}>{RESULT_LABELS[result]}</Badge>
);
