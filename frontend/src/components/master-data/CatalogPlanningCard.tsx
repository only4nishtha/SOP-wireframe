import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Edit2,
  Plus,
  ArrowRightCircle,
} from 'lucide-react';
import { labels } from '../../constants/labels';
import {
  useMasterDataMutations,
  useMasterDataRecords,
} from '../../hooks/useMasterData';
import { useUiStore } from '../../store/uiStore';
import {
  getNextMasterDataStatus,
  MasterDataCreateInput,
  MasterDataRecord,
  MasterDataTabId,
  MasterDataUpdateInput,
} from '@shared/masterData';
import { CatalogRecordDrawer, statusBadgeClass } from './CatalogRecordDrawer';

interface CatalogPlanningCardProps {
  orderNumber?: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const TABS: MasterDataTabId[] = [
  'new_products',
  'transitions',
  'product_changes',
  'end_of_life',
];

export const CatalogPlanningCard: React.FC<CatalogPlanningCardProps> = ({
  orderNumber = 1,
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isCollapsed =
    controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;

  const [activeTab, setActiveTab] = useState<MasterDataTabId>('new_products');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: allRecords = [], isLoading } = useMasterDataRecords();
  const {
    createRecord,
    updateRecord,
    advanceStatus,
    deleteRecord,
    isCreatePending,
    isUpdatePending,
    isAdvancePending,
    isDeletePending,
  } = useMasterDataMutations();
  const { addToast } = useUiStore();

  const tabRecords = useMemo(
    () => allRecords.filter((r) => r.tab === activeTab),
    [allRecords, activeTab]
  );

  const editingRecord = useMemo(
    () => allRecords.find((r) => r.id === editingId) || null,
    [allRecords, editingId]
  );

  const countsByTab = useMemo(() => {
    const map: Record<string, number> = {
      new_products: 0,
      transitions: 0,
      product_changes: 0,
      end_of_life: 0,
    };
    for (const r of allRecords) {
      if (TABS.includes(r.tab)) {
        map[r.tab] = (map[r.tab] || 0) + 1;
      }
    }
    return map;
  }, [allRecords]);

  const catalogCount = useMemo(
    () => allRecords.filter((r) => TABS.includes(r.tab)).length,
    [allRecords]
  );

  const handleToggle = () => {
    if (onToggleCollapse) onToggleCollapse();
    else setInternalCollapsed(!internalCollapsed);
  };

  const handleOpenCreate = () => {
    setEditingId(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEdit = (record: MasterDataRecord) => {
    setEditingId(record.id);
    setIsDrawerOpen(true);
  };

  const handleCreate = async (input: MasterDataCreateInput) => {
    const created = await createRecord(input);
    addToast(labels.masterData.toasts.created, 'success');
    return created;
  };

  const handleUpdate = async (id: string, patch: MasterDataUpdateInput) => {
    const updated = await updateRecord({ id, patch });
    addToast(labels.masterData.toasts.updated, 'success');
    return updated;
  };

  const handleAdvance = async (id: string) => {
    try {
      const updated = await advanceStatus({ id });
      addToast(labels.masterData.toasts.advanced(updated.status), 'success');
      return updated;
    } catch (err: any) {
      addToast(err.message || 'Could not advance status', 'error');
      throw err;
    }
  };

  const handleDelete = async (id: string) => {
    await deleteRecord(id);
    addToast(labels.masterData.toasts.deleted, 'info');
  };

  const renderRowActions = (record: MasterDataRecord) => {
    const nextStatus = getNextMasterDataStatus(record.status);
    return (
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1.5">
          {nextStatus && (
            <button
              type="button"
              disabled={isAdvancePending}
              onClick={() => handleAdvance(record.id)}
              title={labels.masterData.actions.advance(nextStatus)}
              className="px-2 py-1 rounded border border-primary-300 bg-primary-50 text-primary-700 text-[11px] font-semibold hover:bg-primary-100 transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <ArrowRightCircle className="w-3 h-3" />
              <span className="hidden sm:inline">{nextStatus}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleOpenEdit(record)}
            className="px-2 py-1 rounded border border-border bg-surface text-text-secondary hover:text-primary-700 hover:border-primary-300 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1"
            title={labels.masterData.actions.edit}
          >
            <Edit2 className="w-3 h-3" />
            <span>{labels.masterData.actions.edit}</span>
          </button>
        </div>
      </td>
    );
  };

  const renderStatusCell = (record: MasterDataRecord) => (
    <td className="py-2.5 px-3 whitespace-nowrap">
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeClass(
          record.status
        )}`}
      >
        {record.status}
      </span>
    </td>
  );

  return (
    <div className="bg-surface rounded-card border border-border shadow-card overflow-hidden mb-6">
      {/* Card Header */}
      <button
        type="button"
        onClick={handleToggle}
        className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-bg-page/60 transition-colors cursor-pointer border-b border-border"
        aria-expanded={!isCollapsed}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-card bg-primary-50 text-primary-700 flex items-center justify-center font-bold text-sm shrink-0">
            {orderNumber}
          </div>
          <div>
            <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-primary-700" />
              <span>{labels.masterData.sections.catalog.label}</span>
            </h2>
            <p className="text-xs text-text-secondary">
              {labels.masterData.sections.catalog.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-100">
            {catalogCount} records
          </span>
          {isCollapsed ? (
            <ChevronDown className="w-5 h-5 text-text-disabled" />
          ) : (
            <ChevronUp className="w-5 h-5 text-text-disabled" />
          )}
        </div>
      </button>

      {!isCollapsed && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* 4-Tab Bar + Create Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
            <div
              role="tablist"
              aria-label={labels.masterData.sections.catalog.label}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0"
            >
              {TABS.map((tabId) => {
                const isActive = activeTab === tabId;
                return (
                  <button
                    key={tabId}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tabId)}
                    className={`px-3 py-1.5 rounded-card text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-primary-700 text-white shadow-xs'
                        : 'bg-bg-page text-text-secondary hover:bg-primary-50 hover:text-primary-700 border border-border'
                    }`}
                  >
                    <span>{labels.masterData.tabs[tabId]}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-surface text-text-secondary border border-border'
                      }`}
                    >
                      {countsByTab[tabId]}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-3.5 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 transition-colors cursor-pointer flex items-center gap-1.5 self-start sm:self-auto shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{labels.masterData.actions.create}</span>
            </button>
          </div>

          {/* Responsive Table */}
          <div className="border border-border rounded-card overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-bg-page border-b border-border text-text-secondary font-semibold uppercase text-[10px]">
                  {activeTab === 'new_products' && (
                    <>
                      <th className="py-2.5 px-3">{labels.masterData.columns.dummyCode}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.name}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.hierarchy}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.likeItemSku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.launchDate}</th>
                    </>
                  )}
                  {activeTab === 'transitions' && (
                    <>
                      <th className="py-2.5 px-3">{labels.masterData.columns.oldSkuOrDummy}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.newSku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.effectiveDate}</th>
                      <th className="py-2.5 px-3 text-right">
                        {labels.masterData.columns.historyTransfer}
                      </th>
                    </>
                  )}
                  {activeTab === 'product_changes' && (
                    <>
                      <th className="py-2.5 px-3">{labels.masterData.columns.changeType}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.oldSku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.newSku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.description}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.uom}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.effectiveDate}</th>
                    </>
                  )}
                  {activeTab === 'end_of_life' && (
                    <>
                      <th className="py-2.5 px-3">{labels.masterData.columns.sku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.lastSaleMonth}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.replacementSku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.reason}</th>
                    </>
                  )}
                  <th className="py-2.5 px-3">{labels.masterData.columns.status}</th>
                  <th className="py-2.5 px-3 text-right">{labels.masterData.columns.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-text-secondary">
                      Loading…
                    </td>
                  </tr>
                ) : tabRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-text-secondary">
                      {labels.masterData.empty}
                    </td>
                  </tr>
                ) : (
                  tabRecords.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-bg-page/60 transition-colors"
                    >
                      {rec.tab === 'new_products' && (
                        <>
                          <td className="py-2.5 px-3 font-mono font-semibold text-text-primary whitespace-nowrap">
                            {rec.dummyCode}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-text-primary">
                            {rec.name}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary-50 text-primary-900 border border-primary-100 text-[11px]">
                              {rec.category} &gt; {rec.brand}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-text-primary">
                            {rec.likeItemSku}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                            {rec.launchDate}
                          </td>
                        </>
                      )}

                      {rec.tab === 'transitions' && (
                        <>
                          <td className="py-2.5 px-3 font-mono text-text-primary whitespace-nowrap">
                            {rec.oldSkuOrDummyCode}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-primary-700 whitespace-nowrap">
                            {rec.newSku}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                            {rec.effectiveDate}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-text-primary whitespace-nowrap">
                            {rec.historyTransferPct}%
                          </td>
                        </>
                      )}

                      {rec.tab === 'product_changes' && (
                        <>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-bg-page border border-border text-text-primary font-medium text-[11px]">
                              {labels.masterData.changeTypes[rec.changeType]}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-text-secondary whitespace-nowrap">
                            {rec.oldSkuCode}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-primary-700 whitespace-nowrap">
                            {rec.newSkuCode}
                          </td>
                          <td className="py-2.5 px-3 text-text-primary">
                            {rec.description}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                            {rec.uom}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                            {rec.effectiveDate}
                          </td>
                        </>
                      )}

                      {rec.tab === 'end_of_life' && (
                        <>
                          <td className="py-2.5 px-3 font-mono font-semibold text-text-primary whitespace-nowrap">
                            {rec.sku}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                            {rec.lastSaleMonth}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-text-secondary whitespace-nowrap">
                            {rec.replacementSku || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-text-primary">
                            {rec.reason}
                          </td>
                        </>
                      )}

                      {renderStatusCell(rec)}
                      {renderRowActions(rec)}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CatalogRecordDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        tab={editingRecord ? editingRecord.tab : activeTab}
        editingRecord={editingRecord}
        allRecords={allRecords}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
        onAdvanceStatus={handleAdvance}
        onDelete={handleDelete}
        isSaving={
          isCreatePending || isUpdatePending || isAdvancePending || isDeletePending
        }
      />
    </div>
  );
};
