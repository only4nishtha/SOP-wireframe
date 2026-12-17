import {
  CurrencyCode,
  FilterState,
  HierarchyNode,
  PackView,
  Preset,
  PresetFilters,
  PresetView,
  ProductLevelNum,
  SalesBasis,
  TimeGrain,
  Uom,
} from '../types';
import { CustomerViewOption } from '../store/viewStore';
import { allowedLevels } from './allowedLevels';
import { DEFAULT_CURRENCY } from '@shared/measure';

const GRAIN_LABELS: Record<string, string> = {
  year: 'Year',
  half: 'Half',
  half_year: 'Half',
  quarter: 'Quarter',
  month: 'Month',
  week: 'Week',
};

export const PRESET_MAX_NAME_LENGTH = 40;

export interface SerializePresetInput {
  scope: string[];
  apg: string[];
  planningCycle: string;
  activity: string;
  timeRange: [number, number];
  startDate: string;
  endDate: string;
  productLevel: ProductLevelNum;
  timeGrain: TimeGrain;
  measure: Uom;
  currency?: CurrencyCode;
  customerView: CustomerViewOption;
  salesBasis?: SalesBasis;
  packView?: PackView;
  includeView: boolean;
  includeTimeRange: boolean;
}

export function serializePresetData(input: SerializePresetInput): {
  filters: PresetFilters;
  view: PresetView | null;
} {
  const filters: PresetFilters = {
    scope: [...input.scope],
    apg: [...input.apg],
    planningCycle: input.planningCycle || 'Current cycle',
    activity: input.activity || 'Demand driver',
    timeRange: input.includeTimeRange
      ? {
        timeRange: [input.timeRange[0], input.timeRange[1]],
        startDate: input.startDate,
        endDate: input.endDate,
      }
      : null,
  };

  const view: PresetView | null = input.includeView
    ? {
      productLevel: input.productLevel,
      timeGrain: input.timeGrain,
      measure: input.measure,
      ...(input.measure === 'value' || input.currency ? { currency: input.currency ?? DEFAULT_CURRENCY } : {}),
      customerView: input.customerView,
      salesBasis: input.salesBasis ?? 'primary',
      packView: input.packView ?? 'unexploded',
    }
    : null;

  return { filters, view };
}

export function suggestPresetName(params: {
  scope: string[];
  apg: string[];
  planningCycle?: string;
  timeGrain: TimeGrain;
  hierarchyNodes: HierarchyNode[];
}): string {
  const parts: string[] = [];
  const nodeMap = new Map(params.hierarchyNodes.map((n) => [n.id, n.name]));

  if (params.scope.length === 1) {
    parts.push(nodeMap.get(params.scope[0]) || params.scope[0]);
  } else if (params.scope.length > 1) {
    const first = nodeMap.get(params.scope[0]) || params.scope[0];
    parts.push(`${first} +${params.scope.length - 1}`);
  } else if (params.apg.length === 1) {
    parts.push(params.apg[0]);
  } else if (params.apg.length > 1 && params.apg.length < 4) {
    parts.push(`${params.apg.length} APGs`);
  } else if (params.planningCycle && params.planningCycle !== 'Current cycle') {
    parts.push(params.planningCycle);
  } else {
    parts.push('All data');
  }

  const grainLabel = GRAIN_LABELS[params.timeGrain] || params.timeGrain;
  parts.push(grainLabel);

  const combined = parts.join(' · ');
  return combined.length > PRESET_MAX_NAME_LENGTH
    ? combined.slice(0, PRESET_MAX_NAME_LENGTH).trim()
    : combined;
}

