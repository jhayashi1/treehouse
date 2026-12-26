import type {JSX, ReactNode} from 'react';

import {Link} from '@tanstack/react-router';

import {PerkLabel} from '@/components/game/perk-icon';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {keepFilters} from '@/lib/filters';
import {formatDate, runResult} from '@/lib/format';
import {useRuns} from '@/lib/queries';

import type {ReaderState, ReaderStatus} from '../../../shared/live';
import type {RunSummary} from '../../../shared/types';

import {CaptureSwitch} from './days';
import {Stage} from './scenery';
import {Tower} from './tower';

interface IdleProps {
    status: ReaderStatus;
}

interface LastRunProps {
    run: RunSummary;
}

interface Message {
    action?: ReactNode;
    text   : string;
    title  : string;
}

const TurnOn = (): JSX.Element => (
    <Button
        className='mt-4'
        onClick={() => {
            void window.api.setLiveCapture(true);
        }}
    >
        Turn on live capture
    </Button>
);

const MESSAGES: Record<ReaderState, (detail: string) => Message> = {
    attached: () => ({
        text : 'The game is running. Start a run and it shows up here.',
        title: 'Connected to Oaken Tower',
    }),
    off: () => ({
        action: <TurnOn />,
        text  : 'With it on, the tracker follows your run as you play: what you buy, what each item does in every combat, and where your gold goes. It only reads from the game and never changes it.',
        title : 'Live capture is off',
    }),
    unsupported: (detail) => ({
        text : `This version of Oaken Tower could not be read: ${detail}. Finished runs are still imported from the save file.`,
        title: 'Live capture is not available',
    }),
    waiting: () => ({
        text : 'Start a run and it shows up here.',
        title: 'Waiting for Oaken Tower',
    }),
};

const LastRun = ({run}: LastRunProps): JSX.Element => (
    <div className='mt-6'>
        <p className='text-xs text-muted-foreground'>{`Your last run, ${formatDate(run.playedOn)}`}</p>
        <p className='mt-0.5 text-lg font-semibold'>{`${runResult(run) === 'win' ? 'Won' : 'Lost'} on day ${String(run.finalDay ?? '-')}`}</p>
        {run.perk && (
            <p className='mt-1.5 text-sm text-muted-foreground'>
                <PerkLabel
                    name={run.perk.name}
                    perk={run.perk.key}
                />
            </p>
        )}
        <div className='mt-4 flex gap-2'>
            <Button
                asChild
                variant='secondary'
            >
                <Link
                    params={{runId: String(run.id)}}
                    search={keepFilters}
                    to='/runs/$runId'
                >
                    Open last run
                </Link>
            </Button>
            <Button
                asChild
                variant='ghost'
            >
                <Link
                    search={keepFilters}
                    to='/runs'
                >
                    All runs
                </Link>
            </Button>
        </div>
    </div>
);

// No run to follow: why, and the run that was finished last to look at meanwhile.
export const Idle = ({status}: IdleProps): JSX.Element => {
    const {data: runs, isPending} = useRuns({});
    const last = runs?.find((run) => run.complete);
    const {action, text, title} = MESSAGES[status.state](status.detail);
    return (
        <Stage
            label={title}
            scene='fight'
        >
            <div className='mx-auto flex max-w-2xl items-center gap-8 rounded-lg bg-card/95 p-6'>
                {isPending && <Skeleton className='h-70 w-44' />}
                {last && last.items.length > 0 && (
                    <Tower
                        items={last.items}
                        label='The tower of your last run'
                    />
                )}
                <div className='min-w-72 flex-1'>
                    <h1 className='text-xl font-semibold'>{title}</h1>
                    <p className='mt-1 text-sm text-muted-foreground'>{text}</p>
                    {action}
                    {last && <LastRun run={last} />}
                    {status.state !== 'off' && (
                        <div className='mt-5 flex border-t pt-4'>
                            <CaptureSwitch enabled />
                        </div>
                    )}
                </div>
            </div>
        </Stage>
    );
};
