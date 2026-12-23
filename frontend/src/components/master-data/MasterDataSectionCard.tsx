import React, { useEffect, useMemo, useState } from 'react';
import { FeedbackInlineButton } from '../feedback/FeedbackAnchor';
import {
  AlertTriangle,
  LucideIcon,
  Plus,
} from 'lucide-react';
import { labels } from '../../constants/labels';
import {
  useMasterDataMutations,
  useMasterDataRecords,
} from '../../hooks/useMasterData';
import { useUiStore } from '../../store/uiStore';
import {
  filterMasterDataRecords,
  MasterDataCreateInput,
  MasterDataRecord,
  MasterDataStatus,
  MasterDataUpdateInput,
} from '@shared/masterData';
import { useMasterDataHeaderFilters } from '../../hooks/useMasterDataFilters';
import { useMasterDataNavStore } from '../../pages/masterData/sections';
import { CatalogRecordDrawer, statusBadgeClass } from './CatalogRecordDrawer';
import { MasterDataFilterBar } from './MasterDataFilterBar';
import { MasterDataRowActions } from './MasterDataRowActions';
import { MasterDataUploadMenu } from './MasterDataUploadMenu';

export type SingleTabSectionId = 'customer_planning' | 'uom' | 'list_price';

interface MasterDataSectionCardProps {
  tab: SingleTabSectionId;
  title: string;
  subtitle: string;
  icon: LucideIcon;
}

