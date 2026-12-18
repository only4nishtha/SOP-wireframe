import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { PlanningTableRow, ProductLevel } from '../../types';
import { TableMode, DraftCellEdit, makeDraftKey, useTableStore } from '../../store/tableStore';
import {
  ExpandedDemandLayerItem,
  getRowDemandLayerValue,
  getVisibleDemandLayerRows,
  totalAheadExpandKey,
} from './demandLayerRows';
import { EditableCell } from './EditableCell';
import { DeltaCell } from './DeltaCell';
import { formatCompactNumber } from '../../utils/formatters';
import { TableScale, computeTableScale, formatScaledNumber, formatExactNumber } from '../../utils/tableScale';
import { labels } from '../../constants/labels';
import { LEVELS } from '../../constants/hierarchy';
import { ROW_DEFS, RowDef } from '../../constants/tableRows';
import { convertFromBaseUnits, convertToBaseUnits } from '@shared/measure';
import { useViewStore } from '../../store/viewStore';
import { getStraddlingTooltip } from '../../utils/weekSplit';

interface PlanningTableProps {
  rows: PlanningTableRow[];
  period: string[];
  currentMonthIndex: number;
  level: ProductLevel;
  productLevelNum?: number;
  rowLabels?: Record<string, string>;
  mode: TableMode;
  draftEdits: Record<string, DraftCellEdit>;
  overriddenCells?: Set<string>;
  onCellEdit: (row: PlanningTableRow, defType: 'opportunity' | 'actualFcst' | 'risk', month: string, deltaBase: number) => void;
  onCellRevert?: (row: PlanningTableRow, defType: 'opportunity' | 'actualFcst' | 'risk', month: string) => void;
  isLoading?: boolean;
  isFullscreen?: boolean;
  scale?: TableScale;
}

function getLevelValue(row: PlanningTableRow, levelId: number): string {
  switch (levelId) {
    case 1: return row.category || '—';
    case 2: return row.sop || '—';
    case 3: return row.brand || '—';
    case 4: return row.forecastGroup || '—';
    case 5: return row.forecastUnit || row.product || '—';
    default: return '—';
  }
}

function getApgValue(row: PlanningTableRow): string {
  return row.apg || row.customerGroup || 'All';
}

let measureCanvas: HTMLCanvasElement | null = null;
function measureTextWidth(text: string, font: string): number {
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
  }
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return text.length * 7;
  ctx.font = font;
  return ctx.measureText(text).width;
}

const DEFAULT_LEVEL_WIDTH = 120;
const DEFAULT_APG_WIDTH = 120;
const DEFAULT_DEF_WIDTH = 260;
const COMPACT_LEVEL_WIDTH = 96;
const COMPACT_APG_WIDTH = 96;
const COMPACT_DEF_WIDTH = 220;
const DEFAULT_PERIOD_WIDTH = 96;
const PERIOD_AUTOFIT_MIN = 64;
const PERIOD_AUTOFIT_MAX = 120;
const MIN_COL_WIDTH = 56;
const MAX_COL_WIDTH = 480;
const AUTOFIT_MAX_WIDTH = 360;

