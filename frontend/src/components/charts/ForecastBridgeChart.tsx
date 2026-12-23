import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  LabelList,
  Customized,
} from 'recharts';
import { ChevronDown, ChevronRight, Info } from 'lucide-react';
import { DemandLayerId } from '@shared/demandLayers';
import {
  ForecastBridgeDriverItem,
  ForecastBridgePeriodData,
  ForecastBridgePeriodKey,
  ForecastBridgeStep,
  ForecastBridgeView,
} from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { formatMeasureAxisUnit } from '../header/MeasureSelect';
import { labels } from '../../constants/labels';
import { LAYER_COLORS } from '../../constants/demandLayerColors';
import { ChartEmptyState } from './ChartEmptyState';
import { useViewStore } from '../../store/viewStore';
import { CompactLegendRow, CompactLegendItem } from './CompactLegendRow';
import {
  computeDashboardXAxisLayout,
  computeFullscreenBarXAxisLayout,
  XAxisLayout,
} from '../../utils/xAxisLabels';

const COLORS = {
  reference: 'var(--color-chart-muted-accent)',
  baseline: LAYER_COLORS.ml_baseline,
  increase: 'var(--color-wf-increase)',
  decrease: 'var(--color-negative)',
  final: 'var(--color-wf-final)',
  draft: 'var(--color-chart-draft)',
  grid: 'var(--color-chart-grid)',
  axis: 'var(--color-text-secondary)',
};

function formatDriverValue(value: number, measure?: string, currency?: string): string {
  const abs = Math.abs(value);
  const decimals = abs >= 1_000_000 ? 2 : abs >= 1_000 ? 1 : 0;
  return formatCompactNumber(value, {
    isNeutral: true,
    withSign: false,
    decimals,
    measure,
    currency,
  });
}

const MAX_ITEMS = 8;

// ── Header controls (Period: FY | YTD | YTG, View: Bridge | Drivers, Info) ─

export const ForecastBridgeHeaderControls: React.FC<{
  period: ForecastBridgePeriodKey;
  onChangePeriod: (p: ForecastBridgePeriodKey) => void;
  view: ForecastBridgeView;
  onChangeView: (v: ForecastBridgeView) => void;
}> = ({ period, onChangePeriod, view, onChangeView }) => {
  const cl = labels.charts;
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div
        role="group"
        aria-label={cl.bridgePeriodAria}
        className="inline-flex items-center rounded-card border border-border bg-primary-50/40 p-0.5 text-[11px]"
      >
        <span className="px-1.5 text-text-secondary font-medium select-none">
          {cl.bridgePeriodLabel}
        </span>
        {(['fy', 'ytd', 'ytg'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onChangePeriod(p)}
            className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
              period === p
                ? 'bg-surface text-primary-700 shadow-sm border border-border/60'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {cl.bridgePeriods[p]}
          </button>
        ))}
      </div>

      <div
        role="group"
        aria-label={cl.bridgeViewAria}
        className="inline-flex items-center rounded-card border border-border bg-primary-50/40 p-0.5 text-[11px]"
      >
        <span className="px-1.5 text-text-secondary font-medium select-none">
          {cl.bridgeViewLabel}
        </span>
        {(['bridge', 'drivers'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onChangeView(v)}
            className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
              view === v
                ? 'bg-surface text-primary-700 shadow-sm border border-border/60'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {cl.bridgeViews[v]}
          </button>
        ))}
      </div>

      <div className="relative">
        <button
          type="button"
          aria-label={cl.bridgeInfoAria}
          title={cl.bridgeInfoText}
          onClick={() => setInfoOpen((o) => !o)}
          onBlur={() => setTimeout(() => setInfoOpen(false), 150)}
          className="w-6 h-6 flex items-center justify-center rounded-card text-text-secondary hover:text-primary-700 hover:bg-primary-50 transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
        {infoOpen && (
          <div className="absolute right-0 top-7 z-30 w-72 rounded-card border border-border bg-surface p-2.5 text-[11px] leading-relaxed text-text-secondary shadow-lg">
            {cl.bridgeInfoText}
          </div>
        )}
      </div>
    </div>
  );
};

