import {createHashHistory, createRootRoute, createRoute, createRouter, redirect} from '@tanstack/react-router';

import {AppShell} from '@/components/app-shell';
import {readFilters} from '@/lib/filters';
import {readGroupKind} from '@/lib/insights';
import {readItemsView} from '@/lib/items';
import {Insights} from '@/pages/insights';
import {Items} from '@/pages/items';
import {Live} from '@/pages/live';
import {RunDetail} from '@/pages/run';
import {Runs} from '@/pages/runs';
import {Settings} from '@/pages/settings';

const rootRoute = createRootRoute({component: AppShell, validateSearch: readFilters});

const indexRoute = createRoute({
    beforeLoad: () => {
        throw redirect({to: '/runs'});
    },
    getParentRoute: () => rootRoute,
    path          : '/',
});

const liveRoute = createRoute({
    component     : Live,
    getParentRoute: () => rootRoute,
    path          : '/live',
});

const runsRoute = createRoute({
    component     : Runs,
    getParentRoute: () => rootRoute,
    path          : '/runs',
});

const runDetailRoute = createRoute({
    component     : RunDetail,
    getParentRoute: () => rootRoute,
    path          : '/runs/$runId',
    // The day that is opened out.
    validateSearch: ({day}: Record<string, unknown>): {day?: number} => (typeof day === 'number' ? {day} : {}),
});

const itemsRoute = createRoute({
    component     : Items,
    getParentRoute: () => rootRoute,
    path          : '/items',
    validateSearch: readItemsView,
});

const insightsRoute = createRoute({
    component     : Insights,
    getParentRoute: () => rootRoute,
    path          : '/insights',
    validateSearch: readGroupKind,
});

const settingsRoute = createRoute({
    component     : Settings,
    getParentRoute: () => rootRoute,
    path          : '/settings',
});

// The app is loaded from a file URL once packaged, so routes live in the hash.
export const router = createRouter({
    history  : createHashHistory(),
    routeTree: rootRoute.addChildren([
        indexRoute,
        liveRoute,
        runsRoute,
        runDetailRoute,
        itemsRoute,
        insightsRoute,
        settingsRoute,
    ]),
});

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
