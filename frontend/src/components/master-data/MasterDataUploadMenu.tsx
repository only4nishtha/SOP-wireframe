import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  FileDown,
  FileSpreadsheet,
  FileUp,
  Upload,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  BulkValidationSummary,
  ComboPackBulkInput,
  MasterDataCreateInput,
  MasterDataRecord,
  validateBulkComboPackRows,
  validateBulkMasterDataRows,
} from '@shared/masterData';
import { labels } from '../../constants/labels';
import { metaService } from '../../services/metaService';
import { useUiStore } from '../../store/uiStore';
import { ComboPack, HierarchyNode } from '../../types';
import {
  downloadBulkErrorFileXlsx,
  downloadBulkTemplateXlsx,
  MasterDataBulkTabId,
  parseBulkUploadFile,
  summarizeBulkInput,
} from '../../utils/masterDataBulkUpload';
import { Drawer } from '../layout/Drawer';

interface MasterDataUploadMenuProps {
  tab: MasterDataBulkTabId;
  tabLabel: string;
  existingRecords?: MasterDataRecord[];
  existingCombos?: ComboPack[];
  onImportMasterData?: (
    inputs: MasterDataCreateInput[],
    knownSkus: string[]
  ) => Promise<MasterDataRecord[]>;
  onImportCombos?: (inputs: ComboPackBulkInput[]) => Promise<void>;
  isBusy?: boolean;
}

