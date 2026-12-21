import React, { useState, useMemo } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Activity, CreateScenarioDto, DemandDriver, HierarchyNode, Scenario } from '../../types';
import { ActivityFilterBar } from './ActivityFilterBar';
import {
  ActivityFilterState,
  DEFAULT_ACTIVITY_FILTERS,
  filterActivities,
  formatCustomerScope,
  formatImpact,
  formatPeriodRange,
  formatProductScope,
} from './activityHelpers';

interface CreateScenarioViewProps {
  activities: Activity[];
  drivers: DemandDriver[];
  hierarchyNodes: HierarchyNode[];
  committedScenario?: Scenario;
  initialSelectedIds?: string[];
  isCycleFrozen: boolean;
  isSnapshotReadOnly?: boolean;
  snapshotDisabledTooltip?: string;
  isSubmitting: boolean;
  onCancel: () => void;
  onCreate: (dto: CreateScenarioDto) => Promise<void>;
}

export const CreateScenarioView: React.FC<CreateScenarioViewProps> = ({
  activities,
  drivers,
  hierarchyNodes,
  committedScenario,
  initialSelectedIds,
  isCycleFrozen,
  isSnapshotReadOnly = false,
  snapshotDisabledTooltip,
  isSubmitting,
  onCancel,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [filters, setFilters] = useState<ActivityFilterState>(DEFAULT_ACTIVITY_FILTERS);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(initialSelectedIds || []));
  const [commitOnCreate, setCommitOnCreate] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [error, setError] = useState('');

  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d.label])), [drivers]);
  const nodeById = useMemo(
    () => new Map(hierarchyNodes.map((n) => [n.id, n])),
    [hierarchyNodes]
  );

  const filteredItems = useMemo(
    () => filterActivities(activities, filters, nodeById, drivers),
    [activities, filters, nodeById, drivers]
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setError('');
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of filteredItems) {
        next.add(item.id);
      }
      return next;
    });
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a scenario name.');
      return;
    }
    if (selectedIds.size === 0) {
      setError('Select at least one adjustment or assumption (R/O).');
      return;
    }
    if (commitOnCreate && committedScenario && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }

    const items = activities
      .filter((a) => selectedIds.has(a.id))
      .map((a) => ({ activityId: a.id, version: a.version || 1 }));

    try {
      await onCreate({ name: trimmed, items, commit: commitOnCreate });
    } catch (err: any) {
      setError(err?.message || 'Could not create scenario.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-card border border-border hover:bg-bg-subtle text-text-secondary cursor-pointer"
          aria-label="Back to scenarios"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-text-primary">
          Create scenario
        </h3>
      </div>

      <div>
        <label className="block text-xs font-semibold text-text-primary mb-1">
          Scenario name <span className="text-negative">*</span>
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          placeholder="e.g., Q2 Base Plan"
          className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-card focus:outline-none focus:border-primary-700"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-text-primary">
            Select adjustments & assumptions (R/O) ({selectedIds.size} selected)
          </span>
          {filteredItems.length > 0 && (
            <button
              type="button"
              onClick={handleSelectAllFiltered}
              className="text-[11px] font-semibold text-primary-700 hover:underline cursor-pointer shrink-0"
            >
              Select all filtered
            </button>
          )}
        </div>

        <ActivityFilterBar
          filters={filters}
          onChange={setFilters}
          hierarchyNodes={hierarchyNodes}
          drivers={drivers}
          placeholder="Search adjustments & assumptions (R/O)…"
        />

        <div className="max-h-60 overflow-y-auto border border-border rounded-card divide-y divide-border bg-surface">
          {filteredItems.length === 0 ? (
            <div className="p-4 text-center text-xs text-text-secondary">No matching items.</div>
          ) : (
            filteredItems.map((item) => {
              const checked = selectedIds.has(item.id);
              const productScope = formatProductScope(item.scope?.nodeIds || [], nodeById);
              const customerScope = formatCustomerScope(item.scope?.apgs || []);
              const periodRange = formatPeriodRange(
                item.scope?.monthRange?.from,
                item.scope?.monthRange?.to
              );
              const impact = formatImpact(item.totalUpliftUnits, item.totalUpliftPct);
              const driverLabel =
                item.driverIds && item.driverIds.length > 0
                  ? driverMap.get(item.driverIds[0]) || item.driverIds[0]
                  : null;
              const scopeParts = [productScope.label, customerScope.label, periodRange].filter(Boolean);
              const scopeTooltip = [productScope.tooltip, customerScope.tooltip, periodRange]
                .filter(Boolean)
                .join(' · ');

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className={`w-full px-3 py-2 text-left flex items-start gap-2.5 hover:bg-bg-subtle transition-colors cursor-pointer ${
                    checked ? 'bg-primary-50/60' : ''
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-primary-700 border-primary-700 text-white'
                        : 'border-border-strong bg-surface'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    {/* Line 1: Name, kind, version + impact */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-text-primary truncate">
                          {item.name}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-bg-subtle text-text-secondary border border-border shrink-0">
                          {item.kind === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment'}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-primary-100 text-primary-900 shrink-0">
                          v{item.version || 1}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          impact.isNegative ? 'text-negative' : 'text-emerald-700'
                        }`}
                      >
                        {impact.text}
                      </span>
                    </div>

                    {/* Line 2: Real scope + driver chip */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="text-[11px] text-text-secondary truncate"
                        title={scopeTooltip}
                      >
                        {scopeParts.join(' · ')}
                      </span>
                      {driverLabel && (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-bg-subtle text-text-secondary border border-border shrink-0">
                          {driverLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      <label
        className={`flex items-start gap-2 text-xs ${
          isCycleFrozen ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <input
          type="checkbox"
          checked={commitOnCreate}
          disabled={isCycleFrozen}
          onChange={(e) => {
            setCommitOnCreate(e.target.checked);
            setConfirmReplace(false);
          }}
          className="mt-0.5 accent-primary-700"
        />
        <span>
          <span className="font-medium text-text-primary">Commit this scenario</span>
          {isCycleFrozen && (
            <span className="block text-[11px] text-text-secondary">
              Disabled while planning cycle is frozen or locked.
            </span>
          )}
        </span>
      </label>

      {confirmReplace && committedScenario && (
        <div className="p-2.5 rounded-card bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Replace currently committed scenario <strong>"{committedScenario.name}"</strong>? Click Create again to confirm.
        </div>
      )}

      {error && <p className="text-xs text-negative font-medium">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-xs font-medium rounded-card border border-border hover:bg-bg-subtle text-text-primary cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting || isSnapshotReadOnly}
          title={isSnapshotReadOnly ? snapshotDisabledTooltip : undefined}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-card bg-primary-700 text-white hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isSubmitting ? 'Creating…' : confirmReplace ? 'Confirm & Create' : 'Create scenario'}
        </button>
      </div>
    </form>
  );
};
