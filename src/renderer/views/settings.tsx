import type {JSX} from 'react';

import {Check, ChevronDown, Copy, FolderOpen, X} from 'lucide-react';
import {useState} from 'react';

import type {Tone} from '@/components/pill';

import {Page} from '@/components/page';
import {Pill} from '@/components/pill';
import {Section} from '@/components/section';
import {Button} from '@/components/ui/button';
import {Switch} from '@/components/ui/switch';
import {useLive} from '@/lib/live';
import {useStatus, useUpdates} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {ReaderState} from '../../shared/live';
import type {KnownPath, UpdateStatus} from '../../shared/types';

import {CAN_CHECK_FOR_UPDATES} from '../../shared/types';

interface CopyButtonProps {
    // What is copied, for screen readers, when the button's own word would not say.
    about?: string;
    label : string;
    text  : string;
}

type CopyState = 'copied' | 'failed' | 'idle';

interface PathRowProps {
    label: string;
    // Null when it is not there to be opened.
    path : null | string;
    which: KnownPath;
}

const COPY_FEEDBACK_MS = 2000;

const COPY_ICONS = {copied: Check, failed: X, idle: Copy};

const READER: Record<ReaderState, {label: string; tone: Tone}> = {
    attached   : {label: 'Reading the game', tone: 'emerald'},
    off        : {label: 'Off', tone: 'muted'},
    unsupported: {label: 'Not available', tone: 'crimson'},
    waiting    : {label: 'Waiting for the game', tone: 'amber'},
};

const UPDATES: Record<UpdateStatus, {label: string; tone: Tone}> = {
    checking    : {label: 'Checking for updates', tone: 'muted'},
    current     : {label: 'Up to date', tone: 'emerald'},
    downloading : {label: 'Downloading an update', tone: 'azure'},
    failed      : {label: 'Update failed', tone: 'crimson'},
    idle        : {label: 'Not checked yet', tone: 'muted'},
    ready       : {label: 'Ready to install', tone: 'amber'},
    'signed-out': {label: 'Needs GitHub sign-in', tone: 'crimson'},
    unavailable : {label: 'Not available in this build', tone: 'muted'},
};

const CopyButton = ({about, label, text}: CopyButtonProps): JSX.Element => {
    const [state, setState] = useState<CopyState>('idle');
    const Icon = COPY_ICONS[state];
    const showFor = (next: CopyState): void => {
        setState(next);
        setTimeout(() => {
            setState('idle');
        }, COPY_FEEDBACK_MS);
    };
    return (
        <Button
            onClick={() => {
                void navigator.clipboard.writeText(text).then(
                    () => {
                        showFor('copied');
                    },
                    () => {
                        showFor('failed');
                    }
                );
            }}
            size='sm'
            variant='secondary'
        >
            <Icon />
            <span aria-live='polite'>
                {state === 'idle' && label}
                {state === 'copied' && 'Copied'}
                {state === 'failed' && 'Could not copy'}
                {state === 'idle' && about !== undefined && <span className='sr-only'>{` ${about}`}</span>}
            </span>
        </Button>
    );
};

const PathRow = ({label, path, which}: PathRowProps): JSX.Element => (
    <li className='flex items-center justify-between gap-4 rounded-lg px-3 py-2.5 well'>
        <div className='min-w-0'>
            <p className='text-xs text-muted-foreground'>{label}</p>
            <p className='mt-0.5 font-mono text-xs break-all'>{path ?? 'Not found'}</p>
        </div>
        {path !== null && (
            <div className='flex shrink-0 gap-1.5'>
                <CopyButton
                    about={`the path of ${label.toLowerCase()}`}
                    label='Copy'
                    text={path}
                />
                <Button
                    aria-label={`Show ${label.toLowerCase()} in Explorer`}
                    onClick={() => {
                        void window.api.openPath(which);
                    }}
                    size='sm'
                    variant='secondary'
                >
                    <FolderOpen />
                    Open
                </Button>
            </div>
        )}
    </li>
);

const LiveCaptureSection = (): JSX.Element => {
    const live = useLive();
    return (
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
            title={(
                <>
                    Live capture
                    {live && (
                        <Pill
                            dot='still'
                            tone={READER[live.status.state].tone}
                        >
                            {READER[live.status.state].label}
                        </Pill>
                    )}
                </>
            )}
        >
            <p className='text-xs text-muted-foreground'>
                {live?.status.detail ?? 'Checking for the game'}
                {live?.status.version && ` (game version ${live.status.version})`}
            </p>
        </Section>
    );
};

const UpdatesSection = (): JSX.Element => {
    const {data: updates} = useUpdates();
    const ready = updates?.status === 'ready';
    return (
        <Section
            action={(
                <div className='flex shrink-0 gap-2'>
                    {ready && (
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
            className={cn(ready && 'border-primary/45!')}
            description='New versions come from the releases on GitHub. They download in the background and are only installed when you choose to restart.'
            title={(
                <>
                    Updates
                    {updates && <Pill tone={UPDATES[updates.status].tone}>{UPDATES[updates.status].label}</Pill>}
                </>
            )}
        >
            {updates && <p className='text-xs text-muted-foreground'>{`You have version ${updates.currentVersion}. ${updates.detail}`}</p>}
        </Section>
    );
};

const FilesSection = (): JSX.Element => {
    const {data: status} = useStatus();
    return (
        <Section
            description='Everything is kept on this computer. Nothing is uploaded.'
            title='Files'
        >
            {status && (
                <ul className='flex flex-col gap-2'>
                    <PathRow
                        label='Game folder'
                        path={status.gameDir}
                        which='game'
                    />
                    <PathRow
                        label='Save file'
                        path={status.saveFound ? status.savePath : null}
                        which='save'
                    />
                    <PathRow
                        label='Your stats'
                        path={status.databasePath}
                        which='database'
                    />
                </ul>
            )}
        </Section>
    );
};

const DiagnosticsSection = (): JSX.Element => {
    const {data: status} = useStatus();
    const live = useLive();
    const [open, setOpen] = useState(false);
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
    return (
        <Section
            action={(
                <div className='flex shrink-0 gap-1.5'>
                    <Button
                        aria-controls='diagnostics'
                        aria-expanded={open}
                        onClick={() => {
                            setOpen(!open);
                        }}
                        size='sm'
                        variant='ghost'
                    >
                        <ChevronDown className={cn('transition-transform motion-reduce:transition-none', open && 'rotate-180')} />
                        {open ? 'Hide the details' : 'Show the details'}
                    </Button>
                    <CopyButton
                        label='Copy diagnostics'
                        text={diagnostics}
                    />
                </div>
            )}
            description='What the tracker can currently see, for when something looks wrong. It holds file paths and version numbers only.'
            title='Diagnostics'
        >
            {open && (
                <pre
                    className='overflow-x-auto rounded-lg p-4 text-xs well'
                    id='diagnostics'
                >
                    {diagnostics}
                </pre>
            )}
        </Section>
    );
};

export const Settings = (): JSX.Element => (
    <Page
        subtitle='Where your stats come from and where they are kept'
        title='Settings'
    >
        <div className='flex max-w-3xl flex-col gap-4'>
            <LiveCaptureSection />
            <UpdatesSection />
            <FilesSection />
            <DiagnosticsSection />
        </div>
    </Page>
);
