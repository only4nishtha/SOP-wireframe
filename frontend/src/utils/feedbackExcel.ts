import * as XLSX from 'xlsx';
import type { FeedbackEntry, FeedbackStatus, FeedbackType } from '../store/feedbackStore';

const SHEET_NAME = 'Feedback';

const HEADERS = [
  'ID',
  'Date/Time',
  'Page',
  'Section',
  'Version',
  'Name',
  'Type',
  'Comment',
  'Status',
] as const;

function normalizeType(value: unknown): FeedbackType {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'question') return 'Question';
  if (s === 'looks good' || s === 'looksgood') return 'Looks good';
  return 'Change';
}

function normalizeStatus(value: unknown): FeedbackStatus {
  const s = String(value ?? '').trim().toLowerCase();
  return s === 'done' ? 'Done' : 'Open';
}

export function exportFeedbackToExcel(entries: FeedbackEntry[]): void {
  const rows = entries.map((e) => [
    e.id,
    e.createdAt,
    e.page,
    e.section,
    e.version,
    e.author,
    e.type,
    e.comment,
    e.status,
  ]);

  const ws = XLSX.utils.aoa_to_sheet([Array.from(HEADERS), ...rows]);
  ws['!cols'] = [
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
    { wch: 22 },
    { wch: 10 },
    { wch: 18 },
    { wch: 14 },
    { wch: 48 },
    { wch: 10 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, SHEET_NAME);

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `wireframe-feedback-${dateStamp}.xlsx`);
}

export async function importFeedbackFromExcel(file: File): Promise<FeedbackEntry[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames.includes(SHEET_NAME) ? SHEET_NAME : wb.SheetNames[0];
  if (!sheetName) return [];

  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

  const entries: FeedbackEntry[] = [];
  for (const row of rawRows) {
    const id = String(row['ID'] ?? row['id'] ?? '').trim();
    const comment = String(row['Comment'] ?? row['comment'] ?? '').trim();
    if (!id || !comment) continue;

    entries.push({
      id,
      createdAt: String(row['Date/Time'] ?? row['createdAt'] ?? new Date().toISOString()).trim(),
      page: String(row['Page'] ?? row['page'] ?? '').trim(),
      section: String(row['Section'] ?? row['section'] ?? '').trim(),
      version: String(row['Version'] ?? row['version'] ?? '').trim(),
      author: String(row['Name'] ?? row['author'] ?? '').trim(),
      type: normalizeType(row['Type'] ?? row['type']),
      comment,
      status: normalizeStatus(row['Status'] ?? row['status']),
    });
  }

  return entries;
}