export const PlanningTable: React.FC<PlanningTableProps> = ({
  rows,
  period,
  currentMonthIndex,
  level,
  productLevelNum,
  rowLabels,
  mode,
  draftEdits,
  overriddenCells,
  onCellEdit,
  onCellRevert,
  isLoading = false,
  isFullscreen = false,
  scale,
}) => {
  const { measure, currency, timeGrain, compare } = useViewStore();
  const {
    hiddenRows,
    columnWidths,
    wrapText,
    rowDensity,
    fitColumnsNonce,
    setColumnWidth,
    setColumnWidths,
    expandedLayerNodes,
    toggleLayerNode,
  } = useTableStore();
  const expandedLayerSet = useMemo(() => new Set(expandedLayerNodes), [expandedLayerNodes]);
  const [showAllCols, setShowAllCols] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [isHorizontallyScrolled, setIsHorizontallyScrolled] = useState(false);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setContainerWidth(el.clientWidth);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ro = new ResizeObserver((entries) => {
      const nextW = entries[0]?.contentRect.width ?? el.clientWidth;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setContainerWidth(Math.round(nextW));
      }, 100);
    });
    ro.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      ro.disconnect();
    };
  }, [rows.length, isLoading]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const scrolled = e.currentTarget.scrollLeft > 0;
    setIsHorizontallyScrolled((prev) => (prev === scrolled ? prev : scrolled));
  }, []);

  const isComparing = compare.on && Boolean(compare.b);
  const nameA = 'Current cycle';
  const nameB = compare.b;

  const effectiveScale = useMemo(
    () => scale ?? computeTableScale(rows, period, isComparing),
    [scale, rows, period, isComparing]
  );

  const activeLevel = productLevelNum || (level === 'product' ? 5 : 3);
  const activeLevels = useMemo(
    () => LEVELS.filter((l) => l.id <= activeLevel),
    [activeLevel]
  );

  const {
    visibleLevels,
    showApg,
    contextText,
    hasHiddenConstants,
  } = useMemo(() => {
    if (!rows || rows.length === 0) {
      return {
        visibleLevels: activeLevels,
        showApg: true,
        contextText: '',
        hasHiddenConstants: false,
      };
    }

    const constantLevels = activeLevels.filter((lvl) => {
      if (lvl.id === activeLevel) return false;
      const first = getLevelValue(rows[0], lvl.id);
      return rows.every((r) => getLevelValue(r, lvl.id) === first);
    });
    const constantIds = new Set(constantLevels.map((l) => l.id));

    const firstApg = getApgValue(rows[0]);
    const isApgConstant = rows.every((r) => getApgValue(r) === firstApg);

    const levelParts = constantLevels
      .map((l) => getLevelValue(rows[0], l.id))
      .filter((v) => v && v !== '—')
      .join(' › ');
    const apgPart = isApgConstant ? `APG: ${firstApg}` : '';
    const ctx = [levelParts, apgPart].filter(Boolean).join(' · ');

    const hasConst = constantLevels.length > 0 || isApgConstant;

    return {
      visibleLevels: showAllCols
        ? activeLevels
        : activeLevels.filter((l) => !constantIds.has(l.id)),
      showApg: showAllCols ? true : !isApgConstant,
      contextText: ctx,
      hasHiddenConstants: hasConst,
    };
  }, [rows, activeLevels, activeLevel, showAllCols]);

  const visibleRowDefs = useMemo(() => {
    const hasLinesData = rows.some((r) => r.lines !== undefined);
    return ROW_DEFS.filter((def) => {
      if (hiddenRows.includes(def.id)) return false;
      if (def.editable) return true;
      if (!hasLinesData) return def.id === 'af';
      return rows.some((r) =>
        period.some((m) => {
          const val = (r.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m];
          return val !== null && val !== undefined;
        })
      );
    });
  }, [rows, period, hiddenRows]);

  const computeAutoFitWidth = useCallback(
    (colKey: string): number => {
      const clamp = (w: number) => Math.min(AUTOFIT_MAX_WIDTH, Math.max(MIN_COL_WIDTH, Math.ceil(w)));
      if (colKey.startsWith('lvl_')) {
        const levelId = Number(colKey.slice(4));
        const lvl = visibleLevels.find((l) => l.id === levelId);
        let maxW = measureTextWidth(lvl?.label || '', '600 10px Inter, system-ui, sans-serif') + 24;
        for (const r of rows) {
          const w = measureTextWidth(getLevelValue(r, levelId), '500 12px Inter, system-ui, sans-serif') + 24;
          if (w > maxW) maxW = w;
        }
        return clamp(maxW);
      }
      if (colKey === 'apg') {
        let maxW = measureTextWidth('APG', '600 10px Inter, system-ui, sans-serif') + 24;
        for (const r of rows) {
          const w = measureTextWidth(getApgValue(r), '400 12px Inter, system-ui, sans-serif') + 24;
          if (w > maxW) maxW = w;
        }
        return clamp(maxW);
      }
      if (colKey === 'definition') {
        let maxW = measureTextWidth(isComparing ? 'A / B Legend' : 'Definition', '600 10px Inter, system-ui, sans-serif') + 20;
        for (const def of visibleRowDefs) {
          const label = rowLabels?.[def.id] || def.defaultLabel;
          const weight = def.bold ? '700' : def.id === 'selected' || def.id === 'opportunity' || def.id === 'risk' ? '600' : '400';
          const extra = (def.indented ? 12 : 0) + 20;
          const w = measureTextWidth(label, `${weight} 12px Inter, system-ui, sans-serif`) + extra;
          if (w > maxW) maxW = w;
        }
        return clamp(maxW);
      }
      return DEFAULT_LEVEL_WIDTH;
    },
    [rows, visibleLevels, visibleRowDefs, rowLabels, isComparing]
  );

  const toMeasure = useCallback(
    (baseUnits: number, upc: number, prc: number, kg: number = 0.5) =>
      convertFromBaseUnits(baseUnits, measure, { unitsPerCase: upc, kgPerUnit: kg, price: prc, currency }),
    [measure, currency]
  );

  const toBase = (valInMeasure: number, upc: number, prc: number, kg: number = 0.5) =>
    convertToBaseUnits(valInMeasure, measure, { unitsPerCase: upc, kgPerUnit: kg, price: prc, currency });

  const computePeriodAutoFitWidth = useCallback(
    (m: string, mIdx: number): number => {
      const isPast = mIdx < currentMonthIndex;
      const straddling = Boolean(getStraddlingTooltip(m));
      let maxTextW = measureTextWidth(m, '600 10px Inter, system-ui, sans-serif') + (straddling ? 34 : 0);
      const subLabelW = measureTextWidth(
        isPast ? labels.table.rows.actual : labels.table.rows.forecast,
        '400 8px Inter, system-ui, sans-serif'
      );
      if (subLabelW > maxTextW) maxTextW = subLabelW;

      for (const row of rows) {
        const upc = row.unitsPerCase || 12;
        const prc = row.price || 100;
        const fu = row.forecastUnit || row.product || row.forecastGroup || row.brand || row.id;
        const apg = row.apg || 'All';
        const cellDelta = draftEdits[makeDraftKey(fu, apg, m)];
        const fcstDeltaMeasure = cellDelta?.forecast !== undefined ? toMeasure(cellDelta.forecast, upc, prc) : 0;

        for (const def of visibleRowDefs) {
          let text = '–';
          let font = '400 12px Inter, system-ui, sans-serif';
          let extra = 0;

          if (def.id === 'opportunity' || def.id === 'selected' || def.id === 'risk') {
            if (isPast) {
              const pastVal = def.id === 'selected' ? row.lines?.selected?.[m] : undefined;
              text = pastVal == null ? '–' : formatScaledNumber(pastVal, effectiveScale, { isNeutral: true });
            } else {
              const defKey = def.id === 'selected' ? 'actualFcst' : def.id;
              if (isComparing) {
                const valA = row.definitions[defKey][m] ?? null;
                const valB = row.definitionsB?.[defKey]?.[m] ?? null;
                if (valA === null || valB === null) {
                  text = '–';
                } else {
                  const fA = formatScaledNumber(valA, effectiveScale, { isNeutral: true });
                  const fB = formatScaledNumber(valB, effectiveScale, { isNeutral: true });
                  const wA = measureTextWidth(fA, '700 9px Inter, system-ui, sans-serif') + 12;
                  const wB = measureTextWidth(fB, '700 9px Inter, system-ui, sans-serif') + 12;
                  if (wA > maxTextW) maxTextW = wA;
                  if (wB > maxTextW) maxTextW = wB;
                  continue;
                }
              } else {
              const baseVal = row.definitions[defKey][m] ?? 0;
              const deltaField = def.id === 'selected' ? 'forecast' : def.id;
              const deltaBase = cellDelta?.[deltaField];
              const hasEdit = deltaBase !== undefined && deltaBase !== 0;
              const currentVal = deltaBase !== undefined ? baseVal + toMeasure(deltaBase, upc, prc) : baseVal;
              const diffVal = hasEdit ? toMeasure(deltaBase, upc, prc) : (row.diffs?.[defKey]?.[m] ?? 0);
              if (mode === 'delta') {
                text = formatScaledNumber(diffVal, effectiveScale, { withSign: true });
              } else {
                font = def.id === 'selected' ? '500 12px Inter, system-ui, sans-serif' : '600 12px Inter, system-ui, sans-serif';
                text = formatScaledNumber(currentVal, effectiveScale, {
                  isNeutral: def.id !== 'risk',
                  withSign: def.id === 'risk' || def.id === 'opportunity',
                });
                if (mode === 'edit') extra = 8;
              }
              }
            }
          } else if (def.forecastOnly) {
            const rawVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m];
            if (isPast || rawVal === null || rawVal === undefined) {
              text = rawVal == null ? '–' : formatScaledNumber(rawVal, effectiveScale, { isNeutral: true });
            } else {
              const baseVal = rawVal;
              const liveVal = def.id === 'totalAhead' ? baseVal + fcstDeltaMeasure : baseVal;
              text = formatScaledNumber(liveVal, effectiveScale, { isNeutral: true });
            }
          } else if (def.format === 'percent') {
            const baseVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m] ?? null;
            let val = baseVal;
            if (def.id === 'growthCur' && !isPast && fcstDeltaMeasure !== 0) {
              const baseAf = row.lines?.af?.[m] ?? (row.definitions.actualFcst[m] ?? 0);
              const liveAf = baseAf + fcstDeltaMeasure;
              const afPy1 =
                baseVal !== null && baseVal !== -1
                  ? baseAf / (1 + baseVal)
                  : (row.lines?.actualsPY1?.[m] ?? null);
              if (afPy1 !== null && afPy1 !== 0) {
                val = liveAf / afPy1 - 1;
              }
            }
            if (val == null) {
              text = '–';
            } else {
              text = formatCompactNumber(val * 100, { format: 'percent', withSign: val > 0 });
              if (val !== 0) font = '500 12px Inter, system-ui, sans-serif';
            }
          } else if (def.id === 'af') {
            const baseVal =
              row.lines?.af?.[m] ??
              (isPast ? (row.pastActuals?.[m] ?? 0) : (row.definitions.actualFcst[m] ?? 0));
            const liveVal = !isPast ? baseVal + fcstDeltaMeasure : baseVal;
            text = formatScaledNumber(liveVal, effectiveScale, { isNeutral: true });
            font = '700 12px Inter, system-ui, sans-serif';
          } else {
            const rawVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m] ?? null;
            text = rawVal == null ? '–' : formatScaledNumber(rawVal, effectiveScale, { isNeutral: true });
          }

          const w = measureTextWidth(text, font) + extra;
          if (w > maxTextW) maxTextW = w;
        }
      }

      return Math.min(PERIOD_AUTOFIT_MAX, Math.max(PERIOD_AUTOFIT_MIN, Math.ceil(maxTextW + 20)));
    },
    [rows, visibleRowDefs, currentMonthIndex, draftEdits, effectiveScale, mode, isComparing, toMeasure]
  );

  const isCompactDefaults = period.length > 12;
  const defaultLevelWidth = isCompactDefaults ? COMPACT_LEVEL_WIDTH : DEFAULT_LEVEL_WIDTH;
  const defaultApgWidth = isCompactDefaults ? COMPACT_APG_WIDTH : DEFAULT_APG_WIDTH;
  const defaultDefWidth = isCompactDefaults ? COMPACT_DEF_WIDTH : DEFAULT_DEF_WIDTH;

  const stickyLayout = useMemo(() => {
    const getColWidth = (colKey: string, fallback: number) => columnWidths[colKey] ?? fallback;
    let accLeft = 0;
    const levelWidths = visibleLevels.map((lvl) => getColWidth(`lvl_${lvl.id}`, defaultLevelWidth));
    const levelLefts = visibleLevels.map((_, idx) => {
      const l = accLeft;
      accLeft += levelWidths[idx];
      return l;
    });
    const apgWidth = getColWidth('apg', defaultApgWidth);
    const apgLeft = accLeft;
    if (showApg) accLeft += apgWidth;
    const defWidth = getColWidth('definition', defaultDefWidth);
    const defLeft = accLeft;
    const totalWidth = accLeft + defWidth;
    return { levelWidths, levelLefts, apgWidth, apgLeft, defWidth, defLeft, totalWidth };
  }, [visibleLevels, showApg, columnWidths, defaultLevelWidth, defaultApgWidth, defaultDefWidth]);

  const hasPeriodOverrides = period.some((m) => columnWidths[`period_${m}`] !== undefined);
  const availableWidth = Math.max(0, containerWidth - stickyLayout.totalWidth);
  const canStretch = containerWidth > 0 && period.length * DEFAULT_PERIOD_WIDTH <= availableWidth;
  const isStretchMode = canStretch && !hasPeriodOverrides;

  const periodWidths = useMemo(() => {
    const count = period.length;
    if (count === 0) return [];
    if (isStretchMode) return [];

    return period.map((m, idx) => {
      const override = columnWidths[`period_${m}`];
      if (override !== undefined) return override;
      if (canStretch) {
        return Math.max(DEFAULT_PERIOD_WIDTH, Math.floor(availableWidth / count));
      }
      if (containerWidth === 0) return DEFAULT_PERIOD_WIDTH;
      return computePeriodAutoFitWidth(m, idx);
    });
  }, [period, containerWidth, availableWidth, canStretch, isStretchMode, columnWidths, computePeriodAutoFitWidth, timeGrain]);

  const lastFitNonceRef = useRef(fitColumnsNonce);
  useEffect(() => {
    if (fitColumnsNonce > 0 && fitColumnsNonce !== lastFitNonceRef.current) {
      lastFitNonceRef.current = fitColumnsNonce;
      const fitted: Record<string, number> = {};
      for (const lvl of visibleLevels) {
        fitted[`lvl_${lvl.id}`] = computeAutoFitWidth(`lvl_${lvl.id}`);
      }
      if (showApg) {
        fitted.apg = computeAutoFitWidth('apg');
      }
      fitted.definition = computeAutoFitWidth('definition');
      period.forEach((m, idx) => {
        fitted[`period_${m}`] = computePeriodAutoFitWidth(m, idx);
      });
      setColumnWidths(fitted);
    }
  }, [fitColumnsNonce, visibleLevels, showApg, period, computeAutoFitWidth, computePeriodAutoFitWidth, setColumnWidths]);

  const startResize = (colKey: string, initialWidth: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, Math.round(initialWidth + (ev.clientX - startX))));
      setColumnWidth(colKey, next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderSplitCell = (
    valA: number,
    valB: number,
    periodLabel: string,
    wStyle: React.CSSProperties | undefined,
    topBorderCls: string,
    boundaryCls: string,
    rowSpan?: number
  ) => {
    const delta = valB - valA;
    const isPos = delta >= 0;
    const pct = valA !== 0 ? ((delta / Math.abs(valA)) * 100).toFixed(1) : '0.0';
    const formattedA = formatScaledNumber(valA, effectiveScale, { isNeutral: true });
    const formattedB = formatScaledNumber(valB, effectiveScale, { isNeutral: true });
    const exactA = formatExactNumber(valA, { isNeutral: true, measure, currency }) ?? '0';
    const exactB = formatExactNumber(valB, { isNeutral: true, measure, currency }) ?? '0';
    const exactDelta = formatExactNumber(delta, { withSign: true, measure, currency }) ?? '0';
    const formattedDelta = `${exactDelta} (${isPos ? '+' : ''}${pct}%)`;
    const ariaLabel = `${periodLabel}: ${nameA} is ${exactA}, ${nameB} is ${exactB}, delta is ${formattedDelta}`;
    const title = `A (${nameA}): ${exactA}\nB (${nameB}): ${exactB}\nΔ (B - A): ${formattedDelta}`;

    return (
      <td
        key={periodLabel}
        rowSpan={rowSpan}
        aria-label={ariaLabel}
        title={title}
        style={{
          ...wStyle,
          background: 'linear-gradient(135deg, transparent calc(50% - 1px), #CBD5E1 calc(50% - 0.5px), #CBD5E1 calc(50% + 0.5px), transparent calc(50% + 1px))',
        }}
        className={`relative p-1 ${boundaryCls} ${topBorderCls} h-[28px] cursor-help select-none hover:bg-[#FFFBEB] transition-colors align-middle`}
      >
        <div className="absolute top-0.5 left-1 text-[9px] font-bold text-primary-700 leading-none tabular-nums">
          {formattedA}
        </div>
        <div className="absolute bottom-0.5 right-1 text-[9px] font-bold text-[#D97706] leading-none tabular-nums">
          {formattedB}
        </div>
      </td>
    );
  };

  if (isLoading) {
    return (
      <div className="w-full h-64 flex items-center justify-center bg-surface border border-border animate-pulse text-xs text-text-secondary">
        {labels.table.loading}
      </div>
    );
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="w-full h-48 flex items-center justify-center bg-surface border border-border text-xs text-text-secondary">
        {labels.table.noData}
      </div>
    );
  }

  const rowH = isFullscreen
    ? 'h-[28px]'
    : rowDensity === 'compact'
      ? 'h-[24px]'
      : rowDensity === 'comfortable'
        ? 'h-[36px]'
        : 'h-[28px]';
  const cellPy = isFullscreen
    ? 'py-0.5'
    : rowDensity === 'compact'
      ? 'py-0.5'
      : rowDensity === 'comfortable'
        ? 'py-1.5'
        : 'py-1';

  const { levelWidths, levelLefts, apgWidth, apgLeft, defWidth, defLeft, totalWidth: stickyTotalWidth } = stickyLayout;
  const tableTotalWidth = stickyTotalWidth + periodWidths.reduce((acc, w) => acc + w, 0);
  const tableMinWidth = stickyTotalWidth + period.length * DEFAULT_PERIOD_WIDTH;

  const renderDefinitionCell = (def: RowDef, isFirstSubRow: boolean, row?: PlanningTableRow) => {
    const label = rowLabels?.[def.id] || def.defaultLabel;
    let colorCls = 'text-text-secondary bg-surface group-hover:bg-[#F7F7FD]';
    if (def.id === 'opportunity') {
      colorCls = 'font-semibold italic text-positive bg-[#F2FAF6] group-hover:bg-[#EBF7F1]';
    } else if (def.id === 'risk') {
      colorCls = 'font-semibold italic text-negative bg-[#FDF5F4] group-hover:bg-[#FCECEB]';
    } else if (def.id === 'selected') {
      colorCls = 'font-semibold text-text-primary bg-surface group-hover:bg-[#F7F7FD]';
    } else if (def.bold) {
      colorCls = 'font-bold text-text-primary bg-surface group-hover:bg-[#F7F7FD]';
    }

    const canExpand = def.id === 'totalAhead' && Boolean(row?.demandLayers);
    const expandKey = row ? totalAheadExpandKey(row.id) : '';
    const isRowExpanded = canExpand && expandedLayerSet.has(expandKey);

    const topSep = isFirstSubRow ? '#C8CCDA' : '#EFF1F6';
    const boxShadow = isHorizontallyScrolled
      ? `inset -1px 0 0 #E0E3EC, inset 0 1px 0 ${topSep}, 4px 0 8px -2px rgba(0, 0, 0, 0.10)`
      : `inset -1px 0 0 #E0E3EC, inset 0 1px 0 ${topSep}`;

    return (
      <td
        style={{
          left: `${defLeft}px`,
          width: `${defWidth}px`,
          minWidth: `${defWidth}px`,
          maxWidth: `${defWidth}px`,
          boxShadow,
        }}
        title={label}
        className={`sticky z-10 ${cellPy} px-2 ${wrapText ? 'whitespace-normal' : 'whitespace-nowrap'} transition-colors ${colorCls}`}
      >
        <div className={`flex items-center gap-1 ${def.indented ? 'pl-[12px]' : ''}`}>
          {canExpand && (
            <button
              type="button"
              onClick={() => toggleLayerNode(expandKey)}
              aria-expanded={isRowExpanded}
              aria-label={
                isRowExpanded
                  ? labels.demandLayers.collapseRow(label)
                  : labels.demandLayers.expandRow(label)
              }
              className="p-0.5 rounded hover:bg-bg-subtle text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              {isRowExpanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
            </button>
          )}
          <span
            style={wrapText ? { overflowWrap: 'break-word', wordBreak: 'normal' } : undefined}
            className={wrapText ? 'line-clamp-3 whitespace-normal leading-[1.25]' : 'block truncate'}
          >
            {label}
          </span>
        </div>
      </td>
    );
  };

  const renderLayerDefinitionCell = (item: ExpandedDemandLayerItem) => {
    const indentCls =
      item.indentLevel === 1
        ? 'pl-[20px]'
        : item.indentLevel === 2
          ? 'pl-[34px]'
          : 'pl-[48px]';
    const colorCls =
      item.indentLevel === 1
        ? 'font-medium text-text-primary bg-surface group-hover:bg-[#F7F7FD]'
        : 'text-text-secondary bg-surface group-hover:bg-[#F7F7FD]';
    const boxShadow = isHorizontallyScrolled
      ? 'inset -1px 0 0 #E0E3EC, inset 0 1px 0 #EFF1F6, 4px 0 8px -2px rgba(0, 0, 0, 0.10)'
      : 'inset -1px 0 0 #E0E3EC, inset 0 1px 0 #EFF1F6';

    return (
      <td
        style={{
          left: `${defLeft}px`,
          width: `${defWidth}px`,
          minWidth: `${defWidth}px`,
          maxWidth: `${defWidth}px`,
          boxShadow,
        }}
        title={item.label}
        className={`sticky z-10 ${cellPy} px-2 ${wrapText ? 'whitespace-normal' : 'whitespace-nowrap'} transition-colors ${colorCls}`}
      >
        <div className={`flex items-center gap-1 ${indentCls}`}>
          {item.hasChildren ? (
            <button
              type="button"
              onClick={() => toggleLayerNode(item.key)}
              aria-expanded={item.isExpanded}
              aria-label={
                item.isExpanded
                  ? labels.demandLayers.collapseRow(item.label)
                  : labels.demandLayers.expandRow(item.label)
              }
              className="p-0.5 rounded hover:bg-bg-subtle text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              {item.isExpanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
            </button>
          ) : (
            <span className="w-4 inline-block shrink-0" />
          )}
          <span
            style={wrapText ? { overflowWrap: 'break-word', wordBreak: 'normal' } : undefined}
            className={wrapText ? 'line-clamp-3 whitespace-normal leading-[1.25]' : 'block truncate'}
          >
            {item.label}
          </span>
        </div>
      </td>
    );
  };

  const renderLayerPeriodCell = (
    row: PlanningTableRow,
    item: ExpandedDemandLayerItem,
    m: string,
    mIdx: number,
    colWidth: number
  ) => {
    const isPast = mIdx < currentMonthIndex;
    const isFirstForecast = mIdx === currentMonthIndex && currentMonthIndex > 0;
    const boundaryCls = isFirstForecast ? 'border-l border-l-[#C8CCDA]' : '';
    const upc = row.unitsPerCase || 12;
    const prc = row.price || 100;
    const fu = row.forecastUnit || row.product || row.forecastGroup || row.brand || row.id;
    const apg = row.apg || 'All';
    const cellDelta = draftEdits[makeDraftKey(fu, apg, m)];
    const fcstDeltaMeasure =
      cellDelta?.forecast !== undefined ? toMeasure(cellDelta.forecast, upc, prc) : 0;
    const wStyle = isStretchMode
      ? undefined
      : { width: `${colWidth}px`, minWidth: `${colWidth}px`, maxWidth: `${colWidth}px` };

    const val = getRowDemandLayerValue(row, item.node.id, m, isPast ? 0 : fcstDeltaMeasure);

    if (isPast) {
      return (
        <td
          key={m}
          style={wStyle}
          title={val === null ? undefined : formatExactNumber(val, { isNeutral: !item.isSigned, withSign: item.isSigned, measure, currency })}
          className={`${cellPy} px-2 text-center text-text-secondary/60 tabular-nums whitespace-nowrap ${boundaryCls} border-t border-[#EFF1F6] bg-[#F1F2F7]`}
        >
          {val === null
            ? '–'
            : formatScaledNumber(val, effectiveScale, {
                isNeutral: !item.isSigned,
                withSign: item.isSigned,
              })}
        </td>
      );
    }

    const displayVal = val ?? 0;
    const signCls =
      displayVal < 0
        ? 'text-negative'
        : item.indentLevel === 1
          ? 'text-text-primary'
          : 'text-text-secondary';

    return (
      <td
        key={m}
        style={wStyle}
        title={formatExactNumber(displayVal, { isNeutral: !item.isSigned, withSign: item.isSigned, measure, currency })}
        className={`${cellPy} px-2 text-center tabular-nums whitespace-nowrap ${boundaryCls} border-t border-[#EFF1F6] ${signCls}`}
      >
        {formatScaledNumber(displayVal, effectiveScale, {
          isNeutral: !item.isSigned,
          withSign: item.isSigned,
        })}
      </td>
    );
  };

  const renderPeriodCell = (row: PlanningTableRow, def: RowDef, m: string, mIdx: number, colWidth: number, isFirstSubRow: boolean) => {
    const isPast = mIdx < currentMonthIndex;
    const isFirstForecast = mIdx === currentMonthIndex && currentMonthIndex > 0;
    const boundaryCls = isFirstForecast ? 'border-l border-l-[#C8CCDA]' : '';
    const upc = row.unitsPerCase || 12;
    const prc = row.price || 100;
    const fu = row.forecastUnit || row.product || row.forecastGroup || row.brand || row.id;
    const apg = row.apg || 'All';
    const cellDelta = draftEdits[makeDraftKey(fu, apg, m)];
    const fcstDeltaMeasure = cellDelta?.forecast !== undefined ? toMeasure(cellDelta.forecast, upc, prc) : 0;
    const topBorderCls = isFirstSubRow ? 'border-t border-border-strong' : 'border-t border-[#EFF1F6]';
    const wStyle = isStretchMode ? undefined : { width: `${colWidth}px`, minWidth: `${colWidth}px`, maxWidth: `${colWidth}px` };

    if (def.id === 'opportunity' || def.id === 'selected' || def.id === 'risk') {
      if (isPast) {
        const pastVal = def.id === 'selected' ? row.lines?.selected?.[m] : undefined;
        return (
          <td
            key={m}
            style={wStyle}
            title={formatExactNumber(pastVal, { isNeutral: true, measure, currency })}
            className={`${cellPy} px-2 text-center text-text-secondary/60 tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls} bg-[#F1F2F7]`}
          >
            {pastVal === null || pastVal === undefined
              ? '–'
              : formatScaledNumber(pastVal, effectiveScale, { isNeutral: true })}
          </td>
        );
      }

      const defKey = def.id === 'selected' ? 'actualFcst' : def.id;
      if (isComparing) {
        const valA = row.definitions[defKey][m] ?? null;
        const valB = row.definitionsB?.[defKey]?.[m] ?? null;
        if (valA === null || valB === null) {
          return (
            <td
              key={m}
              style={wStyle}
              className={`${cellPy} px-2 text-center text-text-secondary/60 tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls}`}
            >
              –
            </td>
          );
        }
        return renderSplitCell(valA, valB, `${m} ${def.defaultLabel}`, wStyle, topBorderCls, boundaryCls);
      }

      const baseVal = row.definitions[defKey][m] ?? 0;
      const deltaField = def.id === 'selected' ? 'forecast' : def.id;
      const deltaBase = cellDelta?.[deltaField];
      const isOverridden = Boolean(defKey === 'actualFcst' && overriddenCells?.has(`${row.id}:${m}`));
      const hasEdit = (deltaBase !== undefined && deltaBase !== 0) || isOverridden;
      const currentVal = deltaBase !== undefined ? baseVal + toMeasure(deltaBase, upc, prc) : baseVal;
      const diffVal = (deltaBase !== undefined && deltaBase !== 0) ? toMeasure(deltaBase, upc, prc) : (row.diffs?.[defKey]?.[m] ?? 0);

      if (mode === 'delta') {
        return (
          <td key={m} style={wStyle} className={`${cellPy} px-1.5 text-center whitespace-nowrap ${boundaryCls} ${topBorderCls}`}>
            <DeltaCell delta={diffVal} measure={measure} currency={currency} scale={effectiveScale} />
          </td>
        );
      }

      const textCls =
        def.id === 'opportunity'
          ? 'text-positive font-semibold'
          : def.id === 'risk'
            ? 'text-negative font-semibold'
            : 'text-text-primary font-medium';

      return (
        <td
          key={m}
          style={wStyle}
          className={`${cellPy} px-2 text-center tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls} ${textCls} ${hasEdit
            ? diffVal > 0
              ? 'bg-[#F0FAF5]'
              : 'bg-[#FDF3F2]'
            : mode === 'edit'
              ? 'bg-surface border-primary-300'
              : ''
            }`}
        >
          <EditableCell
            value={currentVal}
            originalValue={baseVal}
            isEditable={mode === 'edit'}
            rowType={def.id === 'selected' ? 'forecast' : def.id}
            measure={measure}
            currency={currency}
            scale={effectiveScale}
            isNegative={def.id === 'risk'}
            hasEdit={hasEdit}
            onChange={(newVal) => {
              const newDeltaBase = toBase(newVal, upc, prc) - toBase(baseVal, upc, prc);
              onCellEdit(row, defKey, m, newDeltaBase);
            }}
            onRevert={() => onCellRevert?.(row, defKey, m)}
          />
        </td>
      );
    }

    if (def.forecastOnly) {
      const rawVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m];
      if (isPast) {
        return (
          <td
            key={m}
            style={wStyle}
            title={formatExactNumber(rawVal, { isNeutral: true, measure, currency })}
            className={`${cellPy} px-2 text-center text-text-secondary/60 tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls} bg-[#F1F2F7]`}
          >
            {rawVal === null || rawVal === undefined
              ? '–'
              : formatScaledNumber(rawVal, effectiveScale, { isNeutral: true })}
          </td>
        );
      }
      if (rawVal === null || rawVal === undefined) {
        return (
          <td
            key={m}
            style={wStyle}
            className={`${cellPy} px-2 text-center text-text-secondary/60 tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls}`}
          >
            –
          </td>
        );
      }
      const baseVal = rawVal;
      const liveVal = def.id === 'totalAhead' ? baseVal + fcstDeltaMeasure : baseVal;
      return (
        <td
          key={m}
          style={wStyle}
          title={formatExactNumber(liveVal, { isNeutral: true, measure, currency })}
          className={`${cellPy} px-2 text-center text-text-secondary tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls}`}
        >
          {formatScaledNumber(liveVal, effectiveScale, { isNeutral: true })}
        </td>
      );
    }

    if (def.format === 'percent') {
      const baseVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m] ?? null;
      let val = baseVal;
      if (def.id === 'growthCur' && !isPast && fcstDeltaMeasure !== 0) {
        const baseAf = row.lines?.af?.[m] ?? (row.definitions.actualFcst[m] ?? 0);
        const liveAf = baseAf + fcstDeltaMeasure;
        const afPy1 =
          baseVal !== null && baseVal !== -1
            ? baseAf / (1 + baseVal)
            : (row.lines?.actualsPY1?.[m] ?? null);
        if (afPy1 !== null && afPy1 !== 0) {
          val = liveAf / afPy1 - 1;
        }
      }

      if (val === null || val === undefined) {
        return (
          <td
            key={m}
            style={wStyle}
            className={`${cellPy} px-2 text-center text-text-secondary/60 tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls} ${isPast ? 'bg-[#F1F2F7]' : ''
              }`}
          >
            –
          </td>
        );
      }

      const pct = val * 100;
      const formatted = formatCompactNumber(pct, { format: 'percent', withSign: val > 0 });
      const cellCls =
        val > 0
          ? 'text-positive bg-[#F2FAF6] font-medium'
          : val < 0
            ? 'text-negative bg-[#FDF5F4] font-medium'
            : 'text-text-secondary';

      return (
        <td
          key={m}
          style={wStyle}
          title={`${val > 0 ? '+' : ''}${pct.toFixed(2)}%`}
          className={`${cellPy} px-2 text-center tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls} ${cellCls}`}
        >
          {formatted}
        </td>
      );
    }

    if (def.id === 'af') {
      const baseVal =
        row.lines?.af?.[m] ??
        (isPast ? (row.pastActuals?.[m] ?? 0) : (row.definitions.actualFcst[m] ?? 0));
      const liveVal = !isPast ? baseVal + fcstDeltaMeasure : baseVal;
      return (
        <td
          key={m}
          style={wStyle}
          title={formatExactNumber(liveVal, { isNeutral: true, measure, currency })}
          className={`${cellPy} px-2 text-center font-bold text-text-primary tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls} ${isPast ? 'bg-[#F1F2F7]' : ''
            }`}
        >
          {formatScaledNumber(liveVal, effectiveScale, { isNeutral: true })}
        </td>
      );
    }

    const rawVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m] ?? null;
    return (
      <td
        key={m}
        style={wStyle}
        title={formatExactNumber(rawVal, { isNeutral: true, measure })}
        className={`${cellPy} px-2 text-center text-text-secondary tabular-nums whitespace-nowrap ${boundaryCls} ${topBorderCls} ${isPast ? 'bg-[#F1F2F7]' : ''
          }`}
      >
        {rawVal === null || rawVal === undefined
          ? '–'
          : formatScaledNumber(rawVal, effectiveScale, { isNeutral: true })}
      </td>
    );
  };

  const stickyHeaderBoxShadow = 'inset -1px 0 0 #090870, inset 0 -1px 0 #090870';
  const defHeaderBoxShadow = isHorizontallyScrolled
    ? `${stickyHeaderBoxShadow}, 4px 0 8px -2px rgba(0, 0, 0, 0.22)`
    : stickyHeaderBoxShadow;
  const stickyBodyBoxShadow = 'inset -1px 0 0 #E0E3EC, inset 0 1px 0 #C8CCDA';

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full border-t border-border-strong select-text bg-surface">
      {hasHiddenConstants && (
        <div className="shrink-0 bg-primary-50/60 border-b border-border px-3 py-1 flex items-center justify-between text-[11px] text-text-secondary">
          <span className="truncate">
            <span className="font-medium text-text-primary">{contextText}</span>
          </span>
          <button
            type="button"
            onClick={() => setShowAllCols((v) => !v)}
            className="ml-3 shrink-0 text-primary-700 hover:underline font-medium cursor-pointer"
          >
            {showAllCols ? 'Hide constant columns' : 'Show all columns'}
          </button>
        </div>
      )}

      {isComparing && (
        <div className="shrink-0 bg-amber-50/90 border-b border-amber-200 px-4 py-1.5 flex items-center justify-between text-xs text-amber-950 font-medium">
          <div className="flex items-center gap-3">
            <span className="font-semibold uppercase tracking-wider text-[10px] px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
              Compare Mode (View-Only)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-primary-700"></span>
              <span><strong>A (Top-Left):</strong> {nameA}</span>
            </span>
            <span className="text-amber-400 font-bold">⧸</span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#D97706]"></span>
              <span><strong>B (Bottom-Right):</strong> {nameB}</span>
            </span>
          </div>
          <div className="text-[11px] text-amber-800">
            Hover any split cell to view Δ (B - A)
          </div>
        </div>
      )}

      {visibleRowDefs.length === 0 ? (
        <div className="w-full h-32 flex items-center justify-center text-xs text-text-secondary">
          All row types are hidden. Use the Rows menu to show rows.
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 w-full overflow-auto bg-surface"
        >
          <table
            style={
              isStretchMode
                ? { width: '100%', minWidth: `${tableMinWidth}px` }
                : { width: `${tableTotalWidth}px`, minWidth: `${tableTotalWidth}px` }
            }
            className="table-fixed text-left border-separate border-spacing-0 text-xs"
          >
            <colgroup>
              {visibleLevels.map((lvl, idx) => (
                <col
                  key={lvl.id}
                  style={{ width: `${levelWidths[idx]}px`, minWidth: `${levelWidths[idx]}px`, maxWidth: `${levelWidths[idx]}px` }}
                />
              ))}
              {showApg && (
                <col style={{ width: `${apgWidth}px`, minWidth: `${apgWidth}px`, maxWidth: `${apgWidth}px` }} />
              )}
              <col style={{ width: `${defWidth}px`, minWidth: `${defWidth}px`, maxWidth: `${defWidth}px` }} />
              {period.map((m, idx) => (
                <col
                  key={m}
                  style={isStretchMode ? undefined : { width: `${periodWidths[idx] ?? DEFAULT_PERIOD_WIDTH}px` }}
                />
              ))}
            </colgroup>
            <thead>
              <tr className="bg-primary-700 text-white text-[10px] font-semibold">
                {visibleLevels.map((lvl, idx) => {
                  const colKey = `lvl_${lvl.id}`;
                  const w = levelWidths[idx];
                  return (
                    <th
                      key={lvl.id}
                      style={{
                        left: `${levelLefts[idx]}px`,
                        width: `${w}px`,
                        minWidth: `${w}px`,
                        maxWidth: `${w}px`,
                        boxShadow: stickyHeaderBoxShadow,
                      }}
                      className="sticky top-0 z-30 bg-primary-700 py-2 px-2.5 whitespace-nowrap truncate"
                    >
                      <span>{lvl.label}</span>
                      <div
                        onMouseDown={(e) => startResize(colKey, w, e)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setColumnWidth(colKey, computeAutoFitWidth(colKey));
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary-300/70 active:bg-primary-200 z-40"
                        title="Drag to resize, double-click to auto-fit"
                      />
                    </th>
                  );
                })}
                {showApg && (
                  <th
                    style={{
                      left: `${apgLeft}px`,
                      width: `${apgWidth}px`,
                      minWidth: `${apgWidth}px`,
                      maxWidth: `${apgWidth}px`,
                      boxShadow: stickyHeaderBoxShadow,
                    }}
                    className="sticky top-0 z-30 bg-primary-700 py-2 px-2.5 whitespace-nowrap truncate"
                  >
                    <span>APG</span>
                    <div
                      onMouseDown={(e) => startResize('apg', apgWidth, e)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setColumnWidth('apg', computeAutoFitWidth('apg'));
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary-300/70 active:bg-primary-200 z-40"
                      title="Drag to resize, double-click to auto-fit"
                    />
                  </th>
                )}
                <th
                  style={{
                    left: `${defLeft}px`,
                    width: `${defWidth}px`,
                    minWidth: `${defWidth}px`,
                    maxWidth: `${defWidth}px`,
                    boxShadow: defHeaderBoxShadow,
                  }}
                  className="sticky top-0 z-30 bg-primary-700 py-2 px-2 text-left whitespace-nowrap"
                >
                  {isComparing ? (
                    <div className="flex flex-col items-start justify-center leading-tight">
                      <span className="text-[10px] text-white font-bold">A ⧸ B Legend</span>
                      <span className="text-[8px] text-amber-300 font-normal truncate max-w-[175px]" title={`A: ${nameA} / B: ${nameB}`}>
                        A:Top ⧸ B:Btm
                      </span>
                    </div>
                  ) : (
                    'Definition'
                  )}
                  <div
                    onMouseDown={(e) => startResize('definition', defWidth, e)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setColumnWidth('definition', computeAutoFitWidth('definition'));
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary-300/70 active:bg-primary-200 z-40"
                    title="Drag to resize, double-click to auto-fit"
                  />
                </th>

                {period.map((m, idx) => {
                  const isPast = idx < currentMonthIndex;
                  const isFirstForecast = idx === currentMonthIndex && currentMonthIndex > 0;
                  const straddlingTooltip = getStraddlingTooltip(m);
                  const pw = periodWidths[idx] ?? DEFAULT_PERIOD_WIDTH;
                  const colKey = `period_${m}`;
                  return (
                    <th
                      key={m}
                      title={straddlingTooltip}
                      style={isStretchMode ? undefined : { width: `${pw}px`, minWidth: `${pw}px`, maxWidth: `${pw}px` }}
                      className={`sticky top-0 z-20 py-2 px-2 text-center whitespace-nowrap border-b border-primary-900 ${isFirstForecast ? 'border-l border-l-[#C8CCDA]' : ''} ${isPast ? 'bg-primary-900 text-primary-300' : 'bg-primary-700'
                        }`}
                    >
                      <div className="font-semibold flex items-center justify-center gap-1">
                        <span className="truncate">{m}</span>
                        {straddlingTooltip && (
                          <span className="text-[8px] px-1 py-0.2 rounded bg-amber-400/20 text-amber-200 border border-amber-300/30 uppercase tracking-wider font-bold">
                            split
                          </span>
                        )}
                      </div>
                      <div className="text-[8px] font-normal opacity-70">
                        {isPast ? labels.table.rows.actual : labels.table.rows.forecast}
                      </div>
                      <div
                        onMouseDown={(e) => {
                          const renderedW = (e.currentTarget.parentElement as HTMLElement | null)?.offsetWidth || pw;
                          startResize(colKey, renderedW, e);
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setColumnWidth(colKey, computePeriodAutoFitWidth(m, idx));
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary-300/70 active:bg-primary-200 z-30"
                        title="Drag to resize, double-click to auto-fit"
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => {
                type SubItem =
                  | { kind: 'def'; def: RowDef }
                  | ExpandedDemandLayerItem;
                const rowSubItems: SubItem[] = [];
                for (const def of visibleRowDefs) {
                  rowSubItems.push({ kind: 'def', def });
                  if (def.id === 'totalAhead' && row.demandLayers) {
                    rowSubItems.push(...getVisibleDemandLayerRows(row.id, expandedLayerSet));
                  }
                }
                const rowSpanCount = rowSubItems.length;

                return (
                  <React.Fragment key={row.id}>
                    {rowSubItems.map((subItem, subIdx) => (
                      <tr
                        key={
                          subItem.kind === 'def'
                            ? `${row.id}_${subItem.def.id}`
                            : `${row.id}_layer_${subItem.node.id}`
                        }
                        className={`group ${isFullscreen || !wrapText ? rowH : ''} hover:bg-[#F7F7FD] transition-colors`}
                      >
                        {subIdx === 0 && (
                          <>
                            {visibleLevels.map((lvl, lvlIdx) => {
                              const w = levelWidths[lvlIdx];
                              const val = getLevelValue(row, lvl.id);
                              return (
                                <td
                                  key={lvl.id}
                                  rowSpan={rowSpanCount}
                                  style={{
                                    left: `${levelLefts[lvlIdx]}px`,
                                    width: `${w}px`,
                                    minWidth: `${w}px`,
                                    maxWidth: `${w}px`,
                                    boxShadow: stickyBodyBoxShadow,
                                  }}
                                  title={val}
                                  className={`sticky z-10 py-1.5 px-2.5 align-top font-medium text-text-primary bg-surface ${wrapText ? 'whitespace-normal' : 'whitespace-nowrap'}`}
                                >
                                  <span
                                    style={wrapText ? { overflowWrap: 'break-word', wordBreak: 'normal' } : undefined}
                                    className={wrapText ? 'line-clamp-2 whitespace-normal leading-[1.25]' : 'block truncate'}
                                  >
                                    {val}
                                  </span>
                                </td>
                              );
                            })}
                            {showApg && (
                              <td
                                rowSpan={rowSpanCount}
                                style={{
                                  left: `${apgLeft}px`,
                                  width: `${apgWidth}px`,
                                  minWidth: `${apgWidth}px`,
                                  maxWidth: `${apgWidth}px`,
                                  boxShadow: stickyBodyBoxShadow,
                                }}
                                title={getApgValue(row)}
                                className={`sticky z-10 py-1.5 px-2.5 align-top text-text-secondary bg-surface ${wrapText ? 'whitespace-normal' : 'whitespace-nowrap'}`}
                              >
                                <span
                                  style={wrapText ? { overflowWrap: 'break-word', wordBreak: 'normal' } : undefined}
                                  className={wrapText ? 'line-clamp-2 whitespace-normal leading-[1.25]' : 'block truncate'}
                                >
                                  {getApgValue(row)}
                                </span>
                              </td>
                            )}
                          </>
                        )}

                        {subItem.kind === 'def'
                          ? renderDefinitionCell(subItem.def, subIdx === 0, row)
                          : renderLayerDefinitionCell(subItem)}

                        {period.map((m, mIdx) => {
                          const colW = periodWidths[mIdx] ?? DEFAULT_PERIOD_WIDTH;
                          return subItem.kind === 'def'
                            ? renderPeriodCell(row, subItem.def, m, mIdx, colW, subIdx === 0)
                            : renderLayerPeriodCell(row, subItem, m, mIdx, colW);
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
