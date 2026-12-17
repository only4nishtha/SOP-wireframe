import React, { useState, useEffect, useRef, useMemo } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { DEMAND_LAYER_TREE, DemandLayerId } from '@shared/demandLayers';
import { BuildupResponse, ForecastLineSeriesItem } from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { formatMeasureAxisUnit } from '../header/MeasureSelect';
import { labels } from '../../constants/labels';
import { ChartEmptyState } from './ChartEmptyState';
import { BuildupDetailLevel, useViewStore } from '../../store/viewStore';
import { VerticalZoomSlider } from './VerticalZoomSlider';
import { getStraddlingTooltip } from '../../utils/weekSplit';
import {
  getSeriesColor,
  getSeriesLineStyle,
  getTrendSeriesLabel,
  renderSeriesMarker,
} from './ForecastLineChart';
import {
  formatTimeAxisLabels,
  computeTimeAxisScroll,
  FormattedTimeLabel,
} from '../../utils/xAxisLabels';
import { CompactLegendRow, CompactLegendItem, CompactLegendTier } from './CompactLegendRow';

const LAYER_COLORS: Record<DemandLayerId | 'other', string> = {
  ml_baseline: 'var(--color-layer-ml-baseline)',
  innovation_repack: 'var(--color-layer-innovation-repack)',
  new_products: 'var(--color-layer-new-products)',
  special_pack: 'var(--color-layer-special-pack)',
  mixed_brand: 'var(--color-layer-mixed-brand)',
  repack: 'var(--color-layer-repack)',
  gifting: 'var(--color-layer-gifting)',
  shipper: 'var(--color-layer-shipper)',
  regular_repack: 'var(--color-layer-regular-repack)',
  other_out_of_scope: 'var(--color-layer-other-oos)',
  post_processing: 'var(--color-layer-post-processing)',
  planner_overrides: 'var(--color-layer-planner-overrides)',
  sop_adjustment: 'var(--color-layer-sop-adjustment)',
  sop_new_product_innovation: 'var(--color-layer-sop-new-prod)',
  sop_customer_events: 'var(--color-layer-sop-cust-events)',
  sop_price_changes: 'var(--color-layer-sop-price-changes)',
  sop_customer_inventory: 'var(--color-layer-sop-cust-inv)',
  sop_competition: 'var(--color-layer-sop-competition)',
  sop_advertising_media: 'var(--color-layer-sop-adv-media)',
  sop_weather: 'var(--color-layer-sop-weather)',
  sop_distribution: 'var(--color-layer-sop-distribution)',
  sop_promo: 'var(--color-layer-sop-promo)',
  sop_delist: 'var(--color-layer-sop-delist)',
  other: 'var(--color-layer-other)',
};

const MAX_NON_BASELINE_DRIVERS = 6;

const DEFAULT_BUILDUP_LINES = new Set(['actualsPY1', 'af']);

const getBuildupLineColor = (id: string): string => {
  if (id === 'af') return '#111827';
  if (id === 'actualsPY1') return '#7C4A2D';
  return getSeriesColor(id);
};

const getBuildupLineStyle = (id: string) => {
  const base = getSeriesLineStyle(id);
  if (id === 'actualsPY1') return { ...base, strokeDasharray: '5 4' };
  return base;
};

const AXIS_COLOR = 'var(--color-text-secondary)';
const GRID_COLOR = 'var(--color-chart-grid)';
const VISIBILITY_STORAGE_KEY = 'buildup-chart-visibility:v6';

