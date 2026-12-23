import React, { useState, useEffect, useRef } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceArea,
  ReferenceLine,
  ReferenceDot,
} from 'recharts';
import { SlidersHorizontal } from 'lucide-react';
import { ForecastLinePoint, ForecastLinesResponse, ForecastLineSeriesItem } from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { labels } from '../../constants/labels';
import { ChartEmptyState } from './ChartEmptyState';
import { useViewStore } from '../../store/viewStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useSnapshots } from '../../hooks/useCycle';
import { resolveCompareItemLabel } from '../../utils/compareUtils';
import { VerticalZoomSlider } from './VerticalZoomSlider';
import { getStraddlingTooltip } from '../../utils/weekSplit';
import {
  formatTimeAxisLabels,
  computeTimeAxisScroll,
  FormattedTimeLabel,
} from '../../utils/xAxisLabels';
import { CompactLegendRow, CompactLegendItem, CompactLegendTier } from './CompactLegendRow';
import { getSnapshotById } from '@shared/snapshots';
import { formatMeasureAxisUnit } from '../header/MeasureSelect';
import { formatYmShort } from '../../utils/snapshotUtils';

// ── Design-system colour constants (backed by CSS theme tokens in index.css)
const COLORS = {
  forecast: 'var(--color-line-af)',
  bandFill: 'var(--color-chart-band-fill)',
  bandEdge: 'var(--color-chart-band-edge)',
  grid: 'var(--color-chart-grid)',
  axis: 'var(--color-text-secondary)',
  positive: 'var(--color-positive)',
  negative: 'var(--color-negative)',
};

const SERIES_COLORS: Record<string, string> = {
  af: 'var(--color-line-af)',
  actualsPY1: 'var(--color-line-actuals-py1)',
  selected: 'var(--color-line-selected)',
  selectedNY: 'var(--color-line-ny)',
  totalAheadNY: 'var(--color-line-ny)',
  priorCycle: 'var(--color-line-prior-cycle)',
  baseline: 'var(--color-line-baseline)',
  totalAhead: 'var(--color-line-total-ahead)',
  cd: 'var(--color-line-cd)',
  actualsPY2: 'var(--color-line-actuals-py2)',
  with_draft: 'var(--color-warning)',
};

export const getSeriesColor = (id: string): string => SERIES_COLORS[id] ?? 'var(--color-line-baseline)';

export const getTrendSeriesLabel = (
  s: Pick<ForecastLineSeriesItem, 'id' | 'label'>,
  overlayMode?: boolean,
  anchorYear?: number
): string => {
  if (s.id === 'with_draft') return labels.charts.withDraft;
  if (overlayMode && anchorYear) {
    return labels.charts.trendSeries(anchorYear)[s.id] ?? s.label;
  }
  return s.label;
};

const isNySeriesId = (id: string): boolean => id === 'selectedNY' || id === 'totalAheadNY';

const BAND_AY_FILL = 'color-mix(in srgb, var(--color-line-selected) 22%, transparent)';
const BAND_AY_EDGE = 'color-mix(in srgb, var(--color-line-selected) 65%, transparent)';
const BAND_NY_FILL = 'color-mix(in srgb, var(--color-line-ny) 15%, transparent)';
const BAND_NY_EDGE = 'color-mix(in srgb, var(--color-line-ny) 50%, transparent)';

const SERIES_LINE_STYLES: Record<string, { strokeWidth: number; strokeDasharray?: string }> = {
  af: { strokeWidth: 3 },
  actualsPY1: { strokeWidth: 2 },
  selected: { strokeWidth: 2, strokeDasharray: '5 4' },
  selectedNY: { strokeWidth: 2.5, strokeDasharray: '5 4' },
  totalAheadNY: { strokeWidth: 2.5, strokeDasharray: '5 4' },
  priorCycle: { strokeWidth: 2, strokeDasharray: '5 4' },
  baseline: { strokeWidth: 2, strokeDasharray: '2 3' },
  totalAhead: { strokeWidth: 2, strokeDasharray: '7 3 2 3' },
  cd: { strokeWidth: 2, strokeDasharray: '5 4' },
  actualsPY2: { strokeWidth: 1.5 },
  with_draft: { strokeWidth: 2.5, strokeDasharray: '6 4' },
};

export const getSeriesLineStyle = (id: string) =>
  SERIES_LINE_STYLES[id] ?? { strokeWidth: 2, strokeDasharray: '5 4' };

const DEFAULT_TREND_SERIES = new Set(['af', 'actualsPY1', 'selected', 'selectedNY', 'with_draft']);
const isTrendDefaultVisible = (id: string): boolean => DEFAULT_TREND_SERIES.has(id);

const VISIBILITY_STORAGE_KEY = 'forecast-line-visibility:v5';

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

export function useForecastLineVisibility(apiSeries: ForecastLineSeriesItem[] = []) {
  const [visibilityMap, setVisibilityMap] = useState<Record<string, boolean>>(() => loadVisibility());
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const isSeriesVisible = (id: string, defaultVisible = true): boolean =>
    visibilityMap[id] ?? defaultVisible;

  const toggleSeries = (id: string, defaultVisible = true) => {
    setVisibilityMap((prev) => {
      const next = { ...prev, [id]: !(prev[id] ?? defaultVisible) };
      saveVisibility(next);
      return next;
    });
  };

  const resetVisibility = () => {
    const next: Record<string, boolean> = { band: true, bandAY: true, bandNY: true };
    for (const s of apiSeries) {
      next[s.id] = isTrendDefaultVisible(s.id);
    }
    setVisibilityMap(next);
    saveVisibility(next);
  };

  const showAll = () => {
    const next: Record<string, boolean> = { band: true, bandAY: true, bandNY: true };
    for (const s of apiSeries) {
      next[s.id] = true;
    }
    setVisibilityMap(next);
    saveVisibility(next);
  };

  return {
    visibilityMap,
    hoveredId,
    setHoveredId,
    popoverOpen,
    setPopoverOpen,
    isSeriesVisible,
    toggleSeries,
    resetVisibility,
    showAll,
  };
}

