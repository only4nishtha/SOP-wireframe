import { CurrencyCode, PlanningTableRow, ProductLevelNum, TableResponse, Uom } from '../types';
import { convertFromBaseUnits, DEFAULT_CURRENCY } from '@shared/measure';
import { DraftCellEdit, makeDraftKey, TableMode } from '../store/tableStore';
import { CompareState } from '../store/viewStore';
import { LEVELS } from '../constants/hierarchy';
import { ROW_DEFS, RowDef } from '../constants/tableRows';
import { labels } from '../constants/labels';
import { ExportContextBlock, buildExportFileName, contextToRows } from './exportContext';
import {
  ExpandedDemandLayerItem,
  getDemandLayerCellValue,
  getRowDemandLayerValue,
  getVisibleDemandLayerRows,
} from '../components/table/demandLayerRows';

export interface TableExportInput {
  tableData: TableResponse;
  productLevel: ProductLevelNum;
  measure: Uom;
  currency?: CurrencyCode;
  mode: TableMode;
  hiddenRows: string[];
  draftEdits: Record<string, DraftCellEdit>;
  expandedLayerNodes?: string[];
  compare: CompareState;
  context: ExportContextBlock;
  includeContextSheet: boolean;
}

export interface TableExportCell {
  v: string | number | null;
  t?: 'n' | 's';
  z?: string;
  fillRgb?: string;
  fontRgb?: string;
  bold?: boolean;
}

export interface TableExportSheetModel {
  headers: string[];
  rows: TableExportCell[][];
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>;
  freezeCols: number;
  freezeRows: number;
  colWidths: number[];
}

function getLevelValue(row: PlanningTableRow, levelId: number): string {
  switch (levelId) {
    case 1: return row.category || '—';
    case 2: return row.sop || '—';
    case 3: return row.brand || '—';
    case 4: return row.forecastGroup || '—';
    case 5: return row.forecastUnit || row.product || '—';
    default: return '—';
  }
}

function getApgValue(row: PlanningTableRow): string {
  return row.apg || row.customerGroup || 'All';
}

function toMeasure(
  baseUnits: number,
  measure: Uom,
  upc: number,
  prc: number,
  kg: number = 0.5,
  currency: CurrencyCode = DEFAULT_CURRENCY
): number {
  return Math.round(
    convertFromBaseUnits(baseUnits, measure, {
      unitsPerCase: upc,
      kgPerUnit: kg,
      price: prc,
      currency,
    })
  );
}

export function getVisibleRowDefs(
  rows: PlanningTableRow[],
  period: string[],
  hiddenRows: string[]
): RowDef[] {
  const hasLinesData = rows.some((r) => r.lines !== undefined);
  return ROW_DEFS.filter((def) => {
    if (hiddenRows.includes(def.id)) return false;
    if (def.editable) return true;
    if (!hasLinesData) return def.id === 'af';
    return rows.some((r) =>
      period.some((m) => {
        const val = (r.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m];
        return val !== null && val !== undefined;
      })
    );
  });
}