// ── Bridge view helpers ──────────────────────────────────────────────────

const CustomBridgeXAxisTick = (props: any) => {
  const { x, y, payload, layout, compact } = props as {
    x: number;
    y: number;
    payload?: { value?: string };
    layout: XAxisLayout;
    compact?: boolean;
  };
  const fullText = String(payload?.value || '');
  const lines = layout.wrappedMap.get(fullText) ?? [fullText];

  return (
    <g transform={`translate(${x},${y})`}>
      <title>{fullText}</title>
      <text
        x={0}
        y={0}
        textAnchor="middle"
        fill={COLORS.axis}
        fontSize={11}
        fontWeight={500}
      >
        {lines.map((line, idx) => (
          <tspan key={idx} x={0} dy={idx === 0 ? (compact ? 10 : 11) : compact ? 12 : 13}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
};

const CustomHorizontalYAxisTick = (props: any) => {
  const { x, y, payload } = props as {
    x: number;
    y: number;
    payload?: { value?: string };
  };
  const text = String(payload?.value || '');
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= 16) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);

  return (
    <g transform={`translate(${x},${y})`}>
      <title>{text}</title>
      <text
        x={-4}
        y={0}
        textAnchor="end"
        fill={COLORS.axis}
        fontSize={10.5}
        fontWeight={500}
      >
        {lines.map((line, idx) => (
          <tspan
            key={idx}
            x={-4}
            dy={idx === 0 ? (lines.length > 1 ? -3 : 3) : 11}
          >
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
};

/** Simple bar shape that ensures non-zero thin steps remain at least 2px visible. */
const BridgeBarShape = (props: any) => {
  const { x, y, width, height, fill, payload, isHorizontal } = props;
  if (x === undefined || y === undefined) return null;
  const hasValue = payload && payload.rawDelta !== 0;

  if (isHorizontal) {
    const w = hasValue ? Math.max(width || 0, 2) : width || 0;
    if (!w || w <= 0 || !height || height <= 0) return null;
    return <rect x={x} y={y} width={w} height={height} fill={fill} rx={2} ry={2} />;
  }

  const h = hasValue ? Math.max(height || 0, 2) : height || 0;
  if (!width || width <= 0 || !h || h <= 0) return null;
  const adjustedY = h > (height || 0) ? y - (h - (height || 0)) : y;
  return <rect x={x} y={adjustedY} width={width} height={h} fill={fill} rx={2} ry={2} />;
};

/** Draws a dashed separator between Last year actuals (bar 0) and ML baseline (bar 1). */
const BridgeSeparator = (props: any) => {
  const { formattedGraphicalItems, offset, isHorizontal } = props;
  if (!formattedGraphicalItems || !offset) return null;
  const heightBar = formattedGraphicalItems.find(
    (item: any) => item?.props?.dataKey === 'height'
  );
  const bars = heightBar?.props?.data;
  if (!Array.isArray(bars) || bars.length < 2) return null;
  const b0 = bars[0];
  const b1 = bars[1];
  if (!b0 || !b1) return null;

  if (isHorizontal) {
    const sepY = (b0.y + b0.height + b1.y) / 2;
    return (
      <line
        x1={offset.left}
        x2={offset.left + offset.width}
        y1={sepY}
        y2={sepY}
        stroke="var(--color-border)"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
    );
  }

  const sepX = (b0.x + b0.width + b1.x) / 2;
  return (
    <line
      x1={sepX}
      x2={sepX}
      y1={offset.top}
      y2={offset.top + offset.height}
      stroke="var(--color-border)"
      strokeWidth={1.5}
      strokeDasharray="4 3"
    />
  );
};

function capBridgeSteps(steps: ForecastBridgeStep[]): ForecastBridgeStep[] {
  if (steps.length <= 2) return steps;
  const first = steps[0];
  const last = steps[steps.length - 1];
  const middle = steps.slice(1, -1);
  if (middle.length <= MAX_ITEMS) return steps;

  const ranked = middle
    .map((s, idx) => ({ s, idx, abs: Math.abs(s.value) }))
    .sort((a, b) => b.abs - a.abs || a.idx - b.idx);
  const keepIdx = new Set(ranked.slice(0, MAX_ITEMS - 1).map((r) => r.idx));
  const kept = middle.filter((_, idx) => keepIdx.has(idx));
  const rest = middle.filter((_, idx) => !keepIdx.has(idx));
  const otherVal = rest.reduce((sum, s) => sum + s.value, 0);
  const otherLast = rest.reduce((sum, s) => sum + (s.lastYearValue ?? 0), 0);
  const otherThis = rest.reduce((sum, s) => sum + (s.thisYearValue ?? 0), 0);

  return [
    first,
    ...kept,
    {
      name: labels.charts.bridgeOther,
      value: otherVal,
      type: otherVal >= 0 ? 'increase' : 'decrease',
      lastYearValue: otherLast,
      thisYearValue: otherThis,
    },
    last,
  ];
}

// ── Drivers view ─────────────────────────────────────────────────────────

interface VisibleDriverRow {
  key: string;
  id: DemandLayerId | 'other';
  label: string;
  indentLevel: 1 | 2 | 3;
  value: number;
  sharePct: number;
  isSigned: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  color: string;
  parentLabel?: string;
}

function buildVisibleDriverRows(
  drivers: ForecastBridgeDriverItem[],
  expandedIds: Set<DemandLayerId>,
  thisYearTotal: number
): VisibleDriverRow[] {
  const byId = new Map(drivers.map((d) => [d.id, d]));
  const rows: VisibleDriverRow[] = [];

  const appendChildren = (parent: ForecastBridgeDriverItem) => {
    if (!parent.children || parent.children.length === 0) return;
    const childItems = parent.children
      .map((cid) => byId.get(cid))
      .filter((c): c is ForecastBridgeDriverItem => Boolean(c));

    let displayItems: Array<ForecastBridgeDriverItem | { isOther: true; value: number; sharePct: number }> = childItems;
    if (childItems.length > MAX_ITEMS) {
      const ranked = childItems
        .map((c, idx) => ({ c, idx, abs: Math.abs(c.value) }))
        .sort((a, b) => b.abs - a.abs || a.idx - b.idx);
      const keepIds = new Set(ranked.slice(0, MAX_ITEMS - 1).map((r) => r.c.id));
      const kept = childItems.filter((c) => keepIds.has(c.id));
      const rest = childItems.filter((c) => !keepIds.has(c.id));
      const otherVal = rest.reduce((s, c) => s + c.value, 0);
      const otherShare = thisYearTotal !== 0 ? +((otherVal / thisYearTotal) * 100).toFixed(1) : 0;
      displayItems = [...kept, { isOther: true, value: otherVal, sharePct: otherShare }];
    }

    for (const item of displayItems) {
      if ('isOther' in item) {
        rows.push({
          key: `${parent.id}::other`,
          id: 'other',
          label: labels.charts.bridgeOther,
          indentLevel: (parent.level + 1) as 2 | 3,
          value: item.value,
          sharePct: item.sharePct,
          isSigned: parent.isSigned,
          hasChildren: false,
          isExpanded: false,
          color: LAYER_COLORS.other,
          parentLabel: parent.label,
        });
      } else {
        const hasChildren = Boolean(item.children && item.children.length > 0);
        const isExpanded = expandedIds.has(item.id);
        rows.push({
          key: item.id,
          id: item.id,
          label: labels.demandLayers.layers[item.id] ?? item.label,
          indentLevel: item.level,
          value: item.value,
          sharePct: item.sharePct,
          isSigned: item.isSigned,
          hasChildren,
          isExpanded,
          color: LAYER_COLORS[item.id] ?? LAYER_COLORS.other,
          parentLabel: parent.label,
        });
        if (hasChildren && isExpanded) {
          appendChildren(item);
        }
      }
    }
  };

  for (const d of drivers) {
    if (d.level !== 1) continue;
    const hasChildren = Boolean(d.children && d.children.length > 0);
    const isExpanded = expandedIds.has(d.id);
    rows.push({
      key: d.id,
      id: d.id,
      label: labels.demandLayers.layers[d.id] ?? d.label,
      indentLevel: 1,
      value: d.value,
      sharePct: d.sharePct,
      isSigned: d.isSigned,
      hasChildren,
      isExpanded,
      color: LAYER_COLORS[d.id] ?? LAYER_COLORS.other,
    });
    if (hasChildren && isExpanded) {
      appendChildren(d);
    }
  }

  return rows;
}

const DriversView: React.FC<{
  data: ForecastBridgePeriodData;
  isFullscreen: boolean;
}> = ({ data, isFullscreen }) => {
  const { measure, currency } = useViewStore();
  const [expandedIds, setExpandedIds] = useState<Set<DemandLayerId>>(() => new Set());
  const [hoveredRow, setHoveredRow] = useState<VisibleDriverRow | null>(null);

  const toggleExpand = (id: DemandLayerId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rows = useMemo(
    () => buildVisibleDriverRows(data.drivers, expandedIds, data.thisYearTotal),
    [data.drivers, expandedIds, data.thisYearTotal]
  );

  const minVal = Math.min(0, ...rows.map((r) => r.value));
  const maxVal = Math.max(0, ...rows.map((r) => r.value));
  const span = maxVal - minVal || 1;
  const zeroPct = (-minVal / span) * 100;

  return (
    <div className="w-full h-full flex flex-col min-h-0 relative">
      <div className="flex-1 overflow-y-auto overflow-x-hidden pr-1 space-y-1">
        {rows.map((row) => {
          const isNeg = row.value < 0;
          const barWidthPct = (Math.abs(row.value) / span) * 100;
          const barLeftPct = isNeg ? Math.max(0, zeroPct - barWidthPct) : zeroPct;
          const indentPx = row.indentLevel === 1 ? 0 : row.indentLevel === 2 ? 14 : 28;
          const valFormatted = formatDriverValue(row.value, measure, currency);
          const shareFormatted = `${row.sharePct.toFixed(1)}%`;

          return (
            <div
              key={row.key}
              onMouseEnter={() => setHoveredRow(row)}
              onMouseLeave={() => setHoveredRow((cur) => (cur?.key === row.key ? null : cur))}
              className={`group flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 rounded px-1.5 py-1 hover:bg-primary-50/50 transition-colors ${
                row.indentLevel === 1 ? 'text-xs' : 'text-[11px]'
              }`}
            >
              {/* Label + expand chevron */}
              <div
                className="flex items-center gap-1 min-w-0 sm:w-[40%] sm:shrink-0"
                style={{ paddingLeft: `${indentPx}px` }}
              >
                {row.hasChildren && row.id !== 'other' ? (
                  <button
                    type="button"
                    onClick={() => toggleExpand(row.id as DemandLayerId)}
                    aria-label={
                      row.isExpanded
                        ? labels.demandLayers.collapseRow(row.label)
                        : labels.demandLayers.expandRow(row.label)
                    }
                    className="w-4 h-4 flex items-center justify-center rounded text-text-secondary hover:text-primary-700 hover:bg-primary-100/60 shrink-0 cursor-pointer"
                  >
                    {row.isExpanded ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                  </button>
                ) : (
                  <span className="w-4 shrink-0" />
                )}
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: row.color }}
                />
                <span
                  className={`leading-tight break-words ${
                    row.indentLevel === 1
                      ? 'font-medium text-text-primary'
                      : 'text-text-secondary'
                  }`}
                >
                  {row.label}
                </span>
              </div>

              {/* Horizontal bar + value + share % */}
              <div className="flex items-center gap-2 flex-1 min-w-0 pl-5 sm:pl-0">
                <div className="relative flex-1 h-4 bg-primary-50/40 rounded-sm overflow-hidden">
                  {/* Zero axis line */}
                  <div
                    className="absolute top-0 bottom-0 w-px bg-border z-10"
                    style={{ left: `${zeroPct}%` }}
                  />
                  <div
                    className="absolute top-0.5 bottom-0.5 rounded-[2px] transition-all duration-150"
                    style={{
                      left: `${barLeftPct}%`,
                      width: `${Math.max(barWidthPct, row.value !== 0 ? 1.5 : 0)}%`,
                      backgroundColor: row.color,
                      opacity: row.indentLevel === 1 ? 0.92 : 0.82,
                    }}
                  />
                </div>
                <div className="flex items-center justify-end gap-1.5 shrink-0 tabular-nums w-[108px] sm:w-[120px]">
                  <span
                    className={`font-semibold ${
                      isNeg ? 'text-negative' : 'text-text-primary'
                    }`}
                  >
                    {valFormatted}
                  </span>
                  <span className="text-[10.5px] text-text-secondary w-[42px] text-right">
                    {shareFormatted}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Hover tooltip */}
      {hoveredRow && (
        <div
          className={`pointer-events-none absolute right-2 ${
            isFullscreen ? 'top-2' : 'top-1'
          } z-20 bg-surface border border-border px-2.5 py-1.5 text-[11px] shadow-md rounded-card space-y-0.5 min-w-[180px]`}
        >
          <div className="font-semibold text-text-primary flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-[2px] shrink-0"
              style={{ backgroundColor: hoveredRow.color }}
            />
            <span>{hoveredRow.label}</span>
          </div>
          {hoveredRow.parentLabel && (
            <div className="text-[10px] text-text-secondary">{hoveredRow.parentLabel}</div>
          )}
          <div className="flex justify-between gap-4 pt-0.5">
            <span className="text-text-secondary">{labels.charts.bridgeThisYearCol}</span>
            <span className={`font-semibold tabular-nums ${hoveredRow.value < 0 ? 'text-negative' : 'text-text-primary'}`}>
              {formatDriverValue(hoveredRow.value, measure, currency)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-text-secondary">{labels.charts.bridgeShareCol}</span>
            <span className="font-semibold tabular-nums text-text-primary">
              {hoveredRow.sharePct.toFixed(1)}%
            </span>
          </div>
        </div>
      )}

      {/* Closing total footer */}
      <div className="shrink-0 mt-1 pt-1.5 border-t border-border flex items-center justify-between px-1.5 text-xs font-semibold text-text-primary">
        <span>{labels.charts.bridgeThisYearForecast}</span>
        <div className="flex items-center gap-1.5 tabular-nums">
          <span className={data.thisYearTotal < 0 ? 'text-negative' : ''}>
            {formatDriverValue(data.thisYearTotal, measure, currency)}
          </span>
          <span className="text-[10.5px] font-medium text-text-secondary w-[42px] text-right">
            100.0%
          </span>
        </div>
      </div>
    </div>
  );
};

// ── Main ForecastBridgeChart ─────────────────────────────────────────────

interface ForecastBridgeChartProps {
  data?: ForecastBridgePeriodData;
  view: ForecastBridgeView;
  isLoading?: boolean;
  isError?: boolean;
  statusCode?: number;
  onRetry?: () => void;
  isFullscreen?: boolean;
}

export const ForecastBridgeChart: React.FC<ForecastBridgeChartProps> = ({
  data,
  view,
  isLoading = false,
  isError = false,
  statusCode,
  onRetry,
  isFullscreen = false,
}) => {
  const cl = labels.charts;
  const { measure, currency } = useViewStore();
  const measureLabel = formatMeasureAxisUnit(measure, currency);
  const plotContainerRef = useRef<HTMLDivElement>(null);
  const [plotSize, setPlotSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = plotContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setPlotSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view, data?.hasPeriods]);

  if (isLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-primary-50 animate-pulse rounded-card">
        <span className="text-xs text-text-secondary">{cl.loading}</span>
      </div>
    );
  }

  if (isError) {
    return <ChartEmptyState isError statusCode={statusCode} onRetry={onRetry} />;
  }

  if (!data || !data.hasPeriods || data.steps.length === 0) {
    return <ChartEmptyState>{cl.bridgeEmptyForPeriod}</ChartEmptyState>;
  }

  if (view === 'drivers') {
    return <DriversView data={data} isFullscreen={isFullscreen} />;
  }

  // Bridge view
  const cappedSteps = capBridgeSteps(data.steps);
  const forecastYear = data.forecastYear ?? 2026;
  const thisYearTotal = data.thisYearTotal;
  const lastYearActuals = data.lastYearActuals;
  const diffVsLy = thisYearTotal - lastYearActuals;
  const pctVsLy =
    lastYearActuals !== 0 ? (diffVsLy / Math.abs(lastYearActuals)) * 100 : null;

  let cur = 0;
  const processedData = cappedSteps.map((step, idx) => {
    const isReference = Boolean(step.isReference || idx === 0);
    const isBaseline = !isReference && step.layerId === 'ml_baseline';
    const isClosing = idx === cappedSteps.length - 1;
    const isStep = !isReference && !isBaseline && !isClosing;

    let base = 0;
    let height = Math.abs(step.value);

    if (isReference || isClosing) {
      base = 0;
      height = Math.max(0, step.value);
    } else if (isBaseline) {
      base = 0;
      height = Math.max(0, step.value);
      cur = step.value;
    } else if (step.value < 0) {
      cur += step.value;
      base = Math.max(0, cur);
      height = Math.abs(step.value);
    } else {
      base = Math.max(0, cur);
      height = step.value;
      cur += step.value;
    }

    const displayName = isReference
      ? cl.bridgeLastYearActuals
      : isClosing
        ? cl.bridgeTotalHeaderForecastYear(forecastYear)
        : step.isDraft
          ? cl.draftStep
          : step.layerId
            ? labels.demandLayers.layers[step.layerId] ?? step.name
            : step.name;

    let color = COLORS.reference;
    if (isClosing) color = COLORS.final;
    else if (isBaseline) color = COLORS.baseline;
    else if (step.isDraft) color = COLORS.draft;
    else if (isStep && step.value < 0) color = COLORS.decrease;
    else if (step.layerId) color = LAYER_COLORS[step.layerId] ?? COLORS.increase;
    else if (isStep) color = COLORS.increase;

    const sharePct = isReference
      ? null
      : isClosing
        ? 100
        : thisYearTotal !== 0
          ? (step.value / thisYearTotal) * 100
          : 0;

    const labelLine1 = isStep
      ? formatCompactNumber(step.value, { withSign: true, measure, currency })
      : formatCompactNumber(step.value, { isNeutral: true, measure, currency });

    let labelLine2 = '';
    if (isClosing) {
      const diffStr = formatCompactNumber(diffVsLy, { withSign: true, measure, currency });
      labelLine2 =
        pctVsLy !== null
          ? `${diffStr} (${pctVsLy >= 0 ? '+' : ''}${pctVsLy.toFixed(1)}%)`
          : diffStr;
    } else if (sharePct !== null) {
      labelLine2 = `${sharePct.toFixed(1)}%`;
    }

    return {
      name: displayName,
      base,
      height,
      rawDelta: step.value,
      totalValue: step.value,
      type: step.type,
      color,
      isReference,
      isBaseline,
      isClosing,
      isStep,
      isTotal: isReference || isBaseline || isClosing,
      sharePct,
      labelLine1,
      labelLine2,
      layerId: step.layerId,
      topDrivers: step.topDrivers,
    };
  });

  const hasDraftStep = cappedSteps.some((s) => s.isDraft);
  const compactLegendItems: CompactLegendItem[] = [
    { id: 'lastYear', label: cl.bridgeLastYearActuals, color: COLORS.reference, kind: 'square' },
    { id: 'mlBaseline', label: labels.demandLayers.layers.ml_baseline, color: COLORS.baseline, kind: 'square' },
    { id: 'decrease', label: 'Decrease', color: COLORS.decrease, kind: 'square' },
    ...(hasDraftStep
      ? [{ id: 'draft', label: cl.draftStep, color: COLORS.draft, kind: 'square' as const }]
      : []),
    { id: 'thisYear', label: cl.bridgeTotalHeaderForecastYear(forecastYear), color: COLORS.final, kind: 'square' },
  ];

  const isHorizontal = plotSize.width > 0 && plotSize.width < 460;
  const stepNames = processedData.map((d) => d.name);
  const xAxisLayout = isFullscreen
    ? computeFullscreenBarXAxisLayout(stepNames, plotSize.width, 80)
    : computeDashboardXAxisLayout(stepNames, plotSize.width, plotSize.height, 64);

  return (
    <div className="w-full h-full flex flex-col relative min-h-0">
      {!isFullscreen && <CompactLegendRow items={compactLegendItems} />}
      <div
        ref={plotContainerRef}
        className="flex-1 w-full min-h-0 overflow-x-auto overflow-y-hidden"
      >
        <div
          style={{
            minWidth: '100%',
            width: !isHorizontal && xAxisLayout.needsScroll ? `${xAxisLayout.minPlotWidth}px` : '100%',
            height: '100%',
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout={isHorizontal ? 'vertical' : 'horizontal'}
              data={processedData}
              margin={
                isHorizontal
                  ? { top: 8, right: 96, left: 4, bottom: 4 }
                  : isFullscreen
                    ? { top: 38, right: 28, left: 0, bottom: xAxisLayout.bottomMargin }
                    : { top: 34, right: 28, left: 0, bottom: xAxisLayout.bottomMargin }
              }
              barSize={isHorizontal ? 20 : 48}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={COLORS.grid}
                vertical={isHorizontal}
                horizontal={!isHorizontal}
              />
              {isHorizontal ? (
                <>
                  <XAxis
                    type="number"
                    domain={[0, (dataMax: number) => (dataMax > 0 ? Math.ceil(dataMax * 1.12) : 100)]}
                    tick={{ fontSize: 10.5, fill: COLORS.axis }}
                    tickLine={false}
                    axisLine={{ stroke: COLORS.grid }}
                    tickFormatter={(val) =>
                      formatCompactNumber(val, { isNeutral: true, measure, currency })
                    }
                    name={measureLabel}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    interval={0}
                    tick={<CustomHorizontalYAxisTick />}
                    tickLine={false}
                    axisLine={{ stroke: COLORS.grid }}
                  />
                </>
              ) : (
                <>
                  <XAxis
                    dataKey="name"
                    interval={0}
                    height={xAxisLayout.xAxisHeight}
                    tick={<CustomBridgeXAxisTick layout={xAxisLayout} compact={!isFullscreen} />}
                    tickLine={false}
                    axisLine={{ stroke: COLORS.grid }}
                  />
                  <YAxis
                    domain={[0, (dataMax: number) => (dataMax > 0 ? Math.ceil(dataMax * 1.12) : 100)]}
                    tick={{ fontSize: 12, fill: COLORS.axis }}
                    tickLine={false}
                    axisLine={{ stroke: COLORS.grid }}
                    tickFormatter={(val) =>
                      formatCompactNumber(val, { isNeutral: true, measure, currency })
                    }
                    name={measureLabel}
                  />
                </>
              )}

              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const item = payload[0].payload;
                  const formattedMain = item.labelLine1;
                  const drivers = item.topDrivers || [];

                  return (
                    <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1.5 z-50 min-w-[215px]">
                      <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span>{item.name}</span>
                        </span>
                        <span
                          className={`font-bold tabular-nums ${
                            item.isTotal
                              ? 'text-text-primary'
                              : item.rawDelta >= 0
                                ? 'text-positive'
                                : 'text-negative'
                          }`}
                        >
                          {formattedMain}
                        </span>
                      </div>

                      {item.sharePct !== null && (
                        <div className="flex justify-between gap-3 text-[11px]">
                          <span className="text-text-secondary">{cl.bridgeShareCol}</span>
                          <span className="font-medium tabular-nums text-text-primary">
                            {item.sharePct.toFixed(1)}%
                          </span>
                        </div>
                      )}

                      {item.isClosing && (
                        <div className="flex justify-between gap-3 text-[11px]">
                          <span className="text-text-secondary">{cl.bridgeVsLastYearCol}</span>
                          <span
                            className={`font-semibold tabular-nums ${
                              diffVsLy >= 0 ? 'text-positive' : 'text-negative'
                            }`}
                          >
                            {item.labelLine2}
                          </span>
                        </div>
                      )}

                      {drivers.length > 0 && (
                        <div className="space-y-1 pt-0.5 border-t border-border/60">
                          {drivers.map((drv: any, idx: number) => (
                            <div key={idx} className="flex justify-between items-center text-[11px] gap-2">
                              <span className="text-text-secondary truncate">{drv.name}</span>
                              <span className="font-semibold tabular-nums shrink-0 text-text-primary">
                                {formatCompactNumber(drv.value, {
                                  isNeutral: true,
                                  measure,
                                  currency,
                                })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }}
              />

              <Bar dataKey="base" stackId="bridge" fill="transparent" isAnimationActive={false} />
              <Bar
                dataKey="height"
                stackId="bridge"
                stroke="none"
                isAnimationActive={false}
                shape={(barProps: any) => (
                  <BridgeBarShape {...barProps} isHorizontal={isHorizontal} />
                )}
              >
                {processedData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="height"
                  content={(labelProps: any) => {
                    const { x, y, width, height, index } = labelProps;
                    const entry = processedData[index];
                    if (!entry || x === undefined || y === undefined) return null;
                    const isNegStep = entry.isStep && entry.rawDelta < 0;

                    if (isHorizontal) {
                      const barW = entry.rawDelta !== 0 ? Math.max(width || 0, 2) : width || 0;
                      const labelX = x + barW + 6;
                      const centerY = y + (height || 0) / 2;
                      return (
                        <g>
                          <text
                            x={labelX}
                            y={entry.labelLine2 ? centerY - 3 : centerY + 3}
                            textAnchor="start"
                            fontSize={10}
                            fontWeight={600}
                            fill={isNegStep ? COLORS.decrease : 'var(--color-text-primary)'}
                          >
                            {entry.labelLine1}
                          </text>
                          {entry.labelLine2 && (
                            <text
                              x={labelX}
                              y={centerY + 8}
                              textAnchor="start"
                              fontSize={9.5}
                              fontWeight={500}
                              fill={
                                entry.isClosing
                                  ? diffVsLy >= 0
                                    ? 'var(--color-positive)'
                                    : COLORS.decrease
                                  : isNegStep
                                    ? COLORS.decrease
                                    : COLORS.axis
                              }
                            >
                              {entry.labelLine2}
                            </text>
                          )}
                        </g>
                      );
                    }

                    const cx = x + (width || 0) / 2;
                    const placeBelow = isNegStep && entry.base > 0;
                    const line1Y = placeBelow
                      ? y + (height || 0) + 12
                      : y - (entry.labelLine2 ? 16 : 5);
                    const line2Y = placeBelow ? y + (height || 0) + 23 : y - 5;

                    return (
                      <g>
                        <text
                          x={cx}
                          y={line1Y}
                          textAnchor="middle"
                          fontSize={isFullscreen ? 11 : 10}
                          fontWeight={600}
                          fill={isNegStep ? COLORS.decrease : 'var(--color-text-primary)'}
                        >
                          {entry.labelLine1}
                        </text>
                        {entry.labelLine2 && (
                          <text
                            x={cx}
                            y={line2Y}
                            textAnchor="middle"
                            fontSize={isFullscreen ? 10 : 9.5}
                            fontWeight={500}
                            fill={
                              entry.isClosing
                                ? diffVsLy >= 0
                                  ? 'var(--color-positive)'
                                  : COLORS.decrease
                                : isNegStep
                                  ? COLORS.decrease
                                  : COLORS.axis
                            }
                          >
                            {entry.labelLine2}
                          </text>
                        )}
                      </g>
                    );
                  }}
                />
              </Bar>
              <Customized
                component={(chartProps: any) => (
                  <BridgeSeparator {...chartProps} isHorizontal={isHorizontal} />
                )}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