function loadVisibility(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(VISIBILITY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveVisibility(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(VISIBILITY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export interface BuildupBarEntry {
  id: string;
  label: string;
  values: number[];
  color: string;
}

export function buildOrderedBars(
  data?: BuildupResponse,
  detailLevel: BuildupDetailLevel = 1
): BuildupBarEntry[] {
  const barMap = new Map((data?.bars ?? []).map((b) => [b.id, b]));
  const leafNodes = DEMAND_LAYER_TREE.filter(
    (node) =>
      node.level === detailLevel ||
      (node.level < detailLevel && (!node.children || node.children.length === 0))
  );

  const entries: BuildupBarEntry[] = leafNodes.map((node) => ({
    id: node.id,
    label: labels.demandLayers.layers[node.id] ?? barMap.get(node.id)?.label ?? node.id,
    values: barMap.get(node.id)?.values ?? [],
    color: LAYER_COLORS[node.id] ?? LAYER_COLORS.other,
  }));

  if (detailLevel === 1 || entries.length <= MAX_NON_BASELINE_DRIVERS + 1) {
    return entries;
  }

  const ranked = entries
    .map((entry, idx) => ({
      id: entry.id,
      idx,
      absSum: entry.values.reduce((sum, v) => sum + Math.abs(v || 0), 0),
    }))
    .filter((r) => r.id !== 'ml_baseline')
    .sort((a, b) => b.absSum - a.absSum || a.idx - b.idx);

  const topIds = new Set(ranked.slice(0, MAX_NON_BASELINE_DRIVERS).map((r) => r.id));
  topIds.add('ml_baseline');
  const kept = entries.filter((e) => topIds.has(e.id));
  const rest = entries.filter((e) => !topIds.has(e.id));

  const periodCount = data?.x.length ?? Math.max(0, ...entries.map((e) => e.values.length));
  const otherValues = Array.from({ length: periodCount }, (_, idx) =>
    rest.reduce((sum, e) => sum + (e.values[idx] ?? 0), 0)
  );

  if (otherValues.some((v) => v !== 0)) {
    kept.push({
      id: 'other',
      label: 'Other',
      values: otherValues,
      color: LAYER_COLORS.other,
    });
  }

  return kept;
}

export const BuildupDetailControl: React.FC = () => {
  const { buildupDetailLevel, setBuildupDetailLevel } = useViewStore();
  return (
    <div
      role="group"
      aria-label="Forecast build-up detail level"
      className="inline-flex items-center rounded-card border border-border bg-primary-50/40 p-0.5 text-[11px] shrink-0"
    >
      <span className="px-1.5 text-text-secondary font-medium select-none">Detail:</span>
      {([1, 2, 3] as const).map((lvl) => (
        <button
          key={lvl}
          type="button"
          onClick={() => setBuildupDetailLevel(lvl)}
          aria-pressed={buildupDetailLevel === lvl}
          className={`px-1.5 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
            buildupDetailLevel === lvl
              ? 'bg-surface text-primary-700 shadow-sm border border-border/60'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          L{lvl}
        </button>
      ))}
    </div>
  );
};

export const BuildupAdjustmentsToggle: React.FC = () => {
  const { buildupAdjustmentsOnly, setBuildupAdjustmentsOnly } = useViewStore();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={buildupAdjustmentsOnly}
      onClick={() => setBuildupAdjustmentsOnly(!buildupAdjustmentsOnly)}
      className={`h-[26px] px-2 inline-flex items-center gap-1.5 rounded-card border text-[11px] font-medium transition-colors cursor-pointer shrink-0 select-none ${
        buildupAdjustmentsOnly
          ? 'bg-primary-50 border-primary-300 text-primary-700'
          : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-primary-50/40'
      }`}
    >
      <span
        className={`w-6 h-3.5 rounded-full relative inline-flex items-center transition-colors ${
          buildupAdjustmentsOnly ? 'bg-primary-600' : 'bg-border'
        }`}
      >
        <span
          className={`w-2.5 h-2.5 rounded-full bg-surface shadow-sm transition-transform ${
            buildupAdjustmentsOnly ? 'translate-x-3' : 'translate-x-0.5'
          }`}
        />
      </span>
      <span>Adjustments only</span>
    </button>
  );
};

export function useBuildupVisibility(data?: BuildupResponse) {
  const buildupDetailLevel = useViewStore((s) => s.buildupDetailLevel);
  const [visibilityMap, setVisibilityMap] = useState<Record<string, boolean>>(() => loadVisibility());
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const orderedBars = useMemo(
    () => buildOrderedBars(data, buildupDetailLevel),
    [data, buildupDetailLevel]
  );
  const lineSeries = data?.lines ?? [];

  const isVisible = (key: string, defaultVisible: boolean): boolean =>
    visibilityMap[key] ?? defaultVisible;

  const toggleKey = (key: string, defaultVisible: boolean) => {
    setVisibilityMap((prev) => {
      const next = { ...prev, [key]: !(prev[key] ?? defaultVisible) };
      saveVisibility(next);
      return next;
    });
  };

  const resetVisibility = () => {
    const next: Record<string, boolean> = {};
    for (const b of orderedBars) {
      next[`bar:${b.id}`] = true;
    }
    for (const s of lineSeries) {
      next[`line:${s.id}`] = DEFAULT_BUILDUP_LINES.has(s.id);
    }
    setVisibilityMap(next);
    saveVisibility(next);
  };

  const showAll = () => {
    const next: Record<string, boolean> = {};
    for (const b of orderedBars) {
      next[`bar:${b.id}`] = true;
    }
    for (const s of lineSeries) {
      next[`line:${s.id}`] = true;
    }
    setVisibilityMap(next);
    saveVisibility(next);
  };

  return {
    orderedBars,
    lineSeries,
    isVisible,
    toggleKey,
    resetVisibility,
    showAll,
    hoveredKey,
    setHoveredKey,
    popoverOpen,
    setPopoverOpen,
  };
}

export type BuildupVisibilityState = ReturnType<typeof useBuildupVisibility>;

interface BuildupChipsListProps {
  orderedBars: BuildupBarEntry[];
  lineSeries: ForecastLineSeriesItem[];
  visibility: BuildupVisibilityState;
  overlayMode?: boolean;
  anchorYear?: number;
}

const BuildupChipsList: React.FC<BuildupChipsListProps> = ({
  orderedBars,
  lineSeries,
  visibility,
  overlayMode,
  anchorYear,
}) => {
  const { isVisible, toggleKey, resetVisibility, showAll, setHoveredKey } = visibility;
  const visibleBarsCount = orderedBars.filter((b) => isVisible(`bar:${b.id}`, true)).length;
  const visibleLinesCount = lineSeries.filter((s) =>
    isVisible(`line:${s.id}`, DEFAULT_BUILDUP_LINES.has(s.id))
  ).length;
  const totalVisibleCount = visibleBarsCount + visibleLinesCount;
  const isDefault =
    orderedBars.every((b) => isVisible(`bar:${b.id}`, true) === true) &&
    lineSeries.every((s) => isVisible(`line:${s.id}`, DEFAULT_BUILDUP_LINES.has(s.id)) === DEFAULT_BUILDUP_LINES.has(s.id));
  const isAllVisible =
    orderedBars.every((b) => isVisible(`bar:${b.id}`, true) === true) &&
    lineSeries.every((s) => isVisible(`line:${s.id}`, DEFAULT_BUILDUP_LINES.has(s.id)) === true);

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
          Build-up
        </span>
        {orderedBars.map((b) => {
          const key = `bar:${b.id}`;
          const visible = isVisible(key, true);
          const isLastVisible = visible && visibleBarsCount <= 1;
          return (
            <button
              key={key}
              type="button"
              onClick={() => { if (!isLastVisible) toggleKey(key, true); }}
              onMouseEnter={() => setHoveredKey(key)}
              onMouseLeave={() => setHoveredKey(null)}
              aria-pressed={visible}
              title={isLastVisible ? 'At least one series must stay visible' : undefined}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition-colors cursor-pointer select-none ${visible
                  ? 'bg-surface border-border text-text-primary hover:border-primary-400'
                  : 'bg-surface/60 border-border/50 text-text-secondary opacity-55'
                }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-[2px] inline-block shrink-0"
                style={{ backgroundColor: b.color }}
              />
              <span className={visible ? '' : 'line-through'}>{b.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
          Lines
        </span>
        {lineSeries.map((s) => {
          const key = `line:${s.id}`;
          const defaultVis = DEFAULT_BUILDUP_LINES.has(s.id);
          const visible = isVisible(key, defaultVis);
          const isLastVisible = visible && totalVisibleCount <= 1;
          const color = getBuildupLineColor(s.id);
          const isDashed = Boolean(getBuildupLineStyle(s.id).strokeDasharray);
          return (
            <button
              key={key}
              type="button"
              onClick={() => { if (!isLastVisible) toggleKey(key, defaultVis); }}
              onMouseEnter={() => setHoveredKey(key)}
              onMouseLeave={() => setHoveredKey(null)}
              aria-pressed={visible}
              title={isLastVisible ? 'At least one series must stay visible' : undefined}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition-colors cursor-pointer select-none ${visible
                  ? 'bg-surface border-border text-text-primary hover:border-primary-400'
                  : 'bg-surface/60 border-border/50 text-text-secondary opacity-55'
                }`}
            >
              <span className="inline-flex items-center shrink-0">
                <span
                  className="w-3 h-0 inline-block border-t-2"
                  style={{
                    borderColor: color,
                    borderStyle: isDashed ? 'dashed' : 'solid',
                  }}
                />
              </span>
              <span className={visible ? '' : 'line-through'}>{getTrendSeriesLabel(s, overlayMode, anchorYear)}</span>
            </button>
          );
        })}
      </div>

      <div className="ml-auto flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={isDefault}
          onClick={resetVisibility}
          title="Back to default series"
          className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors ${isDefault
            ? 'text-text-secondary/50 cursor-not-allowed'
            : 'text-primary-700 hover:bg-primary-50 cursor-pointer'
            }`}
        >
          Reset
        </button>
        <button
          type="button"
          disabled={isAllVisible}
          onClick={showAll}
          title="Show every series"
          className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors ${isAllVisible
            ? 'text-text-secondary/50 cursor-not-allowed'
            : 'text-text-secondary hover:text-text-primary hover:bg-primary-50 cursor-pointer'
            }`}
        >
          Show all
        </button>
      </div>
    </>
  );
};

interface BuildupSeriesPopoverProps {
  data?: BuildupResponse;
  visibility: BuildupVisibilityState;
}

export const BuildupSeriesPopover: React.FC<BuildupSeriesPopoverProps> = ({
  data,
  visibility,
}) => {
  const { popoverOpen: open, setPopoverOpen: setOpen } = visibility;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  if (!data || data.x.length === 0) return null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`h-7 px-2 inline-flex items-center gap-1 rounded-card text-xs font-medium border transition-colors cursor-pointer ${open
            ? 'bg-primary-50 border-primary-300 text-primary-700'
            : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-primary-50'
          }`}
      >
        <SlidersHorizontal className="w-3 h-3" />
        <span>Series</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-30 w-80 max-h-[260px] overflow-y-auto bg-surface border border-border rounded-card shadow-lg p-2.5 flex flex-wrap items-center gap-2 text-[11px]">
          <BuildupChipsList
            orderedBars={visibility.orderedBars}
            lineSeries={visibility.lineSeries}
            visibility={visibility}
            overlayMode={data.overlayMode}
            anchorYear={data.anchorYear}
          />
        </div>
      )}
    </div>
  );
};

