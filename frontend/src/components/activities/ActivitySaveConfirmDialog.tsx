import React, { useEffect, useMemo, useState } from 'react';
import { AlertOctagon, AlertTriangle, ArrowLeftRight, Check, TrendingDown, TrendingUp, X } from 'lucide-react';
import {
  ActivityEntryTableRow,
  ActivityReconciliationSummary,
  EntryMode,
  EntryRowType,
  computeEntryMath,
} from '@shared/activityDisaggregation';
import { EntryRowMetaChange } from '../../store/entryDeltaStore';
import { ProductLevelNum } from '../../types';
import { LEVEL_MAP } from '../../constants/hierarchy';
import {
  EntryChangeRag,
  formatEntryMathTooltip,
  getEntryChangeRag,
} from '../../constants/entryThresholds';
import { labels } from '../../constants/labels';
import { TableScale } from '../../utils/tableScale';
import { Tooltip } from '../common/Tooltip';
import { Modal } from '../layout/Modal';

const MAX_BREAKDOWN_ROWS = 5;

interface ActivitySaveConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isSaving: boolean;
  kind: 'activity' | 'adjustment';
  name: string;
  mode: EntryMode;
  productLevel: ProductLevelNum;
  rows: ActivityEntryTableRow[];
  periods: string[];
  reconciliation: ActivityReconciliationSummary;
  tableScale: TableScale;
  rowMetaChanges?: EntryRowMetaChange[];
}

function getMismatchSeverity(enteredDelta: number, diff: number): EntryChangeRag {
  if (diff === 0) return 'none';
  if (Math.abs(enteredDelta) < 1e-6) return 'red';
  const pct = (Math.abs(diff) / Math.abs(enteredDelta)) * 100;
  const rag = getEntryChangeRag(pct);
  return rag === 'none' ? 'amber' : rag;
}

function worstRag(a: EntryChangeRag, b: EntryChangeRag): EntryChangeRag {
  if (a === 'red' || b === 'red') return 'red';
  if (a === 'amber' || b === 'amber') return 'amber';
  return 'none';
}

interface BreakdownItem {
  nodeId: string;
  name: string;
  before: number;
  after: number;
  change: number;
  pct: number | null;
  diffRag: EntryChangeRag;
}

