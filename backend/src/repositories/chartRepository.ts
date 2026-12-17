import { aggregate, getPeriodsForGrain, normalizeGrain } from '../utils/aggregate';
import { getSnapshotById } from '../shared/snapshots';
import { DATA_RANGE } from '../config';
import masterData from '../data/masterData.json';
import {
  ForecastLineResponse,
  ForecastLinesResponse,
  ForecastLineSeriesItem,
  BuildupBarItem,
  BuildupResponse,
  StackedBarResponse,
  StackedBarItem,
  WaterfallResponse,
  WaterfallStep,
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
import { DEMAND_LAYER_TREE } from '../shared/demandLayers';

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
      const snapA = getSnapshotById(cycleA)?.id;
      const snapB = getSnapshotById(compareTo)?.id;
      const groupsA = aggregate({
        ...params,
        level: 5,
        planningCycle: cycleA,
        snapshotId: snapA,
        pureForecast: true,
      });
      const groupsB = aggregate({
        ...params,
        level: 5,
        planningCycle: compareTo,
        snapshotId: snapB,
        pureForecast: true,
      });

      const points = activePeriods.map((p, pIdx) => {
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
      const snapA = getSnapshotById(cycleA)?.id;
      const snapB = getSnapshotById(compareTo)?.id;
      const groupsA = aggregate({
        ...params,
        level,
        planningCycle: cycleA,
        snapshotId: snapA,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
      });
      const groupsB = aggregate({
        ...params,
        level,
        planningCycle: compareTo,
        snapshotId: snapB,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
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
      const snapA = getSnapshotById(cycleA)?.id;
      const snapB = getSnapshotById(compareTo)?.id;
      const groupsA = aggregate({
        ...params,
        level: 5,
        planningCycle: cycleA,
        snapshotId: snapA,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
      });
      const groupsB = aggregate({
        ...params,
        level: 5,
        planningCycle: compareTo,
        snapshotId: snapB,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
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
      const snapA = getSnapshotById(cycleA)?.id;
      const snapB = getSnapshotById(compareTo)?.id;
      if (level === 1) {
        const groupsA = aggregate({
          ...params,
          level: 1,
          planningCycle: cycleA,
          snapshotId: snapA,
          pureForecast: true,
          pastPeriodsOnly: isActuals,
        });
        const groupsB = aggregate({
          ...params,
          level: 1,
          planningCycle: compareTo,
          snapshotId: snapB,
          pureForecast: true,
          pastPeriodsOnly: isActuals,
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
        planningCycle: cycleA,
        snapshotId: snapA,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
      });
      const parentGroupsB = aggregate({
        ...params,
        level: parentLevel,
        planningCycle: compareTo,
        snapshotId: snapB,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
      });
      const groupsA = aggregate({
        ...params,
        level,
        planningCycle: cycleA,
        snapshotId: snapA,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
      });
      const groupsB = aggregate({
        ...params,
        level,
        planningCycle: compareTo,
        snapshotId: snapB,
        pureForecast: true,
        pastPeriodsOnly: isActuals,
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
    };
    const groups = aggregate({ ...baseAggParams, planningCycle: params.planningCycle, snapshotId: params.snapshotId });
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

    return {
      x,
      currentPeriodIndex,
      overlayMode: overlay.overlayMode,
      anchorYear: overlay.anchorYear,
      opportunity: sumPeriods(groups, x, (g, lbl) => g.periodOpportunity[lbl]),
      risk: sumPeriods(groups, x, (g, lbl) => g.periodRisk[lbl]),
      ...(overlay.nyInfo
        ? {
            nyOpportunity: sumPeriods(overlay.nyInfo.groups, overlay.nyInfo.labels, (g, lbl) => g.periodOpportunity[lbl]),
            nyRisk: sumPeriods(overlay.nyInfo.groups, overlay.nyInfo.labels, (g, lbl) => g.periodRisk[lbl]),
          }
        : {}),
      series: this.buildForecastLineSeries(
        x,
        groups,
        priorCycleGroups,
        mrfGroups,
        dynamicLabels,
        'forecast-lines',
        overlay.nyInfo
      ),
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
    };
    const groups = aggregate({ ...baseAggParams, planningCycle: params.planningCycle, snapshotId: params.snapshotId });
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

    return {
      x,
      bars,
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
}

export const chartRepository = new ChartRepository();
