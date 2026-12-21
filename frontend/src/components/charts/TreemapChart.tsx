import React, { useMemo, useState } from 'react';
import { ResponsiveContainer, Treemap, Tooltip } from 'recharts';
import { TreemapNode, ProductLevel } from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { labels } from '../../constants/labels';
import { LEVELS } from '../../constants/hierarchy';
import { ChartEmptyState } from './ChartEmptyState';
import { useViewStore } from '../../store/viewStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useSnapshots } from '../../hooks/useCycle';
import { resolveCompareItemLabel } from '../../utils/compareUtils';
import { CompactLegendRow, CompactLegendItem } from './CompactLegendRow';
import {
  darkenHex,
  getCategoryBaseColour,
  getCategoryPalette,
  getCategoryTileColour,
} from '../../constants/colours';

export const HEADER_HEIGHT = 22;
export const TILE_TEXT_PRIMARY = '#1F2433';
export const TILE_TEXT_SECONDARY = '#4A5068';
const TILE_PADDING = 6;
const INLINE_GAP = 6;

let measureCtx: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (measureCtx !== undefined) return measureCtx;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  } else {
    measureCtx = null;
  }
  return measureCtx;
}

export function measureTextWidth(text: string, fontSize: number, fontWeight: number): number {
  const ctx = getMeasureContext();
  if (ctx) {
    ctx.font = `${fontWeight} ${fontSize}px Inter, ui-sans-serif, system-ui, -apple-system, sans-serif`;
    return ctx.measureText(text).width;
  }
  return text.length * fontSize * (fontWeight >= 600 ? 0.58 : 0.52);
}

function truncateToWidth(text: string, maxWidth: number, fontSize: number, fontWeight: number): string {
  if (maxWidth <= 0) return '';
  if (measureTextWidth(text, fontSize, fontWeight) <= maxWidth) return text;
  const ellipsis = '…';
  if (measureTextWidth(ellipsis, fontSize, fontWeight) > maxWidth) return '';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = text.slice(0, mid).trimEnd() + ellipsis;
    if (measureTextWidth(candidate, fontSize, fontWeight) <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + ellipsis : ellipsis;
}

function tryWrapTwoLines(name: string, availWidth: number, fontSize: number): [string, string] | null {
  const words = name.trim().split(/\s+/);
  if (words.length <= 1) return null;
  // Find a split where both lines fit, preferring the longest fitting first line
  for (let i = words.length - 1; i >= 1; i--) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    if (measureTextWidth(l1, fontSize, 600) <= availWidth && measureTextWidth(l2, fontSize, 600) <= availWidth) {
      return [l1, l2];
    }
  }
  return null;
}

export interface HeaderLabelFit {
  visible: boolean;
  nameText: string;
  showTotal: boolean;
}

export function fitHeaderLabel(name: string, formattedTotal: string, headerWidth: number): HeaderLabelFit {
  const availWidth = Math.max(0, headerWidth - 15);
  if (availWidth < 14) {
    return { visible: false, nameText: '', showTotal: false };
  }
  const nameWidth = measureTextWidth(name, 12, 600);
  const totalWidth = measureTextWidth(formattedTotal, 11, 400);
  if (nameWidth + INLINE_GAP + totalWidth <= availWidth) {
    return { visible: true, nameText: name, showTotal: true };
  }
  if (nameWidth <= availWidth) {
    return { visible: true, nameText: name, showTotal: false };
  }
  const truncated = truncateToWidth(name, availWidth, 12, 600);
  return { visible: Boolean(truncated), nameText: truncated, showTotal: false };
}

export interface TileLabelFit {
  visible: boolean;
  fontSize: 12 | 11;
  line1: string;
  line2: string | null;
  showValue: boolean;
  inlineValue: boolean;
}

