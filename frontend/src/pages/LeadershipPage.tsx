import React, { useEffect, useMemo } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { KpiNumbersRow } from '../components/kpi/KpiCardRow';
import { AdjustmentsCard } from '../components/leadership/AdjustmentsCard';
import { CycleControlsPanel } from '../components/leadership/CycleControlsPanel';
import { useAuthStore } from '../store/authStore';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useUiStore } from '../store/uiStore';
import { useKpis } from '../hooks/useKpis';
import { useLeadershipAdjustments } from '../hooks/useLeadership';
import { useHierarchy, useMetaOptions } from '../hooks/useMeta';
import { allowedLevels } from '../utils/allowedLevels';
import { setDataRange } from '../utils/dateRange';
import { FeedbackAnchor } from '../components/feedback/FeedbackAnchor';
import { labels } from '../constants/labels';

export const LeadershipPage: React.FC = () => {
  const { user, layoutManifest } = useAuthStore();
  const {
    productLevel,
    customerView,
    measure,
    timeGrain,
    scope,
    apg,
    promoFilter,
    abcdFilter,
    scopeFilter,
    setProductLevel,
    setCustomerView,
    setMeasure,
    setTimeGrain,
    setApg,
    resetHeaderOnly,
  } = useViewStore();
  const { appliedFilters, applyFilters, resetAll, syncWithGrain } = useFilterStore();
  const { isFilterDrawerOpen, setFilterDrawerOpen } = useUiStore();

  useEffect(() => {
    localStorage.setItem('unilever_last_page', '/leadership');
  }, []);

  const metaQuery = useMetaOptions();

  useEffect(() => {
    if (metaQuery.data?.dataRange) {
      setDataRange(metaQuery.data.dataRange);
    }
  }, [metaQuery.data?.dataRange]);

  const hierarchyQuery = useHierarchy();
  const hierarchyNodes = hierarchyQuery.data || [];

  const allowed = allowedLevels(scope, hierarchyNodes);
  useEffect(() => {
    if (allowed.length > 0 && !allowed.includes(productLevel)) {
      setProductLevel(allowed[0]);
    }
  }, [allowed, productLevel, setProductLevel]);

  const {
    data: kpis,
    isLoading: isKpisLoading,
    isError: isKpisError,
    error: kpisError,
    refetch: refetchKpis,
  } = useKpis();

  const {
    adjustments,
    isAdjustmentsLoading,
    isAdjustmentsError,
    waterfall,
    isWaterfallLoading,
    isWaterfallError,
    refetchWaterfall,
  } = useLeadershipAdjustments();

  const plannerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const adj of adjustments) {
      if (adj.plannerId && adj.plannerName) {
        map.set(adj.plannerId, adj.plannerName);
      }
    }
    if (map.size === 0) {
      map.set('usr_dp_1', 'Nishtha Agarwal');
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [adjustments]);

  const activeFilterCount =
    scope.length +
    apg.length +
    (appliedFilters.planningCycle && appliedFilters.planningCycle !== 'Current cycle' ? 1 : 0) +
    (appliedFilters.activity && appliedFilters.activity !== 'Demand driver' ? 1 : 0) +
    (appliedFilters.plannerId ? 1 : 0) +
    (promoFilter !== 'all' ? 1 : 0) +
    (abcdFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0);

  return (
    <AppShell
      roleTitle={layoutManifest?.roleTitle || user?.roleTitle || 'Executive'}
      userName={user?.name}
      metaOptions={metaQuery.data || null}
      hierarchyNodes={hierarchyNodes}
      productLevel={productLevel}
      allowedLevels={allowed}
      customerView={customerView}
      measure={measure}
      timeGrain={timeGrain}
      apg={apg}
      onProductLevelChange={setProductLevel}
      onCustomerViewChange={setCustomerView}
      onMeasureChange={setMeasure}
      onTimeGrainChange={(g) => {
        setTimeGrain(g);
        syncWithGrain(g);
      }}
      onApgChange={setApg}
      onResetHeaderOnly={() => {
        resetHeaderOnly();
        syncWithGrain('month');
      }}
      activeFilterCount={activeFilterCount}
      isFilterOpen={isFilterDrawerOpen}
      onCloseFilter={() => setFilterDrawerOpen(!isFilterDrawerOpen)}
      onApplyFilter={applyFilters}
      onResetFilter={resetAll}
      plannerOptions={plannerOptions}
    >
      <div className="flex flex-col gap-4 xl-h-leadership min-w-0">
        <div className="shrink-0">
          <FeedbackAnchor
            page={labels.feedback.pages.leadership}
            section={labels.feedback.sections.kpis}
          >
            <KpiNumbersRow
              kpis={kpis}
              isLoading={isKpisLoading}
              isError={isKpisError}
              error={kpisError as Error}
              onRetry={refetchKpis}
            />
          </FeedbackAnchor>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 min-w-0 min-h-0 flex flex-col">
            <FeedbackAnchor
              page={labels.feedback.pages.leadership}
              section={labels.feedback.sections.adjustments}
              className="flex-1 min-h-0 flex flex-col"
              inline
            >
              <AdjustmentsCard
                adjustments={adjustments}
                isLoading={isAdjustmentsLoading}
                isError={isAdjustmentsError}
                waterfall={waterfall}
                isWaterfallLoading={isWaterfallLoading}
                isWaterfallError={isWaterfallError}
                onRetryWaterfall={refetchWaterfall}
              />
            </FeedbackAnchor>
          </div>
          <div className="xl:col-span-1 min-w-0 min-h-0 flex flex-col">
            <FeedbackAnchor
              page={labels.feedback.pages.leadership}
              section={labels.feedback.sections.cycleControls}
              className="flex-1 min-h-0 flex flex-col"
              inline
            >
              <CycleControlsPanel />
            </FeedbackAnchor>
          </div>
        </div>
      </div>
    </AppShell>
  );
};

