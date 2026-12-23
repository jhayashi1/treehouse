import type {JSX} from 'react';

import {useState} from 'react';

import {Page} from '@/components/page';
import {Section} from '@/components/section';
import {Button} from '@/components/ui/button';
import {Switch} from '@/components/ui/switch';
import {useLive} from '@/lib/live';
import {useStatus, useUpdates} from '@/lib/queries';

import type {UpdateStatus} from '../../shared/types';

import {CAN_CHECK_FOR_UPDATES} from '../../shared/types';

type CopyState = 'copied' | 'failed' | 'idle';

interface PathRowProps {
    label: string;
    value: string;
}

const COPY_LABELS: Record<CopyState, string> = {
    copied: 'Copied',
    failed: 'Could not copy',
    idle  : 'Copy diagnostics',
};

const COPY_FEEDBACK_MS = 2000;

const UPDATE_LABELS: Record<UpdateStatus, string> = {
    checking    : 'Checking for updates',
    current     : 'Up to date',
    downloading : 'Downloading an update',
    failed      : 'Update failed',
    idle        : 'Not checked yet',
    ready       : 'Ready to install',
    'signed-out': 'Needs GitHub sign-in',
    unavailable : 'Not available in this build',
};

const PathRow = ({label, value}: PathRowProps): JSX.Element => (
    <div className='contents'>
        <dt className='text-muted-foreground'>{label}</dt>
        <dd className='font-mono text-xs break-all'>{value}</dd>
    </div>
);

const UpdatesSection = (): JSX.Element => {
    const {data: updates} = useUpdates();

    return (
        <Section
            action={(
                <div className='flex shrink-0 gap-2'>
                    {updates?.status === 'ready' && (
                        <Button
                            onClick={() => {
                                void window.api.installUpdate();
                            }}
                        >
                            Restart to update
                        </Button>
                    )}
                    <Button
                        disabled={!updates || !CAN_CHECK_FOR_UPDATES.includes(updates.status)}
                        onClick={() => {
                            void window.api.checkForUpdates();
                        }}
                        variant='secondary'
                    >
                        Check for updates
                    </Button>
                </div>
            )}
            description='New versions come from the releases on GitHub. They download in the background and are only installed when you choose to restart.'
            title='Updates'
        >
            <dl className='grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 text-sm'>
                <dt className='text-muted-foreground'>Current version</dt>
                <dd>{updates?.currentVersion}</dd>
                <dt className='text-muted-foreground'>Status</dt>
                <dd>
                    {updates && UPDATE_LABELS[updates.status]}
                    <p className='mt-1 text-xs text-muted-foreground'>{updates?.detail}</p>
                </dd>
            </dl>
        </Section>
    );
};

export const Settings = (): JSX.Element => {
    const {data: status} = useStatus();
    const live = useLive();
    const [copyState, setCopyState] = useState<CopyState>('idle');

    const diagnostics = JSON.stringify({
        databasePath: status?.databasePath ?? null,
        gameFolder  : status?.gameDir ?? null,
        gameVersion : live?.status.version ?? null,
        liveCapture : live?.status.state ?? null,
        liveDetail  : live?.status.detail ?? null,
        runsOnRecord: status?.runs ?? null,
        saveFile    : status?.savePath ?? null,
        saveFound   : status?.saveFound ?? null,
    }, null, 2);

    const copy = (): void => {
        const showFor = (state: CopyState): void => {
            setCopyState(state);
            setTimeout(() => {
                setCopyState('idle');
            }, COPY_FEEDBACK_MS);
        };
        void navigator.clipboard.writeText(diagnostics).then(
            () => {
                showFor('copied');
            },
            () => {
                showFor('failed');
            }
        );
    };

    return (
        <Page
            subtitle='Where your stats come from and where they are kept'
            title='Settings'
        >
            <div className='flex max-w-3xl flex-col gap-4'>
                <Section
                    action={(
                        <Switch
                            aria-label='Live capture'
                            checked={live?.enabled ?? false}
                            disabled={!live}
                            onCheckedChange={(checked) => {
                                void window.api.setLiveCapture(checked);
                            }}
                        />
                    )}
                    description='Reads the running game to record purchases, fights and gold as you play. It only reads: it never changes the game or contacts its servers. Whether that is acceptable to you in ranked play is your call. With it off, finished runs are still imported from the save file.'
                    title='Live capture'
                >
                    <p className='text-sm'>
                        {live?.status.detail ?? 'Checking for the game'}
                        {live?.status.version && (
                            <span className='text-muted-foreground'>{` (game version ${live.status.version})`}</span>
                        )}
                    </p>
                </Section>
                <Section
                    description='Everything is kept on this computer. Nothing is uploaded.'
                    title='Files'
                >
                    <dl className='grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 text-sm'>
                        <PathRow
                            label='Game folder'
                            value={status?.gameDir ?? 'Not found'}
                        />
                        <PathRow
                            label='Save file'
                            value={status ? `${status.savePath}${status.saveFound ? '' : ' (not found)'}` : ''}
                        />
                        <PathRow
                            label='Your stats'
                            value={status?.databasePath ?? ''}
                        />
                    </dl>
                </Section>
                <UpdatesSection />
                <Section
                    action={(
                        <Button
                            onClick={copy}
                            variant='secondary'
                        >
                            {COPY_LABELS[copyState]}
                        </Button>
                    )}
                    description='What the tracker can currently see, for when something looks wrong. It holds file paths and version numbers only.'
                    title='Diagnostics'
                >
                    <pre className='overflow-x-auto rounded-md bg-muted p-4 text-xs'>{diagnostics}</pre>
                </Section>
            </div>
        </Page>
    );
};
