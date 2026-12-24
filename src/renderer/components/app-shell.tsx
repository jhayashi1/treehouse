import type {JSX} from 'react';

import {Link, Outlet, useLocation} from '@tanstack/react-router';
import {Settings} from 'lucide-react';
import {motion} from 'motion/react';

import type {Stat} from '@/lib/symbols';

import {StatusDot} from '@/components/pill';
import {StatIcon} from '@/components/stat-icon';
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip';
import {keepFilters} from '@/lib/filters';
import {useLive, useLiveDay} from '@/lib/live';
import {useUpdates} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {ReaderState} from '../../shared/live';

import appIcon from '../../../build/icon.png';

interface NavItem {
    badge?: () => JSX.Element | null;
    label : string;
    stat? : Stat;
    to    : '/insights' | '/items' | '/live' | '/runs' | '/settings';
}

interface StatusPillProps {
    active?: boolean;
    detail : string;
    dot    : string;
    label  : string;
    title  : string;
    to     : '/live' | '/settings';
}

const READER: Record<ReaderState, {dot: string; short: string; title: string}> = {
    attached   : {dot: 'text-success', short: 'Connected', title: 'Reading the game'},
    off        : {dot: 'text-muted-foreground', short: 'Capture off', title: 'Live capture off'},
    unsupported: {dot: 'text-destructive', short: 'Unavailable', title: 'Live capture unavailable'},
    waiting    : {dot: 'text-primary', short: 'Waiting', title: 'Waiting for the game'},
};

const LiveBadge = (): JSX.Element | null => {
    const day = useLiveDay();
    return day === null
        ? null
        : (
            <span className='inline-flex items-center gap-1 rounded-[3px] border border-success/30 bg-success/14 px-1.5 py-0.5 text-[0.6875rem] leading-none font-semibold text-success tabular-nums'>
                <StatusDot
                    className='size-1.5'
                    pulse
                />
                {`Day ${String(day)}`}
            </span>
        );
};

const UpdateBadge = (): JSX.Element | null => {
    const {data: updates} = useUpdates();
    return updates?.status === 'ready'
        ? (
            <span className='text-primary'>
                <StatusDot className='block size-1.5' />
                <span className='sr-only'>Update ready to install</span>
            </span>
        )
        : null;
};

const NAV: NavItem[] = [
    {badge: LiveBadge, label: 'Live', stat: 'day', to: '/live'},
    {label: 'Runs', stat: 'trophies', to: '/runs'},
    {label: 'Items', stat: 'damage', to: '/items'},
    {label: 'Insights', stat: 'lucky', to: '/insights'},
    {badge: UpdateBadge, label: 'Settings', to: '/settings'},
];

const StatusPill = ({active = false, detail, dot, label, title, to}: StatusPillProps): JSX.Element => (
    <Tooltip>
        <TooltipTrigger asChild>
            <Link
                className='inline-flex items-center gap-1.5 rounded-[4px] px-2 py-1 text-[0.6875rem] text-muted-foreground transition-colors outline-none hover:bg-accent/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring'
                search={keepFilters}
                to={to}
            >
                <StatusDot
                    className={cn('size-1.5', dot)}
                    pulse={active}
                />
                <span className='truncate tabular-nums'>{label}</span>
            </Link>
        </TooltipTrigger>
        <TooltipContent side='bottom'>
            <div className='flex flex-col'>
                <span className='font-medium'>{title}</span>
                <span className='text-muted-foreground'>{detail}</span>
            </div>
        </TooltipContent>
    </Tooltip>
);

