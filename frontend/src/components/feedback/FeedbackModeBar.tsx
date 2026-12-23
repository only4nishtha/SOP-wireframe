import React from 'react';
import { MessageSquarePlus, Send, X } from 'lucide-react';
import { useFeedbackStore } from '../../store/feedbackStore';
import { labels } from '../../constants/labels';

export const FeedbackModeBar: React.FC = () => {
  const isFeedbackMode = useFeedbackStore((s) => s.isFeedbackMode);
  const isSyncing = useFeedbackStore((s) => s.isSyncing);
  const setTrackerOpen = useFeedbackStore((s) => s.setTrackerOpen);
  const submitPending = useFeedbackStore((s) => s.submitPending);
  const entryCount = useFeedbackStore((s) => s.entries.length);
  const f = labels.feedback;

  if (!isFeedbackMode) return null;

  const hasPending = entryCount > 0;
  const actionLabel = isSyncing ? f.sending : hasPending ? f.submit : f.exit;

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
          onClick={submitPending}
          disabled={isSyncing}
          aria-label={actionLabel}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-700 hover:bg-primary-600 disabled:opacity-60 disabled:cursor-wait text-surface font-medium transition-colors"
        >
          {hasPending ? <Send className="w-3 h-3" /> : <X className="w-3 h-3" />}
          <span>{actionLabel}</span>
        </button>
      </div>
    </div>
  );
};
