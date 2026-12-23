import React, { useState, useRef, useEffect } from 'react';
import { Filter, Layers, Megaphone, PlusCircle, Sliders, MoreHorizontal, SlidersHorizontal } from 'lucide-react';
import { HeaderIconButton } from './HeaderIconButton';
import { SalesViewPanel, formatSalesViewLabel } from './SalesViewSelect';
import { labels } from '../../constants/labels';
import { ActivityKind } from '../../types';
import { useViewStore } from '../../store/viewStore';
import { getSnapshotById } from '@shared/snapshots';

interface HeaderActionsProps {
  onOpenFilter: () => void;
  onOpenScenarios: () => void;
  onCreateActivity?: (kind: ActivityKind) => void;
  hasActiveFilters?: boolean;
  activeFilterCount?: number;
  isReviewMode?: boolean;
}

export const HeaderActions: React.FC<HeaderActionsProps> = ({
  onOpenFilter,
  onOpenScenarios,
  onCreateActivity,
  hasActiveFilters = false,
  activeFilterCount = 0,
  isReviewMode = false,
}) => {
  const { actions } = labels.header;
  const { createMenu } = labels.activity;
  const { activityMode, salesBasis, packView, snapshotId } = useViewStore();
  const activeSnapshot = snapshotId ? getSnapshotById(snapshotId) : undefined;
  const isSnapshotReadOnly = Boolean(activeSnapshot?.frozen);
  const snapshotDisabledTooltip = labels.snapshot.disabledTooltip(activeSnapshot?.label);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isSalesViewOpen, setIsSalesViewOpen] = useState(false);
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const createMenuRef = useRef<HTMLDivElement>(null);

  const isActivityActive = activityMode !== 'none';
  const createDisabled = isActivityActive || isSnapshotReadOnly;
  const createTooltip = isSnapshotReadOnly ? snapshotDisabledTooltip : actions.createActivity;

  useEffect(() => {
    if (!isMoreOpen && !isSalesViewOpen && !isCreateMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreRef.current && !moreRef.current.contains(target)) {
        setIsMoreOpen(false);
        setIsSalesViewOpen(false);
      }
      if (createMenuRef.current && !createMenuRef.current.contains(target)) {
        setIsCreateMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMoreOpen(false);
        setIsSalesViewOpen(false);
        setIsCreateMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isMoreOpen, isSalesViewOpen, isCreateMenuOpen]);

  const handleSelectCreateKind = (kind: ActivityKind) => {
    setIsCreateMenuOpen(false);
    setIsMoreOpen(false);
    onCreateActivity?.(kind);
  };

  return (
    <div className="flex items-center gap-1.5 min-[1500px]:gap-2">
      {/* Group: [Filter] */}
      <HeaderIconButton
        icon={<Filter className="w-4 h-4" />}
        tooltip={actions.filters}
        onClick={onOpenFilter}
        badge={
          (hasActiveFilters || activeFilterCount > 0) ? (
            activeFilterCount > 0 ? (
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-warning border border-primary-700 text-[8px] font-bold text-primary-900 flex items-center justify-center">
                {activeFilterCount}
              </span>
            ) : (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-warning border border-primary-700" />
            )
          ) : null
        }
        ariaLabel={actions.filters}
      />

      {/* Divider */}
      <span className="hidden xl:block w-px h-5 bg-white/20 mx-0.5 shrink-0" aria-hidden="true" />

      {/* Group: [Scenarios, Create activity or adjustment] (>= 1280px) */}
      <div className="hidden xl:flex items-center gap-1.5 min-[1500px]:gap-2">
        <HeaderIconButton
          icon={<Layers className="w-4 h-4" />}
          tooltip={actions.scenarios}
          onClick={onOpenScenarios}
          ariaLabel={actions.scenarios}
        />

        {!isReviewMode && onCreateActivity && (
          <div className="relative" ref={createMenuRef}>
            <HeaderIconButton
              icon={<PlusCircle className="w-4 h-4" />}
              tooltip={createTooltip}
              tooltipAlign="right"
              hideTooltip={isCreateMenuOpen}
              onClick={createDisabled ? () => {} : () => setIsCreateMenuOpen((o) => !o)}
              disabled={createDisabled}
              active={isActivityActive || isCreateMenuOpen}
              ariaLabel={actions.createActivity}
            />

            {isCreateMenuOpen && (
              <div
                role="menu"
                aria-label={actions.createActivity}
                className="absolute right-0 top-full mt-2 w-[min(20rem,calc(100vw-1.5rem))] bg-surface border border-border rounded-card shadow-xl p-2 z-50 space-y-1.5 animate-in fade-in zoom-in-95 duration-150"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectCreateKind('activity')}
                  className="w-full text-left p-2.5 rounded-card border border-border hover:border-primary-400 hover:bg-primary-50/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Megaphone className="w-3.5 h-3.5 text-primary-700 shrink-0" />
                    <span className="text-xs font-semibold text-text-primary">{createMenu.activityTitle}</span>
                  </div>
                  <p className="text-[11px] leading-snug text-text-secondary">{createMenu.activityDesc}</p>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectCreateKind('adjustment')}
                  className="w-full text-left p-2.5 rounded-card border border-border hover:border-primary-400 hover:bg-primary-50/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Sliders className="w-3.5 h-3.5 text-primary-700 shrink-0" />
                    <span className="text-xs font-semibold text-text-primary">{createMenu.adjustmentTitle}</span>
                  </div>
                  <p className="text-[11px] leading-snug text-text-secondary">{createMenu.adjustmentDesc}</p>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Below 1280px: More menu for Sales view, Scenarios, Create activity or adjustment */}
      <div className="relative xl:hidden" ref={moreRef}>
        <HeaderIconButton
          icon={<MoreHorizontal className="w-4 h-4" />}
          tooltip={actions.more}
          tooltipAlign="right"
          onClick={() => {
            setIsSalesViewOpen(false);
            setIsMoreOpen((o) => !o);
          }}
          active={isMoreOpen || isSalesViewOpen}
          ariaLabel={actions.more}
        />

        {isMoreOpen && (
          <div className="absolute right-0 top-full mt-2 w-56 bg-surface border border-border rounded-card shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-150">
            <button
              type="button"
              disabled={isActivityActive}
              title={isActivityActive ? 'Finish or cancel the entry to change this' : undefined}
              onClick={() => {
                if (isActivityActive) return;
                setIsMoreOpen(false);
                setIsSalesViewOpen(true);
              }}
              className="w-full px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-bg-page flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed border-b border-border"
            >
              <span className="flex items-center gap-2 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-text-secondary" />
                {labels.header.selects.salesView}
              </span>
              <span className="text-[11px] font-semibold text-primary-700 truncate">
                {formatSalesViewLabel(salesBasis, packView)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMoreOpen(false);
                onOpenScenarios();
              }}
              className="w-full px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-bg-page flex items-center gap-2 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-text-secondary" />
              {actions.scenarios}
            </button>

            {!isReviewMode && onCreateActivity && (
              <div className="border-t border-border mt-1 pt-1 px-2 pb-1 space-y-1">
                <div className="px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
                  {actions.createActivity}
                </div>
                <button
                  type="button"
                  disabled={createDisabled}
                  title={createDisabled ? createTooltip : undefined}
                  onClick={() => handleSelectCreateKind('activity')}
                  className="w-full p-2 text-left rounded-card border border-border hover:border-primary-400 hover:bg-primary-50/60 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                    <Megaphone className="w-3.5 h-3.5 text-primary-700" />
                    {createMenu.activityTitle}
                  </div>
                  <p className="text-[11px] leading-snug text-text-secondary mt-0.5">{createMenu.activityDesc}</p>
                </button>
                <button
                  type="button"
                  disabled={createDisabled}
                  title={createDisabled ? createTooltip : undefined}
                  onClick={() => handleSelectCreateKind('adjustment')}
                  className="w-full p-2 text-left rounded-card border border-border hover:border-primary-400 hover:bg-primary-50/60 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                    <Sliders className="w-3.5 h-3.5 text-primary-700" />
                    {createMenu.adjustmentTitle}
                  </div>
                  <p className="text-[11px] leading-snug text-text-secondary mt-0.5">{createMenu.adjustmentDesc}</p>
                </button>
              </div>
            )}
          </div>
        )}

        {isSalesViewOpen && (
          <>
            <div
              className="fixed inset-0 bg-black/40 z-40 sm:hidden"
              onClick={() => setIsSalesViewOpen(false)}
              aria-hidden="true"
            />
            <SalesViewPanel
              onClose={() => setIsSalesViewOpen(false)}
              className="fixed inset-x-0 bottom-0 rounded-t-card sm:rounded-card sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
            />
          </>
        )}
      </div>
    </div>
  );
};
