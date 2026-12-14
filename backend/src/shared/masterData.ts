export type MasterDataTabId =
  | 'new_products'
  | 'transitions'
  | 'product_changes'
  | 'end_of_life'
  | 'customer_planning'
  | 'uom'
  | 'list_price';

export type MasterDataStatus = 'Draft' | 'Submitted' | 'Approved' | 'Applied';

export type ProductChangeType = 'pack_size' | 'flavour' | 'uom';

export type CustomerPlanningAction = 'add_customer' | 'move_apg';

export const MASTER_DATA_APG_OPTIONS = [
  'Modern trade',
  'General trade',
  'E-commerce',
  'Quick commerce',
] as const;

export const MASTER_DATA_STATUS_ORDER: MasterDataStatus[] = [
  'Draft',
  'Submitted',
  'Approved',
  'Applied',
];

export const MASTER_DATA_MIN_MONTH = '2025-01';
export const MASTER_DATA_MAX_MONTH = '2027-12';
export const MASTER_DATA_MIN_DATE = '2025-01-01';
export const MASTER_DATA_MAX_DATE = '2027-12-31';

export interface MasterDataHistoryEntry {
  id: string;
  action: string;
  status: MasterDataStatus;
  userName: string;
  timestamp: string;
  note?: string;
}

interface MasterDataBaseRecord {
  id: string;
  tab: MasterDataTabId;
  status: MasterDataStatus;
  history: MasterDataHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface NewProductRecord extends MasterDataBaseRecord {
  tab: 'new_products';
  dummyCode: string;
  name: string;
  category: string;
  sopGroup: string;
  brand: string;
  likeItemSku: string;
  launchDate: string;
  upliftPct: number;
}

export interface TransitionLaunchRecord extends MasterDataBaseRecord {
  tab: 'transitions';
  oldSkuOrDummyCode: string;
  newSku: string;
  effectiveDate: string;
  historyTransferPct: number;
  notes?: string;
}

export interface ProductChangeRecord extends MasterDataBaseRecord {
  tab: 'product_changes';
  changeType: ProductChangeType;
  sku: string;
  skuCode: string;
  currentValue: string;
  newValue: string;
  description: string;
  effectiveDate: string;
}

export interface EndOfLifeRecord extends MasterDataBaseRecord {
  tab: 'end_of_life';
  sku: string;
  lastSaleMonth: string;
  replacementSku?: string;
  reason: string;
}

export interface CustomerPlanningRecord extends MasterDataBaseRecord {
  tab: 'customer_planning';
  actionType: CustomerPlanningAction;
  customer: string;
  fromApg?: string;
  toApg: string;
  effectiveDate: string;
  historyTransferPct: number;
}

export interface UomRecord extends MasterDataBaseRecord {
  tab: 'uom';
  sku: string;
  baseUom: string;
  unitsPerCase: number;
  kgOrLPerUnit: number;
  newBaseUom: string;
  newUnitsPerCase: number;
  newKgOrLPerUnit: number;
  effectiveDate: string;
}

export interface ListPriceRecord extends MasterDataBaseRecord {
  tab: 'list_price';
  sku: string;
  apg?: string;
  currentPricePerCase: number;
  newPricePerCase: number;
  pctChange: number;
  validFrom: string;
}

export type MasterDataRecord =
  | NewProductRecord
  | TransitionLaunchRecord
  | ProductChangeRecord
  | EndOfLifeRecord
  | CustomerPlanningRecord
  | UomRecord
  | ListPriceRecord;

export type MasterDataCreateInput =
  | Omit<NewProductRecord, 'id' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'>
  | Omit<TransitionLaunchRecord, 'id' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'>
  | Omit<ProductChangeRecord, 'id' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'>
  | Omit<EndOfLifeRecord, 'id' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'>
  | Omit<CustomerPlanningRecord, 'id' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'>
  | Omit<UomRecord, 'id' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'>
  | Omit<ListPriceRecord, 'id' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy' | 'pctChange'> & {
      pctChange?: number;
    };

