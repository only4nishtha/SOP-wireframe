import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { Modal } from '../layout/Modal';
import { TableResponse } from '../../types';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { useTableStore } from '../../store/tableStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useUiStore } from '../../store/uiStore';
import { tableService } from '../../services/tableService';
import { labels } from '../../constants/labels';
import { useExportContext } from '../../exports/useExportContext';
import { exportTableToExcel } from '../../exports/tableExcel';
import { getSnapshotById } from '@shared/snapshots';

interface TableExportButtonProps {
  tableData?: TableResponse;
}

export const TableExportButton: React.FC<TableExportButtonProps> = ({ tableData }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'current' | 'full'>('current');
  const [includeContext, setIncludeContext] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const { productLevel, scope, apg, measure, currency, timeGrain, compare, snapshotId: viewSnapshotId } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { mode, hiddenRows, draftEdits, expandedLayerNodes } = useTableStore();
  const { activeScenario, isBaselineOnly, customMixIds } = useScenarioStore();
  const { addToast } = useUiStore();
  const ctx = useExportContext(tableData?.cycleA);

  const l = labels.exports;
  const ml = l.tableModal;

  const handleExport = async () => {
    if (!tableData && exportScope === 'current') return;
    setIsExporting(true);
    try {
      let targetData = tableData;
      if (exportScope === 'full' && scope.length > 0) {
        const compareTo = compare.on && compare.b ? compare.b : undefined;
        const isBaseline = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
        const scenarioId = isBaseline ? 'baseline' : activeScenario.id;
        const itemIds = isBaseline && customMixIds.length > 0 ? customMixIds.join(',') : undefined;
        const resolvedSnapshotId = getSnapshotById(viewSnapshotId)?.id;
        targetData = await tableService.getTable({
          productLevel,
          apg: apg.join(',') || undefined,
          timeGrain,
          measure,
          currency,
          from: appliedFilters.startDate,
          to: appliedFilters.endDate,
          planningCycle: resolvedSnapshotId || appliedFilters.planningCycle,
          snapshotId: resolvedSnapshotId,
          compareTo,
          activity: appliedFilters.activity,
          scenarioId,
          itemIds,
        });
      }
      if (!targetData) throw new Error('No table data');

      const fileName = await exportTableToExcel({
        tableData: targetData,
        productLevel,
        measure,
        currency,
        mode,
        hiddenRows,
        draftEdits,
        expandedLayerNodes,
        compare,
        context: ctx,
        includeContextSheet: includeContext,
      });
      addToast(l.toasts.tableSuccess(fileName), 'success');
      setIsOpen(false);
    } catch {
      addToast(l.toasts.error, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        disabled={!tableData}
        title={l.tableTooltip}
        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-card border border-border bg-surface text-xs font-medium text-text-secondary hover:border-primary-700 hover:text-primary-700 hover:bg-primary-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{l.tableButton}</span>
      </button>

      <Modal isOpen={isOpen} onClose={() => !isExporting && setIsOpen(false)} title={ml.title} maxWidth="max-w-sm">
        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-text-secondary uppercase tracking-wide">
              {ml.scopeLabel}
            </div>
            <label className="flex items-center gap-2.5 text-xs text-text-primary cursor-pointer">
              <input
                type="radio"
                name="table-export-scope"
                checked={exportScope === 'current'}
                onChange={() => setExportScope('current')}
                className="accent-primary-700"
              />
              <span>{ml.scopeCurrent}</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-text-primary cursor-pointer">
              <input
                type="radio"
                name="table-export-scope"
                checked={exportScope === 'full'}
                onChange={() => setExportScope('full')}
                className="accent-primary-700"
              />
              <span>{ml.scopeFull}</span>
            </label>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-text-primary cursor-pointer pt-1 border-t border-border">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
              className="accent-primary-700 rounded"
            />
            <span>{ml.includeContext}</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              disabled={isExporting}
              className="px-3 py-1.5 rounded-card border border-border bg-surface text-xs font-medium text-text-secondary hover:text-text-primary disabled:opacity-50"
            >
              {ml.cancel}
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting || !tableData}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-600 disabled:opacity-60 transition-colors"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{ml.exporting}</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>{ml.confirm}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