export const MasterDataUploadMenu: React.FC<MasterDataUploadMenuProps> = ({
  tab,
  tabLabel,
  existingRecords = [],
  existingCombos = [],
  onImportMasterData,
  onImportCombos,
  isBusy = false,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [fileName, setFileName] = useState('');
  const [summary, setSummary] = useState<BulkValidationSummary<any> | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { addToast } = useUiStore();

  const hierarchyQuery = useQuery({
    queryKey: ['hierarchy', 'product'],
    queryFn: () => metaService.getHierarchy(),
  });

  const knownSkus = useMemo(() => {
    const nodes: HierarchyNode[] = hierarchyQuery.data || [];
    return nodes
      .filter((n) => n.level === 5)
      .flatMap((n) => [n.id, n.name]);
  }, [hierarchyQuery.data]);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleDownloadTemplate = async () => {
    setMenuOpen(false);
    try {
      await downloadBulkTemplateXlsx(tab);
      addToast(labels.masterData.bulkUpload.templateDownloaded, 'success');
    } catch (err: any) {
      addToast(err?.message || labels.masterData.bulkUpload.parseError, 'error');
    }
  };

  const triggerFilePicker = () => {
    setMenuOpen(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (tab === 'packs') {
        const parsed = await parseBulkUploadFile(file, 'packs');
        const validated = validateBulkComboPackRows(parsed.rows, existingCombos, {
          knownSkus,
        });
        setSummary(validated);
      } else {
        const parsed = await parseBulkUploadFile(file, tab);
        const validated = validateBulkMasterDataRows(parsed.rows, existingRecords, {
          knownSkus,
        });
        setSummary(validated);
      }
      setFileName(file.name);
      setPreviewOpen(true);
    } catch (err: any) {
      addToast(err?.message || labels.masterData.bulkUpload.parseError, 'error');
    }
  };

  const handleDownloadErrors = async () => {
    if (!summary || summary.errorRows.length === 0) return;
    try {
      await downloadBulkErrorFileXlsx(tab, summary.errorRows);
      addToast(labels.masterData.bulkUpload.errorFileDownloaded, 'info');
    } catch (err: any) {
      addToast(err?.message || labels.masterData.bulkUpload.parseError, 'error');
    }
  };

  const handleImport = async () => {
    if (!summary || summary.validRows.length === 0 || isImporting) return;
    setIsImporting(true);
    try {
      const inputs = summary.validRows.map((r) => r.input);
      if (tab === 'packs' && onImportCombos) {
        await onImportCombos(inputs as ComboPackBulkInput[]);
        addToast(labels.masterData.toasts.bulkImported(inputs.length), 'success');
      } else if (onImportMasterData) {
        const created = await onImportMasterData(
          inputs as MasterDataCreateInput[],
          knownSkus
        );
        addToast(labels.masterData.toasts.bulkImported(created.length), 'success');
      }
      setPreviewOpen(false);
      setSummary(null);
    } catch (err: any) {
      addToast(err?.message || 'Bulk upload failed', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const totalCount = summary ? summary.validRows.length + summary.errorRows.length : 0;
  const validCount = summary ? summary.validRows.length : 0;
  const errorCount = summary ? summary.errorRows.length : 0;

  return (
    <>
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="px-3 py-1.5 rounded-card bg-surface border border-border text-text-primary text-xs font-semibold hover:bg-primary-50 hover:text-primary-700 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{labels.masterData.bulkUpload.button}</span>
          <ChevronDown className="w-3.5 h-3.5 text-text-secondary" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-1.5 w-56 bg-surface border border-border rounded-card shadow-card py-1 z-30"
          >
            <button
              type="button"
              role="menuitem"
              onClick={handleDownloadTemplate}
              className="w-full px-3 py-2 text-left text-xs text-text-primary hover:bg-primary-50 hover:text-primary-700 flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-primary-700 shrink-0" />
              <span>{labels.masterData.bulkUpload.downloadTemplate}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={triggerFilePicker}
              className="w-full px-3 py-2 text-left text-xs text-text-primary hover:bg-primary-50 hover:text-primary-700 flex items-center gap-2 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5 text-primary-700 shrink-0" />
              <span>{labels.masterData.bulkUpload.uploadFile}</span>
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleFileSelected}
          className="hidden"
          aria-hidden="true"
        />
      </div>

      <Drawer
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={labels.masterData.bulkUpload.drawerTitle(tabLabel)}
        widthClass="w-full md:w-[min(45.75rem,90vw)] lg:w-[min(51.5rem,90vw)]"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-page px-3 py-2.5 rounded-card border border-border">
            <div className="text-xs font-medium text-text-primary truncate max-w-full sm:max-w-[260px]">
              {fileName}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface text-text-secondary border border-border">
                {labels.masterData.bulkUpload.totalRows(totalCount)}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-positive-bg text-positive">
                {labels.masterData.bulkUpload.validCount(validCount)}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-negative-bg text-negative">
                {labels.masterData.bulkUpload.errorCount(errorCount)}
              </span>
            </div>
          </div>

          {summary && errorCount > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-negative flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{labels.masterData.bulkUpload.errorsTitle}</span>
                </h3>
                <button
                  type="button"
                  onClick={handleDownloadErrors}
                  className="px-2.5 py-1 rounded-card bg-negative-bg text-negative border border-negative/30 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{labels.masterData.bulkUpload.downloadErrors}</span>
                </button>
              </div>

              <div className="border border-negative/30 rounded-card overflow-x-auto max-h-56 overflow-y-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-negative-bg border-b border-negative/20 text-negative font-semibold uppercase text-[10px]">
                      <th className="py-2 px-3 w-16">{labels.masterData.bulkUpload.rowCol}</th>
                      <th className="py-2 px-3">{labels.masterData.bulkUpload.reasonCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-surface">
                    {summary.errorRows.map((errRow) => (
                      <tr key={errRow.rowNumber}>
                        <td className="py-2 px-3 font-semibold text-text-primary whitespace-nowrap">
                          {errRow.rowNumber}
                        </td>
                        <td className="py-2 px-3 text-negative">
                          {errRow.errors.join(' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {summary && validCount > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-positive flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{labels.masterData.bulkUpload.validTitle}</span>
              </h3>
              <div className="border border-border rounded-card overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-bg-page border-b border-border text-text-secondary font-semibold uppercase text-[10px]">
                      <th className="py-2 px-3 w-16">{labels.masterData.bulkUpload.rowCol}</th>
                      <th className="py-2 px-3">{labels.masterData.bulkUpload.summaryCol}</th>
                      <th className="py-2 px-3 w-24">{labels.masterData.bulkUpload.statusCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-surface">
                    {summary.validRows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="py-2 px-3 font-semibold text-text-primary whitespace-nowrap">
                          {row.rowNumber}
                        </td>
                        <td className="py-2 px-3 text-text-primary">
                          {summarizeBulkInput(tab, row.input)}
                        </td>
                        <td className="py-2 px-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-bg-page text-text-secondary border border-border">
                            {labels.masterData.bulkUpload.draftStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {summary && validCount === 0 && errorCount > 0 && (
            <p className="text-xs text-text-secondary">
              {labels.masterData.bulkUpload.allInvalidHint}
            </p>
          )}

          <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={triggerFilePicker}
              disabled={isImporting}
              className="px-3 py-1.5 rounded-card bg-surface border border-border text-xs font-semibold text-text-primary hover:bg-primary-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              {labels.masterData.bulkUpload.chooseAnotherFile}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                disabled={isImporting}
                className="px-3 py-1.5 rounded-card bg-surface border border-border text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-50"
              >
                {labels.masterData.actions.cancel}
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={validCount === 0 || isImporting}
                className="px-3.5 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isImporting
                  ? labels.masterData.bulkUpload.importing
                  : labels.masterData.bulkUpload.importAction(validCount)}
              </button>
            </div>
          </div>
        </div>
      </Drawer>
    </>
  );
};