export type MasterDataUpdateInput = Partial<
  Omit<NewProductRecord, 'id' | 'tab' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'> &
    Omit<TransitionLaunchRecord, 'id' | 'tab' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'> &
    Omit<ProductChangeRecord, 'id' | 'tab' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'> &
    Omit<EndOfLifeRecord, 'id' | 'tab' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'> &
    Omit<CustomerPlanningRecord, 'id' | 'tab' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'> &
    Omit<UomRecord, 'id' | 'tab' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'> &
    Omit<ListPriceRecord, 'id' | 'tab' | 'status' | 'history' | 'createdAt' | 'updatedAt' | 'createdBy'>
>;

export function calculatePriceChangePct(currentPrice: number, newPrice: number): number {
  if (!currentPrice || currentPrice <= 0 || Number.isNaN(currentPrice) || Number.isNaN(newPrice)) {
    return 0;
  }
  return Math.round(((newPrice - currentPrice) / currentPrice) * 10000) / 100;
}

export interface MasterDataValidationResult {
  valid: boolean;
  errors: string[];
}

export function getNextMasterDataStatus(current: MasterDataStatus): MasterDataStatus | null {
  const idx = MASTER_DATA_STATUS_ORDER.indexOf(current);
  if (idx === -1 || idx >= MASTER_DATA_STATUS_ORDER.length - 1) return null;
  return MASTER_DATA_STATUS_ORDER[idx + 1];
}

export function canEditMasterDataRecord(record: Pick<MasterDataRecord, 'status'>): boolean {
  return record.status === 'Draft';
}

export function canDeleteMasterDataRecord(record: Pick<MasterDataRecord, 'status'>): boolean {
  return record.status === 'Draft';
}

export function canSendBackToDraft(record: Pick<MasterDataRecord, 'status'>): boolean {
  return record.status === 'Submitted' || record.status === 'Approved';
}

export function generateNextDummyCode(records: MasterDataRecord[]): string {
  const existing = new Set(
    records
      .filter((r): r is NewProductRecord => r.tab === 'new_products')
      .map((r) => r.dummyCode.trim().toUpperCase())
  );
  let seq = existing.size + 1;
  let candidate = `NPD-2026-${String(seq).padStart(3, '0')}`;
  while (existing.has(candidate)) {
    seq += 1;
    candidate = `NPD-2026-${String(seq).padStart(3, '0')}`;
  }
  return candidate;
}

export function isDateInAllowedRange(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return false;
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    const [y, m] = trimmed.split('-').map(Number);
    if (m < 1 || m > 12) return false;
    return trimmed >= MASTER_DATA_MIN_MONTH && trimmed <= MASTER_DATA_MAX_MONTH;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d
    ) {
      return false;
    }
    return trimmed >= MASTER_DATA_MIN_DATE && trimmed <= MASTER_DATA_MAX_DATE;
  }
  return false;
}

function normalizeCode(code: string | undefined): string {
  return (code || '').trim().toUpperCase();
}

function getEffectiveMonth(record: Pick<MasterDataRecord, 'tab'> & Record<string, any>): string {
  if (record.tab === 'new_products') return (record.launchDate || '').slice(0, 7);
  if (record.tab === 'transitions') return (record.effectiveDate || '').slice(0, 7);
  if (record.tab === 'product_changes') return (record.effectiveDate || '').slice(0, 7);
  if (record.tab === 'end_of_life') return (record.lastSaleMonth || '').slice(0, 7);
  return '';
}

function getAffectedSkus(record: Pick<MasterDataRecord, 'tab'> & Record<string, any>): string[] {
  if (record.tab === 'new_products') {
    return [normalizeCode(record.dummyCode)].filter(Boolean);
  }
  if (record.tab === 'transitions') {
    return [normalizeCode(record.oldSkuOrDummyCode), normalizeCode(record.newSku)].filter(Boolean);
  }
  if (record.tab === 'product_changes') {
    return [normalizeCode(record.skuCode || record.sku)].filter(Boolean);
  }
  if (record.tab === 'end_of_life') {
    return [normalizeCode(record.sku)].filter(Boolean);
  }
  return [];
}

