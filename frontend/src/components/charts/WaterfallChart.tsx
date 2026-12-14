import React, { useEffect, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { WaterfallStep } from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { labels } from '../../constants/labels';
import { ChartEmptyState } from './ChartEmptyState';
import { useViewStore } from '../../store/viewStore';
import { CompactLegendRow, CompactLegendItem } from './CompactLegendRow';
import {
  computeDashboardXAxisLayout,
  computeFullscreenBarXAxisLayout,
  XAxisLayout,
} from '../../utils/xAxisLabels';

// ── Design-system colour constants for Recharts (backed by CSS theme tokens)
const COLORS = {
  baseline: 'var(--color-wf-baseline)',
  increase: 'var(--color-wf-increase)',
  decrease: 'var(--color-wf-decrease)',
  final: 'var(--color-wf-final)',
  connector: 'var(--color-wf-connector)',
  grid: 'var(--color-chart-grid)',
  axis: 'var(--color-text-secondary)',
};

/** Map waterfall step name → display label (from labels.ts) */
const STEP_LABELS: Record<string, string> = {
  Baseline: labels.charts.waterfall.baseline,
  Activities: labels.charts.waterfall.activities,
  Adjustments: labels.charts.waterfall.adjustments,
  DD: labels.charts.waterfall.demandDrivers,
  'Demand drivers': labels.charts.waterfall.demandDrivers,
  Adjust: labels.charts.waterfall.manualAdjustment,
  'Manual adjustment': labels.charts.waterfall.manualAdjustment,
  Forecast: labels.charts.waterfall.finalForecast,
  'Final forecast': labels.charts.waterfall.finalForecast,
};

const CustomWaterfallXAxisTick = (props: any) => {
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
          <tspan key={idx} x={0} dy={idx === 0 ? (compact ? 10 : 11) : (compact ? 12 : 13)}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
};

interface WaterfallChartProps {
  data?: WaterfallStep[];
  isLoading?: boolean;
  isError?: boolean;
  statusCode?: number;
  onRetry?: () => void;
  onStepClick?: (step: WaterfallStep, index: number) => void;
  isFullscreen?: boolean;
}

export const WaterfallChart: React.FC<WaterfallChartProps> = ({
  data = [],
  isLoading = false,
  isError = false,
  statusCode,
  onRetry,
  onStepClick,
  isFullscreen = false,
}) => {
  const { charts } = labels;
  const { measure, compare } = useViewStore();
  const measureLabel = measure === 'value' ? 'Value (₹)' : measure === 'cases' ? 'Cases' : 'Units';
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
  }, []);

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
    return <ChartEmptyState />;
  }

  const isComparing = compare.on && Boolean(compare.b);

  // Build floating bar data
  let runningTotal = 0;
  const processedData = data.map((step) => {
    let base = 0;
    let height = Math.abs(step.value);

    if (step.type === 'total') {
      base = 0;
      height = step.value;
      runningTotal = step.value;
    } else if (step.type === 'decrease') {
      runningTotal -= height;
      base = runningTotal;
    } else if (step.type === 'increase') {
      base = runningTotal;
      runningTotal += height;
    }

    // Colour by step type / name
    let color = COLORS.baseline;
    if (step.type === 'increase') {
      color = COLORS.increase;
    } else if (step.type === 'decrease') {
      color = COLORS.decrease;
    }

    const displayName = STEP_LABELS[step.name] || step.name;

    if (step.type === 'total') {
      if (isComparing && step.name.includes(compare.b)) {
        color = 'var(--color-compare-b)';
      } else {
        color = COLORS.final; // Indigo for Forecast A / Final forecast
      }
    }

    return {
      name: displayName,
      origName: step.name,
      base,
      height,
      rawDelta: step.value,
      type: step.type,
      color,
      isTotal: step.type === 'total',
      topDrivers: step.topDrivers,
    };
  });

  const compactLegendItems: CompactLegendItem[] = [
    { id: 'total', label: 'Baseline / Total', color: COLORS.baseline, kind: 'square' },
    { id: 'increase', label: 'Increase', color: COLORS.increase, kind: 'square' },
    { id: 'decrease', label: 'Decrease', color: COLORS.decrease, kind: 'square' },
  ];

  const stepNames = processedData.map((d) => d.name);
  const xAxisLayout = isFullscreen
    ? computeFullscreenBarXAxisLayout(stepNames, plotSize.width, 80)
    : computeDashboardXAxisLayout(stepNames, plotSize.width, plotSize.height, 64);

  return (
    <div className="w-full h-full flex flex-col relative min-h-0">
      {!isFullscreen && <CompactLegendRow items={compactLegendItems} />}
      <div ref={plotContainerRef} className="flex-1 w-full min-h-0 overflow-x-auto overflow-y-hidden">
        <div
          style={{
            minWidth: '100%',
            width: xAxisLayout.needsScroll ? `${xAxisLayout.minPlotWidth}px` : '100%',
            height: '100%',
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={processedData}
              margin={
                isFullscreen
                  ? { top: 14, right: 15, left: 0, bottom: xAxisLayout.bottomMargin }
                  : { top: 4, right: 15, left: 0, bottom: xAxisLayout.bottomMargin }
              }
              barSize={52}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
              <XAxis
                dataKey="name"
                interval={0}
                height={xAxisLayout.xAxisHeight}
                tick={<CustomWaterfallXAxisTick layout={xAxisLayout} compact={!isFullscreen} />}
                tickLine={false}
                axisLine={{ stroke: COLORS.grid }}
              />
              <YAxis
                tick={{ fontSize: 12, fill: COLORS.axis }}
                tickLine={false}
                axisLine={{ stroke: COLORS.grid }}
                tickFormatter={(val) => formatCompactNumber(val, { isNeutral: true, measure })}
                name={measureLabel}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const item = payload[0].payload;
                    const formattedDelta = item.isTotal
                      ? formatCompactNumber(item.height, { isNeutral: true, measure })
                      : formatCompactNumber(item.rawDelta, { withSign: true, measure });
                    const drivers = item.topDrivers || [];

                    return (
                      <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1.5 z-50 min-w-[210px]">
                        <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-3">
                          <span>{item.name}</span>
                          <span className="font-bold tabular-nums text-text-primary">{formattedDelta}</span>
                        </div>
                        {drivers.length > 0 && (
                          <div className="space-y-1 pt-0.5">
                            <div className="text-[10px] font-semibold text-text-secondary uppercase tracking-wider">
                              Top 3 Drivers
                            </div>
                            {drivers.map((drv: any, idx: number) => {
                              const isPos = drv.value >= 0;
                              return (
                                <div key={idx} className="flex justify-between items-center text-[11px] gap-2">
                                  <span className="text-text-secondary truncate">{drv.name}</span>
                                  <span className={`font-semibold tabular-nums shrink-0 ${item.isTotal ? 'text-text-primary' : (isPos ? 'text-positive' : 'text-negative')
                                    }`}>
                                    {item.isTotal ? '' : (isPos ? '+' : '')}{formatCompactNumber(drv.value, { withSign: !item.isTotal, measure })}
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

              {/* Invisible base bar to float deltas */}
              <Bar dataKey="base" stackId="waterfall" fill="transparent" isAnimationActive={false} />

              {/* Visible waterfall bar */}
              <Bar
                dataKey="height"
                stackId="waterfall"
                stroke="none"
                isAnimationActive={false}
                onClick={(barData: any, index: number) => {
                  if (!onStepClick) return;
                  const step = data[index];
                  if (step) onStepClick(step, index);
                }}
              >
                {processedData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={entry.color}
                    className={onStepClick && !entry.isTotal ? 'cursor-pointer' : undefined}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