export const ActivitySaveConfirmDialog: React.FC<ActivitySaveConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isSaving,
  kind,
  name,
  mode,
  productLevel,
  rows,
  periods,
  reconciliation,
  tableScale,
  rowMetaChanges = [],
}) => {
  const [selectedScope, setSelectedScope] = useState<string>('all');
  const l = labels.activity.saveDialog;
  const el = labels.activity.editBar;

  const apgOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.apg) set.add(r.apg);
    }
    return Array.from(set);
  }, [rows]);

  useEffect(() => {
    if (isOpen) {
      setSelectedScope('all');
    }
  }, [isOpen]);

  const {
    totalMath,
    visibleBreakdown,
    hiddenCount,
    mismatchCount,
    totalMismatchRag,
  } = useMemo(() => {
    const filteredRows =
      selectedScope === 'all' ? rows : rows.filter((r) => r.apg === selectedScope);
    const filteredMismatches =
      selectedScope === 'all'
        ? reconciliation.mismatchedCells
        : reconciliation.mismatchedCells.filter((c) => c.apg === selectedScope);

    const byNode = new Map<
      string,
      { nodeId: string; name: string; before: number; change: number; diffRag: EntryChangeRag }
    >();
    let beforeSum = 0;
    let deltaSum = 0;

    for (const r of filteredRows) {
      let rBefore = 0;
      let rDelta = 0;
      for (const p of periods) {
        rBefore += r.baseByPeriod[p] || 0;
        rDelta += r.deltaByPeriod[p] || 0;
      }
      beforeSum += rBefore;
      deltaSum += rDelta;

      let rowDiffRag: EntryChangeRag = 'none';
      if (r.hasMismatch) {
        for (const p of periods) {
          const diff = r.diffByPeriod[p] || 0;
          if (diff !== 0) {
            const entered = r.enteredDeltaByPeriod[p] ?? r.deltaByPeriod[p] ?? 0;
            rowDiffRag = worstRag(rowDiffRag, getMismatchSeverity(entered, diff));
          }
        }
      }

      const existing = byNode.get(r.nodeId);
      if (existing) {
        existing.before += rBefore;
        existing.change += rDelta;
        existing.diffRag = worstRag(existing.diffRag, rowDiffRag);
      } else {
        byNode.set(r.nodeId, {
          nodeId: r.nodeId,
          name: r.name,
          before: rBefore,
          change: rDelta,
          diffRag: rowDiffRag,
        });
      }
    }

    let overallMismatchRag: EntryChangeRag = 'none';
    for (const mc of filteredMismatches) {
      const sev = getMismatchSeverity(mc.enteredDelta, mc.diff);
      overallMismatchRag = worstRag(overallMismatchRag, sev);
      const item = byNode.get(mc.nodeId);
      if (item) {
        item.diffRag = worstRag(item.diffRag, sev);
      }
    }

    const items = Array.from(byNode.values()).map((it) => {
      const math = computeEntryMath({
        mode,
        base: it.before,
        delta: it.change,
        divisor: tableScale.divisor,
        decimals: tableScale.decimals,
      });
      return {
        nodeId: it.nodeId,
        name: it.name,
        math,
        diffRag: it.diffRag,
      };
    });
    items.sort((a, b) => Math.abs(b.math.delta) - Math.abs(a.math.delta));

    const tMath = computeEntryMath({
      mode,
      base: beforeSum,
      delta: deltaSum,
      divisor: tableScale.divisor,
      decimals: tableScale.decimals,
    });

    return {
      totalMath: tMath,
      visibleBreakdown: items.slice(0, MAX_BREAKDOWN_ROWS),
      hiddenCount: Math.max(0, items.length - MAX_BREAKDOWN_ROWS),
      mismatchCount: filteredMismatches.length,
      totalMismatchRag: overallMismatchRag,
    };
  }, [rows, periods, reconciliation, selectedScope, mode, tableScale]);

  const levelLabel = LEVEL_MAP[productLevel]?.label || 'Brand';
  const signFlipCount = useMemo(
    () => rowMetaChanges.filter((c) => c.signFlipped).length,
    [rowMetaChanges]
  );

  const renderTypePill = (t: EntryRowType | 'mixed') => {
    if (t === 'opportunity') {
      return (
        <span className="inline-flex items-center gap-0.5 text-positive font-semibold whitespace-nowrap">
          <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{el.typeOpportunity}</span>
        </span>
      );
    }
    if (t === 'risk') {
      return (
        <span className="inline-flex items-center gap-0.5 text-negative font-semibold whitespace-nowrap">
          <TrendingDown className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{el.typeRisk}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-text-primary font-semibold whitespace-nowrap">
        <ArrowLeftRight className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{el.typeMixed}</span>
      </span>
    );
  };

  const formatLikelihood = (v: number | null | undefined) => {
    if (v === null) return el.typeMixed;
    if (v === undefined) return l.unsetLikelihood;
    return `${Number(v.toFixed(1))}%`;
  };

  const ragBadge = (rag: EntryChangeRag, tooltip?: string) => {
    const badge =
      rag === 'red' ? (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-status-red-bg text-status-red border border-status-red whitespace-nowrap">
          <AlertOctagon className="w-3 h-3 shrink-0" aria-hidden="true" />
          {el.ragRed}
        </span>
      ) : rag === 'amber' ? (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-status-amber-bg text-status-amber border border-status-amber whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          {el.ragAmber}
        </span>
      ) : (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-surface text-text-secondary border border-border whitespace-nowrap">
          {el.ragOk}
        </span>
      );
    return tooltip ? (
      <Tooltip content={tooltip} align="right" wrap>
        {badge}
      </Tooltip>
    ) : (
      badge
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={l.confirmTitleByKind(kind, name)}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Scope selector & level info */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="save-confirm-scope" className="font-medium text-text-secondary">
              {l.scopeLabel}:
            </label>
            <select
              id="save-confirm-scope"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              className="px-2.5 py-1 text-xs rounded-card border border-border bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500/30"
            >
              <option value="all">{l.allApgs}</option>
              {apgOptions.map((apg) => (
                <option key={apg} value={apg}>
                  {apg}
                </option>
              ))}
            </select>
          </div>
          <span className="text-[11px] font-medium text-text-secondary">
            {l.breakdownLevel(levelLabel)}
          </span>
        </div>

        {/* Sign-flip warning banner */}
        {signFlipCount > 0 && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-card border text-xs bg-status-amber-bg border-status-amber text-status-amber">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{l.signFlipWarning(signFlipCount)}</span>
          </div>
        )}

        {/* Parent / child difference notice */}
        {mismatchCount > 0 && (
          <div
            className={`flex items-start gap-2 px-3 py-2 rounded-card border text-xs ${
              totalMismatchRag === 'red'
                ? 'bg-status-red-bg border-status-red text-status-red'
                : 'bg-status-amber-bg border-status-amber text-status-amber'
            }`}
          >
            {totalMismatchRag === 'red' ? (
              <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{l.parentDiffBanner(mismatchCount)}</span>
          </div>
        )}

        {/* Summary table: 1 Total + up to 5 breakdown rows + "+N more" */}
        <div className="overflow-x-auto border border-border rounded-card">
          <table className="w-full text-left border-collapse text-xs min-w-[440px]">
            <thead className="bg-primary-50 text-text-secondary text-[11px] font-semibold border-b border-border">
              <tr>
                <th className="py-2 px-3">{l.colItem}</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap">{l.colBefore}</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap">{l.colAfter}</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap">{l.colChange}</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap">{l.colChangePct}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{l.colStatus}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {/* Total row with RAG status */}
              <tr className="bg-primary-50/50 font-semibold text-text-primary">
                <td className="py-2 px-3 whitespace-nowrap">{l.totalRow}</td>
                <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                  {totalMath.display.baseText}
                </td>
                <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                  {totalMath.display.newValueText}
                </td>
                <td
                  className={`py-2 px-2.5 text-right tabular-nums whitespace-nowrap ${
                    totalMath.delta > 0
                      ? 'text-positive'
                      : totalMath.delta < 0
                        ? 'text-negative'
                        : 'text-text-secondary'
                  }`}
                >
                  {totalMath.display.deltaText}
                </td>
                <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                  {totalMath.deltaPct === null && totalMath.delta === 0
                    ? '0.0%'
                    : totalMath.display.deltaPctText}
                </td>
                <td className="py-2 px-3 text-right whitespace-nowrap">
                  {ragBadge(totalMath.rag, formatEntryMathTooltip(totalMath, l.totalRow))}
                </td>
              </tr>

              {/* Up to 5 breakdown rows */}
              {visibleBreakdown.map((item) => (
                <tr key={item.nodeId} className="text-text-primary">
                  <td
                    className="py-2 px-3 max-w-[180px] truncate font-medium"
                    title={item.name}
                  >
                    {item.name}
                  </td>
                  <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap text-text-secondary">
                    {item.math.display.baseText}
                  </td>
                  <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                    {item.math.display.newValueText}
                  </td>
                  <td
                    className={`py-2 px-2.5 text-right tabular-nums whitespace-nowrap ${
                      item.math.delta > 0
                        ? 'text-positive'
                        : item.math.delta < 0
                          ? 'text-negative'
                          : 'text-text-secondary'
                    }`}
                  >
                    {item.math.display.deltaText}
                  </td>
                  <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                    {item.math.deltaPct === null && item.math.delta === 0
                      ? '0.0%'
                      : item.math.display.deltaPctText}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    {item.diffRag !== 'none'
                      ? ragBadge(item.diffRag, formatEntryMathTooltip(item.math, l.childDiffLabel))
                      : '—'}
                  </td>
                </tr>
              ))}

              {/* +N more row */}
              {hiddenCount > 0 && (
                <tr className="bg-bg-page text-text-secondary italic">
                  <td colSpan={6} className="py-1.5 px-3 text-xs">
                    {l.moreRows(hiddenCount)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Per-row Type & Likelihood changes */}
        {rowMetaChanges.length > 0 && (
          <div className="border border-border rounded-card overflow-hidden">
            <div className="px-3 py-1.5 bg-primary-50 border-b border-border text-[11px] font-semibold text-text-secondary">
              {l.changesHeading}
            </div>
            <ul className="divide-y divide-border max-h-40 overflow-y-auto text-xs">
              {rowMetaChanges.map((ch) => (
                <li
                  key={ch.rowKey}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="font-medium text-text-primary truncate max-w-[200px]" title={`${ch.name} (${ch.apg})`}>
                    {ch.name}
                    {apgOptions.length > 1 && ch.apg ? (
                      <span className="ml-1 text-[11px] font-normal text-text-secondary">
                        ({ch.apg})
                      </span>
                    ) : null}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {ch.typeChanged && (
                      <span className="inline-flex items-center gap-1">
                        <span className="text-text-secondary">{l.typeChangeLabel}:</span>
                        {renderTypePill(ch.typeBefore)}
                        <span className="text-text-secondary">{l.arrow}</span>
                        {renderTypePill(ch.typeAfter)}
                      </span>
                    )}
                    {ch.likelihoodChanged && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <span className="text-text-secondary">{l.likelihoodChangeLabel}:</span>
                        <span className="text-text-secondary">{formatLikelihood(ch.likelihoodBefore)}</span>
                        <span className="text-text-secondary">{l.arrow}</span>
                        <span className="font-semibold text-text-primary">{formatLikelihood(ch.likelihoodAfter)}</span>
                      </span>
                    )}
                    {ch.signFlipped && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-status-amber-bg text-status-amber border border-status-amber whitespace-nowrap">
                        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                        {l.signFlipBadge}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-semibold text-text-secondary border border-border rounded-card hover:bg-primary-50 hover:border-border-strong flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {l.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-semibold text-white bg-primary-700 rounded-card hover:bg-primary-900 flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {isSaving ? l.saving : l.confirmSave}
          </button>
        </div>
      </div>
    </Modal>
  );
};
