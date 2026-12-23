import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertOctagon, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import {
  AbcdFilter,
  DEMAND_LAYER_IDS,
  DemandLayerId,
  PromoFilter,
  ScopeFilter,
} from '@shared/demandLayers';
import { EntryMode, computeEntryMath } from '@shared/activityDisaggregation';
import {
  ActivityLeafDeltaDto,
  ActivityScope,
  Measure,
  TableResponse,
  TimeGrain,
} from '../../types';
import { labels } from '../../constants/labels';
import { LAYER_COLORS } from '../../constants/demandLayerColors';
import {
  ENTRY_CHANGE_RAG_THRESHOLDS,
  EntryChangeRag,
  formatEntryMathTooltip,
  formatEntryRagTooltip,
  getEntryChangeRag,
} from '../../constants/entryThresholds';
import { tableService } from '../../services/tableService';
import { TableScale, formatExactNumber, formatScaledNumber } from '../../utils/tableScale';
import { fingerprintOverlay } from '../../utils/draftScope';
import {
  ExpandedDemandLayerItem,
  getVisibleDemandLayerRows,
  totalAheadExpandKey,
} from '../table/demandLayerRows';
import { Tooltip } from '../common/Tooltip';

const COMP_ROW_ID = 'composition';

interface ActivityCompositionTableProps {
  scope: ActivityScope;
  effectiveGrain: TimeGrain;
  periods: string[];
  isActualByPeriod: Record<string, boolean>;
  entryDeltaByPeriod: Record<string, number>;
  kind: 'activity' | 'adjustment';
  inputMode: EntryMode;
  tableScale: TableScale;
  measure: Measure | string;
  currency: string;
  planningCycle: string;
  snapshotId?: string;
  scenarioId?: string;
  itemIds?: string;
  excludeCommitted?: boolean;
  promo?: PromoFilter;
  abcd?: AbcdFilter;
  layerScope?: ScopeFilter;
  activityOverlay?: ActivityLeafDeltaDto[];
  excludeActivityId?: string;
}

function sumTable(data: TableResponse | undefined, periodLabels: string[]) {
  const totalByPeriod: Record<string, number> = {};
  const py1ByPeriod: Record<string, number> = {};
  const layersByPeriod: Record<DemandLayerId, Record<string, number>> = {} as Record<
    DemandLayerId,
    Record<string, number>
  >;

  for (const id of DEMAND_LAYER_IDS) {
    layersByPeriod[id] = {};
  }
  for (const p of periodLabels) {
    totalByPeriod[p] = 0;
    py1ByPeriod[p] = 0;
    for (const id of DEMAND_LAYER_IDS) {
      layersByPeriod[id][p] = 0;
    }
  }

  if (!data?.rows) {
    return { totalByPeriod, py1ByPeriod, layersByPeriod };
  }

  for (const row of data.rows) {
    const totalAhead = row.lines?.totalAhead;
    const py1 = row.lines?.actualsPY1;
    for (const p of periodLabels) {
      totalByPeriod[p] += Number(totalAhead?.[p] ?? 0);
      py1ByPeriod[p] += Number(py1?.[p] ?? 0);
      if (row.demandLayers) {
        for (const id of DEMAND_LAYER_IDS) {
          layersByPeriod[id][p] += Number(row.demandLayers[id]?.[p] ?? 0);
        }
      }
    }
  }

  return { totalByPeriod, py1ByPeriod, layersByPeriod };
}

function getRagSurfaceClass(rag: EntryChangeRag): string {
  if (rag === 'red') return 'bg-status-red-bg text-status-red font-semibold';
  if (rag === 'amber') return 'bg-status-amber-bg text-status-amber font-semibold';
  return '';
}

function formatGrowthPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '–';
  if (Math.abs(value) < 1e-9) return '0.0%';
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}

