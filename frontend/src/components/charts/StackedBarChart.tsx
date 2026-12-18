import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  LabelList,
  Cell,
} from 'recharts';
import { StackedBarItem, ProductLevel } from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { formatMeasureAxisUnit } from '../header/MeasureSelect';
import { labels } from '../../constants/labels';
import {
  APG_COLORS,
  APG_COLOR_FALLBACK,
  APG_DISPLAY_ORDER,
  APG_NORM_MAP,
} from '../../constants/hierarchy';
import { ChartEmptyState } from './ChartEmptyState';
import { useViewStore } from '../../store/viewStore';
import { VerticalZoomSlider } from './VerticalZoomSlider';
import { CompactLegendRow, CompactLegendItem } from './CompactLegendRow';
import { getStraddlingTooltip } from '../../utils/weekSplit';
import {
  computeFullscreenBarXAxisLayout,
  computeDashboardXAxisLayout,
  measureLabelWidth,
  XAxisLayout,
} from '../../utils/xAxisLabels';

const AXIS_COLOR = 'var(--color-text-secondary)';
const GRID_COLOR = 'var(--color-chart-grid)';

interface StackedBarChartProps {
  data?: StackedBarItem[];
  level?: ProductLevel;
  parentBrand?: string;
  drillOn?: boolean;
  onToggleDrillOn?: (on: boolean) => void;
  onDrillDown?: (nodeIdOrCategory: string) => void;
  onDrillUp?: () => void;
  isLoading?: boolean;
  isError?: boolean;
  statusCode?: number;
  onRetry?: () => void;
  isFullscreen?: boolean;
}

interface AxisLabelHover {
  text: string;
  left: number;
  top: number;
}

