import React, { useEffect, useState } from 'react';
import { Modal } from '../layout/Modal';
import {
  FeedbackType,
  useFeedbackStore,
} from '../../store/feedbackStore';
import { isFeedbackSyncEnabled } from '../../config/feedbackSync';
import { useUiStore } from '../../store/uiStore';
import { CURRENT_VERSION } from '../../constants/changelog';
import { labels } from '../../constants/labels';

const FEEDBACK_TYPES: FeedbackType[] = ['Change', 'Question', 'Looks good'];

function typeLabel(type: FeedbackType): string {
  if (type === 'Change') return labels.feedback.types.change;
  if (type === 'Question') return labels.feedback.types.question;
  return labels.feedback.types.looksGood;
}

export const FeedbackFormModal: React.FC = () => {
  const { draftTarget, authorName, closeFeedbackForm, addEntry } = useFeedbackStore();
  const addToast = useUiStore((s) => s.addToast);
  const f = labels.feedback;

  const [name, setName] = useState(authorName);
  const [type, setType] = useState<FeedbackType>('Change');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (draftTarget) {
      setName(authorName);
      setType('Change');
      setComment('');
      setError(null);
    }
  }, [draftTarget, authorName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTarget) return;
    if (!name.trim()) {
      setError(f.nameRequired);
      return;
    }
    if (!comment.trim()) {
      setError(f.commentRequired);
      return;
    }
    addEntry({
      page: draftTarget.page,
      section: draftTarget.section,
      name,
      type,
      comment,
    });
    addToast(isFeedbackSyncEnabled() ? f.savedSyncToast : f.savedToast, 'success');
  };

  return (
    <Modal isOpen={!!draftTarget} onClose={closeFeedbackForm} title={f.formTitle}>
      {draftTarget && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary bg-primary-50 border border-primary-100 rounded-card px-3 py-2">
            <span className="font-semibold text-primary-700">{draftTarget.page}</span>
            <span>·</span>
            <span className="font-medium text-text-primary">{draftTarget.section}</span>
            <span>·</span>
            <span className="px-1.5 py-0.5 rounded bg-surface border border-border text-2xs font-semibold text-primary-700">
              {CURRENT_VERSION}
            </span>
          </div>

          <div>
            <label
              htmlFor="feedback-author-name"
              className="block text-xs font-semibold text-text-primary mb-1"
            >
              {f.nameLabel} <span className="text-negative">*</span>
            </label>
            <input
              id="feedback-author-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={f.namePlaceholder}
              className="w-full rounded-sm border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-700"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-text-primary mb-1.5">
              {f.typeLabel}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {FEEDBACK_TYPES.map((option) => {
                const active = type === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setType(option)}
                    className={`px-2.5 py-1.5 rounded-sm border text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary-700 border-primary-700 text-surface'
                        : 'bg-surface border-border-strong text-text-secondary hover:bg-primary-50 hover:text-primary-700'
                    }`}
                  >
                    {typeLabel(option)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="feedback-comment"
              className="block text-xs font-semibold text-text-primary mb-1"
            >
              {f.commentLabel} <span className="text-negative">*</span>
            </label>
            <textarea
              id="feedback-comment"
              rows={4}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                if (error) setError(null);
              }}
              placeholder={f.commentPlaceholder}
              className="w-full rounded-sm border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-700 resize-y"
            />
          </div>

          {error && <p className="text-xs font-medium text-negative">{error}</p>}

          <p className="text-xs text-text-secondary">
            {isFeedbackSyncEnabled() ? f.syncNote : f.localNote}
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeFeedbackForm}
              className="px-3.5 py-2 rounded-sm border border-border-strong bg-surface text-xs font-semibold text-text-secondary hover:bg-bg-page transition-colors"
            >
              {f.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-sm bg-primary-700 hover:bg-primary-600 text-surface text-xs font-semibold transition-colors"
            >
              {f.save}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