export const ActivityCompositionTable: React.FC<ActivityCompositionTableProps> = ({
  scope,
  effectiveGrain,
  periods,
  isActualByPeriod,
  entryDeltaByPeriod,
  kind,
  inputMode,
  tableScale,
  measure,
  currency,
  planningCycle,
  snapshotId,
  scenarioId,
  itemIds,
  excludeCommitted,
  promo,
  abcd,
  layerScope,
  activityOverlay,
  excludeActivityId,
}) => {
  const el = labels.activity.editBar;
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set([totalAheadExpandKey(COMP_ROW_ID)])
  );

  const toggleNode = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const scopeStr = scope.nodeIds.length > 0 ? scope.nodeIds.join(',') : undefined;
  const apgStr = scope.apgs.length > 0 ? scope.apgs.join(',') : undefined;
  const fromLabel = periods.length > 0 ? periods[0] : scope.monthRange.from;
  const toLabel = periods.length > 0 ? periods[periods.length - 1] : scope.monthRange.to;

  const baseParams = useMemo(
    () => ({
      productLevel: scope.productLevel,
      scope: scopeStr,
      apg: apgStr,
      timeGrain: effectiveGrain,
      from: fromLabel,
      to: toLabel,
      measure,
      currency,
      planningCycle,
      snapshotId,
      scenarioId,
      itemIds,
      excludeCommitted,
      promo,
      abcd,
      layerScope,
      ...(excludeActivityId ? { excludeActivityId } : {}),
    }),
    [
      scope.productLevel,
      scopeStr,
      apgStr,
      effectiveGrain,
      fromLabel,
      toLabel,
      measure,
      currency,
      planningCycle,
      snapshotId,
      scenarioId,
      itemIds,
      excludeCommitted,
      promo,
      abcd,
      layerScope,
      excludeActivityId,
    ]
  );

  const baseQuery = useQuery({
    queryKey: ['entry-composition-base', baseParams],
    queryFn: () => tableService.getTable(baseParams),
    staleTime: 1000 * 30,
  });

  const hasOverlay = Boolean(activityOverlay && activityOverlay.length > 0);
  const overlayKey = useMemo(
    () =>
      hasOverlay && activityOverlay
        ? fingerprintOverlay({
            activityOverlay,
            overlayKind: kind,
            excludeActivityId,
          })
        : '',
    [hasOverlay, activityOverlay, kind, excludeActivityId]
  );

  const draftQuery = useQuery({
    queryKey: ['entry-composition-draft', baseParams, overlayKey],
    queryFn: () =>
      tableService.getTable({
        ...baseParams,
        activityOverlay,
        overlayKind: kind,
      }),
    enabled: hasOverlay && kind === 'activity',
    staleTime: 1000 * 15,
  });

  const displayPeriods = useMemo(
    () => (periods.length > 0 ? periods : baseQuery.data?.period || []),
    [periods, baseQuery.data?.period]
  );

  const baseAgg = useMemo(
    () => sumTable(baseQuery.data, displayPeriods),
    [baseQuery.data, displayPeriods]
  );

  const draftAgg = useMemo(
    () => (hasOverlay && kind === 'activity' && draftQuery.data ? sumTable(draftQuery.data, displayPeriods) : null),
    [hasOverlay, kind, draftQuery.data, displayPeriods]
  );

  const totalAheadKey = totalAheadExpandKey(COMP_ROW_ID);
  const isTotalAheadExpanded = expandedKeys.has(totalAheadKey);
  const visibleLayers: ExpandedDemandLayerItem[] = useMemo(
    () => getVisibleDemandLayerRows(COMP_ROW_ID, expandedKeys),
    [expandedKeys]
  );

  const currentTotalSum = useMemo(
    () => displayPeriods.reduce((s, p) => s + (baseAgg.totalByPeriod[p] || 0), 0),
    [displayPeriods, baseAgg.totalByPeriod]
  );

  const withEntryByPeriod = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of displayPeriods) {
      if (draftAgg) {
        map[p] = draftAgg.totalByPeriod[p] || 0;
      } else {
        map[p] = (baseAgg.totalByPeriod[p] || 0) + (entryDeltaByPeriod[p] || 0);
      }
    }
    return map;
  }, [displayPeriods, draftAgg, baseAgg.totalByPeriod, entryDeltaByPeriod]);

  const withEntryTotalSum = useMemo(
    () => displayPeriods.reduce((s, p) => s + (withEntryByPeriod[p] || 0), 0),
    [displayPeriods, withEntryByPeriod]
  );

  const entryTotalSum = useMemo(
    () =>
      draftAgg
        ? withEntryTotalSum - currentTotalSum
        : displayPeriods.reduce((s, p) => s + (entryDeltaByPeriod[p] || 0), 0),
    [draftAgg, withEntryTotalSum, currentTotalSum, displayPeriods, entryDeltaByPeriod]
  );

  const py1TotalSum = useMemo(
    () => displayPeriods.reduce((s, p) => s + (baseAgg.py1ByPeriod[p] || 0), 0),
    [displayPeriods, baseAgg.py1ByPeriod]
  );

  const fmtNeutral = (val: number) => formatScaledNumber(val, tableScale, { isNeutral: true });
  const fmtSigned = (val: number) => formatScaledNumber(val, tableScale, { withSign: true });
  const exactNeutral = (val: number) =>
    formatExactNumber(val, { isNeutral: true, measure, currency });
  const exactSigned = (val: number) =>
    formatExactNumber(val, { withSign: true, measure, currency });

  const renderRagIcon = (rag: EntryChangeRag) => {
    if (rag === 'red') {
      return (
        <>
          <AlertOctagon className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span className="sr-only"> ({el.ragRed}: &gt;{ENTRY_CHANGE_RAG_THRESHOLDS.redPct}%)</span>
        </>
      );
    }
    if (rag === 'amber') {
      return (
        <>
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span className="sr-only"> ({el.ragAmber}: &gt;{ENTRY_CHANGE_RAG_THRESHOLDS.amberPct}%)</span>
        </>
      );
    }
    return null;
  };

  const renderRagValueCell = (params: {
    key?: string;
    base: number;
    next: number;
    displayText: string;
    fallbackClass: string;
    labelPrefix: string;
    isTotalCol?: boolean;
  }) => {
    const { key, base, next, displayText, fallbackClass, labelPrefix, isTotalCol = false } = params;
    const delta = next - base;
    const math = computeEntryMath({
      mode: inputMode,
      base,
      delta,
      divisor: tableScale.divisor,
      decimals: tableScale.decimals,
    });
    const hasChange = Math.abs(delta) > 1e-9;
    const rag: EntryChangeRag = hasChange ? math.rag : 'none';
    const ragCls = rag !== 'none' ? getRagSurfaceClass(rag) : fallbackClass;
    const cellBgTotal = isTotalCol && rag === 'none' ? 'bg-primary-100/70' : '';
    const tooltipText = hasChange
      ? formatEntryMathTooltip(math, labelPrefix)
      : exactNeutral(next);

    return (
      <td
        key={key}
        className={`py-1.5 ${isTotalCol ? 'px-2.5 border-l border-border-strong font-bold' : 'px-2'} text-right tabular-nums whitespace-nowrap ${cellBgTotal} ${ragCls}`}
      >
        <Tooltip content={tooltipText} align="right" wrap className="w-full justify-end">
          <div className="inline-flex items-center justify-end gap-1 leading-tight">
            {renderRagIcon(rag)}
            <span>{displayText}</span>
          </div>
        </Tooltip>
      </td>
    );
  };

  const renderChangeCell = (base: number, next: number, labelPrefix: string, isTotalCol = false) => {
    const delta = next - base;
    const math = computeEntryMath({
      mode: inputMode,
      base,
      delta,
      divisor: tableScale.divisor,
      decimals: tableScale.decimals,
    });
    const pctText =
      math.deltaPct === null && delta === 0 ? '0.0%' : math.display.deltaPctText;
    const ragCls =
      math.rag !== 'none'
        ? getRagSurfaceClass(math.rag)
        : delta > 0
          ? 'text-positive'
          : delta < 0
            ? 'text-negative'
            : 'text-text-secondary';

    return (
      <td
        className={`py-1.5 px-2 text-right tabular-nums whitespace-nowrap border-l border-border/50 ${ragCls} ${
          isTotalCol ? 'border-l-border-strong font-semibold' : ''
        }`}
      >
        <Tooltip content={formatEntryMathTooltip(math, labelPrefix)} align="right" wrap className="w-full justify-end">
          <div className="inline-flex items-center justify-end gap-1 leading-tight">
            {renderRagIcon(math.rag)}
            <span>{math.display.deltaText}</span>
            <span className="text-[10px] opacity-80">({pctText})</span>
          </div>
        </Tooltip>
      </td>
    );
  };

  const renderGrowthCell = (
    py1: number,
    baseVal: number,
    nextVal: number,
    labelPrefix: string,
    isTotalCol = false,
    key?: string
  ) => {
    const baseGrowth = py1 !== 0 ? (baseVal / py1 - 1) * 100 : null;
    const nextGrowth = py1 !== 0 ? (nextVal / py1 - 1) * 100 : null;
    const hasChange =
      baseGrowth !== null && nextGrowth !== null && Math.abs(nextGrowth - baseGrowth) > 1e-9;
    const relChangePct =
      baseGrowth !== null && nextGrowth !== null && baseGrowth !== 0
        ? ((nextGrowth - baseGrowth) / Math.abs(baseGrowth)) * 100
        : null;
    const rag: EntryChangeRag = hasChange ? getEntryChangeRag(relChangePct) : 'none';
    const ragCls =
      rag !== 'none'
        ? getRagSurfaceClass(rag)
        : nextGrowth !== null && nextGrowth > 0
          ? 'text-positive'
          : nextGrowth !== null && nextGrowth < 0
            ? 'text-negative'
            : 'text-text-secondary';
    const totalBg = isTotalCol && rag === 'none' ? 'bg-primary-50/40' : '';
    const tooltipContent = hasChange
      ? formatEntryRagTooltip(
          relChangePct,
          `${labelPrefix} · ${formatGrowthPct(baseGrowth)} → ${formatGrowthPct(nextGrowth)}`
        )
      : `${labelPrefix}: ${formatGrowthPct(nextGrowth)}`;

    return (
      <td
        key={key}
        className={`py-1.5 ${isTotalCol ? 'px-2.5 border-l border-border-strong font-semibold' : 'px-2'} text-right tabular-nums whitespace-nowrap ${totalBg} ${ragCls}`}
      >
        <Tooltip content={tooltipContent} align="right" wrap className="w-full justify-end">
          <div className="inline-flex items-center justify-end gap-1 leading-tight">
            {renderRagIcon(rag)}
            <span>{formatGrowthPct(nextGrowth)}</span>
          </div>
        </Tooltip>
      </td>
    );
  };

  if (baseQuery.isLoading && !baseQuery.data) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center p-6 text-xs text-text-secondary">
        {el.compositionLoading}
      </div>
    );
  }

  if (baseQuery.isError) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center p-6 text-xs text-negative">
        {el.compositionError}
      </div>
    );
  }

  const stickyCellCls =
    'sticky left-0 z-10 w-[168px] min-w-[168px] sm:w-[240px] sm:min-w-[240px] border-r border-border';

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-4 py-1 bg-primary-50/50 border-b border-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary shrink-0">
        <span>{el.compositionReadOnlyHint}</span>
        {kind === 'adjustment' && (
          <span className="text-text-primary font-medium">{el.compositionRoNote}</span>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-2 sm:p-4">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-20 bg-primary-700 text-white text-[11px] font-semibold">
            <tr>
              <th className="sticky left-0 top-0 z-30 bg-primary-700 py-2 px-2.5 sm:px-3 w-[168px] min-w-[168px] sm:w-[240px] sm:min-w-[240px] whitespace-nowrap border-r border-primary-900/40">
                {el.compositionLayerCol}
              </th>
              {displayPeriods.map((p) => (
                <th key={p} className="py-2 px-2 text-right whitespace-nowrap min-w-[88px]">
                  <div className="flex flex-col items-end leading-tight">
                    <span>{p}</span>
                    {isActualByPeriod[p] && (
                      <span className="text-[9px] font-normal opacity-80">
                        {el.actualizedBadge}
                      </span>
                    )}
                  </div>
                </th>
              ))}
              <th className="py-2 px-2.5 text-right whitespace-nowrap min-w-[100px] bg-primary-900 border-l border-primary-900/40">
                {el.compositionTotalCol}
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {/* Total header forecast (expandable root) */}
            <tr className="bg-surface hover:bg-primary-50/40 font-semibold text-text-primary">
              <td className={`${stickyCellCls} bg-surface py-1.5 px-2 sm:px-3`}>
                <button
                  type="button"
                  onClick={() => toggleNode(totalAheadKey)}
                  aria-expanded={isTotalAheadExpanded}
                  aria-label={
                    isTotalAheadExpanded
                      ? labels.demandLayers.collapseRow(el.compositionTotalHeader)
                      : labels.demandLayers.expandRow(el.compositionTotalHeader)
                  }
                  className="flex items-center gap-1.5 w-full text-left cursor-pointer hover:text-primary-700"
                >
                  {isTotalAheadExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-text-secondary" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-text-secondary" />
                  )}
                  <span className="truncate">{el.compositionTotalHeader}</span>
                </button>
              </td>
              {displayPeriods.map((p) => {
                const v = baseAgg.totalByPeriod[p] || 0;
                return (
                  <td
                    key={p}
                    title={exactNeutral(v)}
                    className={`py-1.5 px-2 text-right tabular-nums whitespace-nowrap ${
                      isActualByPeriod[p] ? 'text-text-secondary font-normal' : ''
                    }`}
                  >
                    {fmtNeutral(v)}
                  </td>
                );
              })}
              <td
                title={exactNeutral(currentTotalSum)}
                className="py-1.5 px-2.5 text-right tabular-nums whitespace-nowrap bg-primary-50/60 border-l border-border-strong font-bold"
              >
                {fmtNeutral(currentTotalSum)}
              </td>
            </tr>

            {/* L1 / L2 / L3 expandable demand layer rows */}
            {visibleLayers.map((item) => {
              const baseRowSum = displayPeriods.reduce(
                (s, p) => s + (baseAgg.layersByPeriod[item.node.id]?.[p] || 0),
                0
              );
              const nextRowSum = displayPeriods.reduce(
                (s, p) =>
                  s +
                  ((draftAgg
                    ? draftAgg.layersByPeriod[item.node.id]?.[p]
                    : baseAgg.layersByPeriod[item.node.id]?.[p]) || 0),
                0
              );
              const indentCls =
                item.indentLevel === 1
                  ? 'pl-5'
                  : item.indentLevel === 2
                    ? 'pl-9'
                    : 'pl-12';
              const totalFallbackCls =
                item.isSigned && nextRowSum > 0
                  ? 'text-positive bg-primary-50/40'
                  : item.isSigned && nextRowSum < 0
                    ? 'text-negative bg-primary-50/40'
                    : 'text-text-primary bg-primary-50/40';
              return (
                <tr
                  key={item.key}
                  className="bg-surface hover:bg-primary-50/30 transition-colors"
                >
                  <td
                    title={item.label}
                    className={`${stickyCellCls} bg-surface py-1.5 px-2 sm:px-3 ${
                      item.indentLevel === 1
                        ? 'font-medium text-text-primary'
                        : 'text-text-secondary'
                    }`}
                  >
                    <div className={`flex items-center gap-1.5 min-w-0 ${indentCls}`}>
                      {item.hasChildren ? (
                        <button
                          type="button"
                          onClick={() => toggleNode(item.key)}
                          aria-expanded={item.isExpanded}
                          aria-label={
                            item.isExpanded
                              ? labels.demandLayers.collapseRow(item.label)
                              : labels.demandLayers.expandRow(item.label)
                          }
                          className="p-0.5 -ml-1 rounded hover:bg-primary-100 text-text-secondary hover:text-text-primary cursor-pointer shrink-0"
                        >
                          {item.isExpanded ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                        </button>
                      ) : (
                        <span className="w-3.5 shrink-0" />
                      )}
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: LAYER_COLORS[item.node.id] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                  </td>
                  {displayPeriods.map((p) => {
                    const baseVal = baseAgg.layersByPeriod[item.node.id]?.[p] || 0;
                    const nextVal = draftAgg
                      ? draftAgg.layersByPeriod[item.node.id]?.[p] || 0
                      : baseVal;
                    const text = item.isSigned ? fmtSigned(nextVal) : fmtNeutral(nextVal);
                    const colorCls = isActualByPeriod[p]
                      ? 'text-text-disabled'
                      : item.isSigned && nextVal > 0
                        ? 'text-positive'
                        : item.isSigned && nextVal < 0
                          ? 'text-negative'
                          : 'text-text-secondary';
                    return renderRagValueCell({
                      key: p,
                      base: baseVal,
                      next: nextVal,
                      displayText: text,
                      fallbackClass: colorCls,
                      labelPrefix: `${item.label} · ${p}`,
                    });
                  })}
                  {renderRagValueCell({
                    base: baseRowSum,
                    next: nextRowSum,
                    displayText: item.isSigned ? fmtSigned(nextRowSum) : fmtNeutral(nextRowSum),
                    fallbackClass: totalFallbackCls,
                    labelPrefix: `${item.label} · ${el.compositionTotalCol}`,
                    isTotalCol: true,
                  })}
                </tr>
              );
            })}

            {/* This entry (draft delta per period) */}
            <tr className="bg-primary-50/50 border-t-2 border-t-border-strong font-medium">
              <td className={`${stickyCellCls} bg-primary-50 py-1.5 px-2.5 sm:px-3 text-primary-900 font-semibold`}>
                {el.compositionThisEntry}
              </td>
              {displayPeriods.map((p) => {
                const delta = draftAgg
                  ? (draftAgg.totalByPeriod[p] || 0) - (baseAgg.totalByPeriod[p] || 0)
                  : entryDeltaByPeriod[p] || 0;
                const colorCls =
                  delta > 0
                    ? 'text-positive font-semibold'
                    : delta < 0
                      ? 'text-negative font-semibold'
                      : 'text-text-secondary';
                return (
                  <td
                    key={p}
                    title={exactSigned(delta)}
                    className={`py-1.5 px-2 text-right tabular-nums whitespace-nowrap ${colorCls}`}
                  >
                    {isActualByPeriod[p] && delta === 0 ? '—' : fmtSigned(delta)}
                  </td>
                );
              })}
              <td
                title={exactSigned(entryTotalSum)}
                className={`py-1.5 px-2.5 text-right tabular-nums whitespace-nowrap bg-primary-100/60 border-l border-border-strong font-bold ${
                  entryTotalSum > 0
                    ? 'text-positive'
                    : entryTotalSum < 0
                      ? 'text-negative'
                      : 'text-text-secondary'
                }`}
              >
                {fmtSigned(entryTotalSum)}
              </td>
            </tr>

            {/* Current total */}
            <tr className="bg-surface text-text-secondary">
              <td className={`${stickyCellCls} bg-surface py-1.5 px-2.5 sm:px-3 font-medium text-text-primary`}>
                {el.compositionCurrentTotal}
              </td>
              {displayPeriods.map((p) => {
                const v = baseAgg.totalByPeriod[p] || 0;
                return (
                  <td
                    key={p}
                    title={exactNeutral(v)}
                    className="py-1.5 px-2 text-right tabular-nums whitespace-nowrap"
                  >
                    {fmtNeutral(v)}
                  </td>
                );
              })}
              <td
                title={exactNeutral(currentTotalSum)}
                className="py-1.5 px-2.5 text-right tabular-nums whitespace-nowrap bg-primary-50/40 border-l border-border-strong font-semibold text-text-primary"
              >
                {fmtNeutral(currentTotalSum)}
              </td>
            </tr>

            {/* Total header forecast including this entry (with RAG per period & total) */}
            <tr className="bg-primary-50/40 font-semibold text-text-primary">
              <td
                title={el.compositionTotalHeaderWithEntry}
                className={`${stickyCellCls} bg-primary-50 py-1.5 px-2.5 sm:px-3 font-bold text-primary-900`}
              >
                <span className="block truncate">{el.compositionTotalHeaderWithEntry}</span>
              </td>
              {displayPeriods.map((p) =>
                renderRagValueCell({
                  key: p,
                  base: baseAgg.totalByPeriod[p] || 0,
                  next: withEntryByPeriod[p] || 0,
                  displayText: fmtNeutral(withEntryByPeriod[p] || 0),
                  fallbackClass: 'text-text-primary',
                  labelPrefix: `${el.compositionTotalHeaderWithEntry} · ${p}`,
                })
              )}
              {renderRagValueCell({
                base: currentTotalSum,
                next: withEntryTotalSum,
                displayText: fmtNeutral(withEntryTotalSum),
                fallbackClass: 'text-primary-900',
                labelPrefix: `${el.compositionTotalHeaderWithEntry} · ${el.compositionTotalCol}`,
                isTotalCol: true,
              })}
            </tr>

            {/* Change with RAG */}
            <tr className="bg-surface">
              <td className={`${stickyCellCls} bg-surface py-1.5 px-2.5 sm:px-3 font-semibold text-text-primary`}>
                {el.compositionChange}
              </td>
              {displayPeriods.map((p) =>
                renderChangeCell(
                  baseAgg.totalByPeriod[p] || 0,
                  withEntryByPeriod[p] || 0,
                  p
                )
              )}
              {renderChangeCell(currentTotalSum, withEntryTotalSum, el.compositionTotalCol, true)}
            </tr>

            {/* Growth % row with RAG */}
            <tr className="bg-surface">
              <td className={`${stickyCellCls} bg-surface py-1.5 px-2.5 sm:px-3 font-medium text-text-primary`}>
                {el.compositionGrowthRow}
              </td>
              {displayPeriods.map((p) =>
                renderGrowthCell(
                  baseAgg.py1ByPeriod[p] || 0,
                  baseAgg.totalByPeriod[p] || 0,
                  withEntryByPeriod[p] || 0,
                  `${el.compositionGrowthRow} · ${p}`,
                  false,
                  p
                )
              )}
              {renderGrowthCell(
                py1TotalSum,
                currentTotalSum,
                withEntryTotalSum,
                `${el.compositionGrowthRow} · ${el.compositionTotalCol}`,
                true
              )}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
