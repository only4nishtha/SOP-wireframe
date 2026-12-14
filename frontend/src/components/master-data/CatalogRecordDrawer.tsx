import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, History, Trash2, AlertCircle } from 'lucide-react';
import { Drawer } from '../layout/Drawer';
import { labels } from '../../constants/labels';
import { metaService } from '../../services/metaService';
import { HierarchyNode } from '../../types';
import {
  getNextMasterDataStatus,
  MASTER_DATA_MAX_DATE,
  MASTER_DATA_MAX_MONTH,
  MASTER_DATA_MIN_DATE,
  MASTER_DATA_MIN_MONTH,
  MASTER_DATA_STATUS_ORDER,
  MasterDataCreateInput,
  MasterDataRecord,
  MasterDataStatus,
  MasterDataTabId,
  MasterDataUpdateInput,
  ProductChangeType,
  validateMasterDataRecord,
} from '@shared/masterData';

interface CatalogRecordDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tab: MasterDataTabId;
  editingRecord: MasterDataRecord | null;
  allRecords: MasterDataRecord[];
  onCreate: (input: MasterDataCreateInput) => Promise<MasterDataRecord>;
  onUpdate: (id: string, patch: MasterDataUpdateInput) => Promise<MasterDataRecord>;
  onAdvanceStatus: (id: string) => Promise<MasterDataRecord>;
  onDelete: (id: string) => Promise<void>;
  isSaving: boolean;
}

const UOM_OPTIONS = ['Units', 'Cases', 'Kg', 'Ltr', 'ml', 'g'];

export const statusBadgeClass = (status: MasterDataStatus): string => {
  switch (status) {
    case 'Applied':
      return 'bg-positive-bg text-positive border-positive/30';
    case 'Approved':
      return 'bg-primary-50 text-primary-700 border-primary-300';
    case 'Submitted':
      return 'bg-warning-bg text-warning border-warning/30';
    case 'Draft':
    default:
      return 'bg-bg-page text-text-secondary border-border-strong';
  }
};