export const MasterDataSectionCard: React.FC<MasterDataSectionCardProps> = ({
  tab,
  title,
  subtitle,
  icon: Icon,
}) => {

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MasterDataStatus | 'all'>('all');
  const [apgFilter, setApgFilter] = useState('all');
  const [hiddenCreatedId, setHiddenCreatedId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [duplicateRecord, setDuplicateRecord] = useState<MasterDataRecord | null>(null);

  const { headerFilters, hierarchyIndex, clearHeaderFilters } = useMasterDataHeaderFilters();
  const supportsApgFilter = tab === 'customer_planning' || tab === 'list_price';
  const isCustomerTab = tab === 'customer_planning';

  useEffect(() => {
    useMasterDataNavStore.getState().setLocalFilters({
      search,
      status: statusFilter,
      apg: supportsApgFilter ? apgFilter : 'all',
    });
  }, [search, statusFilter, supportsApgFilter, apgFilter]);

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
    () => allRecords.filter((r) => r.tab === tab),
    [allRecords, tab]
  );

  const filteredRecords = useMemo(
    () =>
      filterMasterDataRecords(
        tabRecords,
        headerFilters,
        {
          search,
          status: statusFilter,
          apg: supportsApgFilter ? apgFilter : 'all',
        },
        hierarchyIndex,
        allRecords
      ),
    [
      tabRecords,
      headerFilters,
      search,
      statusFilter,
      supportsApgFilter,
      apgFilter,
      hierarchyIndex,
      allRecords,
    ]
  );

  const hasActiveFilters =
    (!isCustomerTab &&
      (headerFilters.categories.length > 0 || headerFilters.brands.length > 0)) ||
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    (supportsApgFilter && apgFilter !== 'all');

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setApgFilter('all');
    setHiddenCreatedId(null);
    if (!isCustomerTab) {
      clearHeaderFilters();
    }
  };

  const showHiddenNewRecordNotice = Boolean(
    hiddenCreatedId && !filteredRecords.some((r) => r.id === hiddenCreatedId)
  );

  const editingRecord = useMemo(
    () => allRecords.find((r) => r.id === editingId) || null,
    [allRecords, editingId]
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
      {
        search,
        status: statusFilter,
        apg: supportsApgFilter ? apgFilter : 'all',
      },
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

  return (
    <div className="bg-surface rounded-card border border-border shadow-card overflow-hidden mb-6">
      <div className="w-full px-5 py-4 flex items-center justify-between border-b border-border">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
              <Icon className="w-4 h-4 text-primary-700" />
              <span>{title}</span>
            </h2>
            <FeedbackInlineButton />
          </div>
          <p className="text-xs text-text-secondary">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-100">
            {labels.masterData.recordCount(filteredRecords.length)}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-end gap-2">
            <MasterDataUploadMenu
              tab={tab}
              tabLabel={title}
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

          <MasterDataFilterBar
            search={search}
            onSearchChange={setSearch}
            status={statusFilter}
            onStatusChange={setStatusFilter}
            apg={supportsApgFilter ? apgFilter : undefined}
            onApgChange={supportsApgFilter ? setApgFilter : undefined}
            includeUnscopedApg={tab === 'list_price'}
            shownCount={filteredRecords.length}
            totalCount={tabRecords.length}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={handleClearFilters}
            showHiddenNewRecordNotice={showHiddenNewRecordNotice}
            onDismissHiddenNotice={() => setHiddenCreatedId(null)}
          />

          <div className="border border-border rounded-card overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-bg-page border-b border-border text-text-secondary font-semibold uppercase text-[10px]">
                  {tab === 'customer_planning' && (
                    <>
                      <th className="py-2.5 px-3">{labels.masterData.columns.customerAction}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.customer}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.fromApg}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.toApg}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.effectiveDate}</th>
                      <th className="py-2.5 px-3 text-right">
                        {labels.masterData.columns.historyTransfer}
                      </th>
                    </>
                  )}
                  {tab === 'uom' && (
                    <>
                      <th className="py-2.5 px-3">{labels.masterData.columns.sku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.baseUom}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.newBaseUom}</th>
                      <th className="py-2.5 px-3 text-right">
                        {labels.masterData.columns.unitsPerCase}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {labels.masterData.columns.kgOrLPerUnit}
                      </th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.effectiveDate}</th>
                    </>
                  )}
                  {tab === 'list_price' && (
                    <>
                      <th className="py-2.5 px-3">{labels.masterData.columns.sku}</th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.apg}</th>
                      <th className="py-2.5 px-3 text-right">
                        {labels.masterData.columns.currentPrice}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {labels.masterData.columns.newPrice}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {labels.masterData.columns.pctChange}
                      </th>
                      <th className="py-2.5 px-3">{labels.masterData.columns.validFrom}</th>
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
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-text-secondary">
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
                  filteredRecords.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-bg-page/60 transition-colors"
                    >
                        {rec.tab === 'customer_planning' && (
                          <>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded bg-bg-page border border-border text-text-primary font-medium text-[11px]">
                                {rec.actionType === 'add_customer'
                                  ? labels.masterData.actions.addCustomer
                                  : labels.masterData.actions.moveApg}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-medium text-text-primary">
                              {rec.customer}
                            </td>
                            <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                              {rec.fromApg || labels.masterData.drawer.newCustomerFromApg}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-primary-700 whitespace-nowrap">
                              {rec.toApg}
                            </td>
                            <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                              {rec.effectiveDate}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-text-primary whitespace-nowrap">
                              {rec.historyTransferPct}%
                            </td>
                          </>
                        )}

                        {rec.tab === 'uom' && (
                          <>
                            <td className="py-2.5 px-3 font-medium text-text-primary">
                              {rec.sku}
                            </td>
                            <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                              {rec.baseUom}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-primary-700 whitespace-nowrap">
                              {rec.newBaseUom}
                            </td>
                            <td className="py-2.5 px-3 text-right text-text-primary whitespace-nowrap">
                              {rec.unitsPerCase} → <span className="font-semibold">{rec.newUnitsPerCase}</span>
                            </td>
                            <td className="py-2.5 px-3 text-right text-text-primary whitespace-nowrap">
                              {rec.kgOrLPerUnit} → <span className="font-semibold">{rec.newKgOrLPerUnit}</span>
                            </td>
                            <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                              {rec.effectiveDate}
                            </td>
                          </>
                        )}

                        {rec.tab === 'list_price' && (
                          <>
                            <td className="py-2.5 px-3 font-medium text-text-primary">
                              {rec.sku}
                            </td>
                            <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                              {rec.apg || labels.masterData.fields.allApgs}
                            </td>
                            <td className="py-2.5 px-3 text-right text-text-secondary whitespace-nowrap">
                              ₹{rec.currentPricePerCase.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-text-primary whitespace-nowrap">
                              ₹{rec.newPricePerCase.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  Math.abs(rec.pctChange) > 10
                                    ? 'bg-warning-bg text-warning border-warning/30'
                                    : 'bg-bg-page text-text-primary border-border'
                                }`}
                              >
                                {Math.abs(rec.pctChange) > 10 && (
                                  <AlertTriangle className="w-3 h-3" />
                                )}
                                {rec.pctChange > 0 ? '+' : ''}
                                {rec.pctChange}%
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                              {rec.validFrom}
                            </td>
                          </>
                        )}

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeClass(
                              rec.status
                            )}`}
                          >
                            {rec.status}
                          </span>
                        </td>

                        <MasterDataRowActions
                          record={rec}
                          isBusy={isBusy}
                          onOpenRecord={handleOpenEdit}
                          onDuplicate={handleOpenDuplicate}
                          onAdvance={handleAdvance}
                          onSendBackToDraft={handleSendBackToDraft}
                          onDelete={handleDelete}
                        />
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
        tab={editingRecord ? editingRecord.tab : duplicateRecord ? duplicateRecord.tab : tab}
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
