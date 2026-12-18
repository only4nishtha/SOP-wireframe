import { useQuery } from '@tanstack/react-query';
import { leadershipService, LeadershipQueryParams } from '../services/leadershipService';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';

export function useLeadershipAdjustments() {
  const { scope, apg, measure, currency, timeGrain, salesBasis, packView } = useViewStore();
  const { appliedFilters } = useFilterStore();

  const params: LeadershipQueryParams = {
    scope: scope.join(',') || undefined,
    apg: apg.join(',') || undefined,
    timeGrain,
    measure,
    currency,
    from: appliedFilters.startDate,
    to: appliedFilters.endDate,
    planningCycle: appliedFilters.planningCycle,
    activity: appliedFilters.activity,
    plannerId: appliedFilters.plannerId || undefined,
    salesBasis,
    packView,
  };

  const adjustmentsQuery = useQuery({
    queryKey: ['leadership', 'adjustments', params],
    queryFn: () => leadershipService.listAdjustments(params),
    staleTime: 1000 * 60,
  });

  const waterfallQuery = useQuery({
    queryKey: ['leadership', 'waterfall', params],
    queryFn: () => leadershipService.getWaterfall(params),
    staleTime: 1000 * 60,
  });

  return {
    adjustments: adjustmentsQuery.data ?? [],
    isAdjustmentsLoading: adjustmentsQuery.isLoading,
    isAdjustmentsError: adjustmentsQuery.isError,
    refetchAdjustments: adjustmentsQuery.refetch,
    waterfall: waterfallQuery.data,
    isWaterfallLoading: waterfallQuery.isLoading,
    isWaterfallError: waterfallQuery.isError,
    refetchWaterfall: waterfallQuery.refetch,
  };
}

export function useLeadershipAdjustment(id: string | null | undefined) {
  return useQuery({
    queryKey: ['leadership', 'adjustment', id],
    queryFn: () => leadershipService.getAdjustmentById(id!),
    enabled: Boolean(id),
  });
}

