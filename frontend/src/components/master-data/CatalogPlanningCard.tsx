import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Plus,
} from 'lucide-react';
import { labels } from '../../constants/labels';
import { FeedbackInlineButton } from '../feedback/FeedbackAnchor';
import {
  useMasterDataMutations,
  useMasterDataRecords,
} from '../../hooks/useMasterData';
import { useUiStore } from '../../store/uiStore';
import {
  DEFAULT_MASTER_DATA_LOCAL_FILTERS,
  filterMasterDataRecords,
  MasterDataCreateInput,
  MasterDataRecord,
  MasterDataStatus,
  MasterDataTabId,
  MasterDataUpdateInput,
} from '@shared/masterData';
import { useMasterDataHeaderFilters } from '../../hooks/useMasterDataFilters';
import { useMasterDataNavStore } from '../../pages/masterData/sections';
import { CatalogRecordDrawer, statusBadgeClass } from './CatalogRecordDrawer';
import { MasterDataFilterBar } from './MasterDataFilterBar';
import { MasterDataRowActions } from './MasterDataRowActions';
import { MasterDataUploadMenu } from './MasterDataUploadMenu';

const TABS: MasterDataTabId[] = [
  'new_products',
  'transitions',
  'product_changes',
  'end_of_life',
];

export const CatalogPlanningCard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MasterDataTabId>('new_products');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MasterDataStatus | 'all'>('all');
  const [hiddenCreatedId, setHiddenCreatedId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [duplicateRecord, setDuplicateRecord] = useState<MasterDataRecord | null>(null);

  const { headerFilters, hierarchyIndex, clearHeaderFilters } = useMasterDataHeaderFilters();

  useEffect(() => {
    const store = useMasterDataNavStore.getState();
    store.setActiveCatalogTab(activeTab);
    store.setLocalFilters({ search, status: statusFilter, apg: 'all' });
  }, [activeTab, search, statusFilter]);

  const { data: allRecords = [], isLoading } = useMasterDataRecords();
  const {
    createRecord,
    bulkCreateRecords,
    updateRecord,
    advanceStatus,
    sendBackToDraft,
    deleteRecord,
    isCreatePending,
    isBulkCreatePending,
    isUpdatePending,
    isAdvancePending,
    isSendBackPending,
    isDeletePending,
  } = useMasterDataMutations();
  const { addToast } = useUiStore();

  const tabRecords = useMemo(
    () => allRecords.filter((r) => r.tab === activeTab),
    [allRecords, activeTab]
  );

  const filteredTabRecords = useMemo(
    () =>
      filterMasterDataRecords(
        tabRecords,
        headerFilters,
        { search, status: statusFilter, apg: 'all' },
        hierarchyIndex,
        allRecords
      ),
    [tabRecords, headerFilters, search, statusFilter, hierarchyIndex, allRecords]
  );

  const editingRecord = useMemo(
    () => allRecords.find((r) => r.id === editingId) || null,
    [allRecords, editingId]
  );

  const headerFilteredCatalog = useMemo(
    () =>
      filterMasterDataRecords(
        allRecords.filter((r) => TABS.includes(r.tab)),
        headerFilters,
        DEFAULT_MASTER_DATA_LOCAL_FILTERS,
        hierarchyIndex,
        allRecords
      ),
    [allRecords, headerFilters, hierarchyIndex]
  );

  const countsByTab = useMemo(() => {
    const map: Record<string, number> = {
      new_products: 0,
      transitions: 0,
      product_changes: 0,
      end_of_life: 0,
    };
    for (const r of headerFilteredCatalog) {
      if (TABS.includes(r.tab)) {
        map[r.tab] = (map[r.tab] || 0) + 1;
      }
    }
    return map;
  }, [headerFilteredCatalog]);

  const catalogCount = headerFilteredCatalog.length;

  const hasActiveFilters =
    headerFilters.categories.length > 0 ||
    headerFilters.brands.length > 0 ||
    search.trim() !== '' ||
    statusFilter !== 'all';

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setHiddenCreatedId(null);
    clearHeaderFilters();
  };

  const showHiddenNewRecordNotice = Boolean(
    hiddenCreatedId && !filteredTabRecords.some((r) => r.id === hiddenCreatedId)
  );


  const handleOpenCreate = () => {
    setEditingId(null);
    setDuplicateRecord(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEdit = (record: MasterDataRecord) => {
    setDuplicateRecord(null);
    setEditingId(record.id);
    setIsDrawerOpen(true);
  };

  const handleOpenDuplicate = (record: MasterDataRecord) => {
    setEditingId(null);
    setDuplicateRecord(record);
    setIsDrawerOpen(true);
  };

  const handleCreate = async (input: MasterDataCreateInput) => {
    const created = await createRecord(input);
    addToast(labels.masterData.toasts.created, 'success');
    const visible = filterMasterDataRecords(
      [created],
      headerFilters,
      { search, status: statusFilter, apg: 'all' },
      hierarchyIndex,
      [...allRecords, created]
    );
    if (visible.length === 0) {
      setHiddenCreatedId(created.id);
    } else {
      setHiddenCreatedId(null);
    }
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

  const handleSendBackToDraft = async (id: string) => {
    try {
      const updated = await sendBackToDraft({ id });
      addToast(labels.masterData.toasts.sentBackToDraft, 'info');
      return updated;
    } catch (err: any) {
      addToast(err.message || 'Could not send record back to Draft', 'error');
      throw err;
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteRecord(id);
      addToast(labels.masterData.toasts.deleted, 'info');
    } catch (err: any) {
      addToast(err.message || 'Could not delete record', 'error');
    }
  };

  const isBusy =
    isCreatePending ||
    isBulkCreatePending ||
    isUpdatePending ||
    isAdvancePending ||
    isSendBackPending ||
    isDeletePending;

  const handleBulkImport = async (
    inputs: MasterDataCreateInput[],
    knownSkus: string[]
  ) => {
    const res = await bulkCreateRecords({ inputs, knownSkus });
    return res.created;
  };

  const renderRowActions = (record: MasterDataRecord) => (
    <MasterDataRowActions
      record={record}
      isBusy={isBusy}
      onOpenRecord={handleOpenEdit}
      onDuplicate={handleOpenDuplicate}
      onAdvance={handleAdvance}
      onSendBackToDraft={handleSendBackToDraft}
      onDelete={handleDelete}
    />
  );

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
      <div className="w-full px-5 py-4 flex items-center justify-between border-b border-border">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-primary-700" />
              <span>{labels.masterData.sections.catalog.label}</span>
            </h2>
            <FeedbackInlineButton />
          </div>
          <p className="text-xs text-text-secondary">
            {labels.masterData.sections.catalog.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-100">
            {labels.masterData.recordCount(catalogCount)}
          </span>
        </div>
      </div>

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

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <MasterDataUploadMenu
                tab={activeTab}
                tabLabel={labels.masterData.tabs[activeTab]}
                existingRecords={allRecords}
                onImportMasterData={handleBulkImport}
                isBusy={isBusy}
              />
              <button
                type="button"
                onClick={handleOpenCreate}
                className="px-3.5 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{labels.masterData.actions.create}</span>
              </button>
            </div>
          </div>

          {/* Local Filter Bar */}
          <MasterDataFilterBar
            search={search}
            onSearchChange={setSearch}
            status={statusFilter}
            onStatusChange={setStatusFilter}
            shownCount={filteredTabRecords.length}
            totalCount={tabRecords.length}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={handleClearFilters}
            showHiddenNewRecordNotice={showHiddenNewRecordNotice}
            onDismissHiddenNotice={() => setHiddenCreatedId(null)}
          />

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
                      <th className="py-2.5 px-3">{labels.masterData.columns.sku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.skuCode}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.currentValue}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.newValue}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.description}</th>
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
                    <td colSpan={9} className="py-6 text-center text-text-secondary">
                      Loading…
                    </td>
                  </tr>
                ) : tabRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-text-secondary">
                      {labels.masterData.empty}
                    </td>
                  </tr>
                ) : filteredTabRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-text-secondary">
                      <div className="flex flex-col items-center gap-2">
                        <span>{labels.masterData.filters.emptyMatch}</span>
                        <button
                          type="button"
                          onClick={handleClearFilters}
                          className="px-3 py-1 rounded-card bg-surface border border-border text-xs font-semibold text-primary-700 hover:bg-primary-50 transition-colors cursor-pointer"
                        >
                          {labels.masterData.filters.clearFilters}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredTabRecords.map((rec) => (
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
                          <td className="py-2.5 px-3 font-medium text-text-primary">
                            {rec.sku}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-text-secondary whitespace-nowrap">
                            {rec.skuCode}
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                            {rec.currentValue}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-primary-700 whitespace-nowrap">
                            {rec.newValue}
                          </td>
                          <td className="py-2.5 px-3 text-text-primary">
                            {rec.description}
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

      <CatalogRecordDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setDuplicateRecord(null);
        }}
        tab={editingRecord ? editingRecord.tab : duplicateRecord ? duplicateRecord.tab : activeTab}
        editingRecord={editingRecord}
        duplicateSource={duplicateRecord}
        onDuplicate={handleOpenDuplicate}
        allRecords={allRecords}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
        onAdvanceStatus={handleAdvance}
        onSendBackToDraft={handleSendBackToDraft}
        onDelete={handleDelete}
        isSaving={isBusy}
      />
    </div>
  );
};
