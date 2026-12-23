import {
  BulkErrorRow,
  BulkValidationRowInput,
  ComboPackBulkInput,
  CustomerPlanningAction,
  MASTER_DATA_APG_OPTIONS,
  MASTER_DATA_CUSTOMER_ACTIONS,
  MASTER_DATA_PRODUCT_CHANGE_TYPES,
  MASTER_DATA_STATUS_ORDER,
  MASTER_DATA_UOM_OPTIONS,
  MasterDataCreateInput,
  MasterDataTabId,
  ProductChangeType,
} from '@shared/masterData';
import { labels } from '../constants/labels';

export type MasterDataBulkTabId = MasterDataTabId | 'packs';

interface DropdownSpec {
  colIndex: number;
  options: readonly string[];
}

export interface BulkTemplateSchema {
  headers: string[];
  sampleRow: Array<string | number>;
  dropdowns: DropdownSpec[];
  instructions: Array<[string, string]>;
}

const DATE_RULE = 'Required date between Jan 2025 and Dec 2027 (YYYY-MM-DD).';
const MONTH_RULE = 'Required month between Jan 2025 and Dec 2027 (YYYY-MM).';
const STATUS_RULE = 'Optional. Bulk upload always creates Draft records (must be Draft or blank).';

export const BULK_TEMPLATE_SCHEMAS: Record<MasterDataBulkTabId, BulkTemplateSchema> = {
  new_products: {
    headers: [
      'Dummy code',
      'Product name',
      'Category',
      'S&OP Group',
      'Brand',
      'Like-item SKU',
      'Launch date (YYYY-MM-DD)',
      'Uplift %',
      'Status',
    ],
    sampleRow: [
      'NPD-2026-099',
      'Dove Biotin Shampoo 340ml',
      'Personal Care',
      'Hair Care',
      'Dove',
      'Dove Nourishing Shampoo 340ml',
      '2026-06-01',
      10,
      'Draft',
    ],
    dropdowns: [{ colIndex: 8, options: MASTER_DATA_STATUS_ORDER }],
    instructions: [
      ['Dummy code', 'Required unique code for the new product (e.g. NPD-2026-099).'],
      ['Product name', 'Required product name.'],
      ['Category / S&OP Group / Brand', 'Required product hierarchy values.'],
      ['Like-item SKU', 'Required existing SKU name or code from the product catalog.'],
      ['Launch date (YYYY-MM-DD)', DATE_RULE],
      ['Uplift %', 'Numeric uplift percentage (default 0).'],
      ['Status', STATUS_RULE],
    ],
  },
  transitions: {
    headers: [
      'Old SKU / Dummy code',
      'New SKU',
      'Effective date (YYYY-MM-DD)',
      'History transfer %',
      'Notes',
      'Status',
    ],
    sampleRow: [
      'Dove Nourishing Shampoo 200ml',
      'SKU-DOVE-200ML-V2',
      '2026-07-01',
      100,
      'Pack refresh',
      'Draft',
    ],
    dropdowns: [{ colIndex: 5, options: MASTER_DATA_STATUS_ORDER }],
    instructions: [
      ['Old SKU / Dummy code', 'Required existing SKU or dummy code.'],
      ['New SKU', 'Required unique new SKU code (must differ from Old SKU).'],
      ['Effective date (YYYY-MM-DD)', DATE_RULE],
      ['History transfer %', 'Number between 0 and 100.'],
      ['Notes', 'Optional notes.'],
      ['Status', STATUS_RULE],
    ],
  },
  product_changes: {
    headers: [
      'Change type',
      'SKU',
      'SKU code',
      'Current value',
      'New value',
      'Description',
      'Effective date (YYYY-MM-DD)',
      'Status',
    ],
    sampleRow: [
      'pack_size',
      'Dove Nourishing Shampoo 200ml',
      'FU_DOVE_SH_200',
      '200ml',
      '220ml',
      'Upsize 200ml to 220ml',
      '2026-08-01',
      'Draft',
    ],
    dropdowns: [
      { colIndex: 0, options: MASTER_DATA_PRODUCT_CHANGE_TYPES },
      { colIndex: 7, options: MASTER_DATA_STATUS_ORDER },
    ],
    instructions: [
      ['Change type', `Required: ${MASTER_DATA_PRODUCT_CHANGE_TYPES.join(', ')}.`],
      ['SKU', 'Required existing SKU name from the product catalog.'],
      ['SKU code', 'Required SKU code (e.g. FU_DOVE_SH_200).'],
      ['Current value / New value', 'Both required and must differ.'],
      ['Description', 'Required change description.'],
      ['Effective date (YYYY-MM-DD)', DATE_RULE],
      ['Status', STATUS_RULE],
    ],
  },
  end_of_life: {
    headers: ['SKU', 'Last sale month (YYYY-MM)', 'Replacement SKU', 'Reason', 'Status'],
    sampleRow: [
      'Dove Nourishing Shampoo 200ml',
      '2026-11',
      'Dove Nourishing Shampoo 340ml',
      'Portfolio consolidation',
      'Draft',
    ],
    dropdowns: [{ colIndex: 4, options: MASTER_DATA_STATUS_ORDER }],
    instructions: [
      ['SKU', 'Required existing SKU name or code (no duplicate EoL per SKU).'],
      ['Last sale month (YYYY-MM)', MONTH_RULE],
      ['Replacement SKU', 'Optional existing SKU (must differ from retiring SKU).'],
      ['Reason', 'Required retirement reason.'],
      ['Status', STATUS_RULE],
    ],
  },
  customer_planning: {
    headers: [
      'Action type',
      'Customer',
      'From APG',
      'To APG',
      'Effective date (YYYY-MM-DD)',
      'History transfer %',
      'Status',
    ],
    sampleRow: [
      'move_apg',
      'Reliance Retail',
      'Modern trade',
      'E-commerce',
      '2026-05-01',
      100,
      'Draft',
    ],
    dropdowns: [
      { colIndex: 0, options: MASTER_DATA_CUSTOMER_ACTIONS },
      { colIndex: 2, options: MASTER_DATA_APG_OPTIONS },
      { colIndex: 3, options: MASTER_DATA_APG_OPTIONS },
      { colIndex: 6, options: MASTER_DATA_STATUS_ORDER },
    ],
    instructions: [
      ['Action type', `Required: ${MASTER_DATA_CUSTOMER_ACTIONS.join(', ')}.`],
      ['Customer', 'Required customer name.'],
      ['From APG', `Required for move_apg: ${MASTER_DATA_APG_OPTIONS.join(', ')}.`],
      ['To APG', `Required: ${MASTER_DATA_APG_OPTIONS.join(', ')} (must differ from From APG).`],
      ['Effective date (YYYY-MM-DD)', DATE_RULE],
      ['History transfer %', 'Number between 0 and 100.'],
      ['Status', STATUS_RULE],
    ],
  },
  uom: {
    headers: [
      'SKU',
      'Current base UoM',
      'Current units per case',
      'Current kg/L per unit',
      'New base UoM',
      'New units per case',
      'New kg/L per unit',
      'Effective date (YYYY-MM-DD)',
      'Status',
    ],
    sampleRow: [
      'Dove Nourishing Shampoo 200ml',
      'Units',
      24,
      0.2,
      'Units',
      12,
      0.2,
      '2026-06-01',
      'Draft',
    ],
    dropdowns: [
      { colIndex: 1, options: MASTER_DATA_UOM_OPTIONS },
      { colIndex: 4, options: MASTER_DATA_UOM_OPTIONS },
      { colIndex: 8, options: MASTER_DATA_STATUS_ORDER },
    ],
    instructions: [
      ['SKU', 'Required existing SKU name or code.'],
      ['Current / New base UoM', `Required: ${MASTER_DATA_UOM_OPTIONS.join(', ')}.`],
      ['Units per case & kg/L per unit', 'All four numeric values must be greater than 0.'],
      ['Effective date (YYYY-MM-DD)', DATE_RULE],
      ['Status', STATUS_RULE],
    ],
  },
  list_price: {
    headers: [
      'SKU',
      'APG (optional)',
      'Current ₹ per case',
      'New ₹ per case',
      'Valid from (YYYY-MM-DD)',
      'Status',
    ],
    sampleRow: [
      'Dove Nourishing Shampoo 200ml',
      'Modern trade',
      2400,
      2550,
      '2026-07-01',
      'Draft',
    ],
    dropdowns: [
      { colIndex: 1, options: ['All APGs', ...MASTER_DATA_APG_OPTIONS] },
      { colIndex: 5, options: MASTER_DATA_STATUS_ORDER },
    ],
    instructions: [
      ['SKU', 'Required existing SKU name or code.'],
      ['APG (optional)', `Leave blank or "All APGs", or pick: ${MASTER_DATA_APG_OPTIONS.join(', ')}.`],
      ['Current ₹ / New ₹ per case', 'Both numeric values must be greater than 0.'],
      ['Valid from (YYYY-MM-DD)', DATE_RULE],
      ['Status', STATUS_RULE],
    ],
  },
  packs: {
    headers: [
      'Combo pack name',
      'Combo SKU code',
      'Component SKU',
      'Component code',
      'Quantity',
      'Status',
    ],
    sampleRow: [
      'Dove Hair Care Duo',
      'COMBO-DOVE-DUO-01',
      'Dove Nourishing Shampoo 200ml',
      'FU_DOVE_SH_200',
      2,
      'Draft',
    ],
    dropdowns: [{ colIndex: 5, options: MASTER_DATA_STATUS_ORDER }],
    instructions: [
      ['Combo pack name', 'Required combo pack name.'],
      ['Combo SKU code', 'Required unique combo SKU code.'],
      ['Component SKU', 'Required existing SKU name from the product catalog.'],
      ['Component code', 'Required component SKU code.'],
      ['Quantity', 'Must be greater than 0.'],
      ['Status', STATUS_RULE],
    ],
  },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function injectDataValidations(
  XLSX: typeof import('xlsx'),
  wbBytes: ArrayBuffer,
  dropdowns: DropdownSpec[]
): Uint8Array {
  if (dropdowns.length === 0 || !XLSX.CFB) {
    return new Uint8Array(wbBytes);
  }
  const cfb = XLSX.CFB.read(new Uint8Array(wbBytes), { type: 'array' });
  const sheetEntry = XLSX.CFB.find(cfb, '/xl/worksheets/sheet1.xml');
  if (!sheetEntry || !sheetEntry.content) {
    return new Uint8Array(wbBytes);
  }

  const decoder = new TextDecoder('utf-8');
  const encoder = new TextEncoder();
  const xml = decoder.decode(new Uint8Array(sheetEntry.content as Uint8Array));

  const validationsXml = dropdowns
    .map((d) => {
      const colLetter = XLSX.utils.encode_col(d.colIndex);
      const sqref = `${colLetter}2:${colLetter}500`;
      const formula = `"${escapeXml(d.options.join(','))}"`;
      return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${sqref}"><formula1>${formula}</formula1></dataValidation>`;
    })
    .join('');

  const block = `<dataValidations count="${dropdowns.length}">${validationsXml}</dataValidations>`;
  const updatedXml = xml.includes('</worksheet>')
    ? xml.replace('</worksheet>', `${block}</worksheet>`)
    : xml;

  sheetEntry.content = encoder.encode(updatedXml);
  const out = XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' });
  return new Uint8Array(out as ArrayBuffer);
}

export function triggerDownloadBlob(filename: string, bytes: Uint8Array): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function autoFitColumns(headers: string[], rows: Array<Array<string | number>>): Array<{ wch: number }> {
  return headers.map((header, idx) => {
    const maxLen = rows.reduce(
      (max, r) => Math.max(max, String(r[idx] ?? '').length),
      header.length
    );
    return { wch: Math.min(44, Math.max(14, maxLen + 3)) };
  });
}

export async function downloadBulkTemplateXlsx(tab: MasterDataBulkTabId): Promise<string> {
  const XLSX = await import('xlsx');
  const schema = BULK_TEMPLATE_SCHEMAS[tab];
  const wb = XLSX.utils.book_new();

  const templateWs = XLSX.utils.aoa_to_sheet([schema.headers, schema.sampleRow]);
  templateWs['!cols'] = autoFitColumns(schema.headers, [schema.sampleRow]);
  XLSX.utils.book_append_sheet(wb, templateWs, labels.masterData.bulkUpload.templateSheet);

  const instrRows: string[][] = [
    ['Field', 'Rule / Allowed values'],
    ...schema.instructions,
  ];
  const instrWs = XLSX.utils.aoa_to_sheet(instrRows);
  instrWs['!cols'] = [{ wch: 28 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, instrWs, labels.masterData.bulkUpload.instructionsSheet);

  const rawBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const withValidations = injectDataValidations(XLSX, rawBuf, schema.dropdowns);
  const filename = `master-data_${tab}_template.xlsx`;
  triggerDownloadBlob(filename, withValidations);
  return filename;
}

function formatCellAsDateOrMonth(val: unknown, monthOnly = false): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    if (monthOnly) return `${y}-${m}`;
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(val ?? '').trim();
  if (monthOnly && /^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str.slice(0, 7);
  }
  return str;
}

function cellStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return formatCellAsDateOrMonth(val, false);
  return String(val).trim();
}

