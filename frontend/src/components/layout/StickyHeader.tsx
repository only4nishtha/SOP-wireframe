import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RoleBadge } from '../header/RoleBadge';
import { LabeledSelect } from '../header/LabeledSelect';
import { SalesViewSelect } from '../header/SalesViewSelect';
import { HeaderActions } from '../header/HeaderActions';
import { ReadinessChip } from '../header/ReadinessChip';
import { CycleStatusChip } from '../header/CycleStatusChip';
import { HeaderIconButton } from '../header/HeaderIconButton';
import { CalendarPopover } from '../header/CalendarPopover';
import { ComparePopover } from '../header/ComparePopover';
import { DataReviewNav } from '../header/DataReviewNav';
import { MasterDataNav } from '../header/MasterDataNav';
import { Uom, ProductLevelNum, TimeGrain } from '../../types';
import { CustomerViewOption, useViewStore } from '../../store/viewStore';
import { useComments } from '../../hooks/useComments';
import { SlidersHorizontal, X, RotateCcw, Megaphone, Filter, MessageSquare } from 'lucide-react';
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
  onToggleTable?: () => void;
  onOpenFilter?: () => void;
  onOpenScenarios?: () => void;
  onCreateActivity?: () => void;
  onConfirmActivityScope?: () => void;
  onCancelActivity?: () => void;
  isTableActive?: boolean;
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
  onToggleTable,
  onOpenFilter,
  onOpenScenarios,
  onCreateActivity,
  onConfirmActivityScope,
  onCancelActivity,
  isTableActive = false,
  activeFilterCount = 0,
  selectionRow,
  isReviewMode = false,
  onOpenComments,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const isDataReview = location.pathname.startsWith('/data-review');
  const isMasterData = location.pathname.startsWith('/master-data');
  const isSectionedPage = isDataReview || isMasterData;
  const isLeadership = location.pathname.startsWith('/leadership');
  const { selects } = labels.header;
  const { activityMode, activityDraft } = useViewStore();
  const { openCount: openCommentCount } = useComments();

  const commentsButton = onOpenComments ? (
    <HeaderIconButton
      icon={<MessageSquare className="w-4 h-4" />}
      tooltip={labels.header.actions.comments}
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
      />
      {/* Customer view */}
      <LabeledSelect
        label={selects.customerView}
        value={customerView}
        options={customerViewOptions}
        onChange={(v) => onCustomerViewChange?.(v as CustomerViewOption)}
      />
      {/* Measure */}
      <LabeledSelect
        label={selects.measure}
        value={measure}
        options={resolvedMeasures}
        onChange={(v) => onMeasureChange?.(v as Uom)}
      />
      {/* Sales view (>= 1280px; moves to More menu below 1280px) */}
      <SalesViewSelect />
      {/* Reset header */}
      {onResetHeaderOnly && (
        <div className="relative group shrink-0">
          <button
            type="button"
            onClick={onResetHeaderOnly}
            className="p-1 min-[1500px]:p-1.5 rounded text-white/70 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label={selects.resetView}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <div className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 hidden group-hover:block group-focus-within:block z-50 pointer-events-none">
            <div className="bg-text-primary text-white text-[11px] font-medium py-1 px-2.5 rounded-card whitespace-nowrap shadow-md">
              {selects.resetView}
            </div>
          </div>
        </div>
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
      <div className="w-full bg-primary-700 px-3 min-[1500px]:px-6 py-2.5 min-h-[56px]">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-2 min-[1500px]:gap-4">
          {/* 1. Left: Unilever logo + Role badge */}
          <div className="flex items-center gap-2 min-[1500px]:gap-4 shrink-0">
            <img
              src="/unilever-logo.png"
              alt="Unilever"
              className="block md:hidden h-[38px] w-auto object-contain shrink-0"
            />
            <RoleBadge roleTitle={roleTitle} userName={userName} />
          </div>

          {selects_desktop}

          {/* Right side: Readiness chip, cycle status chip, calendar icon, compare popover, and actions */}
          <div className="flex items-center gap-1.5 min-[1500px]:gap-2.5 shrink-0">
            {!isMasterData && <ReadinessChip />}
            {isLeadership && <CycleStatusChip />}
            <CalendarPopover />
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

            {!isSectionedPage && !isLeadership && onSaveScenario && onCommitScenario && onToggleTable && onOpenFilter && onOpenScenarios && (
              <div className="hidden sm:flex items-center gap-1.5 min-[1500px]:gap-2 pl-1.5 min-[1500px]:pl-2 border-l border-white/20">
                <HeaderActions
                  onSaveScenario={onSaveScenario}
                  onCommitScenario={onCommitScenario}
                  onToggleTable={onToggleTable}
                  onOpenFilter={onOpenFilter}
                  onOpenScenarios={onOpenScenarios}
                  onCreateActivity={onCreateActivity}
                  isTableActive={isTableActive}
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
              />
              <LabeledSelect
                label={selects.customerView}
                value={customerView}
                options={customerViewOptions}
                onChange={(v) => onCustomerViewChange?.(v as CustomerViewOption)}
              />
              <LabeledSelect
                label={selects.measure}
                value={measure}
                options={resolvedMeasures}
                onChange={(v) => onMeasureChange?.(v as Uom)}
              />
            </div>
            {!isLeadership && onSaveScenario && onCommitScenario && onToggleTable && onOpenFilter && onOpenScenarios && (
              <div className="flex sm:hidden justify-end gap-2 pt-2 border-t border-white/20">
                <HeaderActions
                  onSaveScenario={onSaveScenario}
                  onCommitScenario={onCommitScenario}
                  onToggleTable={onToggleTable}
                  onOpenFilter={onOpenFilter}
                  onOpenScenarios={onOpenScenarios}
                  onCreateActivity={onCreateActivity}
                  isTableActive={isTableActive}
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

      {/* 2. Activity scope banner */}
      {!isSectionedPage && activityMode === 'scope' && activityDraft && (
        <div className="w-full bg-primary-50 border-b border-primary-200 px-4 md:px-6 py-2">
          <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-primary-900">
              <Megaphone className="w-4 h-4 text-primary-700 shrink-0" />
              <span>{labels.activity.scopeBanner.creating(activityDraft.name)}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onCancelActivity}
                className="px-3 py-1 text-xs font-medium text-text-secondary bg-surface border border-border rounded-card hover:bg-bg-subtle"
              >
                {labels.activity.scopeBanner.cancel}
              </button>
              <button
                type="button"
                onClick={onConfirmActivityScope}
                className="px-3.5 py-1 text-xs font-semibold text-white bg-primary-700 rounded-card hover:bg-primary-900"
              >
                {labels.activity.scopeBanner.confirmScope}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Selection row (Summary dashboard only) */}
      {selectionRow && (
        <div className="w-full bg-bg-page border-b border-border shadow-xs px-4 md:px-6 py-2 select-none">
          <div className="max-w-[1600px] mx-auto">
            {selectionRow}
          </div>
        </div>
      )}
    </header>
  );
};
