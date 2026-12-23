import { aggregate, descendantFuIds, getPeriodsForGrain, normalizeGrain } from '../utils/aggregate';
import {
  SNAPSHOTS,
  getCompareOverlapWindow,
  getSnapshotById,
  isPeriodInCompareWindow,
  parseScenarioCompareToken,
  resolveCompareSnapshot,
} from '../shared/snapshots';
import { ACTUALS_CUTOFF, DATA_RANGE } from '../config';
import masterData from '../data/masterData.json';
import {
  ForecastLineResponse,
  ForecastLinesResponse,
  ForecastLineSeriesItem,
  BuildupBarItem,
  BuildupResponse,
  BuildupCompositionLayer,
  BuildupCompositionResponse,
  ForecastHealthPoint,
  ForecastHealthResponse,
  StackedBarResponse,
  StackedBarItem,
  WaterfallResponse,
  WaterfallStep,
  ForecastBridgePeriodData,
  ForecastBridgePeriodKey,
  ForecastBridgeResponse,
  ForecastBridgeStep,
  ForecastBridgeDriverItem,
  TreemapResponse,
  TreemapNode,
  ProductLevel,
  DataQueryParams,
} from '../types';
import { LEVELS } from '../constants/hierarchy';
import {
  FORECAST_LINE_SERIES_CONFIG,
  DEMAND_LAYER_LABELS,
  ForecastLineSeriesId,
  resolveDynamicLabels,
} from '../constants/buildupConfig';
import {
  AbcdFilter,
  DEMAND_LAYER_IDS,
  DEMAND_LAYER_TREE,
  DemandLayerId,
  L1_DEMAND_LAYER_IDS,
  PromoFilter,
  createEmptyDemandLayers,
  getFuAbcdSegment,
  getPromoShareForCell,
} from '../shared/demandLayers';
import { getLag1ForecastForMonth } from '../shared/forecastHealth';
import {
  convertFromBaseUnits,
  normalizeCurrency,
  normalizeMeasure,
} from '../shared/measure';

const LEVEL_COLORS: Record<number, string> = Object.fromEntries(
  LEVELS.map(l => [l.id, l.color])
);

function resolveProductLevel(params: DataQueryParams): number {
  if (params.productLevel) return params.productLevel;
  return 3; // default brand
}

