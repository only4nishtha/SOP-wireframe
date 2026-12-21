import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Circle, Download, Trash2, Upload } from 'lucide-react';
import { Drawer } from '../layout/Drawer';
import { FeedbackStatus, FeedbackType, useFeedbackStore } from '../../store/feedbackStore';
import { useUiStore } from '../../store/uiStore';
import { exportFeedbackToExcel, importFeedbackFromExcel } from '../../utils/feedbackExcel';
import { labels } from '../../constants/labels';

const typeBadgeClass: Record<FeedbackType, string> = {
  Change: 'bg-warning-bg text-warning',
  Question: 'bg-primary-50 text-primary-700',
  'Looks good': 'bg-positive-bg text-positive',
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const FeedbackTrackerDrawer: React.FC = () => {
  const {
    isTrackerOpen,
    setTrackerOpen,
    entries,
    toggleEntryStatus,
    deleteEntry,
    mergeEntries,
  } = useFeedbackStore();
  const addToast = useUiStore((s) => s.addToast);
  const f = labels.feedback;

  const [pageFilter, setPageFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pageOptions = useMemo(() => {
    const unique = new Set<string>(entries.map((e) => e.page).filter(Boolean));
    return Array.from(unique).sort();
  }, [entries]);

  const filteredEntries = useMemo(
    () =>
      entries.filter((entry) => {
        if (pageFilter !== 'all' && entry.page !== pageFilter) return false;
        if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
        return true;
      }),
    [entries, pageFilter, statusFilter]
  );

  const openCount = useMemo(
    () => entries.filter((e) => e.status === 'Open').length,
    [entries]
  );

  const handleExport = () => {
    exportFeedbackToExcel(entries);
    addToast(f.exportedToast(entries.length), 'success');
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await importFeedbackFromExcel(file);
      const { added, skipped } = mergeEntries(parsed);
      addToast(f.importedToast(added, skipped), 'success');
    } catch {
      addToast(f.importErrorToast, 'error');
    }
  };

  return (
    <Drawer
      isOpen={isTrackerOpen}
      onClose={() => {
        setConfirmDeleteId(null);
        setTrackerOpen(false);
      }}
      title={f.trackerTitle}
    >
      <div className="space-y-4">
        <div className="rounded-card border border-primary-100 bg-primary-50/70 px-3 py-2 text-xs text-text-secondary">
          {f.localNote}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-text-secondary">
            {f.openCount(openCount, entries.length)}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-border-strong bg-surface hover:bg-primary-50 hover:border-primary-300 text-xs font-semibold text-text-primary transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{f.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-border-strong bg-surface hover:bg-primary-50 hover:border-primary-300 text-xs font-semibold text-text-primary transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{f.importExcel}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleImportChange}
              className="hidden"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="feedback-filter-page"
              className="block text-2xs font-semibold text-text-secondary mb-1"
            >
              {f.filterPageLabel}
            </label>
            <select
              id="feedback-filter-page"
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value)}
              className="w-full rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">{f.allPages}</option>
              {pageOptions.map((page) => (
                <option key={page} value={page}>
                  {page}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="feedback-filter-status"
              className="block text-2xs font-semibold text-text-secondary mb-1"
            >
              {f.filterStatusLabel}
            </label>
            <select
              id="feedback-filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | FeedbackStatus)}
              className="w-full rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">{f.allStatuses}</option>
              <option value="Open">{f.statuses.Open}</option>
              <option value="Done">{f.statuses.Done}</option>
            </select>
          </div>
        </div>

        {entries.length === 0 ? (
          <p className="text-xs text-text-secondary text-center py-8 border border-dashed border-border rounded-card">
            {f.emptyState}
          </p>
        ) : filteredEntries.length === 0 ? (
          <p className="text-xs text-text-secondary text-center py-8 border border-dashed border-border rounded-card">
            {f.filteredEmptyState}
          </p>
        ) : (
          <ul className="space-y-3">
            {filteredEntries.map((entry) => {
              const isDone = entry.status === 'Done';
              const isConfirming = confirmDeleteId === entry.id;
              return (
                <li
                  key={entry.id}
                  className={`rounded-card border p-3 space-y-2 ${
                    isDone ? 'border-border bg-bg-page/70 opacity-85' : 'border-border bg-surface'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-2xs font-semibold ${
                          typeBadgeClass[entry.type]
                        }`}
                      >
                        {entry.type}
                      </span>
                      <span className="text-2xs font-semibold text-primary-700 bg-primary-50 border border-primary-100 px-1.5 py-0.5 rounded">
                        {entry.version}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleEntryStatus(entry.id)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-semibold border transition-colors ${
                        isDone
                          ? 'bg-positive-bg text-positive border-positive/30 hover:opacity-90'
                          : 'bg-surface text-text-secondary border-border-strong hover:border-primary-500 hover:text-primary-700'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      ) : (
                        <Circle className="w-3 h-3 shrink-0" />
                      )}
                      <span>{isDone ? f.statuses.Done : f.statuses.Open}</span>
                    </button>
                  </div>

                  <p className="text-xs text-text-primary whitespace-pre-wrap break-words leading-snug">
                    {entry.comment}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border">
                    <div className="text-2xs text-text-secondary min-w-0">
                      <span className="font-semibold text-text-primary">{entry.page}</span>
                      {entry.section ? ` · ${entry.section}` : ''}
                      <span className="block sm:inline sm:before:content-['·'] sm:before:mx-1">
                        {entry.author} · {formatDateTime(entry.createdAt)}
                      </span>
                    </div>

                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <span className="text-2xs font-semibold text-negative">
                          {f.confirmDeletePrompt}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            deleteEntry(entry.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-0.5 rounded-sm bg-negative text-surface text-2xs font-semibold hover:opacity-90"
                        >
                          {f.confirmDeleteYes}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded-sm border border-border-strong bg-surface text-text-secondary text-2xs font-semibold hover:bg-bg-page"
                        >
                          {f.confirmDeleteCancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        aria-label={f.delete}
                        className="inline-flex items-center gap-1 text-2xs font-medium text-text-secondary hover:text-negative transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{f.delete}</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Drawer>
  );
};
