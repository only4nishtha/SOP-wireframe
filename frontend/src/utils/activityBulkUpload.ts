import {
  BULK_ACTIVITY_HEADERS,
  BULK_ACTIVITY_TYPES,
  BULK_RO_OPTIONS,
  BulkActivityDriverRef,
  BulkActivityErrorRow,
  BulkActivityNodeRef,
  BulkActivityRawRow,
  getBulkForecastMonthLabels,
} from '@shared/activityBulk';
import { labels } from '../constants/labels';
import { triggerDownloadBlob } from './masterDataBulkUpload';

export interface ActivityBulkTemplateOptions {
  drivers: BulkActivityDriverRef[];
  nodes: BulkActivityNodeRef[];
  apgs: readonly string[];
  measureLabel: string;
}

interface FormulaDropdown {
  colIndex: number;
  formula: string;
}

function injectFormulaValidations(
  XLSX: typeof import('xlsx'),
  wbBytes: ArrayBuffer,
  dropdowns: FormulaDropdown[]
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
      return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${sqref}"><formula1>${d.formula}</formula1></dataValidation>`;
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

function autoFitColumns(headers: readonly string[], rows: Array<Array<string | number>>): Array<{ wch: number }> {
  return headers.map((header, idx) => {
    const maxLen = rows.reduce(
      (max, r) => Math.max(max, String(r[idx] ?? '').length),
      header.length
    );
    return { wch: Math.min(44, Math.max(14, maxLen + 3)) };
  });
}

function cellStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return String(val).trim();
}

export async function downloadActivityBulkTemplateXlsx(
  options: ActivityBulkTemplateOptions
): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const bulkLabels = labels.activity.bulkUpload;

  const driverLabels = options.drivers.map((d) => d.label);
  const productNames = Array.from(
    new Set(
      options.nodes
        .filter((n) => n.level === 3 || n.level === 5)
        .map((n) => n.name)
    )
  ).sort((a, b) => a.localeCompare(b));
  const brandSample = options.nodes.find((n) => n.level === 3)?.name || productNames[0] || '';
  const fuSample = options.nodes.find((n) => n.level === 5)?.name || brandSample;
  const apgList = [...options.apgs];
  const forecastPeriods = getBulkForecastMonthLabels();
  const samplePeriod = forecastPeriods[0] || 'Nov 2026';
  const sampleDriver = driverLabels[0] || 'Promotion / Discount';
  const sampleApg = apgList[0] || 'Modern Trade';

  const headers = [...BULK_ACTIVITY_HEADERS];
  const sampleRows: Array<Array<string | number>> = [
    [
      'Adjustment',
      'Sample promo uplift',
      sampleDriver,
      brandSample,
      sampleApg,
      samplePeriod,
      1200,
      '',
      '',
      'Adjustment',
    ],
    [
      'Assumption',
      'Sample upside risk/opp',
      sampleDriver,
      fuSample,
      sampleApg,
      samplePeriod,
      500,
      'Opportunity',
      60,
      'Assumption',
    ],
  ];

  const templateWs = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  templateWs['!cols'] = autoFitColumns(headers, sampleRows);
  XLSX.utils.book_append_sheet(wb, templateWs, bulkLabels.templateSheet);

  const instrRows: string[][] = [
    ['Field', 'Rule / Allowed values'],
    ['Type', 'Required. Choose "Adjustment" or "Assumption". Must match across rows sharing a Name.'],
    ['Name', 'Required. Rows sharing a Name are grouped into one item and must have matching Type, Risk/Opportunity, and Likelihood %.'],
    ['Demand driver', `Required. Choose from dropdown: ${driverLabels.join(', ')}.`],
    ['Product', 'Required. Forecast unit or Brand name (or ID). Same product level per Name.'],
    ['Customer', `Required. APG from dropdown: ${apgList.join(', ')}.`],
    ['Period', `Required. Forecast month (e.g. ${samplePeriod}). Actualized or out-of-horizon months are rejected.`],
    ['Value', `Required. Number in the current measure/unit (${options.measureLabel}).`],
    ['Risk/Opportunity', 'One per item. "Opportunity" (+ value) or "Risk" (− value). Rows sharing a Name must match.'],
    ['Likelihood %', 'One per item (0–100, default 100). Rows sharing a Name must match.'],
    ['Submit as', 'Optional (defaults to Type). Choose "Adjustment" or "Assumption". Must match Type if both are filled.'],
  ];
  const instrWs = XLSX.utils.aoa_to_sheet(instrRows);
  instrWs['!cols'] = [{ wch: 24 }, { wch: 76 }];
  XLSX.utils.book_append_sheet(wb, instrWs, bulkLabels.instructionsSheet);

  // Reference lists sheet so Excel dropdowns never hit the 255-char inline limit
  const listsCols: Array<{ header: string; values: string[] }> = [
    { header: 'Type', values: [...BULK_ACTIVITY_TYPES] },
    { header: 'Demand driver', values: driverLabels },
    { header: 'Product', values: productNames },
    { header: 'Customer', values: apgList },
    { header: 'Period', values: forecastPeriods },
    { header: 'Risk/Opportunity', values: [...BULK_RO_OPTIONS] },
  ];
  const maxListLen = Math.max(1, ...listsCols.map((c) => c.values.length));
  const listsAoa: string[][] = [listsCols.map((c) => c.header)];
  for (let i = 0; i < maxListLen; i++) {
    listsAoa.push(listsCols.map((c) => c.values[i] ?? ''));
  }
  const listsWs = XLSX.utils.aoa_to_sheet(listsAoa);
  listsWs['!cols'] = listsCols.map(() => ({ wch: 26 }));
  XLSX.utils.book_append_sheet(wb, listsWs, bulkLabels.listsSheet);

  const sheetRef = `'${bulkLabels.listsSheet}'`;
  const dropdowns: FormulaDropdown[] = [
    { colIndex: 0, formula: `${sheetRef}!$A$2:$A$${1 + Math.max(1, BULK_ACTIVITY_TYPES.length)}` },
    { colIndex: 2, formula: `${sheetRef}!$B$2:$B$${1 + Math.max(1, driverLabels.length)}` },
    { colIndex: 3, formula: `${sheetRef}!$C$2:$C$${1 + Math.max(1, productNames.length)}` },
    { colIndex: 4, formula: `${sheetRef}!$D$2:$D$${1 + Math.max(1, apgList.length)}` },
    { colIndex: 5, formula: `${sheetRef}!$E$2:$E$${1 + Math.max(1, forecastPeriods.length)}` },
    { colIndex: 7, formula: `${sheetRef}!$F$2:$F$${1 + Math.max(1, BULK_RO_OPTIONS.length)}` },
    { colIndex: 9, formula: `${sheetRef}!$A$2:$A$${1 + Math.max(1, BULK_ACTIVITY_TYPES.length)}` },
  ];

  const rawBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const withValidations = injectFormulaValidations(XLSX, rawBuf, dropdowns);
  const filename = 'adjustments_assumptions_template.xlsx';
  triggerDownloadBlob(filename, withValidations);
  return filename;
}

