import React, { useRef } from 'react';
import { Maximize2, Table, X } from 'lucide-react';
import { labels } from '../../constants/labels';
import { ChartDownloadMenu, ChartExportConfig } from './ChartDownloadMenu';
import { FeedbackInlineButton } from '../feedback/FeedbackAnchor';

interface ChartCardProps {
  title: string;
  titleSlot?: React.ReactNode;
  subtitle?: string;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  children: React.ReactNode;
  height?: string;
  fullscreenHeight?: string;
  headerAction?: React.ReactNode;
  contextBanner?: React.ReactNode;
  exportConfig?: ChartExportConfig;
  onShowTable?: () => void;
  stackedHeader?: boolean;
}

/**
 * ChartCard – white card with 1px border, 8px radius, subtle shadow.
 * Header uses sentence-case title, fullscreen toggle with tooltip.
 */
export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  titleSlot,
  subtitle,
  onToggleFullscreen,
  isFullscreen = false,
  children,
  height = 'h-[var(--chart-card-height)]',
  fullscreenHeight = 'w-full h-[var(--chart-fullscreen-height)]',
  headerAction,
  contextBanner,
  exportConfig,
  onShowTable,
  stackedHeader = false,
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const fsLabel = isFullscreen
    ? labels.charts.fullscreenExit
    : labels.charts.fullscreenExpand;

  const iconButtons = (
    <>
      {isFullscreen && onShowTable && (
        <button
          type="button"
          onClick={onShowTable}
          aria-label={labels.charts.showTable}
          title={labels.charts.showTable}
          className="w-7 h-7 flex items-center justify-center rounded-card hover:bg-primary-50 text-text-secondary hover:text-primary-700 transition-colors border border-transparent hover:border-border"
        >
          <Table className="w-3.5 h-3.5" />
        </button>
      )}
      {exportConfig && (
        <ChartDownloadMenu config={exportConfig} chartContainerRef={chartContainerRef} />
      )}
      {onToggleFullscreen && (
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={fsLabel}
          title={fsLabel}
          className="w-7 h-7 flex items-center justify-center rounded-card hover:bg-primary-50 text-text-secondary hover:text-primary-700 transition-colors border border-transparent hover:border-border"
        >
          {isFullscreen ? (
            <X className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>
      )}
    </>
  );

  return (
    <div
      className={`min-w-0 bg-surface border border-border rounded-card shadow-card flex flex-col overflow-hidden transition-all duration-200 ${
        isFullscreen ? fullscreenHeight : height
      }`}
    >
      {/* Chart header */}
      {stackedHeader ? (
        <div className="flex flex-col gap-1.5 px-3.5 py-2 border-b border-border bg-surface select-none shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col justify-center min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                {titleSlot ?? (
                  <h3 className="text-sm font-semibold text-text-primary tracking-tight">
                    {title}
                  </h3>
                )}
                <FeedbackInlineButton />
              </div>
              {subtitle && (
                <p className="text-[11px] text-text-secondary leading-tight mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">{iconButtons}</div>
          </div>
          {headerAction && (
            <div className="flex flex-wrap items-center gap-1.5">{headerAction}</div>
          )}
        </div>
      ) : (
        <div
          className={`flex items-center justify-between gap-2 px-3.5 border-b border-border bg-surface select-none shrink-0 ${
            isFullscreen ? 'flex-wrap min-h-[3.857rem] py-1.5' : 'h-[3.857rem]'
          }`}
        >
          <div className={`flex flex-col justify-center ${isFullscreen ? 'max-w-full' : 'min-w-0'}`}>
            <div className="flex items-center gap-1.5 min-w-0">
              {titleSlot ?? (
                <h3 className="text-sm font-semibold text-text-primary tracking-tight truncate">
                  {title}
                </h3>
              )}
              <FeedbackInlineButton />
            </div>
            <p
              aria-hidden={!subtitle}
              className="text-[11px] text-text-secondary truncate leading-tight min-h-[1rem]"
            >
              {subtitle || '\u00A0'}
            </p>
          </div>

          <div className={`flex items-center gap-1.5 shrink-0 ${isFullscreen ? 'ml-auto flex-wrap' : ''}`}>
            {headerAction}
            {iconButtons}
          </div>
        </div>
      )}

      {/* Optional context banner (e.g. highlight changes chip) */}
      {contextBanner}

      {/* Chart canvas */}
      <div
        ref={chartContainerRef}
        data-export-chart={exportConfig?.chartId}
        className={`flex-1 ${isFullscreen ? 'p-2' : 'px-2 sm:px-3 pt-1 pb-1.5'} relative min-h-0 w-full`}
      >
        {children}
      </div>
    </div>
  );
};
