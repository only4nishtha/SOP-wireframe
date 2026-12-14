import React from 'react';
import { ScenarioStatus } from '../../types';
import { labels } from '../../constants/labels';

interface StatusBadgeProps {
  status: ScenarioStatus;
}

export const STATUS_PILL_CLASS =
  'inline-flex items-center h-5 px-2 rounded-full text-[10px] font-bold tracking-wide leading-none';

/**
 * StatusBadge – pill-shaped status indicator.
 * Committed → positive tones (tinted bg + darker text >= 4.5:1 contrast)
 * Saved → warning tones (tinted bg + darker text >= 4.5:1 contrast)
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const isCommitted = status === 'committed';

  return (
    <span
      className={`${STATUS_PILL_CLASS} ${
        isCommitted
          ? 'bg-positive-bg text-[#166E46]'
          : 'bg-warning-bg text-[#8A5800]'
      }`}
    >
      {isCommitted ? labels.status.committed : labels.status.saved}
    </span>
  );
};
