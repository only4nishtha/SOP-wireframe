import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RoleBadge } from '../header/RoleBadge';
import { LabeledSelect } from '../header/LabeledSelect';
import { MeasureSelect } from '../header/MeasureSelect';
import { SalesViewSelect } from '../header/SalesViewSelect';
import { HeaderActions } from '../header/HeaderActions';
import { ReadinessChip } from '../header/ReadinessChip';
import { CycleStatusChip } from '../header/CycleStatusChip';
import { HeaderIconButton } from '../header/HeaderIconButton';
import { Tooltip } from '../common/Tooltip';
import { CalendarPopover } from '../header/CalendarPopover';
import { ComparePopover } from '../header/ComparePopover';
import { CompareStrip } from '../header/CompareStrip';
import { ActiveScenarioChip } from '../header/ActiveScenarioChip';
import { DataReviewNav } from '../header/DataReviewNav';
import { MasterDataNav } from '../header/MasterDataNav';
import { MasterDataHeaderFilters } from '../header/MasterDataHeaderFilters';
import { SnapshotBanner } from './SnapshotBanner';
import { useMasterDataNavStore } from '../../pages/masterData/sections';
import { Uom, ProductLevelNum, TimeGrain, ActivityKind } from '../../types';
import { CustomerViewOption, useViewStore } from '../../store/viewStore';
import { useComments } from '../../hooks/useComments';
import { SlidersHorizontal, X, RotateCcw, Filter, MessageSquare } from 'lucide-react';
import { labels } from '../../constants/labels';
import { LEVEL_MAP } from '../../constants/hierarchy';

interface StickyHeaderProps {
  roleTitle: string;
  userName?: string;
  productLevel?: ProductLevelNum;
  allowedLevels?: ProductLevelNum[];
  customerView?: CustomerViewOption;
  measure?: Uom;
  measureOptions?: Array<{ value: string; label: string }>;
  timeGrain?: TimeGrain;
  timeGrainOptions?: Array<{ value: string; label: string }>;
  onProductLevelChange?: (val: ProductLevelNum) => void;
  onCustomerViewChange?: (val: CustomerViewOption) => void;
  onMeasureChange?: (val: Uom) => void;
  onTimeGrainChange?: (val: TimeGrain) => void;
  onResetHeaderOnly?: () => void;
  onSaveScenario?: () => void;
  onCommitScenario?: () => void;
  onOpenFilter?: () => void;
  onOpenScenarios?: () => void;
  onCreateActivity?: (kind: ActivityKind) => void;
  activeFilterCount?: number;
  selectionRow?: React.ReactNode;
  isReviewMode?: boolean;
  onOpenComments?: () => void;
}