export function fitTileLabel(
  name: string,
  formattedVal: string,
  tileWidth: number,
  tileHeight: number
): TileLabelFit {
  if (tileWidth < 44 || tileHeight < 24) {
    return { visible: false, fontSize: 12, line1: '', line2: null, showValue: false, inlineValue: false };
  }

  const availWidth = Math.max(0, tileWidth - TILE_PADDING * 2);
  const valueOnOwnLine = tileHeight >= 32;
  const canWrap = tileHeight >= 44;
  const valWidth = measureTextWidth(formattedVal, 11, 400);

  if (!valueOnOwnLine) {
    // Height < 32px: value goes inline after the name
    for (const fs of [12, 11] as const) {
      if (measureTextWidth(name, fs, 600) + INLINE_GAP + valWidth <= availWidth) {
        return { visible: true, fontSize: fs, line1: name, line2: null, showValue: true, inlineValue: true };
      }
    }
    for (const fs of [12, 11] as const) {
      if (measureTextWidth(name, fs, 600) <= availWidth) {
        return { visible: true, fontSize: fs, line1: name, line2: null, showValue: false, inlineValue: false };
      }
    }
    return {
      visible: true,
      fontSize: 11,
      line1: truncateToWidth(name, availWidth, 11, 600),
      line2: null,
      showValue: false,
      inlineValue: false,
    };
  }

  // Height >= 32px: value goes on its own line
  const showVal = valWidth <= availWidth;

  for (const fs of [12, 11] as const) {
    if (measureTextWidth(name, fs, 600) <= availWidth) {
      return { visible: true, fontSize: fs, line1: name, line2: null, showValue: showVal, inlineValue: false };
    }
    if (canWrap) {
      const wrapped = tryWrapTwoLines(name, availWidth, fs);
      if (wrapped) {
        return {
          visible: true,
          fontSize: fs,
          line1: wrapped[0],
          line2: wrapped[1],
          showValue: showVal,
          inlineValue: false,
        };
      }
    }
  }

  // Fallback at 11px with ellipsis only if name still doesn't fit
  if (canWrap) {
    const words = name.trim().split(/\s+/);
    if (words.length > 1 && measureTextWidth(words[0], 11, 600) <= availWidth) {
      let l1 = words[0];
      let wIdx = 1;
      while (wIdx < words.length && measureTextWidth(`${l1} ${words[wIdx]}`, 11, 600) <= availWidth) {
        l1 = `${l1} ${words[wIdx]}`;
        wIdx++;
      }
      const l2 = truncateToWidth(words.slice(wIdx).join(' '), availWidth, 11, 600);
      return { visible: true, fontSize: 11, line1: l1, line2: l2, showValue: showVal, inlineValue: false };
    }
  }

  return {
    visible: true,
    fontSize: 11,
    line1: truncateToWidth(name, availWidth, 11, 600),
    line2: null,
    showValue: showVal,
    inlineValue: false,
  };
}

export function getLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const a = [r, g, b].map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}

export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = getLuminance(hex1);
  const l2 = getLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function pickTextColor(bgHex: string): string {
  const cWhite = getContrastRatio(bgHex, '#FFFFFF');
  const cDark = getContrastRatio(bgHex, '#0F172A');
  return cWhite >= cDark ? '#FFFFFF' : '#0F172A';
}

export function getDivergingColor(pctChange: number, scaleMax = 20): string {
  const limit = scaleMax > 0 ? scaleMax : 20;
  const clamped = Math.max(-limit, Math.min(limit, pctChange));
  if (clamped < 0) {
    // -limit% -> 0% : Red (#DC2626 rgb(220, 38, 38)) to Neutral Grey (#94A3B8 rgb(148, 163, 184))
    const ratio = (clamped + limit) / limit; // 0 at -limit, 1 at 0
    const r = Math.round(220 + (148 - 220) * ratio);
    const g = Math.round(38 + (163 - 38) * ratio);
    const b = Math.round(38 + (184 - 38) * ratio);
    return `rgb(${r}, ${g}, ${b})`;
  } else {
    // 0% -> +limit% : Neutral Grey (#94A3B8 rgb(148, 163, 184)) to Green (#16A34A rgb(22, 163, 74))
    const ratio = clamped / limit; // 0 at 0, 1 at +limit
    const r = Math.round(148 + (22 - 148) * ratio);
    const g = Math.round(163 + (163 - 163) * ratio);
    const b = Math.round(184 + (74 - 184) * ratio);
    return `rgb(${r}, ${g}, ${b})`;
  }
}

interface CustomizedContentProps {
  depth?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  name?: string;
  value?: number;
  id?: string;
  children?: any[];
  root?: any;
  index?: number;
  drillOn?: boolean;
  onTileClick?: (id: string) => void;
  parentIndexMap?: Map<string, number>;
  measure?: string;
  currency?: string;
  isComparing?: boolean;
  countMode?: 'units' | 'customers';
  category?: string;
  pctChange?: number;
  divergingScaleMax?: number;
  valueA?: number;
  valueB?: number;
  delta?: number;
  inScope?: boolean;
  isHighlightActive?: boolean;
}

