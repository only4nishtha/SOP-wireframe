import { aggregate, getPeriodsForGrain, normalizeGrain } from '../utils/aggregate';
import masterData from '../data/masterData.json';
import { TableResponse, PlanningTableRow, DraftEditOverlay } from '../types';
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
    from?: string;
    to?: string;
    planningCycle?: string;
    compareTo?: string;
    activity?: string;
    scenarioId?: string;
    itemIds?: string[];
    userId?: string;
    edits?: DraftEditOverlay[] | Record<string, DraftEditOverlay>;
    filters?: any;
  }): Promise<TableResponse> {
    if (params.compareTo) {
      const cycleA = params.planningCycle || 'Current cycle';
      const cycleB = params.compareTo;
      const [tableA, tableB] = await Promise.all([
        this.getTable({ ...params, compareTo: undefined, planningCycle: cycleA }),
        this.getTable({ ...params, compareTo: undefined, planningCycle: cycleB }),
      ]);

      const bMap = new Map(tableB.rows.map(r => [r.id, r]));

      tableA.rows.forEach(r => {
        const matchingB = bMap.get(r.id);
        if (matchingB) {
          r.definitionsB = matchingB.definitions;
          r.pastActualsB = matchingB.pastActuals;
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
      params.to
    );

    const groups = aggregate({
      scope: params.scope,
      apg: params.apg,
      level,
      timeGrain: params.timeGrain,
      measure: params.measure,
      from: params.from,
      to: params.to,
      planningCycle: params.planningCycle,
      activity: params.activity,
      userId: params.userId,
      scenarioId: params.scenarioId,
      itemIds: params.itemIds,
      edits: params.edits,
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
        growthPY: g.periodGrowthPY,
      };
      const lines = {} as NonNullable<PlanningTableRow['lines']>;
      for (const def of TABLE_LINE_ROWS_CONFIG) {
        (lines as any)[def.id] = {};
      }

      activePeriods.forEach((p, pIdx) => {
        if (pIdx < currentPeriodIndex) {
          pastActuals[p.label] = g.periodActuals[p.label] || 0;
        } else {
          actualFcst[p.label] = g.periodSelectedForecast[p.label] || 0;
          opportunity[p.label] = g.periodOpportunity[p.label] || 0;
          risk[p.label] = g.periodRisk[p.label] || 0;
        }
        for (const def of TABLE_LINE_ROWS_CONFIG) {
          const val = groupLineSource[def.id][p.label];
          (lines as any)[def.id][p.label] = val !== undefined ? val : (def.kind === 'growth' || def.id === 'actualsPY1' || def.id === 'actualsPY2' ? null : 0);
        }
      });

      const sample = g.items[0] as any;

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
        price: sample?.price || 100,
        pastActuals,
        definitions: { opportunity, actualFcst, risk },
        lines,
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

  async desegregate(scope?: string, params: { timeGrain?: string; measure?: string; from?: string; to?: string; planningCycle?: string; activity?: string } = {}): Promise<TableResponse> {
    return this.getTable({ productLevel: 5, scope, ...params });
  }
}

export const tableRepository = new TableRepository();