const CustomXAxisTick = (props: any) => {
  const { x, y, payload, layout, compact, onHoverLabel } = props as {
    x: number;
    y: number;
    payload?: { value?: string };
    layout: XAxisLayout;
    compact?: boolean;
    onHoverLabel?: (info: AxisLabelHover | null) => void;
  };
  const fullText = String(payload?.value || '');
  const splitTooltip = getStraddlingTooltip(fullText);
  const fill = splitTooltip ? 'var(--color-warning)' : AXIS_COLOR;
  const fontWeight = splitTooltip ? 600 : 500;
  const tooltipText = splitTooltip || fullText;

  const handleMouseEnter = (e: React.MouseEvent<SVGGElement>) => {
    if (!onHoverLabel) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onHoverLabel({
      text: tooltipText,
      left: rect.left + rect.width / 2,
      top: rect.top - 6,
    });
  };

  const lines = layout.wrappedMap.get(fullText) ?? [fullText];
  return (
    <g
      transform={`translate(${x},${y})`}
      style={{ pointerEvents: 'all' }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => onHoverLabel?.(null)}
    >
      <title>{tooltipText}</title>
      <text
        x={0}
        y={0}
        textAnchor="middle"
        fill={fill}
        fontSize={11}
        fontWeight={fontWeight}
      >
        {lines.map((line, idx) => (
          <tspan key={idx} x={0} dy={idx === 0 ? (compact ? 10 : 11) : (compact ? 12 : 13)}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
};

export const StackedBarChart: React.FC<StackedBarChartProps> = ({
  data = [],
  drillOn = false,
  onToggleDrillOn,
  onDrillDown,
  isLoading = false,
  isError = false,
  statusCode,
  onRetry,
  isFullscreen = false,
}) => {
  const { charts } = labels;
  const { productLevel, scope, apg, measure, currency, timeGrain, compare, highlightChanges } = useViewStore();
  const measureLabel = formatMeasureAxisUnit(measure, currency);

  const [zoomRange, setZoomRange] = useState<[number, number]>([0, 100]);
  const [hoveredLabel, setHoveredLabel] = useState<AxisLabelHover | null>(null);
  const [hoveredBarId, setHoveredBarId] = useState<string | null>(null);
  const plotContainerRef = useRef<HTMLDivElement>(null);
  const [plotSize, setPlotSize] = useState({ width: 0, height: 0 });
  const shownDeltaBoxesRef = useRef<Array<{ left: number; right: number; top: number; bottom: number }>>([]);

  useEffect(() => {
    const el = plotContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setPlotSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isComparing = compare.on && Boolean(compare.b);
  const isHighlightActive = highlightChanges && !isComparing;
  const categories = useMemo(() => data.map((d) => d.category), [data]);
  const xAxisLayout = useMemo(
    () =>
      isFullscreen
        ? computeFullscreenBarXAxisLayout(categories, plotSize.width, isComparing ? 115 : 92)
        : computeDashboardXAxisLayout(categories, plotSize.width, plotSize.height, isComparing ? 100 : 88),
    [categories, plotSize.width, plotSize.height, isComparing, isFullscreen]
  );

  // Reset zoom on level/filter/measure change
  useEffect(() => {
    setZoomRange([0, 100]);
  }, [productLevel, scope, apg, measure, timeGrain]);

  // Esc key turns off drill mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drillOn && onToggleDrillOn) {
        onToggleDrillOn(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drillOn, onToggleDrillOn]);

  // Auto-off at level 5
  useEffect(() => {
    if (productLevel >= 5 && drillOn && onToggleDrillOn) {
      onToggleDrillOn(false);
    }
  }, [productLevel, drillOn, onToggleDrillOn]);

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

  if (!data || data.length === 0) {
    return (
      <ChartEmptyState>
        <span>{charts.noData}</span>
      </ChartEmptyState>
    );
  }

  const nameA = 'Current cycle';
  const nameB = compare.b;

  const chartData = data.map((item) => {
    const normSegments: Record<string, number> = {};
    for (const [k, v] of Object.entries(item.segments || {})) {
      const normKey = APG_NORM_MAP[k] || k;
      normSegments[normKey] = (normSegments[normKey] || 0) + v;
    }

    const normSegmentsA: Record<string, number> = {};
    for (const [k, v] of Object.entries(item.segmentsA || item.segments || {})) {
      const normKey = APG_NORM_MAP[k] || k;
      normSegmentsA[normKey] = (normSegmentsA[normKey] || 0) + v;
    }

    const normSegmentsB: Record<string, number> = {};
    for (const [k, v] of Object.entries(item.segmentsB || {})) {
      const normKey = APG_NORM_MAP[k] || k;
      normSegmentsB[normKey] = (normSegmentsB[normKey] || 0) + v;
    }

    const seriesA = item.seriesA !== undefined ? item.seriesA : item.total;
    const seriesB = item.seriesB !== undefined ? item.seriesB : 0;
    const delta = item.delta !== undefined ? item.delta : seriesB - seriesA;

    return {
      id: item.id,
      category: item.category,
      hasDrillDown: item.hasDrillDown,
      ...normSegments,
      _total: item.total,
      seriesA,
      seriesB,
      delta,
      segmentsA: normSegmentsA,
      segmentsB: normSegmentsB,
      _inScope: item.inScope ?? true,
      _inScopeSegments: item.inScopeSegments,
      _changeDelta: item.changeDelta,
      _changePct: item.changePct,
    };
  });

  const maxTotal = Math.max(
    ...data.map((d) => Math.max(d.total || 0, d.seriesB || 0)),
    1
  );
  const isZoomed = zoomRange[0] > 0 || zoomRange[1] < 100;
  const yMin = Math.round((maxTotal * zoomRange[0]) / 100);
  const yMax = Math.max(yMin + 1, Math.round((maxTotal * zoomRange[1]) / 100));

  const compactLegendItems: CompactLegendItem[] = isComparing
    ? [
      { id: 'compareA', label: nameA, color: 'var(--color-compare-a)', kind: 'square' },
      { id: 'compareB', label: nameB, color: 'var(--color-compare-b)', kind: 'square' },
    ]
    : APG_DISPLAY_ORDER.map((cg) => ({
      id: cg,
      label: cg,
      color: APG_COLORS[cg] || APG_COLOR_FALLBACK,
      kind: 'square',
    }));

  return (
    <div className="w-full h-full flex flex-col relative min-h-0">
      {!isFullscreen && <CompactLegendRow items={compactLegendItems} />}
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

        {/* Axis label hover tooltip */}
        {hoveredLabel && (
          <div
            className="fixed z-50 pointer-events-none bg-surface border border-border px-2.5 py-1 text-xs font-semibold text-text-primary shadow-md rounded-card whitespace-nowrap"
            style={{
              left: hoveredLabel.left,
              top: hoveredLabel.top,
              transform: 'translate(-50%, -100%)',
            }}
          >
            {hoveredLabel.text}
          </div>
        )}

        {/* Horizontal scrollable plot area */}
        <div
          ref={plotContainerRef}
          onScroll={() => hoveredLabel && setHoveredLabel(null)}
          className="flex-1 h-full min-h-0 overflow-x-auto overflow-y-hidden"
        >
          <div
            style={{
              minWidth: '100%',
              width: xAxisLayout.needsScroll ? `${xAxisLayout.minPlotWidth}px` : '100%',
              height: '100%',
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                onMouseMove={(state: any) => {
                  const activeId = state?.activePayload?.[0]?.payload?.id ?? null;
                  if (activeId !== hoveredBarId) setHoveredBarId(activeId);
                }}
                onMouseLeave={() => setHoveredBarId(null)}
                margin={{
                  top: isFullscreen ? (isComparing ? 26 : 18) : 4,
                  right: 15,
                  left: 0,
                  bottom: xAxisLayout.bottomMargin,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
                <XAxis
                  dataKey="category"
                  interval={0}
                  tick={<CustomXAxisTick layout={xAxisLayout} compact={!isFullscreen} onHoverLabel={setHoveredLabel} />}
                  height={xAxisLayout.xAxisHeight}
                  tickLine={false}
                  axisLine={{ stroke: GRID_COLOR }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: AXIS_COLOR }}
                  tickLine={false}
                  axisLine={{ stroke: GRID_COLOR }}
                  tickFormatter={(val) => formatCompactNumber(val, { isNeutral: true, measure, currency })}
                  name={measureLabel}
                  domain={isZoomed ? [yMin, yMax] : [0, 'auto']}
                  allowDataOverflow={true}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload;

                      if (isComparing) {
                        const totA = item.seriesA;
                        const totB = item.seriesB;
                        const delta = item.delta;
                        const isDeltaPos = delta >= 0;
                        const pct = totA > 0 ? ((delta / totA) * 100).toFixed(1) : null;

                        return (
                          <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-2 z-50 max-w-xs">
                            <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-2">
                              <span>{label}</span>
                              <span className="text-[10px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                                Clustered Compare
                              </span>
                            </div>

                            <div className={`text-xs font-bold ${isDeltaPos ? 'text-positive' : 'text-negative'} flex items-center justify-between`}>
                              <span>Delta (B - A):</span>
                              <span>{isDeltaPos ? '+' : ''}{formatCompactNumber(delta, { measure, currency })} {pct ? `(${isDeltaPos ? '+' : ''}${pct}%)` : ''}</span>
                            </div>

                            {/* Series A (Indigo) with APG split */}
                            <div className="bg-primary-50/50 p-1.5 rounded border border-primary-100 space-y-1">
                              <div className="flex justify-between font-bold text-primary-900 border-b border-primary-200/50 pb-0.5">
                                <span className="flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full inline-block"
                                    style={{ backgroundColor: 'var(--color-compare-a)' }}
                                  />
                                  {nameA} (A):
                                </span>
                                <span>{formatCompactNumber(totA, { isNeutral: true, measure, currency })}</span>
                              </div>
                              <div className="space-y-0.5 text-[11px] text-text-secondary">
                                {APG_DISPLAY_ORDER.map((cg) => {
                                  const val = item.segmentsA?.[cg] ?? 0;
                                  return (
                                    <div key={cg} className="flex justify-between items-center gap-2">
                                      <span className="flex items-center gap-1.5">
                                        <span
                                          className="w-2 h-2 rounded-full inline-block shrink-0"
                                          style={{ backgroundColor: APG_COLORS[cg] || APG_COLOR_FALLBACK }}
                                        />
                                        <span>{cg}:</span>
                                      </span>
                                      <span className="tabular-nums font-medium text-text-primary">{formatCompactNumber(val, { isNeutral: true, measure, currency })}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Series B (Amber) with APG split */}
                            <div className="bg-amber-50/50 p-1.5 rounded border border-amber-200 space-y-1">
                              <div className="flex justify-between font-bold text-amber-900 border-b border-amber-200/50 pb-0.5">
                                <span className="flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full inline-block"
                                    style={{ backgroundColor: 'var(--color-compare-b)' }}
                                  />
                                  {nameB} (B):
                                </span>
                                <span>{formatCompactNumber(totB, { isNeutral: true, measure, currency })}</span>
                              </div>
                              <div className="space-y-0.5 text-[11px] text-text-secondary">
                                {APG_DISPLAY_ORDER.map((cg) => {
                                  const val = item.segmentsB?.[cg] ?? 0;
                                  return (
                                    <div key={cg} className="flex justify-between items-center gap-2">
                                      <span className="flex items-center gap-1.5">
                                        <span
                                          className="w-2 h-2 rounded-full inline-block shrink-0"
                                          style={{ backgroundColor: APG_COLORS[cg] || APG_COLOR_FALLBACK }}
                                        />
                                        <span>{cg}:</span>
                                      </span>
                                      <span className="tabular-nums font-medium text-text-primary">{formatCompactNumber(val, { isNeutral: true, measure, currency })}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      }

                      const total = payload.reduce((acc, p) => acc + (Number(p.value) || 0), 0);
                      const showChange = isHighlightActive && item._inScope && item._changeDelta !== undefined;
                      const changeDelta = (item._changeDelta as number | undefined) ?? 0;
                      const changePct = (item._changePct as number | undefined) ?? 0;
                      const isChangePos = changeDelta >= 0;

                      return (
                        <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1.5 z-50">
                          <div className="font-semibold text-text-primary border-b border-border pb-1">{item.category || label}</div>
                          {payload.map((p: any) => {
                            const segInScope = item._inScopeSegments
                              ? Boolean(item._inScopeSegments[p.name])
                              : item._inScope;
                            const isHovered = hoveredBarId !== null && hoveredBarId === item.id;
                            const dotColor =
                              !isHighlightActive || segInScope || isHovered
                                ? APG_COLORS[p.name] || APG_COLOR_FALLBACK
                                : 'var(--color-chart-muted)';
                            return (
                              <div key={p.name} className="flex justify-between items-center gap-4">
                                <span className="flex items-center gap-1.5 font-medium text-text-primary">
                                  <span
                                    className="w-2 h-2 rounded-full inline-block shrink-0"
                                    style={{ backgroundColor: dotColor }}
                                  />
                                  <span>{p.name}:</span>
                                </span>
                                <span className="font-semibold tabular-nums">{formatCompactNumber(p.value, { isNeutral: true, measure, currency })}</span>
                              </div>
                            );
                          })}
                          <div className="pt-1 border-t border-border flex justify-between gap-4 font-bold text-text-primary">
                            <span>{charts.tooltip.total}:</span>
                            <span className="tabular-nums">{formatCompactNumber(total, { isNeutral: true, measure, currency })}</span>
                          </div>
                          {showChange && (
                            <div className={`flex justify-between gap-4 font-semibold ${isChangePos ? 'text-positive' : 'text-negative'}`}>
                              <span>Change:</span>
                              <span className="tabular-nums">
                                {changeDelta === 0 ? '+0' : formatCompactNumber(changeDelta, { withSign: true, measure })} ({isChangePos ? '+' : ''}{changePct.toFixed(1)}%)
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                {isFullscreen && (
                  <Legend
                    verticalAlign="top"
                    align="left"
                    height={24}
                    wrapperStyle={{ fontSize: '11px', paddingBottom: '4px' }}
                    formatter={(value) => <span className="text-text-secondary text-xs">{value}</span>}
                  />
                )}

                {isComparing ? (
                  <>
                    <Bar
                      dataKey="seriesA"
                      name={nameA}
                      fill="var(--color-compare-a)"
                      stroke="none"
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="seriesB"
                      name={nameB}
                      fill="var(--color-compare-b)"
                      stroke="none"
                      maxBarSize={36}
                    >
                      <LabelList
                        dataKey="delta"
                        position="top"
                        content={(props: any) => {
                          const { x, y, width, value, index } = props;
                          if (index === 0) {
                            shownDeltaBoxesRef.current = [];
                          }
                          if (value === undefined || value === null) return null;
                          const isPos = value >= 0;
                          const formatted = `${isPos ? '+' : ''}${formatCompactNumber(value, { measure, currency })}`;
                          const cx = x + width / 2;
                          const cy = y - 5;
                          const textW = measureLabelWidth(formatted, '700 10px Inter, system-ui, sans-serif');
                          const box = {
                            left: cx - textW / 2 - 3,
                            right: cx + textW / 2 + 3,
                            top: cy - 11,
                            bottom: cy + 2,
                          };
                          const collides = shownDeltaBoxesRef.current.some(
                            (b) => !(box.right < b.left || box.left > b.right || box.bottom < b.top || box.top > b.bottom)
                          );
                          if (collides) return null;
                          shownDeltaBoxesRef.current.push(box);
                          return (
                            <text
                              x={cx}
                              y={cy}
                              fill={isPos ? 'var(--color-positive)' : 'var(--color-negative)'}
                              fontSize={10}
                              fontWeight={700}
                              textAnchor="middle"
                            >
                              {formatted}
                            </text>
                          );
                        }}
                      />
                    </Bar>
                  </>
                ) : (
                  APG_DISPLAY_ORDER.map((cg) => (
                    <Bar
                      key={cg}
                      dataKey={cg}
                      name={cg}
                      stackId="cg-stack"
                      fill={APG_COLORS[cg] || APG_COLOR_FALLBACK}
                      stroke="var(--color-surface)"
                      strokeWidth={1}
                      maxBarSize={48}
                      cursor={drillOn ? 'pointer' : 'default'}
                      activeBar={drillOn ? { stroke: 'var(--color-primary-700)', strokeWidth: 1.5, fillOpacity: 0.85 } : false}
                      onClick={(entry: any) => {
                        if (drillOn && onDrillDown) {
                          const idOrCategory = entry?.id || entry?.payload?.id || entry?.category || entry?.payload?.category;
                          if (idOrCategory) onDrillDown(idOrCategory);
                        }
                      }}
                    >
                      {isHighlightActive &&
                        chartData.map((entry, idx) => {
                          const segInScope = entry._inScopeSegments
                            ? Boolean(entry._inScopeSegments[cg])
                            : entry._inScope;
                          const isHovered = hoveredBarId !== null && hoveredBarId === entry.id;
                          const segColor =
                            segInScope || isHovered
                              ? APG_COLORS[cg] || APG_COLOR_FALLBACK
                              : 'var(--color-chart-muted)';
                          return <Cell key={`cell-${cg}-${entry.id || idx}`} fill={segColor} />;
                        })}
                    </Bar>
                  ))
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Vertical Y-axis zoom slider */}
        <div className="w-5 shrink-0 h-full flex flex-col items-center justify-center py-2 select-none border-l border-border/40">
          <VerticalZoomSlider zoomRange={zoomRange} onChange={setZoomRange} />
        </div>
      </div>
    </div>
  );
};