function cellNum(val: unknown, fallback = Number.NaN): number {
  if (val === null || val === undefined || String(val).trim() === '') return fallback;
  const n = Number(val);
  return Number.isNaN(n) ? Number.NaN : n;
}

export async function parseBulkUploadFile(
  file: File,
  tab: 'packs'
): Promise<{
  headers: string[];
  rows: BulkValidationRowInput<ComboPackBulkInput>[];
}>;
export async function parseBulkUploadFile(
  file: File,
  tab: MasterDataTabId
): Promise<{
  headers: string[];
  rows: BulkValidationRowInput<MasterDataCreateInput>[];
}>;
export async function parseBulkUploadFile(
  file: File,
  tab: MasterDataBulkTabId
): Promise<{
  headers: string[];
  rows: Array<BulkValidationRowInput<any>>;
}> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheetName =
    wb.SheetNames.find((n) => n === labels.masterData.bulkUpload.templateSheet) ||
    wb.SheetNames[0];
  if (!sheetName) {
    throw new Error(labels.masterData.bulkUpload.parseError);
  }
  const ws = wb.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (aoa.length <= 1) {
    throw new Error(labels.masterData.bulkUpload.noRowsError);
  }

  const schema = BULK_TEMPLATE_SCHEMAS[tab];
  const headers = schema.headers;
  const rows: Array<BulkValidationRowInput<any>> = [];

  for (let i = 1; i < aoa.length; i++) {
    const raw = aoa[i] || [];
    const hasAnyValue = raw.some((c) => cellStr(c) !== '');
    if (!hasAnyValue) continue;

    const rawRow = headers.map((_, idx) => cellStr(raw[idx]));
    const rowNumber = i + 1;

    if (tab === 'new_products') {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[8]),
        input: {
          tab: 'new_products',
          dummyCode: cellStr(raw[0]),
          name: cellStr(raw[1]),
          category: cellStr(raw[2]),
          sopGroup: cellStr(raw[3]),
          brand: cellStr(raw[4]),
          likeItemSku: cellStr(raw[5]),
          launchDate: formatCellAsDateOrMonth(raw[6], false),
          upliftPct: cellNum(raw[7], 0),
        } satisfies MasterDataCreateInput,
      });
    } else if (tab === 'transitions') {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[5]),
        input: {
          tab: 'transitions',
          oldSkuOrDummyCode: cellStr(raw[0]),
          newSku: cellStr(raw[1]),
          effectiveDate: formatCellAsDateOrMonth(raw[2], false),
          historyTransferPct: cellNum(raw[3], Number.NaN),
          notes: cellStr(raw[4]) || undefined,
        } satisfies MasterDataCreateInput,
      });
    } else if (tab === 'product_changes') {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[7]),
        input: {
          tab: 'product_changes',
          changeType: cellStr(raw[0]).toLowerCase() as ProductChangeType,
          sku: cellStr(raw[1]),
          skuCode: cellStr(raw[2]),
          currentValue: cellStr(raw[3]),
          newValue: cellStr(raw[4]),
          description: cellStr(raw[5]),
          effectiveDate: formatCellAsDateOrMonth(raw[6], false),
        } satisfies MasterDataCreateInput,
      });
    } else if (tab === 'end_of_life') {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[4]),
        input: {
          tab: 'end_of_life',
          sku: cellStr(raw[0]),
          lastSaleMonth: formatCellAsDateOrMonth(raw[1], true),
          replacementSku: cellStr(raw[2]) || undefined,
          reason: cellStr(raw[3]),
        } satisfies MasterDataCreateInput,
      });
    } else if (tab === 'customer_planning') {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[6]),
        input: {
          tab: 'customer_planning',
          actionType: cellStr(raw[0]).toLowerCase() as CustomerPlanningAction,
          customer: cellStr(raw[1]),
          fromApg: cellStr(raw[2]) || undefined,
          toApg: cellStr(raw[3]),
          effectiveDate: formatCellAsDateOrMonth(raw[4], false),
          historyTransferPct: cellNum(raw[5], Number.NaN),
        } satisfies MasterDataCreateInput,
      });
    } else if (tab === 'uom') {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[8]),
        input: {
          tab: 'uom',
          sku: cellStr(raw[0]),
          baseUom: cellStr(raw[1]),
          unitsPerCase: cellNum(raw[2], Number.NaN),
          kgOrLPerUnit: cellNum(raw[3], Number.NaN),
          newBaseUom: cellStr(raw[4]),
          newUnitsPerCase: cellNum(raw[5], Number.NaN),
          newKgOrLPerUnit: cellNum(raw[6], Number.NaN),
          effectiveDate: formatCellAsDateOrMonth(raw[7], false),
        } satisfies MasterDataCreateInput,
      });
    } else if (tab === 'list_price') {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[5]),
        input: {
          tab: 'list_price',
          sku: cellStr(raw[0]),
          apg: cellStr(raw[1]) || undefined,
          currentPricePerCase: cellNum(raw[2], Number.NaN),
          newPricePerCase: cellNum(raw[3], Number.NaN),
          validFrom: formatCellAsDateOrMonth(raw[4], false),
        } satisfies MasterDataCreateInput,
      });
    } else {
      rows.push({
        rowNumber,
        rawRow,
        statusInput: cellStr(raw[5]),
        input: {
          name: cellStr(raw[0]),
          code: cellStr(raw[1]),
          componentName: cellStr(raw[2]),
          componentCode: cellStr(raw[3]),
          quantity: cellNum(raw[4], Number.NaN),
        } satisfies ComboPackBulkInput,
      });
    }
  }

  if (rows.length === 0) {
    throw new Error(labels.masterData.bulkUpload.noRowsError);
  }

  return { headers, rows };
}

