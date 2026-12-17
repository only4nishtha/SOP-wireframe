import React, { useState, useEffect, useMemo } from 'react';
import { Drawer } from '../layout/Drawer';
import { TimeRangeSlider } from './TimeRangeSlider';
import { FilterActions } from './FilterActions';
import { HierarchyTreePicker } from './HierarchyTreePicker';
import { FilterSelect, SingleFilterSelect } from './FilterSelect';
import { HierarchyNode, Preset, PresetView } from '../../types';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { usePresetStore } from '../../store/presetStore';
import { usePresets } from '../../hooks/usePresets';
import { PresetsMenu } from '../presets/PresetsMenu';
import {
  computeTargetProductLevel,
  isPresetModified,
  resolvePresetScope,
} from '../../utils/presetUtils';
import { getDefaultRangeForGrain, getSnapshotHorizonRangeForGrain } from '../../utils/dateRange';
import { APG_OPTIONS } from '../../constants/hierarchy';
import { labels } from '../../constants/labels';
import { Bookmark, ChevronDown } from 'lucide-react';
import { useSnapshots } from '../../hooks/useCycle';
import { useSnapshotController } from '../../hooks/useSnapshotController';
import { buildSnapshotPickerOptions, parseSnapshotParam } from '../../utils/snapshotUtils';
import { AbcdFilter, PromoFilter, ScopeFilter } from '@shared/demandLayers';
import { getSnapshotById } from '@shared/snapshots';

interface FilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: () => void;
  onReset?: () => void;
  hierarchyNodes: HierarchyNode[];
  plannerOptions?: Array<{ id: string; name: string }>;
}

