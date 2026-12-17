import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { Info } from 'lucide-react';
import { ForecastHealthResponse } from '../../types';
import { labels } from '../../constants/labels';
import { useViewStore } from '../../store/viewStore';
import { formatCompactNumber } from '../../utils/formatters';
import { ChartEmptyState } from './ChartEmptyState';

export type ForecastHealthView = 'accuracyBias' | 'actualsVsForecast';

function readThemeToken(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(27, 127, 85, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatSignedPct(v: number | null): string {
  if (v === null || v === undefined || Number.isNaN(v)) return labels.charts.healthDash;
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function formatPct(v: number | null): string {
  if (v === null || v === undefined || Number.isNaN(v)) return labels.charts.healthDash;
  return `${v.toFixed(1)}%`;
}

export const ForecastHealthYtdBadge: React.FC<{
  data?: ForecastHealthResponse;
}> = ({ data }) => {
  const cl = labels.charts;
  const accText = formatPct(data?.ytdAccuracy ?? null);
  const biasText = formatSignedPct(data?.ytdBias ?? null);
  const biasPositive = (data?.ytdBias ?? 0) >= 0;

  return (
    <div className="inline-flex items-center gap-1.5 text-[11px] text-text-secondary">
      <span>
        {cl.healthYtdAccuracy}:{' '}
        <strong className="font-semibold text-text-primary">{accText}</strong>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {cl.healthYtdBias}:{' '}
        <strong
          className={`font-semibold ${
            data?.ytdBias == null
              ? 'text-text-primary'
              : biasPositive
                ? 'text-positive'
                : 'text-negative'
          }`}
        >
          {biasText}
        </strong>
      </span>
    </div>
  );
};

export const ForecastHealthHeaderControls: React.FC<{
  view: ForecastHealthView;
  onChangeView: (v: ForecastHealthView) => void;
}> = ({ view, onChangeView }) => {
  const cl = labels.charts;
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div
        role="group"
        aria-label={cl.healthViewAria}
        className="inline-flex items-center rounded-card border border-border bg-primary-50/40 p-0.5 text-[11px]"
      >
        <button
          type="button"
          onClick={() => onChangeView('accuracyBias')}
          className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
            view === 'accuracyBias'
              ? 'bg-surface text-primary-700 shadow-sm border border-border/60'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          {cl.healthAccuracyBiasToggle}
        </button>
        <button
          type="button"
          onClick={() => onChangeView('actualsVsForecast')}
          className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
            view === 'actualsVsForecast'
              ? 'bg-surface text-primary-700 shadow-sm border border-border/60'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          {cl.healthActualsVsForecastToggle}
        </button>
      </div>

      <div className="relative">
        <button
          type="button"
          aria-label={cl.healthInfoAria}
          title={cl.healthInfoText}
          onClick={() => setInfoOpen((o) => !o)}
          onBlur={() => setTimeout(() => setInfoOpen(false), 150)}
          className="w-6 h-6 flex items-center justify-center rounded-card text-text-secondary hover:text-primary-700 hover:bg-primary-50 transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
        {infoOpen && (
          <div className="absolute right-0 top-7 z-30 w-72 rounded-card border border-border bg-surface p-2.5 text-[11px] leading-relaxed text-text-secondary shadow-lg">
            {cl.healthInfoText}
          </div>
        )}
      </div>
    </div>
  );
};

interface ForecastHealthChartProps {
  data?: ForecastHealthResponse;
  view: ForecastHealthView;
  isLoading?: boolean;
  isError?: boolean;
  isFullscreen?: boolean;
  onRetry?: () => void;
}

export const ForecastHealthChart: React.FC<ForecastHealthChartProps> = ({
  data,
  view,
  isLoading,
  isError,
  isFullscreen = false,
  onRetry,
}) => {
  const { measure, currency } = useViewStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const chartDivRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const [containerWidth, setContainerWidth] = useState(640);

  const points = data?.points ?? [];

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        if (w > 0) setContainerWidth(w);
      }
      instanceRef.current?.resize();
    });
    ro.observe(el);
    setContainerWidth(el.clientWidth || 640);
    return () => ro.disconnect();
  }, []);

  const minSlotPx = data?.grain === 'week' ? 58 : 54;
  const minPlotWidth = useMemo(
    () =>
      isFullscreen && data?.grain !== 'week'
        ? containerWidth
        : Math.max(containerWidth, points.length * minSlotPx + 96),
    [containerWidth, points.length, minSlotPx, isFullscreen, data?.grain]
  );
  const needsScroll = minPlotWidth > containerWidth + 2;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0;
    }
  }, [points.length, data?.grain]);

  useEffect(() => {
    const el = chartDivRef.current;
    if (!el || points.length === 0) return;

    if (instanceRef.current && instanceRef.current.getDom() !== el) {
      instanceRef.current.dispose();
      instanceRef.current = null;
    }
    if (!instanceRef.current) {
      instanceRef.current = echarts.init(el, undefined, { renderer: 'svg' });
    }
    const chart = instanceRef.current;

    const primary700 = readThemeToken('--color-primary-700', '#0F0E9A');
    const primary500 = readThemeToken('--color-primary-500', '#4F4EC6');
    const primary300 = readThemeToken('--color-primary-300', '#A3A2E2');
    const positive = readThemeToken('--color-positive', '#1B7F55');
    const negative = readThemeToken('--color-negative', '#C0392B');
    const textPrimary = readThemeToken('--color-text-primary', '#1A1C2E');
    const textSecondary = readThemeToken('--color-text-secondary', '#5A6078');
    const border = readThemeToken('--color-border', '#E0E3EC');
    const borderStrong = readThemeToken('--color-border-strong', '#C8CCDA');
    const surface = readThemeToken('--color-surface', '#FFFFFF');

    const cl = labels.charts;
    const xLabels = points.map((p) => p.period);
    const ytdYear = data?.ytdYear ?? 2026;
    const prevYear = ytdYear - 1;

    const commonTooltip = {
      trigger: 'axis' as const,
      backgroundColor: surface,
      borderColor: border,
      borderWidth: 1,
      textStyle: { color: textPrimary, fontSize: 11 },
      confine: true,
    };

    const rotateXLabels = isFullscreen && !needsScroll && points.length > 14 && containerWidth / points.length < 44;
    const xAxisBottom = rotateXLabels ? 42 : 28;

    let option: echarts.EChartsOption;

    if (view === 'accuracyBias') {
      const biasValues = points
        .map((p) => p.bias)
        .filter((v): v is number => v !== null && !Number.isNaN(v));
      const maxAbsBias = Math.max(
        10,
        Math.ceil((biasValues.length ? Math.max(...biasValues.map(Math.abs)) : 10) / 10) * 10
      );

      const accValues = points
        .flatMap((p) => [p.accuracy, p.prevYearAccuracy])
        .filter((v): v is number => v !== null && !Number.isNaN(v));
      let accMin = 0;
      let accMax = 100;
      if (accValues.length > 0) {
        const rawMin = Math.min(...accValues);
        const rawMax = Math.max(...accValues);
        const rawSpan = Math.max(12, rawMax - rawMin + 8);
        const step = Math.ceil(rawSpan / 4 / 5) * 5;
        accMax = Math.min(100, Math.ceil((rawMax + 4) / 5) * 5);
        accMin = accMax - step * 4;
        if (accMin < 0) {
          accMin = 0;
          accMax = Math.min(100, step * 4);
        }
      }
      const accInterval = (accMax - accMin) / 4;

      option = {
        animation: false,
        grid: {
          top: isFullscreen ? 40 : 34,
          left: 44,
          right: 46,
          bottom: xAxisBottom,
        },
        legend: {
          top: 4,
          left: 'center',
          itemWidth: 14,
          itemHeight: 8,
          textStyle: { color: textSecondary, fontSize: 11 },
        },
        tooltip: {
          ...commonTooltip,
          formatter: (params: any) => {
            const list = Array.isArray(params) ? params : [params];
            const idx = list[0]?.dataIndex ?? 0;
            const pt = points[idx];
            if (!pt) return '';
            return [
              `<div style="font-weight:600;margin-bottom:4px">${pt.period}</div>`,
              `<div>${cl.healthSeries.accuracy(ytdYear)}: <b>${formatPct(pt.accuracy)}</b></div>`,
              `<div>${cl.healthSeries.prevAccuracy(prevYear)}: <b>${formatPct(pt.prevYearAccuracy)}</b></div>`,
              `<div>${cl.healthSeries.bias}: <b>${formatSignedPct(pt.bias)}</b></div>`,
            ].join('');
          },
        },
        xAxis: {
          type: 'category',
          data: xLabels,
          axisLine: { lineStyle: { color: border } },
          axisTick: { show: false },
          axisLabel: {
            interval: 0,
            rotate: rotateXLabels ? 35 : 0,
            color: textSecondary,
            fontSize: 10,
          },
        },
        yAxis: [
          {
            type: 'value',
            min: accMin,
            max: accMax,
            interval: accInterval,
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: { lineStyle: { color: border, type: 'dashed' } },
            axisLabel: {
              color: textSecondary,
              fontSize: 10,
              formatter: '{value}%',
            },
          },
          {
            type: 'value',
            min: -maxAbsBias,
            max: maxAbsBias,
            interval: maxAbsBias / 2,
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: { show: false },
            axisLabel: {
              color: textSecondary,
              fontSize: 10,
              formatter: (v: number) => `${v > 0 ? '+' : ''}${v}%`,
            },
          },
        ],
        series: [
          {
            name: cl.healthSeries.bias,
            type: 'bar',
            yAxisIndex: 1,
            barMaxWidth: 16,
            data: points.map((p) =>
              p.bias === null
                ? null
                : {
                    value: p.bias,
                    itemStyle: {
                      color: hexToRgba(p.bias >= 0 ? positive : negative, 0.72),
                      borderRadius: p.bias >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
                    },
                  }
            ),
            markLine: {
              silent: true,
              symbol: 'none',
              label: { show: false },
              lineStyle: { color: borderStrong, width: 1, type: 'solid' },
              data: [{ yAxis: 0 }],
            },
          },
          {
            name: cl.healthSeries.accuracy(ytdYear),
            type: 'line',
            yAxisIndex: 0,
            symbol: 'circle',
            symbolSize: 5,
            connectNulls: false,
            lineStyle: { color: primary700, width: 2.2 },
            itemStyle: { color: primary700 },
            data: points.map((p) => p.accuracy),
          },
          {
            name: cl.healthSeries.prevAccuracy(prevYear),
            type: 'line',
            yAxisIndex: 0,
            symbol: 'none',
            connectNulls: false,
            lineStyle: { color: primary300, width: 1.8, type: 'dashed' },
            itemStyle: { color: primary300 },
            data: points.map((p) => p.prevYearAccuracy),
          },
        ],
      };
    } else {
      const overFill = hexToRgba(positive, 0.22);
      const underFill = hexToRgba(negative, 0.22);

      option = {
        animation: false,
        grid: {
          top: isFullscreen ? 40 : 34,
          left: 52,
          right: 20,
          bottom: xAxisBottom,
        },
        legend: {
          top: 4,
          left: 'center',
          itemWidth: 14,
          itemHeight: 8,
          textStyle: { color: textSecondary, fontSize: 11 },
          data: [cl.healthSeries.actuals, cl.healthSeries.lag1Forecast],
        },
        tooltip: {
          ...commonTooltip,
          formatter: (params: any) => {
            const list = Array.isArray(params) ? params : [params];
            const idx = list[0]?.dataIndex ?? 0;
            const pt = points[idx];
            if (!pt) return '';
            const actStr = pt.actual !== null ? formatCompactNumber(pt.actual, { isNeutral: true, measure, currency }) : cl.healthDash;
            const fcstStr = pt.forecast !== null ? formatCompactNumber(pt.forecast, { isNeutral: true, measure, currency }) : cl.healthDash;
            const gapStr =
              pt.gap !== null
                ? `${formatCompactNumber(pt.gap, { withSign: true, measure, currency })} (${
                    pt.gap >= 0 ? cl.healthSeries.overForecast : cl.healthSeries.underForecast
                  })`
                : cl.healthDash;
            return [
              `<div style="font-weight:600;margin-bottom:4px">${pt.period}</div>`,
              `<div>${cl.healthSeries.actuals}: <b>${actStr}</b></div>`,
              `<div>${cl.healthSeries.lag1Forecast}: <b>${fcstStr}</b></div>`,
              `<div>Gap: <b>${gapStr}</b></div>`,
            ].join('');
          },
        },
        xAxis: {
          type: 'category',
          data: xLabels,
          axisLine: { lineStyle: { color: border } },
          axisTick: { show: false },
          axisLabel: {
            interval: 0,
            rotate: rotateXLabels ? 35 : 0,
            color: textSecondary,
            fontSize: 10,
          },
        },
        yAxis: {
          type: 'value',
          splitNumber: 4,
          axisLine: { show: false },
          axisTick: { show: false },
          splitLine: { lineStyle: { color: border, type: 'dashed' } },
          axisLabel: {
            color: textSecondary,
            fontSize: 10,
            formatter: (v: number) => formatCompactNumber(v, { isNeutral: true, measure, currency }),
          },
        },
        series: [
          {
            type: 'custom',
            silent: true,
            z: 1,
            renderItem: (params: any, api: any) => {
              const i = params.dataIndex;
              if (i >= points.length - 1) return null;
              const p0 = points[i];
              const p1 = points[i + 1];
              if (
                p0.actual === null ||
                p0.forecast === null ||
                p1.actual === null ||
                p1.forecast === null
              ) {
                return null;
              }
              const a0 = api.coord([i, p0.actual]);
              const f0 = api.coord([i, p0.forecast]);
              const a1 = api.coord([i + 1, p1.actual]);
              const f1 = api.coord([i + 1, p1.forecast]);
              const d0 = p0.forecast - p0.actual;
              const d1 = p1.forecast - p1.actual;

              if (d0 * d1 >= 0) {
                const fill = d0 + d1 >= 0 ? overFill : underFill;
                return {
                  type: 'polygon',
                  shape: { points: [a0, a1, f1, f0] },
                  style: { fill },
                };
              }
              const t = Math.abs(d0) / (Math.abs(d0) + Math.abs(d1));
              const cx = a0[0] + (a1[0] - a0[0]) * t;
              const cy = a0[1] + (a1[1] - a0[1]) * t;
              const cross: [number, number] = [cx, cy];
              return {
                type: 'group',
                children: [
                  {
                    type: 'polygon',
                    shape: { points: [a0, cross, f0] },
                    style: { fill: d0 >= 0 ? overFill : underFill },
                  },
                  {
                    type: 'polygon',
                    shape: { points: [cross, a1, f1] },
                    style: { fill: d1 >= 0 ? overFill : underFill },
                  },
                ],
              };
            },
            data: points.map((_, idx) => idx),
          },
          {
            name: cl.healthSeries.actuals,
            type: 'line',
            symbol: 'circle',
            symbolSize: 5,
            connectNulls: false,
            z: 3,
            lineStyle: { color: primary700, width: 2.2 },
            itemStyle: { color: primary700 },
            data: points.map((p) => p.actual),
          },
          {
            name: cl.healthSeries.lag1Forecast,
            type: 'line',
            symbol: 'circle',
            symbolSize: 4,
            connectNulls: false,
            z: 3,
            lineStyle: { color: primary500, width: 2, type: 'dashed' },
            itemStyle: { color: primary500 },
            data: points.map((p) => p.forecast),
          },
        ],
      };
    }

    chart.setOption(option, true);
    chart.resize();
  }, [points, view, data?.ytdYear, isFullscreen, measure, currency, minPlotWidth, containerWidth]);

  useEffect(() => {
    return () => {
      if (instanceRef.current) {
        instanceRef.current.dispose();
        instanceRef.current = null;
      }
    };
  }, []);

  if (isLoading) {
    return <div className="w-full h-full animate-pulse bg-primary-50/40 rounded-card" />;
  }

  if (isError) {
    return <ChartEmptyState isError onRetry={onRetry} />;
  }

  if (points.length === 0) {
    return <ChartEmptyState>{labels.charts.healthEmpty}</ChartEmptyState>;
  }

  const showNoWeeklyBanner =
    view === 'accuracyBias' &&
    data?.grain === 'week' &&
    data?.hasWeeklyActuals === false;

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      {showNoWeeklyBanner && (
        <div className="text-[11px] text-text-secondary px-1 pb-1 shrink-0">
          {labels.charts.healthNoWeeklyActuals}
        </div>
      )}
      <div
        ref={scrollRef}
        className="flex-1 h-full min-h-0 overflow-x-auto overflow-y-hidden"
      >
        <div
          ref={chartDivRef}
          style={{
            minWidth: '100%',
            width: needsScroll ? `${minPlotWidth}px` : '100%',
            height: '100%',
          }}
        />
      </div>
    </div>
  );
};