export function resolvePresetScope(
  scope: string[],
  hierarchyNodes: HierarchyNode[]
): { validScope: string[]; missingCount: number } {
  if (!scope || scope.length === 0) {
    return { validScope: [], missingCount: 0 };
  }
  if (!hierarchyNodes || hierarchyNodes.length === 0) {
    return { validScope: [...scope], missingCount: 0 };
  }
  const existingIds = new Set(hierarchyNodes.map((n) => n.id));
  const validScope = scope.filter((id) => existingIds.has(id));
  return {
    validScope,
    missingCount: scope.length - validScope.length,
  };
}

function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  for (const item of b) {
    if (!setA.has(item)) return false;
  }
  return true;
}

export interface CurrentFilterAndViewState {
  scope: string[];
  apg: string[];
  appliedFilters: Pick<
    FilterState,
    'planningCycle' | 'activity' | 'timeRange' | 'startDate' | 'endDate'
  >;
  productLevel: ProductLevelNum;
  timeGrain: TimeGrain;
  measure: Uom;
  currency?: CurrencyCode;
  customerView: CustomerViewOption;
  salesBasis?: SalesBasis;
  packView?: PackView;
  promo?: import('@shared/demandLayers').PromoFilter;
  abcd?: import('@shared/demandLayers').AbcdFilter;
  layerScope?: import('@shared/demandLayers').ScopeFilter;
}

export function isPresetModified(
  preset: Preset | null | undefined,
  current: CurrentFilterAndViewState
): boolean {
  if (!preset) return false;

  if (!sameStringSet(preset.filters.scope || [], current.scope || [])) {
    return true;
  }
  if (!sameStringSet(preset.filters.apg || [], current.apg || [])) {
    return true;
  }
  const presetCycle = preset.filters.planningCycle || 'Current cycle';
  const currentCycle = current.appliedFilters.planningCycle || 'Current cycle';
  if (presetCycle !== currentCycle) {
    return true;
  }
  const presetActivity = preset.filters.activity || 'Demand driver';
  const currentActivity = current.appliedFilters.activity || 'Demand driver';
  if (presetActivity !== currentActivity) {
    return true;
  }
  if (current.promo !== undefined && (preset.filters.promo ?? 'all') !== current.promo) {
    return true;
  }
  if (current.abcd !== undefined && (preset.filters.abcd ?? 'all') !== current.abcd) {
    return true;
  }
  if (current.layerScope !== undefined && (preset.filters.layerScope ?? 'all') !== current.layerScope) {
    return true;
  }

  if (preset.filters.timeRange !== null) {
    const tr = preset.filters.timeRange;
    if (
      tr.startDate !== current.appliedFilters.startDate ||
      tr.endDate !== current.appliedFilters.endDate ||
      tr.timeRange[0] !== current.appliedFilters.timeRange[0] ||
      tr.timeRange[1] !== current.appliedFilters.timeRange[1]
    ) {
      return true;
    }
  }

  if (preset.view !== null) {
    if (
      preset.view.productLevel !== current.productLevel ||
      preset.view.timeGrain !== current.timeGrain ||
      preset.view.measure !== current.measure ||
      ((preset.view.measure === 'value' || current.measure === 'value') &&
        (preset.view.currency ?? DEFAULT_CURRENCY) !== (current.currency ?? DEFAULT_CURRENCY)) ||
      preset.view.customerView !== current.customerView ||
      (current.salesBasis !== undefined &&
        (preset.view.salesBasis ?? 'primary') !== current.salesBasis) ||
      (current.packView !== undefined &&
        (preset.view.packView ?? 'unexploded') !== current.packView)
    ) {
      return true;
    }
  }

  return false;
}

export function computeTargetProductLevel(
  desiredLevel: ProductLevelNum,
  scope: string[],
  hierarchyNodes: HierarchyNode[]
): ProductLevelNum {
  if (!hierarchyNodes || hierarchyNodes.length === 0) return desiredLevel;
  const allowed = allowedLevels(scope, hierarchyNodes);
  if (allowed.length > 0 && !allowed.includes(desiredLevel)) {
    return allowed[0];
  }
  return desiredLevel;
}
