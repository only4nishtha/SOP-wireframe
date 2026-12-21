import { DemandLayerId } from '../shared/demandLayers';

export type ForecastLineSeriesId =
  | 'af'
  | 'actualsPY1'
  | 'selected'
  | 'selectedNY'
  | 'totalAheadNY'
  | 'priorCycle'
  | 'baseline'
  | 'totalAhead'
  | 'cd'
  | 'actualsPY2';

export type BuildupBarId =
  | 'selected'
  | 'totalAssumptions'
  | 'mixedBrand'
  | 'specialPack';

export type TableLineKey =
  | 'selected'
  | 'activityUplift'
  | 'totalAssumptions'
  | 'totalAhead'
  | 'specialPack'
  | 'mixedBrand'
  | 'af'
  | 'actualsPY1'
  | 'actualsPY2'
  | 'growthCur';

export interface ForecastLineSeriesDef {
  id: ForecastLineSeriesId;
  label: string;
  kind: 'actual' | 'forecast';
  defaultVisible: boolean;
}

export interface BuildupBarDef {
  id: BuildupBarId;
  label: string;
}

export interface TableLineDef {
  id: TableLineKey;
  label: string;
  kind: 'actual' | 'forecast' | 'growth';
}

export const FORECAST_LINE_SERIES_CONFIG: readonly ForecastLineSeriesDef[] = [
  { id: 'af', label: 'Actuals + forecast', kind: 'actual', defaultVisible: true },
  { id: 'actualsPY1', label: 'Actuals, prior year', kind: 'actual', defaultVisible: true },
  { id: 'selected', label: 'Selected forecast', kind: 'forecast', defaultVisible: true },
  { id: 'selectedNY', label: 'Forecast, next year', kind: 'forecast', defaultVisible: true },
  { id: 'totalAheadNY', label: 'Total header forecast, next year', kind: 'forecast', defaultVisible: true },
  { id: 'priorCycle', label: 'Prior cycle forecast', kind: 'forecast', defaultVisible: false },
  { id: 'baseline', label: 'Baseline forecast', kind: 'forecast', defaultVisible: false },
  { id: 'totalAhead', label: 'Total header forecast', kind: 'forecast', defaultVisible: false },
  { id: 'cd', label: 'CD forecast / actuals', kind: 'forecast', defaultVisible: false },
  { id: 'actualsPY2', label: 'Actuals, 2 years prior', kind: 'actual', defaultVisible: false },
];

export const BUILDUP_BAR_CONFIG: readonly BuildupBarDef[] = [
  { id: 'selected', label: 'Selected forecast' },
  { id: 'totalAssumptions', label: 'Total adjustments' },
  { id: 'mixedBrand', label: 'Mixed brand' },
  { id: 'specialPack', label: 'Special pack' },
];

export const DEMAND_LAYER_LABELS: Record<DemandLayerId, string> = {
  ml_baseline: 'ML baseline',
  innovation_repack: 'Innovation & repack',
  new_products: 'New products',
  special_pack: 'Special pack',
  mixed_brand: 'Mixed brand',
  repack: 'Repack',
  gifting: 'Gifting',
  shipper: 'Shipper',
  regular_repack: 'Regular repack',
  other_out_of_scope: 'Other out-of-scope',
  post_processing: 'Post-processing',
  planner_overrides: 'Planner overrides',
  sop_adjustment: 'S&OP adjustment',
  sop_new_product_innovation: 'New product innovation',
  sop_customer_events: 'Customer events',
  sop_price_changes: 'Price changes',
  sop_customer_inventory: 'Customer inventory',
  sop_competition: 'Competition',
  sop_advertising_media: 'Advertising & media',
  sop_weather: 'Weather',
  sop_distribution: 'Distribution',
  sop_promo: 'Promo',
  sop_delist: 'Delist',
};

export const TABLE_LINE_ROWS_CONFIG: readonly TableLineDef[] = [
  { id: 'selected', label: 'Selected forecast', kind: 'forecast' },
  { id: 'activityUplift', label: 'Adjustment uplift', kind: 'forecast' },
  { id: 'totalAssumptions', label: 'Total adjustments', kind: 'forecast' },
  { id: 'totalAhead', label: 'Total header forecast', kind: 'forecast' },
  { id: 'specialPack', label: 'Special pack', kind: 'forecast' },
  { id: 'mixedBrand', label: 'Mixed brand', kind: 'forecast' },
  { id: 'af', label: 'Actuals + forecast', kind: 'actual' },
  { id: 'actualsPY1', label: 'Actuals, prior year', kind: 'actual' },
  { id: 'actualsPY2', label: 'Actuals, 2 years prior', kind: 'actual' },
  { id: 'growthCur', label: 'A+F growth vs prior year', kind: 'growth' },
];

export function resolveDynamicLabels(
  periods: ReadonlyArray<{ label: string; start: string }>,
  grain: string
): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const def of FORECAST_LINE_SERIES_CONFIG) labels[def.id] = def.label;
  for (const def of TABLE_LINE_ROWS_CONFIG) labels[def.id] = def.label;

  if (grain !== 'year' && periods.length > 0) {
    const years = new Set(
      periods.map(p => {
        const m = p.label.match(/(\d{2})$/);
        return m ? 2000 + parseInt(m[1], 10) : parseInt(p.start.slice(0, 4), 10);
      })
    );
    if (years.size >= 1) {
      const minYear = Math.min(...years);
      labels.actualsPY2 = `${minYear - 2} Actuals`;
    }
    if (years.size === 1) {
      const y = Array.from(years)[0];
      labels.af = `${y} Actuals + forecast`;
      labels.actualsPY1 = `${y - 1} Actuals`;
      labels.actualsPY2 = `${y - 2} Actuals`;
      labels.selected = `${y} Selected forecast`;
      labels.selectedNY = `Forecast ${y + 1}`;
      labels.totalAheadNY = `Total header ${y + 1}`;
      labels.priorCycle = `${y} Prior cycle forecast`;
      labels.baseline = `${y} Baseline forecast`;
      labels.totalAhead = `${y} Total header forecast`;
      labels.cd = `${y} CD forecast / actuals`;
      labels.growthCur = `Actuals + forecast ${y} vs ${y - 1} %`;
    }
  }
  return labels;
}

