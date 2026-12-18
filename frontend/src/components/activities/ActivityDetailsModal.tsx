import React, { useState, useEffect, useMemo } from 'react';
import { X, Megaphone, Sliders } from 'lucide-react';
import { labels } from '../../constants/labels';
import { LEVEL_MAP } from '../../constants/hierarchy';
import { ActivityKind, DemandDriverId, HierarchyNode } from '../../types';
import { useActivities } from '../../hooks/useActivities';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { clipRangeToForecast, getGrainPeriods } from '../../utils/dateRange';

interface ActivityDetailsModalProps {
  isOpen: boolean;
  isHidden?: boolean;
  onClose: () => void;
  onChangeScope: () => void;
  hierarchyNodes: HierarchyNode[];
  initialKind?: ActivityKind;
}

export const ActivityDetailsModal: React.FC<ActivityDetailsModalProps> = ({
  isOpen,
  isHidden = false,
  onClose,
  onChangeScope,
  hierarchyNodes,
  initialKind = 'activity',
}) => {
  const { detailsModal: l } = labels.activity;
  const { drivers } = useActivities();
  const {
    productLevel,
    timeGrain,
    scope,
    apg,
    setActivityDraft,
    confirmActivityScope,
  } = useViewStore();
  const { appliedFilters, replaceAppliedFilters } = useFilterStore();

  const [kind, setKind] = useState<ActivityKind>(initialKind);
  const [name, setName] = useState('');
  const [driverId, setDriverId] = useState<DemandDriverId | ''>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [driverError, setDriverError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setKind(initialKind);
      setName('');
      setDriverId('');
      setNotes('');
      setError(null);
      setDriverError(null);
    }
  }, [isOpen, initialKind]);

  const forecastClip = useMemo(
    () => clipRangeToForecast(appliedFilters.startDate, appliedFilters.endDate, timeGrain),
    [appliedFilters.startDate, appliedFilters.endDate, timeGrain]
  );

  const scopeSummary = useMemo(() => {
    const levelLabel = LEVEL_MAP[productLevel]?.label || 'Brand';
    const nodeNameMap = new Map(hierarchyNodes.map((n) => [n.id, n.name]));
    const productNames =
      scope.length === 0
        ? `All (${levelLabel})`
        : `${levelLabel}: ${scope.map((id) => nodeNameMap.get(id) || id).join(', ')}`;
    const customerText = apg.length === 0 ? 'All APGs' : apg.join(', ');
    const grainName =
      timeGrain === 'half'
        ? 'Half-year'
        : timeGrain.charAt(0).toUpperCase() + timeGrain.slice(1);
    const timeText = forecastClip.hasForecast
      ? `${forecastClip.clippedFrom} – ${forecastClip.clippedTo} · ${grainName}`
      : `${appliedFilters.startDate} – ${appliedFilters.endDate} · ${grainName}`;
    return { productNames, customerText, timeText };
  }, [productLevel, hierarchyNodes, scope, apg, timeGrain, forecastClip, appliedFilters.startDate, appliedFilters.endDate]);

  if (!isOpen || isHidden) return null;

  const isCoarseGrain =
    timeGrain === 'quarter' || timeGrain === 'half' || timeGrain === 'year';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forecastClip.hasForecast) return;
    const trimmed = name.trim();
    let hasError = false;
    if (!trimmed) {
      setError(l.nameRequired);
      hasError = true;
    }
    if (!driverId) {
      setDriverError(l.driverRequired);
      hasError = true;
    }
    if (hasError || !driverId) return;

    const nodeIds =
      scope.length > 0
        ? scope
        : hierarchyNodes.filter((n) => n.level === productLevel).map((n) => n.id);

    if (forecastClip.wasClipped) {
      const periods = getGrainPeriods(timeGrain);
      const sIdx = Math.max(0, periods.indexOf(forecastClip.clippedFrom));
      const eIdx = Math.max(sIdx, periods.indexOf(forecastClip.clippedTo));
      replaceAppliedFilters(
        {
          ...appliedFilters,
          startDate: forecastClip.clippedFrom,
          endDate: forecastClip.clippedTo,
          timeRange: [sIdx, eIdx],
        },
        timeGrain
      );
    }

    setActivityDraft({
      kind,
      name: trimmed,
      driverIds: [driverId],
      notes: notes.trim(),
      scope: null,
      inputLevel: null,
      uplift: { mode: 'pct', sameInAllPeriods: true, byPeriod: {}, byRow: {} },
      overrides: [],
    });
    confirmActivityScope(
      {
        productLevel,
        nodeIds,
        apgs: apg,
        timeGrain,
        monthRange: {
          from: forecastClip.clippedFrom,
          to: forecastClip.clippedTo,
        },
      },
      productLevel
    );
    onClose();
  };

  const HeaderIcon = kind === 'adjustment' ? Sliders : Megaphone;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-surface border border-border rounded-card shadow-lg w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <HeaderIcon className="w-4 h-4 text-primary-700" />
            <h2 className="text-base font-semibold text-text-primary">{l.titleByKind[kind]}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-bg-subtle"
            aria-label={l.cancel}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto">
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1.5">
              {l.typeLabel}
            </label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={l.typeLabel}>
              {(['activity', 'adjustment'] as const).map((option) => {
                const active = kind === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setKind(option)}
                    className={`px-3 py-2 text-xs font-semibold rounded-card border transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary-50 text-primary-700 border-primary-400'
                        : 'bg-surface text-text-secondary border-border hover:bg-bg-subtle'
                    }`}
                  >
                    {l.typeOptions[option]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">
              {l.nameLabel} <span className="text-negative">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={l.namePlaceholderByKind[kind]}
              autoFocus
              className="w-full px-3 py-2 text-sm border border-border rounded-card bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            {error && <p className="text-xs text-negative mt-1">{error}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1.5">
              {l.driversLabel} <span className="text-negative">*</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-2 border border-border rounded-card bg-bg-subtle/40">
              {drivers.map((d) => {
                const checked = driverId === d.id;
                return (
                  <label
                    key={d.id}
                    className="flex items-center gap-2 text-xs text-text-primary cursor-pointer py-1 px-1.5 rounded hover:bg-bg-subtle"
                  >
                    <input
                      type="radio"
                      name="demandDriver"
                      checked={checked}
                      onChange={() => {
                        setDriverId(d.id);
                        if (driverError) setDriverError(null);
                      }}
                      className="border-border text-primary-700 focus:ring-primary-500"
                    />
                    <span className="truncate">{d.label}</span>
                  </label>
                );
              })}
            </div>
            {driverError && <p className="text-xs text-negative mt-1">{driverError}</p>}
          </div>

          <div className="p-2.5 border border-border rounded-card bg-bg-subtle/40 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-primary">{l.scopeLabel}</span>
              <button
                type="button"
                onClick={onChangeScope}
                className="text-xs font-medium text-primary-700 hover:underline cursor-pointer"
              >
                {l.changeScope}
              </button>
            </div>
            <div className="text-[11px] text-text-secondary space-y-0.5">
              <div className="truncate" title={scopeSummary.productNames}>
                <span className="font-medium text-text-primary">Product:</span> {scopeSummary.productNames}
              </div>
              <div className="truncate" title={scopeSummary.customerText}>
                <span className="font-medium text-text-primary">Customer:</span> {scopeSummary.customerText}
              </div>
              <div className="truncate" title={scopeSummary.timeText}>
                <span className="font-medium text-text-primary">Time:</span> {scopeSummary.timeText}
              </div>
            </div>

            {!forecastClip.hasForecast ? (
              <p className="text-[11px] font-medium text-negative">
                {isCoarseGrain
                  ? 'No forecast periods in scope (contains actualized months – switch to Month).'
                  : 'No forecast periods remain in the selected scope.'}
              </p>
            ) : forecastClip.wasClipped ? (
              <p className="text-[11px] text-amber-800">
                Actualized periods excluded; entry covers {forecastClip.clippedFrom} – {forecastClip.clippedTo}.
              </p>
            ) : null}

          </div>

          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">
              {l.notesLabel}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={l.notesPlaceholder}
              className="w-full px-3 py-2 text-sm border border-border rounded-card bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-sm font-medium text-text-secondary bg-surface border border-border rounded-card hover:bg-bg-subtle"
            >
              {l.cancel}
            </button>
            <button
              type="submit"
              disabled={!forecastClip.hasForecast}
              className="px-4 py-1.5 text-sm font-semibold text-white bg-primary-700 rounded-card hover:bg-primary-900 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {l.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

