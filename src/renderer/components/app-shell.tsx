import type {LucideIcon} from 'lucide-react';
import type {CSSProperties, JSX, ReactNode} from 'react';

import {Link, Outlet, useLocation} from '@tanstack/react-router';
import {History, Lightbulb, Radio, Settings, Swords} from 'lucide-react';
import {useState} from 'react';

import {StatusDot} from '@/components/pill';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarTrigger
} from '@/components/ui/sidebar';
import {keepFilters} from '@/lib/filters';
import {formatTime, plural} from '@/lib/format';
import {useLive, useLiveDay} from '@/lib/live';
import {useStatus, useUpdates} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {ReaderState} from '../../shared/live';

import appIcon from '../../../build/icon.png';

interface NavItem {
    badge?: () => JSX.Element | null;
    icon  : LucideIcon;
    label : string;
    to    : '/insights' | '/items' | '/live' | '/runs' | '/settings';
}

interface StatusLinkProps {
    active?: boolean;
    detail : string;
    // The color of the dot, as a text color.
    dot    : string;
    title  : string;
    to     : '/live' | '/settings';
}

interface TooltipLinesProps {
    children: ReactNode;
}

// Slimmer than the sidebar's own defaults, so wide tables have room in a small window.
const WIDTHS = {'--sidebar-width': '13.75rem', '--sidebar-width-icon': '4rem'} as CSSProperties;

const COLLAPSED_KEY = 'sidebar-collapsed';

const READER: Record<ReaderState, {dot: string; title: string}> = {
    attached   : {dot: 'text-success', title: 'Reading the game'},
    off        : {dot: 'text-muted-foreground', title: 'Live capture off'},
    unsupported: {dot: 'text-destructive', title: 'Live capture unavailable'},
    waiting    : {dot: 'text-primary', title: 'Waiting for the game'},
};

// A nav badge sits at the end of its row, and on the icon's corner once the sidebar is
// collapsed to icons.
const BADGE = 'ml-auto shrink-0 group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1 group-data-[collapsible=icon]:right-1';

const LiveBadge = (): JSX.Element | null => {
    const day = useLiveDay();
    return day === null
        ? null
        : (
            <span className={cn(BADGE, 'inline-flex items-center gap-1.5 rounded-sm text-[0.6875rem] font-semibold text-success tabular-nums group-data-[state=expanded]:bg-success/12 group-data-[state=expanded]:px-1.5 group-data-[state=expanded]:py-0.5')}>
                <StatusDot
                    className='size-1.5 group-data-[collapsible=icon]:size-2'
                    pulse
                />
                <span className='group-data-[collapsible=icon]:sr-only'>{`Day ${String(day)}`}</span>
            </span>
        );
};

const UpdateBadge = (): JSX.Element | null => {
    const {data: updates} = useUpdates();
    return updates?.status === 'ready'
        ? (
            <span className={cn(BADGE, 'text-primary')}>
                <StatusDot className='block' />
                <span className='sr-only'>Update ready to install</span>
            </span>
        )
        : null;
};

const NAV: NavItem[] = [
    {badge: LiveBadge, icon: Radio, label: 'Live', to: '/live'},
    {icon: History, label: 'Runs', to: '/runs'},
    {icon: Swords, label: 'Items', to: '/items'},
    {icon: Lightbulb, label: 'Insights', to: '/insights'},
    {badge: UpdateBadge, icon: Settings, label: 'Settings', to: '/settings'},
];

const TooltipLines = ({children}: TooltipLinesProps): JSX.Element => <div className='flex flex-col'>{children}</div>;

const StatusLink = ({active = false, detail, dot, title, to}: StatusLinkProps): JSX.Element => (
    <SidebarMenuItem>
        <SidebarMenuButton
            asChild
            className={cn(
                'h-auto gap-2.5 border px-2.5 py-2 group-data-[collapsible=icon]:h-8! group-data-[collapsible=icon]:w-full! group-data-[collapsible=icon]:justify-center',
                active ? 'border-success/20 bg-success/8 hover:bg-success/14' : 'border-sidebar-border bg-foreground/3'
            )}
            tooltip={{
                children: (
                    <TooltipLines>
                        <span>{title}</span>
                        <span className='text-muted-foreground'>{detail}</span>
                    </TooltipLines>
                ),
            }}
        >
            <Link
                search={keepFilters}
                to={to}
            >
                <StatusDot
                    className={dot}
                    pulse={active}
                />
                <span className='min-w-0 text-xs leading-tight group-data-[collapsible=icon]:sr-only'>
                    <span className='block truncate font-medium text-sidebar-foreground'>{title}</span>
                    <span className='mt-0.5 block truncate text-muted-foreground tabular-nums'>{detail}</span>
                </span>
            </Link>
        </SidebarMenuButton>
    </SidebarMenuItem>
);

