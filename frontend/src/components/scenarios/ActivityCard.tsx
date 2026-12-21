import React from 'react';
import { ArrowRightLeft, Copy, Edit2, History, Trash2 } from 'lucide-react';
import { Activity, DemandDriver, HierarchyNode } from '../../types';
import { labels } from '../../constants/labels';
import {
  formatCustomerScope,
  formatImpact,
  formatPeriodRange,
  formatProductScope,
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
  const driverMap = new Map(drivers.map((d) => [d.id, d.label]));

  const productScope = formatProductScope(activity.scope?.nodeIds || [], nodeById);
  const customerScope = formatCustomerScope(activity.scope?.apgs || []);
  const periodRange = formatPeriodRange(
    activity.scope?.monthRange?.from,
    activity.scope?.monthRange?.to
  );
  const impact = formatImpact(activity.totalUpliftUnits, activity.totalUpliftPct);
  const driverId = activity.driverIds?.[0];
  const driverLabel = driverId ? driverMap.get(driverId) || driverId : null;
  const DriverIcon = driverId ? getDriverIcon(driverId) : null;

  const scopeParts = [productScope.label, customerScope.label, periodRange].filter(Boolean);
  const scopeTooltip = [productScope.tooltip, customerScope.tooltip, periodRange]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="p-3 bg-surface border border-border rounded-card shadow-card hover:border-border-strong transition-all space-y-1.5">
      {/* Line 1: Name, kind chip + enabled switch */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          <h4 className="text-xs font-semibold text-text-primary truncate" title={activity.name}>
            {activity.name}
          </h4>
          <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-bg-subtle text-text-secondary border border-border shrink-0">
            {activity.kind === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment'}
          </span>
        </div>

        <label
          title={readOnly && actionsDisabled ? actionsDisabledTooltip : undefined}
          className={`inline-flex items-center gap-1.5 shrink-0 select-none ${readOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
        >
          <span className="text-[10px] font-medium text-text-secondary">{l.enabledLabel}</span>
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

      {/* Line 2: Plain-text scope, single line with ellipsis + full tooltip */}
      <div
        className="text-[11px] text-text-secondary truncate"
        title={scopeTooltip}
      >
        {scopeParts.join(' · ')}
      </div>

      {isConverted && activity.convertedToActivityId && (
        <div className="flex items-center gap-1.5 text-[10px]">
          <span className="px-1.5 py-0.5 font-medium rounded bg-bg-subtle text-text-secondary border border-border">
            {lc.convertedBadge}
          </span>
          {onViewLinked ? (
            <button
              type="button"
              onClick={() => onViewLinked(activity.convertedToActivityId!)}
              className="text-primary-700 hover:underline truncate"
            >
              {lc.alreadyConverted(activity.convertedToActivityName || activity.convertedToActivityId)}
            </button>
          ) : (
            <span className="text-text-secondary truncate">
              {lc.alreadyConverted(activity.convertedToActivityName || activity.convertedToActivityId)}
            </span>
          )}
        </div>
      )}

      {!isAssumption && activity.convertedFromAssumptionId && (
        <div className="text-[10px] text-text-secondary truncate">
          {onViewLinked ? (
            <button
              type="button"
              onClick={() => onViewLinked(activity.convertedFromAssumptionId!)}
              className="text-primary-700 hover:underline truncate"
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

      {/* Line 3: Driver chip with icon, impact + action buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          {driverLabel && DriverIcon && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-bg-subtle text-text-secondary border border-border shrink-0">
              <DriverIcon className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate max-w-28">{driverLabel}</span>
            </span>
          )}
          <span
            className={`text-[11px] font-semibold truncate ${
              impact.isNegative ? 'text-negative' : 'text-emerald-700'
            }`}
            title={impact.text}
          >
            {impact.text}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {isAssumption && (
            <button
              type="button"
              disabled={convertDisabled}
              title={convertDisabled ? convertDisabledReason : lc.action}
              onClick={() => !convertDisabled && onConvert?.(activity)}
              className="inline-flex items-center gap-1 px-2 h-6 text-[10px] font-medium whitespace-nowrap rounded-card border border-border text-text-primary hover:border-primary-700 hover:bg-primary-50 hover:text-primary-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <ArrowRightLeft className="w-2.5 h-2.5 shrink-0" />
              {lc.action}
            </button>
          )}
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => !actionsDisabled && onEdit(activity)}
            title={actionsDisabled ? actionsDisabledTooltip : l.edit}
            aria-label={`${l.edit}: ${activity.name}`}
            className="w-6 h-6 flex items-center justify-center rounded-card border border-border hover:border-primary-700 hover:bg-primary-50 text-text-secondary hover:text-primary-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Edit2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onVersions(activity)}
            title={l.versions}
            aria-label={`${l.versions}: ${activity.name}`}
            className="w-6 h-6 flex items-center justify-center rounded-card border border-border hover:border-primary-700 hover:bg-primary-50 text-text-secondary hover:text-primary-700 transition-colors"
          >
            <History className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => !actionsDisabled && onDuplicate(activity)}
            title={actionsDisabled ? actionsDisabledTooltip : l.duplicate}
            aria-label={`${l.duplicate}: ${activity.name}`}
            className="w-6 h-6 flex items-center justify-center rounded-card border border-border hover:border-primary-700 hover:bg-primary-50 text-text-secondary hover:text-primary-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => !actionsDisabled && onDelete(activity)}
            title={actionsDisabled ? actionsDisabledTooltip : l.delete}
            aria-label={`${l.delete}: ${activity.name}`}
            className="w-6 h-6 flex items-center justify-center rounded-card border border-border hover:border-negative hover:bg-negative-bg text-text-secondary hover:text-negative transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
