import React, { useState, useEffect, useRef } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  LabelList,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { DemandLayerId } from '@shared/demandLayers';
import { BuildupCompositionResponse } from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { formatMeasureAxisUnit } from '../header/MeasureSelect';
import { labels } from '../../constants/labels';
import { ChartEmptyState } from './ChartEmptyState';
import { useViewStore } from '../../store/viewStore';
import { VerticalZoomSlider } from './VerticalZoomSlider';
import { getStraddlingTooltip } from '../../utils/weekSplit';
import {
  formatTimeAxisLabels,
  computeTimeAxisScroll,
  FormattedTimeLabel,
} from '../../utils/xAxisLabels';
import { LAYER_COLORS } from '../../constants/demandLayerColors';

const AXIS_COLOR = 'var(--color-text-secondary)';
const GRID_COLOR = 'var(--color-chart-grid)';

const getLayerColor = (id: string): string =>
  LAYER_COLORS[id as DemandLayerId] ?? LAYER_COLORS.other;

const getLayerLabel = (id: string, fallback: string): string =>
  (labels.demandLayers.layers as Record<string, string>)[id] ?? fallback;

interface CompositionComparePickerProps {
  data?: BuildupCompositionResponse;
  value: string | null;
  onChange: (snapshotId: string) => void;
}

