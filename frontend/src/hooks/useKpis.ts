import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { kpiService } from '../services/kpiService';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useScenarioStore } from '../store/scenarioStore';
import { useTableStore } from '../store/tableStore';
import { KpiItem } from '../types';
import { toMeasureUnits, editMatchesFilters } from '../utils/editsOverlay';
import { labels } from '../constants/labels';
import { getSnapshotById } from '@shared/snapshots';
import { resolveCompareBaseParams } from '../utils/compareUtils';
import { useLiveDraftOverlay } from './useLiveDraftOverlay';

export function useKpis() {
  const { productLevel, scope, apg, measure, currency, timeGrain, compare, salesBasis, packView, promoFilter, abcdFilter, scopeFilter, snapshotId: viewSnapshotId } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { activeScenario, isBaselineOnly, customMixIds, reviewContext } = useScenarioStore();
  const { draftEdits, savedEdits } = useTableStore();
  const { overlay: draftOverlay, overlayKey: draftOverlayKey } = useLiveDraftOverlay();
  const isBaseline = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const scenarioId = reviewContext ? reviewContext.scenarioId : (isBaseline ? 'baseline' : activeScenario.id);
  const itemIds = reviewContext
    ? reviewContext.itemIds.join(',')
    : (isBaseline && customMixIds.length > 0 ? customMixIds.join(',') : undefined);
  const excludeCommitted = Boolean(reviewContext);

  const scopeStr = scope.join(',') || undefined;
  const apgStr = apg.join(',') || undefined;
  const compareTo = compare.on && compare.b ? compare.b : undefined;
  const activeSnapshot = getSnapshotById(viewSnapshotId);
  const resolvedBase = resolveCompareBaseParams(
    compare,
    activeSnapshot?.id,
    appliedFilters.planningCycle,
    scenarioId
  );
  const snapshotId = resolvedBase.snapshotId;
  const effectivePlanningCycle = resolvedBase.planningCycle;
  const effectiveScenarioId = resolvedBase.scenarioId;

  const queryParams = {
    productLevel,
    scope: scopeStr,
    apg: apgStr,
    uom: measure,
    measure,
    currency,
    timeGrain,
    from: appliedFilters.startDate,
    to: appliedFilters.endDate,
    scenarioId: effectiveScenarioId,
    itemIds,
    excludeCommitted,
    planningCycle: effectivePlanningCycle,
    snapshotId,
    compareTo,
    activity: appliedFilters.activity,
    salesBasis,
    packView,
    promo: promoFilter,
    abcd: abcdFilter,
    layerScope: scopeFilter,
    ...(draftOverlay ? draftOverlay : {}),
  };

  const query = useQuery({
    queryKey: ['kpis', { ...queryParams, activityOverlay: undefined, draftOverlayKey }],
    queryFn: () => kpiService.getKpis(queryParams),
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });

  const edits = activeSnapshot?.frozen
    ? {}
    : Object.keys(draftEdits).length > 0
      ? draftEdits
      : savedEdits;
  let totalForecastDelta = 0;
  let totalOpportunityDelta = 0;
  let totalRiskDelta = 0;

  for (const edit of Object.values(edits)) {
    if (editMatchesFilters(edit, scope, apg)) {
      const upc = edit.unitsPerCase || 12;
      const kg = edit.kgPerUnit || 0.5;
      const price = edit.price || 100;
      if (edit.forecast) {
        totalForecastDelta += toMeasureUnits(edit.forecast, measure, upc, price, kg, currency);
      }
      if (edit.opportunity) {
        totalOpportunityDelta += toMeasureUnits(edit.opportunity, measure, upc, price, kg, currency);
      }
      if (edit.risk) {
        totalRiskDelta += toMeasureUnits(edit.risk, measure, upc, price, kg, currency);
      }
    }
  }

  const rawTf = query.data?.find((k) => k.key === 'total_forecast')?.value ?? null;
  const rawYtg = query.data?.find((k) => k.key === 'forecast_ytg')?.value ?? null;

  const kpis: KpiItem[] = (query.data || [])
    .filter((item) => item.key !== 'forecast_adj')
    .map((item) => {
      if (item.key === 'total_forecast' && totalForecastDelta !== 0 && item.value !== null) {
        const newVal = item.value + totalForecastDelta;
        let newSub = item.subValue;
        if (item.subValue !== null && item.subValue !== undefined && item.value > 0 && 1 + item.subValue / 100 > 0) {
          const prev = item.value / (1 + item.subValue / 100);
          newSub = +(((newVal - prev) / prev) * 100).toFixed(1);
        }
        return { ...item, value: newVal, subValue: newSub };
      }
      if (item.key === 'forecast_ytg' && totalForecastDelta !== 0 && item.value !== null) {
        const newVal = item.value + totalForecastDelta;
        let newSub = item.subValue;
        if (item.subValue !== null && item.subValue !== undefined && item.value > 0 && 1 + item.subValue / 100 > 0) {
          const prev = item.value / (1 + item.subValue / 100);
          newSub = +(((newVal - prev) / prev) * 100).toFixed(1);
        }
        return { ...item, value: newVal, subValue: newSub };
      }
      if ((item.key === 'vs_last_cycle' || item.key === 'gap_to_target') && totalForecastDelta !== 0 && item.value !== null && rawTf !== null) {
        const baseVal = rawTf - item.value;
        const newDiff = item.value + totalForecastDelta;
        const newPct = baseVal > 0 ? +((newDiff / baseVal) * 100).toFixed(1) : item.subValue;
        return {
          ...item,
          value: newDiff,
          growthType: newDiff >= 0 ? 'positive' : 'negative',
          subValue: newPct,
        };
      }
      if (item.key === 'opportunity_risk' && (totalOpportunityDelta !== 0 || totalRiskDelta !== 0)) {
        return {
          ...item,
          opportunityValue: (item.opportunityValue ?? 0) + totalOpportunityDelta,
          riskValue: (item.riskValue ?? 0) + totalRiskDelta,
        };
      }
      if (item.key === 'growth_prev' && item.value !== null && (totalForecastDelta !== 0 || totalOpportunityDelta !== 0 || totalRiskDelta !== 0)) {
        const roDelta = totalOpportunityDelta + totalRiskDelta;
        const updated = { ...item };
        if (item.roValue !== undefined && item.roValue !== null && rawYtg !== null) {
          const opp = query.data?.find((k) => k.key === 'opportunity_risk')?.opportunityValue ?? 0;
          const rsk = query.data?.find((k) => k.key === 'opportunity_risk')?.riskValue ?? 0;
          const curr0 = (rawTf ?? 0) + opp + rsk;
          if (curr0 > 0 && 1 + item.roValue / 100 > 0) {
            const prev = curr0 / (1 + item.roValue / 100);
            const newCurr = curr0 + totalForecastDelta + roDelta;
            updated.roValue = +(((newCurr - prev) / prev) * 100).toFixed(1);
          }
        }
        if (totalForecastDelta !== 0 && rawTf !== null && rawTf > 0 && 1 + item.value / 100 > 0) {
          const prev = rawTf / (1 + item.value / 100);
          const newCurr = rawTf + totalForecastDelta;
          const newGrowth = +(((newCurr - prev) / prev) * 100).toFixed(1);
          updated.value = newGrowth;
          updated.growthType = newGrowth >= 0 ? 'positive' : 'negative';
        }
        return updated;
      }
      return item;
    });

  return { ...query, data: kpis };
}
