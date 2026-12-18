import { CurrencyCode, HierarchyNode, PackView, ProductLevelNum, SalesBasis, TimeGrain, Uom } from '../types';
import { formatMeasurePillLabel } from '../components/header/MeasureSelect';
import { normalizeCurrency, normalizeMeasure } from '@shared/measure';
import { CompareState } from '../store/viewStore';
import { LEVEL_MAP } from '../constants/hierarchy';
import { labels } from '../constants/labels';
import { formatAppliedRange } from '../utils/dateRange';

export interface ExportContextBlock {
  productScope: string;
  customerApg: string;
  timeRangeGrain: string;
  measure: string;
  measureSlug: string;
  salesView: string;
  planningCycle: string;
  viewing: string;
  compareAb?: string;
  generatedBy: string;
  generatedOn: string;
  rawCycle: string;
  snapshotLabel?: string;
}

export interface BuildExportContextInput {
  productLevel: ProductLevelNum;
  scope: string[];
  apg: string[];
  measure: Uom;
  currency?: CurrencyCode;
  timeGrain: TimeGrain;
  salesBasis?: SalesBasis;
  packView?: PackView;
  startDate: string;
  endDate: string;
  planningCycle?: string;
  cycleName?: string;
  snapshotLabel?: string;
  snapshotHorizon?: string;
  viewing?: string;
  compare: CompareState;
  compareACycle?: string;
  hierarchyNodes?: HierarchyNode[];
  userName?: string;
  userRole?: string;
  now?: Date;
}

const GRAIN_LABELS: Partial<Record<TimeGrain, string>> = {
  week: 'Week',
  month: 'Month',
  quarter: 'Quarter',
  half: 'Half',
  half_year: 'Half Year',
  year: 'Year',
};

const MEASURE_LABELS: Partial<Record<Uom, string>> = {
  units: 'Units',
  cases: 'Cases',
  tons: 'Tons',
  value: 'Value',
  volume: 'Volume',
  revenue: 'Revenue',
};

export function sanitizeFilePart(raw: string): string {
  return (raw || 'All')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'All';
}

export function formatIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimestamp(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${formatIsoDate(date)} ${hh}:${mm}`;
}

export function buildExportFileName(
  area: string,
  cycle: string,
  ext: string,
  now: Date = new Date(),
  measureSlug?: string
): string {
  const safeArea = sanitizeFilePart(area);
  const safeCycle = sanitizeFilePart(cycle || 'Current');
  const safeMeas = measureSlug ? `_${sanitizeFilePart(measureSlug)}` : '';
  const dateStr = formatIsoDate(now);
  return `DemandPlanner_${safeArea}${safeMeas}_${safeCycle}_${dateStr}.${ext}`;
}

export function buildExportContext(input: BuildExportContextInput): ExportContextBlock {
  const l = labels.exports.context;
  const levelLabel = LEVEL_MAP[input.productLevel]?.label || `Level ${input.productLevel}`;
  let scopeNames: string = l.all;
  if (input.scope.length > 0) {
    const nodeMap = new Map((input.hierarchyNodes || []).map((n) => [n.id, n.name]));
    scopeNames = input.scope.map((id) => nodeMap.get(id) || id).join(', ');
  }

  const productScope = `${levelLabel}: ${scopeNames}`;
  const customerApg = input.apg.length > 0 ? input.apg.join(', ') : l.all;
  const { totalText } = formatAppliedRange(input.startDate, input.endDate, input.timeGrain);
  const grainLabel = GRAIN_LABELS[input.timeGrain] || input.timeGrain;
  const timeRangeGrain = `${totalText} (${grainLabel})`;
  const normMeas = normalizeMeasure(input.measure);
  const normCurr = normalizeCurrency(input.currency);
  const measure = formatMeasurePillLabel(normMeas, normCurr);
  const measureSlug = normMeas === 'value' ? normCurr : (MEASURE_LABELS[normMeas] || normMeas);
  const sv = labels.header.selects.salesViewPopover;
  const salesView = sv.formatValue(
    sv.basisOptions[input.salesBasis ?? 'primary'],
    sv.packsOptions[input.packView ?? 'unexploded']
  );
  const rawCycle = input.snapshotLabel || input.cycleName || input.planningCycle || 'Current';
  const planningCycleDisplay = input.snapshotLabel
    ? input.snapshotHorizon
      ? `${input.snapshotLabel} · ${input.snapshotHorizon}`
      : input.snapshotLabel
    : rawCycle;
  const compareAb =
    input.compare.on && input.compare.b
      ? `${input.compareACycle || rawCycle} vs ${input.compare.b}`
      : undefined;

  const generatedBy = input.userRole
    ? `${input.userName || 'Demand Planner'} (${input.userRole})`
    : input.userName || 'Demand Planner';

  return {
    productScope,
    customerApg,
    timeRangeGrain,
    measure,
    measureSlug,
    salesView,
    planningCycle: planningCycleDisplay,
    viewing: input.viewing || 'Baseline',
    compareAb,
    generatedBy,
    generatedOn: formatTimestamp(input.now),
    rawCycle,
    snapshotLabel: input.snapshotLabel,
  };
}

export function contextToRows(ctx: ExportContextBlock): Array<[string, string]> {
  const l = labels.exports.context;
  const rows: Array<[string, string]> = [
    [l.productScope, ctx.productScope],
    [l.customerApg, ctx.customerApg],
    [l.timeRange, ctx.timeRangeGrain],
    [l.measure, ctx.measure],
    [l.salesView, ctx.salesView],
    [l.planningCycle, ctx.planningCycle],
    [l.viewing, ctx.viewing],
  ];
  if (ctx.compareAb) {
    rows.push([l.compareAb, ctx.compareAb]);
  }
  rows.push([l.generatedBy, ctx.generatedBy]);
  rows.push([l.generatedOn, ctx.generatedOn]);
  return rows;
}

export function formatContextLine(ctx: ExportContextBlock): string {
  const parts = [
    ctx.productScope,
    `APG: ${ctx.customerApg}`,
    ctx.timeRangeGrain,
    ctx.measure,
    ctx.salesView,
    `Cycle: ${ctx.planningCycle}`,
    `Viewing: ${ctx.viewing}`,
  ];
  if (ctx.compareAb) {
    parts.push(`Compare: ${ctx.compareAb}`);
  }
  return parts.join('  |  ');
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDataUrlDownload(dataUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** jsPDF's built-in Helvetica font only supports WinAnsi; replace ₹ so it does not render as a broken glyph. */
export function sanitizePdfText(text: string): string {
  return text.replace(/₹\s*INR/g, 'INR').replace(/₹(?=\d)/g, 'INR ').replace(/₹/g, 'INR');
}