export function renderSeriesMarker(
  id: string,
  cx: number,
  cy: number,
  color: string,
  opacity: number,
  r = 3,
  key?: string | number,
  hollow = false
) {
  const fill = hollow ? 'var(--color-surface)' : color;
  const stroke = hollow ? color : 'var(--color-surface)';
  const strokeWidth = hollow ? 1.5 : 0.9;

  switch (id) {
    case 'af':
      return (
        <rect
          key={key}
          x={cx - r}
          y={cy - r}
          width={r * 2}
          height={r * 2}
          fill={fill}
          fillOpacity={opacity}
          stroke={stroke}
          strokeOpacity={opacity}
          strokeWidth={strokeWidth}
        />
      );
    case 'totalAhead':
      return (
        <polygon
          key={key}
          points={`${cx},${cy - r - 0.5} ${cx + r + 0.5},${cy} ${cx},${cy + r + 0.5} ${cx - r - 0.5},${cy}`}
          fill={fill}
          fillOpacity={opacity}
          stroke={stroke}
          strokeOpacity={opacity}
          strokeWidth={strokeWidth}
        />
      );
    case 'cd':
      return (
        <polygon
          key={key}
          points={`${cx},${cy - r - 0.5} ${cx + r + 0.5},${cy + r} ${cx - r - 0.5},${cy + r}`}
          fill={fill}
          fillOpacity={opacity}
          stroke={stroke}
          strokeOpacity={opacity}
          strokeWidth={strokeWidth}
        />
      );
    case 'actualsPY2':
      return (
        <polygon
          key={key}
          points={`${cx - r - 0.5},${cy - r} ${cx + r + 0.5},${cy - r} ${cx},${cy + r + 0.5}`}
          fill={fill}
          fillOpacity={opacity}
          stroke={stroke}
          strokeOpacity={opacity}
          strokeWidth={strokeWidth}
        />
      );
    case 'priorCycle':
      return (
        <polygon
          key={key}
          points={`${cx - r},${cy - r * 0.6} ${cx + r},${cy - r * 0.6} ${cx + r},${cy + r * 0.6} ${cx - r},${cy + r * 0.6}`}
          transform={`rotate(45 ${cx} ${cy})`}
          fill={fill}
          fillOpacity={opacity}
          stroke={stroke}
          strokeOpacity={opacity}
          strokeWidth={strokeWidth}
        />
      );
    case 'baseline':
    case 'actualsPY1':
    case 'selected':
    default:
      return (
        <circle
          key={key}
          cx={cx}
          cy={cy}
          r={r}
          fill={fill}
          fillOpacity={opacity}
          stroke={stroke}
          strokeOpacity={opacity}
          strokeWidth={strokeWidth}
        />
      );
  }
}

export type ForecastLineVisibilityState = ReturnType<typeof useForecastLineVisibility>;

interface SeriesChipsListProps {
  apiSeries: ForecastLineSeriesItem[];
  hasBandData: boolean;
  visibility: ForecastLineVisibilityState;
  overlayMode?: boolean;
  anchorYear?: number;
}

