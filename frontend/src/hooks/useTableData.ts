import { useQuery } from '@tanstack/react-query';
import { tableService } from '../services/tableService';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useTableStore } from '../store/tableStore';
import { useScenarioStore } from '../store/scenarioStore';
import { getSnapshotById } from '@shared/snapshots';
import { resolveCompareBaseParams } from '../utils/compareUtils';

export function useTableData() {
  const { productLevel, scope, apg, measure, currency, timeGrain, compare, salesBasis, packView, promoFilter, abcdFilter, scopeFilter, snapshotId: viewSnapshotId } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { isDesegregated, desegregatedParent } = useTableStore();
  const { activeScenario, isBaselineOnly, customMixIds, reviewContext } = useScenarioStore();
  const isBaseline = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const scenarioId = reviewContext ? reviewContext.scenarioId : (isBaseline ? 'baseline' : activeScenario.id);
  const itemIds = reviewContext
    ? reviewContext.itemIds.join(',')
    : (isBaseline && customMixIds.length > 0 ? customMixIds.join(',') : undefined);
  const excludeCommitted = Boolean(reviewContext);

  const scopeStr = scope.join(',') || undefined;
  const apgStr = apg.join(',') || undefined;
  const from = appliedFilters.startDate;
  const to = appliedFilters.endDate;
  const compareTo = compare.on && compare.b ? compare.b : undefined;
  const resolvedBase = resolveCompareBaseParams(
    compare,
    getSnapshotById(viewSnapshotId)?.id,
    appliedFilters.planningCycle,
    scenarioId
  );
  const snapshotId = resolvedBase.snapshotId;
  const effectivePlanningCycle = resolvedBase.planningCycle;
  const effectiveScenarioId = resolvedBase.scenarioId;

  const params = {
    productLevel,
    scope: scopeStr,
    apg: apgStr,
    timeGrain,
    measure,
    currency,
    from,
    to,
    planningCycle: effectivePlanningCycle,
    snapshotId,
    compareTo,
    activity: appliedFilters.activity,
    scenarioId: effectiveScenarioId,
    itemIds,
    excludeCommitted,
    salesBasis,
    packView,
    promo: promoFilter,
    abcd: abcdFilter,
    layerScope: scopeFilter,
  };

  const query = useQuery({
    queryKey: ['table', productLevel, scopeStr, apgStr, timeGrain, measure, currency, from, to, isDesegregated, effectivePlanningCycle, snapshotId, compareTo, appliedFilters.activity, effectiveScenarioId, itemIds, excludeCommitted, salesBasis, packView, promoFilter, abcdFilter, scopeFilter],
    queryFn: () => {
      if (isDesegregated) {
        return tableService.desegregate(desegregatedParent || scopeStr, params);
      }
      return tableService.getTable(params);
    },
    staleTime: 1000 * 60 * 5,
  });

  return query;
}
