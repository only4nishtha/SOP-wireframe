import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { Drawer } from '../layout/Drawer';
import { OutdatedScenarioItem, ScenarioCard } from './ScenarioCard';
import { ActivityCard } from './ActivityCard';
import { CreateScenarioView } from './CreateScenarioView';
import { ScenarioDetailView } from './ScenarioDetailView';
import {
  DEFAULT_SCENARIO_FILTERS,
  ScenarioFilters,
  SectionFilterBar,
} from './SectionFilterBar';
import { ActivityFilterBar } from './ActivityFilterBar';
import {
  ActivityFilterState,
  DEFAULT_ACTIVITY_FILTERS,
  filterActivities,
} from './activityHelpers';
import { ActivityVersionsModal } from '../activities/ActivityVersionsModal';
import { DeleteActivityModal } from '../activities/DeleteActivityModal';
import {
  Activity,
  ActivityVersionSnapshot,
  CreateScenarioDto,
  HierarchyNode,
  Scenario,
  UpdateScenarioDto,
} from '../../types';
import { useScenarios } from '../../hooks/useScenarios';
import { useActivities } from '../../hooks/useActivities';
import { useCycle } from '../../hooks/useCycle';
import { useScenarioStore } from '../../store/scenarioStore';
import { useUiStore } from '../../store/uiStore';
import { useViewStore } from '../../store/viewStore';
import { getSnapshotById } from '@shared/snapshots';
import { loadActivityIntoEditor, loadAssumptionForConversion } from '../../utils/activityEditor';
import { labels } from '../../constants/labels';

interface ScenarioSelectorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  hierarchyNodes?: HierarchyNode[];
}

type DrawerMode = 'list' | 'create' | 'detail';

const SECTIONS_STORAGE_KEY = 'scenarios-drawer-sections';

interface SectionOpenState {
  scenarios: boolean;
  adjustments: boolean;
  assumptions: boolean;
}

const DEFAULT_SECTION_OPEN: SectionOpenState = {
  scenarios: true,
  adjustments: true,
  assumptions: true,
};

