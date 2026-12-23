import type {LucideIcon} from 'lucide-react';
import type {JSX} from 'react';

import {Link, Outlet, useLocation} from '@tanstack/react-router';
import {Castle, History, Lightbulb, Radio, Settings, Swords} from 'lucide-react';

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
    SidebarProvider
} from '@/components/ui/sidebar';
import {formatTime} from '@/lib/format';
import {useLive} from '@/lib/live';
import {useStatus} from '@/lib/queries';
import {cn} from '@/lib/utils';

import type {ReaderState} from '../../shared/live';

interface NavItem {
    icon : LucideIcon;
    label: string;
    to   : '/insights' | '/items' | '/live' | '/runs' | '/settings';
}

interface StatusLineProps {
    detail: string;
    dot   : string;
    title : string;
}

const NAV: NavItem[] = [
    {icon: Radio, label: 'Live', to: '/live'},
    {icon: History, label: 'Runs', to: '/runs'},
    {icon: Swords, label: 'Items', to: '/items'},
    {icon: Lightbulb, label: 'Insights', to: '/insights'},
    {icon: Settings, label: 'Settings', to: '/settings'},
];

const READER: Record<ReaderState, {dot: string; title: string}> = {
    attached   : {dot: 'bg-success', title: 'Reading the game'},
    off        : {dot: 'bg-muted-foreground', title: 'Live capture off'},
    unsupported: {dot: 'bg-destructive', title: 'Live capture unavailable'},
    waiting    : {dot: 'bg-gold', title: 'Waiting for the game'},
};

const StatusLine = ({detail, dot, title}: StatusLineProps): JSX.Element => (
    <div className='flex items-start gap-2 px-2 py-1 text-xs text-muted-foreground'>
        <span className={cn('mt-1 size-2 shrink-0 rounded-full', dot)} />
        <div>
            <p className='text-sidebar-foreground'>{title}</p>
            <p>{detail}</p>
        </div>
    </div>
);

const ReaderStatus = (): JSX.Element | null => {
    const live = useLive();
    if (!live) {
        return null;
    }
    const {sample, status} = live;
    const recording = status.state === 'attached' && sample?.inRun && sample.day !== null;
    return (
        <StatusLine
            detail={recording ? `Recording day ${String(sample.day)}` : (status.version ? `Game version ${status.version}` : 'Start a run to record it')}
            dot={READER[status.state].dot}
            title={READER[status.state].title}
        />
    );
};

const SaveStatus = (): JSX.Element | null => {
    const {data: status} = useStatus();
    if (!status) {
        return null;
    }
    return (
        <StatusLine
            detail={status.lastImport ? `Imported at ${formatTime(status.lastImport)}` : 'Nothing imported yet'}
            dot={status.saveFound ? 'bg-success' : 'bg-destructive'}
            title={status.saveFound ? 'Save file connected' : 'Save file not found'}
        />
    );
};

export const AppShell = (): JSX.Element => {
    const {pathname} = useLocation();
    return (
        <SidebarProvider className='h-svh'>
            <Sidebar
                className='border-r'
                collapsible='none'
            >
                <SidebarHeader>
                    <div className='flex items-center gap-2 p-2'>
                        <div className='flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground'>
                            <Castle className='size-4' />
                        </div>
                        <div className='leading-tight'>
                            <p className='text-sm font-semibold'>Oaken Tracker</p>
                            <p className='text-xs text-muted-foreground'>Run stats</p>
                        </div>
                    </div>
                </SidebarHeader>
                <SidebarContent>
                    <SidebarGroup>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                {NAV.map((item) => (
                                    <SidebarMenuItem key={item.to}>
                                        <SidebarMenuButton
                                            asChild
                                            className='data-active:[&>svg]:text-primary'
                                            isActive={pathname.startsWith(item.to)}
                                        >
                                            <Link to={item.to}>
                                                <item.icon />
                                                <span>{item.label}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                </SidebarContent>
                <SidebarFooter>
                    <ReaderStatus />
                    <SaveStatus />
                </SidebarFooter>
            </Sidebar>
            <SidebarInset className='h-svh min-w-0 overflow-hidden'>
                <Outlet />
            </SidebarInset>
        </SidebarProvider>
    );
};