const StatusStrip = (): JSX.Element | null => {
    const live = useLive();
    const day = useLiveDay();
    const {data: updates} = useUpdates();
    if (!live && !updates) {
        return null;
    }
    const updateReady = updates?.status === 'ready';
    return (
        <div className='app-no-drag hidden shrink-0 items-center rounded-[5px] p-0.5 well lg:flex'>
            {live && (
                <StatusPill
                    active={day !== null}
                    detail={live.status.version ? `Game version ${live.status.version}` : 'Start a run to record it'}
                    dot={READER[live.status.state].dot}
                    label={live.status.version ? `Game v${live.status.version}` : READER[live.status.state].short}
                    title={day === null ? READER[live.status.state].title : `Recording day ${String(day)}`}
                    to='/live'
                />
            )}
            {live && updates && (
                <span
                    aria-hidden
                    className='h-3 w-px bg-border'
                />
            )}
            {updates && (
                <StatusPill
                    active={updateReady}
                    detail={updates.detail}
                    dot={updateReady ? 'text-primary' : 'text-muted-foreground/70'}
                    label={`App v${updates.currentVersion}`}
                    title={updateReady ? `Update ready (v${updates.newVersion ?? ''})` : `Treehouse v${updates.currentVersion}`}
                    to='/settings'
                />
            )}
        </div>
    );
};

const NAV_SPRING = {damping: 34, stiffness: 480, type: 'spring'} as const;

const TopRibbon = (): JSX.Element => {
    const {pathname} = useLocation();
    return (
        <header className='app-drag flex h-[46px] shrink-0 items-center justify-between gap-3 border-b border-primary/18 bg-linear-180 from-[#1b1410] to-[#130e0b] pr-[138px] pl-3.5 shadow-[inset_0_1px_0_oklch(0.95_0.04_80/5%)] select-none'>
            <div className='flex h-full min-w-0 items-center gap-3'>
                <Link
                    className='app-no-drag flex shrink-0 items-center gap-2 rounded-sm pr-3 border-r border-border outline-none focus-visible:ring-2 focus-visible:ring-ring'
                    search={keepFilters}
                    to='/live'
                >
                    <img
                        alt=''
                        className='size-6 shrink-0 rounded-[5px] shadow-[0_2px_6px_rgba(0,0,0,0.55)]'
                        draggable={false}
                        src={appIcon}
                    />
                    <span className='font-display truncate text-[0.9375rem] font-bold text-[#f4dfb9]'>
                        Treehouse
                    </span>
                </Link>
                <nav
                    aria-label='Main'
                    className='app-no-drag flex h-full items-center'
                >
                    {NAV.map((item) => {
                        const active = pathname.startsWith(item.to);
                        return (
                            <Link
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                    'relative flex h-full items-center gap-1.5 px-3 text-[0.8125rem] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                                    active
                                        ? 'text-[#f6d58f]'
                                        : 'text-muted-foreground hover:bg-primary/5 hover:text-foreground'
                                )}
                                key={item.to}
                                search={keepFilters}
                                to={item.to}
                            >
                                {active && (
                                    <motion.span
                                        aria-hidden
                                        className='pointer-events-none absolute inset-0 bg-linear-180 from-primary/14 to-primary/3 after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-primary after:shadow-[0_0_8px_oklch(0.79_0.145_76/65%)]'
                                        layoutId='top-nav-active'
                                        transition={NAV_SPRING}
                                    />
                                )}
                                <span className='relative z-10 flex items-center gap-1.5'>
                                    {item.stat
                                        ? (
                                            <StatIcon
                                                bare
                                                className={cn('size-4 transition-opacity', !active && 'opacity-75')}
                                                stat={item.stat}
                                            />
                                        )
                                        : <Settings className={cn('size-3.5 shrink-0', active && 'text-primary')} />}
                                    <span>{item.label}</span>
                                    {item.badge && <item.badge />}
                                </span>
                            </Link>
                        );
                    })}
                </nav>
            </div>
            <StatusStrip />
        </header>
    );
};

export const AppShell = (): JSX.Element => (
    <TooltipProvider>
        <div className='flex h-svh flex-col overflow-hidden'>
            <TopRibbon />
            <main className='min-h-0 flex-1 overflow-hidden'>
                <Outlet />
            </main>
        </div>
    </TooltipProvider>
);
