import { aggregate, getPeriodsForGrain, normalizeGrain } from '../utils/aggregate';
import {
  getCompareOverlapWindow,
  getPreviousMrfSnapshot,
  getSnapshotById,
  isPeriodInCompareWindow,
  parseScenarioCompareToken,
  resolveCompareSnapshot,
} from '../shared/snapshots';
import { KpiItem, Uom, ActivityLeafDeltaDto } from '../types';

export class KpiRepository {
  async getKpis(params: {
    productLevel?: number;
    scope?: string;
    apg?: string;
    uom?: Uom;
    measure?: string;
    currency?: string;
    timeGrain?: string;
    from?: string;
    to?: string;
    scenarioId?: string;
    itemIds?: string[];
    excludeCommitted?: boolean;
    planningCycle?: string;
    snapshotId?: string;
    compareTo?: string;
    activity?: string;
    promo?: string;
    abcd?: string;
    layerScope?: string;
    pastPeriodsOnly?: boolean;
    userId?: string;
    activityOverlay?: ActivityLeafDeltaDto[];
    overlayKind?: 'activity' | 'adjustment';
    excludeActivityId?: string;
  }): Promise<KpiItem[]> {
    if (params.compareTo) {
      const cycleA = params.snapshotId || params.planningCycle || 'Current cycle';
      const cycleB = params.compareTo;
      const isActuals = cycleB.toLowerCase().includes('actual');
      const scenarioIdB = !isActuals ? parseScenarioCompareToken(cycleB) : undefined;
      const scenarioIdA = parseScenarioCompareToken(cycleA) ?? (params.scenarioId && !params.snapshotId ? params.scenarioId : undefined);
      const isScenarioCompare = Boolean(scenarioIdB || parseScenarioCompareToken(cycleA));
      const snapObjA = resolveCompareSnapshot(parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA);
      const snapObjB = !isActuals ? resolveCompareSnapshot(scenarioIdB ? 'Current cycle' : cycleB) : undefined;
      const snapA = snapObjA?.id;
      const snapB = snapObjB?.id;
      const compareWindow = !isActuals ? getCompareOverlapWindow(snapObjA, snapObjB) : undefined;

      const kpisA = await this.getKpis({
        ...params,
        compareTo: undefined,
        planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
        snapshotId: snapA,
        scenarioId: scenarioIdA ?? params.scenarioId,
        pastPeriodsOnly: isActuals,
      });

      const COMPARE_TOTAL_KEYS = new Set(['total_forecast', 'actuals_ytd', 'forecast_ytg']);

      if (!isActuals && compareWindow) {
        const { activePeriods } = getPeriodsForGrain(params.timeGrain, params.from, params.to, snapA);
        const hasOverlap = activePeriods.some((p) => isPeriodInCompareWindow(p.start, p.end, compareWindow));
        const meas = params.measure || params.uom || 'units';
        const baseAgg = {
          scope: params.scope,
          apg: params.apg,
          level: params.productLevel || 3,
          timeGrain: params.timeGrain,
          measure: meas,
          currency: params.currency,
          from: params.from,
          to: params.to,
          activity: params.activity,
          promo: params.promo,
          abcd: params.abcd,
          layerScope: params.layerScope,
          pureForecast: !isScenarioCompare,
          compareWindow,
          userId: params.userId,
          scenarioId: params.scenarioId,
          itemIds: params.itemIds,
          excludeCommitted: params.excludeCommitted,
        };
        const [groupsAOverlap, groupsBOverlap] = hasOverlap
          ? [
              aggregate({
                ...baseAgg,
                planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
                snapshotId: snapA,
                scenarioId: scenarioIdA ?? params.scenarioId,
                pureForecast: !isScenarioCompare && !scenarioIdA,
              }),
              aggregate({
                ...baseAgg,
                planningCycle: scenarioIdB ? 'Current cycle' : cycleB,
                snapshotId: snapB,
                scenarioId: scenarioIdB ?? params.scenarioId,
                pureForecast: !isScenarioCompare && !scenarioIdB,
              }),
            ]
          : [[], []];
        const sumA = Math.round(groupsAOverlap.reduce((s, g) => s + g.totalForecast, 0));
        const sumB = Math.round(groupsBOverlap.reduce((s, g) => s + g.totalForecast, 0));

        return kpisA.map((itemA) => {
          if (!COMPARE_TOTAL_KEYS.has(itemA.key)) return itemA;
          if (itemA.key === 'actuals_ytd' || !hasOverlap) {
            return {
              ...itemA,
              compareValue: null,
              delta: null,
              pctChange: null,
              compareTo: cycleB,
            };
          }
          const delta = Math.round(sumB - sumA);
          const pctChange = sumA !== 0 ? +(((sumB - sumA) / Math.abs(sumA)) * 100).toFixed(1) : null;
          return {
            ...itemA,
            compareValue: sumB,
            delta,
            pctChange,
            compareTo: cycleB,
          };
        });
      }

      const kpisB = await this.getKpis({
        ...params,
        compareTo: undefined,
        planningCycle: cycleB,
        snapshotId: snapB,
        pastPeriodsOnly: isActuals,
      });

      const bMap = new Map(kpisB.map(b => [b.key, b]));

      return kpisA.map(itemA => {
        if (!COMPARE_TOTAL_KEYS.has(itemA.key)) {
          return itemA;
        }
        const itemB = bMap.get(itemA.key);
        const valA = itemA.value;
        const valB = itemB?.value ?? null;
        let delta: number | null = null;
        let pctChange: number | null = null;

        if (valA !== null && valB !== null) {
          delta = itemA.format === 'percent'
            ? +((valB - valA).toFixed(1))
            : Math.round(valB - valA);
          pctChange = valA !== 0
            ? +(((valB - valA) / Math.abs(valA)) * 100).toFixed(1)
            : 0;
        }

        return {
          ...itemA,
          compareValue: valB,
          delta,
          pctChange,
          compareTo: cycleB,
        };
      });
    }
    const meas = params.measure || params.uom || 'units';
    const normGrain = normalizeGrain(params.timeGrain);

    const baseParams = {
      scope: params.scope,
      apg: params.apg,
      level: params.productLevel || 3,
      timeGrain: params.timeGrain,
      measure: meas,
      currency: params.currency,
      from: params.from,
      to: params.to,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
    };

    const hasOverlay = Boolean(params.activityOverlay && params.activityOverlay.length > 0);
    const groups = aggregate({
      ...baseParams,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      pastPeriodsOnly: params.pastPeriodsOnly,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
      excludeActivityId: params.excludeActivityId,
    });
    const draftGroups = hasOverlay
      ? aggregate({
          ...baseParams,
          planningCycle: params.planningCycle,
          snapshotId: params.snapshotId,
          pastPeriodsOnly: params.pastPeriodsOnly,
          userId: params.userId,
          scenarioId: params.scenarioId,
          itemIds: params.itemIds,
          excludeCommitted: params.excludeCommitted,
          excludeActivityId: params.excludeActivityId,
          activityOverlay: params.activityOverlay,
          overlayKind: params.overlayKind,
        })
      : null;

    const totalOpportunity = Math.round(groups.reduce((s, g) => s + g.totalOpportunity, 0));
    const totalRisk = Math.round(groups.reduce((s, g) => s + g.totalRisk, 0));
    const totalTarget = Math.round(groups.reduce((s, g) => s + g.totalTarget, 0));
    const draftOppDelta = draftGroups
      ? Math.round(draftGroups.reduce((s, g) => s + g.totalOpportunity, 0) - totalOpportunity)
      : 0;
    const draftRiskDelta = draftGroups
      ? Math.round(draftGroups.reduce((s, g) => s + g.totalRisk, 0) - totalRisk)
      : 0;

    const { activePeriods, allPeriods } = getPeriodsForGrain(params.timeGrain, params.from, params.to, params.snapshotId);
    const actualPeriods = activePeriods.filter(p => p.isActual);
    const ytgPeriods = activePeriods.filter(p => !p.isActual);
    const activeSnapshot = getSnapshotById(params.snapshotId);

    // 2. Actuals YTD (months before actuals cut-off) & 3. Forecast YTG (remaining months)
    // Guaranteed invariant: Actuals YTD + Forecast YTG = Total forecast
    const actualsYtd: number | null = actualPeriods.length > 0
      ? Math.round(
          activeSnapshot
            ? groups.reduce((s, g) => s + actualPeriods.reduce((ps, p) => ps + (g.periodActuals[p.label] || 0), 0), 0)
            : groups.reduce((s, g) => s + g.ytdForecast, 0)
        )
      : null;

    const forecastYtg: number | null = ytgPeriods.length > 0
      ? Math.round(groups.reduce((s, g) => s + g.ytgForecast, 0))
      : null;

    const totalForecast: number | null = activePeriods.length > 0
      ? (actualsYtd ?? 0) + (forecastYtg ?? 0)
      : null;
    const draftForecastDelta =
      draftGroups && ytgPeriods.length > 0
        ? Math.round(
            draftGroups.reduce((s, g) => s + g.ytgForecast, 0) -
              groups.reduce((s, g) => s + g.ytgForecast, 0)
          )
        : 0;

    const priorYtdForecast = groups.reduce((s, g) => s + g.priorYtdForecast, 0);
    const priorYtgForecast = groups.reduce((s, g) => s + g.priorYtgForecast, 0);
    const priorTotalForecast = priorYtdForecast + priorYtgForecast;

    const calcGrowth = (curr: number | null, prev: number): number | null => {
      if (curr === null || prev <= 0) return null;
      return +(((curr - prev) / prev) * 100).toFixed(1);
    };

    const growthFy = calcGrowth(totalForecast, priorTotalForecast);
    const growthYtd = calcGrowth(actualsYtd, priorYtdForecast);
    const growthYtg = calcGrowth(forecastYtg, priorYtgForecast);

    // 4. vs Last cycle: difference and % against the previous MRF snapshot for the same periods
    const prevSnapshot = !params.pastPeriodsOnly
      ? getPreviousMrfSnapshot(params.snapshotId)
      : undefined;
    let vsLastCycleDiff: number | null = null;
    let vsLastCyclePct: number | null = null;
    if (prevSnapshot && totalForecast !== null) {
      const prevCycleGroups = aggregate({
        ...baseParams,
        planningCycle: prevSnapshot.id,
        snapshotId: prevSnapshot.id,
      });
      const prevCycleTotal = Math.round(
        prevCycleGroups.reduce(
          (s, g) => s + activePeriods.reduce((ps, p) => ps + (g.periodAf[p.label] || 0), 0),
          0
        )
      );
      if (prevCycleTotal > 0) {
        vsLastCycleDiff = Math.round(totalForecast - prevCycleTotal);
        vsLastCyclePct = +(((totalForecast - prevCycleTotal) / prevCycleTotal) * 100).toFixed(1);
      }
    }

    // 5. Gap to target: forecast minus annual operating plan (AOP), and %
    const gapToTarget: number | null =
      totalForecast !== null && totalTarget > 0
        ? Math.round(totalForecast - totalTarget)
        : null;
    const gapToTargetPct: number | null =
      gapToTarget !== null && totalTarget > 0
        ? +((gapToTarget / totalTarget) * 100).toFixed(1)
        : null;

    // 6. Baseline: MRF baseline sum for the selected range
    const mrfGroups = aggregate({
      ...baseParams,
      planningCycle: 'MRF',
      snapshotId: params.snapshotId,
    });
    const baseline = Math.round(mrfGroups.reduce((s, g) => s + g.totalForecast, 0));

    // 8. MoM growth (follows timeGrain)
    const grainLabelName = normGrain === 'half' ? 'half' : normGrain;
    const prevPeriodTitle = `Growth vs previous ${grainLabelName}`;
    const formatBenchmarkPeriod = (label: string): string => {
      const m = label.match(/^([A-Za-z0-9]+)\s+(\d{2})$/);
      if (m) return `${m[1]} 20${m[2]}`;
      const fy = label.match(/^FY(\d{2})$/i);
      if (fy) return `20${fy[1]}`;
      return label;
    };

    const getPeriodValue = (g: typeof groups[number], p: typeof activePeriods[number]) =>
      p.isActual
        ? (g.periodActuals[p.label] || g.periodForecast[p.label] || 0)
        : (g.periodForecast[p.label] || 0);

    let growthPrev: number | null = null;
    let growthPrevRo: number | null = null;
    let prevPeriodBenchmark: string | undefined;
    if (activePeriods.length >= 2) {
      const currP = activePeriods[activePeriods.length - 1];
      const prevP = activePeriods[activePeriods.length - 2];
      const currVal = groups.reduce((s, g) => s + getPeriodValue(g, currP), 0);
      const prevVal = groups.reduce((s, g) => s + getPeriodValue(g, prevP), 0);
      const currOpp = groups.reduce((s, g) => s + (g.periodOpportunity[currP.label] || 0), 0);
      const currRisk = groups.reduce((s, g) => s + (g.periodRisk[currP.label] || 0), 0);

      if (prevVal > 0 && currVal > 0) {
        growthPrev = +(((currVal - prevVal) / prevVal) * 100).toFixed(1);
        growthPrevRo = +((((currVal + currOpp + currRisk) - prevVal) / prevVal) * 100).toFixed(1);
        prevPeriodBenchmark = `vs ${formatBenchmarkPeriod(prevP.label)}`;
      }
    } else if (activePeriods.length === 1) {
      const currP = activePeriods[0];
      const currIdx = allPeriods.findIndex(p => p.label === currP.label);
      if (currIdx > 0) {
        const prevP = allPeriods[currIdx - 1];
        const prevGroups = aggregate({
          ...baseParams,
          from: prevP.label,
          to: prevP.label,
          planningCycle: params.planningCycle,
          snapshotId: params.snapshotId,
        });
        const currVal = groups.reduce((s, g) => s + getPeriodValue(g, currP), 0);
        const prevVal = prevGroups.reduce((s, g) => s + getPeriodValue(g, prevP), 0);
        const currOpp = groups.reduce((s, g) => s + (g.periodOpportunity[currP.label] || 0), 0);
        const currRisk = groups.reduce((s, g) => s + (g.periodRisk[currP.label] || 0), 0);
        if (prevVal > 0 && currVal > 0) {
          growthPrev = +(((currVal - prevVal) / prevVal) * 100).toFixed(1);
          growthPrevRo = +((((currVal + currOpp + currRisk) - prevVal) / prevVal) * 100).toFixed(1);
          prevPeriodBenchmark = `vs ${formatBenchmarkPeriod(prevP.label)}`;
        }
      }
    }

    const activeYears = Array.from(new Set(activePeriods.map(p => p.start.slice(0, 4))));
    const selectedYearLabel = activeYears.length === 1 ? activeYears[0] : activeYears.join('–');
    const priorYears = Array.from(
      new Set(
        activePeriods
          .filter(p => Boolean(p.priorYearLabel))
          .map(p => String(Number(p.start.slice(0, 4)) - 1))
      )
    );
    const priorBenchmarkLabel =
      priorYears.length === 1
        ? priorYears[0] === '2025'
          ? 'vs 2025 actuals'
          : `vs ${priorYears[0]}`
        : priorYears.length > 1
          ? `vs ${priorYears.join('–')}`
          : undefined;
    const planBenchmarkLabel = selectedYearLabel ? `vs ${selectedYearLabel} plan target` : 'vs plan target';

    const numFormat = meas === 'value' ? 'currency' : 'number';

    return [
      {
        key: 'total_forecast',
        label: 'Total forecast',
        value: totalForecast,
        format: numFormat,
        isNeutral: true,
        subValue: growthFy,
        subLabel: growthFy !== null ? priorBenchmarkLabel : undefined,
        ...(draftForecastDelta !== 0 ? { draftDelta: draftForecastDelta } : {}),
      },
      {
        key: 'actuals_ytd',
        label: 'Actuals YTD',
        value: actualsYtd,
        format: numFormat,
        isNeutral: true,
        subValue: growthYtd,
        subLabel: growthYtd !== null ? priorBenchmarkLabel : undefined,
      },
      {
        key: 'forecast_ytg',
        label: 'Forecast YTG',
        value: forecastYtg,
        format: numFormat,
        isNeutral: true,
        subValue: growthYtg,
        subLabel: growthYtg !== null ? priorBenchmarkLabel : undefined,
      },
      {
        key: 'vs_last_cycle',
        label: 'vs Last cycle',
        value: vsLastCycleDiff,
        format: numFormat,
        growthType: vsLastCycleDiff === null ? 'neutral' : vsLastCycleDiff >= 0 ? 'positive' : 'negative',
        subValue: vsLastCyclePct,
        subLabel: vsLastCyclePct !== null && prevSnapshot ? `vs ${prevSnapshot.label}` : undefined,
      },
      {
        key: 'gap_to_target',
        label: 'Gap to target',
        value: gapToTarget,
        format: numFormat,
        growthType: gapToTarget === null ? 'neutral' : gapToTarget >= 0 ? 'positive' : 'negative',
        subValue: gapToTargetPct,
        subLabel: gapToTargetPct !== null ? planBenchmarkLabel : undefined,
        ...(draftForecastDelta !== 0 ? { draftDelta: draftForecastDelta } : {}),
      },
      {
        key: 'baseline',
        label: 'Baseline',
        value: baseline,
        format: numFormat,
        isNeutral: true,
      },
      {
        key: 'opportunity_risk',
        label: 'Opportunity & Risk',
        value: null,
        format: numFormat,
        opportunityValue: totalOpportunity,
        riskValue: totalRisk,
        ...(draftOppDelta !== 0 ? { draftOpportunityDelta: draftOppDelta } : {}),
        ...(draftRiskDelta !== 0 ? { draftRiskDelta: draftRiskDelta } : {}),
      },
      {
        key: 'growth_prev',
        label: prevPeriodTitle,
        value: growthPrev,
        format: 'percent',
        growthType: growthPrev === null ? 'neutral' : growthPrev >= 0 ? 'positive' : 'negative',
        subLabel: prevPeriodBenchmark,
        ...(growthPrevRo !== null ? { roValue: growthPrevRo } : {}),
      },
    ];
  }
}

export const kpiRepository = new KpiRepository();