function getCreatedCode(record: Pick<MasterDataRecord, 'tab'> & Record<string, any>): string {
  if (record.tab === 'new_products') return normalizeCode(record.dummyCode);
  if (record.tab === 'transitions') return normalizeCode(record.newSku);
  return '';
}

export function validateMasterDataRecord(
  candidate: MasterDataCreateInput,
  existingRecords: MasterDataRecord[],
  excludeId?: string
): MasterDataValidationResult {
  const errors: string[] = [];
  const others = existingRecords.filter((r) => r.id !== excludeId);

  if (candidate.tab === 'new_products') {
    if (!candidate.dummyCode?.trim()) errors.push('Dummy SKU code is required.');
    if (!candidate.name?.trim()) errors.push('Product name is required.');
    if (!candidate.likeItemSku?.trim()) errors.push('Like-item SKU is required.');
    if (!candidate.launchDate?.trim()) {
      errors.push('Launch date is required.');
    } else if (!isDateInAllowedRange(candidate.launchDate)) {
      errors.push('Launch date must be between Jan 2025 and Dec 2027.');
    }
  } else if (candidate.tab === 'transitions') {
    if (!candidate.oldSkuOrDummyCode?.trim()) errors.push('Old SKU or dummy code is required.');
    if (!candidate.newSku?.trim()) errors.push('New SKU code is required.');
    if (
      candidate.oldSkuOrDummyCode?.trim() &&
      candidate.newSku?.trim() &&
      normalizeCode(candidate.oldSkuOrDummyCode) === normalizeCode(candidate.newSku)
    ) {
      errors.push('Old SKU / dummy code and New SKU must be different.');
    }
    if (!candidate.effectiveDate?.trim()) {
      errors.push('Effective date is required.');
    } else if (!isDateInAllowedRange(candidate.effectiveDate)) {
      errors.push('Effective date must be between Jan 2025 and Dec 2027.');
    }
    const pct = Number(candidate.historyTransferPct);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      errors.push('History transfer % must be between 0 and 100.');
    }
  } else if (candidate.tab === 'product_changes') {
    if (!candidate.changeType) errors.push('Change type is required.');
    if (!candidate.sku?.trim()) errors.push('SKU is required.');
    if (!candidate.skuCode?.trim()) errors.push('SKU code is required.');
    if (!candidate.currentValue?.trim()) errors.push('Current value is required.');
    if (!candidate.newValue?.trim()) errors.push('New value is required.');
    if (
      candidate.currentValue?.trim() &&
      candidate.newValue?.trim() &&
      candidate.currentValue.trim().toLowerCase() === candidate.newValue.trim().toLowerCase()
    ) {
      errors.push('New value must differ from the current value.');
    }
    if (!candidate.description?.trim()) errors.push('Description is required.');
    if (!candidate.effectiveDate?.trim()) {
      errors.push('Effective date is required.');
    } else if (!isDateInAllowedRange(candidate.effectiveDate)) {
      errors.push('Effective date must be between Jan 2025 and Dec 2027.');
    }
  } else if (candidate.tab === 'end_of_life') {
    if (!candidate.sku?.trim()) errors.push('SKU is required.');
    if (!candidate.lastSaleMonth?.trim()) {
      errors.push('Last sale month is required.');
    } else if (!isDateInAllowedRange(candidate.lastSaleMonth)) {
      errors.push('Last sale month must be between Jan 2025 and Dec 2027.');
    }
    if (
      candidate.replacementSku?.trim() &&
      normalizeCode(candidate.replacementSku) === normalizeCode(candidate.sku)
    ) {
      errors.push('Replacement SKU must differ from the retiring SKU.');
    }
    if (!candidate.reason?.trim()) errors.push('Reason is required.');
  } else if (candidate.tab === 'customer_planning') {
    if (!candidate.customer?.trim()) errors.push('Customer is required.');
    if (!candidate.toApg?.trim()) errors.push('To APG is required.');
    if (candidate.actionType === 'move_apg') {
      if (!candidate.fromApg?.trim()) errors.push('From APG is required when moving a customer.');
      if (
        candidate.fromApg?.trim() &&
        candidate.toApg?.trim() &&
        candidate.fromApg.trim().toLowerCase() === candidate.toApg.trim().toLowerCase()
      ) {
        errors.push('From APG and To APG must be different.');
      }
    }
    if (!candidate.effectiveDate?.trim()) {
      errors.push('Effective date is required.');
    } else if (!isDateInAllowedRange(candidate.effectiveDate)) {
      errors.push('Effective date must be between Jan 2025 and Dec 2027.');
    } else if (candidate.customer?.trim()) {
      const custNorm = candidate.customer.trim().toLowerCase();
      const overlap = others.find(
        (r) =>
          r.tab === 'customer_planning' &&
          r.customer.trim().toLowerCase() === custNorm &&
          r.effectiveDate === candidate.effectiveDate
      );
      if (overlap) {
        errors.push(
          `Customer "${candidate.customer.trim()}" already has a planning change on ${candidate.effectiveDate}.`
        );
      }
    }
    const pct = Number(candidate.historyTransferPct);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      errors.push('History transfer % must be between 0 and 100.');
    }
  } else if (candidate.tab === 'uom') {
    if (!candidate.sku?.trim()) errors.push('SKU is required.');
    if (!candidate.baseUom?.trim()) errors.push('Current base UoM is required.');
    if (!candidate.newBaseUom?.trim()) errors.push('New base UoM is required.');
    const uomNums = [
      { val: Number(candidate.unitsPerCase), label: 'Current units per case' },
      { val: Number(candidate.kgOrLPerUnit), label: 'Current kg/L per unit' },
      { val: Number(candidate.newUnitsPerCase), label: 'New units per case' },
      { val: Number(candidate.newKgOrLPerUnit), label: 'New kg/L per unit' },
    ];
    for (const item of uomNums) {
      if (Number.isNaN(item.val) || item.val <= 0) {
        errors.push(`${item.label} must be greater than 0.`);
      }
    }
    if (!candidate.effectiveDate?.trim()) {
      errors.push('Effective date is required.');
    } else if (!isDateInAllowedRange(candidate.effectiveDate)) {
      errors.push('Effective date must be between Jan 2025 and Dec 2027.');
    } else if (candidate.sku?.trim()) {
      const skuNorm = normalizeCode(candidate.sku);
      const overlap = others.find(
        (r) =>
          r.tab === 'uom' &&
          normalizeCode(r.sku) === skuNorm &&
          r.effectiveDate === candidate.effectiveDate
      );
      if (overlap) {
        errors.push(
          `Overlapping UoM change for SKU "${skuNorm}" on ${candidate.effectiveDate}.`
        );
      }
    }
  } else if (candidate.tab === 'list_price') {
    if (!candidate.sku?.trim()) errors.push('SKU is required.');
    const curr = Number(candidate.currentPricePerCase);
    const next = Number(candidate.newPricePerCase);
    if (Number.isNaN(curr) || curr <= 0) {
      errors.push('Current ₹ per case must be greater than 0.');
    }
    if (Number.isNaN(next) || next <= 0) {
      errors.push('New ₹ per case must be greater than 0.');
    }
    if (!candidate.validFrom?.trim()) {
      errors.push('Valid from date is required.');
    } else if (!isDateInAllowedRange(candidate.validFrom)) {
      errors.push('Valid from date must be between Jan 2025 and Dec 2027.');
    } else if (candidate.sku?.trim()) {
      const skuNorm = normalizeCode(candidate.sku);
      const candApg = (candidate.apg || '').trim().toLowerCase();
      const overlap = others.find((r) => {
        if (r.tab !== 'list_price') return false;
        if (normalizeCode(r.sku) !== skuNorm) return false;
        if (r.validFrom !== candidate.validFrom) return false;
        const otherApg = (r.apg || '').trim().toLowerCase();
        return !candApg || !otherApg || candApg === otherApg;
      });
      if (overlap) {
        errors.push(
          `Overlapping list price date for SKU "${skuNorm}" (${candidate.apg || 'All APGs'}) on ${candidate.validFrom}.`
        );
      }
    }
  }

  // Duplicate SKU code checks
  const createdCode = getCreatedCode(candidate);
  if (createdCode) {
    const dup = others.find((r) => getCreatedCode(r) === createdCode);
    if (dup) {
      errors.push(`Duplicate SKU code "${createdCode}" already exists in master data changes.`);
    }
  }
  if (candidate.tab === 'end_of_life' && candidate.sku?.trim()) {
    const eolSku = normalizeCode(candidate.sku);
    const dupEol = others.find(
      (r) => r.tab === 'end_of_life' && normalizeCode(r.sku) === eolSku
    );
    if (dupEol) {
      errors.push(`End of life record for SKU "${eolSku}" already exists.`);
    }
  }

  // Overlapping changes on one SKU
  const candidateMonth = getEffectiveMonth(candidate);
  const candidateSkus = getAffectedSkus(candidate);
  if (candidateMonth && candidateSkus.length > 0) {
    for (const other of others) {
      const otherMonth = getEffectiveMonth(other);
      const otherSkus = getAffectedSkus(other);
      const sharedSku = candidateSkus.find((s) => otherSkus.includes(s));
      if (!sharedSku) continue;

      if (otherMonth && otherMonth === candidateMonth) {
        errors.push(
          `Overlapping change on SKU "${sharedSku}" in ${candidateMonth}.`
        );
        break;
      }

      if (
        other.tab === 'end_of_life' &&
        normalizeCode(other.sku) === sharedSku &&
        candidateMonth > otherMonth
      ) {
        errors.push(
          `SKU "${sharedSku}" is scheduled for End of life in ${otherMonth}; cannot schedule a change in ${candidateMonth}.`
        );
        break;
      }

      if (
        candidate.tab === 'end_of_life' &&
        normalizeCode(candidate.sku) === sharedSku &&
        otherMonth > candidateMonth
      ) {
        errors.push(
          `SKU "${sharedSku}" has a planned change in ${otherMonth}; End of life cannot precede it (${candidateMonth}).`
        );
        break;
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function createMasterDataRecord(
  records: MasterDataRecord[],
  input: MasterDataCreateInput,
  userName: string
): { record: MasterDataRecord; records: MasterDataRecord[] } {
  const validation = validateMasterDataRecord(input, records);
  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  const now = new Date().toISOString();
  const base: MasterDataBaseRecord = {
    id: `md-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tab: input.tab,
    status: 'Draft',
    createdAt: now,
    updatedAt: now,
    createdBy: userName,
    history: [
      {
        id: `hist-${Date.now()}`,
        action: 'Created',
        status: 'Draft',
        userName,
        timestamp: now,
      },
    ],
  };

  let record: MasterDataRecord;
  if (input.tab === 'new_products') {
    record = {
      ...base,
      tab: 'new_products',
      dummyCode: input.dummyCode.trim(),
      name: input.name.trim(),
      category: input.category,
      sopGroup: input.sopGroup,
      brand: input.brand,
      likeItemSku: input.likeItemSku.trim(),
      launchDate: input.launchDate,
      upliftPct: Number(input.upliftPct) || 0,
    };
  } else if (input.tab === 'transitions') {
    record = {
      ...base,
      tab: 'transitions',
      oldSkuOrDummyCode: input.oldSkuOrDummyCode.trim(),
      newSku: input.newSku.trim(),
      effectiveDate: input.effectiveDate,
      historyTransferPct:
        input.historyTransferPct === undefined ? 100 : Number(input.historyTransferPct),
      notes: input.notes?.trim() || undefined,
    };
  } else if (input.tab === 'product_changes') {
    record = {
      ...base,
      tab: 'product_changes',
      changeType: input.changeType,
      sku: input.sku.trim(),
      skuCode: input.skuCode.trim(),
      currentValue: input.currentValue.trim(),
      newValue: input.newValue.trim(),
      description: input.description.trim(),
      effectiveDate: input.effectiveDate,
    };
  } else if (input.tab === 'end_of_life') {
    record = {
      ...base,
      tab: 'end_of_life',
      sku: input.sku.trim(),
      lastSaleMonth: input.lastSaleMonth,
      replacementSku: input.replacementSku?.trim() || undefined,
      reason: input.reason.trim(),
    };
  } else if (input.tab === 'customer_planning') {
    record = {
      ...base,
      tab: 'customer_planning',
      actionType: input.actionType,
      customer: input.customer.trim(),
      fromApg: input.actionType === 'move_apg' ? input.fromApg?.trim() : undefined,
      toApg: input.toApg.trim(),
      effectiveDate: input.effectiveDate,
      historyTransferPct:
        input.historyTransferPct === undefined ? 100 : Number(input.historyTransferPct),
    };
  } else if (input.tab === 'uom') {
    record = {
      ...base,
      tab: 'uom',
      sku: input.sku.trim(),
      baseUom: input.baseUom.trim(),
      unitsPerCase: Number(input.unitsPerCase),
      kgOrLPerUnit: Number(input.kgOrLPerUnit),
      newBaseUom: input.newBaseUom.trim(),
      newUnitsPerCase: Number(input.newUnitsPerCase),
      newKgOrLPerUnit: Number(input.newKgOrLPerUnit),
      effectiveDate: input.effectiveDate,
    };
  } else {
    const curr = Number(input.currentPricePerCase);
    const next = Number(input.newPricePerCase);
    record = {
      ...base,
      tab: 'list_price',
      sku: input.sku.trim(),
      apg: input.apg?.trim() || undefined,
      currentPricePerCase: curr,
      newPricePerCase: next,
      pctChange: calculatePriceChangePct(curr, next),
      validFrom: input.validFrom,
    };
  }

  return { record, records: [record, ...records] };
}

export function updateMasterDataRecord(
  records: MasterDataRecord[],
  id: string,
  patch: MasterDataUpdateInput,
  userName: string
): { record: MasterDataRecord; records: MasterDataRecord[] } {
  const existing = records.find((r) => r.id === id);
  if (!existing) {
    throw new Error('Master data record not found.');
  }
  if (!canEditMasterDataRecord(existing)) {
    throw new Error(`Cannot edit record in "${existing.status}" status. Only Draft records can be edited.`);
  }

  const merged = { ...existing, ...patch, tab: existing.tab } as MasterDataCreateInput;
  const validation = validateMasterDataRecord(merged, records, id);
  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  const now = new Date().toISOString();
  const extraPatch: Record<string, any> = {};
  if (existing.tab === 'list_price') {
    const curr = Number((merged as any).currentPricePerCase);
    const next = Number((merged as any).newPricePerCase);
    extraPatch.pctChange = calculatePriceChangePct(curr, next);
  } else if (existing.tab === 'customer_planning' && (merged as any).actionType === 'add_customer') {
    extraPatch.fromApg = undefined;
  }

  const updated: MasterDataRecord = {
    ...existing,
    ...patch,
    ...extraPatch,
    id: existing.id,
    tab: existing.tab,
    updatedAt: now,
    history: [
      ...existing.history,
      {
        id: `hist-${Date.now()}`,
        action: 'Updated',
        status: existing.status,
        userName,
        timestamp: now,
      },
    ],
  } as MasterDataRecord;

  return {
    record: updated,
    records: records.map((r) => (r.id === id ? updated : r)),
  };
}

export function advanceMasterDataRecordStatus(
  records: MasterDataRecord[],
  id: string,
  userName: string,
  note?: string
): { record: MasterDataRecord; records: MasterDataRecord[] } {
  const existing = records.find((r) => r.id === id);
  if (!existing) {
    throw new Error('Master data record not found.');
  }

  const nextStatus = getNextMasterDataStatus(existing.status);
  if (!nextStatus) {
    throw new Error(`Record is already in final status "${existing.status}".`);
  }

  const now = new Date().toISOString();
  const updated: MasterDataRecord = {
    ...existing,
    status: nextStatus,
    updatedAt: now,
    history: [
      ...existing.history,
      {
        id: `hist-${Date.now()}`,
        action: `Moved to ${nextStatus}`,
        status: nextStatus,
        userName,
        timestamp: now,
        note: note?.trim() || undefined,
      },
    ],
  };

  return {
    record: updated,
    records: records.map((r) => (r.id === id ? updated : r)),
  };
}

export function sendBackToDraftMasterDataRecord(
  records: MasterDataRecord[],
  id: string,
  userName: string,
  note?: string
): { record: MasterDataRecord; records: MasterDataRecord[] } {
  const existing = records.find((r) => r.id === id);
  if (!existing) {
    throw new Error('Master data record not found.');
  }
  if (!canSendBackToDraft(existing)) {
    throw new Error(
      `Cannot send record in "${existing.status}" status back to Draft. Only Submitted or Approved records can be sent back.`
    );
  }

  const now = new Date().toISOString();
  const updated: MasterDataRecord = {
    ...existing,
    status: 'Draft',
    updatedAt: now,
    history: [
      ...existing.history,
      {
        id: `hist-${Date.now()}`,
        action: 'Sent back to Draft',
        status: 'Draft',
        userName,
        timestamp: now,
        note: note?.trim() || undefined,
      },
    ],
  };

  return {
    record: updated,
    records: records.map((r) => (r.id === id ? updated : r)),
  };
}

export function deleteMasterDataRecord(
  records: MasterDataRecord[],
  id: string
): MasterDataRecord[] {
  const existing = records.find((r) => r.id === id);
  if (existing && !canDeleteMasterDataRecord(existing)) {
    throw new Error(
      `Cannot delete record in "${existing.status}" status. Only Draft records can be deleted.`
    );
  }
  return records.filter((r) => r.id !== id);
}

export function getInitialMasterDataSeed(): MasterDataRecord[] {
  return [
    {
      id: 'md-seed-npd-1',
      tab: 'new_products',
      dummyCode: 'NPD-2026-001',
      name: 'Dove Scalp Detox Serum 150ml',
      category: 'Personal Care',
      sopGroup: 'Hair Care',
      brand: 'Dove',
      likeItemSku: 'Dove Nourishing Shampoo',
      launchDate: '2026-03-01',
      upliftPct: 12,
      status: 'Approved',
      createdAt: '2026-11-10T09:15:00.000Z',
      updatedAt: '2026-11-14T14:20:00.000Z',
      createdBy: 'Nishtha Agarwal',
      history: [
        {
          id: 'h-1',
          action: 'Created',
          status: 'Draft',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-10T09:15:00.000Z',
        },
        {
          id: 'h-2',
          action: 'Moved to Submitted',
          status: 'Submitted',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-12T11:00:00.000Z',
        },
        {
          id: 'h-3',
          action: 'Moved to Approved',
          status: 'Approved',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-14T14:20:00.000Z',
        },
      ],
    },
    {
      id: 'md-seed-tr-1',
      tab: 'transitions',
      oldSkuOrDummyCode: 'NPD-2026-002',
      newSku: 'SKU-DOVE-450ML-R2',
      effectiveDate: '2026-06-01',
      historyTransferPct: 100,
      notes: 'Dummy NPD code transition to SAP material code',
      status: 'Submitted',
      createdAt: '2026-11-15T10:30:00.000Z',
      updatedAt: '2026-11-16T08:45:00.000Z',
      createdBy: 'Nishtha Agarwal',
      history: [
        {
          id: 'h-4',
          action: 'Created',
          status: 'Draft',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-15T10:30:00.000Z',
        },
        {
          id: 'h-5',
          action: 'Moved to Submitted',
          status: 'Submitted',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-16T08:45:00.000Z',
        },
      ],
    },
    {
      id: 'md-seed-pc-1',
      tab: 'product_changes',
      changeType: 'pack_size',
      sku: 'Dove Nourishing Shampoo 200ml',
      skuCode: 'fu_dove_sh_200',
      currentValue: '200ml',
      newValue: '180ml',
      description: 'Dove Nourishing Shampoo 200ml — Pack size change from 200ml to 180ml',
      effectiveDate: '2026-08-01',
      status: 'Draft',
      createdAt: '2026-11-16T11:00:00.000Z',
      updatedAt: '2026-11-16T11:00:00.000Z',
      createdBy: 'Nishtha Agarwal',
      history: [
        {
          id: 'h-6',
          action: 'Created',
          status: 'Draft',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-16T11:00:00.000Z',
        },
      ],
    },
    {
      id: 'md-seed-eol-1',
      tab: 'end_of_life',
      sku: 'SKU-KNORR-SOUP-LEGACY',
      lastSaleMonth: '2026-12',
      replacementSku: 'SKU-KNORR-SOUP-V2',
      reason: 'Formula & packaging consolidation',
      status: 'Draft',
      createdAt: '2026-11-17T09:00:00.000Z',
      updatedAt: '2026-11-17T09:00:00.000Z',
      createdBy: 'Nishtha Agarwal',
      history: [
        {
          id: 'h-7',
          action: 'Created',
          status: 'Draft',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-17T09:00:00.000Z',
        },
      ],
    },
    {
      id: 'md-seed-cust-1',
      tab: 'customer_planning',
      actionType: 'move_apg',
      customer: 'Blinkit',
      fromApg: 'E-commerce',
      toApg: 'Quick commerce',
      effectiveDate: '2026-04-01',
      historyTransferPct: 100,
      status: 'Submitted',
      createdAt: '2026-11-18T09:00:00.000Z',
      updatedAt: '2026-11-18T10:15:00.000Z',
      createdBy: 'Nishtha Agarwal',
      history: [
        {
          id: 'h-8',
          action: 'Created',
          status: 'Draft',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-18T09:00:00.000Z',
        },
        {
          id: 'h-9',
          action: 'Moved to Submitted',
          status: 'Submitted',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-18T10:15:00.000Z',
        },
      ],
    },
    {
      id: 'md-seed-uom-1',
      tab: 'uom',
      sku: 'Dove Nourishing Shampoo',
      baseUom: 'Units',
      unitsPerCase: 12,
      kgOrLPerUnit: 0.25,
      newBaseUom: 'Units',
      newUnitsPerCase: 16,
      newKgOrLPerUnit: 0.25,
      effectiveDate: '2026-05-01',
      status: 'Draft',
      createdAt: '2026-11-19T09:00:00.000Z',
      updatedAt: '2026-11-19T09:00:00.000Z',
      createdBy: 'Nishtha Agarwal',
      history: [
        {
          id: 'h-10',
          action: 'Created',
          status: 'Draft',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-19T09:00:00.000Z',
        },
      ],
    },
    {
      id: 'md-seed-lp-1',
      tab: 'list_price',
      sku: 'Surf Excel Matic Liquid 1L',
      apg: 'Modern trade',
      currentPricePerCase: 2400,
      newPricePerCase: 2592,
      pctChange: 8,
      validFrom: '2026-06-01',
      status: 'Approved',
      createdAt: '2026-11-20T09:00:00.000Z',
      updatedAt: '2026-11-21T11:30:00.000Z',
      createdBy: 'Nishtha Agarwal',
      history: [
        {
          id: 'h-11',
          action: 'Created',
          status: 'Draft',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-20T09:00:00.000Z',
        },
        {
          id: 'h-12',
          action: 'Moved to Submitted',
          status: 'Submitted',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-20T14:00:00.000Z',
        },
        {
          id: 'h-13',
          action: 'Moved to Approved',
          status: 'Approved',
          userName: 'Nishtha Agarwal',
          timestamp: '2026-11-21T11:30:00.000Z',
        },
      ],
    },
  ];
}
