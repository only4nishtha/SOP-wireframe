import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChartCard } from './ChartCard';
import { ChartExportConfig } from './ChartDownloadMenu';
import { DockResizeHandle } from '../table/DockResizeHandle';

const CHART_MIN_HEIGHT = 280;
const HANDLE_HEIGHT = 6;
const MIN_TABLE_HEIGHT = 180;
const FULLSCREEN_SPLIT_STORAGE_KEY = 'fullscreen_table_height_v1';

const TOOLBAR_HEIGHT = 44;
const CONTEXT_LINE_HEIGHT = 24;
const THEAD_HEIGHT = 30;
const COMPACT_ROW_HEIGHT = 28;
const TABLE_CHROME_BUFFER = 14;

function loadSessionTableHeight(): number | null {
  try {
    const raw = sessionStorage.getItem(FULLSCREEN_SPLIT_STORAGE_KEY);
    if (!raw) return null;
    const val = Number(raw);
    return Number.isFinite(val) && val >= MIN_TABLE_HEIGHT ? Math.round(val) : null;
  } catch {
    return null;
  }
}

function saveSessionTableHeight(height: number) {
  try {
    sessionStorage.setItem(FULLSCREEN_SPLIT_STORAGE_KEY, String(Math.round(height)));
  } catch {}
}

function computeAvailableHeight(): number {
  if (typeof window === 'undefined') return 780;
  const headerH = document.querySelector('header')?.getBoundingClientRect().height ?? 96;
  return Math.max(400, Math.floor(window.innerHeight - headerH - 16));
}

function computeIdealTableHeight(visibleRowCount: number, hasContextLine: boolean): number {
  const rowsH = Math.max(1, visibleRowCount) * COMPACT_ROW_HEIGHT;
  const contextH = hasContextLine ? CONTEXT_LINE_HEIGHT : 0;
  return TOOLBAR_HEIGHT + contextH + THEAD_HEIGHT + rowsH + TABLE_CHROME_BUFFER;
}

interface FullscreenChartFrameProps {
  title: string;
  titleSlot?: React.ReactNode;
  chartKey?: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  headerAction?: React.ReactNode;
  contextBanner?: React.ReactNode;
  exportConfig?: ChartExportConfig;
  tableSlot?: React.ReactNode;
  visibleRowCount?: number;
  hasContextLine?: boolean;
  onShowTable?: () => void;
  stackedHeader?: boolean;
}

export const FullscreenChartFrame: React.FC<FullscreenChartFrameProps> = ({
  title,
  titleSlot,
  chartKey,
  subtitle,
  onClose,
  children,
  headerAction,
  contextBanner,
  exportConfig,
  tableSlot,
  visibleRowCount = 12,
  hasContextLine = true,
  onShowTable,
  stackedHeader,
}) => {
  const [availableHeight, setAvailableHeight] = useState<number>(computeAvailableHeight);
  const [userTableHeight, setUserTableHeight] = useState<number | null>(loadSessionTableHeight);
  const chartWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setAvailableHeight(computeAvailableHeight());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const idealTableHeight = computeIdealTableHeight(visibleRowCount, hasContextLine);
  const effectiveTableHeight = userTableHeight ?? idealTableHeight;
  const maxDraggableTableHeight = Math.max(
    idealTableHeight,
    availableHeight - HANDLE_HEIGHT - CHART_MIN_HEIGHT
  );

  const chartHeight = tableSlot
    ? Math.max(CHART_MIN_HEIGHT, availableHeight - HANDLE_HEIGHT - effectiveTableHeight)
    : Math.max(CHART_MIN_HEIGHT, availableHeight);

  const handleTableHeightChange = useCallback((nextHeight: number) => {
    const clamped = Math.max(MIN_TABLE_HEIGHT, Math.round(nextHeight));
    setUserTableHeight(clamped);
    saveSessionTableHeight(clamped);
  }, []);

  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el) return;
    const notifyResize = () => {
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    };
    const ro = new ResizeObserver(notifyResize);
    ro.observe(el);
    notifyResize();
    return () => ro.disconnect();
  }, [chartHeight, chartKey]);

  return (
    <div className="w-full min-w-0 flex flex-col animate-in fade-in zoom-in-95 duration-150">
      <div ref={chartWrapperRef} style={{ height: `${chartHeight}px` }} className="w-full shrink-0">
        <ChartCard
          title={title}
          titleSlot={titleSlot}
          subtitle={subtitle}
          onToggleFullscreen={onClose}
          isFullscreen={true}
          fullscreenHeight="w-full h-full"
          headerAction={headerAction}
          contextBanner={contextBanner}
          exportConfig={exportConfig}
          onShowTable={!tableSlot ? onShowTable : undefined}
          stackedHeader={stackedHeader}
        >
          {children}
        </ChartCard>
      </div>

      {tableSlot && (
        <div
          data-fullscreen-table="true"
          className="w-full border border-t-0 border-border rounded-b-card overflow-hidden bg-surface shadow-card flex flex-col shrink-0"
        >
          <DockResizeHandle
            height={effectiveTableHeight}
            minHeight={MIN_TABLE_HEIGHT}
            maxHeight={maxDraggableTableHeight}
            defaultHeight={idealTableHeight}
            onChange={handleTableHeightChange}
          />
          <div style={{ height: `${effectiveTableHeight}px` }} className="w-full overflow-hidden flex flex-col">
            {tableSlot}
          </div>
        </div>
      )}
    </div>
  );
};
