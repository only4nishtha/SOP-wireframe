import React from 'react';
import { useTableStore } from '../../store/tableStore';
import { useFeedbackStore } from '../../store/feedbackStore';

interface ScrollRegionProps {
  children: React.ReactNode;
  className?: string;
  hasBottomDock?: boolean;
  bottomDockPadding?: number;
}

export const ScrollRegion: React.FC<ScrollRegionProps> = ({
  children,
  className = '',
  hasBottomDock = false,
  bottomDockPadding = 0,
}) => {
  const dockHeight = useTableStore((s) => s.dockHeight);
  const isFeedbackMode = useFeedbackStore((s) => s.isFeedbackMode);
  const basePad = bottomDockPadding > 0 ? bottomDockPadding : hasBottomDock ? dockHeight : 0;
  const resolvedPad = Math.max(basePad, isFeedbackMode ? 64 : 0);
  return (
    <main
      style={resolvedPad > 0 ? { paddingBottom: `${resolvedPad + 24}px` } : undefined}
      className={`flex-1 w-full min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 md:px-6 py-4 space-y-4 ${
        resolvedPad > 0 ? '' : 'pb-12'
      } ${className}`}
    >
      <div className="max-w-[var(--page-max-width)] mx-auto space-y-4 min-w-0">
        {children}
      </div>
    </main>
  );
};

