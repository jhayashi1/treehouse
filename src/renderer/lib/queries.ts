import type {UseQueryResult} from '@tanstack/react-query';

import {keepPreviousData, useQuery} from '@tanstack/react-query';

import type {AppStatus, Insights, ItemStat, RunDetail, RunFilter, RunMode, RunSummary, UpdateState} from '../../shared/types';

export const ALL_MODES = 'all';

export const RUN_MODES: RunMode[] = ['ranked', 'casual', 'duos', 'endless', 'unknown'];

// Turns the mode picker's choice into a filter; anything that is not a mode means all of them.
export const toFilter = (choice: string): RunFilter => {
    const mode = RUN_MODES.find((candidate) => candidate === choice);
    return mode ? {mode} : {};
};

// The filtered lists keep showing their last result while a new filter loads.

export const useStatus = (): UseQueryResult<AppStatus> => useQuery({
    queryFn : async () => await window.api.status(),
    queryKey: ['status'],
});

export const useUpdates = (): UseQueryResult<UpdateState> => useQuery({
    queryFn : async () => await window.api.updates(),
    queryKey: ['updates'],
});

export const useIcons = (): UseQueryResult<Record<string, string>> => useQuery({
    queryFn : async () => await window.api.icons(),
    queryKey: ['icons'],
});

export const useRuns = (filter: RunFilter): UseQueryResult<RunSummary[]> => useQuery({
    placeholderData: keepPreviousData,
    queryFn        : async () => await window.api.runs(filter),
    queryKey       : ['runs', filter],
});

export const useRun = (runId: number): UseQueryResult<null | RunDetail> => useQuery({
    queryFn : async () => await window.api.run(runId),
    queryKey: ['run', runId],
});

export const useItemStats = (filter: RunFilter): UseQueryResult<ItemStat[]> => useQuery({
    placeholderData: keepPreviousData,
    queryFn        : async () => await window.api.itemStats(filter),
    queryKey       : ['itemStats', filter],
});

export const useInsights = (filter: RunFilter): UseQueryResult<Insights> => useQuery({
    placeholderData: keepPreviousData,
    queryFn        : async () => await window.api.insights(filter),
    queryKey       : ['insights', filter],
});
