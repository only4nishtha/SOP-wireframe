import React from 'react';
import { AlertCircle, CheckCircle2, FileDown } from 'lucide-react';
import { BulkActivityValidationResult } from '@shared/activityBulk';
import { Drawer } from '../layout/Drawer';
import { labels } from '../../constants/labels';
import { downloadActivityBulkErrorsXlsx } from '../../utils/activityBulkUpload';
import { useUiStore } from '../../store/uiStore';

interface ActivityBulkUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  result: BulkActivityValidationResult | null;
  measureLabel: string;
  isCommitting: boolean;
  onChooseAnother: () => void;
  onCommit: () => void;
}

export const ActivityBulkUploadModal: React.FC<ActivityBulkUploadModalProps> = ({
  isOpen,
  onClose,
  fileName,
  result,
  measureLabel,
  isCommitting,
  onChooseAnother,
  onCommit,
}) => {
  const { addToast } = useUiStore();
  const t = labels.activity.bulkUpload;

  const totalRows = result?.totalRows ?? 0;
  const validRows = result?.validRowCount ?? 0;
  const errorCount = result?.errorRows.length ?? 0;
  const itemCount = result?.items.length ?? 0;

  const handleDownloadErrors = async () => {
    if (!result || errorCount === 0) return;
    try {
      await downloadActivityBulkErrorsXlsx(result.errorRows);
      addToast(t.errorFileDownloaded, 'info');
    } catch (err: any) {
      addToast(err?.message || t.parseError, 'error');
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t.dialogTitle}
      widthClass="w-full md:w-[min(46rem,92vw)] lg:w-[min(56rem,92vw)]"
    >
      <div className="space-y-4">
        {/* File + summary badges */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-page px-3 py-2.5 rounded-card border border-border">
          <div className="text-xs font-medium text-text-primary truncate max-w-full sm:max-w-[260px]">
            {fileName}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface text-text-secondary border border-border">
              {t.totalRows(totalRows)}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-positive-bg text-positive">
              {t.validRows(validRows)}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-negative-bg text-negative">
              {t.invalidRows(errorCount)}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary-50 text-primary-700 border border-primary-100">
              {t.itemsCount(itemCount)}
            </span>
          </div>
        </div>

        {/* Invalid rows */}
        {result && errorCount > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-negative">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{t.errorsTitle}</span>
              </div>
              <button
                type="button"
                onClick={handleDownloadErrors}
                className="px-2.5 py-1 rounded-card bg-surface border border-border text-text-primary text-[11px] font-semibold hover:bg-primary-50 hover:text-primary-700 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{t.downloadErrors}</span>
              </button>
            </div>
            <div className="max-h-56 overflow-auto rounded-card border border-border bg-surface">
              <table className="w-full text-xs text-left">
                <thead className="bg-bg-page text-text-secondary sticky top-0 border-b border-border">
                  <tr>
                    <th className="py-2 px-3 w-16 font-semibold">{t.rowCol}</th>
                    <th className="py-2 px-3 font-semibold">{t.reasonCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.errorRows.map((err) => (
                    <tr key={err.rowNumber}>
                      <td className="py-2 px-3 font-mono text-text-secondary align-top">
                        {err.rowNumber}
                      </td>
                      <td className="py-2 px-3 text-negative">
                        {err.errors.join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Valid grouped items */}
        {result && itemCount > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-positive">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t.validTitle}</span>
            </div>
            <div className="max-h-72 overflow-auto rounded-card border border-border bg-surface">
              <table className="w-full text-xs text-left min-w-[540px]">
                <thead className="bg-bg-page text-text-secondary sticky top-0 border-b border-border">
                  <tr>
                    <th className="py-2 px-3 font-semibold">{t.typeCol}</th>
                    <th className="py-2 px-3 font-semibold">{t.nameCol}</th>
                    <th className="py-2 px-3 font-semibold">{t.driverCol}</th>
                    <th className="py-2 px-3 font-semibold">{t.scopeCol}</th>
                    <th className="py-2 px-3 font-semibold">{t.periodsCol}</th>
                    <th className="py-2 px-3 font-semibold text-right">
                      {t.valueCol} ({measureLabel})
                    </th>
                    <th className="py-2 px-3 font-semibold text-right">{t.likelihoodCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.items.map((item, idx) => (
                    <tr key={`${item.kind}-${item.name}-${idx}`}>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            item.kind === 'adjustment'
                              ? 'bg-warning-bg text-warning-dark'
                              : 'bg-primary-50 text-primary-700'
                          }`}
                        >
                          {item.kind === 'adjustment' ? t.typeAssumption : t.typeAdjustment}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-medium text-text-primary">{item.name}</td>
                      <td className="py-2 px-3 text-text-secondary">{item.driverLabel}</td>
                      <td className="py-2 px-3 text-text-secondary max-w-[160px] truncate">
                        {item.productNames.length > 1
                          ? `${item.productNames[0]} +${item.productNames.length - 1}`
                          : item.productNames[0]}
                        {' · '}
                        {item.scope.apgs.length > 1
                          ? `${item.scope.apgs.length} APGs`
                          : item.scope.apgs[0]}
                      </td>
                      <td className="py-2 px-3 text-text-secondary whitespace-nowrap">
                        {item.periods.length > 1
                          ? `${item.periods[0]} – ${item.periods[item.periods.length - 1]}`
                          : item.periods[0]}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono whitespace-nowrap ${
                          item.totalValue < 0 ? 'text-negative' : 'text-positive'
                        }`}
                      >
                        {item.totalValue > 0 ? '+' : ''}
                        {item.totalValue.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right text-text-secondary whitespace-nowrap">
                        {item.kind === 'adjustment' && item.likelihood !== undefined
                          ? `${item.likelihood}%`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result && itemCount === 0 && (
          <p className="text-xs text-text-secondary bg-bg-page border border-border rounded-card px-3 py-2.5">
            {t.allInvalidHint}
          </p>
        )}

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
          <button
            type="button"
            disabled={isCommitting}
            onClick={onChooseAnother}
            className="px-3 py-1.5 rounded-card bg-surface border border-border text-text-primary text-xs font-semibold hover:bg-bg-page transition-colors cursor-pointer disabled:opacity-50"
          >
            {t.chooseAnotherFile}
          </button>
          <button
            type="button"
            disabled={itemCount === 0 || isCommitting}
            onClick={onCommit}
            className="px-3.5 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isCommitting ? t.committing : t.commitAction(itemCount)}
          </button>
        </div>
      </div>
    </Drawer>
  );
};