export class ChartRepository {
  async getForecastLine(params: DataQueryParams = {}): Promise<ForecastLineResponse> {
    const { activePeriods, currentPeriodIndex } = getPeriodsForGrain(
      params.timeGrain as string,
      params.from,
      params.to,
      params.snapshotId
    );

    const cycleA = params.snapshotId || params.planningCycle || 'Current cycle';
    const compareTo = params.compareTo;

    if (compareTo) {
      const isBActuals = compareTo.toLowerCase().includes('actual');
      const scenarioIdB = !isBActuals ? parseScenarioCompareToken(compareTo) : undefined;
      const scenarioIdA = parseScenarioCompareToken(cycleA) ?? (params.scenarioId && !params.snapshotId ? params.scenarioId : undefined);
      const isScenarioCompare = Boolean(scenarioIdB || parseScenarioCompareToken(cycleA));
      const snapObjA = resolveCompareSnapshot(parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA);
      const snapObjB = !isBActuals ? resolveCompareSnapshot(scenarioIdB ? 'Current cycle' : compareTo) : undefined;
      const snapA = snapObjA?.id;
      const snapB = snapObjB?.id;
      const compareWindow = !isBActuals ? getCompareOverlapWindow(snapObjA, snapObjB) : undefined;
      const groupsA = aggregate({
        ...params,
        level: 5,
        planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
        snapshotId: snapA,
        scenarioId: scenarioIdA ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdA,
        compareWindow,
      });
      const groupsB = aggregate({
        ...params,
        level: 5,
        planningCycle: scenarioIdB ? 'Current cycle' : compareTo,
        snapshotId: snapB,
        scenarioId: scenarioIdB ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdB,
        compareWindow,
      });

      const points = activePeriods.map((p, pIdx) => {
        const pStartYm = p.start.slice(0, 7);
        const pEndYm = p.end.slice(0, 7);
        const inSnapA = !snapObjA || (pEndYm >= snapObjA.horizonStart && pStartYm <= snapObjA.horizonEnd);
        const inSnapB = !snapObjB || (pEndYm >= snapObjB.horizonStart && pStartYm <= snapObjB.horizonEnd);
        if ((compareWindow && !isPeriodInCompareWindow(p.start, p.end, compareWindow)) || (!isBActuals && (!inSnapA || !inSnapB))) {
          return {
            time: p.label,
            forecast: 0,
            worstCase: 0,
            bestCase: 0,
            seriesA: null,
            seriesB: null,
            delta: null,
            aName: cycleA,
            bName: compareTo,
          };
        }

        let valA = 0;
        let oppA = 0;
        let riskA = 0;
        let valB: number | null = 0;

        for (const g of groupsA) {
          valA += g.periodForecast[p.label] || 0;
          oppA += g.periodOpportunity[p.label] || 0;
          riskA += g.periodRisk[p.label] || 0;
        }

        if (isBActuals) {
          if (pIdx < currentPeriodIndex) {
            let sumB = 0;
            for (const g of groupsB) {
              sumB += g.periodForecast[p.label] || 0;
            }
            valB = sumB;
          } else {
            valB = null; // Actuals past periods only
          }
        } else {
          let sumB = 0;
          for (const g of groupsB) {
            sumB += g.periodForecast[p.label] || 0;
          }
          valB = sumB;
        }

        const rValA = Math.round(valA);
        const rValB = valB !== null ? Math.round(valB) : null;
        const delta = rValB !== null ? Math.round(rValB - rValA) : null;

        return {
          time: p.label,
          forecast: rValA,
          worstCase: Math.round(valA + riskA),
          bestCase: Math.round(valA + oppA),
          seriesA: rValA,
          seriesB: rValB,
          delta,
          aName: cycleA,
          bName: compareTo,
        };
      });

      return { points, compareTo, cycleA };
    }

    const groups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level: 5,
      timeGrain: params.timeGrain as string,
      measure: params.measure,
      currency: params.currency,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
    });

    const points = activePeriods.map((p, pIdx) => {
      let forecast = 0, opp = 0, risk = 0;
      for (const g of groups) {
        if (pIdx < currentPeriodIndex) {
          forecast += g.periodActuals[p.label] || 0;
        } else {
          forecast += g.periodForecast[p.label] || 0;
          opp += g.periodOpportunity[p.label] || 0;
          risk += g.periodRisk[p.label] || 0;
        }
      }
      return {
        time: p.label,
        forecast: Math.round(forecast),
        worstCase: Math.round(forecast + (pIdx < currentPeriodIndex ? 0 : risk)),
        bestCase: Math.round(forecast + (pIdx < currentPeriodIndex ? 0 : opp)),
      };
    });
    return { points };
  }

  async getStackedBar(params: DataQueryParams = {}): Promise<StackedBarResponse> {
    const level = resolveProductLevel(params);
    const availableCustomerGroups = ['Modern trade', 'General trade', 'E-commerce', 'Quick commerce'];
    const hasChild = level < 5;
    const levelStr: ProductLevel = level <= 3 ? 'brand' : 'product';

    const cycleA = params.snapshotId || params.planningCycle || 'Current cycle';
    const compareTo = params.compareTo;

    if (compareTo) {
      const isActuals = compareTo.toLowerCase().includes('actual');
      const scenarioIdB = !isActuals ? parseScenarioCompareToken(compareTo) : undefined;
      const scenarioIdA = parseScenarioCompareToken(cycleA) ?? (params.scenarioId && !params.snapshotId ? params.scenarioId : undefined);
      const isScenarioCompare = Boolean(scenarioIdB || parseScenarioCompareToken(cycleA));
      const snapObjA = resolveCompareSnapshot(parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA);
      const snapObjB = !isActuals ? resolveCompareSnapshot(scenarioIdB ? 'Current cycle' : compareTo) : undefined;
      const snapA = snapObjA?.id;
      const snapB = snapObjB?.id;
      const compareWindow = !isActuals ? getCompareOverlapWindow(snapObjA, snapObjB) : undefined;
      if (compareWindow) {
        const { activePeriods } = getPeriodsForGrain(params.timeGrain as string, params.from, params.to, snapA);
        const hasOverlap = activePeriods.some((p) => isPeriodInCompareWindow(p.start, p.end, compareWindow));
        if (!hasOverlap) {
          return {
            level: levelStr,
            items: [],
            availableCustomerGroups,
            compareTo,
            cycleA,
          };
        }
      }
      const groupsA = aggregate({
        ...params,
        level,
        planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
        snapshotId: snapA,
        scenarioId: scenarioIdA ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdA,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });
      const groupsB = aggregate({
        ...params,
        level,
        planningCycle: scenarioIdB ? 'Current cycle' : compareTo,
        snapshotId: snapB,
        scenarioId: scenarioIdB ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdB,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });

      const bMap = new Map(groupsB.map(g => [g.id, g]));

      const items: StackedBarItem[] = groupsA.map(gA => {
        const gB = bMap.get(gA.id);
        const totA = gA.totalForecast;
        const totB = gB ? gB.totalForecast : 0;
        const delta = totB - totA;

        return {
          id: gA.id,
          category: gA.name,
          hasDrillDown: hasChild,
          segments: { ...gA.apgForecast },
          total: totA,
          seriesA: totA,
          seriesB: totB,
          delta,
          segmentsA: { ...gA.apgForecast },
          segmentsB: { ...(gB?.apgForecast || {}) },
        };
      });

      return {
        level: levelStr,
        items,
        availableCustomerGroups,
        compareTo,
        cycleA,
      };
    }

    const groups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level,
      timeGrain: params.timeGrain as string,
      measure: params.measure,
      currency: params.currency,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
    });

    const items: StackedBarItem[] = groups.map(g => ({
      id: g.id,
      category: g.name,
      hasDrillDown: hasChild,
      segments: { ...g.apgForecast },
      total: g.totalForecast,
    }));

    return {
      level: levelStr,
      items,
      availableCustomerGroups,
    };
  }

  async getWaterfall(params: DataQueryParams = {}): Promise<WaterfallResponse> {
    const cycleA = params.snapshotId || params.planningCycle || 'Current cycle';
    const compareTo = params.compareTo;

    if (compareTo) {
      const isActuals = compareTo.toLowerCase().includes('actual');
      const scenarioIdB = !isActuals ? parseScenarioCompareToken(compareTo) : undefined;
      const scenarioIdA = parseScenarioCompareToken(cycleA) ?? (params.scenarioId && !params.snapshotId ? params.scenarioId : undefined);
      const isScenarioCompare = Boolean(scenarioIdB || parseScenarioCompareToken(cycleA));
      const snapObjA = resolveCompareSnapshot(parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA);
      const snapObjB = !isActuals ? resolveCompareSnapshot(scenarioIdB ? 'Current cycle' : compareTo) : undefined;
      const snapA = snapObjA?.id;
      const snapB = snapObjB?.id;
      const compareWindow = !isActuals ? getCompareOverlapWindow(snapObjA, snapObjB) : undefined;
      const groupsA = aggregate({
        ...params,
        level: 5,
        planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
        snapshotId: snapA,
        scenarioId: scenarioIdA ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdA,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });
      const groupsB = aggregate({
        ...params,
        level: 5,
        planningCycle: scenarioIdB ? 'Current cycle' : compareTo,
        snapshotId: snapB,
        scenarioId: scenarioIdB ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdB,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });

      const totalA = groupsA.reduce((s, g) => s + g.totalForecast, 0);
      const totalB = groupsB.reduce((s, g) => s + g.totalForecast, 0);

      const baseA = Math.round(totalA * 0.88);
      const ddA = Math.round(totalA * 0.098);
      const maA = totalA - baseA - ddA;

      const baseB = Math.round(totalB * 0.88);
      const ddB = Math.round(totalB * 0.098);
      const maB = totalB - baseB - ddB;

      const baseChange = baseB - baseA;
      const ddChange = ddB - ddA;
      const maChange = maB - maA;

      const steps: WaterfallStep[] = [
        {
          name: `Forecast ${cycleA}`,
          value: totalA,
          type: 'total',
          topDrivers: [
            { name: 'Core volume base', value: Math.round(totalA * 0.55) },
            { name: 'Channel promotion volume', value: Math.round(totalA * 0.28) },
            { name: 'Innovation uplift', value: totalA - Math.round(totalA * 0.55) - Math.round(totalA * 0.28) },
          ],
        },
        {
          name: 'Baseline change',
          value: baseChange,
          type: baseChange >= 0 ? 'increase' : 'decrease',
          topDrivers: [
            { name: 'Trend momentum revision', value: Math.round(baseChange * 0.52) },
            { name: 'Base run-rate restatement', value: Math.round(baseChange * 0.28) },
            { name: 'Distribution reset', value: baseChange - Math.round(baseChange * 0.52) - Math.round(baseChange * 0.28) },
          ],
        },
        {
          name: 'Demand drivers change',
          value: ddChange,
          type: ddChange >= 0 ? 'increase' : 'decrease',
          topDrivers: [
            { name: 'Festive promo', value: Math.round(ddChange * 0.58) },
            { name: 'Media blitz', value: Math.round(ddChange * 0.26) },
            { name: 'Price increase', value: ddChange - Math.round(ddChange * 0.58) - Math.round(ddChange * 0.26) },
          ],
        },
        {
          name: 'Manual adjustment change',
          value: maChange,
          type: maChange >= 0 ? 'increase' : 'decrease',
          topDrivers: [
            { name: 'Supply quota realignment', value: Math.round(maChange * 0.5) },
            { name: 'Regional buffer revision', value: Math.round(maChange * 0.3) },
            { name: 'Key account override', value: maChange - Math.round(maChange * 0.5) - Math.round(maChange * 0.3) },
          ],
        },
        {
          name: `Forecast ${compareTo}`,
          value: totalB,
          type: 'total',
          topDrivers: [
            { name: 'Core volume base', value: Math.round(totalB * 0.55) },
            { name: 'Channel promotion volume', value: Math.round(totalB * 0.28) },
            { name: 'Innovation uplift', value: totalB - Math.round(totalB * 0.55) - Math.round(totalB * 0.28) },
          ],
        },
      ];

      return { steps, compareTo, cycleA };
    }

    const groups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level: 5,
      timeGrain: params.timeGrain as string,
      measure: params.measure,
      currency: params.currency,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
    });

    const totalScope = groups.reduce((s, g) => s + g.totalForecast, 0);
    const activityTotal = groups.reduce((s, g) => s + g.totalActivityUplift, 0);
    const baseScope = totalScope - activityTotal;

    const baseline = Math.round(baseScope * 0.88);
    const baseActivities = Math.round(baseScope * 0.098);
    const activities = baseActivities + activityTotal;
    const adjustments = baseScope - baseline - baseActivities;
    const finalForecast = totalScope;

    const steps: WaterfallStep[] = [
      {
        name: 'Baseline',
        value: baseline,
        type: 'total',
        topDrivers: [
          { name: 'Core run-rate', value: Math.round(baseline * 0.62) },
          { name: 'Distribution reach', value: Math.round(baseline * 0.24) },
          { name: 'Organic category trend', value: baseline - Math.round(baseline * 0.62) - Math.round(baseline * 0.24) },
        ],
      },
      {
        name: 'Activities',
        value: activities,
        type: activities >= 0 ? 'increase' : 'decrease',
        topDrivers: [
          { name: 'Demand drivers', value: baseActivities },
          { name: 'Saved activities', value: activityTotal },
        ],
      },
      {
        name: 'Adjustments',
        value: adjustments,
        type: adjustments >= 0 ? 'increase' : 'decrease',
        topDrivers: [
          { name: 'Supply constraint', value: -Math.round(Math.abs(adjustments) * 0.45) },
          { name: 'Regional distributor push', value: Math.round(Math.abs(adjustments) * 0.85) },
          { name: 'Inventory buffer', value: adjustments - (-Math.round(Math.abs(adjustments) * 0.45)) - Math.round(Math.abs(adjustments) * 0.85) },
        ],
      },
      {
        name: 'Final forecast',
        value: finalForecast,
        type: 'total',
        topDrivers: [
          { name: 'Beauty & Wellbeing', value: Math.round(finalForecast * 0.42) },
          { name: 'Personal Care', value: Math.round(finalForecast * 0.35) },
          { name: 'Home Care & Foods', value: finalForecast - Math.round(finalForecast * 0.42) - Math.round(finalForecast * 0.35) },
        ],
      },
    ];
    return { steps };
  }

  async getTreemap(params: DataQueryParams = {}): Promise<TreemapResponse> {
    const level = resolveProductLevel(params);
    const levelStr: ProductLevel = level <= 3 ? 'brand' : 'product';
    const cycleA = params.snapshotId || params.planningCycle || 'Current cycle';
    const compareTo = params.compareTo;

    const nodeById = new Map(masterData.nodes.map((n) => [n.id, n]));
    const getCategoryName = (nodeId?: string | null): string | undefined => {
      let cur = nodeId ? nodeById.get(nodeId) : undefined;
      while (cur && cur.parentId) {
        const parent = nodeById.get(cur.parentId);
        if (!parent) break;
        cur = parent;
      }
      return cur?.name;
    };

    if (compareTo) {
      const isActuals = compareTo.toLowerCase().includes('actual');
      const scenarioIdB = !isActuals ? parseScenarioCompareToken(compareTo) : undefined;
      const scenarioIdA = parseScenarioCompareToken(cycleA) ?? (params.scenarioId && !params.snapshotId ? params.scenarioId : undefined);
      const isScenarioCompare = Boolean(scenarioIdB || parseScenarioCompareToken(cycleA));
      const snapObjA = resolveCompareSnapshot(parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA);
      const snapObjB = !isActuals ? resolveCompareSnapshot(scenarioIdB ? 'Current cycle' : compareTo) : undefined;
      const snapA = snapObjA?.id;
      const snapB = snapObjB?.id;
      const compareWindow = !isActuals ? getCompareOverlapWindow(snapObjA, snapObjB) : undefined;
      if (compareWindow) {
        const { activePeriods } = getPeriodsForGrain(params.timeGrain as string, params.from, params.to, snapA);
        const hasOverlap = activePeriods.some((p) => isPeriodInCompareWindow(p.start, p.end, compareWindow));
        if (!hasOverlap) {
          return { level: levelStr, data: [], compareTo, cycleA };
        }
      }
      if (level === 1) {
        const groupsA = aggregate({
          ...params,
          level: 1,
          planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
          snapshotId: snapA,
          scenarioId: scenarioIdA ?? params.scenarioId,
          pureForecast: !isScenarioCompare && !scenarioIdA,
          pastPeriodsOnly: isActuals,
          compareWindow,
        });
        const groupsB = aggregate({
          ...params,
          level: 1,
          planningCycle: scenarioIdB ? 'Current cycle' : compareTo,
          snapshotId: snapB,
          scenarioId: scenarioIdB ?? params.scenarioId,
          pureForecast: !isScenarioCompare && !scenarioIdB,
          pastPeriodsOnly: isActuals,
          compareWindow,
        });

        const aMap = new Map(groupsA.map(g => [g.id, g]));

        const data: TreemapNode[] = groupsB
          .filter(gB => gB.totalForecast > 0)
          .map(gB => {
            const gA = aMap.get(gB.id);
            const valB = Math.round(gB.totalForecast);
            const valA = gA ? Math.round(gA.totalForecast) : 0;
            const delta = valB - valA;
            const pctChange = valA > 0 ? +(((valB - valA) / valA) * 100).toFixed(1) : 0;
            return {
              id: gB.id,
              name: gB.name,
              category: gB.name,
              value: valB,
              valueA: valA,
              valueB: valB,
              delta,
              pctChange,
            };
          });

        return { level: levelStr, data, compareTo, cycleA };
      }

      const parentLevel = level - 1;
      const parentGroupsA = aggregate({
        ...params,
        level: parentLevel,
        planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
        snapshotId: snapA,
        scenarioId: scenarioIdA ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdA,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });
      const parentGroupsB = aggregate({
        ...params,
        level: parentLevel,
        planningCycle: scenarioIdB ? 'Current cycle' : compareTo,
        snapshotId: snapB,
        scenarioId: scenarioIdB ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdB,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });
      const groupsA = aggregate({
        ...params,
        level,
        planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
        snapshotId: snapA,
        scenarioId: scenarioIdA ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdA,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });
      const groupsB = aggregate({
        ...params,
        level,
        planningCycle: scenarioIdB ? 'Current cycle' : compareTo,
        snapshotId: snapB,
        scenarioId: scenarioIdB ?? params.scenarioId,
        pureForecast: !isScenarioCompare && !scenarioIdB,
        pastPeriodsOnly: isActuals,
        compareWindow,
      });

      const parentMapB = new Map<string, typeof parentGroupsB[0]>();
      for (const pg of parentGroupsB) {
        parentMapB.set(pg.id, pg);
      }
      const aMap = new Map(groupsA.map(g => [g.id, g]));

      const childrenByParent = new Map<string, TreemapNode[]>();
      for (const tgB of groupsB) {
        if (tgB.totalForecast <= 0) continue;
        const pid = tgB.parentId as string;
        if (!pid) continue;
        if (!childrenByParent.has(pid)) {
          childrenByParent.set(pid, []);
        }
        const tgA = aMap.get(tgB.id);
        const valB = Math.round(tgB.totalForecast);
        const valA = tgA ? Math.round(tgA.totalForecast) : 0;
        const delta = valB - valA;
        const pctChange = valA > 0 ? +(((valB - valA) / valA) * 100).toFixed(1) : 0;

        childrenByParent.get(pid)!.push({
          id: tgB.id,
          name: tgB.name,
          category: getCategoryName(tgB.id),
          value: valB,
          valueA: valA,
          valueB: valB,
          delta,
          pctChange,
          parentId: pid,
          parentName: parentMapB.get(pid)?.name || '',
        });
      }

      const data: TreemapNode[] = [];
      for (const pgB of parentGroupsB) {
        const children = childrenByParent.get(pgB.id);
        if (!children || children.length === 0) continue;
        const parentTotalB = children.reduce((sum, c) => sum + (c.value || 0), 0);
        const parentTotalA = children.reduce((sum, c) => sum + (c.valueA || 0), 0);
        const parentDelta = parentTotalB - parentTotalA;
        const parentPct = parentTotalA > 0 ? +(((parentTotalB - parentTotalA) / parentTotalA) * 100).toFixed(1) : 0;

        data.push({
          id: pgB.id,
          name: pgB.name,
          category: getCategoryName(pgB.id),
          value: parentTotalB,
          valueA: parentTotalA,
          valueB: parentTotalB,
          delta: parentDelta,
          pctChange: parentPct,
          children,
        });
      }

      return { level: levelStr, data, compareTo, cycleA };
    }

    const groups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level,
      timeGrain: params.timeGrain as string,
      measure: params.measure,
      currency: params.currency,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
    });

    // Level 1 is flat with no band
    if (level === 1) {
      const data: TreemapNode[] = groups
        .filter(g => g.totalForecast > 0)
        .map(g => ({
          id: g.id,
          name: g.name,
          category: g.name,
          value: Math.round(g.totalForecast),
        }));
      return { level: levelStr, data };
    }

    // Level > 1: Treemap tiles = nodes at the selected productLevel, grouped by their own parent (level-1)
    const parentLevel = level - 1;
    const parentGroups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level: parentLevel,
      timeGrain: params.timeGrain as string,
      measure: params.measure,
      currency: params.currency,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
    });

    const parentMap = new Map<string, typeof parentGroups[0]>();
    for (const pg of parentGroups) {
      parentMap.set(pg.id, pg);
    }

    // Group tiles by their parentId from masterData nodes hierarchy
    const childrenByParent = new Map<string, TreemapNode[]>();
    for (const tg of groups) {
      if (tg.totalForecast <= 0) continue;
      const pid = tg.parentId as string;
      if (!pid) continue;
      if (!childrenByParent.has(pid)) {
        childrenByParent.set(pid, []);
      }
      childrenByParent.get(pid)!.push({
        id: tg.id,
        name: tg.name,
        category: getCategoryName(tg.id),
        value: Math.round(tg.totalForecast),
        parentId: pid,
        parentName: parentMap.get(pid)?.name || '',
      });
    }

    const data: TreemapNode[] = [];
    for (const pg of parentGroups) {
      const children = childrenByParent.get(pg.id);
      if (!children || children.length === 0) continue;
      const parentTotal = children.reduce((sum, c) => sum + (c.value || 0), 0);
      data.push({
        id: pg.id,
        name: pg.name,
        category: getCategoryName(pg.id),
        value: parentTotal,
        children,
      });
    }

    return { level: levelStr, data };
  }

  private resolveOverlayContext(
    activePeriods: Array<{ label: string; start: string }>,
    grain: string,
    baseAggParams: Omit<Parameters<typeof aggregate>[0], 'planningCycle'>,
    planningCycle?: string,
    snapshotId?: string
  ): {
    overlayMode: boolean;
    anchorYear?: number;
    nyInfo?: { groups: ReturnType<typeof aggregate>; labels: string[] };
  } {
    if (grain !== 'month' && grain !== 'quarter' && grain !== 'half') {
      return { overlayMode: false };
    }
    const years = new Set(activePeriods.map(p => parseInt(p.start.slice(0, 4), 10)));
    if (years.size !== 1) {
      return { overlayMode: false };
    }
    const anchorYear = Array.from(years)[0];
    const ny = anchorYear + 1;
    const dataStartYear = parseInt(DATA_RANGE.start.split('-')[0], 10);
    const dataEndYear = parseInt(DATA_RANGE.end.split('-')[0], 10);
    if (ny < dataStartYear || ny > dataEndYear) {
      return { overlayMode: true, anchorYear };
    }
    const anchorSuffix = String(anchorYear).slice(2);
    const nySuffix = String(ny).slice(2);
    const nyLabels = activePeriods.map(p => p.label.replace(new RegExp(`${anchorSuffix}$`), nySuffix));
    const nyGroups = aggregate({
      ...baseAggParams,
      from: nyLabels[0],
      to: nyLabels[nyLabels.length - 1],
      planningCycle,
      snapshotId,
    });
    return { overlayMode: true, anchorYear, nyInfo: { groups: nyGroups, labels: nyLabels } };
  }

  private buildForecastLineSeries(
    periodLabels: string[],
    groups: ReturnType<typeof aggregate>,
    priorCycleGroups: ReturnType<typeof aggregate>,
    mrfGroups: ReturnType<typeof aggregate>,
    dynamicLabels: Record<string, string>,
    mode: 'forecast-lines' | 'buildup',
    nyInfo?: { groups: ReturnType<typeof aggregate>; labels: string[] }
  ): ForecastLineSeriesItem[] {
    const sumNullable = (
      sourceGroups: ReturnType<typeof aggregate>,
      getter: (g: (typeof groups)[number]) => number | null | undefined
    ): number | null => {
      let hasVal = false;
      let sum = 0;
      for (const g of sourceGroups) {
        const v = getter(g);
        if (v !== null && v !== undefined) {
          hasVal = true;
          sum += v;
        }
      }
      return hasVal ? Math.round(sum) : null;
    };

    const sumNum = (
      sourceGroups: ReturnType<typeof aggregate>,
      getter: (g: (typeof groups)[number]) => number | undefined
    ): number => {
      let sum = 0;
      for (const g of sourceGroups) {
        sum += getter(g) || 0;
      }
      return Math.round(sum);
    };

    const extractors: Record<ForecastLineSeriesId, (pLabel: string, idx: number) => number | null> = {
      af: p => sumNum(groups, g => g.periodAf[p]),
      actualsPY1: p => sumNullable(groups, g => g.periodActualsPY1[p]),
      selected: p => sumNum(groups, g => g.periodSelectedForecast[p]),
      selectedNY: (_p, idx) =>
        nyInfo ? sumNum(nyInfo.groups, g => g.periodSelectedForecast[nyInfo.labels[idx]]) : null,
      totalAheadNY: (_p, idx) =>
        nyInfo ? sumNum(nyInfo.groups, g => g.periodTotalAhead[nyInfo.labels[idx]]) : null,
      priorCycle: p => sumNum(priorCycleGroups, g => g.periodSelectedForecast[p]),
      baseline: p => sumNum(mrfGroups, g => g.periodForecast[p]),
      totalAhead: p => sumNum(groups, g => g.periodTotalAhead[p]),
      cd: p => sumNum(groups, g => g.periodCdForecast[p]),
      actualsPY2: p => sumNullable(groups, g => g.periodActualsPY2[p]),
    };

    return FORECAST_LINE_SERIES_CONFIG
      .filter(def => {
        if (mode === 'forecast-lines' && def.id === 'totalAheadNY') return false;
        if (mode === 'buildup' && def.id === 'selectedNY') return false;
        return true;
      })
      .map(def => ({
        id: def.id,
        label: dynamicLabels[def.id] || def.label,
        kind: def.kind,
        defaultVisible: def.defaultVisible,
        values: periodLabels.map((p, idx) => extractors[def.id](p, idx)),
      }))
      .filter(s => s.values.some(v => v !== null));
  }

  async getForecastLines(params: DataQueryParams = {}): Promise<ForecastLinesResponse> {
    const normGrain = normalizeGrain(params.timeGrain as string);
    const { activePeriods, currentPeriodIndex } = getPeriodsForGrain(
      params.timeGrain as string,
      params.from,
      params.to,
      params.snapshotId
    );
    const hasOverlay = Boolean(params.activityOverlay && params.activityOverlay.length > 0);
    const baseAggParams = {
      scope: params.scope,
      apg: params.apg,
      level: params.productLevel || 5,
      timeGrain: params.timeGrain as string,
      measure: params.measure || params.uom,
      currency: params.currency,
      from: params.from,
      to: params.to,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      edits: params.edits,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
      excludeActivityId: params.excludeActivityId,
    };
    const groups = aggregate({ ...baseAggParams, planningCycle: params.planningCycle, snapshotId: params.snapshotId });
    const draftGroups = hasOverlay
      ? aggregate({
          ...baseAggParams,
          planningCycle: params.planningCycle,
          snapshotId: params.snapshotId,
          activityOverlay: params.activityOverlay,
          overlayKind: params.overlayKind,
        })
      : null;
    const priorCycleGroups = aggregate({ ...baseAggParams, planningCycle: 'Prior cycle snapshot' });
    const mrfGroups = aggregate({ ...baseAggParams, planningCycle: 'MRF' });
    const x = activePeriods.map(p => p.label);
    const dynamicLabels = resolveDynamicLabels(activePeriods, normGrain);
    const overlay = this.resolveOverlayContext(activePeriods, normGrain, baseAggParams, params.planningCycle, params.snapshotId);
    const sumPeriods = (
      sourceGroups: ReturnType<typeof aggregate>,
      labelsList: string[],
      getter: (g: (typeof groups)[number], label: string) => number | undefined
    ): number[] =>
      labelsList.map(lbl => {
        let sum = 0;
        for (const g of sourceGroups) {
          sum += getter(g, lbl) || 0;
        }
        return Math.round(sum);
      });

    const baseSeries = this.buildForecastLineSeries(
      x,
      groups,
      priorCycleGroups,
      mrfGroups,
      dynamicLabels,
      'forecast-lines',
      overlay.nyInfo
    );
    const baseOpp = sumPeriods(groups, x, (g, lbl) => g.periodOpportunity[lbl]);
    const baseRisk = sumPeriods(groups, x, (g, lbl) => g.periodRisk[lbl]);
    let draftOpportunity: number[] | undefined;
    let draftRisk: number[] | undefined;

    if (draftGroups && params.overlayKind === 'adjustment') {
      const draftTotalOpp = sumPeriods(draftGroups, x, (g, lbl) => g.periodOpportunity[lbl]);
      const draftTotalRisk = sumPeriods(draftGroups, x, (g, lbl) => g.periodRisk[lbl]);
      const oppDelta = draftTotalOpp.map((v, i) => v - baseOpp[i]);
      const riskDelta = draftTotalRisk.map((v, i) => v - baseRisk[i]);
      if (oppDelta.some(v => v !== 0)) draftOpportunity = oppDelta;
      if (riskDelta.some(v => v !== 0)) draftRisk = riskDelta;
    } else if (draftGroups && params.overlayKind !== 'adjustment') {
      const anchorIdx = Math.max(0, currentPeriodIndex - 1);
      const baseAf = sumPeriods(groups, x, (g, lbl) => g.periodAf[lbl]);
      const draftAf = sumPeriods(draftGroups, x, (g, lbl) => g.periodAf[lbl]);
      const hasDiff = draftAf.some((v, i) => v !== baseAf[i]);
      if (hasDiff) {
        baseSeries.push({
          id: 'withDraft',
          label: 'With adjustment',
          kind: 'forecast',
          defaultVisible: true,
          values: x.map((_lbl, idx) => (idx < anchorIdx ? null : draftAf[idx])),
        });
      }
    }

    return {
      x,
      currentPeriodIndex,
      overlayMode: overlay.overlayMode,
      anchorYear: overlay.anchorYear,
      opportunity: baseOpp,
      risk: baseRisk,
      ...(draftOpportunity ? { draftOpportunity } : {}),
      ...(draftRisk ? { draftRisk } : {}),
      ...(overlay.nyInfo
        ? {
            nyOpportunity: sumPeriods(overlay.nyInfo.groups, overlay.nyInfo.labels, (g, lbl) => g.periodOpportunity[lbl]),
            nyRisk: sumPeriods(overlay.nyInfo.groups, overlay.nyInfo.labels, (g, lbl) => g.periodRisk[lbl]),
          }
        : {}),
      series: baseSeries,
    };
  }

  async getBuildup(params: DataQueryParams = {}): Promise<BuildupResponse> {
    const normGrain = normalizeGrain(params.timeGrain as string);
    const { activePeriods, currentPeriodIndex } = getPeriodsForGrain(
      params.timeGrain as string,
      params.from,
      params.to,
      params.snapshotId
    );
    const hasOverlay = Boolean(params.activityOverlay && params.activityOverlay.length > 0);
    const baseAggParams = {
      scope: params.scope,
      apg: params.apg,
      level: params.productLevel || 5,
      timeGrain: params.timeGrain as string,
      measure: params.measure || params.uom,
      currency: params.currency,
      from: params.from,
      to: params.to,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      edits: params.edits,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
      excludeActivityId: params.excludeActivityId,
    };
    const groups = aggregate({ ...baseAggParams, planningCycle: params.planningCycle, snapshotId: params.snapshotId });
    const draftGroups =
      hasOverlay && params.overlayKind !== 'adjustment'
        ? aggregate({
            ...baseAggParams,
            planningCycle: params.planningCycle,
            snapshotId: params.snapshotId,
            activityOverlay: params.activityOverlay,
            overlayKind: params.overlayKind,
          })
        : null;
    const priorCycleGroups = aggregate({ ...baseAggParams, planningCycle: 'Prior cycle snapshot' });
    const mrfGroups = aggregate({ ...baseAggParams, planningCycle: 'MRF' });
    const x = activePeriods.map(p => p.label);
    const dynamicLabels = resolveDynamicLabels(activePeriods, normGrain);
    const overlay = this.resolveOverlayContext(activePeriods, normGrain, baseAggParams, params.planningCycle, params.snapshotId);

    const bars: BuildupBarItem[] = DEMAND_LAYER_TREE.map(node => ({
      id: node.id,
      label: DEMAND_LAYER_LABELS[node.id] ?? node.id,
      values: x.map(p =>
        Math.round(groups.reduce((s, g) => s + (g.periodDemandLayers[p]?.[node.id] ?? 0), 0))
      ),
    }));

    const draftValues = draftGroups
      ? x.map(p =>
          Math.round(
            draftGroups.reduce((s, g) => s + (g.periodTotalAhead[p] ?? 0), 0) -
              groups.reduce((s, g) => s + (g.periodTotalAhead[p] ?? 0), 0)
          )
        )
      : undefined;
    const hasDraftValues = Boolean(draftValues && draftValues.some(v => v !== 0));

    return {
      x,
      bars,
      ...(hasDraftValues ? { draftValues } : {}),
      lines: this.buildForecastLineSeries(
        x,
        groups,
        priorCycleGroups,
        mrfGroups,
        dynamicLabels,
        'buildup',
        overlay.nyInfo
      ),
      currentPeriodIndex,
      overlayMode: overlay.overlayMode,
      anchorYear: overlay.anchorYear,
    };
  }

  async getBuildupComposition(params: DataQueryParams = {}): Promise<BuildupCompositionResponse> {
    const currentSnap = getSnapshotById(params.snapshotId) ?? SNAPSHOTS[SNAPSHOTS.length - 1];
    const currentIdx = SNAPSHOTS.findIndex((s) => s.id === currentSnap.id);
    const earlierSnapshots = currentIdx > 0 ? SNAPSHOTS.slice(0, currentIdx) : [];
    const availableCompareSnapshots = earlierSnapshots.map((s) => ({ id: s.id, label: s.label }));

    const requestedPrev = resolveCompareSnapshot(params.compareTo);
    const compareSnap =
      requestedPrev && requestedPrev.id !== currentSnap.id
        ? requestedPrev
        : earlierSnapshots[earlierSnapshots.length - 1];

    if (!compareSnap) {
      return {
        x: [],
        currentSnapshotId: currentSnap.id,
        compareSnapshotId: null,
        availableCompareSnapshots: [],
        layers: [],
        prevTotals: [],
        currTotals: [],
        pctChanges: [],
      };
    }

    const compareWindow = getCompareOverlapWindow(currentSnap, compareSnap);
    const { activePeriods } = getPeriodsForGrain(
      params.timeGrain as string,
      params.from,
      params.to,
      currentSnap.id
    );
    const sharedPeriods = activePeriods.filter((p) =>
      isPeriodInCompareWindow(p.start, p.end, compareWindow)
    );

    if (sharedPeriods.length === 0) {
      return {
        x: [],
        currentSnapshotId: currentSnap.id,
        compareSnapshotId: compareSnap.id,
        availableCompareSnapshots,
        layers: [],
        prevTotals: [],
        currTotals: [],
        pctChanges: [],
      };
    }

    const baseAggParams = {
      scope: params.scope,
      apg: params.apg,
      level: params.productLevel || 5,
      timeGrain: params.timeGrain as string,
      measure: params.measure || params.uom,
      currency: params.currency,
      from: params.from,
      to: params.to,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
    };

    const currGroups = aggregate({
      ...baseAggParams,
      edits: params.edits,
      planningCycle: params.planningCycle,
      snapshotId: currentSnap.id,
    });
    const prevGroups = aggregate({
      ...baseAggParams,
      planningCycle: compareSnap.id,
      snapshotId: compareSnap.id,
    });

    const x = sharedPeriods.map((p) => p.label);
    const layers: BuildupCompositionLayer[] = L1_DEMAND_LAYER_IDS.map((layerId) => ({
      id: layerId,
      label: DEMAND_LAYER_LABELS[layerId] ?? layerId,
      prevValues: x.map((p) =>
        Math.round(prevGroups.reduce((s, g) => s + (g.periodDemandLayers[p]?.[layerId] ?? 0), 0))
      ),
      currValues: x.map((p) =>
        Math.round(currGroups.reduce((s, g) => s + (g.periodDemandLayers[p]?.[layerId] ?? 0), 0))
      ),
    }));

    const prevTotals = x.map((p) =>
      Math.round(prevGroups.reduce((s, g) => s + (g.periodTotalAhead[p] ?? 0), 0))
    );
    const currTotals = x.map((p) =>
      Math.round(currGroups.reduce((s, g) => s + (g.periodTotalAhead[p] ?? 0), 0))
    );
    const pctChanges = x.map((_, i) => {
      const prev = prevTotals[i];
      const curr = currTotals[i];
      if (!prev) return null;
      return Number((((curr - prev) / Math.abs(prev)) * 100).toFixed(1));
    });

    return {
      x,
      currentSnapshotId: currentSnap.id,
      compareSnapshotId: compareSnap.id,
      availableCompareSnapshots,
      layers,
      prevTotals,
      currTotals,
      pctChanges,
    };
  }

  async getForecastHealth(params: DataQueryParams = {}): Promise<ForecastHealthResponse> {
    const normGrain = normalizeGrain(params.timeGrain as string);
    const normMeas = normalizeMeasure(params.measure || params.uom);
    const normCurr = normalizeCurrency(params.currency);
    const promoFilter = (params.promo as PromoFilter) || 'all';
    const abcdFilter = (params.abcd as AbcdFilter) || 'all';
    const snapshot = getSnapshotById(
      params.snapshotId || (params.planningCycle && getSnapshotById(params.planningCycle) ? params.planningCycle : undefined)
    );
    const cutoffYm = snapshot ? snapshot.actualsCutoff : ACTUALS_CUTOFF.slice(0, 7);

    let items = masterData.items as any[];
    if (params.apg) {
      const apgList = Array.isArray(params.apg) ? params.apg : String(params.apg).split(',');
      const apgSet = new Set(apgList.map((s) => String(s).trim()));
      items = items.filter((it) => apgSet.has(it.apg));
    }
    if (params.scope) {
      const scopeList = Array.isArray(params.scope) ? params.scope : String(params.scope).split(',');
      const scopeIds = new Set(scopeList.map((s) => String(s).trim()).filter(Boolean));
      const fuIds = descendantFuIds(scopeIds);
      if (fuIds.size > 0) {
        items = items.filter((it) => fuIds.has(it.fuId));
      }
    }
    if (abcdFilter !== 'all') {
      items = items.filter((it) => getFuAbcdSegment(it.fuId) === abcdFilter);
    }
    if (params.itemIds && params.itemIds.length > 0) {
      const idSet = new Set(params.itemIds);
      items = items.filter((it) => idSet.has(it.id));
    }

    const { activePeriods, allPeriods, currentPeriodIndex } = getPeriodsForGrain(
      normGrain,
      params.from,
      params.to,
      snapshot?.id
    );
    const allPeriodMap = new Map(allPeriods.map((p) => [p.label, p]));

    const monthPeriodsInfo = getPeriodsForGrain('month', params.from, params.to, snapshot?.id);
    const actualizedMonthSet = new Set(
      monthPeriodsInfo.allPeriods.filter((m) => m.isActual).map((m) => m.label)
    );

    const groups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level: 5,
      timeGrain: normGrain,
      measure: normMeas,
      currency: normCurr,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      edits: params.edits,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
    });

    const actualByPeriod: Record<string, number> = {};
    const futureForecastByPeriod: Record<string, number> = {};
    for (const p of activePeriods) {
      let actSum = 0;
      let fcstSum = 0;
      for (const g of groups) {
        actSum += g.periodActuals[p.label] || 0;
        fcstSum += g.periodSelectedForecast[p.label] ?? g.periodForecast[p.label] ?? 0;
      }
      actualByPeriod[p.label] = Math.round(actSum);
      futureForecastByPeriod[p.label] = fcstSum;
    }

    const MO_LIST = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const MO_IDX: Record<string, string> = Object.fromEntries(
      MO_LIST.map((m, i) => [m, String(i + 1).padStart(2, '0')])
    );
    const monthLabelToYm = (mLabel: string): string => {
      const [mon, yr] = mLabel.split(' ');
      const mm = MO_IDX[mon] || '01';
      const yyyy = yr && yr.length === 2 ? `20${yr}` : yr;
      return `${yyyy}-${mm}`;
    };
    const getMonthLabelsForPeriod = (label: string): string[] => {
      const fyMatch = /^FY(\d{2})$/.exec(label);
      if (fyMatch) return MO_LIST.map((m) => `${m} ${fyMatch[1]}`);
      const hMatch = /^H([12]) (\d{2})$/.exec(label);
      if (hMatch) {
        const start = hMatch[1] === '1' ? 0 : 6;
        return MO_LIST.slice(start, start + 6).map((m) => `${m} ${hMatch[2]}`);
      }
      const qMatch = /^Q([1-4]) (\d{2})$/.exec(label);
      if (qMatch) {
        const start = (Number(qMatch[1]) - 1) * 3;
        return MO_LIST.slice(start, start + 3).map((m) => `${m} ${qMatch[2]}`);
      }
      return [label];
    };

    const weekByLabel = normGrain === 'week'
      ? new Map((masterData.weeks as any[]).map((w) => [w.wLabel as string, w]))
      : null;

    const convertItem = (it: any, baseUnits: number): number =>
      convertFromBaseUnits(baseUnits, normMeas, {
        unitsPerCase: it.unitsPerCase || 12,
        kgPerUnit: it.kgPerUnit || 0.5,
        price: it.price || 100,
        currency: normCurr,
      });

    const computeMonthsAgg = (monthLabels: string[]) => {
      let sumAct = 0;
      let sumFcst = 0;
      let sumAbsErr = 0;
      let hasAny = false;
      for (const mLabel of monthLabels) {
        if (!actualizedMonthSet.has(mLabel)) continue;
        for (const it of items) {
          const rawAct = it.pastActuals?.[mLabel];
          if (rawAct === undefined || rawAct === null) continue;
          hasAny = true;
          const share = promoFilter === 'all'
            ? 1
            : promoFilter === 'promo'
              ? getPromoShareForCell(it.fuId, it.apg, mLabel)
              : 1 - getPromoShareForCell(it.fuId, it.apg, mLabel);
          const actUnits = rawAct * share;
          const fcstUnits = getLag1ForecastForMonth(it.fuId, it.apg, mLabel, rawAct) * share;
          const actVal = convertItem(it, actUnits);
          const fcstVal = convertItem(it, fcstUnits);
          sumAct += actVal;
          sumFcst += fcstVal;
          sumAbsErr += Math.abs(fcstVal - actVal);
        }
      }
      if (!hasAny || sumAct <= 0) {
        return { hasAny: false, accuracy: null, bias: null, actual: null, forecast: null };
      }
      return {
        hasAny: true,
        accuracy: +Math.max(0, (1 - sumAbsErr / sumAct) * 100).toFixed(1),
        bias: +(((sumFcst - sumAct) / sumAct) * 100).toFixed(1),
        actual: Math.round(sumAct),
        forecast: Math.round(sumFcst),
      };
    };

    const computePeriodAgg = (label: string) => {
      if (normGrain === 'week' && weekByLabel) {
        const w = weekByLabel.get(label);
        if (!w) return { hasAny: false, accuracy: null, bias: null, actual: null, forecast: null };
        const wYm = w.thu ? w.thu.slice(0, 7) : w.start.slice(0, 7);
        if (!w.isActual || wYm > cutoffYm) {
          return { hasAny: false, accuracy: null, bias: null, actual: null, forecast: null };
        }
        let sumAct = 0;
        let sumFcst = 0;
        let sumAbsErr = 0;
        let hasAny = false;
        for (const it of items) {
          const rawAct = it.weeklyActuals?.[w.wLabel];
          if (rawAct === undefined || rawAct === null || rawAct <= 0) continue;
          hasAny = true;
          const share = promoFilter === 'all'
            ? 1
            : promoFilter === 'promo'
              ? getPromoShareForCell(it.fuId, it.apg, w.mLabel)
              : 1 - getPromoShareForCell(it.fuId, it.apg, w.mLabel);
          const actUnits = rawAct * share;
          const fcstUnits = getLag1ForecastForMonth(it.fuId, it.apg, w.mLabel, rawAct) * share;
          const actVal = convertItem(it, actUnits);
          const fcstVal = convertItem(it, fcstUnits);
          sumAct += actVal;
          sumFcst += fcstVal;
          sumAbsErr += Math.abs(fcstVal - actVal);
        }
        if (!hasAny || sumAct <= 0) {
          return { hasAny: false, accuracy: null, bias: null, actual: null, forecast: null };
        }
        return {
          hasAny: true,
          accuracy: +Math.max(0, (1 - sumAbsErr / sumAct) * 100).toFixed(1),
          bias: +(((sumFcst - sumAct) / sumAct) * 100).toFixed(1),
          actual: Math.round(sumAct),
          forecast: Math.round(sumFcst),
        };
      }
      return computeMonthsAgg(getMonthLabelsForPeriod(label));
    };

    let hasWeeklyActuals = false;
    const points: ForecastHealthPoint[] = activePeriods.map((p, pIdx) => {
      const isActualPeriod = pIdx < currentPeriodIndex && p.isActual;
      const cur = isActualPeriod ? computePeriodAgg(p.label) : null;
      if (cur?.hasAny) hasWeeklyActuals = true;
      const prior = p.priorYearLabel && allPeriodMap.has(p.priorYearLabel) && allPeriodMap.get(p.priorYearLabel)!.isActual
        ? computePeriodAgg(p.priorYearLabel)
        : null;
      if (!isActualPeriod || !cur?.hasAny) {
        return {
          period: p.label,
          isActual: false,
          accuracy: null,
          prevYearAccuracy: prior?.accuracy ?? null,
          bias: null,
          actual: null,
          forecast: Math.round(futureForecastByPeriod[p.label] ?? 0),
          gap: null,
        };
      }
      const actual = actualByPeriod[p.label] ?? cur.actual ?? 0;
      const scale = cur.actual && cur.actual > 0 ? actual / cur.actual : 1;
      const forecast = cur.forecast !== null ? Math.round(cur.forecast * scale) : null;
      const gap = forecast !== null ? forecast - actual : null;
      return {
        period: p.label,
        isActual: true,
        accuracy: cur.accuracy,
        prevYearAccuracy: prior?.accuracy ?? null,
        bias: cur.bias,
        actual,
        forecast,
        gap,
      };
    });

    // YTD calculation using the exact same fuId x apg x month aggregation
    const cutoffYear = Number(cutoffYm.slice(0, 4));
    const activeYears = activePeriods
      .map((p) => Number((p.end || p.start).slice(0, 4)))
      .filter((y) => !Number.isNaN(y));
    const actualizedActiveYears = activePeriods
      .filter((_, idx) => points[idx]?.isActual)
      .map((p) => Number(p.start.slice(0, 4)))
      .filter((y) => !Number.isNaN(y));
    const ytdYear = actualizedActiveYears.length > 0
      ? (actualizedActiveYears.includes(cutoffYear) ? cutoffYear : Math.max(...actualizedActiveYears))
      : (activeYears[0] || cutoffYear);
    const ytdPrefix = String(ytdYear).slice(2);
    const minActiveYm = activePeriods[0]?.start.slice(0, 7) ?? `${ytdYear}-01`;
    const maxActiveYm = activePeriods[activePeriods.length - 1]?.end.slice(0, 7) ?? cutoffYm;
    const ytdMonths = MO_LIST
      .map((m) => `${m} ${ytdPrefix}`)
      .filter((mLabel) => {
        if (!actualizedMonthSet.has(mLabel)) return false;
        const ym = monthLabelToYm(mLabel);
        return ym >= minActiveYm && ym <= maxActiveYm;
      });
    const ytdAgg = computeMonthsAgg(ytdMonths);

    return {
      points,
      ytdAccuracy: ytdAgg.accuracy,
      ytdBias: ytdAgg.bias,
      ytdYear,
      measure: normMeas,
      currency: normCurr,
      grain: normGrain,
      hasWeeklyActuals: normGrain === 'week' ? hasWeeklyActuals : undefined,
    };
  }

  async getForecastBridge(params: DataQueryParams = {}): Promise<ForecastBridgeResponse> {
    const level = params.productLevel || 3;
    const { activePeriods } = getPeriodsForGrain(
      params.timeGrain as string,
      params.from,
      params.to,
      params.snapshotId
    );

    const hasOverlay = Boolean(params.activityOverlay && params.activityOverlay.length > 0);
    const bridgeAggParams = {
      scope: params.scope,
      apg: params.apg,
      level,
      timeGrain: params.timeGrain as string,
      measure: params.measure || params.uom,
      currency: params.currency,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      edits: params.edits,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
      excludeActivityId: params.excludeActivityId,
    };
    const groups = aggregate(bridgeAggParams);
    const draftGroups =
      hasOverlay && params.overlayKind !== 'adjustment'
        ? aggregate({
            ...bridgeAggParams,
            activityOverlay: params.activityOverlay,
            overlayKind: params.overlayKind,
          })
        : null;

    const nodeById = new Map(DEMAND_LAYER_TREE.map((n) => [n.id, n]));

    const defaultYear =
      Number((activePeriods[0]?.end || activePeriods[0]?.start || '').slice(0, 4)) || 2026;

    const buildSlice = (
      period: ForecastBridgePeriodKey,
      periods: typeof activePeriods
    ): ForecastBridgePeriodData => {
      const forecastYear =
        Number((periods[0]?.end || periods[0]?.start || '').slice(0, 4)) || defaultYear;

      if (periods.length === 0) {
        return {
          period,
          hasPeriods: false,
          periodLabels: [],
          forecastYear,
          lastYearActuals: 0,
          thisYearTotal: 0,
          steps: [],
          drivers: [],
        };
      }

      const layerSums = createEmptyDemandLayers();
      let lastYearActuals = 0;

      for (const p of periods) {
        for (const g of groups) {
          const pLayers = g.periodDemandLayers[p.label];
          if (pLayers) {
            for (const id of DEMAND_LAYER_IDS) {
              layerSums[id] += pLayers[id] ?? 0;
            }
          }
          lastYearActuals += g.periodActualsPY1[p.label] ?? 0;
        }
      }

      const baseTotal = L1_DEMAND_LAYER_IDS.reduce((s, id) => s + layerSums[id], 0);
      const draftDelta = draftGroups
        ? Math.round(
            periods.reduce(
              (s, p) =>
                s +
                draftGroups.reduce((gs, g) => gs + (g.periodTotalAhead[p.label] ?? 0), 0) -
                groups.reduce((gs, g) => gs + (g.periodTotalAhead[p.label] ?? 0), 0),
              0
            )
          )
        : 0;
      const thisYearTotal = baseTotal + draftDelta;

      const stepLayerIds = L1_DEMAND_LAYER_IDS.filter((id) => id !== 'ml_baseline');
      const buildTopDrivers = (id: DemandLayerId) => {
        const node = nodeById.get(id);
        return node?.children?.length
          ? [...node.children]
              .sort((a, b) => Math.abs(layerSums[b]) - Math.abs(layerSums[a]))
              .slice(0, 3)
              .map((cid) => ({
                name: DEMAND_LAYER_LABELS[cid] ?? cid,
                value: layerSums[cid],
              }))
          : undefined;
      };

      const steps: ForecastBridgeStep[] = [
        {
          name: 'Last year actuals',
          value: lastYearActuals,
          type: 'total',
          isReference: true,
        },
        {
          name: DEMAND_LAYER_LABELS.ml_baseline ?? 'ML baseline',
          value: layerSums.ml_baseline,
          type: 'total',
          layerId: 'ml_baseline',
          thisYearValue: layerSums.ml_baseline,
        },
        ...stepLayerIds.map((id): ForecastBridgeStep => {
          const val = layerSums[id];
          return {
            name: DEMAND_LAYER_LABELS[id] ?? id,
            value: val,
            type: val >= 0 ? 'increase' : 'decrease',
            layerId: id,
            thisYearValue: val,
            topDrivers: buildTopDrivers(id),
          };
        }),
        ...(draftDelta !== 0
          ? [
              {
                name: 'Draft',
                value: draftDelta,
                type: (draftDelta >= 0 ? 'increase' : 'decrease') as 'increase' | 'decrease',
                isDraft: true,
                thisYearValue: draftDelta,
              },
            ]
          : []),
        {
          name: `${forecastYear} Total header forecast`,
          value: thisYearTotal,
          type: 'total',
          thisYearValue: thisYearTotal,
        },
      ];

      const drivers: ForecastBridgeDriverItem[] = DEMAND_LAYER_TREE.map((node) => {
        const value = layerSums[node.id] ?? 0;
        const sharePct = thisYearTotal !== 0 ? +((value / thisYearTotal) * 100).toFixed(1) : 0;
        const isSigned =
          node.id === 'post_processing' ||
          node.id === 'planner_overrides' ||
          node.id === 'sop_adjustment' ||
          node.parentId === 'sop_adjustment';
        return {
          id: node.id,
          label: DEMAND_LAYER_LABELS[node.id] ?? node.id,
          level: node.level,
          parentId: node.parentId,
          children: node.children,
          value,
          sharePct,
          isSigned,
        };
      });

      return {
        period,
        hasPeriods: true,
        periodLabels: periods.map((p) => p.label),
        forecastYear,
        lastYearActuals,
        thisYearTotal,
        steps,
        drivers,
      };
    };

    const ytdPeriods = activePeriods.filter((p) => p.isActual);
    const ytgPeriods = activePeriods.filter((p) => !p.isActual);

    return {
      fy: buildSlice('fy', activePeriods),
      ytd: buildSlice('ytd', ytdPeriods),
      ytg: buildSlice('ytg', ytgPeriods),
    };
  }
}

export const chartRepository = new ChartRepository();