const ReaderStatus = (): JSX.Element | null => {
    const live = useLive();
    const day = useLiveDay();
    if (!live) {
        return null;
    }
    const {status} = live;
    return (
        <StatusLink
            active={day !== null}
            detail={status.version ? `Game version ${status.version}` : 'Start a run to record it'}
            dot={READER[status.state].dot}
            title={day === null ? READER[status.state].title : `Recording day ${String(day)}`}
            to='/live'
        />
    );
};

const SaveStatus = (): JSX.Element | null => {
    const {data: status} = useStatus();
    if (!status) {
        return null;
    }
    return (
        <StatusLink
            detail={status.lastImport ? `Read at ${formatTime(status.lastImport)}, ${plural(status.runs, 'run')}` : 'Nothing imported yet'}
            dot={status.saveFound ? 'text-success' : 'text-destructive'}
            title={status.saveFound ? 'Save file connected' : 'Save file not found'}
            to='/settings'
        />
    );
};

const TitleBar = (): JSX.Element => (
    <header className='app-drag flex h-9 shrink-0 items-center justify-between border-b border-sidebar-border bg-sidebar pr-[138px] pl-3 shadow-[inset_0_1px_0_oklch(0.95_0.04_80/4%)] select-none'>
        <div className='flex min-w-0 items-center gap-2'>
            <img
                alt=''
                className='size-4 shrink-0 rounded-[4px]'
                draggable={false}
                src={appIcon}
            />
            <span className='truncate text-xs font-medium tracking-tight text-sidebar-foreground/90'>
                Oaken Tracker
            </span>
        </div>
    </header>
);

const Brand = (): JSX.Element => (
    <div className='flex items-center gap-2.5 p-1.5 group-data-[collapsible=icon]:flex-col'>
        <img
            alt='Oaken Tracker'
            className='size-8 shrink-0 rounded-lg'
            draggable={false}
            src={appIcon}
        />
        <div className='min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden'>
            <p className='truncate text-sm font-semibold'>Oaken Tracker</p>
            <p className='text-xs text-muted-foreground'>Run stats</p>
        </div>
        <SidebarTrigger className='text-muted-foreground' />
    </div>
);

export const AppShell = (): JSX.Element => {
    const {pathname} = useLocation();
    const [open, setOpen] = useState(() => localStorage.getItem(COLLAPSED_KEY) === null);
    return (
        <div className='flex h-svh flex-col overflow-hidden'>
            <TitleBar />
            <SidebarProvider
                className='min-h-0 flex-1'
                onOpenChange={(next) => {
                    setOpen(next);
                    if (next) {
                        localStorage.removeItem(COLLAPSED_KEY);
                    } else {
                        localStorage.setItem(COLLAPSED_KEY, 'yes');
                    }
                }}
                open={open}
                style={WIDTHS}
            >
                <Sidebar
                    className='top-9 h-[calc(100svh-2.25rem)]'
                    collapsible='icon'
                >
                    <SidebarHeader className='border-b'><Brand /></SidebarHeader>
                    <SidebarContent>
                        <SidebarGroup className='p-2.5'>
                            <SidebarGroupContent>
                                <SidebarMenu className='gap-1'>
                                    {NAV.map((item) => {
                                        const active = pathname.startsWith(item.to);
                                        return (
                                            <SidebarMenuItem key={item.to}>
                                                <SidebarMenuButton
                                                    asChild
                                                    className={cn(
                                                        'relative h-9 gap-2.5 px-2.5 text-muted-foreground group-data-[collapsible=icon]:h-9! group-data-[collapsible=icon]:w-full! group-data-[collapsible=icon]:justify-center',
                                                        'before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full data-active:bg-linear-90 data-active:from-primary/16 data-active:to-primary/4 data-active:before:bg-primary data-active:[&>svg]:text-primary'
                                                    )}
                                                    isActive={active}
                                                    tooltip={item.label}
                                                >
                                                    <Link
                                                        aria-current={active ? 'page' : undefined}
                                                        search={keepFilters}
                                                        to={item.to}
                                                    >
                                                        <item.icon />
                                                        <span className='group-data-[collapsible=icon]:sr-only'>{item.label}</span>
                                                        {item.badge && <item.badge />}
                                                    </Link>
                                                </SidebarMenuButton>
                                            </SidebarMenuItem>
                                        );
                                    })}
                                </SidebarMenu>
                            </SidebarGroupContent>
                        </SidebarGroup>
                    </SidebarContent>
                    <SidebarFooter className='border-t p-2.5'>
                        <SidebarMenu className='gap-1.5'>
                            <ReaderStatus />
                            <SaveStatus />
                        </SidebarMenu>
                    </SidebarFooter>
                </Sidebar>
                <SidebarInset className='min-h-0 flex-1 overflow-hidden'>
                    {/* Zoomed in far enough, the sidebar becomes a drawer and needs a way to open it. */}
                    <SidebarTrigger className='absolute top-1 left-1 z-10 md:hidden' />
                    <Outlet />
                </SidebarInset>
            </SidebarProvider>
        </div>
    );
};
