import type {JSX, ReactNode} from 'react';

import {ArrowDown, ArrowUp, ArrowUpDown} from 'lucide-react';

import type {Sort} from '@/lib/sort';

import {Button} from '@/components/ui/button';
import {TableHead} from '@/components/ui/table';
import {ariaSort} from '@/lib/sort';
import {cn} from '@/lib/utils';

interface SortButtonProps<Key extends string> {
    children  : ReactNode;
    className?: string;
    column    : Key;
    onSort    : (key: Key) => void;
    // Shows an arrow only once it is the one sorted by, for a row of many.
    quiet?    : boolean;
    sort      : Sort<Key>;
}

interface SortHeaderProps<Key extends string> extends SortButtonProps<Key> {
    // Right for a column of numbers, so the label ends where the numbers do. Centre for a
    // table whose figures sit under the middle of their headings.
    align?: 'center' | 'left' | 'right';
}

// The clickable part of a sortable column's header: its label and an arrow for the direction.
export const SortButton = <Key extends string>({children, className, column, onSort, quiet = false, sort}: SortButtonProps<Key>): JSX.Element => {
    const active = sort.key === column;
    const Icon = active ? (sort.descending ? ArrowDown : ArrowUp) : ArrowUpDown;
    return (
        <Button
            className={cn('h-auto min-h-8 px-2 py-1 text-left leading-tight whitespace-normal', className)}
            onClick={() => {
                onSort(column);
            }}
            size='sm'
            variant='ghost'
        >
            {children}
            {(active || !quiet) && <Icon className={active ? 'size-3 text-primary' : 'size-3 text-muted-foreground'} />}
        </Button>
    );
};

export const SortHeader = <Key extends string>({align = 'left', className, ...button}: SortHeaderProps<Key>): JSX.Element => (
    <TableHead
        aria-sort={ariaSort(button.sort, button.sort.key === button.column)}
        className={cn('whitespace-normal', {center: 'text-center', left: '', right: 'text-right'}[align], className)}
    >
        <SortButton
            {...button}
            className={{center: 'text-center', left: '-ml-2', right: '-mr-2 flex-row-reverse'}[align]}
        />
    </TableHead>
);
