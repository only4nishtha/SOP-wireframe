import React from 'react';
import { MessageSquarePlus, X } from 'lucide-react';
import { useFeedbackStore } from '../../store/feedbackStore';
import { useUiStore } from '../../store/uiStore';
import { labels } from '../../constants/labels';

export const FeedbackModeBar: React.FC = () => {
  const isFeedbackMode = useFeedbackStore((s) => s.isFeedbackMode);
  const isSyncing = useFeedbackStore((s) => s.isSyncing);
  const setFeedbackMode = useFeedbackStore((s) => s.setFeedbackMode);
  const setTrackerOpen = useFeedbackStore((s) => s.setTrackerOpen);
  const syncPending = useFeedbackStore((s) => s.syncPending);
  const entryCount = useFeedbackStore((s) => s.entries.length);
  const addToast = useUiStore((s) => s.addToast);
  const f = labels.feedback;

  if (!isFeedbackMode) return null;

  const handleDone = async () => {
    if (isSyncing) return;
    if (entryCount === 0) {
      setFeedbackMode(false);
      return;
    }
    const result = await syncPending();
    if (result.status === 'synced') {
      addToast(f.sentToast(result.count), 'success');
      setFeedbackMode(false);
    } else if (result.status === 'skipped') {
      setFeedbackMode(false);
    } else {
      addToast(f.sendFailedToast, 'error');
    }
  };

  return (
    <div className="fixed bottom-16 md:bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)]">
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-900 text-surface shadow-dock border border-primary-700 text-xs whitespace-nowrap">
        <MessageSquarePlus className="w-3.5 h-3.5 shrink-0 text-primary-100" />
        <span className="font-medium hidden sm:inline">{f.modeBarActive}</span>
        <button
          type="button"
          onClick={() => setTrackerOpen(true)}
          className="px-2.5 py-0.5 rounded-full bg-surface text-primary-700 font-semibold hover:bg-primary-50 transition-colors"
        >
          {f.modeBarTracker(entryCount)}
        </button>
        <button
          type="button"
          onClick={handleDone}
          disabled={isSyncing}
          aria-label={f.modeBarDone}
          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-primary-700 hover:bg-primary-600 disabled:opacity-60 disabled:cursor-wait text-surface font-medium transition-colors"
        >
          <X className="w-3 h-3" />
          <span>{isSyncing ? f.sending : f.modeBarDone}</span>
        </button>
      </div>
    </div>
  );
};
