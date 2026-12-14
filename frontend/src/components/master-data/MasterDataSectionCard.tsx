import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightCircle,
  ChevronDown,
  ChevronUp,
  Edit2,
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
  getNextMasterDataStatus,
  MasterDataCreateInput,
  MasterDataRecord,
  MasterDataUpdateInput,
} from '@shared/masterData';
import { CatalogRecordDrawer, statusBadgeClass } from './CatalogRecordDrawer';

export type SingleTabSectionId = 'customer_planning' | 'uom' | 'list_price';

interface MasterDataSectionCardProps {
  tab: SingleTabSectionId;
  orderNumber: number;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const MasterDataSectionCard: React.FC<MasterDataSectionCardProps> = ({
  tab,
  orderNumber,
  title,
  subtitle,
  icon: Icon,
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isCollapsed =
    controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;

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
    () => allRecords.filter((r) => r.tab === tab),
    [allRecords, tab]
  );

  const editingRecord = useMemo(
    () => allRecords.find((r) => r.id === editingId) || null,
    [allRecords, editingId]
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

  return (
    <div className="bg-surface rounded-card border border-border shadow-card overflow-hidden mb-6">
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
              <Icon className="w-4 h-4 text-primary-700" />
              <span>{title}</span>
            </h2>
            <p className="text-xs text-text-secondary">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-100">
            {tabRecords.length} records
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
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-3.5 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{labels.masterData.actions.create}</span>
            </button>
          </div>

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
                ) : (
                  tabRecords.map((rec) => {
                    const nextStatus = getNextMasterDataStatus(rec.status);
                    return (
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

                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {nextStatus && (
                              <button
                                type="button"
                                disabled={isAdvancePending}
                                onClick={() => handleAdvance(rec.id)}
                                title={labels.masterData.actions.advance(nextStatus)}
                                className="px-2 py-1 rounded border border-primary-300 bg-primary-50 text-primary-700 text-[11px] font-semibold hover:bg-primary-100 transition-colors cursor-pointer inline-flex items-center gap-1"
                              >
                                <ArrowRightCircle className="w-3 h-3" />
                                <span className="hidden sm:inline">{nextStatus}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(rec)}
                              className="px-2 py-1 rounded border border-border bg-surface text-text-secondary hover:text-primary-700 hover:border-primary-300 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1"
                              title={labels.masterData.actions.edit}
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{labels.masterData.actions.edit}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CatalogRecordDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        tab={editingRecord ? editingRecord.tab : tab}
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
