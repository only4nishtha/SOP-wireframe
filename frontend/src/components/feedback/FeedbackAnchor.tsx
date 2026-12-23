import React, { createContext, useContext } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { FeedbackTarget, useFeedbackStore } from '../../store/feedbackStore';
import { labels } from '../../constants/labels';

const FeedbackAnchorContext = createContext<FeedbackTarget | null>(null);

interface FeedbackInlineButtonProps {
  asSpan?: boolean;
  className?: string;
}

export const FeedbackInlineButton: React.FC<FeedbackInlineButtonProps> = ({
  asSpan = false,
  className = '',
}) => {
  const target = useContext(FeedbackAnchorContext);
  const isFeedbackMode = useFeedbackStore((s) => s.isFeedbackMode);
  const openFeedbackForm = useFeedbackStore((s) => s.openFeedbackForm);

  if (!isFeedbackMode || !target) return null;

  const sharedClass = `inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-700 hover:bg-primary-600 text-surface text-2xs font-semibold shadow-card transition-colors shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${className}`;
  const aria = labels.feedback.addButtonAria(target.section);

  const trigger = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openFeedbackForm(target);
  };

  if (asSpan) {
    return (
      <span
        role="button"
        tabIndex={0}
        onClick={trigger}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') trigger(e);
        }}
        aria-label={aria}
        title={aria}
        className={sharedClass}
      >
        <MessageSquarePlus className="w-3 h-3 shrink-0" />
        <span className="hidden sm:inline">{labels.feedback.addButton}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={trigger}
      aria-label={aria}
      title={aria}
      className={sharedClass}
    >
      <MessageSquarePlus className="w-3 h-3 shrink-0" />
      <span className="hidden sm:inline">{labels.feedback.addButton}</span>
    </button>
  );
};

interface FeedbackAnchorProps {
  page: string;
  section: string;
  children: React.ReactNode;
  className?: string;
  inline?: boolean;
}

export const FeedbackAnchor: React.FC<FeedbackAnchorProps> = ({
  page,
  section,
  children,
  className = '',
  inline = false,
}) => {
  const isFeedbackMode = useFeedbackStore((s) => s.isFeedbackMode);
  const openFeedbackForm = useFeedbackStore((s) => s.openFeedbackForm);

  return (
    <FeedbackAnchorContext.Provider value={{ page, section }}>
      <div
        className={`relative min-w-0 ${
          isFeedbackMode ? 'rounded-card ring-1 ring-primary-300 ring-offset-2 ring-offset-bg-page' : ''
        } ${className}`}
      >
        {isFeedbackMode && !inline && (
          <div className="flex justify-end mb-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openFeedbackForm({ page, section });
              }}
              aria-label={labels.feedback.addButtonAria(section)}
              title={labels.feedback.addButtonAria(section)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-700 hover:bg-primary-600 text-surface text-2xs font-semibold shadow-card transition-colors shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <MessageSquarePlus className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">{labels.feedback.addButton}</span>
            </button>
          </div>
        )}
        {children}
      </div>
    </FeedbackAnchorContext.Provider>
  );
};