const CustomBuildupXAxisTick = (props: any) => {
  const { x, y, payload, formattedMap } = props as {
    x: number;
    y: number;
    payload?: { value?: string };
    formattedMap?: Map<string, FormattedTimeLabel>;
  };
  const fullText = String(payload?.value || '');
  const splitTooltip = getStraddlingTooltip(fullText);
  const fill = splitTooltip ? 'var(--color-warning)' : AXIS_COLOR;
  const fontWeight = splitTooltip ? 600 : 500;
  const formatted = formattedMap?.get(fullText);
  const line1 = formatted?.line1 ?? fullText;
  const line2 = formatted?.line2;

  return (
    <g transform={`translate(${x},${y})`}>
      <title>{splitTooltip || fullText}</title>
      <text
        x={0}
        y={0}
        textAnchor="middle"
        fill={fill}
        fontSize={11}
        fontWeight={fontWeight}
      >
        <tspan x={0} dy={11}>
          {line1}
        </tspan>
        {line2 && (
          <tspan x={0} dy={12} fontSize={10}>
            {line2}
          </tspan>
        )}
      </text>
    </g>
  );
};

interface BuildupChartProps {
  data?: BuildupResponse;
  isLoading?: boolean;
  isError?: boolean;
  statusCode?: number;
  onRetry?: () => void;
  isFullscreen?: boolean;
  visibility?: BuildupVisibilityState;
}

