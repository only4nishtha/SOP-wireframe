import React from 'react';
import { useTableStore } from '../../store/tableStore';

interface ScrollRegionProps {
  children: React.ReactNode;
  className?: string;
  hasBottomDock?: boolean;
}

export const ScrollRegion: React.FC<ScrollRegionProps> = ({
  children,
  className = '',
  hasBottomDock = false,
}) => {
  const dockHeight = useTableStore((s) => s.dockHeight);
  return (
    <main
      style={hasBottomDock ? { paddingBottom: `${dockHeight + 24}px` } : undefined}
      className={`flex-1 w-full min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 md:px-6 py-4 space-y-4 ${
        hasBottomDock ? '' : 'pb-12'
      } ${className}`}
    >
      <div className="max-w-[var(--page-max-width)] mx-auto space-y-4 min-w-0">
        {children}
      </div>
    </main>
  );
};

