import React, { useState, useEffect, useMemo } from 'react';
import { X, Megaphone, Sliders } from 'lucide-react';
import { labels } from '../../constants/labels';
import { LEVELS, LEVEL_MAP } from '../../constants/hierarchy';
import { ActivityKind, DemandDriverId, HierarchyNode, ProductLevelNum, TimeGrain } from '../../types';
import { useActivities } from '../../hooks/useActivities';
import { CustomerViewOption, useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { clipRangeToForecast, getDefaultRangeForGrain, getGrainPeriods } from '../../utils/dateRange';
import { formatSalesViewLabel } from '../header/SalesViewSelect';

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
    customerView,
    timeGrain,
    measure,
    salesBasis,
    packView,
    scope,
    apg,
    setProductLevel,
    setCustomerView,
    setTimeGrain,
    setScope,
    setActivityDraft,
    confirmActivityScope,
  } = useViewStore();
  const { appliedFilters, replaceAppliedFilters } = useFilterStore();

  const [kind, setKind] = useState<ActivityKind>(initialKind);
  const [name, setName] = useState('');
  const [driverId, setDriverId] = useState<DemandDriverId | ''>('');
  const [notes, setNotes] = useState('');
  const [selectedProductLevel, setSelectedProductLevel] = useState<ProductLevelNum>(productLevel);
  const [selectedCustomerLevel, setSelectedCustomerLevel] = useState<CustomerViewOption>(customerView);
  const [selectedTimeGrain, setSelectedTimeGrain] = useState<TimeGrain>(timeGrain);
  const [error, setError] = useState<string | null>(null);
  const [driverError, setDriverError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setKind(initialKind);
      setName('');
      setDriverId('');
      setNotes('');
      setSelectedProductLevel(productLevel);
      setSelectedCustomerLevel(customerView);
      setSelectedTimeGrain(timeGrain);
      setError(null);
      setDriverError(null);
    }
  }, [isOpen, initialKind, productLevel, customerView, timeGrain]);

  const rawRange = useMemo(() => {
    if (selectedTimeGrain === timeGrain) {
      return { from: appliedFilters.startDate, to: appliedFilters.endDate };
    }
    const def = getDefaultRangeForGrain(selectedTimeGrain);
    return { from: def.from, to: def.to };
  }, [selectedTimeGrain, timeGrain, appliedFilters.startDate, appliedFilters.endDate]);

  const forecastClip = useMemo(
    () => clipRangeToForecast(rawRange.from, rawRange.to, selectedTimeGrain),
    [rawRange.from, rawRange.to, selectedTimeGrain]
  );

  const scopeSummary = useMemo(() => {
    const levelLabel = LEVEL_MAP[selectedProductLevel]?.label || 'Brand';
    const nodeNameMap = new Map(hierarchyNodes.map((n) => [n.id, n.name]));
    const effectiveScope = selectedProductLevel === productLevel ? scope : [];
    const productNames =
      effectiveScope.length === 0
        ? `All (${levelLabel})`
        : `${levelLabel}: ${effectiveScope.map((id) => nodeNameMap.get(id) || id).join(', ')}`;
    const customerText = apg.length === 0 ? 'All APGs' : apg.join(', ');
    const grainName =
      selectedTimeGrain === 'half'
        ? 'Half-year'
        : selectedTimeGrain.charAt(0).toUpperCase() + selectedTimeGrain.slice(1);
    const timeText = forecastClip.hasForecast
      ? `${forecastClip.clippedFrom} – ${forecastClip.clippedTo} · ${grainName}`
      : `${rawRange.from} – ${rawRange.to} · ${grainName}`;
    return { productNames, customerText, timeText };
  }, [selectedProductLevel, productLevel, hierarchyNodes, scope, apg, selectedTimeGrain, forecastClip, rawRange]);

  if (!isOpen || isHidden) return null;

  const isCoarseGrain =
    selectedTimeGrain === 'quarter' || selectedTimeGrain === 'half' || selectedTimeGrain === 'year';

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

    const effectiveScope = selectedProductLevel === productLevel ? scope : [];
    const nodeIds =
      effectiveScope.length > 0
        ? effectiveScope
        : hierarchyNodes.filter((n) => n.level === selectedProductLevel).map((n) => n.id);

    if (selectedProductLevel !== productLevel) {
      setProductLevel(selectedProductLevel);
      setScope([]);
    }
    if (selectedCustomerLevel !== customerView) {
      setCustomerView(selectedCustomerLevel);
    }
    if (selectedTimeGrain !== timeGrain || forecastClip.wasClipped) {
      if (selectedTimeGrain !== timeGrain) {
        setTimeGrain(selectedTimeGrain);
      }
      const periods = getGrainPeriods(selectedTimeGrain);
      const sIdx = Math.max(0, periods.indexOf(forecastClip.clippedFrom));
      const eIdx = Math.max(sIdx, periods.indexOf(forecastClip.clippedTo));
      replaceAppliedFilters(
        {
          ...appliedFilters,
          startDate: forecastClip.clippedFrom,
          endDate: forecastClip.clippedTo,
          timeRange: [sIdx, eIdx],
        },
        selectedTimeGrain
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
        productLevel: selectedProductLevel,
        nodeIds,
        apgs: apg,
        timeGrain: selectedTimeGrain,
        monthRange: {
          from: forecastClip.clippedFrom,
          to: forecastClip.clippedTo,
        },
      },
      selectedProductLevel
    );
    onClose();
  };

  const HeaderIcon = kind === 'adjustment' ? Sliders : Megaphone;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-surface border border-border rounded-card shadow-lg w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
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

            <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-border/60">
              <div>
                <label className="block text-[10px] font-medium text-text-secondary mb-0.5">
                  Entry level
                </label>
                <select
                  value={selectedProductLevel}
                  onChange={(e) => setSelectedProductLevel(Number(e.target.value) as ProductLevelNum)}
                  className="w-full px-2 py-1 text-xs border border-border rounded bg-surface text-text-primary focus:outline-none focus:ring-1 focus:ring-primary-500"
                >
                  {LEVELS.map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-text-secondary mb-0.5">
                  Customer level
                </label>
                <select
                  value={selectedCustomerLevel}
                  onChange={(e) => setSelectedCustomerLevel(e.target.value as CustomerViewOption)}
                  className="w-full px-2 py-1 text-xs border border-border rounded bg-surface text-text-primary focus:outline-none focus:ring-1 focus:ring-primary-500"
                >
                  <option value="apg">APG</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-text-secondary mb-0.5">
                  Time grain
                </label>
                <select
                  value={selectedTimeGrain}
                  onChange={(e) => setSelectedTimeGrain(e.target.value as TimeGrain)}
                  className="w-full px-2 py-1 text-xs border border-border rounded bg-surface text-text-primary focus:outline-none focus:ring-1 focus:ring-primary-500"
                >
                  <option value="year">Year</option>
                  <option value="half">Half-year</option>
                  <option value="quarter">Quarter</option>
                  <option value="month">Month</option>
                  <option value="week">Week</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 pt-1 text-[11px] text-text-secondary">
              <span>
                <span className="font-medium text-text-primary">Measure:</span>{' '}
                {(labels.header.selects.measureOptions as Record<string, string>)[measure] || measure}
                {' · '}
                <span className="font-medium text-text-primary">Sales view:</span>{' '}
                {formatSalesViewLabel(salesBasis, packView)}
              </span>
              <span className="text-[10px] italic">Change in the header before creating</span>
            </div>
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

