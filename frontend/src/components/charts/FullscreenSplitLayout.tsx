/**
 * FullscreenSplitLayout
 * Generic fullscreen overlay: chart on top, planning table dock at the bottom.
 * No absolute/fixed overlap — pure flex-col inside a fixed viewport overlay.
 *
 * Usage:
 *   <FullscreenSplitLayout title="…" onClose={…} tableSlot={<BottomDockInline …/>}>
 *     <MyChart />
 *   </FullscreenSplitLayout>
 */
import React, { useEffect, useRef, useCallback, useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_DOCK_HEIGHT, useTableStore } from '../../store/tableStore';
import { DockResizeHandle } from '../table/DockResizeHandle';

interface FullscreenSplitLayoutProps {
  title: string;
  onClose: () => void;
  /** Optional header controls (drill toolbar, etc.) rendered beside the title */
  headerAction?: React.ReactNode;
  /** The chart canvas (will fill the top flex area) */
  children: React.ReactNode;
  /** The table dock rendered in the bottom panel */
  tableSlot: React.ReactNode;
  /** Whether the table panel starts collapsed */
  defaultTableCollapsed?: boolean;
}

export const FullscreenSplitLayout: React.FC<FullscreenSplitLayoutProps> = ({
  title,
  onClose,
  headerAction,
  children,
  tableSlot,
  defaultTableCollapsed = false,
}) => {
  const [tableCollapsed] = useState(defaultTableCollapsed);
  const { dockHeight, setDockHeight } = useTableStore();
  const chartRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  const computeMaxTableHeight = useCallback(() => {
    const headerH = headerRef.current?.getBoundingClientRect().height ?? 45;
    // Min chart height is 220px, handle is 6px
    return Math.max(140, window.innerHeight - headerH - 6 - 220);
  }, []);

  const [maxTableHeight, setMaxTableHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? computeMaxTableHeight() : 500
  );

  useEffect(() => {
    const onResize = () => {
      const nextMax = computeMaxTableHeight();
      setMaxTableHeight(nextMax);
      if (dockHeight > nextMax) {
        setDockHeight(nextMax);
      } else if (dockHeight < 140) {
        setDockHeight(140);
      }
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [computeMaxTableHeight, dockHeight, setDockHeight]);

  const effectiveTableHeight = Math.min(maxTableHeight, Math.max(140, dockHeight));

  // ESC → close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Notify ECharts instances to resize whenever the chart area size changes
  const dispatchResize = useCallback(() => {
    // ECharts listens to window resize; dispatching a resize event is the
    // cleanest way to trigger chart.resize() without direct chart refs.
    window.dispatchEvent(new Event('resize'));
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    const ro = new ResizeObserver(dispatchResize);
    ro.observe(chartRef.current);
    // initial trigger after mount
    dispatchResize();
    return () => ro.disconnect();
  }, [dispatchResize]);

  // Also trigger resize when table collapses/expands
  useEffect(() => {
    // small delay so layout paint finishes first
    const t = setTimeout(dispatchResize, 150);
    return () => clearTimeout(t);
  }, [tableCollapsed, dispatchResize]);

  return (
    // Full-viewport fixed overlay, sitting above the sticky header (z-40)
    <div
      className="fixed inset-0 h-screen-dvh z-40 bg-bg-page flex flex-col"
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      {/* ── Chart header ─────────────────────────────────────────────── */}
      <div ref={headerRef} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-surface shrink-0 select-none">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h2 className="text-sm font-semibold text-text-primary tracking-tight truncate">
            {title}
          </h2>
          {headerAction && (
            <div className="flex items-center min-w-0 flex-wrap">{headerAction}</div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit fullscreen"
          title="Exit fullscreen (Esc)"
          className="w-7 h-7 flex items-center justify-center rounded-card hover:bg-primary-50 text-text-secondary hover:text-primary-700 transition-colors border border-transparent hover:border-border shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ── Chart area ───────────────────────────────────────────────── */}
      <div
        ref={chartRef}
        className="bg-surface relative flex-1 min-h-[15.75rem]"
      >
        {/* Inner wrapper fills the area */}
        <div className="absolute inset-0 p-3">
          {children}
        </div>
      </div>

      {/* ── Shared resize handle & Table dock ────────────────────────── */}
      {!tableCollapsed && (
        <>
          <DockResizeHandle
            height={effectiveTableHeight}
            minHeight={140}
            maxHeight={maxTableHeight}
            defaultHeight={DEFAULT_DOCK_HEIGHT}
            onChange={setDockHeight}
          />
          <div
            className="shrink-0 flex flex-col overflow-hidden bg-surface"
            style={{ height: `${effectiveTableHeight}px` }}
          >
            {tableSlot}
          </div>
        </>
      )}
    </div>
  );
};
