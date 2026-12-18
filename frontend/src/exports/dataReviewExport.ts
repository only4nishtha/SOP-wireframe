import {
  CycleAuditEntry,
  DataReviewFeed,
  DataReviewHistoryItem,
  DataReviewReadinessResponse,
  DataValidationData,
} from '../types';
import { ValidationTabKey } from '../utils/bulkFixFile';
import {
  ExportContextBlock,
  buildExportFileName,
  contextToRows,
  formatContextLine,
  sanitizePdfText,
  triggerBlobDownload,
} from './exportContext';
import { formatAuditAction, formatAuditUser } from '../utils/auditLog';

function formatIsoDisplay(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildValidationSheetRows(
  tab: ValidationTabKey,
  validation: DataValidationData
): { sheetName: string; headers: string[]; rows: Array<Array<string | number | null>> } {
  if (tab === 'mapping') {
    return {
      sheetName: 'Mapping Gaps',
      headers: [
        'Transaction Code',
        'Description',
        'Period',
        'Value',
        'Suggested Master',
        'Status',
        'Fix Type',
        'Corrected Value',
      ],
      rows: validation.mappingGaps.rows.map((r) => [
        r.transactionCode,
        r.description,
        r.period,
        r.value,
        r.suggestedMaster,
        r.fixed ? 'Fixed' : 'Open',
        r.fixedType || '',
        r.correctedValue || '',
      ]),
    };
  }
  if (tab === 'nulls') {
    return {
      sheetName: 'Null Values',
      headers: [
        'Column',
        'Row / Feed Location',
        'Expected Format',
        'Status',
        'Replaced With',
        'Corrected Value',
      ],
      rows: validation.nullValues.rows.map((r) => [
        r.column,
        r.row,
        r.expected,
        r.fixed ? 'Fixed' : 'Open',
        r.replacedWith || '',
        r.correctedValue || '',
      ]),
    };
  }
  return {
    sheetName: 'Missing Items',
    headers: ['Feed ID', 'Feed Name', 'Description', 'Status', 'Corrected Value'],
    rows: validation.missingItems.rows.map((r) => [
      r.feedId,
      r.feedName,
      r.description,
      r.fixed ? 'Fixed' : 'Open',
      r.correctedValue || '',
    ]),
  };
}

function styleHeaderRow(XLSX: typeof import('xlsx'), ws: import('xlsx').WorkSheet, colCount: number) {
  for (let c = 0; c < colCount; c++) {
    const addr = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[addr]) {
      (ws[addr] as any).s = {
        fill: { fgColor: { rgb: '0F0E9A' } },
        font: { bold: true, color: { rgb: 'FFFFFF' } },
      };
    }
  }
}

function appendContextSheet(
  XLSX: typeof import('xlsx'),
  wb: import('xlsx').WorkBook,
  ctx: ExportContextBlock
) {
  const ctxRows = contextToRows(ctx);
  const ctxWs = XLSX.utils.aoa_to_sheet([['Field', 'Value'], ...ctxRows]);
  styleHeaderRow(XLSX, ctxWs, 2);
  ctxWs['!cols'] = [{ wch: 24 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, ctxWs, 'Context');
}

function buildStyledSheet(
  XLSX: typeof import('xlsx'),
  headers: string[],
  rows: Array<Array<string | number | null>>,
  numericCols: number[] = []
): import('xlsx').WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  styleHeaderRow(XLSX, ws, headers.length);
  for (let r = 0; r < rows.length; r++) {
    for (const c of numericCols) {
      const addr = XLSX.utils.encode_cell({ r: r + 1, c });
      const cell = ws[addr];
      if (cell && typeof rows[r][c] === 'number') {
        cell.t = 'n';
        cell.z = '#,##0';
      }
    }
  }
  ws['!cols'] = headers.map((h, c) => {
    const maxLen = rows.reduce((acc, row) => Math.max(acc, String(row[c] ?? '').length), h.length);
    return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
  });
  (ws as any)['!views'] = [{ state: 'frozen', ySplit: 1 }];
  return ws;
}

