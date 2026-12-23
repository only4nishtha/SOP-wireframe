import React, { useMemo, useState } from 'react';
import { Download, Pencil, Send, Trash2 } from 'lucide-react';
import { Drawer } from '../layout/Drawer';
import { FeedbackType, useFeedbackStore } from '../../store/feedbackStore';
import { useUiStore } from '../../store/uiStore';
import { exportFeedbackToExcel } from '../../utils/feedbackExcel';
import { isFeedbackSyncEnabled } from '../../config/feedbackSync';
import { labels } from '../../constants/labels';

const typeBadgeClass: Record<FeedbackType, string> = {
  Change: 'bg-warning-bg text-warning',
  Question: 'bg-primary-50 text-primary-700',
  'Looks good': 'bg-positive-bg text-positive',
};

export const FeedbackTrackerDrawer: React.FC = () => {
  const {
    isTrackerOpen,
    setTrackerOpen,
    entries,
    isSyncing,
    lastSyncFailed,
    updateEntryComment,
    deleteEntry,
    submitPending,
  } = useFeedbackStore();
  const addToast = useUiStore((s) => s.addToast);
  const f = labels.feedback;
  const syncEnabled = isFeedbackSyncEnabled();

  const [pageFilter, setPageFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingComment, setEditingComment] = useState('');

  const pageOptions = useMemo(() => {
    const unique = new Set<string>(entries.map((e) => e.page).filter(Boolean));
    return Array.from(unique).sort();
  }, [entries]);

  const filteredEntries = useMemo(
    () =>
      entries.filter((entry) => {
        if (pageFilter !== 'all' && entry.page !== pageFilter) return false;
        return true;
      }),
    [entries, pageFilter]
  );

  const handleClose = () => {
    setConfirmDeleteId(null);
    setEditingId(null);
    setEditingComment('');
    setTrackerOpen(false);
  };

  const handleExport = () => {
    exportFeedbackToExcel(entries);
    addToast(f.exportedToast(entries.length), 'success');
  };

  const handleSaveEdit = (id: string) => {
    if (!editingComment.trim()) return;
    updateEntryComment(id, editingComment);
    setEditingId(null);
    setEditingComment('');
  };

  const submitLabel = isSyncing
    ? f.sending
    : entries.length > 0
      ? f.submitCount(entries.length)
      : f.submit;

  return (
    <Drawer
      isOpen={isTrackerOpen}
      onClose={handleClose}
      title={f.trackerTitle}
      footer={
        <button
          type="button"
          onClick={submitPending}
          disabled={isSyncing || entries.length === 0}
          className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-sm bg-primary-700 hover:bg-primary-600 disabled:opacity-50 text-surface text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary-500 ${
            isSyncing ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
          }`}
        >
          <Send className="w-3.5 h-3.5 shrink-0" />
          <span>{submitLabel}</span>
        </button>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-text-secondary">
          {syncEnabled ? f.syncNote : f.localNote}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold ${
              entries.length > 0
                ? 'bg-warning-bg text-warning'
                : 'bg-positive-bg text-positive'
            }`}
          >
            {f.pendingCount(entries.length)}
          </span>
        </div>

        {lastSyncFailed && entries.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-negative/30 bg-bg-page px-3 py-2 text-xs text-negative">
            <span className="min-w-0">{f.syncFailedNote}</span>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{f.downloadBackup}</span>
            </button>
          </div>
        )}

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
              const isConfirming = confirmDeleteId === entry.id;
              const isEditing = editingId === entry.id;
              return (
                <li
                  key={entry.id}
                  className="rounded-card border border-border bg-surface p-3 space-y-2"
                >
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

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editingComment}
                        onChange={(e) => setEditingComment(e.target.value)}
                        className="w-full rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-y"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditingComment('');
                          }}
                          className="px-2.5 py-1 rounded-sm border border-border-strong bg-surface text-2xs font-semibold text-text-secondary hover:bg-bg-page"
                        >
                          {f.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(entry.id)}
                          disabled={!editingComment.trim()}
                          className="px-2.5 py-1 rounded-sm bg-primary-700 hover:bg-primary-600 disabled:opacity-50 text-2xs font-semibold text-surface"
                        >
                          {f.saveEdit}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-text-primary whitespace-pre-wrap break-words leading-snug">
                      {entry.comment}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border">
                    <div className="text-2xs text-text-secondary min-w-0">
                      <span className="font-semibold text-text-primary">{entry.page}</span>
                      {entry.section ? ` · ${entry.section}` : ''}
                      <span className="block sm:inline sm:before:content-['·'] sm:before:mx-1">
                        {entry.name} · {entry.date} {entry.time}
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
                      <div className="inline-flex items-center gap-2.5 shrink-0">
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setEditingId(entry.id);
                              setEditingComment(entry.comment);
                            }}
                            aria-label={f.edit}
                            className="inline-flex items-center gap-1 text-2xs font-medium text-text-secondary hover:text-primary-700 transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{f.edit}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          aria-label={f.delete}
                          className="inline-flex items-center gap-1 text-2xs font-medium text-text-secondary hover:text-negative transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{f.delete}</span>
                        </button>
                      </div>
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