export const CompositionComparePicker: React.FC<CompositionComparePickerProps> = ({
  data,
  value,
  onChange,
}) => {
  const options = data?.availableCompareSnapshots ?? [];
  if (options.length === 0) return null;
  const selected = value ?? data?.compareSnapshotId ?? options[options.length - 1].id;

  return (
    <label className="inline-flex items-center gap-1.5 text-[11px] text-text-secondary shrink-0">
      <span className="font-medium select-none">Compare with:</span>
      <select
        aria-label="Compare with snapshot"
        value={selected}
        onChange={(e) => onChange(e.target.value)}
        className="h-[26px] px-1.5 rounded-card border border-border bg-surface text-text-primary text-[11px] font-medium cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-400"
      >
        {[...options].reverse().map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
};

const CustomCompositionXAxisTick = (props: any) => {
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
      <text x={0} y={0} textAnchor="middle" fill={fill} fontSize={11} fontWeight={fontWeight}>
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

const renderPctLabel = (props: any) => {
  const { x, y, value } = props as { x?: number; y?: number; value?: string };
  if (x == null || y == null || !value) return null;
  const fill = value.startsWith('+')
    ? '#059669'
    : value.startsWith('-')
      ? '#dc2626'
      : '#6b7280';
  return (
    <text x={x} y={y - 6} textAnchor="middle" fontSize={10} fontWeight={600} fill={fill}>
      {value}
    </text>
  );
};

interface BuildupCompositionChartProps {
  data?: BuildupCompositionResponse;
  isLoading?: boolean;
  isError?: boolean;
  statusCode?: number;
  onRetry?: () => void;
  isFullscreen?: boolean;
}

export const BuildupCompositionChart: React.FC<BuildupCompositionChartProps> = ({
  data,
  isLoading = false,
  isError = false,
  statusCode,
  onRetry,
  isFullscreen = false,
}) => {
  const { charts } = labels;
  const { productLevel, scope, apg, measure, currency, timeGrain } = useViewStore();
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

  if (!data) {
    return (
      <ChartEmptyState>
        <span>{charts.noData}</span>
      </ChartEmptyState>
    );
  }

  if (!data.compareSnapshotId) {
    return (
      <ChartEmptyState>
        <span>No earlier MRF snapshot available to compare with {data.currentSnapshotId}.</span>
      </ChartEmptyState>
    );
  }

  if (data.x.length === 0) {
    return (
      <ChartEmptyState>
        <span>
          No overlapping forecast periods between {data.compareSnapshotId} and {data.currentSnapshotId} in the selected range.
        </span>
      </ChartEmptyState>
    );
  }

  const layers = data.layers;
  const chartData = data.x.map((time, idx) => {
    const row: Record<string, any> = {
      time,
      prevTotal: data.prevTotals[idx] ?? 0,
      currTotal: data.currTotals[idx] ?? 0,
      pctChange: data.pctChanges[idx],
      pctChangeLabel:
        data.pctChanges[idx] !== null && data.pctChanges[idx] !== undefined
          ? `${data.pctChanges[idx]! > 0 ? '+' : ''}${data.pctChanges[idx]!.toFixed(1)}%`
          : '',
    };
    let prevPos = 0;
    let prevNeg = 0;
    let currPos = 0;
    let currNeg = 0;
    for (const l of layers) {
      const pv = l.prevValues[idx] ?? 0;
      const cv = l.currValues[idx] ?? 0;
      row[`prev_${l.id}`] = pv;
      row[`curr_${l.id}`] = cv;
      if (pv >= 0) prevPos += pv;
      else prevNeg += pv;
      if (cv >= 0) currPos += cv;
      else currNeg += cv;
    }
    row.pairTop = Math.max(prevPos, currPos, 0);
    row._min = Math.min(prevNeg, currNeg, 0);
    return row;
  });

  const maxTotal = Math.max(...chartData.map((r) => r.pairTop as number), 1);
  const minTotal = Math.min(...chartData.map((r) => r._min as number), 0);
  const yDomainMin = minTotal < 0 ? Math.floor(minTotal * 1.05) : 0;
  const yDomainMax = Math.max(1, Math.ceil(maxTotal * 1.14));
  const isZoomed = zoomRange[0] > 0 || zoomRange[1] < 100;
  const yMin = Math.round(yDomainMin + ((yDomainMax - yDomainMin) * zoomRange[0]) / 100);
  const yMax = Math.max(yMin + 1, Math.round(yDomainMin + ((yDomainMax - yDomainMin) * zoomRange[1]) / 100));

  const formattedLabels = formatTimeAxisLabels(data.x);
  const { needsScroll, minPlotWidth } = computeTimeAxisScroll(
    data.x.length,
    plotContainerWidth,
    56
  );

  const fmtVal = (v: number) => formatCompactNumber(v, { isNeutral: true, measure, currency });
  const fmtDiff = (d: number) => `${d > 0 ? '+' : ''}${fmtVal(d)}`;

  return (
    <div className="w-full h-full flex flex-col relative min-h-0">
      <div className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 text-[10px] text-text-secondary">
        {layers.map((l) => (
          <span key={l.id} className="inline-flex items-center gap-1">
            <span
              className="w-2.5 h-2.5 rounded-[2px] inline-block shrink-0"
              style={{ backgroundColor: getLayerColor(l.id) }}
            />
            <span className="text-text-primary">{getLayerLabel(l.id, l.label)}</span>
          </span>
        ))}
        <span className="ml-auto inline-flex items-center gap-2 text-[10px] text-text-secondary">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] inline-block bg-primary-600/40 border border-primary-600/60" />
            <span>{data.compareSnapshotId}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] inline-block bg-primary-600" />
            <span>{data.currentSnapshotId}</span>
          </span>
        </span>
      </div>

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
                barGap={3}
                barCategoryGap="22%"
                margin={{ top: isFullscreen ? 20 : 18, right: 15, left: 0, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
                {minTotal < 0 && <ReferenceLine y={0} stroke={AXIS_COLOR} strokeOpacity={0.45} />}
                <XAxis
                  dataKey="time"
                  interval={0}
                  height={formattedLabels.hasTwoLines ? 32 : 24}
                  tick={<CustomCompositionXAxisTick formattedMap={formattedLabels.map} />}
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
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0].payload;
                    const straddlingTooltip = getStraddlingTooltip(String(label || ''));
                    const prevTotal = Number(item.prevTotal) || 0;
                    const currTotal = Number(item.currTotal) || 0;
                    const totalDiff = currTotal - prevTotal;

                    return (
                      <div className="bg-surface border border-border p-2.5 text-[11px] shadow-md rounded-card space-y-1.5 z-50 min-w-[240px] max-w-[340px]">
                        <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-2">
                          <span>{label}</span>
                          {item.pctChangeLabel && (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                item.pctChange > 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : item.pctChange < 0
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-primary-50 text-text-secondary'
                              }`}
                            >
                              {item.pctChangeLabel}
                            </span>
                          )}
                        </div>
                        {straddlingTooltip && (
                          <div className="text-[10px] text-amber-800 bg-amber-50/50 p-1 rounded font-mono border border-amber-200/50">
                            {straddlingTooltip}
                          </div>
                        )}
                        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-2.5 gap-y-1 items-center">
                          <span className="text-[10px] font-semibold text-text-secondary">Layer</span>
                          <span className="text-[10px] font-semibold text-text-secondary text-right">
                            {data.compareSnapshotId}
                          </span>
                          <span className="text-[10px] font-semibold text-text-secondary text-right">
                            {data.currentSnapshotId}
                          </span>
                          <span className="text-[10px] font-semibold text-text-secondary text-right">
                            Diff
                          </span>
                          {[...layers].reverse().map((l) => {
                            const pv = Number(item[`prev_${l.id}`]) || 0;
                            const cv = Number(item[`curr_${l.id}`]) || 0;
                            const diff = cv - pv;
                            const color = getLayerColor(l.id);
                            return (
                              <React.Fragment key={l.id}>
                                <span className="flex items-center gap-1.5 text-text-primary truncate">
                                  <span
                                    className="w-2 h-2 rounded-[2px] inline-block shrink-0"
                                    style={{ backgroundColor: color }}
                                  />
                                  <span className="truncate">{getLayerLabel(l.id, l.label)}</span>
                                </span>
                                <span className="tabular-nums text-right text-text-secondary">
                                  {fmtVal(pv)}
                                </span>
                                <span className="tabular-nums text-right font-medium text-text-primary">
                                  {fmtVal(cv)}
                                </span>
                                <span
                                  className={`tabular-nums text-right font-medium ${
                                    diff > 0 ? 'text-emerald-700' : diff < 0 ? 'text-rose-700' : 'text-text-secondary'
                                  }`}
                                >
                                  {fmtDiff(diff)}
                                </span>
                              </React.Fragment>
                            );
                          })}
                          <span className="pt-1 border-t border-border font-bold text-text-primary">
                            Total header forecast
                          </span>
                          <span className="pt-1 border-t border-border font-semibold tabular-nums text-right text-text-secondary">
                            {fmtVal(prevTotal)}
                          </span>
                          <span className="pt-1 border-t border-border font-bold tabular-nums text-right text-text-primary">
                            {fmtVal(currTotal)}
                          </span>
                          <span
                            className={`pt-1 border-t border-border font-bold tabular-nums text-right ${
                              totalDiff > 0 ? 'text-emerald-700' : totalDiff < 0 ? 'text-rose-700' : 'text-text-secondary'
                            }`}
                          >
                            {fmtDiff(totalDiff)}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />

                {layers.map((l) => {
                  const color = getLayerColor(l.id);
                  return (
                    <Bar
                      key={`prev_${l.id}`}
                      dataKey={`prev_${l.id}`}
                      name={`${l.label} (${data.compareSnapshotId})`}
                      stackId="prev"
                      fill={color}
                      fillOpacity={0.42}
                      stroke={color}
                      strokeOpacity={0.65}
                      strokeWidth={0.75}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                  );
                })}
                {layers.map((l) => {
                  const color = getLayerColor(l.id);
                  return (
                    <Bar
                      key={`curr_${l.id}`}
                      dataKey={`curr_${l.id}`}
                      name={`${l.label} (${data.currentSnapshotId})`}
                      stackId="curr"
                      fill={color}
                      fillOpacity={1}
                      stroke="#ffffff"
                      strokeWidth={0.75}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                  );
                })}
                <Line
                  dataKey="pairTop"
                  stroke="none"
                  dot={false}
                  activeDot={false}
                  legendType="none"
                  isAnimationActive={false}
                >
                  <LabelList dataKey="pctChangeLabel" content={renderPctLabel} />
                </Line>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="w-5 shrink-0 h-full flex flex-col items-center justify-center py-2 select-none border-l border-border/40">
          <VerticalZoomSlider zoomRange={zoomRange} onChange={setZoomRange} />
        </div>
      </div>
    </div>
  );
};
