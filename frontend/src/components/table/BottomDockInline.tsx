/**
 * BottomDockInline – same logic as BottomDock but rendered inline
 * (no fixed positioning). Used inside FullscreenSplitLayout.
 * Shares the same tableStore / viewStore state as the regular BottomDock.
 */
import React from 'react';
import { PanelBottomClose } from 'lucide-react';
import { PlanningTable } from './PlanningTable';
import { ModeHint } from './ModeHint';
import { TableRowsMenu } from './TableRowsMenu';
import { TableViewMenu } from './TableViewMenu';
import { TableExportButton } from './TableExportButton';
import { TableResponse, ProductLevel, ProductLevelNum } from '../../types';
import { useTableStore } from '../../store/tableStore';
import { useViewStore } from '../../store/viewStore';
import { labels } from '../../constants/labels';
import { computeTableScale } from '../../utils/tableScale';

interface BottomDockInlineProps {
  tableData?: TableResponse;
  level: ProductLevel;
  productLevelNum?: ProductLevelNum;
  isLoading?: boolean;
  isFullscreen?: boolean;
  onClose?: () => void;
}

const EMPTY_DRAFT_EDITS = {};
const NOOP_CELL_EDIT = () => {};

export const BottomDockInline: React.FC<BottomDockInlineProps> = ({
  tableData,
  level,
  productLevelNum,
  isLoading = false,
  isFullscreen = false,
  onClose,
}) => {
  const { isDesegregated } = useTableStore();
  const { compare, measure, currency, setTableVisible } = useViewStore();
  const isComparing = compare.on && Boolean(compare.b);
  const tableScale = React.useMemo(
    () => computeTableScale(tableData?.rows || [], tableData?.period || [], isComparing),
    [tableData?.rows, tableData?.period, isComparing]
  );

  const handleHideTable = () => {
    if (onClose) {
      onClose();
    } else {
      setTableVisible(false);
    }
  };

  return (
    // flex-col fills the parent container's height
    <div className="flex flex-col h-full bg-surface">
      {/* Control bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-primary-50 border-b border-border shrink-0">
        <div className="flex-1 min-w-0 mr-2">
          <ModeHint mode="view" isDesegregated={isDesegregated} scale={tableScale} measure={measure} currency={currency} />
        </div>
        <div className="shrink-0 flex items-center gap-3">
          <TableRowsMenu rowLabels={tableData?.rowLabels} />
          <TableViewMenu />
          <TableExportButton tableData={tableData} />
          <button
            type="button"
            onClick={handleHideTable}
            title={labels.table.floatingButtons.hideTable}
            aria-label={labels.table.floatingButtons.hideTable}
            className="w-8 h-8 rounded-card text-text-secondary hover:bg-primary-100/60 hover:text-text-primary flex items-center justify-center transition-colors"
          >
            <PanelBottomClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Table body — PlanningTable owns the single scroll container */}
      <div className="flex-1 min-h-0 overflow-hidden bg-surface flex flex-col">
        <PlanningTable
          rows={tableData?.rows || []}
          period={tableData?.period || []}
          currentMonthIndex={tableData?.currentMonthIndex ?? 0}
          level={level}
          productLevelNum={productLevelNum}
          rowLabels={tableData?.rowLabels}
          mode="view"
          draftEdits={EMPTY_DRAFT_EDITS}
          onCellEdit={NOOP_CELL_EDIT}
          isLoading={isLoading}
          isFullscreen={isFullscreen}
          scale={tableScale}
        />
      </div>
    </div>
  );
};