export const CatalogRecordDrawer: React.FC<CatalogRecordDrawerProps> = ({
  isOpen,
  onClose,
  tab,
  editingRecord,
  allRecords,
  onCreate,
  onUpdate,
  onAdvanceStatus,
  onDelete,
  isSaving,
}) => {
  const [formError, setFormError] = useState<string | null>(null);

  // New product fields (reusing Innovation create pattern)
  const [dummyCode, setDummyCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [sopGroup, setSopGroup] = useState('');
  const [brand, setBrand] = useState('');
  const [likeItemSku, setLikeItemSku] = useState('');
  const [launchDate, setLaunchDate] = useState('2026-06-01');
  const [upliftPct, setUpliftPct] = useState('15');

  // Transition fields
  const [oldSkuOrDummyCode, setOldSkuOrDummyCode] = useState('');
  const [newSku, setNewSku] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('2026-06-01');
  const [historyTransferPct, setHistoryTransferPct] = useState('100');
  const [notes, setNotes] = useState('');

  // Product change fields
  const [changeType, setChangeType] = useState<ProductChangeType>('pack_size');
  const [oldSkuCode, setOldSkuCode] = useState('');
  const [newSkuCode, setNewSkuCode] = useState('');
  const [description, setDescription] = useState('');
  const [uom, setUom] = useState('Cases');

  // End of life fields
  const [sku, setSku] = useState('');
  const [lastSaleMonth, setLastSaleMonth] = useState('2026-12');
  const [replacementSku, setReplacementSku] = useState('');
  const [reason, setReason] = useState('');

  const hierarchyQuery = useQuery({
    queryKey: ['hierarchy', 'product'],
    queryFn: () => metaService.getHierarchy(),
  });
  const productNodes: HierarchyNode[] = hierarchyQuery.data || [];

  const categories = useMemo(
    () => productNodes.filter((n) => n.level === 1),
    [productNodes]
  );

  const catNode = useMemo(
    () => categories.find((c) => c.name === category),
    [categories, category]
  );

  const sopGroups = useMemo(() => {
    if (!catNode) return productNodes.filter((n) => n.level === 2);
    return productNodes.filter((n) => n.level === 2 && n.parentId === catNode.id);
  }, [productNodes, catNode]);

  const sopNode = useMemo(
    () => sopGroups.find((s) => s.name === sopGroup),
    [sopGroups, sopGroup]
  );

  const brands = useMemo(() => {
    if (!sopNode) {
      if (!catNode) return productNodes.filter((n) => n.level === 3);
      const sopIds = new Set(sopGroups.map((s) => s.id));
      return productNodes.filter(
        (n) => n.level === 3 && n.parentId && sopIds.has(n.parentId)
      );
    }
    return productNodes.filter((n) => n.level === 3 && n.parentId === sopNode.id);
  }, [productNodes, sopNode, catNode, sopGroups]);

  const skuSuggestions = useMemo(() => {
    const l5 = productNodes.filter((n) => n.level === 5).map((n) => n.name);
    const dummyCodes = allRecords
      .filter((r) => r.tab === 'new_products')
      .map((r) => (r.tab === 'new_products' ? r.dummyCode : ''));
    return Array.from(new Set([...l5, ...dummyCodes].filter(Boolean)));
  }, [productNodes, allRecords]);

  // Populate form on open
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (editingRecord) {
      if (editingRecord.tab === 'new_products') {
        setDummyCode(editingRecord.dummyCode);
        setName(editingRecord.name);
        setCategory(editingRecord.category);
        setSopGroup(editingRecord.sopGroup);
        setBrand(editingRecord.brand);
        setLikeItemSku(editingRecord.likeItemSku);
        setLaunchDate(editingRecord.launchDate);
        setUpliftPct(String(editingRecord.upliftPct ?? 0));
      } else if (editingRecord.tab === 'transitions') {
        setOldSkuOrDummyCode(editingRecord.oldSkuOrDummyCode);
        setNewSku(editingRecord.newSku);
        setEffectiveDate(editingRecord.effectiveDate);
        setHistoryTransferPct(String(editingRecord.historyTransferPct));
        setNotes(editingRecord.notes || '');
      } else if (editingRecord.tab === 'product_changes') {
        setChangeType(editingRecord.changeType);
        setOldSkuCode(editingRecord.oldSkuCode);
        setNewSkuCode(editingRecord.newSkuCode);
        setDescription(editingRecord.description);
        setUom(editingRecord.uom);
        setEffectiveDate(editingRecord.effectiveDate);
      } else if (editingRecord.tab === 'end_of_life') {
        setSku(editingRecord.sku);
        setLastSaleMonth(editingRecord.lastSaleMonth);
        setReplacementSku(editingRecord.replacementSku || '');
        setReason(editingRecord.reason);
      }
      return;
    }

    // Defaults for create mode
    const npdCount = allRecords.filter((r) => r.tab === 'new_products').length;
    setDummyCode(`NPD-2026-${String(npdCount + 1).padStart(3, '0')}`);
    setName('');
    const firstCat = categories[0];
    setCategory(firstCat?.name || 'Personal Care');
    const firstSops = productNodes.filter(
      (n) => n.level === 2 && n.parentId === firstCat?.id
    );
    setSopGroup(firstSops[0]?.name || '');
    const firstBrands = productNodes.filter(
      (n) => n.level === 3 && n.parentId === firstSops[0]?.id
    );
    setBrand(firstBrands[0]?.name || '');
    setLikeItemSku(skuSuggestions[0] || '');
    setLaunchDate('2026-06-01');
    setUpliftPct('15');

    setOldSkuOrDummyCode('');
    setNewSku('');
    setEffectiveDate('2026-06-01');
    setHistoryTransferPct('100');
    setNotes('');

    setChangeType('pack_size');
    setOldSkuCode('');
    setNewSkuCode('');
    setDescription('');
    setUom('Cases');

    setSku('');
    setLastSaleMonth('2026-12');
    setReplacementSku('');
    setReason('');
  }, [isOpen, editingRecord, categories, productNodes, allRecords, skuSuggestions]);

  const handleCategoryChange = (catName: string) => {
    setCategory(catName);
    const cNode = categories.find((c) => c.name === catName);
    const nextSops = productNodes.filter(
      (n) => n.level === 2 && n.parentId === cNode?.id
    );
    const nextSop = nextSops[0]?.name || '';
    setSopGroup(nextSop);
    const nextBrands = productNodes.filter(
      (n) => n.level === 3 && n.parentId === nextSops[0]?.id
    );
    setBrand(nextBrands[0]?.name || '');
  };

  const handleSopChange = (sopName: string) => {
    setSopGroup(sopName);
    const sNode = sopGroups.find((s) => s.name === sopName);
    const nextBrands = productNodes.filter(
      (n) => n.level === 3 && n.parentId === sNode?.id
    );
    setBrand(nextBrands[0]?.name || '');
  };

  const buildPayload = (): MasterDataCreateInput => {
    if (tab === 'new_products') {
      return {
        tab: 'new_products',
        dummyCode: dummyCode.trim(),
        name: name.trim(),
        category,
        sopGroup,
        brand,
        likeItemSku: likeItemSku.trim(),
        launchDate,
        upliftPct: Number(upliftPct) || 0,
      };
    }
    if (tab === 'transitions') {
      return {
        tab: 'transitions',
        oldSkuOrDummyCode: oldSkuOrDummyCode.trim(),
        newSku: newSku.trim(),
        effectiveDate,
        historyTransferPct:
          historyTransferPct.trim() === '' ? 100 : Number(historyTransferPct),
        notes: notes.trim() || undefined,
      };
    }
    if (tab === 'product_changes') {
      return {
        tab: 'product_changes',
        changeType,
        oldSkuCode: oldSkuCode.trim(),
        newSkuCode: newSkuCode.trim(),
        description: description.trim(),
        uom: uom.trim(),
        effectiveDate,
      };
    }
    return {
      tab: 'end_of_life',
      sku: sku.trim(),
      lastSaleMonth,
      replacementSku: replacementSku.trim() || undefined,
      reason: reason.trim(),
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload = buildPayload();
    const validation = validateMasterDataRecord(
      payload,
      allRecords,
      editingRecord?.id
    );
    if (!validation.valid) {
      setFormError(validation.errors[0]);
      return;
    }

    try {
      if (editingRecord) {
        const { tab: _t, ...patch } = payload as any;
        await onUpdate(editingRecord.id, patch);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save record.');
    }
  };

  const tabLabel = labels.masterData.tabs[tab];
  const title = editingRecord
    ? labels.masterData.drawer.editTitle(tabLabel)
    : labels.masterData.drawer.createTitle(tabLabel);

  const nextStatus = editingRecord
    ? getNextMasterDataStatus(editingRecord.status)
    : null;

  const inputClass =
    'w-full px-3 py-2 text-xs bg-surface text-text-primary border border-border-strong rounded-card focus:outline-none focus:ring-2 focus:ring-primary-500';
  const labelClass = 'block text-xs font-semibold text-text-primary mb-1';

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      widthClass="w-full md:w-[440px] lg:w-[480px]"
    >
      <datalist id="master-data-sku-suggestions">
        {skuSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="p-2.5 rounded-card bg-primary-50 border border-primary-100 text-[11px] text-primary-900">
        {labels.masterData.drawer.recordOnlyHint}
      </div>

      {formError && (
        <div className="p-3 rounded-card bg-negative-bg border border-negative/30 text-xs text-negative flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      {editingRecord && (
        <div className="p-3 rounded-card bg-bg-page border border-border space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
              {labels.masterData.drawer.workflowLabel}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeClass(
                editingRecord.status
              )}`}
            >
              {editingRecord.status}
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap text-[11px]">
            {MASTER_DATA_STATUS_ORDER.map((st, idx) => {
              const currentIdx = MASTER_DATA_STATUS_ORDER.indexOf(
                editingRecord.status
              );
              const isDone = idx <= currentIdx;
              return (
                <React.Fragment key={st}>
                  <span
                    className={`px-2 py-0.5 rounded font-medium ${
                      isDone
                        ? 'bg-primary-700 text-white'
                        : 'bg-surface text-text-secondary border border-border'
                    }`}
                  >
                    {st}
                  </span>
                  {idx < MASTER_DATA_STATUS_ORDER.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-text-disabled shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {nextStatus && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onAdvanceStatus(editingRecord.id)}
              className="w-full py-1.5 px-3 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 transition-colors cursor-pointer disabled:opacity-50"
            >
              {labels.masterData.actions.advance(nextStatus)}
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {tab === 'new_products' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>{labels.masterData.fields.dummyCode}</label>
                <input
                  type="text"
                  value={dummyCode}
                  onChange={(e) => setDummyCode(e.target.value)}
                  className={`${inputClass} font-mono`}
                  placeholder="NPD-2026-001"
                  required
                />
              </div>
              <div>
                <label className={labelClass}>{labels.masterData.fields.launchDate}</label>
                <input
                  type="date"
                  value={launchDate}
                  min={MASTER_DATA_MIN_DATE}
                  max={MASTER_DATA_MAX_DATE}
                  onChange={(e) => setLaunchDate(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>{labels.masterData.fields.name}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
                placeholder="e.g. Dove Scalp Detox Serum 150ml"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className={labelClass}>{labels.masterData.fields.category}</label>
                <select
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className={inputClass}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{labels.masterData.fields.sopGroup}</label>
                <select
                  value={sopGroup}
                  onChange={(e) => handleSopChange(e.target.value)}
                  className={inputClass}
                >
                  {sopGroups.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{labels.masterData.fields.brand}</label>
                <select
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className={inputClass}
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={labelClass}>{labels.masterData.fields.likeItemSku}</label>
                <input
                  type="text"
                  list="master-data-sku-suggestions"
                  value={likeItemSku}
                  onChange={(e) => setLikeItemSku(e.target.value)}
                  className={inputClass}
                  placeholder="Select or enter like-item SKU"
                  required
                />
              </div>
              <div>
                <label className={labelClass}>{labels.masterData.fields.upliftPct}</label>
                <input
                  type="number"
                  step="0.5"
                  value={upliftPct}
                  onChange={(e) => setUpliftPct(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </>
        )}

        {tab === 'transitions' && (
          <>
            <div>
              <label className={labelClass}>
                {labels.masterData.fields.oldSkuOrDummy}
              </label>
              <input
                type="text"
                list="master-data-sku-suggestions"
                value={oldSkuOrDummyCode}
                onChange={(e) => setOldSkuOrDummyCode(e.target.value)}
                className={`${inputClass} font-mono`}
                placeholder="e.g. NPD-2026-002 or SKU-OLD-001"
                required
              />
            </div>

            <div>
              <label className={labelClass}>{labels.masterData.fields.newSku}</label>
              <input
                type="text"
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
                className={`${inputClass} font-mono`}
                placeholder="e.g. SKU-DOVE-450ML-R2"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.effectiveDate}
                </label>
                <input
                  type="date"
                  value={effectiveDate}
                  min={MASTER_DATA_MIN_DATE}
                  max={MASTER_DATA_MAX_DATE}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.historyTransferPct}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={historyTransferPct}
                  onChange={(e) => setHistoryTransferPct(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>{labels.masterData.fields.notes}</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass}
                placeholder="Optional transition context"
              />
            </div>
          </>
        )}

        {tab === 'product_changes' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.changeType}
                </label>
                <select
                  value={changeType}
                  onChange={(e) => setChangeType(e.target.value as ProductChangeType)}
                  className={inputClass}
                >
                  <option value="pack_size">{labels.masterData.changeTypes.pack_size}</option>
                  <option value="flavour">{labels.masterData.changeTypes.flavour}</option>
                  <option value="uom">{labels.masterData.changeTypes.uom}</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>{labels.masterData.fields.uom}</label>
                <select
                  value={uom}
                  onChange={(e) => setUom(e.target.value)}
                  className={inputClass}
                >
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.oldSkuCode}
                </label>
                <input
                  type="text"
                  list="master-data-sku-suggestions"
                  value={oldSkuCode}
                  onChange={(e) => setOldSkuCode(e.target.value)}
                  className={`${inputClass} font-mono`}
                  placeholder="SKU-SURF-1000G"
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.newSkuCode}
                </label>
                <input
                  type="text"
                  value={newSkuCode}
                  onChange={(e) => setNewSkuCode(e.target.value)}
                  className={`${inputClass} font-mono`}
                  placeholder="SKU-SURF-900G"
                  required
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>
                {labels.masterData.fields.description}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputClass}
                placeholder="Describe pack size / flavour / UoM change"
                required
              />
            </div>

            <div>
              <label className={labelClass}>
                {labels.masterData.fields.effectiveDate}
              </label>
              <input
                type="date"
                value={effectiveDate}
                min={MASTER_DATA_MIN_DATE}
                max={MASTER_DATA_MAX_DATE}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </>
        )}

        {tab === 'end_of_life' && (
          <>
            <div>
              <label className={labelClass}>{labels.masterData.fields.sku}</label>
              <input
                type="text"
                list="master-data-sku-suggestions"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className={`${inputClass} font-mono`}
                placeholder="SKU-KNORR-SOUP-LEGACY"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.lastSaleMonth}
                </label>
                <input
                  type="month"
                  value={lastSaleMonth}
                  min={MASTER_DATA_MIN_MONTH}
                  max={MASTER_DATA_MAX_MONTH}
                  onChange={(e) => setLastSaleMonth(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.replacementSku}
                </label>
                <input
                  type="text"
                  list="master-data-sku-suggestions"
                  value={replacementSku}
                  onChange={(e) => setReplacementSku(e.target.value)}
                  className={`${inputClass} font-mono`}
                  placeholder="Optional replacement SKU"
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>{labels.masterData.fields.reason}</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={inputClass}
                placeholder="Reason for retirement / phase-out"
                required
              />
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
          {editingRecord ? (
            <button
              type="button"
              disabled={isSaving}
              onClick={async () => {
                await onDelete(editingRecord.id);
                onClose();
              }}
              className="px-3 py-1.5 rounded-card border border-negative/30 text-negative bg-negative-bg text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {labels.masterData.actions.delete}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-card border border-border-strong bg-surface text-text-secondary text-xs font-medium hover:bg-bg-page cursor-pointer"
            >
              {labels.masterData.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 transition-colors cursor-pointer disabled:opacity-50"
            >
              {editingRecord
                ? labels.masterData.actions.saveEdit
                : labels.masterData.actions.saveCreate}
            </button>
          </div>
        </div>
      </form>

      {editingRecord && (
        <div className="pt-4 border-t border-border space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
            <History className="w-3.5 h-3.5 text-primary-700" />
            <span>{labels.masterData.drawer.historyTitle}</span>
          </div>
          {editingRecord.history.length === 0 ? (
            <p className="text-xs text-text-secondary">
              {labels.masterData.drawer.noHistory}
            </p>
          ) : (
            <ul className="space-y-2">
              {[...editingRecord.history].reverse().map((entry) => (
                <li
                  key={entry.id}
                  className="p-2.5 rounded-card bg-bg-page border border-border text-xs flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-text-primary">
                      {entry.action}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {entry.userName}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeClass(
                        entry.status
                      )}`}
                    >
                      {entry.status}
                    </span>
                    <div className="flex items-center gap-1 text-[10px] text-text-disabled mt-1 justify-end">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(entry.timestamp).toLocaleString()}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Drawer>
  );
};
