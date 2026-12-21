import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, CloudUpload, RefreshCw } from 'lucide-react';
import { Activity, DemandDriver, HierarchyNode, Scenario, UpdateScenarioDto } from '../../types';
import { StatusBadge } from './StatusBadge';
import {
  formatCustomerScope,
  formatPeriodRange,
  formatProductScope,
  getDriverIcon,
} from './activityHelpers';

interface ScenarioDetailViewProps {
  scenario: Scenario;
  activities: Activity[];
  drivers: DemandDriver[];
  nodeById: Map<string, HierarchyNode>;
  committedScenario?: Scenario;
  isCycleFrozen: boolean;
  isSnapshotReadOnly?: boolean;
  snapshotDisabledTooltip?: string;
  isUpdating: boolean;
  isCommitting: boolean;
  onBack: () => void;
  onUpdate: (id: string, dto: UpdateScenarioDto) => Promise<void>;
  onCommit: (id: string) => Promise<void>;
}

export const ScenarioDetailView: React.FC<ScenarioDetailViewProps> = ({
  scenario,
  activities,
  drivers,
  nodeById,
  committedScenario,
  isCycleFrozen,
  isSnapshotReadOnly = false,
  snapshotDisabledTooltip,
  isUpdating,
  isCommitting,
  onBack,
  onUpdate,
  onCommit,
}) => {
  const [name, setName] = useState(scenario.name);
  const [nameError, setNameError] = useState('');
  const [confirmReplaceCommit, setConfirmReplaceCommit] = useState(false);

  useEffect(() => {
    setName(scenario.name);
    setNameError('');
    setConfirmReplaceCommit(false);
  }, [scenario.id, scenario.name]);

  const activityById = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);
  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d.label])), [drivers]);
  const nameChanged = name.trim() !== scenario.name;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSnapshotReadOnly) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a scenario name.');
      return;
    }
    try {
      await onUpdate(scenario.id, { name: trimmed });
      setNameError('');
    } catch (err: any) {
      setNameError(err?.message || 'Could not update scenario name.');
    }
  };

  const handleUpdateItemVersion = async (activityId: string, latestVersion: number) => {
    if (isSnapshotReadOnly) return;
    const nextItems = scenario.items.map((ref) =>
      ref.activityId === activityId ? { ...ref, version: latestVersion } : ref
    );
    await onUpdate(scenario.id, { items: nextItems });
  };

  const handleCommitClick = async () => {
    if (isCycleFrozen) return;
    if (committedScenario && committedScenario.id !== scenario.id && !confirmReplaceCommit) {
      setConfirmReplaceCommit(true);
      return;
    }
    setConfirmReplaceCommit(false);
    await onCommit(scenario.id);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-card border border-border hover:bg-bg-subtle text-text-secondary cursor-pointer shrink-0"
            aria-label="Back to scenarios"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-text-primary truncate">
            Scenario details
          </h3>
        </div>
        <StatusBadge status={scenario.status} />
      </div>

      {/* Editable name only */}
      <form onSubmit={handleSaveName} className="space-y-1.5">
        <label className="block text-xs font-semibold text-text-primary">Scenario name</label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={name}
            disabled={isSnapshotReadOnly}
            title={isSnapshotReadOnly ? snapshotDisabledTooltip : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setNameError('');
            }}
            className="flex-1 px-3 py-1.5 text-xs bg-surface border border-border rounded-card focus:outline-none focus:border-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={isSnapshotReadOnly || !nameChanged || isUpdating}
            title={isSnapshotReadOnly ? snapshotDisabledTooltip : undefined}
            className="px-3 py-1.5 text-xs font-semibold rounded-card bg-primary-700 text-white hover:bg-primary-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Save
          </button>
        </div>
        {nameError && <p className="text-xs text-negative">{nameError}</p>}
      </form>

      {/* Commit action */}
      {scenario.status !== 'committed' && (
        <div className="space-y-2">
          <button
            type="button"
            disabled={isCycleFrozen || isCommitting}
            onClick={handleCommitClick}
            title={
              isSnapshotReadOnly
                ? snapshotDisabledTooltip
                : isCycleFrozen
                  ? 'Planning cycle is frozen or locked'
                  : 'Commit this scenario'
            }
            className="w-full py-2 px-3 rounded-card text-xs font-semibold flex items-center justify-center gap-1.5 bg-primary-700 text-white hover:bg-primary-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {isCommitting
              ? 'Committing…'
              : confirmReplaceCommit
                ? 'Confirm replace committed scenario'
                : 'Commit scenario'}
          </button>
          {isCycleFrozen && (
            <p className="text-[11px] text-text-secondary">
              Commit is disabled while the planning cycle is frozen or locked.
            </p>
          )}
          {confirmReplaceCommit && committedScenario && (
            <div className="p-2.5 rounded-card bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Replace currently committed scenario <strong>"{committedScenario.name}"</strong>? Click again to confirm.
            </div>
          )}
        </div>
      )}

      {/* Scenario items */}
      <div className="space-y-2 pt-2 border-t border-border">
        <div className="text-xs font-semibold text-text-primary">
          Items ({scenario.items.length})
        </div>
        <div className="space-y-2">
          {scenario.items.map((ref) => {
            const act = activityById.get(ref.activityId);
            const hasNewer = Boolean(act && act.version > ref.version);
            const productScope = act
              ? formatProductScope(act.scope?.nodeIds || [], nodeById)
              : null;
            const customerScope = act ? formatCustomerScope(act.scope?.apgs || []) : null;
            const periodRange = act
              ? formatPeriodRange(act.scope?.monthRange?.from, act.scope?.monthRange?.to)
              : '';
            const scopeParts = [
              productScope?.label,
              customerScope?.label,
              periodRange,
            ].filter(Boolean);
            const scopeTooltip = [
              productScope?.tooltip,
              customerScope?.tooltip,
              periodRange,
            ]
              .filter(Boolean)
              .join(' · ');
            const driverId = act?.driverIds?.[0];
            const driverLabel = driverId ? driverMap.get(driverId) || driverId : null;
            const DriverIcon = driverId ? getDriverIcon(driverId) : null;

            return (
              <div
                key={ref.activityId}
                className="p-3 bg-surface border border-border rounded-card space-y-1.5"
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className="text-xs font-semibold text-text-primary truncate"
                    title={act?.name || ref.activityId}
                  >
                    {act?.name || ref.activityId}
                  </span>
                  {act && (
                    <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-bg-subtle text-text-secondary border border-border shrink-0">
                      {act.kind === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment'}
                    </span>
                  )}
                </div>

                {scopeParts.length > 0 && (
                  <div className="text-[11px] text-text-secondary truncate" title={scopeTooltip}>
                    {scopeParts.join(' · ')}
                  </div>
                )}

                {driverLabel && DriverIcon && (
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-bg-subtle text-text-secondary border border-border">
                      <DriverIcon className="w-2.5 h-2.5 shrink-0" />
                      <span>{driverLabel}</span>
                    </span>
                  </div>
                )}

                {hasNewer && act && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/60">
                    <span className="text-[11px] font-medium text-amber-800">
                      Newer version available
                    </span>
                    <button
                      type="button"
                      disabled={isSnapshotReadOnly || isUpdating}
                      title={isSnapshotReadOnly ? snapshotDisabledTooltip : undefined}
                      onClick={() => handleUpdateItemVersion(ref.activityId, act.version)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-card bg-amber-100 text-amber-900 hover:bg-amber-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Update to v{act.version}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
