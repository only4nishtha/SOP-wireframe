import React, { useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, Copy, Edit2, History, MoreHorizontal, Trash2 } from 'lucide-react';
import { Activity, DemandDriver, HierarchyNode } from '../../types';
import { labels } from '../../constants/labels';
import {
  formatCustomerScope,
  formatImpact,
  formatPeriodRange,
  formatProductScope,
  getActivityLikelihood,
  getActivityRoType,
  getDriverIcon,
} from './activityHelpers';

interface ActivityCardProps {
  activity: Activity;
  drivers: DemandDriver[];
  nodeById: Map<string, HierarchyNode>;
  readOnly?: boolean;
  actionsDisabled?: boolean;
  actionsDisabledTooltip?: string;
  onToggleEnabled: (activity: Activity) => void;
  onEdit: (activity: Activity) => void;
  onVersions: (activity: Activity) => void;
  onDuplicate: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
  onConvert?: (activity: Activity) => void;
  onViewLinked?: (activityId: string) => void;
  allPeriodsActualized?: boolean;
  highlighted?: boolean;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({
  activity,
  drivers,
  nodeById,
  readOnly = false,
  actionsDisabled = false,
  actionsDisabledTooltip,
  onToggleEnabled,
  onEdit,
  onVersions,
  onDuplicate,
  onDelete,
  onConvert,
  onViewLinked,
  allPeriodsActualized = false,
  highlighted = false,
}) => {
  const { drawerSection: l, convert: lc } = labels.activity;
  const isAssumption = activity.kind === 'adjustment';
  const isConverted = Boolean(activity.convertedToActivityId);
  const convertDisabled = actionsDisabled || isConverted || allPeriodsActualized;
  const convertDisabledReason = actionsDisabled
    ? actionsDisabledTooltip || lc.disabledCycleFrozen
    : isConverted
      ? lc.disabledAlreadyConverted
      : allPeriodsActualized
        ? lc.disabledAllActualized
        : undefined;

  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setMenuOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'Tab') {
        setMenuOpen(false);
        return;
      }
      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
      );
      if (items.length === 0) return;
      const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(currentIdx + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(currentIdx - 1 + items.length) % items.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1].focus();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown, true);
    requestAnimationFrame(() => {
      const first = menuRef.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)'
      );
      first?.focus();
    });

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [menuOpen]);

  // Converted assumption: single muted line with History + View adjustment only.
  if (isAssumption && isConverted) {
    return (
      <div
        data-activity-id={activity.id}
        className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2.5 py-2 bg-bg-subtle/60 border border-border rounded-card text-[11px] text-text-secondary transition-all ${
          highlighted ? 'ring-2 ring-primary-700' : ''
        }`}
      >
        <span className="min-w-0 flex-1 truncate" title={lc.convertedRow(activity.name)}>
          {lc.convertedRow(activity.name)}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onVersions(activity)}
            className="text-[10px] font-medium text-text-secondary hover:text-primary-700 hover:underline whitespace-nowrap cursor-pointer"
          >
            {l.history}
          </button>
          {activity.convertedToActivityId && onViewLinked && (
            <button
              type="button"
              onClick={() => onViewLinked(activity.convertedToActivityId!)}
              className="text-[10px] font-medium text-primary-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              {lc.viewAdjustment}
            </button>
          )}
        </div>
      </div>
    );
  }

  const driverMap = new Map(drivers.map((d) => [d.id, d.label]));
  const productScope = formatProductScope(activity.scope?.nodeIds || [], nodeById);
  const customerScope = formatCustomerScope(activity.scope?.apgs || []);
  const periodRange = formatPeriodRange(
    activity.scope?.monthRange?.from,
    activity.scope?.monthRange?.to
  );
  const impact = formatImpact(activity.totalUpliftUnits, activity.totalUpliftPct);
  const roType = getActivityRoType(activity);
  const likelihood = getActivityLikelihood(activity);
  const typeChip =
    roType === 'risk'
      ? { label: l.typeRisk, className: 'bg-negative-bg text-negative border-negative/30' }
      : roType === 'mixed'
        ? { label: l.typeMixed, className: 'bg-warning-bg text-warning border-warning/30' }
        : { label: l.typeOpportunity, className: 'bg-positive-bg text-positive border-positive/30' };
  const statusLabel = isAssumption ? l.statusOpen : l.statusApplied;
  const driverId = activity.driverIds?.[0];
  const driverLabel = driverId ? driverMap.get(driverId) || driverId : null;
  const DriverIcon = driverId ? getDriverIcon(driverId) : null;

  const scopeParts = [productScope.label, customerScope.label, periodRange].filter(Boolean);
  const scopeTooltip = [productScope.tooltip, customerScope.tooltip, periodRange]
    .filter(Boolean)
    .join(' · ');

  const menuItemClass =
    'w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-[11px] rounded-card transition-colors cursor-pointer hover:bg-bg-subtle focus-visible:bg-bg-subtle focus-visible:outline-none disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent';

  return (
    <div
      data-activity-id={activity.id}
      className={`p-2.5 bg-surface border border-border rounded-card shadow-card hover:border-border-strong transition-all space-y-1 ${
        highlighted ? 'ring-2 ring-primary-700' : ''
      }`}
    >
      {/* Row 1: Name and Enabled toggle */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <h4 className="min-w-0 flex-1 text-xs font-semibold text-text-primary leading-snug break-words" title={activity.name}>
          {activity.name}
        </h4>

        <label
          title={readOnly && actionsDisabled ? actionsDisabledTooltip : l.enabledLabel}
          className={`inline-flex items-center gap-1 shrink-0 select-none ${readOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
        >
          <span className="sr-only">{l.enabledLabel}</span>
          <button
            type="button"
            role="switch"
            aria-checked={activity.enabled}
            aria-label={`${l.enabledLabel}: ${activity.name}`}
            disabled={readOnly}
            onClick={() => !readOnly && onToggleEnabled(activity)}
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
              activity.enabled ? 'bg-primary-700' : 'bg-border-strong'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                activity.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Row 2: Scope (product, customer, period) */}
      <div className="text-[11px] text-text-secondary truncate" title={scopeTooltip}>
        {scopeParts.join(' · ')}
      </div>

      {/* Smaller "Converted from …" line for converted adjustments */}
      {!isAssumption && activity.convertedFromAssumptionId && (
        <div className="text-[10px] leading-tight text-text-secondary truncate">
          {onViewLinked ? (
            <button
              type="button"
              onClick={() => onViewLinked(activity.convertedFromAssumptionId!)}
              className="text-primary-700 hover:underline truncate cursor-pointer"
            >
              {lc.convertedFrom(activity.convertedFromAssumptionName || activity.convertedFromAssumptionId)}
            </button>
          ) : (
            <span>
              {lc.convertedFrom(activity.convertedFromAssumptionName || activity.convertedFromAssumptionId)}
            </span>
          )}
        </div>
      )}

      {/* Row 3: Type chip, driver chip, amount, likelihood, status on left; Edit + overflow menu on right */}
      <div className="flex items-end justify-between gap-2 min-w-0 pt-0.5">
        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span
            className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold leading-none rounded border whitespace-nowrap shrink-0 ${typeChip.className}`}
          >
            {typeChip.label}
          </span>
          {driverLabel && DriverIcon && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-bg-subtle text-text-secondary border border-border min-w-0 max-w-full"
              title={driverLabel}
            >
              <DriverIcon className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate max-w-28">{driverLabel}</span>
            </span>
          )}
          <span
            className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              impact.isNegative ? 'text-negative' : 'text-positive'
            }`}
            title={impact.text}
          >
            {impact.text}
          </span>
          <span className="text-[10px] text-text-secondary whitespace-nowrap shrink-0 tabular-nums">
            {l.likelihood(likelihood)}
          </span>
          <span className="text-[10px] font-medium text-text-secondary whitespace-nowrap shrink-0">
            {statusLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => !actionsDisabled && onEdit(activity)}
            title={actionsDisabled ? actionsDisabledTooltip : l.edit}
            aria-label={`${l.edit}: ${activity.name}`}
            className="w-6 h-6 flex items-center justify-center rounded-card border border-border hover:border-primary-700 hover:bg-primary-50 text-text-secondary hover:text-primary-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Edit2 className="w-3 h-3" />
          </button>

          <div ref={menuContainerRef} className="relative">
            <button
              ref={triggerRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`${l.moreActions}: ${activity.name}`}
              title={l.moreActions}
              onClick={() => setMenuOpen((v) => !v)}
              className={`w-6 h-6 flex items-center justify-center rounded-card border transition-colors cursor-pointer ${
                menuOpen
                  ? 'border-primary-700 bg-primary-50 text-primary-700'
                  : 'border-border hover:border-primary-700 hover:bg-primary-50 text-text-secondary hover:text-primary-700'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {menuOpen && (
              <div
                ref={menuRef}
                role="menu"
                aria-label={`${l.moreActions}: ${activity.name}`}
                className="absolute right-0 top-full mt-1 w-56 max-w-[calc(100vw-3rem)] bg-surface border border-border rounded-card shadow-xl p-1 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onVersions(activity);
                  }}
                  className={`${menuItemClass} text-text-primary`}
                >
                  <History className="w-3 h-3 shrink-0 text-text-secondary" />
                  <span>{l.history}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={actionsDisabled}
                  title={actionsDisabled ? actionsDisabledTooltip : undefined}
                  onClick={() => {
                    if (actionsDisabled) return;
                    setMenuOpen(false);
                    onDuplicate(activity);
                  }}
                  className={`${menuItemClass} text-text-primary`}
                >
                  <Copy className="w-3 h-3 shrink-0 text-text-secondary" />
                  <span>{l.duplicate}</span>
                </button>

                {isAssumption && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={convertDisabled}
                      title={convertDisabled ? convertDisabledReason : undefined}
                      onClick={() => {
                        if (convertDisabled) return;
                        setMenuOpen(false);
                        onConvert?.(activity);
                      }}
                      className={`${menuItemClass} text-text-primary flex-col !items-start !gap-0.5`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <ArrowRightLeft className="w-3 h-3 shrink-0 text-text-secondary" />
                        <span>{lc.action}</span>
                      </span>
                      {convertDisabled && convertDisabledReason && (
                        <span className="pl-5 text-[10px] leading-tight text-text-secondary">
                          {convertDisabledReason}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      disabled
                      title={lc.partialTooltip}
                      className={`${menuItemClass} text-text-secondary`}
                    >
                      <ArrowRightLeft className="w-3 h-3 shrink-0 text-text-secondary opacity-60" />
                      <span>{lc.partialPlaceholder}</span>
                    </button>
                  </>
                )}

                <div className="my-1 border-t border-border" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={actionsDisabled}
                  title={actionsDisabled ? actionsDisabledTooltip : undefined}
                  onClick={() => {
                    if (actionsDisabled) return;
                    setMenuOpen(false);
                    onDelete(activity);
                  }}
                  className={`${menuItemClass} text-negative hover:bg-negative-bg focus-visible:bg-negative-bg`}
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span>{l.delete}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
