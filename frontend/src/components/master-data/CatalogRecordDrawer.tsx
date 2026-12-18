import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Clock,
  Copy,
  History,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Drawer } from '../layout/Drawer';
import { labels } from '../../constants/labels';
import { metaService } from '../../services/metaService';
import { HierarchyNode } from '../../types';
import {
  calculatePriceChangePct,
  canDeleteMasterDataRecord,
  canEditMasterDataRecord,
  canSendBackToDraft,
  CustomerPlanningAction,
  generateNextDummyCode,
  getNextMasterDataStatus,
  MASTER_DATA_APG_OPTIONS,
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
  duplicateSource?: MasterDataRecord | null;
  onDuplicate?: (record: MasterDataRecord) => void;
  allRecords: MasterDataRecord[];
  onCreate: (input: MasterDataCreateInput) => Promise<MasterDataRecord>;
  onUpdate: (id: string, patch: MasterDataUpdateInput) => Promise<MasterDataRecord>;
  onAdvanceStatus: (id: string) => Promise<MasterDataRecord>;
  onSendBackToDraft: (id: string) => Promise<MasterDataRecord>;
  onDelete: (id: string) => Promise<void>;
  isSaving: boolean;
}

const UOM_OPTIONS = ['Units', 'Cases', 'Kg', 'Ltr', 'ml', 'g', 'Packs'];

const PRODUCT_CHANGE_OPTIONS: Record<ProductChangeType, string[]> = {
  pack_size: [
    '50g',
    '75g',
    '100g',
    '150g',
    '180ml',
    '200ml',
    '250ml',
    '340ml',
    '400ml',
    '500ml',
    '650ml',
    '900ml',
    '1L',
    '2L',
    '4-Pack',
  ],
  flavour: [
    'Classic',
    'Original',
    'Fresh Mint',
    'Aloe & Cucumber',
    'Rose & Jasmine',
    'Citrus Burst',
    'Lavender',
    'Charcoal Detox',
    'Herbal',
    'Spicy Masala',
    'Lemon Zest',
  ],
  uom: ['Units', 'Cases', 'Kg', 'Ltr', 'ml', 'g', 'Packs'],
};

function deriveCurrentProductValue(skuName: string, type: ProductChangeType): string {
  const name = skuName.trim();
  if (!name) return '';
  if (type === 'pack_size') {
    const match = name.match(
      /(\d+(?:\.\d+)?\s*(?:ml|l|g|kg|pc|bags)|4-pack|\d+-pack)/i
    );
    return match ? match[0].replace(/\s+/g, '') : 'Standard';
  }
  if (type === 'flavour') {
    const lower = name.toLowerCase();
    if (lower.includes('black shine')) return 'Black Shine';
    if (lower.includes('soft touch')) return 'Soft Touch';
    if (lower.includes('velvet touch')) return 'Velvet Touch';
    if (lower.includes('red hot')) return 'Red Hot';
    if (lower.includes('tomato')) return 'Tomato';
    if (lower.includes('chicken')) return 'Chicken';
    if (lower.includes('vegetable')) return 'Vegetable';
    if (lower.includes('green tea')) return 'Green Tea';
    if (lower.includes('yellow label')) return 'Yellow Label';
    return 'Original';
  }
  return name.toLowerCase().includes('bags') ? 'Packs' : 'Units';
}

function buildProductChangeDescription(
  skuName: string,
  type: ProductChangeType,
  currentVal: string,
  newVal: string
): string {
  if (!skuName.trim()) return '';
  const typeLabel = labels.masterData.changeTypes[type];
  if (currentVal && newVal) {
    return `${skuName.trim()} — ${typeLabel} change from ${currentVal} to ${newVal}`;
  }
  if (currentVal) {
    return `${skuName.trim()} — ${typeLabel} change (current: ${currentVal})`;
  }
  return `${skuName.trim()} — ${typeLabel} change`;
}