export const BuildupChart: React.FC<BuildupChartProps> = ({
  data,
  isLoading = false,
  isError = false,
  statusCode,
  onRetry,
  isFullscreen = false,
  visibility: externalVisibility,
}) => {
  const { charts } = labels;
  const { productLevel, scope, apg, measure, currency, timeGrain, buildupAdjustmentsOnly } = useViewStore();
  const measureLabel = formatMeasureAxisUnit(measure, currency);

  const [zoomRange, setZoomRange] = useState<[number, number]>([0, 100]);
  const internalVisibility = useBuildupVisibility(data);
  const visibility = externalVisibility ?? internalVisibility;
  const { orderedBars, lineSeries, isVisible, hoveredKey, setHoveredKey } = visibility;

  const plotContainerRef = useRef<HTMLDivElement>(null);
  const [plotContainerWidth, setPlotContainerWidth] = useState(0);

  useEffect(() => {
    const el = plotContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setPlotContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setZoomRange([0, 100]);
  }, [productLevel, scope, apg, measure, timeGrain]);

  if (isLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-primary-50 animate-pulse rounded-card">
        <span className="text-xs text-text-secondary">{charts.loading}</span>
      </div>
    );
  }

  if (isError) {
    return <ChartEmptyState isError statusCode={statusCode} onRetry={onRetry} />;
  }

  if (!data || data.x.length === 0) {
    return (
      <ChartEmptyState>
        <span>{charts.noData}</span>
      </ChartEmptyState>
    );
  }

  const visibleBars = orderedBars.filter(
    (b) => (!buildupAdjustmentsOnly || b.id !== 'ml_baseline') && isVisible(`bar:${b.id}`, true)
  );
  const visibleLines = buildupAdjustmentsOnly
    ? []
    : lineSeries.filter((s) => isVisible(`line:${s.id}`, DEFAULT_BUILDUP_LINES.has(s.id)));

  const currentPeriodIndex = data.currentPeriodIndex ?? -1;
  const lastActualIndex =
    currentPeriodIndex > 0
      ? currentPeriodIndex - 1
      : currentPeriodIndex === 0
        ? -1
        : data.x.length - 1;

  const chartData = data.x.map((time, idx) => {
    const row: Record<string, any> = { time };
    for (const b of orderedBars) {
      row[`bar_${b.id}`] = b.values[idx] ?? 0;
    }
    for (const s of lineSeries) {
      const v = s.values[idx] ?? null;
      row[`line_${s.id}`] = v;
      if (s.id !== 'actualsPY1' && s.id !== 'actualsPY2') {
        row[`line_${s.id}_actual`] = idx <= lastActualIndex ? v : null;
        row[`line_${s.id}_forecast`] =
          idx >= Math.max(0, lastActualIndex) && currentPeriodIndex >= 0 ? v : null;
      }
    }
    return row;
  });

  const periodBounds = chartData.map((row) => {
    let posSum = 0;
    let negSum = 0;
    for (const b of visibleBars) {
      const v = Number(row[`bar_${b.id}`]) || 0;
      if (v >= 0) posSum += v;
      else negSum += v;
    }
    let lineMax = 0;
    let lineMin = 0;
    for (const s of visibleLines) {
      const v = row[`line_${s.id}`];
      if (typeof v === 'number') {
        if (v > lineMax) lineMax = v;
        if (v < lineMin) lineMin = v;
      }
    }
    return {
      max: Math.max(posSum, lineMax),
      min: Math.min(negSum, lineMin),
    };
  });

  const maxTotal = Math.max(...periodBounds.map((p) => p.max), 1);
  const minTotal = Math.min(...periodBounds.map((p) => p.min), 0);
  const yDomainMin = minTotal < 0 ? Math.floor(minTotal * 1.05) : 0;
  const yDomainMax = Math.max(1, Math.ceil(maxTotal * 1.05));
  const isZoomed = zoomRange[0] > 0 || zoomRange[1] < 100;
  const yMin = Math.round(yDomainMin + ((yDomainMax - yDomainMin) * zoomRange[0]) / 100);
  const yMax = Math.max(yMin + 1, Math.round(yDomainMin + ((yDomainMax - yDomainMin) * zoomRange[1]) / 100));

  const overlayMode = Boolean(data.overlayMode);
  const anchorYear = data.anchorYear;
  const formattedLabels = formatTimeAxisLabels(data.x, { hideYear: overlayMode });
  const { needsScroll, minPlotWidth } = computeTimeAxisScroll(
    data.x.length,
    plotContainerWidth
  );

  const compactBarItems: CompactLegendItem[] = visibleBars.map((b) => ({
    id: `bar:${b.id}`,
    label: b.label,
    color: b.color,
    kind: 'square',
  }));
  const compactLineItemsAll: CompactLegendItem[] = visibleLines.map((s) => ({
    id: `line:${s.id}`,
    label: getTrendSeriesLabel(s, overlayMode, anchorYear),
    color: getBuildupLineColor(s.id),
    kind: getBuildupLineStyle(s.id).strokeDasharray ? 'dashed-line' : 'line',
  }));
  const compactLineItems = compactLineItemsAll.slice(0, 5);
  const compactOverflow = Math.max(0, compactLineItemsAll.length - 5);
  const compactCombinedItems = [...compactBarItems, ...compactLineItems];
  const compactLegendTiers: CompactLegendTier[] =
    overlayMode && anchorYear
      ? (() => {
          const lineTiers = labels.charts.buildupLegendTiers(anchorYear).map(({ lines }) => ({
            items: [
              ...compactBarItems,
              ...visibleLines.slice(0, 5).map((s) => ({
                id: `line:${s.id}`,
                label: lines[s.id] ?? getTrendSeriesLabel(s, overlayMode, anchorYear),
                color: getBuildupLineColor(s.id),
                kind: (getBuildupLineStyle(s.id).strokeDasharray ? 'dashed-line' : 'line') as CompactLegendItem['kind'],
              })),
            ],
          }));
          const lastTier = lineTiers[lineTiers.length - 1];
          return [
            ...lineTiers,
            { items: lastTier.items, fontSizePx: 10, gapPx: 8 },
            { items: [...compactBarItems.slice(0, 4), ...lastTier.items.filter((i) => i.id.startsWith('line:')).slice(0, 2)], fontSizePx: 10, gapPx: 8 },
          ];
        })()
      : [
          { items: compactCombinedItems },
          { items: compactCombinedItems, fontSizePx: 10, gapPx: 8 },
          { items: [...compactBarItems.slice(0, 4), ...compactLineItems.slice(0, 2)], fontSizePx: 10, gapPx: 8 },
        ];

  return (
    <div className="w-full h-full flex flex-col relative min-h-0">
      {!isFullscreen && (
        <CompactLegendRow
          items={compactCombinedItems}
          tiers={compactLegendTiers}
          overflowCount={compactOverflow}
          onOpenSeries={() => visibility.setPopoverOpen(true)}
        />
      )}
      <div className="flex-1 flex flex-row relative min-h-0">
        {isZoomed && (
          <div className="absolute top-1 right-8 z-20 flex items-center gap-1.5 px-2 py-0.5 bg-primary-50 border border-primary-200 rounded text-[11px] text-primary-800 shadow-sm">
            <span>Y-axis zoomed</span>
            <button
              type="button"
              onClick={() => setZoomRange([0, 100])}
              className="text-primary-700 underline font-medium hover:text-primary-900 ml-1"
            >
              Reset zoom
            </button>
          </div>
        )}

        {/* Horizontal scrollable plot area */}
        <div ref={plotContainerRef} className="flex-1 h-full min-h-0 overflow-x-auto overflow-y-hidden">
          <div
            style={{
              minWidth: '100%',
              width: needsScroll ? `${minPlotWidth}px` : '100%',
              height: '100%',
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                stackOffset="sign"
                barCategoryGap="20%"
                margin={{ top: isFullscreen ? 8 : 4, right: 15, left: 0, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
                {minTotal < 0 && <ReferenceLine y={0} stroke={AXIS_COLOR} strokeOpacity={0.45} />}
                <XAxis
                  dataKey="time"
                  interval={0}
                  height={formattedLabels.hasTwoLines ? 32 : 24}
                  tick={<CustomBuildupXAxisTick formattedMap={formattedLabels.map} />}
                  tickLine={false}
                  axisLine={{ stroke: GRID_COLOR }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: AXIS_COLOR }}
                  tickLine={false}
                  axisLine={{ stroke: GRID_COLOR }}
                  tickFormatter={(val) => formatCompactNumber(val, { isNeutral: true, measure, currency })}
                  name={measureLabel}
                  domain={isZoomed ? [yMin, yMax] : [yDomainMin, yDomainMax]}
                  allowDataOverflow={true}
                />
                <Tooltip
                  allowEscapeViewBox={{ x: false, y: false }}
                  wrapperStyle={{ zIndex: 50, maxWidth: 'calc(100vw - 24px)', pointerEvents: 'none' }}
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload;
                      const straddlingTooltip = getStraddlingTooltip(String(label || ''));
                      const nonZeroBars = visibleBars.filter(
                        (b) => (Number(item[`bar_${b.id}`]) || 0) !== 0
                      );
                      const stackTotal = visibleBars.reduce(
                        (sum, b) => sum + (Number(item[`bar_${b.id}`]) || 0),
                        0
                      );

                      const displayLabel = overlayMode
                        ? (formattedLabels.map.get(String(label ?? ''))?.line1 ?? label)
                        : label;

                      return (
                        <div className="bg-surface border border-border p-2 text-[11px] shadow-md rounded-card space-y-1 z-50 max-w-[280px] max-h-[min(360px,calc(100vh-32px))] overflow-y-auto">
                          <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-2">
                            <span>{displayLabel}</span>
                            {straddlingTooltip && (
                              <span className="text-[10px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                                Split week
                              </span>
                            )}
                          </div>
                          {straddlingTooltip && (
                            <div className="text-[11px] text-amber-800 bg-amber-50/50 p-1.5 rounded font-mono border border-amber-200/50">
                              {straddlingTooltip}
                            </div>
                          )}

                          {visibleBars.length > 0 && (
                            <div className="space-y-0.5">
                              {[...nonZeroBars].reverse().map((b) => {
                                const val = Number(item[`bar_${b.id}`]) || 0;
                                return (
                                  <div key={b.id} className="flex justify-between gap-4 items-center">
                                    <span className="flex items-center gap-1.5 text-text-primary">
                                      <span
                                        className="w-2.5 h-2.5 rounded-[2px] inline-block shrink-0"
                                        style={{ backgroundColor: b.color }}
                                      />
                                      <span>{b.label}:</span>
                                    </span>
                                    <span className="font-semibold tabular-nums">
                                      {formatCompactNumber(val, { isNeutral: true, measure, currency })}
                                    </span>
                                  </div>
                                );
                              })}
                              <div className="pt-1 border-t border-border flex justify-between gap-4 font-bold text-text-primary">
                                <span>{buildupAdjustmentsOnly ? 'Net adjustments:' : 'Total header forecast:'}</span>
                                <span className="tabular-nums">
                                  {formatCompactNumber(stackTotal, { isNeutral: true, measure, currency })}
                                </span>
                              </div>
                            </div>
                          )}

                          {visibleLines.length > 0 && (
                            <div className="pt-1 border-t border-border/60 space-y-1">
                              {visibleLines.map((s) => {
                                const val = item[`line_${s.id}`];
                                const color = getBuildupLineColor(s.id);
                                return (
                                  <div key={s.id} className="flex justify-between gap-4 items-center">
                                    <span className="flex items-center gap-1.5 text-text-primary">
                                      <span
                                        className="w-2 h-2 rounded-full inline-block shrink-0"
                                        style={{ backgroundColor: color }}
                                      />
                                      <span>{getTrendSeriesLabel(s, overlayMode, anchorYear)}:</span>
                                    </span>
                                    <span className="font-semibold tabular-nums">
                                      {val !== null && val !== undefined
                                        ? formatCompactNumber(val, { isNeutral: true, measure, currency })
                                        : '–'}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }
                    return null;
                  }}
                />

                {visibleBars.map((b) => {
                  const key = `bar:${b.id}`;
                  const isHovered = hoveredKey === key;
                  const isDimmed = hoveredKey !== null && !isHovered;
                  return (
                    <Bar
                      key={b.id}
                      dataKey={`bar_${b.id}`}
                      name={b.label}
                      stackId="buildup-stack"
                      fill={b.color}
                      fillOpacity={isDimmed ? 0.25 : 1}
                      stroke="#ffffff"
                      strokeWidth={1}
                      maxBarSize={72}
                      isAnimationActive={false}
                      onMouseEnter={() => setHoveredKey(key)}
                      onMouseLeave={() => setHoveredKey(null)}
                    />
                  );
                })}

                {visibleLines.map((s) => {
                  const key = `line:${s.id}`;
                  const color = getBuildupLineColor(s.id);
                  const lineStyle = getBuildupLineStyle(s.id);
                  const isHovered = hoveredKey === key;
                  const isDimmed = hoveredKey !== null && !isHovered;
                  const opacity = isDimmed ? 0.25 : 1;
                  const strokeW = lineStyle.strokeWidth + (isHovered ? 0.5 : 0);
                  const markerR = isHovered ? 3.8 : 3.2;
                  const isAlwaysActual = s.id === 'actualsPY1' || s.id === 'actualsPY2';
                  const isAlwaysForecast =
                    s.id === 'totalAheadNY' || s.id === 'selectedNY' || s.id === 'selected';
                  const seriesLabel = getTrendSeriesLabel(s, overlayMode, anchorYear);

                  const renderActualDot = (dotProps: any) => {
                    if (dotProps.cx == null || dotProps.cy == null || dotProps.value == null) {
                      return <g key={dotProps.key} />;
                    }
                    return renderSeriesMarker(s.id, dotProps.cx, dotProps.cy, color, opacity, markerR, dotProps.key, true);
                  };

                  const renderForecastDot = (dotProps: any) => {
                    if (
                      dotProps.cx == null ||
                      dotProps.cy == null ||
                      dotProps.value == null ||
                      (lastActualIndex >= 0 && dotProps.index <= lastActualIndex)
                    ) {
                      return <g key={dotProps.key} />;
                    }
                    return renderSeriesMarker(s.id, dotProps.cx, dotProps.cy, color, opacity, markerR, dotProps.key, true);
                  };

                  const renderActiveDot = (dotProps: any) => {
                    if (dotProps.cx == null || dotProps.cy == null || dotProps.value == null) {
                      return <g key={dotProps.key} />;
                    }
                    return renderSeriesMarker(s.id, dotProps.cx, dotProps.cy, color, 1, 4.5, dotProps.key, true);
                  };

                  if (isAlwaysActual) {
                    return (
                      <Line
                        key={s.id}
                        name={seriesLabel}
                        type="monotone"
                        dataKey={`line_${s.id}`}
                        stroke={color}
                        strokeWidth={strokeW}
                        strokeOpacity={opacity}
                        strokeDasharray={lineStyle.strokeDasharray}
                        connectNulls={false}
                        isAnimationActive={false}
                        onMouseEnter={() => setHoveredKey(key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        dot={renderActualDot}
                        activeDot={renderActiveDot}
                      />
                    );
                  }

                  if (isAlwaysForecast) {
                    return (
                      <Line
                        key={s.id}
                        name={seriesLabel}
                        type="monotone"
                        dataKey={`line_${s.id}`}
                        stroke={color}
                        strokeWidth={strokeW}
                        strokeOpacity={opacity}
                        strokeDasharray={lineStyle.strokeDasharray}
                        connectNulls={false}
                        isAnimationActive={false}
                        onMouseEnter={() => setHoveredKey(key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        dot={renderActualDot}
                        activeDot={renderActiveDot}
                      />
                    );
                  }

                  return (
                    <React.Fragment key={s.id}>
                      {lastActualIndex >= 0 && (
                        <Line
                          key={`${s.id}_actual`}
                          name={seriesLabel}
                          type="monotone"
                          dataKey={`line_${s.id}_actual`}
                          stroke={color}
                          strokeWidth={strokeW}
                          strokeOpacity={opacity}
                          connectNulls={false}
                          isAnimationActive={false}
                          onMouseEnter={() => setHoveredKey(key)}
                          onMouseLeave={() => setHoveredKey(null)}
                          dot={renderActualDot}
                          activeDot={renderActiveDot}
                        />
                      )}
                      {currentPeriodIndex >= 0 && (
                        <Line
                          key={`${s.id}_forecast`}
                          name={seriesLabel}
                          type="monotone"
                          dataKey={`line_${s.id}_forecast`}
                          stroke={color}
                          strokeWidth={strokeW}
                          strokeOpacity={opacity}
                          strokeDasharray={lineStyle.strokeDasharray}
                          connectNulls={false}
                          isAnimationActive={false}
                          onMouseEnter={() => setHoveredKey(key)}
                          onMouseLeave={() => setHoveredKey(null)}
                          dot={renderForecastDot}
                          activeDot={renderActiveDot}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Vertical Y-axis zoom slider */}
        <div className="w-5 shrink-0 h-full flex flex-col items-center justify-center py-2 select-none border-l border-border/40">
          <VerticalZoomSlider zoomRange={zoomRange} onChange={setZoomRange} />
        </div>
      </div>

      {/* Toggleable legend chips in fullscreen only */}
      {isFullscreen && (
        <div className="shrink-0 pt-1 mt-0.5 border-t border-border/40 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px]">
          <BuildupChipsList
            orderedBars={orderedBars}
            lineSeries={lineSeries}
            visibility={visibility}
            overlayMode={data.overlayMode}
            anchorYear={data.anchorYear}
          />
        </div>
      )}
    </div>
  );
};