const CustomizedContent: React.FC<CustomizedContentProps> = (props) => {
  const [hovered, setHovered] = useState(false);

  const {
    depth,
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    name = '',
    value = 0,
    id = '',
    children,
    root,
    index = 0,
    drillOn = false,
    onTileClick,
    parentIndexMap,
    measure,
    currency,
    isComparing,
    isHighlightActive,
    divergingScaleMax = 20,
    countMode,
    category,
    inScope,
  } = props;

  // Skip virtual root node at depth 0 completely (avoids ghost background text)
  if (!depth || depth === 0) return null;

  const formatNodeValue = (val: number) => {
    if (countMode === 'units') return `${val} units`;
    if (countMode === 'customers') return `${val} customers`;
    return formatCompactNumber(val, { isNeutral: true, measure, currency });
  };

  // 1. Parent group container (depth === 1 when children exist)
  if (depth === 1 && children && children.length > 0) {
    const parentIdx = parentIndexMap?.get(id) ?? parentIndexMap?.get(name) ?? index;
    const categoryName = category || name;
    const palette = getCategoryPalette(categoryName, parentIdx);
    const isMuted = Boolean(isHighlightActive && inScope === false);
    const headerColor = isComparing
      ? '#E2E8F0'
      : isMuted
        ? 'var(--color-chart-muted-header)'
        : palette.header;
    const accentColor = isComparing
      ? '#475569'
      : isMuted
        ? 'var(--color-chart-muted-accent)'
        : palette.accent;
    const formattedTotal = formatNodeValue(value || 0);
    const headerWidth = width;
    const headerFit = fitHeaderLabel(name, formattedTotal, headerWidth);

    return (
      <g className="select-none">
        {/* Full parent outline */}
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={2}
          pointerEvents="none"
        />
        {/* Always-visible OPAQUE header band (22px) */}
        <rect
          x={x}
          y={y}
          width={headerWidth}
          height={HEADER_HEIGHT}
          fill={headerColor}
          fillOpacity={1}
          stroke="#FFFFFF"
          strokeWidth={2}
          pointerEvents="none"
        />
        {/* 3px left accent stripe */}
        {headerWidth >= 6 && (
          <rect
            x={x + 1}
            y={y + 1}
            width={3}
            height={Math.max(0, HEADER_HEIGHT - 2)}
            fill={accentColor}
            pointerEvents="none"
          />
        )}
        {headerFit.visible && (
          <text
            x={x + 9}
            y={y + 15}
            fill={TILE_TEXT_PRIMARY}
            stroke="none"
            strokeWidth={0}
            fontSize={12}
            fontWeight={600}
            className="pointer-events-none select-none"
            style={{ textShadow: 'none' }}
          >
            <tspan fill={TILE_TEXT_PRIMARY}>{headerFit.nameText}</tspan>
            {headerFit.showTotal && (
              <tspan
                dx={INLINE_GAP}
                fill={TILE_TEXT_SECONDARY}
                fontSize={11}
                fontWeight={400}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formattedTotal}
              </tspan>
            )}
          </text>
        )}
      </g>
    );
  }

  // 2. Tile node: calculate exact position below parent's header band
  let tileX = x;
  let tileY = y;
  let tileWidth = width;
  let tileHeight = height;

  let parentIdx = index;
  if (root && depth === 2) {
    const parentY = root.y ?? 0;
    const parentHeight = root.height ?? 0;
    const usableHeight = Math.max(0, parentHeight - HEADER_HEIGHT);
    const scale = parentHeight > 0 ? usableHeight / parentHeight : 1;

    tileY = parentY + HEADER_HEIGHT + (y - parentY) * scale;
    tileHeight = height * scale;

    const pid = root.id || root.name || '';
    parentIdx = parentIndexMap?.get(pid) ?? index;
  }

  if (tileWidth <= 0 || tileHeight <= 0) return null;

  const categoryName = category || root?.category || root?.name || name;
  const tilePctChange = (props as any).pctChange ?? 0;
  const isMuted = Boolean(isHighlightActive && inScope === false);
  const baseTileColor = isComparing
    ? getDivergingColor(tilePctChange, divergingScaleMax)
    : getCategoryTileColour(categoryName, parentIdx);
  const tileColor =
    isMuted && !hovered
      ? 'var(--color-chart-muted-tile)'
      : hovered && !isComparing
        ? darkenHex(baseTileColor, 6)
        : baseTileColor;
  const nameColor = isComparing ? pickTextColor(baseTileColor) : TILE_TEXT_PRIMARY;
  const valueColor = isComparing ? nameColor : TILE_TEXT_SECONDARY;

  const formattedVal = formatNodeValue(value || 0);
  const labelFit = fitTileLabel(name, formattedVal, tileWidth, tileHeight);
  const clipId = `tm-clip-${id || `${tileX.toFixed(0)}-${tileY.toFixed(0)}`}`;
  const textY = tileY + TILE_PADDING + labelFit.fontSize - 1;
  const lineStep = labelFit.fontSize + 2;

  return (
    <g
      onClick={() => {
        if (drillOn && id) {
          onTileClick?.(id);
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={drillOn ? 'cursor-pointer' : 'cursor-default'}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={tileX} y={tileY} width={tileWidth} height={tileHeight} />
        </clipPath>
      </defs>

      {/* 2px white border gaps */}
      <rect
        x={tileX}
        y={tileY}
        width={tileWidth}
        height={tileHeight}
        fill={tileColor}
        stroke="#FFFFFF"
        strokeWidth={2}
      />

      {/* 2px primary outline on hover */}
      {hovered && (
        <rect
          x={tileX + 1}
          y={tileY + 1}
          width={Math.max(0, tileWidth - 2)}
          height={Math.max(0, tileHeight - 2)}
          fill="none"
          stroke="var(--color-primary-500, #4F4EC6)"
          strokeWidth={2}
          pointerEvents="none"
        />
      )}

      {labelFit.visible && (
        <g clipPath={`url(#${clipId})`}>
          <text
            x={tileX + TILE_PADDING}
            y={textY}
            fill={nameColor}
            stroke="none"
            strokeWidth={0}
            fontSize={labelFit.fontSize}
            fontWeight={600}
            className="select-none pointer-events-none"
            style={{ textShadow: 'none' }}
          >
            <tspan x={tileX + TILE_PADDING} dy="0" fill={nameColor} stroke="none">
              {labelFit.line1}
            </tspan>
            {labelFit.line2 && (
              <tspan x={tileX + TILE_PADDING} dy={lineStep} fill={nameColor} stroke="none">
                {labelFit.line2}
              </tspan>
            )}
            {labelFit.showValue && labelFit.inlineValue && (
              <tspan
                dx={INLINE_GAP}
                fill={valueColor}
                stroke="none"
                fontSize={11}
                fontWeight={400}
                className="tabular-nums"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formattedVal}
              </tspan>
            )}
            {labelFit.showValue && !labelFit.inlineValue && (
              <tspan
                x={tileX + TILE_PADDING}
                dy={lineStep}
                fill={valueColor}
                stroke="none"
                fontSize={11}
                fontWeight={400}
                className="tabular-nums"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formattedVal}
              </tspan>
            )}
          </text>
        </g>
      )}
    </g>
  );
};

