import { aggregate, getPeriodsForGrain, normalizeGrain } from '../utils/aggregate';
import {
  getCompareOverlapWindow,
  getSnapshotById,
  isPeriodInCompareWindow,
  parseScenarioCompareToken,
  resolveCompareSnapshot,
} from '../shared/snapshots';
import { DEMAND_LAYER_IDS } from '../shared/demandLayers';
import { TableResponse, PlanningTableRow, DraftEditOverlay, ActivityLeafDeltaDto } from '../types';
import { TABLE_LINE_ROWS_CONFIG, TableLineKey, resolveDynamicLabels } from '../constants/buildupConfig';

function mapProductLevel(n: number): 'brand' | 'product' {
  return n >= 4 ? 'product' : 'brand';
}

export class TableRepository {
  async getTable(params: {
    productLevel?: number;
    scope?: string;
    apg?: string;
    timeGrain?: string;
    measure?: string;
    currency?: string;
    from?: string;
    to?: string;
    planningCycle?: string;
    snapshotId?: string;
    compareTo?: string;
    activity?: string;
    scenarioId?: string;
    itemIds?: string[];
    excludeCommitted?: boolean;
    promo?: string;
    abcd?: string;
    layerScope?: string;
    userId?: string;
    edits?: DraftEditOverlay[] | Record<string, DraftEditOverlay>;
    activityOverlay?: ActivityLeafDeltaDto[];
    overlayKind?: 'activity' | 'adjustment';
    excludeActivityId?: string;
    filters?: any;
  }): Promise<TableResponse> {
    if (params.compareTo) {
      const cycleA = params.snapshotId || params.planningCycle || 'Current cycle';
      const cycleB = params.compareTo;
      const isActuals = cycleB.toLowerCase().includes('actual');
      const scenarioIdB = !isActuals ? parseScenarioCompareToken(cycleB) : undefined;
      const scenarioIdA = parseScenarioCompareToken(cycleA) ?? (params.scenarioId && !params.snapshotId ? params.scenarioId : undefined);
      const snapObjA = resolveCompareSnapshot(parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA);
      const snapObjB = !isActuals ? resolveCompareSnapshot(scenarioIdB ? 'Current cycle' : cycleB) : undefined;
      const snapA = snapObjA?.id;
      const snapB = snapObjB?.id;
      const compareWindow = !isActuals ? getCompareOverlapWindow(snapObjA, snapObjB) : undefined;
      const [tableA, tableB] = await Promise.all([
        this.getTable({
          ...params,
          compareTo: undefined,
          planningCycle: parseScenarioCompareToken(cycleA) ? 'Current cycle' : cycleA,
          snapshotId: snapA,
          scenarioId: scenarioIdA ?? params.scenarioId,
        }),
        this.getTable({
          ...params,
          compareTo: undefined,
          planningCycle: scenarioIdB ? 'Current cycle' : cycleB,
          snapshotId: snapB,
          scenarioId: scenarioIdB ?? params.scenarioId,
        }),
      ]);

      const { activePeriods } = getPeriodsForGrain(params.timeGrain, params.from, params.to, snapA);
      const nonComparableLabels = compareWindow
        ? new Set(
            activePeriods
              .filter((p) => !isPeriodInCompareWindow(p.start, p.end, compareWindow))
              .map((p) => p.label)
          )
        : new Set<string>();

      const bMap = new Map(tableB.rows.map(r => [r.id, r]));

      tableA.rows.forEach(r => {
        const matchingB = bMap.get(r.id);
        if (matchingB) {
          r.definitionsB = matchingB.definitions;
          r.pastActualsB = matchingB.pastActuals;
          r.demandLayersB = matchingB.demandLayers;
        }
        for (const lbl of nonComparableLabels) {
          delete r.definitions.actualFcst[lbl];
          delete r.definitions.opportunity[lbl];
          delete r.definitions.risk[lbl];
          if (r.definitionsB) {
            delete r.definitionsB.actualFcst[lbl];
            delete r.definitionsB.opportunity[lbl];
            delete r.definitionsB.risk[lbl];
          }
          if (r.lines) {
            for (const lineRec of Object.values(r.lines)) {
              if (lineRec && lbl in lineRec) {
                (lineRec as Record<string, number | null>)[lbl] = null;
              }
            }
          }
        }
      });

      return {
        ...tableA,
        compareTo: cycleB,
        cycleA,
      };
    }
    const level = params.productLevel || 3;
    const { activePeriods, currentPeriodIndex } = getPeriodsForGrain(
      params.timeGrain,
      params.from,
      params.to,
      params.snapshotId
    );

    const groups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level,
      timeGrain: params.timeGrain,
      measure: params.measure,
      currency: params.currency,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      snapshotId: params.snapshotId,
      activity: params.activity,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      excludeCommitted: params.excludeCommitted,
      promo: params.promo,
      abcd: params.abcd,
      layerScope: params.layerScope,
      edits: params.edits,
      activityOverlay: params.activityOverlay,
      overlayKind: params.overlayKind,
      excludeActivityId: params.excludeActivityId,
    });

    const rows: PlanningTableRow[] = groups.map(g => {
      const pastActuals: Record<string, number> = {};
      const opportunity: Record<string, number> = {};
      const actualFcst: Record<string, number> = {};
      const risk: Record<string, number> = {};

      const groupLineSource: Record<TableLineKey, Record<string, number | null>> = {
        selected: g.periodSelectedForecast,
        activityUplift: g.periodActivityUplift,
        totalAssumptions: g.periodTotalAssumptions,
        totalAhead: g.periodTotalAhead,
        specialPack: g.periodSpecialPack,
        mixedBrand: g.periodMixedBrand,
        af: g.periodAf,
        actualsPY1: g.periodActualsPY1,
        actualsPY2: g.periodActualsPY2,
        growthCur: g.periodGrowthCur,
      };
      const lines = {} as NonNullable<PlanningTableRow['lines']>;
      for (const def of TABLE_LINE_ROWS_CONFIG) {
        (lines as any)[def.id] = {};
      }

      const hasSnapshot = Boolean(getSnapshotById(params.snapshotId || params.planningCycle));
      activePeriods.forEach((p, pIdx) => {
        if (pIdx < currentPeriodIndex) {
          pastActuals[p.label] = g.periodActuals[p.label] || 0;
        } else if (!hasSnapshot || g.periodSelectedForecast[p.label] !== undefined) {
          actualFcst[p.label] = g.periodSelectedForecast[p.label] || 0;
          opportunity[p.label] = g.periodOpportunity[p.label] || 0;
          risk[p.label] = g.periodRisk[p.label] || 0;
        }
        for (const def of TABLE_LINE_ROWS_CONFIG) {
          const val = groupLineSource[def.id][p.label];
          (lines as any)[def.id][p.label] = val !== undefined ? val : (hasSnapshot || def.kind === 'growth' || def.id === 'actualsPY1' || def.id === 'actualsPY2' ? null : 0);
        }
      });

      const sample = g.items[0] as any;

      const demandLayers: Record<string, Record<string, number>> = {};
      for (const id of DEMAND_LAYER_IDS) {
        demandLayers[id] = {};
      }
      for (const p of activePeriods) {
        const pLayers = g.periodDemandLayers[p.label];
        if (!pLayers) continue;
        for (const id of DEMAND_LAYER_IDS) {
          demandLayers[id][p.label] = pLayers[id] ?? 0;
        }
      }

      const row: PlanningTableRow = {
        id: `row_${g.id}`,
        category: sample?.category,
        sop: sample?.sop,
        brand: sample?.brand,
        forecastGroup: sample?.forecastGroup,
        forecastUnit: sample?.forecastUnit,
        customerGroup: params.apg || 'All',
        customer: params.apg || 'All',
        apg: params.apg || 'All',
        unitsPerCase: sample?.unitsPerCase || 12,
        kgPerUnit: sample?.kgPerUnit || 0.5,
        price: sample?.price || 100,
        pastActuals,
        definitions: { opportunity, actualFcst, risk },
        lines,
        demandLayers,
      };
      return row;
    });

    const dynamicLabels = resolveDynamicLabels(activePeriods, normalizeGrain(params.timeGrain));
    const rowLabels: Record<string, string> = {};
    for (const def of TABLE_LINE_ROWS_CONFIG) {
      const hasAnyValue = rows.some(r =>
        activePeriods.some(p => (r.lines as any)?.[def.id]?.[p.label] !== null && (r.lines as any)?.[def.id]?.[p.label] !== undefined)
      );
      if (hasAnyValue) {
        rowLabels[def.id] = dynamicLabels[def.id] || def.label;
      } else {
        for (const r of rows) {
          delete (r.lines as any)?.[def.id];
        }
      }
    }

    return {
      period: activePeriods.map(p => p.label),
      currentMonthIndex: currentPeriodIndex,
      level: mapProductLevel(level),
      productLevelNum: level,
      rows,
      rowLabels,
    };
  }

  async desegregate(scope?: string, params: { timeGrain?: string; measure?: string; currency?: string; from?: string; to?: string; planningCycle?: string; snapshotId?: string; activity?: string } = {}): Promise<TableResponse> {
    return this.getTable({ productLevel: 5, scope, ...params });
  }
}

export const tableRepository = new TableRepository();