export async function parseActivityBulkFile(file: File): Promise<BulkActivityRawRow[]> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheetName =
    wb.SheetNames.find((n) => n === labels.activity.bulkUpload.templateSheet) ||
    wb.SheetNames[0];
  if (!sheetName) {
    throw new Error(labels.activity.bulkUpload.parseError);
  }
  const ws = wb.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json<Array<unknown>>(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (aoa.length <= 1) {
    throw new Error(labels.activity.bulkUpload.noRowsError);
  }

  const rows: BulkActivityRawRow[] = [];
  for (let i = 1; i < aoa.length; i++) {
    const r = aoa[i] || [];
    const rawRow = BULK_ACTIVITY_HEADERS.map((_, idx) => {
      const v = r[idx];
      if (typeof v === 'number') return v;
      return cellStr(v);
    });
    const isEmpty = rawRow.every((v) => String(v).trim() === '');
    if (isEmpty) continue;

    rows.push({
      rowNumber: i + 1,
      type: cellStr(r[0]),
      name: cellStr(r[1]),
      driver: cellStr(r[2]),
      product: cellStr(r[3]),
      customer: cellStr(r[4]),
      period: cellStr(r[5]),
      value: typeof r[6] === 'number' ? r[6] : cellStr(r[6]),
      riskOpportunity: cellStr(r[7]),
      likelihood: typeof r[8] === 'number' ? r[8] : cellStr(r[8]),
      submitAs: cellStr(r[9]),
      rawRow,
    });
  }

  if (rows.length === 0) {
    throw new Error(labels.activity.bulkUpload.noRowsError);
  }

  return rows;
}

export async function downloadActivityBulkErrorsXlsx(
  errorRows: BulkActivityErrorRow[]
): Promise<string> {
  const XLSX = await import('xlsx');
  const headers = ['Row', ...BULK_ACTIVITY_HEADERS, 'Error'];
  const rows = errorRows.map((err) => [
    err.rowNumber,
    ...err.rawRow,
    err.errors.join('; '),
  ]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = autoFitColumns(headers, rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Errors');
  const filename = 'adjustments_assumptions_errors.xlsx';
  XLSX.writeFile(wb, filename);
  return filename;
}