export const FilterDrawer: React.FC<FilterDrawerProps> = ({
  isOpen,
  onClose,
  onApply,
  hierarchyNodes,
  plannerOptions,
}) => {
  const {
    scope,
    apg,
    timeGrain,
    productLevel,
    measure,
    customerView,
    salesBasis,
    packView,
    promoFilter,
    abcdFilter,
    scopeFilter,
    setScope,
    setApg,
    setProductLevel,
    setTimeGrain,
    setMeasure,
    setCustomerView,
    setSalesBasis,
    setPackView,
    setPromoFilter,
    setAbcdFilter,
    setScopeFilter,
  } = useViewStore();
  const { activePresetId, setActivePresetId, openSavePresetModal } = usePresetStore();
  const { presets } = usePresets();
  const {
    appliedFilters,
    draftFilters,
    setDraftFilter,
    setTimeRangeDraft,
    applyFilters,
    resetDraft,
    discardDraft,
  } = useFilterStore();
  const { data: snapshots = [] } = useSnapshots();
  const { snapshotId, selectSnapshot } = useSnapshotController();
  const snapshotOptions = useMemo(() => buildSnapshotPickerOptions(snapshots), [snapshots]);

  // Draft state for scope/apg/cycle/activity (committed on Apply only)
  const [draftScope, setDraftScope] = useState<string[]>([]);
  const [draftApg, setDraftApg] = useState<string[]>([]);
  const [draftPlanningCycle, setDraftPlanningCycle] = useState<string>(
    snapshotId || ''
  );
  const [draftActivity, setDraftActivity] = useState<string>(
    appliedFilters.activity || 'Demand driver'
  );
  const [draftPlannerId, setDraftPlannerId] = useState<string>(
    appliedFilters.plannerId || ''
  );
  const [draftPromo, setDraftPromo] = useState<PromoFilter>(promoFilter);
  const [draftAbcd, setDraftAbcd] = useState<AbcdFilter>(abcdFilter);
  const [draftLayerScope, setDraftLayerScope] = useState<ScopeFilter>(scopeFilter);
  const [draftPresetId, setDraftPresetId] = useState<string | null>(activePresetId);
  const [draftView, setDraftView] = useState<PresetView | null>(null);

  // Sync draft from store whenever drawer opens
  useEffect(() => {
    if (isOpen) {
      setDraftScope([...scope]);
      setDraftApg([...apg]);
      setDraftPlanningCycle(snapshotId || '');
      setDraftActivity(appliedFilters.activity || 'Demand driver');
      setDraftPlannerId(appliedFilters.plannerId || '');
      setDraftPromo(promoFilter);
      setDraftAbcd(abcdFilter);
      setDraftLayerScope(scopeFilter);
      setDraftPresetId(activePresetId);
      setDraftView(null);
      discardDraft();
    }
  }, [isOpen, scope, apg, promoFilter, abcdFilter, scopeFilter, snapshotId, appliedFilters, activePresetId, discardDraft]);

  const draftSelectedPreset = useMemo(
    () => presets.find((p) => p.id === draftPresetId) || null,
    [presets, draftPresetId]
  );

  const isDraftPresetModified = useMemo(
    () =>
      isPresetModified(draftSelectedPreset, {
        scope: draftScope,
        apg: draftApg,
        appliedFilters: {
          planningCycle: draftPlanningCycle || 'Current cycle',
          activity: draftActivity,
          timeRange: draftFilters.timeRange,
          startDate: draftFilters.startDate,
          endDate: draftFilters.endDate,
        },
        productLevel: draftView ? draftView.productLevel : productLevel,
        timeGrain: draftView ? draftView.timeGrain : timeGrain,
        measure: draftView ? draftView.measure : measure,
        customerView: draftView ? draftView.customerView : customerView,
        salesBasis: draftView ? (draftView.salesBasis ?? 'primary') : salesBasis,
        packView: draftView ? (draftView.packView ?? 'unexploded') : packView,
        promo: draftPromo,
        abcd: draftAbcd,
        layerScope: draftLayerScope,
      }),
    [
      draftSelectedPreset,
      draftScope,
      draftApg,
      draftPlanningCycle,
      draftActivity,
      draftPromo,
      draftAbcd,
      draftLayerScope,
      draftFilters,
      draftView,
      productLevel,
      timeGrain,
      measure,
      customerView,
      salesBasis,
      packView,
    ]
  );

  const handleSelectPresetInDraft = (preset: Preset | null) => {
    if (!preset) {
      setDraftPresetId(null);
      setDraftView(null);
      setDraftScope([]);
      setDraftApg([]);
      setDraftPlanningCycle('');
      setDraftActivity('Demand driver');
      setDraftPromo('all');
      setDraftAbcd('all');
      setDraftLayerScope('all');
      resetDraft(timeGrain);
      return;
    }

    const { validScope } = resolvePresetScope(preset.filters.scope || [], hierarchyNodes);
    setDraftPresetId(preset.id);
    setDraftScope(validScope);
    setDraftApg([...(preset.filters.apg || [])]);
    setDraftPlanningCycle(parseSnapshotParam(preset.filters.planningCycle) || '');
    setDraftActivity(preset.filters.activity || 'Demand driver');
    setDraftPromo(preset.filters.promo ?? 'all');
    setDraftAbcd(preset.filters.abcd ?? 'all');
    setDraftLayerScope(preset.filters.layerScope ?? 'all');
    setDraftView(preset.view);

    if (preset.filters.timeRange) {
      setDraftFilter('timeRange', preset.filters.timeRange.timeRange);
      setDraftFilter('startDate', preset.filters.timeRange.startDate);
      setDraftFilter('endDate', preset.filters.timeRange.endDate);
    } else if (preset.view) {
      const def = getDefaultRangeForGrain(preset.view.timeGrain);
      setDraftFilter('timeRange', def.range);
      setDraftFilter('startDate', def.from);
      setDraftFilter('endDate', def.to);
    }
  };

  // Determine if draft differs from applied state
  const hasChanges = useMemo(() => {
    if (draftPresetId !== activePresetId || draftView !== null) return true;
    // 1. Compare scope
    if (draftScope.length !== scope.length) return true;
    const scopeSet = new Set(scope);
    for (const s of draftScope) {
      if (!scopeSet.has(s)) return true;
    }

    // 2. Compare apg
    if (draftApg.length !== apg.length) return true;
    const apgSet = new Set(apg);
    for (const a of draftApg) {
      if (!apgSet.has(a)) return true;
    }

    // 3. Compare snapshot / planning cycle
    if (draftPlanningCycle !== (snapshotId || '')) {
      return true;
    }

    // 4. Compare activity
    if (draftActivity !== (appliedFilters.activity || 'Demand driver')) {
      return true;
    }

    // 4b. Compare planner
    if (draftPlannerId !== (appliedFilters.plannerId || '')) {
      return true;
    }

    if (draftPromo !== promoFilter || draftAbcd !== abcdFilter || draftLayerScope !== scopeFilter) {
      return true;
    }

    // 5. Compare time range
    if (
      draftFilters.timeRange[0] !== appliedFilters.timeRange[0] ||
      draftFilters.timeRange[1] !== appliedFilters.timeRange[1] ||
      draftFilters.startDate !== appliedFilters.startDate ||
      draftFilters.endDate !== appliedFilters.endDate
    ) {
      return true;
    }

    return false;
  }, [
    scope,
    draftScope,
    apg,
    draftApg,
    draftPlanningCycle,
    draftActivity,
    draftPlannerId,
    draftPromo,
    draftAbcd,
    draftLayerScope,
    promoFilter,
    abcdFilter,
    scopeFilter,
    snapshotId,
    appliedFilters,
    draftFilters,
    draftPresetId,
    activePresetId,
    draftView,
  ]);

  const handleApply = () => {
    setScope(draftScope);
    setApg(draftApg);
    setPromoFilter(draftPromo);
    setAbcdFilter(draftAbcd);
    setScopeFilter(draftLayerScope);
    const nextSnapshotId = parseSnapshotParam(draftPlanningCycle);
    if (nextSnapshotId !== (snapshotId || null)) {
      selectSnapshot(nextSnapshotId, { syncUrl: true });
    }
    setDraftFilter('planningCycle', nextSnapshotId || 'Current cycle');
    setDraftFilter('activity', draftActivity);
    setDraftFilter('plannerId', draftPlannerId);
    applyFilters();
    if (draftView) {
      const nextLevel = computeTargetProductLevel(
        draftView.productLevel,
        draftScope,
        hierarchyNodes
      );
      setTimeGrain(draftView.timeGrain);
      setMeasure(draftView.measure);
      setCustomerView(draftView.customerView);
      setSalesBasis(draftView.salesBasis ?? 'primary');
      setPackView(draftView.packView ?? 'unexploded');
      setProductLevel(nextLevel);
    }
    if (draftPresetId !== activePresetId) {
      setActivePresetId(draftPresetId);
    }
    onApply();
    onClose();
  };

  const handleReset = () => {
    // Clears the DRAFT only (nothing changes in applied state until Apply)
    setDraftScope([]);
    setDraftApg([]);
    setDraftPlanningCycle('');
    setDraftActivity('Demand driver');
    setDraftPlannerId('');
    setDraftPromo('all');
    setDraftAbcd('all');
    setDraftLayerScope('all');
    resetDraft(timeGrain);
  };

  const handleClose = () => {
    // Discard draft – revert to current applied store values
    setDraftScope([...scope]);
    setDraftApg([...apg]);
    setDraftPlanningCycle(snapshotId || '');
    setDraftActivity(appliedFilters.activity || 'Demand driver');
    setDraftPlannerId(appliedFilters.plannerId || '');
    setDraftPromo(promoFilter);
    setDraftAbcd(abcdFilter);
    setDraftLayerScope(scopeFilter);
    discardDraft();
    onClose();
  };

  return (
    <Drawer isOpen={isOpen} onClose={handleClose} title={labels.filterDrawer.title}>
      <div className="flex flex-col h-full justify-between">
        <div className="space-y-5">
          {/* Preset selector (hidden when user has no presets) */}
          <PresetsMenu
            hierarchyNodes={hierarchyNodes}
            variant="select"
            selectedPresetId={draftPresetId}
            isModifiedOverride={isDraftPresetModified}
            onSelectPreset={handleSelectPresetInDraft}
          />

          {/* Time range slider */}
          <TimeRangeSlider
            grain={timeGrain}
            snapshotIdOverride={draftPlanningCycle || null}
            range={draftFilters.timeRange}
            startDate={draftFilters.startDate}
            endDate={draftFilters.endDate}
            onChangeRange={(r) => setTimeRangeDraft(r, timeGrain)}
            onChangeStartDate={(d) => {
              setDraftFilter('startDate', d);
            }}
            onChangeEndDate={(d) => {
              setDraftFilter('endDate', d);
            }}
          />

          {/* Planning cycle / Snapshot single-select */}
          <div className="relative">
            <label className="block text-[11px] font-semibold text-text-secondary uppercase tracking-wider mb-1">
              {labels.exports.context.planningCycle}
            </label>
            <div className="relative">
              <select
                value={draftPlanningCycle}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftPlanningCycle(val);
                  const snap = val ? getSnapshotById(val) : undefined;
                  if (snap?.frozen) {
                    const clamped = getSnapshotHorizonRangeForGrain(
                      snap.horizonStart,
                      snap.horizonEnd,
                      timeGrain
                    );
                    setDraftFilter('timeRange', clamped.range);
                    setDraftFilter('startDate', clamped.from);
                    setDraftFilter('endDate', clamped.to);
                  } else {
                    const def = getDefaultRangeForGrain(timeGrain);
                    setDraftFilter('timeRange', def.range);
                    setDraftFilter('startDate', def.from);
                    setDraftFilter('endDate', def.to);
                  }
                }}
                className="w-full text-xs font-medium text-text-primary bg-surface border border-border rounded-card px-3 py-2 pr-8 appearance-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus:border-primary-700 cursor-pointer hover:border-border-strong transition-colors"
              >
                {snapshotOptions.map((opt) => (
                  <option key={opt.value || '__current__'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-text-secondary absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Activity single-select */}
          <div className="relative">
            <label className="block text-[11px] font-semibold text-text-secondary uppercase tracking-wider mb-1">
              Activity
            </label>
            <div className="relative">
              <select
                value={draftActivity}
                onChange={(e) => setDraftActivity(e.target.value)}
                className="w-full text-xs font-medium text-text-primary bg-surface border border-border rounded-card px-3 py-2 pr-8 appearance-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus:border-primary-700 cursor-pointer hover:border-border-strong transition-colors"
              >
                <option value="Demand driver">Demand driver</option>
                <option value="Business activity">Business activity</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-text-secondary absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Product hierarchy picker */}
          <div>
            <p className="text-xs font-semibold text-text-secondary mb-1.5">Product hierarchy</p>
            <HierarchyTreePicker
              nodes={hierarchyNodes}
              value={draftScope}
              onChange={setDraftScope}
            />
          </div>

          {/* APG multi-select */}
          <FilterSelect
            label="APG (Account Planning Group)"
            options={APG_OPTIONS as unknown as string[]}
            selected={draftApg}
            onChange={setDraftApg}
            allLabel="All APGs"
          />

          {/* Promo filter */}
          <SingleFilterSelect
            label="Promo"
            value={draftPromo}
            onChange={(v) => setDraftPromo(v as PromoFilter)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'promo', label: 'Promo only' },
              { value: 'non_promo', label: 'Non-promo only' },
            ]}
          />

          {/* ABCD segment filter */}
          <SingleFilterSelect
            label="ABCD segment"
            value={draftAbcd}
            onChange={(v) => setDraftAbcd(v as AbcdFilter)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'A', label: 'A' },
              { value: 'B', label: 'B' },
              { value: 'C', label: 'C' },
              { value: 'D', label: 'D' },
            ]}
          />

          {/* Scope filter */}
          <SingleFilterSelect
            label="Scope"
            value={draftLayerScope}
            onChange={(v) => setDraftLayerScope(v as ScopeFilter)}
            options={[
              { value: 'all', label: 'All, including out of scope' },
              { value: 'in_scope', label: 'In scope only' },
              { value: 'out_of_scope', label: 'Out of scope only' },
            ]}
          />

          {/* Planner filter (Leadership view) */}
          {plannerOptions && (
            <SingleFilterSelect
              label={labels.leadership.plannerFilter.label}
              value={draftPlannerId}
              onChange={setDraftPlannerId}
              options={[
                { value: '', label: labels.leadership.plannerFilter.all },
                ...plannerOptions.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                openSavePresetModal({
                  filters: {
                    scope: [...draftScope],
                    apg: [...draftApg],
                    planningCycle: draftPlanningCycle || 'Current cycle',
                    activity: draftActivity || 'Demand driver',
                    promo: draftPromo,
                    abcd: draftAbcd,
                    layerScope: draftLayerScope,
                    timeRange: {
                      timeRange: draftFilters.timeRange,
                      startDate: draftFilters.startDate,
                      endDate: draftFilters.endDate,
                    },
                  },
                  view: {
                    productLevel,
                    timeGrain,
                    measure,
                    customerView,
                    salesBasis,
                    packView,
                  },
                  fromDrawer: true,
                  onAfterSave: handleApply,
                });
              }}
              className="text-xs font-semibold text-primary-700 hover:text-primary-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Save as preset…
            </button>
          </div>
          <FilterActions
            onApply={handleApply}
            onReset={handleReset}
            onClose={handleClose}
            isApplyDisabled={!hasChanges}
            hasChanges={hasChanges}
          />
        </div>
      </div>
    </Drawer>
  );
};