const SeriesChipsList: React.FC<SeriesChipsListProps> = ({
  apiSeries,
  hasBandData,
  visibility,
  overlayMode,
  anchorYear,
}) => {
  const { charts } = labels;
  const {
    isSeriesVisible,
    toggleSeries,
    resetVisibility,
    showAll,
    setHoveredId,
  } = visibility;
  const isOverlayBands = Boolean(overlayMode && anchorYear);
  const bandVisible = isSeriesVisible('band', true);
  const bandAYVisible = isSeriesVisible('bandAY', true);
  const bandNYVisible = isSeriesVisible('bandNY', true);
  const bandVisibleCount = hasBandData
    ? isOverlayBands
      ? (bandAYVisible ? 1 : 0) + (bandNYVisible ? 1 : 0)
      : (bandVisible ? 1 : 0)
    : 0;
  const visibleCount =
    bandVisibleCount +
    apiSeries.filter((s) => isSeriesVisible(s.id, isTrendDefaultVisible(s.id))).length;
  const canTurnOff = visibleCount > 1;
  const bandsAllTrue = isOverlayBands ? (bandAYVisible && bandNYVisible) : bandVisible;
  const isDefault =
    (!hasBandData || bandsAllTrue) &&
    apiSeries.every((s) => isSeriesVisible(s.id, isTrendDefaultVisible(s.id)) === isTrendDefaultVisible(s.id));
  const isAllVisible =
    (!hasBandData || bandsAllTrue) &&
    apiSeries.every((s) => isSeriesVisible(s.id, isTrendDefaultVisible(s.id)) === true);
  const bandIsLastVisible = bandVisible && !canTurnOff;
  const bandAYIsLastVisible = bandAYVisible && !canTurnOff;
  const bandNYIsLastVisible = bandNYVisible && !canTurnOff;

  return (
    <>
      {hasBandData && (isOverlayBands && anchorYear ? (
        <>
          <button
            type="button"
            onClick={() => { if (!bandAYIsLastVisible) toggleSeries('bandAY', true); }}
            onMouseEnter={() => setHoveredId('bandAY')}
            onMouseLeave={() => setHoveredId(null)}
            aria-pressed={bandAYVisible}
            title={bandAYIsLastVisible ? 'At least one series must stay visible' : undefined}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition-colors cursor-pointer select-none ${bandAYVisible
              ? 'bg-surface border-border text-text-primary hover:border-primary-400'
              : 'bg-surface/60 border-border/50 text-text-secondary opacity-55'
              }`}
          >
            <span
              className="w-3 h-2 rounded-[2px] border inline-block shrink-0"
              style={{ backgroundColor: BAND_AY_FILL, borderColor: BAND_AY_EDGE }}
            />
            <span className={bandAYVisible ? '' : 'line-through'}>{charts.series.bandYear(anchorYear)}</span>
          </button>
          <button
            type="button"
            onClick={() => { if (!bandNYIsLastVisible) toggleSeries('bandNY', true); }}
            onMouseEnter={() => setHoveredId('bandNY')}
            onMouseLeave={() => setHoveredId(null)}
            aria-pressed={bandNYVisible}
            title={bandNYIsLastVisible ? 'At least one series must stay visible' : undefined}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition-colors cursor-pointer select-none ${bandNYVisible
              ? 'bg-surface border-border text-text-primary hover:border-primary-400'
              : 'bg-surface/60 border-border/50 text-text-secondary opacity-55'
              }`}
          >
            <span
              className="w-3 h-2 rounded-[2px] border inline-block shrink-0"
              style={{ backgroundColor: BAND_NY_FILL, borderColor: BAND_NY_EDGE }}
            />
            <span className={bandNYVisible ? '' : 'line-through'}>{charts.series.bandYear(anchorYear + 1)}</span>
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => { if (!bandIsLastVisible) toggleSeries('band', true); }}
          onMouseEnter={() => setHoveredId('band')}
          onMouseLeave={() => setHoveredId(null)}
          aria-pressed={bandVisible}
          title={bandIsLastVisible ? 'At least one series must stay visible' : undefined}
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition-colors cursor-pointer select-none ${bandVisible
            ? 'bg-surface border-border text-text-primary hover:border-primary-400'
            : 'bg-surface/60 border-border/50 text-text-secondary opacity-55'
            }`}
        >
          <span
            className="w-3 h-2 rounded-[2px] border inline-block shrink-0"
            style={{ backgroundColor: COLORS.bandFill, borderColor: COLORS.bandEdge }}
          />
          <span className={bandVisible ? '' : 'line-through'}>{charts.series.band}</span>
        </button>
      ))}

      {apiSeries.map((s) => {
        const defaultVis = isTrendDefaultVisible(s.id);
        const visible = isSeriesVisible(s.id, defaultVis);
        const isLastVisible = visible && !canTurnOff;
        const color = getSeriesColor(s.id);
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => { if (!isLastVisible) toggleSeries(s.id, defaultVis); }}
            onMouseEnter={() => setHoveredId(s.id)}
            onMouseLeave={() => setHoveredId(null)}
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
                  borderStyle: s.kind === 'forecast' ? 'dashed' : 'solid',
                }}
              />
            </span>
            <span className={visible ? '' : 'line-through'}>{getTrendSeriesLabel(s, overlayMode, anchorYear)}</span>
          </button>
        );
      })}

      {apiSeries.length > 0 && (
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
      )}
    </>
  );
};

interface ForecastLineSeriesPopoverProps {
  apiSeries: ForecastLineSeriesItem[];
  hasBandData: boolean;
  visibility: ForecastLineVisibilityState;
  overlayMode?: boolean;
  anchorYear?: number;
}

export const ForecastLineSeriesPopover: React.FC<ForecastLineSeriesPopoverProps> = ({
  apiSeries,
  hasBandData,
  visibility,
  overlayMode,
  anchorYear,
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

  if (apiSeries.length === 0 && !hasBandData) return null;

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
        <div className="absolute right-0 top-full mt-1 z-30 w-80 max-h-[240px] overflow-y-auto bg-surface border border-border rounded-card shadow-lg p-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <SeriesChipsList
            apiSeries={apiSeries}
            hasBandData={hasBandData}
            visibility={visibility}
            overlayMode={overlayMode}
            anchorYear={anchorYear}
          />
        </div>
      )}
    </div>
  );
};

interface ForecastLineChartProps {
  data?: ForecastLinePoint[];
  forecastLines?: ForecastLinesResponse;
  isLoading?: boolean;
  isError?: boolean;
  statusCode?: number;
  onRetry?: () => void;
  isFullscreen?: boolean;
  visibility?: ForecastLineVisibilityState;
}

const CustomLineXAxisTick = (props: any) => {
  const { x, y, payload, formattedMap } = props as {
    x: number;
    y: number;
    payload?: { value?: string };
    formattedMap?: Map<string, FormattedTimeLabel>;
  };
  const val = String(payload?.value || '');
  const splitTooltip = getStraddlingTooltip(val);
  const formatted = formattedMap?.get(val);
  const line1 = formatted?.line1 ?? val;
  const line2 = formatted?.line2;

  return (
    <g transform={`translate(${x},${y})`}>
      <title>{splitTooltip || val}</title>
      <text
        x={0}
        y={0}
        textAnchor="middle"
        fill={splitTooltip ? 'var(--color-warning)' : COLORS.axis}
        fontSize={11}
        fontWeight={splitTooltip ? 600 : 400}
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

export const ForecastLineChart: React.FC<ForecastLineChartProps> = ({
  data = [],
  forecastLines,
  isLoading = false,
  isError = false,
  statusCode,
  onRetry,
  isFullscreen = false,
  visibility,
}) => {
  const { charts } = labels;
  const { productLevel, scope, apg, measure, currency, timeGrain, compare, snapshotId } = useViewStore();
  const { scenarios } = useScenarioStore();
  const { data: snapshots = [] } = useSnapshots();
  const activeSnapshot = snapshotId ? getSnapshotById(snapshotId) : undefined;
  const measureLabel = formatMeasureAxisUnit(measure, currency);

  const [zoomRange, setZoomRange] = useState<[number, number]>([0, 100]);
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
  const apiSeries = forecastLines?.series ?? [];
  const internalVisibility = useForecastLineVisibility(apiSeries);
  const activeVisibility = visibility ?? internalVisibility;
  const { hoveredId, setHoveredId, isSeriesVisible } = activeVisibility;

  // Reset zoom on level/filter/measure change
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

  const isComparing = compare.on && Boolean(compare.b);
  const hasApiSeries = !isComparing && apiSeries.length > 0 && (forecastLines?.x.length ?? 0) > 0;

  if (!hasApiSeries && (!data || data.length === 0)) {
    return <ChartEmptyState />;
  }

  const baseCompareToken = compare.a || snapshotId || labels.header.compare.defaultCycle;
  const nameA = isComparing
    ? resolveCompareItemLabel(baseCompareToken, snapshots, scenarios)
    : (data[0]?.aName || 'Current cycle');
  const nameB = isComparing
    ? resolveCompareItemLabel(compare.b, snapshots, scenarios)
    : (data[0]?.bName || compare.b);
  const bandVisible = isSeriesVisible('band', true);
  const bandAYVisible = isSeriesVisible('bandAY', true);
  const bandNYVisible = isSeriesVisible('bandNY', true);
  const hasBandData = data.length > 0;

  const currentPeriodIndex = forecastLines?.currentPeriodIndex ?? -1;
  const lastActualIndex = currentPeriodIndex > 0 ? currentPeriodIndex - 1 : currentPeriodIndex === 0 ? -1 : (forecastLines?.x.length ?? 0) - 1;
  const overlayMode = Boolean(forecastLines?.overlayMode);
  const anchorYear = forecastLines?.anchorYear;

  const bandByTime = new Map(data.map((d) => [d.time, d]));
  const afSeries = apiSeries.find((s) => s.id === 'af');

  const chartData: Record<string, any>[] = hasApiSeries
    ? forecastLines!.x.map((time, idx) => {
      const pt = bandByTime.get(time);
      const row: Record<string, any> = { time };
      const isForecastPeriod = currentPeriodIndex >= 0 ? idx >= currentPeriodIndex : true;
      row.isForecastPeriod = isForecastPeriod;

      if (pt) {
        if (isForecastPeriod) {
          row.band = [pt.worstCase, pt.bestCase];
          row.bandUpper = pt.bestCase;
          row.bandLower = pt.worstCase;
        } else if (idx === lastActualIndex && currentPeriodIndex >= 0) {
          const afVal = afSeries?.values[idx] ?? pt.forecast;
          row.band = afVal != null ? [afVal, afVal] : null;
          row.bandUpper = afVal ?? null;
          row.bandLower = afVal ?? null;
        } else {
          row.band = null;
          row.bandUpper = null;
          row.bandLower = null;
        }
        row.worstCase = pt.worstCase;
        row.bestCase = pt.bestCase;
      }

      for (const s of apiSeries) {
        const v = s.values[idx] ?? null;
        row[s.id] = v;
        if (s.id !== 'actualsPY1' && s.id !== 'actualsPY2') {
          row[`${s.id}_actual`] = idx <= lastActualIndex ? v : null;
          row[`${s.id}_forecast`] = idx >= Math.max(0, lastActualIndex) && currentPeriodIndex >= 0 ? v : null;
        }

        if (overlayMode && s.kind === 'forecast') {
          const isNY = s.id === 'selectedNY' || s.id === 'totalAheadNY';
          const oppVal = isNY
            ? (forecastLines?.nyOpportunity?.[idx] ?? null)
            : isForecastPeriod
              ? (forecastLines?.opportunity?.[idx] ?? (pt ? pt.bestCase - pt.forecast : null))
              : null;
          const riskVal = isNY
            ? (forecastLines?.nyRisk?.[idx] ?? null)
            : isForecastPeriod
              ? (forecastLines?.risk?.[idx] ?? (pt ? pt.worstCase - pt.forecast : null))
              : null;

          row[`opp_${s.id}`] = oppVal;
          row[`risk_${s.id}`] = riskVal;

          if (isNY) {
            if (v != null && oppVal != null && riskVal != null) {
              row[`band_${s.id}`] = [v + riskVal, v + oppVal];
              row[`bandUpper_${s.id}`] = v + oppVal;
              row[`bandLower_${s.id}`] = v + riskVal;
            } else {
              row[`band_${s.id}`] = null;
              row[`bandUpper_${s.id}`] = null;
              row[`bandLower_${s.id}`] = null;
            }
          } else if (isForecastPeriod && v != null && oppVal != null && riskVal != null) {
            row[`band_${s.id}`] = [v + riskVal, v + oppVal];
            row[`bandUpper_${s.id}`] = v + oppVal;
            row[`bandLower_${s.id}`] = v + riskVal;
          } else if (idx === lastActualIndex && currentPeriodIndex >= 0 && v != null) {
            row[`band_${s.id}`] = [v, v];
            row[`bandUpper_${s.id}`] = v;
            row[`bandLower_${s.id}`] = v;
          } else {
            row[`band_${s.id}`] = null;
            row[`bandUpper_${s.id}`] = null;
            row[`bandLower_${s.id}`] = null;
          }
        }
      }
      return row;
    })
    : data.map((d) => ({
      time: d.time,
      forecast: d.forecast,
      band: [d.worstCase, d.bestCase],
      bandUpper: d.bestCase,
      bandLower: d.worstCase,
      worstCase: d.worstCase,
      bestCase: d.bestCase,
      seriesA: d.seriesA !== undefined ? d.seriesA : d.forecast,
      seriesB: d.seriesB,
      delta: d.delta,
    }));

  const allVals = hasApiSeries
    ? [
      ...(bandVisible && !overlayMode
        ? data.flatMap((d) => [d.worstCase, d.bestCase].filter((v): v is number => typeof v === 'number'))
        : []),
      ...((bandAYVisible || bandNYVisible) && overlayMode
        ? apiSeries
            .filter((s) =>
              s.kind === 'forecast' &&
              isSeriesVisible(s.id, isTrendDefaultVisible(s.id)) &&
              (isNySeriesId(s.id) ? bandNYVisible : bandAYVisible)
            )
            .flatMap((s) =>
              chartData.flatMap((r) =>
                [r[`bandLower_${s.id}`], r[`bandUpper_${s.id}`]].filter((v): v is number => typeof v === 'number')
              )
            )
        : []),
      ...apiSeries
        .filter((s) => isSeriesVisible(s.id, isTrendDefaultVisible(s.id)))
        .flatMap((s) => s.values.filter((v): v is number => typeof v === 'number')),
    ]
    : data.flatMap((d) =>
      (isComparing
        ? [d.seriesA, d.seriesB]
        : [d.forecast, d.worstCase, d.bestCase, d.seriesA, d.seriesB]
      ).filter((v): v is number => typeof v === 'number')
    );
  const minVal = allVals.length ? Math.min(...allVals) : 0;
  const maxVal = allVals.length ? Math.max(...allVals) : 100;
  const naturalMin = Math.max(0, Math.floor(minVal * 0.9));
  const naturalMax = Math.ceil(maxVal * 1.05);

  const isZoomed = zoomRange[0] > 0 || zoomRange[1] < 100;
  const yMin = Math.round(naturalMin + (naturalMax - naturalMin) * (zoomRange[0] / 100));
  const yMax = Math.max(yMin + 1, Math.round(naturalMin + (naturalMax - naturalMin) * (zoomRange[1] / 100)));

  const timeLabels = chartData.map((d) => String(d.time ?? ''));
  const formattedLabels = formatTimeAxisLabels(timeLabels, { hideYear: overlayMode });
  const { needsScroll, minPlotWidth } = computeTimeAxisScroll(
    chartData.length,
    plotContainerWidth
  );

  const compactLineItemsAll: CompactLegendItem[] = isComparing
    ? [
      { id: 'compareA', label: nameA, color: 'var(--color-compare-a)', kind: 'line' },
      { id: 'compareB', label: nameB, color: 'var(--color-compare-b)', kind: 'line' },
    ]
    : hasApiSeries
      ? apiSeries
          .filter((s) => isSeriesVisible(s.id, isTrendDefaultVisible(s.id)))
          .map((s) => ({
            id: s.id,
            label: getTrendSeriesLabel(s, overlayMode, anchorYear),
            color: getSeriesColor(s.id),
            kind: (s.kind === 'forecast' ? 'dashed-line' : 'line') as CompactLegendItem['kind'],
          }))
      : [{ id: 'forecast', label: charts.series.forecastLine, color: COLORS.forecast, kind: 'line' }];
  const compactBandItems: CompactLegendItem[] = !isComparing && hasApiSeries && hasBandData
    ? (overlayMode && anchorYear
      ? [
        ...(bandAYVisible ? [{
          id: 'bandAY',
          label: charts.series.bandYear(anchorYear),
          color: BAND_AY_FILL,
          bandEdgeColor: BAND_AY_EDGE,
          kind: 'band' as const,
        }] : []),
        ...(bandNYVisible ? [{
          id: 'bandNY',
          label: charts.series.bandYear(anchorYear + 1),
          color: BAND_NY_FILL,
          bandEdgeColor: BAND_NY_EDGE,
          kind: 'band' as const,
        }] : []),
      ]
      : bandVisible
        ? [{
          id: 'band',
          label: charts.series.band,
          color: COLORS.bandFill,
          bandEdgeColor: COLORS.bandEdge,
          kind: 'band' as const,
        }]
        : [])
    : [];
  const compactWithDraft = compactLineItemsAll.find((i) => i.id === 'with_draft');
  const compactBaseItems = compactLineItemsAll.filter((i) => i.id !== 'with_draft');
  const compactLegendItems = compactWithDraft
    ? [...compactBaseItems.slice(0, 4), compactWithDraft]
    : compactBaseItems.slice(0, 5);
  const compactOverflow = Math.max(0, compactLineItemsAll.length - compactLegendItems.length);
  const compactCombinedItems = [...compactLegendItems, ...compactBandItems];
  const compactLegendTiers: CompactLegendTier[] | undefined =
    !isComparing && hasApiSeries && overlayMode && anchorYear
      ? (() => {
          const baseTiers = charts.trendLegendTiers(anchorYear).map((tierMap) => ({
            items: compactCombinedItems.map((item) => ({
              ...item,
              label: tierMap[item.id] ?? item.label,
            })),
          }));
          const lastTier = baseTiers[baseTiers.length - 1];
          return [...baseTiers, { items: lastTier.items, gapPx: 8 }];
        })()
      : undefined;

  return (
    <div className="w-full h-full flex flex-col relative min-h-0">
      {!isComparing && forecastLines?.draftMeta?.outsideView && (
        <div
          role="status"
          className="mb-1 inline-flex self-start items-center gap-1.5 px-2 py-0.5 rounded-full border border-warning/40 bg-warning-bg text-warning text-[10px] font-medium shrink-0"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />
          <span>{labels.charts.draftOutsideView}</span>
        </div>
      )}
      {!isFullscreen && (
        <CompactLegendRow
          items={compactCombinedItems}
          tiers={compactLegendTiers}
          overflowCount={compactOverflow}
          onOpenSeries={!isComparing && (hasApiSeries || hasBandData) ? () => activeVisibility.setPopoverOpen(true) : undefined}
        />
      )}
      <div className="flex-1 flex flex-row relative min-h-0">
        {/* Zoomed chip */}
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

        {/* Main chart area */}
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
                margin={isFullscreen ? { top: 8, right: 16, left: 0, bottom: 2 } : { top: 4, right: 18, left: 0, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                <XAxis
                  dataKey="time"
                  interval={0}
                  height={formattedLabels.hasTwoLines ? 32 : 24}
                  tick={<CustomLineXAxisTick formattedMap={formattedLabels.map} />}
                  tickLine={false}
                  axisLine={{ stroke: COLORS.grid }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: COLORS.axis }}
                  tickLine={false}
                  axisLine={{ stroke: COLORS.grid }}
                  tickFormatter={(val) => formatCompactNumber(val, { isNeutral: true, measure, currency })}
                  domain={isZoomed ? [yMin, yMax] : ['auto', 'auto']}
                  allowDataOverflow={true}
                  name={labels.charts.axisForecast(measureLabel)}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload;
                      const straddlingTooltip = getStraddlingTooltip(label);

                      if (isComparing) {
                        const valA = item.seriesA !== undefined ? item.seriesA : item.forecast;
                        const valB = item.seriesB;
                        const delta = item.delta;
                        const pct = valA && delta !== null ? ((delta / Math.abs(valA)) * 100).toFixed(1) : null;
                        const isDeltaPos = delta !== null && delta >= 0;

                        return (
                          <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1.5 z-50">
                            <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-2">
                              <span>{label}</span>
                              <span className="text-[10px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                                Compare
                              </span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="font-medium flex items-center gap-1.5" style={{ color: 'var(--color-compare-a)' }}>
                                <span
                                  className="w-2 h-2 rounded-full inline-block"
                                  style={{ backgroundColor: 'var(--color-compare-a)' }}
                                />
                                {nameA}:
                              </span>
                              <span className="font-bold tabular-nums">
                                {valA !== null && valA !== undefined ? formatCompactNumber(valA, { isNeutral: true, measure, currency }) : '–'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="font-medium flex items-center gap-1.5" style={{ color: 'var(--color-compare-b)' }}>
                                <span
                                  className="w-2 h-2 rounded-full inline-block"
                                  style={{ backgroundColor: 'var(--color-compare-b)' }}
                                />
                                {nameB}:
                              </span>
                              <span className="font-bold tabular-nums">
                                {valB !== null && valB !== undefined ? formatCompactNumber(valB, { isNeutral: true, measure, currency }) : '–'}
                              </span>
                            </div>
                            {delta !== null && delta !== undefined && (
                              <div className={`pt-1 border-t border-border flex justify-between gap-4 font-bold ${isDeltaPos ? 'text-positive' : 'text-negative'
                                }`}>
                                <span>Delta (B - A):</span>
                                <span className="tabular-nums">
                                  {isDeltaPos ? '+' : ''}{formatCompactNumber(delta, { measure, currency })} {pct ? `(${isDeltaPos ? '+' : ''}${pct}%)` : ''}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      }

                      if (hasApiSeries) {
                        const visibleSeries = apiSeries.filter((s) => isSeriesVisible(s.id, isTrendDefaultVisible(s.id)));
                        const displayLabel = overlayMode
                          ? (formattedLabels.map.get(String(label ?? ''))?.line1 ?? label)
                          : label;
                        const afVal = typeof item.af === 'number' ? item.af : null;
                        const py1Val = typeof item.actualsPY1 === 'number' ? item.actualsPY1 : null;
                        const nyVal = typeof item.selectedNY === 'number' ? item.selectedNY : null;
                        const curBase = afVal ?? (typeof item.selected === 'number' ? item.selected : null);
                        const growthCurVsPy =
                          afVal !== null && py1Val !== null && py1Val !== 0
                            ? ((afVal - py1Val) / Math.abs(py1Val)) * 100
                            : null;
                        const growthNyVsCur =
                          nyVal !== null && curBase !== null && curBase !== 0
                            ? ((nyVal - curBase) / Math.abs(curBase)) * 100
                            : null;
                        return (
                          <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1.5 z-50">
                            <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span>{displayLabel}</span>
                                {!overlayMode && (
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${item.isForecastPeriod
                                      ? 'bg-primary-50 text-primary-700 border-primary-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                                      }`}
                                  >
                                    {item.isForecastPeriod ? 'Forecast' : 'Actual'}
                                  </span>
                                )}
                              </div>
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
                            {visibleSeries.map((s) => {
                              const val = item[s.id];
                              const color = getSeriesColor(s.id);
                              const isNY = isNySeriesId(s.id);
                              const rowLabel = getTrendSeriesLabel(s, overlayMode, anchorYear);
                              const rowOpp = item[`opp_${s.id}`];
                              const rowRisk = item[`risk_${s.id}`];
                              const showOppRisk =
                                overlayMode &&
                                s.kind === 'forecast' &&
                                (isNY || item.isForecastPeriod) &&
                                typeof rowOpp === 'number' &&
                                typeof rowRisk === 'number';
                              return (
                                <div key={s.id} className="space-y-0.5">
                                  <div className="flex justify-between gap-4 items-center">
                                    <span className="flex items-center gap-1.5 text-text-primary">
                                      <span
                                        className="w-2 h-2 rounded-full inline-block shrink-0"
                                        style={{ backgroundColor: color }}
                                      />
                                      <span>{rowLabel}:</span>
                                    </span>
                                    <span className="font-semibold tabular-nums">
                                      {val !== null && val !== undefined
                                        ? formatCompactNumber(val, { isNeutral: true, measure, currency })
                                        : '–'}
                                    </span>
                                  </div>
                                  {showOppRisk && (
                                    <div className="pl-3.5 text-[11px] text-text-secondary tabular-nums">
                                      {charts.tooltip.oppRisk(
                                        formatCompactNumber(rowOpp, { isNeutral: true, measure, currency }),
                                        formatCompactNumber(Math.abs(rowRisk), { isNeutral: true, measure, currency })
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            {overlayMode && anchorYear && (growthCurVsPy !== null || growthNyVsCur !== null) && (
                              <div className="pt-1 border-t border-border/60 space-y-1">
                                {growthCurVsPy !== null && (
                                  <div className="flex justify-between gap-4">
                                    <span className="text-text-secondary">
                                      {charts.tooltip.yoyGrowth(anchorYear, anchorYear - 1)}:
                                    </span>
                                    <span
                                      className={`font-semibold tabular-nums ${growthCurVsPy >= 0 ? 'text-positive' : 'text-negative'}`}
                                    >
                                      {growthCurVsPy >= 0 ? '+' : ''}{growthCurVsPy.toFixed(1)}%
                                    </span>
                                  </div>
                                )}
                                {growthNyVsCur !== null && (
                                  <div className="flex justify-between gap-4">
                                    <span className="text-text-secondary">
                                      {charts.tooltip.yoyGrowth(anchorYear + 1, anchorYear)}:
                                    </span>
                                    <span
                                      className={`font-semibold tabular-nums ${growthNyVsCur >= 0 ? 'text-positive' : 'text-negative'}`}
                                    >
                                      {growthNyVsCur >= 0 ? '+' : ''}{growthNyVsCur.toFixed(1)}%
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}
                            {!overlayMode && bandVisible && item.isForecastPeriod && item.bestCase !== undefined && item.worstCase !== undefined && (
                              <div className="pt-1 border-t border-border/60 space-y-1">
                                <div className="flex justify-between gap-4">
                                  <span style={{ color: COLORS.positive }}>{charts.tooltip.bestCase}:</span>
                                  <span className="font-semibold tabular-nums">
                                    {formatCompactNumber(item.bestCase, { isNeutral: true, measure, currency })}
                                  </span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span style={{ color: COLORS.negative }}>{charts.tooltip.worstCase}:</span>
                                  <span className="font-semibold tabular-nums">
                                    {formatCompactNumber(item.worstCase, { isNeutral: true, measure, currency })}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1.5 z-50">
                          <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-2">
                            <span>{label}</span>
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
                          <div className="flex justify-between gap-4">
                            <span style={{ color: COLORS.positive }}>{charts.tooltip.bestCase}:</span>
                            <span className="font-semibold tabular-nums">{formatCompactNumber(item.bestCase, { isNeutral: true, measure, currency })}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="font-semibold text-text-primary">{charts.tooltip.forecast}:</span>
                            <span className="font-bold tabular-nums">{formatCompactNumber(item.forecast, { isNeutral: true, measure, currency })}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span style={{ color: COLORS.negative }}>{charts.tooltip.worstCase}:</span>
                            <span className="font-semibold tabular-nums">{formatCompactNumber(item.worstCase, { isNeutral: true, measure, currency })}</span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                {isComparing && (
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ fontSize: '11px', paddingBottom: '8px' }}
                    formatter={(value) => <span className="text-text-secondary text-xs">{value}</span>}
                  />
                )}

                {/* In compare mode: A solid, B dashed */}
                {isComparing ? (
                  <>
                    <Line
                      name={nameA}
                      type="monotone"
                      dataKey="seriesA"
                      stroke="var(--color-compare-a)"
                      strokeWidth={2.5}
                      connectNulls={false}
                      dot={{ r: 3, fill: 'var(--color-compare-a)', strokeWidth: 1 }}
                      activeDot={{ r: 5, fill: 'var(--color-compare-a)' }}
                    />
                    <Line
                      name={nameB}
                      type="monotone"
                      dataKey="seriesB"
                      stroke="var(--color-compare-b)"
                      strokeWidth={2.5}
                      strokeDasharray="5 5"
                      connectNulls={false}
                      dot={{ r: 3, fill: 'var(--color-compare-b)', strokeWidth: 1 }}
                      activeDot={{ r: 5, fill: 'var(--color-compare-b)' }}
                    />
                  </>
                ) : (
                  <>
                    {/* Actuals zone light neutral tint; forecast periods remain plain white (non-overlay only) */}
                    {!overlayMode && hasApiSeries && lastActualIndex >= 0 && chartData.length > 0 && (
                      <ReferenceArea
                        x1={chartData[0].time}
                        x2={chartData[Math.min(lastActualIndex, chartData.length - 1)].time}
                        fill="var(--color-chart-actuals-bg)"
                        fillOpacity={1}
                        ifOverflow="extendDomain"
                        label={{
                          value: 'Actuals',
                          position: 'insideTopLeft',
                          fill: 'var(--color-text-secondary)',
                          fontSize: 11,
                        }}
                      />
                    )}

                    {/* "Today" / "Last actual" marker at the actual/forecast boundary (non-overlay only) */}
                    {!overlayMode && hasApiSeries && lastActualIndex >= 0 && currentPeriodIndex > 0 && currentPeriodIndex < chartData.length && (
                      <ReferenceLine
                        x={chartData[lastActualIndex].time}
                        stroke="var(--color-border-strong)"
                        strokeDasharray="3 3"
                        strokeWidth={1}
                        label={{
                          value: activeSnapshot?.frozen ? charts.lastActual : 'Today',
                          position: 'insideTopRight',
                          fill: 'var(--color-text-secondary)',
                          fontSize: 10,
                        }}
                      />
                    )}

                    {/* "Last actual" cutoff marker when clamped snapshot horizon starts right after actualsCutoff */}
                    {activeSnapshot?.frozen && hasApiSeries && lastActualIndex < 0 && chartData.length > 0 && (
                      <ReferenceLine
                        x={chartData[0].time}
                        stroke="var(--color-border-strong)"
                        strokeDasharray="3 3"
                        strokeWidth={1.5}
                        label={{
                          value: labels.snapshot.lastActualWithCutoff(
                            formatYmShort(activeSnapshot.actualsCutoff)
                          ),
                          position: 'insideTopLeft',
                          fill: 'var(--color-text-secondary)',
                          fontSize: 10,
                          fontWeight: 500,
                        }}
                      />
                    )}

                    {/* "Last actual" marker & top-edge label in overlay mode */}
                    {overlayMode &&
                      hasApiSeries &&
                      lastActualIndex >= 0 &&
                      isSeriesVisible('af', isTrendDefaultVisible('af')) &&
                      chartData[lastActualIndex]?.af != null && (
                        <>
                          <ReferenceLine
                            x={chartData[lastActualIndex].time}
                            stroke="var(--color-border-strong)"
                            strokeDasharray="3 3"
                            strokeWidth={1}
                            strokeOpacity={0.5}
                            label={{
                              value: charts.lastActual,
                              position: 'insideTopRight',
                              fill: 'var(--color-text-secondary)',
                              fontSize: 10,
                              fontWeight: 500,
                            }}
                          />
                          <ReferenceDot
                            x={chartData[lastActualIndex].time}
                            y={chartData[lastActualIndex].af}
                            r={4.5}
                            fill={getSeriesColor('af')}
                            stroke="#ffffff"
                            strokeWidth={1.5}
                            ifOverflow="extendDomain"
                          />
                        </>
                      )}

                    {/* Shaded band between worst and best case */}
                    {hasBandData && (
                      overlayMode && hasApiSeries ? (
                        (bandAYVisible || bandNYVisible) && (
                          <>
                            {apiSeries
                              .filter((s) =>
                                s.kind === 'forecast' &&
                                isSeriesVisible(s.id, isTrendDefaultVisible(s.id)) &&
                                (isNySeriesId(s.id) ? bandNYVisible : bandAYVisible)
                              )
                              .map((s) => {
                                const bandColor = getSeriesColor(s.id);
                                const isNY = isNySeriesId(s.id);
                                const bandKey = isNY ? 'bandNY' : 'bandAY';
                                const isHighlighted = hoveredId === bandKey || hoveredId === s.id;
                                const isDimmed = hoveredId !== null && !isHighlighted;
                                const fillOpacity = isNY
                                  ? (isHighlighted ? 0.11 : isDimmed ? 0.025 : 0.06)
                                  : (isHighlighted ? 0.18 : isDimmed ? 0.04 : 0.10);
                                const strokeOpacity = isNY
                                  ? (isDimmed ? 0.12 : 0.30)
                                  : (isDimmed ? 0.20 : 0.50);
                                const bandName = anchorYear
                                  ? charts.series.bandYear(isNY ? anchorYear + 1 : anchorYear)
                                  : charts.series.band;
                                return (
                                  <React.Fragment key={`band_${s.id}`}>
                                    <Area
                                      name={bandName}
                                      type="monotone"
                                      dataKey={`band_${s.id}`}
                                      stroke="none"
                                      fill={bandColor}
                                      fillOpacity={fillOpacity}
                                      activeDot={false}
                                      isAnimationActive={false}
                                      connectNulls={false}
                                    />
                                    <Line
                                      type="monotone"
                                      dataKey={`bandUpper_${s.id}`}
                                      stroke={bandColor}
                                      strokeWidth={1}
                                      strokeDasharray="4 3"
                                      strokeOpacity={strokeOpacity}
                                      dot={false}
                                      activeDot={false}
                                      legendType="none"
                                      isAnimationActive={false}
                                      connectNulls={false}
                                    />
                                    <Line
                                      type="monotone"
                                      dataKey={`bandLower_${s.id}`}
                                      stroke={bandColor}
                                      strokeWidth={1}
                                      strokeDasharray="4 3"
                                      strokeOpacity={strokeOpacity}
                                      dot={false}
                                      activeDot={false}
                                      legendType="none"
                                      isAnimationActive={false}
                                      connectNulls={false}
                                    />
                                  </React.Fragment>
                                );
                              })}
                          </>
                        )
                      ) : bandVisible ? (
                        <>
                          <Area
                            name={charts.series.band}
                            type="monotone"
                            dataKey="band"
                            stroke="none"
                            fill="var(--color-chart-band-area)"
                            fillOpacity={hoveredId === 'band' ? 0.22 : hoveredId ? 0.05 : 0.14}
                            activeDot={false}
                            isAnimationActive={false}
                            connectNulls={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="bandUpper"
                            stroke="var(--color-chart-band-area)"
                            strokeWidth={1}
                            strokeDasharray="4 3"
                            strokeOpacity={hoveredId && hoveredId !== 'band' ? 0.25 : 0.75}
                            dot={false}
                            activeDot={false}
                            legendType="none"
                            isAnimationActive={false}
                            connectNulls={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="bandLower"
                            stroke="var(--color-chart-band-area)"
                            strokeWidth={1}
                            strokeDasharray="4 3"
                            strokeOpacity={hoveredId && hoveredId !== 'band' ? 0.25 : 0.75}
                            dot={false}
                            activeDot={false}
                            legendType="none"
                            isAnimationActive={false}
                            connectNulls={false}
                          />
                        </>
                      ) : null
                    )}

                    {hasApiSeries ? (
                      <>
                        {/* Non-af series rendered first so af draws on top */}
                        {[
                          ...apiSeries.filter((s) => s.id !== 'af' && isSeriesVisible(s.id, isTrendDefaultVisible(s.id))),
                          ...apiSeries.filter((s) => s.id === 'af' && isSeriesVisible(s.id, isTrendDefaultVisible(s.id))),
                        ].map((s) => {
                          const color = getSeriesColor(s.id);
                          const lineStyle = getSeriesLineStyle(s.id);
                          const isHero = s.id === 'af';
                          const isHovered = hoveredId === s.id;
                          const isDimmed = hoveredId !== null && !isHovered;
                          const opacity = isDimmed ? 0.25 : 1;
                          const strokeW = lineStyle.strokeWidth + (isHovered ? 0.5 : 0);
                          const markerR = isHero ? (isHovered ? 3.5 : 2.8) : (isHovered ? 3.2 : 2.6);
                          const isAlwaysActual = s.id === 'actualsPY1' || s.id === 'actualsPY2';
                          const isAlwaysForecast =
                            s.id === 'selectedNY' || s.id === 'totalAheadNY' || s.id === 'selected';
                          const seriesLabel = getTrendSeriesLabel(s, overlayMode, anchorYear);

                          const renderActualDot = (dotProps: any) => {
                            if (dotProps.cx == null || dotProps.cy == null || dotProps.value == null) {
                              return <g key={dotProps.key} />;
                            }
                            return renderSeriesMarker(s.id, dotProps.cx, dotProps.cy, color, opacity, markerR, dotProps.key, false);
                          };

                          const renderForecastOnlyDot = (dotProps: any) => {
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
                            const isHollow =
                              isAlwaysForecast ||
                              (!isAlwaysActual && currentPeriodIndex >= 0 && dotProps.index >= currentPeriodIndex);
                            return renderSeriesMarker(s.id, dotProps.cx, dotProps.cy, color, 1, 4.5, dotProps.key, isHollow);
                          };

                          if (isAlwaysActual) {
                            return (
                              <Line
                                key={s.id}
                                name={seriesLabel}
                                type="monotone"
                                dataKey={s.id}
                                stroke={color}
                                strokeWidth={strokeW}
                                strokeOpacity={opacity}
                                connectNulls={false}
                                isAnimationActive={false}
                                onMouseEnter={() => setHoveredId(s.id)}
                                onMouseLeave={() => setHoveredId(null)}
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
                                dataKey={s.id}
                                stroke={color}
                                strokeWidth={strokeW}
                                strokeOpacity={opacity}
                                strokeDasharray={lineStyle.strokeDasharray}
                                connectNulls={false}
                                isAnimationActive={false}
                                onMouseEnter={() => setHoveredId(s.id)}
                                onMouseLeave={() => setHoveredId(null)}
                                dot={renderForecastOnlyDot}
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
                                  dataKey={`${s.id}_actual`}
                                  stroke={color}
                                  strokeWidth={strokeW}
                                  strokeOpacity={opacity}
                                  connectNulls={false}
                                  isAnimationActive={false}
                                  onMouseEnter={() => setHoveredId(s.id)}
                                  onMouseLeave={() => setHoveredId(null)}
                                  dot={renderActualDot}
                                  activeDot={renderActiveDot}
                                />
                              )}
                              {currentPeriodIndex >= 0 && (
                                <Line
                                  key={`${s.id}_forecast`}
                                  name={seriesLabel}
                                  type="monotone"
                                  dataKey={`${s.id}_forecast`}
                                  stroke={color}
                                  strokeWidth={strokeW}
                                  strokeOpacity={opacity}
                                  strokeDasharray={lineStyle.strokeDasharray}
                                  connectNulls={false}
                                  isAnimationActive={false}
                                  onMouseEnter={() => setHoveredId(s.id)}
                                  onMouseLeave={() => setHoveredId(null)}
                                  dot={renderForecastDot}
                                  activeDot={renderActiveDot}
                                />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </>
                    ) : (
                      <Line
                        name={charts.series.forecastLine}
                        type="monotone"
                        dataKey="forecast"
                        stroke={COLORS.forecast}
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: COLORS.forecast, strokeWidth: 1 }}
                        activeDot={{ r: 5, fill: COLORS.forecast }}
                      />
                    )}
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Vertical Y-axis zoom slider */}
        <div className="w-5 shrink-0 h-full flex flex-col items-center justify-center py-2 select-none border-l border-border/40">
          <VerticalZoomSlider zoomRange={zoomRange} onChange={setZoomRange} />
        </div>
      </div>

      {/* Toggleable legend chips below the chart (fullscreen only) */}
      {isFullscreen && !isComparing && (
        <div className="shrink-0 pt-1 mt-0.5 border-t border-border/40 flex flex-wrap items-center gap-1 text-[10px]">
          <SeriesChipsList
            apiSeries={apiSeries}
            hasBandData={hasBandData}
            visibility={activeVisibility}
            overlayMode={overlayMode}
            anchorYear={anchorYear}
          />
        </div>
      )}
    </div>
  );
};