export const StickyHeader: React.FC<StickyHeaderProps> = ({
  roleTitle,
  userName = 'Nishtha Agarwal',
  productLevel = 1,
  allowedLevels = [1, 2, 3, 4, 5],
  customerView = 'apg',
  measure = 'cases',
  measureOptions,
  timeGrain = 'month',
  timeGrainOptions,
  onProductLevelChange,
  onCustomerViewChange,
  onMeasureChange,
  onTimeGrainChange,
  onResetHeaderOnly,
  onSaveScenario,
  onCommitScenario,
  onOpenFilter,
  onOpenScenarios,
  onCreateActivity,
  activeFilterCount = 0,
  selectionRow,
  isReviewMode = false,
  onOpenComments,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMasterDataFilterOpen, setIsMasterDataFilterOpen] = useState(false);
  const masterDataFilterCount = useMasterDataNavStore(
    (s) => s.categories.length + s.brands.length
  );
  const location = useLocation();
  const isDataReview = location.pathname.startsWith('/data-review');
  const isMasterData = location.pathname.startsWith('/master-data');
  const isSectionedPage = isDataReview || isMasterData;
  const isLeadership = location.pathname.startsWith('/leadership');
  const { selects } = labels.header;
  const { activityMode } = useViewStore();
  const isEntryOpen = activityMode === 'edit';
  const entryLockTooltip = 'Finish or cancel the entry to change this';
  const { openCount: openCommentCount } = useComments();

  const commentsButton = onOpenComments ? (
    <HeaderIconButton
      icon={<MessageSquare className="w-4 h-4" />}
      tooltip={labels.header.actions.comments}
      tooltipAlign="right"
      onClick={onOpenComments}
      badge={
        openCommentCount > 0 ? (
          <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-warning border border-primary-700 text-[8px] font-bold text-primary-900 flex items-center justify-center">
            {openCommentCount}
          </span>
        ) : null
      }
      ariaLabel={labels.header.actions.comments}
    />
  ) : null;

  // Build product level options showing only allowed levels with colour dots
  const productLevelOptions = allowedLevels.map(id => {
    const lv = LEVEL_MAP[id];
    return { value: String(id), label: lv?.label || `Level ${id}`, color: lv?.color };
  });

  const customerViewOptions = [
    { value: 'apg', label: 'APG' },
  ];

  const defaultTimeGrains = [
    { value: 'year', label: 'Year' },
    { value: 'half', label: 'Half-year' },
    { value: 'quarter', label: 'Quarter' },
    { value: 'month', label: 'Month' },
    { value: 'week', label: 'Week' },
  ];

  const resolvedTimeGrains = timeGrainOptions && timeGrainOptions.length > 0
    ? timeGrainOptions
    : defaultTimeGrains;

  const defaultMeasures = [
    { value: 'cases', label: selects.measureOptions.cases || 'Cases' },
    { value: 'units', label: selects.measureOptions.units || 'Units' },
    { value: 'value', label: selects.measureOptions.value || 'Value' },
  ];

  const resolvedMeasures = measureOptions && measureOptions.length > 0
    ? measureOptions
    : defaultMeasures;

  const LevelDot = ({ color }: { color?: string }) =>
    color ? <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: color }} /> : null;

  const selects_desktop = !isSectionedPage ? (
    <div className="hidden lg:flex items-center gap-1.5 min-[1500px]:gap-3 flex-1 min-w-0 justify-center">
      {/* Product view */}
      <LabeledSelect
        label={selects.productView}
        value={String(productLevel)}
        options={productLevelOptions.map(o => ({ value: o.value, label: o.label }))}
        onChange={(v) => onProductLevelChange?.(Number(v) as ProductLevelNum)}
        renderOption={(o) => (
          <span className="flex items-center">
            <LevelDot color={productLevelOptions.find(p => p.value === o.value)?.color} />
            {o.label}
          </span>
        )}
      />
      {/* Time view */}
      <LabeledSelect
        label={selects.timeView}
        value={timeGrain}
        options={resolvedTimeGrains}
        onChange={(v) => onTimeGrainChange?.(v as TimeGrain)}
        disabled={isEntryOpen}
        title={isEntryOpen ? entryLockTooltip : undefined}
      />
      {/* Customer view */}
      <LabeledSelect
        label={selects.customerView}
        value={customerView}
        options={customerViewOptions}
        onChange={(v) => onCustomerViewChange?.(v as CustomerViewOption)}
      />
      {/* Measure */}
      <MeasureSelect
        disabled={isEntryOpen}
        title={isEntryOpen ? entryLockTooltip : undefined}
      />
      {/* Sales view (>= 1280px; moves to More menu below 1280px) */}
      <SalesViewSelect
        disabled={isEntryOpen}
        title={isEntryOpen ? entryLockTooltip : undefined}
      />
      {/* Reset header */}
      {onResetHeaderOnly && (
        <Tooltip content={selects.resetView} className="relative inline-flex shrink-0">
          <button
            type="button"
            onClick={onResetHeaderOnly}
            className="p-1 min-[1500px]:p-1.5 rounded text-white/70 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label={selects.resetView}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      )}
    </div>
  ) : (
    <div className="flex-1 flex items-center justify-center min-w-0 px-2">
      {isMasterData ? <MasterDataNav /> : <DataReviewNav />}
    </div>
  );

  return (
    <header className="sticky top-0 z-30 w-full shadow-sm">
      {/* 1. Header bar */}
      <div className="w-full bg-primary-700 px-3 min-[1500px]:px-6 py-2.5 min-h-[var(--header-height)]">
        <div className="max-w-[var(--page-max-width)] mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-[1500px]:gap-4 min-w-0">
          {/* 1. Left: Unilever logo + Role badge */}
          <div className="flex items-center gap-2 min-[1500px]:gap-4 shrink-0">
            <img
              src="/unilever-logo.png"
              alt="Unilever"
              className="block md:hidden h-9 w-auto object-contain shrink-0"
            />
            <RoleBadge roleTitle={roleTitle} userName={userName} />
          </div>

          {selects_desktop}

          {/* Right side: Readiness chip, cycle status chip, calendar icon, compare popover, and actions */}
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-[1500px]:gap-2.5 min-w-0 sm:shrink-0 ml-auto">
            {isMasterData && (
              <>
                <div className="hidden md:flex items-center">
                  <MasterDataHeaderFilters />
                </div>
                <button
                  type="button"
                  onClick={() => setIsMasterDataFilterOpen((v) => !v)}
                  aria-expanded={isMasterDataFilterOpen}
                  aria-label={labels.masterData.filters.filterButton}
                  className="md:hidden relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-card bg-white/12 border border-white/25 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>{labels.masterData.filters.filterButton}</span>
                  {masterDataFilterCount > 0 && (
                    <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-warning text-[10px] font-bold text-primary-900 flex items-center justify-center">
                      {masterDataFilterCount}
                    </span>
                  )}
                </button>
              </>
            )}
            {!isMasterData && <ReadinessChip />}
            {isLeadership && <CycleStatusChip />}
            <CalendarPopover />
            {!isSectionedPage && !isLeadership && <ActiveScenarioChip />}
            {!isSectionedPage && !isLeadership && <ComparePopover />}

            {isLeadership && onOpenFilter && (
              <div className="hidden sm:flex items-center gap-1.5 min-[1500px]:gap-2 pl-1.5 min-[1500px]:pl-2 border-l border-white/20">
                <HeaderIconButton
                  icon={<Filter className="w-4 h-4" />}
                  tooltip={labels.header.actions.filters}
                  onClick={onOpenFilter}
                  badge={
                    activeFilterCount > 0 ? (
                      <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-warning border border-primary-700 text-[8px] font-bold text-primary-900 flex items-center justify-center">
                        {activeFilterCount}
                      </span>
                    ) : null
                  }
                  ariaLabel={labels.header.actions.filters}
                />
                {commentsButton && (
                  <>
                    <span className="w-px h-5 bg-white/20 mx-0.5 shrink-0" aria-hidden="true" />
                    {commentsButton}
                  </>
                )}
              </div>
            )}

            {!isSectionedPage && !isLeadership && onOpenFilter && onOpenScenarios && (
              <div className="hidden sm:flex items-center gap-1.5 min-[1500px]:gap-2 pl-1.5 min-[1500px]:pl-2 border-l border-white/20">
                <HeaderActions
                  onOpenFilter={onOpenFilter}
                  onOpenScenarios={onOpenScenarios}
                  onCreateActivity={onCreateActivity}
                  activeFilterCount={activeFilterCount}
                  isReviewMode={isReviewMode}
                />
                {commentsButton && (
                  <>
                    <span className="w-px h-5 bg-white/20 mx-0.5 shrink-0" aria-hidden="true" />
                    {commentsButton}
                  </>
                )}
              </div>
            )}

            {!isSectionedPage && (
              <div className="flex sm:hidden items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                  className="p-2 border border-white/30 rounded-card bg-white/10 text-white hover:bg-white/20 transition-colors"
                  aria-label={labels.header.mobileMenuToggle}
                >
                  {isMobileMenuOpen ? <X className="w-5 h-5" /> : <SlidersHorizontal className="w-5 h-5" />}
                </button>
              </div>
            )}
          </div>
        </div>

        {isMasterData && isMasterDataFilterOpen && (
          <div className="md:hidden mt-3 pt-3 border-t border-white/20">
            <MasterDataHeaderFilters variant="mobile" />
          </div>
        )}

        {!isSectionedPage && isMobileMenuOpen && (
          <div className="lg:hidden mt-3 pt-3 border-t border-white/20 flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <LabeledSelect
                label={selects.productView}
                value={String(productLevel)}
                options={productLevelOptions.map(o => ({ value: o.value, label: o.label }))}
                onChange={(v) => onProductLevelChange?.(Number(v) as ProductLevelNum)}
              />
              <LabeledSelect
                label="Time view"
                value={timeGrain}
                options={resolvedTimeGrains}
                onChange={(v) => onTimeGrainChange?.(v as TimeGrain)}
                disabled={isEntryOpen}
                title={isEntryOpen ? entryLockTooltip : undefined}
              />
              <LabeledSelect
                label={selects.customerView}
                value={customerView}
                options={customerViewOptions}
                onChange={(v) => onCustomerViewChange?.(v as CustomerViewOption)}
              />
              <MeasureSelect
                compact
                disabled={isEntryOpen}
                title={isEntryOpen ? entryLockTooltip : undefined}
              />
            </div>
            {!isLeadership && onOpenFilter && onOpenScenarios && (
              <div className="flex sm:hidden justify-end gap-2 pt-2 border-t border-white/20">
                <HeaderActions
                  onOpenFilter={onOpenFilter}
                  onOpenScenarios={onOpenScenarios}
                  onCreateActivity={onCreateActivity}
                  activeFilterCount={activeFilterCount}
                  isReviewMode={isReviewMode}
                />
                {commentsButton}
              </div>
            )}
            {isLeadership && onOpenFilter && (
              <div className="flex sm:hidden justify-end gap-2 pt-2 border-t border-white/20">
                <HeaderIconButton
                  icon={<Filter className="w-4 h-4" />}
                  tooltip={labels.header.actions.filters}
                  onClick={onOpenFilter}
                  ariaLabel={labels.header.actions.filters}
                />
                {commentsButton}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Selection row (Summary dashboard only) */}
      {selectionRow && (
        <div className="w-full bg-bg-page border-b border-border shadow-xs px-4 md:px-6 py-2 select-none">
          <div className="max-w-[var(--page-max-width)] mx-auto min-w-0">
            {selectionRow}
          </div>
        </div>
      )}

      {/* 2b. Compare strip (when Compare is active) */}
      {!isSectionedPage && !isLeadership && <CompareStrip />}

      {/* 3. Snapshot read-only banner (when viewing a historical snapshot) */}
      {!isSectionedPage && !isLeadership && <SnapshotBanner />}
    </header>
  );
};
