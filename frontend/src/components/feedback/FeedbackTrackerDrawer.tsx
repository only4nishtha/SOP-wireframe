import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Download, Pencil, Send, Trash2 } from 'lucide-react';
import { Drawer } from '../layout/Drawer';
import {
  FeedbackStatus,
  FeedbackType,
  isEntryPending,
  useFeedbackStore,
} from '../../store/feedbackStore';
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
    toggleEntryStatus,
    updateEntryComment,
    deleteEntry,
    syncPending,
  } = useFeedbackStore();
  const addToast = useUiStore((s) => s.addToast);
  const f = labels.feedback;
  const syncEnabled = isFeedbackSyncEnabled();

  const [pageFilter, setPageFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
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
        if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
        return true;
      }),
    [entries, pageFilter, statusFilter]
  );

  const openCount = useMemo(
    () => entries.filter((e) => e.status === 'Open').length,
    [entries]
  );

  const pendingCount = useMemo(
    () => entries.filter(isEntryPending).length,
    [entries]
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

  const handleSendNow = async () => {
    const countToSend = pendingCount;
    const result = await syncPending();
    if (result === 'synced') {
      addToast(f.sentToast(countToSend), 'success');
    } else if (result === 'failed') {
      addToast(f.sendFailedToast, 'error');
    }
  };

  const handleSaveEdit = (id: string) => {
    if (!editingComment.trim()) return;
    updateEntryComment(id, editingComment);
    setEditingId(null);
    setEditingComment('');
  };

  return (
    <Drawer
      isOpen={isTrackerOpen}
      onClose={handleClose}
      title={f.trackerTitle}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="w-full sm:w-auto px-4 py-2 rounded-sm bg-primary-700 hover:bg-primary-600 text-surface text-xs font-semibold transition-colors"
          >
            {f.done}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-card border border-primary-100 bg-primary-50/70 px-3 py-2 text-xs text-text-secondary">
          {syncEnabled ? f.syncNote : f.localNote}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-text-secondary">
              {f.openCount(openCount, entries.length)}
            </span>
            {syncEnabled && (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold ${
                  pendingCount > 0
                    ? 'bg-warning-bg text-warning'
                    : 'bg-positive-bg text-positive'
                }`}
              >
                {pendingCount > 0 ? f.pendingCount(pendingCount) : f.allSent}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {syncEnabled ? (
              <button
                type="button"
                onClick={handleSendNow}
                disabled={isSyncing || pendingCount === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-primary-700 bg-primary-700 hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-surface transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSyncing ? f.sending : f.sendNow}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-border-strong bg-surface hover:bg-primary-50 hover:border-primary-300 text-xs font-semibold text-text-primary transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{f.exportExcel}</span>
              </button>
            )}
          </div>
        </div>

        {syncEnabled && lastSyncFailed && (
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
              const isEditing = editingId === entry.id;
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