const CUSTOMER_SUGGESTIONS = [
  'Reliance Retail',
  'DMart',
  'Amazon',
  'Flipkart',
  'Blinkit',
  'BigBasket',
  'Zepto',
  'South Region Distributors',
  'North Region Distributors',
  'West Region Distributors',
];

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
  duplicateSource = null,
  onDuplicate,
  allRecords,
  onCreate,
  onUpdate,
  onAdvanceStatus,
  onSendBackToDraft,
  onDelete,
  isSaving,
}) => {
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isReadOnly = Boolean(editingRecord && !canEditMasterDataRecord(editingRecord));
  const canDelete = Boolean(editingRecord && canDeleteMasterDataRecord(editingRecord));
  const canSendBack = Boolean(editingRecord && canSendBackToDraft(editingRecord));
  const isDuplicateMode = Boolean(!editingRecord && duplicateSource);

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
  const [skuCode, setSkuCode] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [newValue, setNewValue] = useState('');
  const [description, setDescription] = useState('');
  const [isDescriptionManual, setIsDescriptionManual] = useState(false);
  const [skuDropdownOpen, setSkuDropdownOpen] = useState(false);
  const [skuSearch, setSkuSearch] = useState('');
  const skuDropdownRef = useRef<HTMLDivElement | null>(null);

  // End of life fields
  const [sku, setSku] = useState('');
  const [lastSaleMonth, setLastSaleMonth] = useState('2026-12');
  const [replacementSku, setReplacementSku] = useState('');
  const [reason, setReason] = useState('');

  // Customer planning fields
  const [customerAction, setCustomerAction] = useState<CustomerPlanningAction>('move_apg');
  const [customer, setCustomer] = useState('');
  const [fromApg, setFromApg] = useState<string>(MASTER_DATA_APG_OPTIONS[0]);
  const [toApg, setToApg] = useState<string>(MASTER_DATA_APG_OPTIONS[1]);

  // UoM fields
  const [baseUom, setBaseUom] = useState('Units');
  const [unitsPerCase, setUnitsPerCase] = useState('12');
  const [kgOrLPerUnit, setKgOrLPerUnit] = useState('0.25');
  const [newBaseUom, setNewBaseUom] = useState('Units');
  const [newUnitsPerCase, setNewUnitsPerCase] = useState('16');
  const [newKgOrLPerUnit, setNewKgOrLPerUnit] = useState('0.25');

  // List price fields
  const [apg, setApg] = useState('');
  const [currentPricePerCase, setCurrentPricePerCase] = useState('2000');
  const [newPricePerCase, setNewPricePerCase] = useState('2150');
  const [validFrom, setValidFrom] = useState('2026-06-01');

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

  const skuCatalogItems = useMemo(
    () =>
      productNodes
        .filter((n) => n.level === 5)
        .map((n) => ({ id: n.id.toUpperCase(), name: n.name })),
    [productNodes]
  );

  const filteredSkuCatalogItems = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    if (!q) return skuCatalogItems;
    return skuCatalogItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)
    );
  }, [skuCatalogItems, skuSearch]);

  const skuSuggestions = useMemo(() => {
    const l5 = productNodes.filter((n) => n.level === 5).map((n) => n.name);
    const dummyCodes = allRecords
      .filter((r) => r.tab === 'new_products')
      .map((r) => (r.tab === 'new_products' ? r.dummyCode : ''));
    return Array.from(new Set([...l5, ...dummyCodes].filter(Boolean)));
  }, [productNodes, allRecords]);

  useEffect(() => {
    if (!skuDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        skuDropdownRef.current &&
        !skuDropdownRef.current.contains(e.target as Node)
      ) {
        setSkuDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [skuDropdownOpen]);

  // Populate form on open
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setConfirmDelete(false);
    setSkuDropdownOpen(false);
    setSkuSearch('');

    const sourceRecord = editingRecord || duplicateSource || null;
    if (sourceRecord) {
      if (sourceRecord.tab === 'new_products') {
        setDummyCode(
          editingRecord
            ? sourceRecord.dummyCode
            : generateNextDummyCode(allRecords)
        );
        setName(sourceRecord.name);
        setCategory(sourceRecord.category);
        setSopGroup(sourceRecord.sopGroup);
        setBrand(sourceRecord.brand);
        setLikeItemSku(sourceRecord.likeItemSku);
        setLaunchDate(sourceRecord.launchDate);
        setUpliftPct(String(sourceRecord.upliftPct ?? 0));
      } else if (sourceRecord.tab === 'transitions') {
        setOldSkuOrDummyCode(sourceRecord.oldSkuOrDummyCode);
        setNewSku(sourceRecord.newSku);
        setEffectiveDate(sourceRecord.effectiveDate);
        setHistoryTransferPct(String(sourceRecord.historyTransferPct));
        setNotes(sourceRecord.notes || '');
      } else if (sourceRecord.tab === 'product_changes') {
        setChangeType(sourceRecord.changeType);
        setSku(sourceRecord.sku);
        setSkuCode(sourceRecord.skuCode);
        setCurrentValue(sourceRecord.currentValue);
        setNewValue(sourceRecord.newValue);
        setDescription(sourceRecord.description);
        setIsDescriptionManual(true);
        setEffectiveDate(sourceRecord.effectiveDate);
      } else if (sourceRecord.tab === 'end_of_life') {
        setSku(sourceRecord.sku);
        setLastSaleMonth(sourceRecord.lastSaleMonth);
        setReplacementSku(sourceRecord.replacementSku || '');
        setReason(sourceRecord.reason);
      } else if (sourceRecord.tab === 'customer_planning') {
        setCustomerAction(sourceRecord.actionType);
        setCustomer(sourceRecord.customer);
        setFromApg(sourceRecord.fromApg || MASTER_DATA_APG_OPTIONS[0]);
        setToApg(sourceRecord.toApg);
        setEffectiveDate(sourceRecord.effectiveDate);
        setHistoryTransferPct(String(sourceRecord.historyTransferPct));
      } else if (sourceRecord.tab === 'uom') {
        setSku(sourceRecord.sku);
        setBaseUom(sourceRecord.baseUom);
        setUnitsPerCase(String(sourceRecord.unitsPerCase));
        setKgOrLPerUnit(String(sourceRecord.kgOrLPerUnit));
        setNewBaseUom(sourceRecord.newBaseUom);
        setNewUnitsPerCase(String(sourceRecord.newUnitsPerCase));
        setNewKgOrLPerUnit(String(sourceRecord.newKgOrLPerUnit));
        setEffectiveDate(sourceRecord.effectiveDate);
      } else if (sourceRecord.tab === 'list_price') {
        setSku(sourceRecord.sku);
        setApg(sourceRecord.apg || '');
        setCurrentPricePerCase(String(sourceRecord.currentPricePerCase));
        setNewPricePerCase(String(sourceRecord.newPricePerCase));
        setValidFrom(sourceRecord.validFrom);
      }
      return;
    }

    // Defaults for create mode
    setDummyCode(generateNextDummyCode(allRecords));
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
    setSkuCode('');
    setCurrentValue('');
    setNewValue('');
    setDescription('');
    setIsDescriptionManual(false);

    setSku('');
    setLastSaleMonth('2026-12');
    setReplacementSku('');
    setReason('');

    setCustomerAction('move_apg');
    setCustomer('');
    setFromApg(MASTER_DATA_APG_OPTIONS[0]);
    setToApg(MASTER_DATA_APG_OPTIONS[1]);

    setBaseUom('Units');
    setUnitsPerCase('12');
    setKgOrLPerUnit('0.25');
    setNewBaseUom('Units');
    setNewUnitsPerCase('16');
    setNewKgOrLPerUnit('0.25');

    setApg('');
    setCurrentPricePerCase('2000');
    setNewPricePerCase('2150');
    setValidFrom('2026-06-01');
  }, [isOpen, editingRecord, duplicateSource, categories, productNodes, allRecords, skuSuggestions]);

  const handleSelectProductChangeSku = (item: { id: string; name: string }) => {
    const derivedCurrent = deriveCurrentProductValue(item.name, changeType);
    setSku(item.name);
    setSkuCode(item.id);
    setCurrentValue(derivedCurrent);
    setNewValue('');
    setSkuDropdownOpen(false);
    setSkuSearch('');
    if (!isDescriptionManual) {
      setDescription(buildProductChangeDescription(item.name, changeType, derivedCurrent, ''));
    }
  };

  const handleProductChangeTypeChange = (nextType: ProductChangeType) => {
    setChangeType(nextType);
    const derivedCurrent = deriveCurrentProductValue(sku, nextType);
    setCurrentValue(derivedCurrent);
    setNewValue('');
    setIsDescriptionManual(false);
    setDescription(buildProductChangeDescription(sku, nextType, derivedCurrent, ''));
  };

  const handleProductChangeNewValueChange = (val: string) => {
    setNewValue(val);
    if (!isDescriptionManual) {
      setDescription(buildProductChangeDescription(sku, changeType, currentValue, val));
    }
  };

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
        sku: sku.trim(),
        skuCode: skuCode.trim(),
        currentValue: currentValue.trim(),
        newValue: newValue.trim(),
        description: description.trim(),
        effectiveDate,
      };
    }
    if (tab === 'end_of_life') {
      return {
        tab: 'end_of_life',
        sku: sku.trim(),
        lastSaleMonth,
        replacementSku: replacementSku.trim() || undefined,
        reason: reason.trim(),
      };
    }
    if (tab === 'customer_planning') {
      return {
        tab: 'customer_planning',
        actionType: customerAction,
        customer: customer.trim(),
        fromApg: customerAction === 'move_apg' ? fromApg : undefined,
        toApg,
        effectiveDate,
        historyTransferPct:
          historyTransferPct.trim() === '' ? 100 : Number(historyTransferPct),
      };
    }
    if (tab === 'uom') {
      return {
        tab: 'uom',
        sku: sku.trim(),
        baseUom: baseUom.trim(),
        unitsPerCase: Number(unitsPerCase),
        kgOrLPerUnit: Number(kgOrLPerUnit),
        newBaseUom: newBaseUom.trim(),
        newUnitsPerCase: Number(newUnitsPerCase),
        newKgOrLPerUnit: Number(newKgOrLPerUnit),
        effectiveDate,
      };
    }
    return {
      tab: 'list_price',
      sku: sku.trim(),
      apg: apg.trim() || undefined,
      currentPricePerCase: Number(currentPricePerCase),
      newPricePerCase: Number(newPricePerCase),
      validFrom,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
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
    ? isReadOnly
      ? labels.masterData.drawer.viewTitle(tabLabel)
      : labels.masterData.drawer.editTitle(tabLabel)
    : isDuplicateMode
      ? labels.masterData.drawer.duplicateTitle(tabLabel)
      : labels.masterData.drawer.createTitle(tabLabel);

  const nextStatus = editingRecord
    ? getNextMasterDataStatus(editingRecord.status)
    : null;

  const calculatedPctChange = useMemo(
    () =>
      calculatePriceChangePct(
        Number(currentPricePerCase),
        Number(newPricePerCase)
      ),
    [currentPricePerCase, newPricePerCase]
  );

  const inputClass =
    'w-full px-3 py-2 text-xs bg-surface text-text-primary border border-border-strong rounded-card focus:outline-none focus:ring-2 focus:ring-primary-500';
  const labelClass = 'block text-xs font-semibold text-text-primary mb-1';

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      widthClass="w-full md:w-[31.5rem] lg:w-[34.25rem]"
    >
      <datalist id="master-data-sku-suggestions">
        {skuSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div
        className={`p-2.5 rounded-card border text-[11px] ${
          isReadOnly
            ? 'bg-warning-bg border-warning/30 text-warning'
            : 'bg-primary-50 border-primary-100 text-primary-900'
        }`}
      >
        {isReadOnly
          ? labels.masterData.drawer.readOnlyHint
          : isDuplicateMode
            ? labels.masterData.drawer.duplicateHint
            : labels.masterData.drawer.recordOnlyHint}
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

          {(nextStatus || canSendBack) && (
            <div className="flex flex-wrap gap-2">
              {nextStatus && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onAdvanceStatus(editingRecord.id)}
                  className="flex-1 py-1.5 px-3 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {labels.masterData.actions.advance(nextStatus)}
                </button>
              )}
              {canSendBack && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onSendBackToDraft(editingRecord.id)}
                  className="py-1.5 px-3 rounded-card border border-warning/30 bg-warning-bg text-warning text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{labels.masterData.actions.sendBackToDraft}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={isReadOnly} className="space-y-4 disabled:opacity-80">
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 relative" ref={skuDropdownRef}>
                <label className={labelClass}>{labels.masterData.fields.sku}</label>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setSkuDropdownOpen((o) => !o)}
                  className={`${inputClass} flex items-center justify-between gap-2 text-left ${
                    isReadOnly ? 'bg-bg-page cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <span className={sku ? 'text-text-primary truncate' : 'text-text-disabled'}>
                    {sku || labels.masterData.fields.searchSkuPlaceholder}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-text-secondary shrink-0" />
                </button>
                {skuDropdownOpen && !isReadOnly && (
                  <div className="absolute z-30 mt-1 w-full bg-surface border border-border-strong rounded-card shadow-card overflow-hidden">
                    <div className="p-2 border-b border-border flex items-center gap-1.5 bg-bg-page">
                      <Search className="w-3.5 h-3.5 text-text-secondary shrink-0" />
                      <input
                        type="text"
                        value={skuSearch}
                        onChange={(e) => setSkuSearch(e.target.value)}
                        placeholder={labels.masterData.fields.searchSkuPlaceholder}
                        className="w-full text-xs bg-transparent text-text-primary focus:outline-none"
                        autoFocus
                      />
                    </div>
                    <ul className="max-h-48 overflow-y-auto divide-y divide-border">
                      {filteredSkuCatalogItems.length === 0 ? (
                        <li className="px-3 py-2 text-xs text-text-secondary">
                          No matching SKUs
                        </li>
                      ) : (
                        filteredSkuCatalogItems.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectProductChangeSku(item)}
                              className={`w-full px-3 py-2 text-left text-xs hover:bg-primary-50 flex items-center justify-between gap-2 cursor-pointer ${
                                sku === item.name
                                  ? 'bg-primary-50 text-primary-700 font-semibold'
                                  : 'text-text-primary'
                              }`}
                            >
                              <span className="truncate">{item.name}</span>
                              <span className="font-mono text-[10px] text-text-secondary shrink-0">
                                {item.id}
                              </span>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass}>{labels.masterData.fields.skuCode}</label>
                <input
                  type="text"
                  value={skuCode}
                  readOnly
                  className={`${inputClass} font-mono bg-bg-page text-text-secondary cursor-not-allowed`}
                  placeholder="—"
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>{labels.masterData.fields.changeType}</label>
              <select
                value={changeType}
                onChange={(e) =>
                  handleProductChangeTypeChange(e.target.value as ProductChangeType)
                }
                className={inputClass}
              >
                <option value="pack_size">{labels.masterData.changeTypes.pack_size}</option>
                <option value="flavour">{labels.masterData.changeTypes.flavour}</option>
                <option value="uom">{labels.masterData.changeTypes.uom}</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.currentChangeValue(
                    labels.masterData.changeTypes[changeType]
                  )}
                </label>
                <input
                  type="text"
                  value={currentValue}
                  readOnly
                  className={`${inputClass} bg-bg-page text-text-secondary cursor-not-allowed`}
                  placeholder="—"
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.newChangeValue(
                    labels.masterData.changeTypes[changeType]
                  )}
                </label>
                <select
                  value={newValue}
                  onChange={(e) => handleProductChangeNewValueChange(e.target.value)}
                  className={inputClass}
                  required
                >
                  <option value="">{labels.masterData.fields.selectNewOption}</option>
                  {Array.from(
                    new Set([
                      ...(currentValue ? [currentValue] : []),
                      ...PRODUCT_CHANGE_OPTIONS[changeType],
                    ])
                  ).map((opt) => (
                    <option
                      key={opt}
                      value={opt}
                      disabled={
                        Boolean(currentValue) &&
                        opt.trim().toLowerCase() === currentValue.trim().toLowerCase()
                      }
                    >
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass}>
                {labels.masterData.fields.description}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setIsDescriptionManual(true);
                }}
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

        {tab === 'customer_planning' && (
          <>
            <datalist id="master-data-customer-suggestions">
              {CUSTOMER_SUGGESTIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>

            <div>
              <label className={labelClass}>
                {labels.masterData.fields.customerAction}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['add_customer', 'move_apg'] as CustomerPlanningAction[]).map(
                  (act) => (
                    <button
                      key={act}
                      type="button"
                      onClick={() => setCustomerAction(act)}
                      className={`px-3 py-2 rounded-card text-xs font-semibold border transition-colors cursor-pointer ${
                        customerAction === act
                          ? 'bg-primary-700 text-white border-primary-700'
                          : 'bg-surface text-text-secondary border-border-strong hover:bg-bg-page'
                      }`}
                    >
                      {act === 'add_customer'
                        ? labels.masterData.actions.addCustomer
                        : labels.masterData.actions.moveApg}
                    </button>
                  )
                )}
              </div>
            </div>

            <div>
              <label className={labelClass}>{labels.masterData.fields.customer}</label>
              <input
                type="text"
                list="master-data-customer-suggestions"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className={inputClass}
                placeholder="e.g. Blinkit or DMart"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {customerAction === 'move_apg' && (
                <div>
                  <label className={labelClass}>
                    {labels.masterData.fields.fromApg}
                  </label>
                  <select
                    value={fromApg}
                    onChange={(e) => setFromApg(e.target.value)}
                    className={inputClass}
                  >
                    {MASTER_DATA_APG_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={customerAction === 'add_customer' ? 'sm:col-span-2' : ''}>
                <label className={labelClass}>{labels.masterData.fields.toApg}</label>
                <select
                  value={toApg}
                  onChange={(e) => setToApg(e.target.value)}
                  className={inputClass}
                >
                  {MASTER_DATA_APG_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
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
          </>
        )}

        {tab === 'uom' && (
          <>
            <div>
              <label className={labelClass}>{labels.masterData.fields.sku}</label>
              <input
                type="text"
                list="master-data-sku-suggestions"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className={inputClass}
                placeholder="Select or enter SKU"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.baseUom}
                </label>
                <select
                  value={baseUom}
                  onChange={(e) => setBaseUom(e.target.value)}
                  className={inputClass}
                >
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.unitsPerCase}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={unitsPerCase}
                  onChange={(e) => setUnitsPerCase(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.kgOrLPerUnit}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={kgOrLPerUnit}
                  onChange={(e) => setKgOrLPerUnit(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.newBaseUom}
                </label>
                <select
                  value={newBaseUom}
                  onChange={(e) => setNewBaseUom(e.target.value)}
                  className={inputClass}
                >
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.newUnitsPerCase}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={newUnitsPerCase}
                  onChange={(e) => setNewUnitsPerCase(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.newKgOrLPerUnit}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={newKgOrLPerUnit}
                  onChange={(e) => setNewKgOrLPerUnit(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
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

        {tab === 'list_price' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>{labels.masterData.fields.sku}</label>
                <input
                  type="text"
                  list="master-data-sku-suggestions"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className={inputClass}
                  placeholder="Select or enter SKU"
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.apgOptional}
                </label>
                <select
                  value={apg}
                  onChange={(e) => setApg(e.target.value)}
                  className={inputClass}
                >
                  <option value="">{labels.masterData.fields.allApgs}</option>
                  {MASTER_DATA_APG_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.currentPricePerCase}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={currentPricePerCase}
                  onChange={(e) => setCurrentPricePerCase(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.newPricePerCase}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={newPricePerCase}
                  onChange={(e) => setNewPricePerCase(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {labels.masterData.fields.pctChange}
                </label>
                <div
                  className={`px-3 py-2 text-xs font-semibold rounded-card border ${
                    Math.abs(calculatedPctChange) > 10
                      ? 'bg-warning-bg text-warning border-warning/30'
                      : 'bg-bg-page text-text-primary border-border'
                  }`}
                >
                  {calculatedPctChange > 0 ? '+' : ''}
                  {calculatedPctChange}%
                </div>
              </div>
            </div>

            {Math.abs(calculatedPctChange) > 10 && (
              <div className="flex items-start gap-2 p-2.5 rounded-card bg-warning-bg border border-warning/30 text-warning text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{labels.masterData.drawer.priceChangeWarning(calculatedPctChange)}</span>
              </div>
            )}

            <div>
              <label className={labelClass}>
                {labels.masterData.fields.validFrom}
              </label>
              <input
                type="date"
                value={validFrom}
                min={MASTER_DATA_MIN_DATE}
                max={MASTER_DATA_MAX_DATE}
                onChange={(e) => setValidFrom(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </>
        )}

        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
          {canDelete && editingRecord ? (
            confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-negative">
                  {labels.masterData.drawer.deleteConfirmPrompt}
                </span>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={async () => {
                    await onDelete(editingRecord.id);
                    setConfirmDelete(false);
                    onClose();
                  }}
                  className="px-2.5 py-1 rounded-card border border-negative/40 text-negative bg-negative-bg text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  {labels.masterData.actions.confirmDelete}
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1 rounded-card border border-border-strong bg-surface text-text-secondary text-xs font-medium hover:bg-bg-page cursor-pointer"
                >
                  {labels.masterData.actions.cancel}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setConfirmDelete(true)}
                className="px-3 py-1.5 rounded-card border border-negative/30 text-negative bg-negative-bg text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {labels.masterData.actions.delete}
              </button>
            )
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 flex-wrap">
            {editingRecord && onDuplicate && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => onDuplicate(editingRecord)}
                className="px-3 py-1.5 rounded-card border border-border-strong bg-surface text-text-secondary hover:text-primary-700 hover:border-primary-300 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                {labels.masterData.actions.duplicate}
              </button>
            )}
            {isReadOnly ? (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-card border border-border-strong bg-surface text-text-secondary text-xs font-medium hover:bg-bg-page cursor-pointer"
              >
                {labels.masterData.actions.close}
              </button>
            ) : (
              <>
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
              </>
            )}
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
