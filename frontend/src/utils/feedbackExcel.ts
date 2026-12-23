import * as XLSX from 'xlsx';
import type { FeedbackEntry } from '../store/feedbackStore';

const SHEET_NAME = 'Feedback';

const HEADERS = [
  'ID',
  'Date',
  'Time',
  'Page',
  'Section',
  'Version',
  'Name',
  'Type',
  'Comment',
  'Status',
] as const;

export function exportFeedbackToExcel(entries: FeedbackEntry[]): void {
  const rows = entries.map((e) => [
    e.id,
    e.date,
    e.time,
    e.page,
    e.section,
    e.version,
    e.name,
    e.type,
    e.comment,
    e.status,
  ]);

  const ws = XLSX.utils.aoa_to_sheet([Array.from(HEADERS), ...rows]);
  ws['!cols'] = [
    { wch: 36 },
    { wch: 12 },
    { wch: 10 },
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
