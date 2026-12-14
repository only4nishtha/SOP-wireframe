import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useDataReviewReadiness } from '../../hooks/useDataReview';
import { DATA_REVIEW_TOTAL_STEPS } from '../../constants/dataReviewSections';
import { labels } from '../../constants/labels';
import { Tooltip } from '../common/Tooltip';

export const ReadinessChip: React.FC = () => {
  const navigate = useNavigate();
  const { data: readiness } = useDataReviewReadiness();

  const steps = readiness?.steps ?? [];
  const totalSteps = steps.length || DATA_REVIEW_TOTAL_STEPS;
  const completedSteps = steps.filter((s) => s.status === 'complete').length;
  const isSignedOff = readiness?.signedOff ?? false;
  const percentage = Math.round((completedSteps / totalSteps) * 100);
  const isComplete = totalSteps > 0 && completedSteps === totalSteps;

  const l = labels.header.readiness;
  const tooltipText = l.tooltip(completedSteps, totalSteps);
  const ariaLabel = l.ariaLabel(completedSteps, totalSteps, percentage, isSignedOff);

  const handleClick = () => {
    navigate('/data-review');
  };

  return (
    <Tooltip content={tooltipText} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={handleClick}
        aria-label={ariaLabel}
        className="flex items-center gap-1.5 px-1.5 py-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
      >
        <span
          aria-hidden="true"
          className={`w-[72px] h-[14px] rounded-full border p-[2px] flex items-center gap-[2px] ${
            isComplete ? 'border-header-positive/80' : 'border-white/50'
          }`}
        >
          {Array.from({ length: totalSteps }).map((_, idx) => {
            const isFilled = idx < completedSteps;
            const segmentColor = isComplete
              ? 'bg-header-positive'
              : isFilled
                ? 'bg-white'
                : 'bg-white/25';
            return (
              <span
                key={idx}
                className={`flex-1 h-full rounded-[2px] first:rounded-l-full last:rounded-r-full transition-colors ${segmentColor}`}
              />
            );
          })}
        </span>
        <span
          className={`text-[11px] font-bold leading-none tabular-nums ${
            isComplete ? 'text-header-positive' : 'text-white'
          }`}
        >
          {l.fraction(completedSteps, totalSteps)}
        </span>
      </button>
    </Tooltip>
  );
};

