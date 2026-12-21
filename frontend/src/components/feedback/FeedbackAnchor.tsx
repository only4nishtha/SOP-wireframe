import React from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { useFeedbackStore } from '../../store/feedbackStore';
import { labels } from '../../constants/labels';

interface FeedbackAnchorProps {
  page: string;
  section: string;
  children: React.ReactNode;
  className?: string;
}

export const FeedbackAnchor: React.FC<FeedbackAnchorProps> = ({
  page,
  section,
  children,
  className = '',
}) => {
  const isFeedbackMode = useFeedbackStore((s) => s.isFeedbackMode);
  const openFeedbackForm = useFeedbackStore((s) => s.openFeedbackForm);

  return (
    <div
      className={`relative min-w-0 ${
        isFeedbackMode ? 'rounded-card ring-1 ring-primary-300 ring-offset-2 ring-offset-bg-page' : ''
      } ${className}`}
    >
      {children}
      {isFeedbackMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openFeedbackForm({ page, section });
          }}
          aria-label={labels.feedback.addButtonAria(section)}
          title={labels.feedback.addButtonAria(section)}
          className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-primary-700 hover:bg-primary-600 text-surface text-2xs font-semibold shadow-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{labels.feedback.addButton}</span>
        </button>
      )}
    </div>
  );
};