function readSectionOpenState(): SectionOpenState {
  try {
    const raw = sessionStorage.getItem(SECTIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_SECTION_OPEN;
    const parsed = JSON.parse(raw);
    return {
      scenarios: typeof parsed.scenarios === 'boolean' ? parsed.scenarios : true,
      adjustments: typeof parsed.adjustments === 'boolean' ? parsed.adjustments : true,
      assumptions: typeof parsed.assumptions === 'boolean' ? parsed.assumptions : true,
    };
  } catch {
    return DEFAULT_SECTION_OPEN;
  }
}

export const ScenarioSelectorDrawer: React.FC<ScenarioSelectorDrawerProps> = ({
  isOpen,
  onClose,
  hierarchyNodes = [],
}) => {
  const {
    scenarios,
    isLoading,
    createScenario,
    isCreating,
    updateScenario,
    isUpdating,
    commitScenario,
    isCommitting,
  } = useScenarios();
  const {
    activities,
    drivers,
    isLoadingActivities,
    duplicateActivity,
    deleteActivity,
    isDeleting,
    getActivityVersions,
  } = useActivities();
  const { cycle } = useCycle();
  const { activeScenario, isBaselineOnly, customMixIds, toggleCustomMixItem, clearCustomMix } = useScenarioStore();
  const { setDeleteScenarioTarget, addToast } = useUiStore();
  const snapshotId = useViewStore((s) => s.snapshotId);
  const activeSnapshot = snapshotId ? getSnapshotById(snapshotId) : undefined;
  const isSnapshotReadOnly = Boolean(activeSnapshot?.frozen);
  const snapshotDisabledTooltip = labels.snapshot.disabledTooltip(activeSnapshot?.label);

  const [mode, setMode] = useState<DrawerMode>('list');
  const [detailScenarioId, setDetailScenarioId] = useState<string | null>(null);
  const [createInitialIds, setCreateInitialIds] = useState<string[] | undefined>(undefined);

  const [scenFilters, setScenFilters] = useState<ScenarioFilters>(DEFAULT_SCENARIO_FILTERS);
  const [actFilters, setActFilters] = useState<ActivityFilterState>(DEFAULT_ACTIVITY_FILTERS);
  const [adjFilters, setAdjFilters] = useState<ActivityFilterState>(DEFAULT_ACTIVITY_FILTERS);

  const [versionsTarget, setVersionsTarget] = useState<Activity | null>(null);
  const [deleteActivityTarget, setDeleteActivityTarget] = useState<{ id: string; name: string } | null>(null);
  const [sectionOpen, setSectionOpen] = useState<SectionOpenState>(readSectionOpenState);
  const [highlightedActivityId, setHighlightedActivityId] = useState<string | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify(sectionOpen));
    } catch {
      // ignore storage errors
    }
  }, [sectionOpen]);

  const toggleSection = (key: keyof SectionOpenState) => {
    setSectionOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const { scenarioDrawer: l } = labels;
  const { toasts: actToasts } = labels.activity;
  const isCycleFrozen = cycle?.status === 'frozen' || cycle?.status === 'locked' || isSnapshotReadOnly;

  const committedScenario = useMemo(
    () => scenarios.find((s) => s.status === 'committed'),
    [scenarios]
  );

  const activityById = useMemo(
    () => new Map(activities.map((a) => [a.id, a])),
    [activities]
  );

  const nodeById = useMemo(
    () => new Map(hierarchyNodes.map((n) => [n.id, n])),
    [hierarchyNodes]
  );

  const detailScenario = useMemo(
    () => scenarios.find((s) => s.id === detailScenarioId) || null,
    [scenarios, detailScenarioId]
  );

  const isBaselineView = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const effectiveEnabledIds = useMemo(
    () =>
      isBaselineView
        ? new Set(customMixIds)
        : new Set((activeScenario?.items || []).map((ref) => ref.activityId)),
    [isBaselineView, customMixIds, activeScenario]
  );

  const activitiesWithEffectiveEnabled = useMemo(
    () => activities.map((a) => ({ ...a, enabled: effectiveEnabledIds.has(a.id) })),
    [activities, effectiveEnabledIds]
  );

  const onlyActivities = useMemo(
    () => activitiesWithEffectiveEnabled.filter((a) => a.kind !== 'adjustment'),
    [activitiesWithEffectiveEnabled]
  );
  const onlyAdjustments = useMemo(
    () => activitiesWithEffectiveEnabled.filter((a) => a.kind === 'adjustment'),
    [activitiesWithEffectiveEnabled]
  );

  const filteredScenarios = useMemo(() => {
    const q = scenFilters.search.trim().toLowerCase();
    const seen = new Set<string>();
    return scenarios.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      if (q && !s.name.toLowerCase().includes(q)) return false;
      if (scenFilters.status !== 'all' && s.status !== scenFilters.status) return false;
      return true;
    });
  }, [scenarios, scenFilters]);

  const filteredActivities = useMemo(
    () => filterActivities(onlyActivities, actFilters, nodeById, drivers),
    [onlyActivities, actFilters, nodeById, drivers]
  );
  const filteredAdjustments = useMemo(
    () => filterActivities(onlyAdjustments, adjFilters, nodeById, drivers),
    [onlyAdjustments, adjFilters, nodeById, drivers]
  );
  const activeAssumptionsCount = useMemo(
    () => filteredAdjustments.filter((a) => !a.convertedToActivityId).length,
    [filteredAdjustments]
  );
  const visibleAssumptions = useMemo(
    () =>
      adjFilters.showConverted
        ? filteredAdjustments
        : filteredAdjustments.filter((a) => !a.convertedToActivityId),
    [filteredAdjustments, adjFilters.showConverted]
  );
  const hiddenAdjustmentsCount = Math.max(0, onlyActivities.length - filteredActivities.length);
  const assumptionsPoolCount = useMemo(
    () =>
      adjFilters.showConverted
        ? onlyAdjustments.length
        : onlyAdjustments.filter((a) => !a.convertedToActivityId).length,
    [onlyAdjustments, adjFilters.showConverted]
  );
  const hiddenAssumptionsCount = Math.max(0, assumptionsPoolCount - visibleAssumptions.length);

  const getOutdatedItems = (scen: Scenario): OutdatedScenarioItem[] => {
    const list: OutdatedScenarioItem[] = [];
    for (const ref of scen.items || []) {
      const act = activityById.get(ref.activityId);
      if (act && act.version > ref.version) {
        list.push({
          activityId: ref.activityId,
          name: act.name,
          fromVersion: ref.version,
          toVersion: act.version,
        });
      }
    }
    return list;
  };

  const handleUpdateOutdatedItems = async (scen: Scenario) => {
    const nextItems = (scen.items || []).map((ref) => {
      const act = activityById.get(ref.activityId);
      return act && act.version > ref.version ? { ...ref, version: act.version } : ref;
    });
    await handleUpdateScenario(scen.id, { items: nextItems });
  };

  const handleClose = () => {
    setMode('list');
    setDetailScenarioId(null);
    onClose();
  };

  const handleCreateScenario = async (dto: CreateScenarioDto) => {
    await createScenario(dto);
    clearCustomMix();
    setCreateInitialIds(undefined);
    addToast(dto.commit ? labels.toasts.commitSuccess : labels.toasts.saveSuccess, 'success');
    setMode('list');
  };

  const handleUpdateScenario = async (id: string, dto: UpdateScenarioDto) => {
    await updateScenario({ id, dto });
    addToast(labels.toasts.saveSuccess, 'success');
  };

  const runCommit = async (id: string) => {
    try {
      await commitScenario(id);
      addToast(labels.toasts.commitSuccess, 'success');
    } catch (err: any) {
      addToast(err?.message || labels.toasts.commitError, 'error');
    }
  };

  const handleDeleteScenario = (scenario: Scenario) => {
    setDeleteScenarioTarget({ id: scenario.id, name: scenario.name });
  };

  const handleEditActivity = (activity: Activity) => {
    if (isSnapshotReadOnly) return;
    loadActivityIntoEditor(activity, undefined, handleClose);
  };

  const handleConvertAssumption = (assumption: Activity) => {
    if (isCycleFrozen || assumption.convertedToActivityId) return;
    loadAssumptionForConversion(assumption, handleClose);
  };

  const handleViewLinkedActivity = (activityId: string) => {
    const target = activityById.get(activityId);
    if (!target) return;
    const isTargetAssumption = target.kind === 'adjustment';
    setSectionOpen((prev) => ({
      ...prev,
      ...(isTargetAssumption ? { assumptions: true } : { adjustments: true }),
    }));
    if (isTargetAssumption && target.convertedToActivityId && !adjFilters.showConverted) {
      setAdjFilters((prev) => ({ ...prev, showConverted: true }));
    }
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-activity-id="${CSS.escape(activityId)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedActivityId(activityId);
        window.setTimeout(() => {
          setHighlightedActivityId((cur) => (cur === activityId ? null : cur));
        }, 1800);
      } else if (!isSnapshotReadOnly) {
        loadActivityIntoEditor(target, undefined, handleClose);
      }
    });
  };

  const handleOpenVersion = (activity: Activity, snapshot: ActivityVersionSnapshot) => {
    if (isSnapshotReadOnly) return;
    setVersionsTarget(null);
    loadActivityIntoEditor(activity, snapshot, handleClose);
  };

  const handleToggleActivity = (activity: Activity) => {
    if (!isBaselineView || isSnapshotReadOnly) return;
    toggleCustomMixItem(activity.id);
  };

  const handleDuplicateActivity = async (activity: Activity) => {
    if (isSnapshotReadOnly) return;
    try {
      await duplicateActivity(activity.id);
      addToast(actToasts.duplicated, 'success');
    } catch {
      addToast(actToasts.duplicateError, 'error');
    }
  };

  const handleRequestDeleteActivity = (item: Activity) => {
    if (isSnapshotReadOnly) return;
    const usedBy = scenarios.filter((s) => (s.items || []).some((ref) => ref.activityId === item.id));
    if (usedBy.length > 0) {
      const names = usedBy.map((s) => `"${s.name}"`).join(', ');
      addToast(`Cannot delete "${item.name}": used by scenario(s) ${names}.`, 'error');
      return;
    }
    setDeleteActivityTarget({ id: item.id, name: item.name });
  };

  const handleConfirmDeleteActivity = async () => {
    if (!deleteActivityTarget) return;
    try {
      await deleteActivity(deleteActivityTarget.id);
      addToast(actToasts.deleted, 'success');
    } catch (err: any) {
      addToast(err?.message || actToasts.deleteError, 'error');
    } finally {
      setDeleteActivityTarget(null);
    }
  };

  return (
    <>
      <Drawer isOpen={isOpen} onClose={handleClose} title={l.title}>
        {mode === 'create' ? (
          <CreateScenarioView
            activities={activities}
            drivers={drivers}
            hierarchyNodes={hierarchyNodes}
            committedScenario={committedScenario}
            initialSelectedIds={createInitialIds}
            isCycleFrozen={isCycleFrozen}
            isSnapshotReadOnly={isSnapshotReadOnly}
            snapshotDisabledTooltip={snapshotDisabledTooltip}
            isSubmitting={isCreating}
            onCancel={() => {
              setCreateInitialIds(undefined);
              setMode('list');
            }}
            onCreate={handleCreateScenario}
          />
        ) : mode === 'detail' && detailScenario ? (
          <ScenarioDetailView
            scenario={detailScenario}
            activities={activities}
            drivers={drivers}
            nodeById={nodeById}
            committedScenario={committedScenario}
            isCycleFrozen={isCycleFrozen}
            isSnapshotReadOnly={isSnapshotReadOnly}
            snapshotDisabledTooltip={snapshotDisabledTooltip}
            isUpdating={isUpdating}
            isCommitting={isCommitting}
            onBack={() => {
              setDetailScenarioId(null);
              setMode('list');
            }}
            onUpdate={handleUpdateScenario}
            onCommit={runCommit}
          />
        ) : (
          <div className="space-y-7 min-w-0">
            {/* 1. Scenarios section */}
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={sectionOpen.scenarios}
                  onClick={() => toggleSection('scenarios')}
                  className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                >
                  {sectionOpen.scenarios ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Scenarios ({filteredScenarios.length})</span>
                </button>
                <div className="flex items-center gap-1.5">
                  {isBaselineView && customMixIds.length >= 1 && (
                    <button
                      type="button"
                      disabled={isSnapshotReadOnly}
                      title={isSnapshotReadOnly ? snapshotDisabledTooltip : undefined}
                      onClick={() => {
                        if (isSnapshotReadOnly) return;
                        setCreateInitialIds(customMixIds);
                        setMode('create');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-card border border-primary-700 text-primary-700 bg-primary-50 hover:bg-primary-100 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Save as scenario
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSnapshotReadOnly}
                    title={isSnapshotReadOnly ? snapshotDisabledTooltip : undefined}
                    onClick={() => {
                      if (isSnapshotReadOnly) return;
                      setCreateInitialIds(undefined);
                      setMode('create');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-card bg-primary-700 text-white hover:bg-primary-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create scenario
                  </button>
                </div>
              </div>

              {sectionOpen.scenarios && (
                <>
                  <SectionFilterBar
                    filters={scenFilters}
                    onChange={setScenFilters}
                    placeholder="Search scenarios…"
                    statusOptions={[
                      { value: 'all', label: 'All statuses' },
                      { value: 'committed', label: 'Committed' },
                      { value: 'saved', label: 'Saved' },
                    ]}
                  />

                  {isLoading ? (
                    <div className="space-y-1.5">
                      {Array.from({ length: 2 }).map((_, i) => (
                        <div key={i} className="h-16 bg-surface border border-border rounded-card p-2.5 animate-pulse" />
                      ))}
                    </div>
                  ) : filteredScenarios.length === 0 ? (
                    <div className="p-3 text-center text-xs text-text-secondary bg-bg-subtle border border-border rounded-card">
                      {l.emptyState}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredScenarios.map((scen) => (
                        <ScenarioCard
                          key={scen.id}
                          scenario={scen}
                          isActive={Boolean(activeScenario?.id && activeScenario.id === scen.id)}
                          outdatedItems={getOutdatedItems(scen)}
                          isUpdating={isUpdating}
                          readOnly={isSnapshotReadOnly}
                          readOnlyTooltip={snapshotDisabledTooltip}
                          onSelect={(s) => {
                            setDetailScenarioId(s.id);
                            setMode('detail');
                          }}
                          onUpdateItems={handleUpdateOutdatedItems}
                          onDelete={handleDeleteScenario}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 2. Adjustments section */}
            <div className="space-y-2 min-w-0">
              <button
                type="button"
                aria-expanded={sectionOpen.adjustments}
                onClick={() => toggleSection('adjustments')}
                className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
              >
                {sectionOpen.adjustments ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Adjustments ({filteredActivities.length})</span>
              </button>

              {sectionOpen.adjustments && (
                <>
                  <ActivityFilterBar
                    filters={actFilters}
                    onChange={setActFilters}
                    hierarchyNodes={hierarchyNodes}
                    drivers={drivers}
                    placeholder="Search adjustments…"
                  />

                  {!isLoadingActivities && hiddenAdjustmentsCount > 0 && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] bg-bg-subtle border border-border rounded-card text-text-secondary">
                      <span>{labels.activity.drawerSection.hiddenByFilters(hiddenAdjustmentsCount)}</span>
                      <button
                        type="button"
                        onClick={() => setActFilters(DEFAULT_ACTIVITY_FILTERS)}
                        className="font-semibold text-primary-700 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {labels.activity.drawerSection.clearFilters}
                      </button>
                    </div>
                  )}

                  {isLoadingActivities ? (
                    <div className="h-16 bg-surface border border-border rounded-card p-2.5 animate-pulse" />
                  ) : filteredActivities.length === 0 ? (
                    <div className="p-3 text-center text-xs text-text-secondary bg-bg-subtle border border-border rounded-card">
                      No adjustments match filters.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredActivities.map((act) => (
                        <ActivityCard
                          key={act.id}
                          activity={act}
                          drivers={drivers}
                          nodeById={nodeById}
                          readOnly={!isBaselineView || isSnapshotReadOnly}
                          actionsDisabled={isCycleFrozen}
                          actionsDisabledTooltip={isSnapshotReadOnly ? snapshotDisabledTooltip : labels.activity.convert.disabledCycleFrozen}
                          onToggleEnabled={handleToggleActivity}
                          onEdit={handleEditActivity}
                          onVersions={setVersionsTarget}
                          onDuplicate={handleDuplicateActivity}
                          onDelete={handleRequestDeleteActivity}
                          onConvert={handleConvertAssumption}
                          onViewLinked={handleViewLinkedActivity}
                          highlighted={highlightedActivityId === act.id}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 3. Assumptions (R/O) section */}
            <div className="space-y-2 min-w-0">
              <button
                type="button"
                aria-expanded={sectionOpen.assumptions}
                onClick={() => toggleSection('assumptions')}
                className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
              >
                {sectionOpen.assumptions ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Assumptions (R/O) ({activeAssumptionsCount})</span>
              </button>

              {sectionOpen.assumptions && (
                <>
                  <ActivityFilterBar
                    filters={adjFilters}
                    onChange={setAdjFilters}
                    hierarchyNodes={hierarchyNodes}
                    drivers={drivers}
                    placeholder="Search assumptions (R/O)…"
                    showConvertedOption
                  />

                  {!isLoadingActivities && hiddenAssumptionsCount > 0 && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] bg-bg-subtle border border-border rounded-card text-text-secondary">
                      <span>{labels.activity.drawerSection.hiddenByFilters(hiddenAssumptionsCount)}</span>
                      <button
                        type="button"
                        onClick={() => setAdjFilters(DEFAULT_ACTIVITY_FILTERS)}
                        className="font-semibold text-primary-700 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {labels.activity.drawerSection.clearFilters}
                      </button>
                    </div>
                  )}

                  {isLoadingActivities ? (
                    <div className="h-16 bg-surface border border-border rounded-card p-2.5 animate-pulse" />
                  ) : visibleAssumptions.length === 0 ? (
                    <div className="p-3 text-center text-xs text-text-secondary bg-bg-subtle border border-border rounded-card">
                      No assumptions (R/O) match filters.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {visibleAssumptions.map((adj) => (
                        <ActivityCard
                          key={adj.id}
                          activity={adj}
                          drivers={drivers}
                          nodeById={nodeById}
                          readOnly={!isBaselineView || isSnapshotReadOnly}
                          actionsDisabled={isCycleFrozen}
                          actionsDisabledTooltip={isSnapshotReadOnly ? snapshotDisabledTooltip : labels.activity.convert.disabledCycleFrozen}
                          onToggleEnabled={handleToggleActivity}
                          onEdit={handleEditActivity}
                          onVersions={setVersionsTarget}
                          onDuplicate={handleDuplicateActivity}
                          onDelete={handleRequestDeleteActivity}
                          onConvert={handleConvertAssumption}
                          onViewLinked={handleViewLinkedActivity}
                          highlighted={highlightedActivityId === adj.id}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Drawer>

      <ActivityVersionsModal
        activity={versionsTarget}
        onClose={() => setVersionsTarget(null)}
        fetchVersions={getActivityVersions}
        onOpenVersion={handleOpenVersion}
        readOnly={isSnapshotReadOnly}
        readOnlyTooltip={snapshotDisabledTooltip}
      />

      <DeleteActivityModal
        target={deleteActivityTarget}
        isDeleting={isDeleting}
        onCancel={() => setDeleteActivityTarget(null)}
        onConfirm={handleConfirmDeleteActivity}
      />
    </>
  );
};