function computeCellForNormalOrDelta(
  row: PlanningTableRow,
  def: RowDef,
  m: string,
  isPast: boolean,
  measure: Uom,
  currency: CurrencyCode,
  mode: TableMode,
  cellDelta: DraftCellEdit | undefined,
  fcstDeltaMeasure: number
): TableExportCell {
  const upc = row.unitsPerCase || 12;
  const kg = row.kgPerUnit || 0.5;
  const prc = row.price || 100;
  const numFmt = '#,##0';
  const signedFmt = '+#,##0;-#,##0;0';
  const pctFmt = '+0.0%;-0.0%;0.0%';

  if (def.id === 'opportunity' || def.id === 'selected' || def.id === 'risk') {
    if (isPast) {
      const pastVal = def.id === 'selected' ? row.lines?.selected?.[m] : undefined;
      if (pastVal === null || pastVal === undefined) return { v: null };
      return { v: pastVal, t: 'n', z: numFmt };
    }
    const defKey = def.id === 'selected' ? 'actualFcst' : def.id;
    const baseVal = row.definitions[defKey][m] ?? 0;
    const deltaField = def.id === 'selected' ? 'forecast' : def.id;
    const deltaBase = cellDelta?.[deltaField];
    const hasEdit = deltaBase !== undefined && deltaBase !== 0;
    const currentVal = deltaBase !== undefined ? baseVal + toMeasure(deltaBase, measure, upc, prc, kg, currency) : baseVal;
    const diffVal = hasEdit ? toMeasure(deltaBase, measure, upc, prc, kg, currency) : (row.diffs?.[defKey]?.[m] ?? 0);

    if (mode === 'delta') {
      return { v: diffVal, t: 'n', z: signedFmt };
    }
    return {
      v: currentVal,
      t: 'n',
      z: def.id === 'opportunity' || def.id === 'risk' ? signedFmt : numFmt,
    };
  }

  if (def.forecastOnly) {
    const rawVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m];
    if (isPast) {
      if (rawVal === null || rawVal === undefined) return { v: null };
      return { v: rawVal, t: 'n', z: numFmt };
    }
    const baseVal = rawVal ?? 0;
    const liveVal = def.id === 'totalAhead' ? baseVal + fcstDeltaMeasure : baseVal;
    return { v: liveVal, t: 'n', z: numFmt };
  }

  if (def.format === 'percent') {
    const baseVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m] ?? null;
    let val = baseVal;
    if (def.id === 'growthCur' && !isPast && fcstDeltaMeasure !== 0) {
      const baseAf = row.lines?.af?.[m] ?? (row.definitions.actualFcst[m] ?? 0);
      const liveAf = baseAf + fcstDeltaMeasure;
      const afPy1 =
        baseVal !== null && baseVal !== -1
          ? baseAf / (1 + baseVal)
          : (row.lines?.actualsPY1?.[m] ?? null);
      if (afPy1 !== null && afPy1 !== 0) {
        val = liveAf / afPy1 - 1;
      }
    }
    if (val === null || val === undefined) return { v: null };
    return {
      v: val,
      t: 'n',
      z: pctFmt,
      fillRgb: val > 0 ? 'F2FAF6' : val < 0 ? 'FDF5F4' : undefined,
      fontRgb: val > 0 ? '1B7F55' : val < 0 ? 'C0392B' : undefined,
    };
  }

  if (def.id === 'af') {
    const baseVal =
      row.lines?.af?.[m] ??
      (isPast ? (row.pastActuals?.[m] ?? 0) : (row.definitions.actualFcst[m] ?? 0));
    const liveVal = !isPast ? baseVal + fcstDeltaMeasure : baseVal;
    return { v: liveVal, t: 'n', z: numFmt, bold: true };
  }

  const rawVal = (row.lines as Record<string, Record<string, number | null> | undefined> | undefined)?.[def.id]?.[m] ?? null;
  if (rawVal === null || rawVal === undefined) return { v: null };
  return { v: rawVal, t: 'n', z: numFmt };
}