export async function exportValidationTab(
  tab: ValidationTabKey,
  validation: DataValidationData,
  format: 'xlsx' | 'csv',
  ctx: ExportContextBlock
): Promise<string> {
  const { sheetName, headers, rows } = buildValidationSheetRows(tab, validation);
  const areaMap: Record<ValidationTabKey, string> = {
    mapping: 'Validation_MappingGaps',
    nulls: 'Validation_NullValues',
    missing: 'Validation_MissingItems',
  };
  const fileName = buildExportFileName(areaMap[tab], ctx.rawCycle, format);

  if (format === 'csv') {
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    triggerBlobDownload(blob, fileName);
    return fileName;
  }

  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = buildStyledSheet(XLSX, headers, rows, tab === 'mapping' ? [3] : []);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  appendContextSheet(XLSX, wb, ctx);
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export async function exportAllValidationIssues(
  validation: DataValidationData,
  ctx: ExportContextBlock
): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const tabs: ValidationTabKey[] = ['mapping', 'nulls', 'missing'];
  for (const tab of tabs) {
    const { sheetName, headers, rows } = buildValidationSheetRows(tab, validation);
    const ws = buildStyledSheet(XLSX, headers, rows, tab === 'mapping' ? [3] : []);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }
  appendContextSheet(XLSX, wb, ctx);
  const fileName = buildExportFileName('Validation_AllIssues', ctx.rawCycle, 'xlsx');
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export async function exportPipelineExcel(
  feeds: DataReviewFeed[],
  history: DataReviewHistoryItem[],
  ctx: ExportContextBlock
): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const feedHeaders = [
    'Feed ID',
    'Feed Name',
    'Type',
    'Source',
    'Expected Date',
    'Loaded At',
    'Status',
    'Delay (Hours)',
    'Row Count',
  ];
  const feedRows = feeds.map((f) => [
    f.id,
    f.name,
    f.type,
    f.source,
    formatIsoDisplay(f.expectedDate),
    formatIsoDisplay(f.loadedAt),
    f.status,
    f.delayHours ?? 0,
    f.rowCount ?? null,
  ]);
  const feedWs = buildStyledSheet(XLSX, feedHeaders, feedRows, [7, 8]);
  XLSX.utils.book_append_sheet(wb, feedWs, 'Feed Status');

  const historyHeaders = [
    'Feed Name',
    'Type',
    'Cycle',
    'Source',
    'Expected Date',
    'Loaded At',
    'Status',
    'Delay (Hours)',
    'Row Count',
  ];
  const historyRows = history.map((h) => [
    h.feedName,
    h.type,
    h.cycle,
    h.source,
    formatIsoDisplay(h.expectedDate),
    formatIsoDisplay(h.loadedAt),
    h.status,
    h.delayHours,
    h.rowCount ?? null,
  ]);
  const historyWs = buildStyledSheet(XLSX, historyHeaders, historyRows, [7, 8]);
  XLSX.utils.book_append_sheet(wb, historyWs, 'Integration History');

  appendContextSheet(XLSX, wb, ctx);
  const fileName = buildExportFileName('IntegrationPipeline', ctx.rawCycle, 'xlsx');
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export async function exportReadinessReportPdf(
  readiness: DataReviewReadinessResponse,
  auditLog: CycleAuditEntry[],
  ctx: ExportContextBlock
): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const drawFooter = (pageNum: number, totalPages?: number) => {
    doc.setDrawColor(224, 227, 236);
    doc.line(margin, pageH - 13, pageW - margin, pageH - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(90, 96, 120);
    doc.text(`Generated by ${ctx.generatedBy} on ${ctx.generatedOn}`, margin, pageH - 8);
    if (totalPages) {
      doc.text(`Page ${pageNum} of ${totalPages}`, pageW - margin, pageH - 8, { align: 'right' });
    }
  };

  let y = 0;
  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // Header Banner
  doc.setFillColor(15, 14, 154);
  doc.rect(0, 0, pageW, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('Demand Planner — Data Readiness Report', margin, 15);

  const statusText = readiness.signedOff
    ? `Signed off by ${readiness.signoff?.signedBy || 'Planner'} on ${formatIsoDisplay(readiness.signoff?.signedAt)}`
    : 'Sign-off Pending';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(statusText, pageW - margin, 15, { align: 'right' });

  y = 32;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 96, 120);
  doc.text(formatContextLine(ctx), margin, y);
  y += 8;

  // Section 1: 6 Step Statuses
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(26, 28, 46);
  doc.text(`Readiness Steps (${readiness.completedSteps}/${readiness.totalSteps} Complete)`, margin, y);
  y += 5;

  const stepCols = [18, 70, 36, contentW - 124];
  const drawTableHeader = (cols: number[], labels: string[]) => {
    doc.setFillColor(243, 243, 251);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(26, 28, 46);
    let x = margin + 2;
    labels.forEach((lbl, i) => {
      doc.text(lbl, x, y + 4.8);
      x += cols[i];
    });
    y += 7;
  };

  const STEP_LABELS: Record<string, string> = {
    pipeline: 'Integration pipeline & schedule',
    review: 'Master & transaction review',
    validation: 'Data validation',
    innovation: 'Innovation & NPD',
    packs: 'Special & combo packs',
    signoff: 'Sign-off',
  };

  drawTableHeader(stepCols, ['Step', 'Section', 'Status', 'Detail']);
  readiness.steps.forEach((step, idx) => {
    ensureSpace(8);
    doc.setDrawColor(232, 234, 240);
    doc.rect(margin, y, contentW, 7, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(26, 28, 46);
    let x = margin + 2;
    const vals = [
      String(idx + 1),
      STEP_LABELS[step.id] || step.id,
      step.status.toUpperCase(),
      step.reason || '—',
    ];
    vals.forEach((v, i) => {
      const clipped = doc.splitTextToSize(v, stepCols[i] - 4)[0] || '';
      doc.text(clipped, x, y + 4.8);
      x += stepCols[i];
    });
    y += 7;
  });

  y += 8;
  ensureSpace(22);

  // Section 2: Checklist (System results, manual ticks, overrides)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(26, 28, 46);
  doc.text('Readiness Checklist & Overrides', margin, y);
  y += 5;

  const chkCols = [58, 28, 86, 24, contentW - 196];
  drawTableHeader(chkCols, ['Check Item', 'Type', 'System Result / Details', 'Status', 'Override (Reason, Who, When)']);
  for (const item of readiness.checklist) {
    const overrideText = item.override
      ? `${item.override.reason} — ${item.override.byUserId} (${formatIsoDisplay(item.override.at)})`
      : '—';
    const detailLines = doc.splitTextToSize(item.details || '—', chkCols[2] - 4);
    const ovLines = doc.splitTextToSize(overrideText, chkCols[4] - 4);
    const rowH = Math.max(7, Math.max(detailLines.length, ovLines.length) * 4.2 + 3);
    ensureSpace(rowH);

    doc.setDrawColor(232, 234, 240);
    doc.rect(margin, y, contentW, rowH, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(26, 28, 46);

    let x = margin + 2;
    doc.text(doc.splitTextToSize(item.label, chkCols[0] - 4)[0] || '', x, y + 4.5);
    x += chkCols[0];
    doc.text(item.isManual ? 'Manual tick' : 'System', x, y + 4.5);
    x += chkCols[1];
    doc.text(detailLines, x, y + 4.5);
    x += chkCols[2];
    doc.text(item.checked ? 'Complete' : 'Required', x, y + 4.5);
    x += chkCols[3];
    doc.text(ovLines, x, y + 4.5);
    y += rowH;
  }

  // Explicit Overrides Summary if any
  const activeOverrides = readiness.checklist.filter((c) => c.override);
  if (activeOverrides.length > 0) {
    y += 7;
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(26, 28, 46);
    doc.text(`Active Readiness Overrides (${activeOverrides.length})`, margin, y);
    y += 5;
    for (const item of activeOverrides) {
      const ov = item.override!;
      const line = `• ${item.label}: "${ov.reason}" — by ${ov.byUserId} on ${formatIsoDisplay(ov.at)}`;
      const wrapped = doc.splitTextToSize(line, contentW);
      ensureSpace(wrapped.length * 4.5 + 2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(60, 66, 87);
      doc.text(wrapped, margin + 2, y);
      y += wrapped.length * 4.5 + 1.5;
    }
  }

  // Section 3: Audit Log
  y += 7;
  ensureSpace(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(26, 28, 46);
  doc.text(`Cycle Audit Log (${auditLog.length})`, margin, y);
  y += 5;

  const auditCols = [42, 42, 42, contentW - 126];
  drawTableHeader(auditCols, ['Timestamp', 'User', 'Action', 'Note']);
  if (auditLog.length === 0) {
    ensureSpace(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 96, 120);
    doc.text('No audit log entries recorded.', margin + 2, y + 5);
    y += 7;
  } else {
    for (const entry of [...auditLog].reverse()) {
      const noteLines = doc.splitTextToSize(entry.note || '—', auditCols[3] - 4);
      const rowH = Math.max(7, noteLines.length * 4.2 + 3);
      ensureSpace(rowH);
      doc.setDrawColor(232, 234, 240);
      doc.rect(margin, y, contentW, rowH, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(26, 28, 46);
      let x = margin + 2;
      doc.text(formatIsoDisplay(entry.ts), x, y + 4.5);
      x += auditCols[0];
      doc.text(sanitizePdfText(formatAuditUser(entry.userId)), x, y + 4.5);
      x += auditCols[1];
      doc.text(sanitizePdfText(formatAuditAction(entry.action)), x, y + 4.5);
      x += auditCols[2];
      doc.text(noteLines, x, y + 4.5);
      y += rowH;
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawFooter(p, totalPages);
  }

  const fileName = buildExportFileName('ReadinessReport', ctx.rawCycle, 'pdf');
  doc.save(fileName);
  return fileName;
}
