import React from 'react';
import { Tooltip } from '../common/Tooltip';

interface HeaderIconButtonProps {
  icon: React.ReactNode;
  tooltip: string;
  tooltipAlign?: 'center' | 'right' | 'left';
  hideTooltip?: boolean;
  onClick: () => void;
  active?: boolean;
  badge?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * HeaderIconButton – circular icon buttons in the sticky header.
 * White with a subtle border at rest; lighter primary fill when active.
 * Tooltip appears below on hover/focus and stays inside the viewport.
 */
export const HeaderIconButton: React.FC<HeaderIconButtonProps> = ({
  icon,
  tooltip,
  tooltipAlign = 'center',
  hideTooltip = false,
  onClick,
  active = false,
  badge,
  disabled = false,
  ariaLabel,
}) => {
  return (
    <Tooltip content={hideTooltip ? '' : tooltip} align={tooltipAlign}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel || tooltip}
        className={`relative w-8 h-8 min-[1500px]:w-9 min-[1500px]:h-9 flex items-center justify-center rounded-full border transition-all shadow-sm ${
          active
            ? 'bg-white text-primary-700 border-white/80'
            : 'bg-white/15 text-white border-white/30 hover:bg-white/25 hover:border-white/50'
        } disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        {icon}
        {badge}
      </button>
    </Tooltip>
  );
};