export function buildTableExportSheetModel(input: TableExportInput): TableExportSheetModel {
  const { tableData, productLevel, measure, currency = DEFAULT_CURRENCY, mode, hiddenRows, draftEdits, expandedLayerNodes, compare } = input;
  const expandedLayerSet = new Set(expandedLayerNodes || []);
  const rows = tableData.rows || [];
  const period = tableData.period || [];
  const currentMonthIndex = tableData.currentMonthIndex ?? 0;
  const rowLabels = tableData.rowLabels;
  const isComparing = compare.on && Boolean(compare.b);
  const nameA = tableData.cycleA || 'A';
  const nameB = compare.b || 'B';

  const activeLevel = tableData.productLevelNum ?? productLevel;
  const activeLevels = LEVELS.filter((l) => l.id <= activeLevel);
  const visibleRowDefs = getVisibleRowDefs(rows, period, hiddenRows);

  const headers: string[] = [
    ...activeLevels.map((l) => l.label),
    'APG',
    'Definition',
  ];

  if (isComparing) {
    for (const m of period) {
      headers.push(`${m} (${nameA})`, `${m} (${nameB})`, `${m} (Δ)`);
    }
  } else {
    headers.push(...period);
  }

  const freezeCols = activeLevels.length + 2; // level cols + APG + Definition
  const exportRows: TableExportCell[][] = [];
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = [];

  for (const row of rows) {
    const upc = row.unitsPerCase || 12;
    const prc = row.price || 100;
    const fu = row.forecastUnit || row.product || row.forecastGroup || row.brand || row.id;
    const apg = row.apg || 'All';

    type ExportSubItem = { kind: 'def'; def: RowDef } | ExpandedDemandLayerItem;
    const rowSubItems: ExportSubItem[] = [];
    for (const def of visibleRowDefs) {
      rowSubItems.push({ kind: 'def', def });
      if (def.id === 'totalAhead' && row.demandLayers) {
        rowSubItems.push(...getVisibleDemandLayerRows(row.id, expandedLayerSet));
      }
    }

    const startRowIdx = exportRows.length + 1; // +1 for header row
    const rowSpan = rowSubItems.length;

    if (rowSpan > 1) {
      for (let c = 0; c < activeLevels.length + 1; c++) {
        merges.push({
          s: { r: startRowIdx, c },
          e: { r: startRowIdx + rowSpan - 1, c },
        });
      }
    }

    for (let subIdx = 0; subIdx < rowSubItems.length; subIdx++) {
      const subItem = rowSubItems[subIdx];
      const line: TableExportCell[] = [];

      for (const lvl of activeLevels) {
        line.push({ v: subIdx === 0 ? getLevelValue(row, lvl.id) : '', t: 's' });
      }
      line.push({ v: subIdx === 0 ? getApgValue(row) : '', t: 's' });

      if (subItem.kind === 'layer') {
        const prefix = '  '.repeat(subItem.indentLevel);
        line.push({ v: `${prefix}${subItem.label}`, t: 's', bold: subItem.indentLevel === 1 });
        const fmt = subItem.isSigned ? '+#,##0;-#,##0;0' : '#,##0';

        for (let mIdx = 0; mIdx < period.length; mIdx++) {
          const m = period[mIdx];
          const isPast = mIdx < currentMonthIndex;
          if (isComparing) {
            const valA = getRowDemandLayerValue(row, subItem.node.id, m, 0);
            const valB = getDemandLayerCellValue(row.demandLayersB, subItem.node.id, m, 0);
            const delta = valA !== null && valB !== null ? valA - valB : null;
            line.push(
              valA === null ? { v: null } : { v: valA, t: 'n', z: fmt },
              valB === null ? { v: null } : { v: valB, t: 'n', z: fmt },
              delta === null ? { v: null } : { v: delta, t: 'n', z: '+#,##0;-#,##0;0' }
            );
          } else {
            const cellDelta = draftEdits[makeDraftKey(fu, apg, m)];
            const kg = row.kgPerUnit || 0.5;
            const fcstDeltaMeasure =
              !isPast && cellDelta?.forecast !== undefined
                ? toMeasure(cellDelta.forecast, measure, upc, prc, kg, currency)
                : 0;
            const val = getRowDemandLayerValue(row, subItem.node.id, m, fcstDeltaMeasure);
            line.push(
              val === null
                ? { v: null }
                : {
                    v: val,
                    t: 'n',
                    z: fmt,
                    fontRgb: val < 0 ? 'C0392B' : undefined,
                  }
            );
          }
        }
        exportRows.push(line);
        continue;
      }

      const def = subItem.def;
      const defLabel = rowLabels?.[def.id] || def.defaultLabel;
      line.push({ v: def.indented ? `  ${defLabel}` : defLabel, t: 's', bold: def.bold });

      for (let mIdx = 0; mIdx < period.length; mIdx++) {
        const m = period[mIdx];
        const isPast = mIdx < currentMonthIndex;

        if (isComparing) {
          if (!isPast && (def.id === 'opportunity' || def.id === 'selected' || def.id === 'risk')) {
            const defKey = def.id === 'selected' ? 'actualFcst' : def.id;
            const valA = row.definitions[defKey][m] ?? 0;
            const valB = row.definitionsB?.[defKey]?.[m] ?? 0;
            const delta = valA - valB;
            const fmt = def.id === 'opportunity' || def.id === 'risk' ? '+#,##0;-#,##0;0' : '#,##0';
            line.push(
              { v: valA, t: 'n', z: fmt },
              { v: valB, t: 'n', z: fmt },
              { v: delta, t: 'n', z: '+#,##0;-#,##0;0' }
            );
          } else {
            const cellA = computeCellForNormalOrDelta(row, def, m, isPast, measure, currency, 'view', undefined, 0);
            line.push(cellA, { v: null }, { v: null });
          }
        } else {
          const cellDelta = draftEdits[makeDraftKey(fu, apg, m)];
          const kg = row.kgPerUnit || 0.5;
          const fcstDeltaMeasure =
            cellDelta?.forecast !== undefined ? toMeasure(cellDelta.forecast, measure, upc, prc, kg, currency) : 0;
          line.push(
            computeCellForNormalOrDelta(row, def, m, isPast, measure, currency, mode, cellDelta, fcstDeltaMeasure)
          );
        }
      }

      exportRows.push(line);
    }
  }

  const colWidths = headers.map((h, idx) => {
    if (idx < activeLevels.length) return 16;
    if (idx === activeLevels.length) return 14;
    if (idx === activeLevels.length + 1) return 28;
    return Math.max(12, h.length + 3);
  });

  return {
    headers,
    rows: exportRows,
    merges,
    freezeCols,
    freezeRows: 1,
    colWidths,
  };
}

