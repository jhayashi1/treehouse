import type {UseQueryResult} from '@tanstack/react-query';

import {keepPreviousData, useQuery} from '@tanstack/react-query';

import type {AppStatus, Insights, ItemStat, RunDetail, RunFilter, RunSummary, UpdateState} from '../../shared/types';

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

export const useRun = (runId: null | number): UseQueryResult<null | RunDetail> => useQuery({
    enabled : runId !== null,
    queryFn : async () => (runId === null ? null : await window.api.run(runId)),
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