export async function downloadBulkErrorFileXlsx<T>(
  tab: MasterDataBulkTabId,
  errorRows: BulkErrorRow<T>[]
): Promise<string> {
  const XLSX = await import('xlsx');
  const schema = BULK_TEMPLATE_SCHEMAS[tab];
  const headers = [...schema.headers, 'Error'];
  const rows = errorRows.map((errRow) => [
    ...(errRow.rawRow ?? schema.headers.map(() => '')),
    errRow.errors.join('; '),
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = autoFitColumns(headers, rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Errors');

  const filename = `master-data_${tab}_errors.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export function summarizeBulkInput(
  tab: MasterDataBulkTabId,
  input: MasterDataCreateInput | ComboPackBulkInput
): string {
  if (tab === 'packs') {
    const p = input as ComboPackBulkInput;
    return `${p.code || '—'} · ${p.name || '—'} (${p.componentName} × ${p.quantity})`;
  }
  const rec = input as MasterDataCreateInput;
  switch (rec.tab) {
    case 'new_products':
      return `${rec.dummyCode} · ${rec.name} (${rec.launchDate})`;
    case 'transitions':
      return `${rec.oldSkuOrDummyCode} → ${rec.newSku} (${rec.effectiveDate})`;
    case 'product_changes':
      return `${rec.changeType} · ${rec.sku} (${rec.currentValue} → ${rec.newValue})`;
    case 'end_of_life':
      return `${rec.sku} · ${rec.lastSaleMonth}`;
    case 'customer_planning':
      return `${rec.customer} · ${rec.toApg} (${rec.effectiveDate})`;
    case 'uom':
      return `${rec.sku} · ${rec.baseUom} → ${rec.newBaseUom} (${rec.effectiveDate})`;
    case 'list_price':
      return `${rec.sku} · ₹${rec.currentPricePerCase} → ₹${rec.newPricePerCase} (${rec.validFrom})`;
  }
}