export async function exportTableToExcel(input: TableExportInput): Promise<string> {
  const XLSX = await import('xlsx');
  const model = buildTableExportSheetModel(input);

  const wb = XLSX.utils.book_new();
  const aoa: Array<Array<string | number | null>> = [
    model.headers,
    ...model.rows.map((r) => r.map((c) => c.v)),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Apply cell formats, types, and styles (growth red/green fill, bold)
  for (let rIdx = 0; rIdx < model.rows.length; rIdx++) {
    const row = model.rows[rIdx];
    for (let cIdx = 0; cIdx < row.length; cIdx++) {
      const cellSpec = row[cIdx];
      if (cellSpec.v === null || cellSpec.v === undefined) continue;
      const addr = XLSX.utils.encode_cell({ r: rIdx + 1, c: cIdx });
      const cell = ws[addr];
      if (!cell) continue;
      if (cellSpec.t) cell.t = cellSpec.t;
      if (cellSpec.z) cell.z = cellSpec.z;
      if (cellSpec.fillRgb || cellSpec.fontRgb || cellSpec.bold) {
        (cell as any).s = {
          ...(cellSpec.fillRgb ? { fill: { fgColor: { rgb: cellSpec.fillRgb } } } : {}),
          font: {
            ...(cellSpec.bold ? { bold: true } : {}),
            ...(cellSpec.fontRgb ? { color: { rgb: cellSpec.fontRgb } } : {}),
          },
        };
      }
    }
  }

  // Header bold style
  for (let cIdx = 0; cIdx < model.headers.length; cIdx++) {
    const addr = XLSX.utils.encode_cell({ r: 0, c: cIdx });
    if (ws[addr]) {
      (ws[addr] as any).s = {
        fill: { fgColor: { rgb: '0F0E9A' } },
        font: { bold: true, color: { rgb: 'FFFFFF' } },
      };
    }
  }

  ws['!merges'] = model.merges;
  ws['!cols'] = model.colWidths.map((wch) => ({ wch }));
  (ws as any)['!views'] = [
    { state: 'frozen', xSplit: model.freezeCols, ySplit: model.freezeRows },
  ];

  XLSX.utils.book_append_sheet(wb, ws, labels.exports.context.dataSheetName);

  if (input.includeContextSheet) {
    const ctxRows = contextToRows(input.context);
    const ctxWs = XLSX.utils.aoa_to_sheet([['Field', 'Value'], ...ctxRows]);
    ctxWs['!cols'] = [{ wch: 22 }, { wch: 48 }];
    XLSX.utils.book_append_sheet(wb, ctxWs, labels.exports.context.sheetName);
  }

  const fileName = buildExportFileName('Table', input.context.rawCycle, 'xlsx', new Date(), input.context.measureSlug);
  XLSX.writeFile(wb, fileName);
  return fileName;
}