interface TreemapChartProps {
  data?: TreemapNode[];
  level?: ProductLevel;
  productLevelNum?: number;
  isLoading?: boolean;
  isError?: boolean;
  statusCode?: number;
  onRetry?: () => void;
  drillOn?: boolean;
  onDrillDown?: (nodeId: string) => void;
  isFullscreen?: boolean;
  countMode?: 'units' | 'customers';
}

export const TreemapChart: React.FC<TreemapChartProps> = ({
  data = [],
  isLoading = false,
  isError = false,
  statusCode,
  onRetry,
  drillOn = false,
  onDrillDown,
  isFullscreen = false,
  countMode,
}) => {
  const { charts } = labels;
  const { measure, currency, productLevel, compare, highlightChanges, snapshotId } = useViewStore();
  const { scenarios } = useScenarioStore();
  const { data: snapshots = [] } = useSnapshots();
  const isComparing = compare.on && Boolean(compare.b);
  const compareALabel = isComparing
    ? resolveCompareItemLabel(compare.a || snapshotId || labels.header.compare.defaultCycle, snapshots, scenarios)
    : labels.snapshot.currentName;
  const compareBLabel = isComparing
    ? resolveCompareItemLabel(compare.b, snapshots, scenarios)
    : '';
  const isHighlightActive = highlightChanges && !isComparing;

  const safeData = useMemo(() => {
    return data
      .map((item) => {
        if (item.children && item.children.length > 0) {
          const validChildren = item.children.filter((c) => (c.value ?? 0) > 0);
          if (validChildren.length === 0) return null;
          return {
            ...item,
            children: validChildren,
            value: validChildren.reduce((s, c) => s + (c.value ?? 0), 0),
          };
        }
        return (item.value ?? 0) > 0 ? item : null;
      })
      .filter((x): x is TreemapNode => x !== null);
  }, [data]);

  const legendItems = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ name: string; color: string }> = [];
    safeData.forEach((node, idx) => {
      const cat = node.category || node.name;
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        items.push({ name: cat, color: getCategoryBaseColour(cat, idx) });
      }
    });
    return items;
  }, [safeData]);

  // Deterministic parent index map (assigned by parent index cycling)
  const parentIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    safeData.forEach((item, idx) => {
      if (item.id) map.set(item.id, idx);
      if (item.name) map.set(item.name, idx);
    });
    return map;
  }, [safeData]);

  // Grand total of all tiles in the treemap
  const totalValue = useMemo(() => {
    let sum = 0;
    for (const item of safeData) {
      if (item.children && item.children.length > 0) {
        for (const child of item.children) {
          sum += child.value || 0;
        }
      } else {
        sum += item.value || 0;
      }
    }
    return sum;
  }, [safeData]);

  const divergingScaleMax = useMemo(() => {
    if (!isComparing) return 20;
    let maxAbs = 0;
    for (const item of safeData) {
      if (item.children && item.children.length > 0) {
        for (const child of item.children) {
          maxAbs = Math.max(maxAbs, Math.abs(child.pctChange ?? 0));
        }
      } else {
        maxAbs = Math.max(maxAbs, Math.abs(item.pctChange ?? 0));
      }
    }
    return Math.max(5, Math.min(20, Math.ceil(maxAbs)));
  }, [isComparing, safeData]);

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

  if (!safeData || safeData.length === 0) {
    return <ChartEmptyState />;
  }

  const compactLegendItems: CompactLegendItem[] = isComparing
    ? [
        { id: 'dec', label: 'Decrease', color: '#DC2626', kind: 'square' },
        { id: 'inc', label: 'Increase', color: '#16A34A', kind: 'square' },
      ]
    : legendItems.map((item) => ({
        id: item.name,
        label: item.name,
        color: item.color,
        kind: 'square',
      }));

  return (
    <div className="w-full h-full flex flex-col justify-between min-h-0">
      {!isFullscreen && compactLegendItems.length > 0 && (
        <CompactLegendRow items={compactLegendItems} />
      )}
      <div className="flex-1 w-full min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <Treemap
            data={safeData}
            dataKey="value"
            aspectRatio={4 / 3}
            stroke="#FFFFFF"
            type="flat"
            isAnimationActive={false}
            content={
              <CustomizedContent
                drillOn={drillOn}
                onTileClick={onDrillDown}
                parentIndexMap={parentIndexMap}
                measure={measure}
                currency={currency}
                isComparing={isComparing}
                isHighlightActive={isHighlightActive}
                divergingScaleMax={divergingScaleMax}
                countMode={countMode}
              />
            }
          >
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const node = payload[0].payload;
                  // Never show faint hover tooltip for parent groups
                  if (node.depth === 1 && node.children && node.children.length > 0) {
                    return null;
                  }

                  // Path using LEVELS labels
                  const path = LEVELS.slice(0, productLevel).map((l) => l.label).join(' › ');

                  if (isComparing) {
                    const valA = node.valueA ?? 0;
                    const valB = node.valueB ?? node.value ?? 0;
                    const delta = node.delta ?? (valB - valA);
                    const pct = node.pctChange ?? (valA > 0 ? ((valB - valA) / valA) * 100 : 0);
                    const isDeltaPos = delta >= 0;

                    return (
                      <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1.5 z-50 min-w-[210px]">
                        <div className="text-[11px] text-text-secondary font-medium">{path}</div>
                        <div className="font-semibold text-text-primary border-b border-border pb-1 flex items-center justify-between gap-2">
                          <span>{node.name}</span>
                          <span className="text-[10px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                            Compare
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-text-secondary">{compareALabel} (A):</span>
                          <span className="font-semibold tabular-nums text-text-primary">
                            {formatCompactNumber(valA, { isNeutral: true, measure, currency })}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-text-secondary">{compareBLabel} (B):</span>
                          <span className="font-semibold tabular-nums text-text-primary">
                            {formatCompactNumber(valB, { isNeutral: true, measure, currency })}
                          </span>
                        </div>
                        <div className={`pt-1 border-t border-border flex justify-between gap-4 font-bold ${
                          isDeltaPos ? 'text-positive' : 'text-negative'
                        }`}>
                          <span>Delta (B - A):</span>
                          <span className="tabular-nums">
                            {isDeltaPos ? '+' : ''}{formatCompactNumber(delta, { measure, currency })} ({isDeltaPos ? '+' : ''}{pct.toFixed(1)}%)
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const parentVal = node.parentTotal || node.root?.value || totalValue;
                  const xPct = parentVal > 0 ? ((node.value || 0) / parentVal) * 100 : 100;
                  const yPct = totalValue > 0 ? ((node.value || 0) / totalValue) * 100 : 0;

                  if (countMode) {
                    const nodePath = node.path || path;
                    const directChildren = node.directChildrenCount ?? 0;
                    const isTopLevel = node.depth === 1;
                    const shareText = isTopLevel
                      ? `${yPct.toFixed(1)}% of total`
                      : `${xPct.toFixed(1)}% of parent · ${yPct.toFixed(1)}% of total`;
                    const countLabel =
                      countMode === 'customers' ? 'Total customers:' : 'Total forecast units:';
                    const countValue =
                      countMode === 'customers'
                        ? `${node.value || 0} customers`
                        : `${node.value || 0} units`;

                    return (
                      <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1">
                        <div className="text-[11px] text-text-secondary font-medium">{nodePath}</div>
                        <div className="font-semibold text-text-primary border-b border-border pb-1">
                          {node.name}
                        </div>
                        <div className="flex justify-between gap-4 text-text-secondary">
                          <span>Direct children:</span>
                          <span className="tabular-nums font-mono font-semibold text-text-primary">
                            {directChildren}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 font-semibold text-text-primary">
                          <span>{countLabel}</span>
                          <span className="tabular-nums font-mono">{countValue}</span>
                        </div>
                        <div className="text-[11px] text-text-secondary tabular-nums">
                          {shareText}
                        </div>
                      </div>
                    );
                  }

                  const pctString =
                    productLevel === 1
                      ? `${yPct.toFixed(1)}% of total`
                      : `${xPct.toFixed(1)}% of parent · ${yPct.toFixed(1)}% of total`;

                  const showChange = isHighlightActive && node.inScope && node.changeDelta !== undefined;
                  const changeDelta = (node.changeDelta as number | undefined) ?? 0;
                  const changePct = (node.changePct as number | undefined) ?? 0;
                  const isChangePos = changeDelta >= 0;

                  return (
                    <div className="bg-surface border border-border p-2.5 text-xs shadow-md rounded-card space-y-1">
                      <div className="text-[11px] text-text-secondary font-medium">{path}</div>
                      <div className="font-semibold text-text-primary border-b border-border pb-1">
                        {node.name}
                      </div>
                      <div className="flex justify-between gap-4 font-semibold text-text-primary">
                        <span>Value:</span>
                        <span className="tabular-nums font-mono">
                          {formatCompactNumber(node.value || 0, { isNeutral: true, measure, currency })}
                        </span>
                      </div>
                      {showChange && (
                        <div className={`flex justify-between gap-4 font-semibold ${isChangePos ? 'text-positive' : 'text-negative'}`}>
                          <span>Change:</span>
                          <span className="tabular-nums font-mono">
                            {changeDelta === 0 ? '+0' : formatCompactNumber(changeDelta, { withSign: true, measure, currency })} ({isChangePos ? '+' : ''}{changePct.toFixed(1)}%)
                          </span>
                        </div>
                      )}
                      <div className="text-[11px] text-text-secondary tabular-nums">
                        {pctString}
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
          </Treemap>
        </ResponsiveContainer>
      </div>

      {/* Category swatch legend in fullscreen only */}
      {isFullscreen && !isComparing && legendItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2 pb-0.5 text-[11px] text-text-secondary select-none shrink-0">
          {legendItems.map((item) => (
            <span key={item.name} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/10"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.name}</span>
            </span>
          ))}
        </div>
      )}

      {/* Diverging scale gradient legend in compare mode */}
      {isComparing && (
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-2 pb-0.5 text-xs text-text-secondary select-none shrink-0">
          <span className="font-bold text-negative text-xs">-{divergingScaleMax}%</span>
          <div
            className="w-36 sm:w-48 h-2.5 rounded-full border border-border shadow-inner"
            style={{
              background: 'linear-gradient(to right, #DC2626, #94A3B8, #16A34A)',
            }}
          />
          <span className="font-bold text-positive text-xs">+{divergingScaleMax}%</span>
          <span className="text-[11px] text-text-secondary ml-1">
            (% change vs {compareALabel})
          </span>
        </div>
      )}
    </div>
  );
};
