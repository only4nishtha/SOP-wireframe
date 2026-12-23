import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { CycleFrozenBanner } from '../components/layout/CycleFrozenBanner';
import { SelectionKpiRow, KpiNumbersRow } from '../components/kpi/KpiCardRow';
import { ChartCard } from '../components/charts/ChartCard';
import { FeedbackAnchor } from '../components/feedback/FeedbackAnchor';
import { FullscreenChartFrame } from '../components/charts/FullscreenChartFrame';
import {
  FullscreenChartOption,
  FullscreenChartSwitcher,
} from '../components/charts/FullscreenChartSwitcher';
import {
  ForecastLineChart,
  ForecastLineSeriesPopover,
  useForecastLineVisibility,
} from '../components/charts/ForecastLineChart';
import { StackedBarChart } from '../components/charts/StackedBarChart';
import {
  BuildupAdjustmentsToggle,
  BuildupChart,
  BuildupDetailControl,
  BuildupSeriesPopover,
  useBuildupVisibility,
} from '../components/charts/BuildupChart';
import { getSnapshotById } from '@shared/snapshots';
import { BuildupCompositionChart } from '../components/charts/BuildupCompositionChart';
import { DrillToolbar } from '../components/charts/DrillToolbar';
import {
  ForecastBridgeChart,
  ForecastBridgeHeaderControls,
} from '../components/charts/ForecastBridgeChart';
import { TreemapChart } from '../components/charts/TreemapChart';
import {
  ForecastHealthChart,
  ForecastHealthHeaderControls,
  ForecastHealthView,
  ForecastHealthYtdBadge,
} from '../components/charts/ForecastHealthChart';
import { BottomDockInline } from '../components/table/BottomDockInline';
import { ActivityEntryTable } from '../components/activities/ActivityEntryTable';

import { useAuthStore } from '../store/authStore';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useScenarioStore } from '../store/scenarioStore';
import { useTableStore } from '../store/tableStore';
import { useUiStore } from '../store/uiStore';
import { useLiveDraftOverlay } from '../hooks/useLiveDraftOverlay';
import { computeCoveringHeaderSelection, isDraftOutsideView } from '../utils/draftScope';

import { useKpis } from '../hooks/useKpis';
import { useChartData } from '../hooks/useChartData';
import { useTableData } from '../hooks/useTableData';
import { useScenarios } from '../hooks/useScenarios';
import { usePresets, useApplyPreset } from '../hooks/usePresets';
import { useSnapshotController } from '../hooks/useSnapshotController';
import { DEFAULT_APPLIED_SESSION_KEY } from '../store/presetStore';
import { SavePresetModal } from '../components/presets/SavePresetModal';
import { ActivityDetailsModal } from '../components/activities/ActivityDetailsModal';
import { ExportReportModal } from '../components/exports/ExportReportModal';
import { ChartExportConfig } from '../components/charts/ChartDownloadMenu';
import {
  buildBuildupCompositionExportData,
  buildBuildupExportData,
  buildForecastBridgeExportData,
  buildForecastHealthExportData,
  buildForecastTrendExportData,
  buildStackedBarExportData,
  buildTreemapExportData,
} from '../exports/chartExport';
import { useFullscreen } from '../hooks/useFullscreen';
import { useHierarchy, useMetaOptions } from '../hooks/useMeta';
import { useLeadershipAdjustment } from '../hooks/useLeadership';
import { labels } from '../constants/labels';
import { allowedLevels } from '../utils/allowedLevels';
import { setDataRange, formatAppliedRange, getSnapshotHorizonRangeForGrain } from '../utils/dateRange';
import { parseSnapshotParam, toSnapshotUrlParam } from '../utils/snapshotUtils';
import { LEVELS, LEVEL_MAP } from '../constants/hierarchy';
import { ROW_DEFS } from '../constants/tableRows';
import { ActivityKind, ProductLevelNum } from '../types';

export const DemandPlannerPage: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const reviewId = searchParams.get('review');
  const reviewItemId = searchParams.get('item');
  const urlSnapshotParam = searchParams.get('snapshot');
  const isReviewMode = Boolean(reviewId);

  React.useEffect(() => {
    if (!isReviewMode) {
      localStorage.setItem('unilever_last_page', '/dashboard');
    }
  }, [isReviewMode]);
  const {
    productLevel,
    scope,
    customerView,
    measure,
    timeGrain,
    apg,
    compare,
    promoFilter,
    abcdFilter,
    scopeFilter,
    setProductLevel,
    setCustomerView,
    setMeasure,
    setTimeGrain,
    setApg,
    setScope,
    drillDown,
    drillUp,
    drillHistory,
    resetHeaderOnly,
    resetActivity,
    activityMode,
    activityDraft,
    highlightChanges,
    setHighlightChanges,
    tableVisible,
    setTableVisible,
  } = useViewStore();

  const [isActivityDetailsOpen, setIsActivityDetailsOpen] = React.useState(false);
  const [returnToActivityModal, setReturnToActivityModal] = React.useState(false);
  const [createKind, setCreateKind] = React.useState<ActivityKind>('activity');
  const [entryDockHeight, setEntryDockHeight] = React.useState(0);

  const [barDrillOn, setBarDrillOn] = React.useState(false);
  const [treemapDrillOn, setTreemapDrillOn] = React.useState(false);
  const [healthView, setHealthView] = React.useState<ForecastHealthView>('accuracyBias');
  const [bridgePeriod, setBridgePeriod] = React.useState<'fy' | 'ytd' | 'ytg'>('fy');
  const [bridgeView, setBridgeView] = React.useState<'bridge' | 'drivers'>('bridge');

  const { appliedFilters, applyFilters, resetAll, syncWithGrain, replaceAppliedFilters } = useFilterStore();
  const { snapshotId, activeSnapshot, isSnapshotReadOnly, selectSnapshot } = useSnapshotController();
  const { activeScenario, isBaselineOnly, customMixIds, reviewContext, setReviewContext } = useScenarioStore();
  const {
    setDesegregated,
    discardEdits,
    mode,
    setMode,
    hiddenRows,
  } = useTableStore();

  const {
    isFilterDrawerOpen,
    setFilterDrawerOpen,
    isScenarioDrawerOpen,
    setScenarioDrawerOpen,
    isDiscardConfirmModalOpen,
    setDiscardConfirmModalOpen,
    isExportReportModalOpen,
    setExportReportModalOpen,
    deleteScenarioTarget,
    setDeleteScenarioTarget,
    setFullscreenChartId,
    addToast,
  } = useUiStore();

  const chartsSectionRef = React.useRef<HTMLElement>(null);
  const prevScrollYRef = React.useRef<number>(0);
  const prevFullscreenIdRef = React.useRef<string | null>(null);
  const prevTableVisibleRef = React.useRef<boolean>(tableVisible);

  const handleRequestCloseFullscreen = React.useCallback(() => {
    setFullscreenChartId(null);
    setTableVisible(false);
  }, [setFullscreenChartId, setTableVisible]);

  const handleRequestHideTable = React.useCallback(() => {
    setTableVisible(false);
  }, [setTableVisible]);

  const handleShowFullscreenTable = React.useCallback(() => {
    setTableVisible(true);
  }, [setTableVisible]);

  const { fullscreenChartId, openFullscreen } = useFullscreen(handleRequestCloseFullscreen);

  React.useEffect(() => {
    const prev = prevFullscreenIdRef.current;
    const prevTableVisible = prevTableVisibleRef.current;
    prevFullscreenIdRef.current = fullscreenChartId;
    prevTableVisibleRef.current = tableVisible;

    if (!prev && fullscreenChartId) {
      prevScrollYRef.current = window.scrollY;
      setTableVisible(true);
      if (mode !== 'view' && activityMode !== 'edit') {
        setMode('view');
      }
      requestAnimationFrame(() => {
        const sectionEl = chartsSectionRef.current;
        if (!sectionEl) return;
        const headerH = document.querySelector('header')?.getBoundingClientRect().height ?? 96;
        const targetY = Math.max(0, sectionEl.getBoundingClientRect().top + window.scrollY - headerH - 8);
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      });
    } else if (prev && fullscreenChartId && !prevTableVisible && tableVisible) {
      if (mode !== 'view' && activityMode !== 'edit') {
        setMode('view');
      }
      requestAnimationFrame(() => {
        document.querySelector('[data-fullscreen-table]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } else if (prev && !fullscreenChartId) {
      setTableVisible(false);
      const savedY = prevScrollYRef.current;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: 'smooth' });
      });
    }
  }, [fullscreenChartId, tableVisible, setTableVisible, activityMode, mode, setMode]);

  // Data fetching
  const metaQuery = useMetaOptions();

  const reviewQuery = useLeadershipAdjustment(reviewId);

  React.useEffect(() => {
    if (!isReviewMode) {
      setReviewContext(null);
      return;
    }
    return () => setReviewContext(null);
  }, [isReviewMode, setReviewContext]);

  React.useEffect(() => {
    if (!reviewQuery.data) return;
    discardEdits();
    resetActivity();
    const scenarioItems = reviewQuery.data.items || [];
    const matchedItem = reviewItemId ? scenarioItems.find((i) => i.id === reviewItemId) : undefined;
    const initialIds = matchedItem ? [matchedItem.id] : scenarioItems.map((i) => i.id);
    const label = matchedItem ? matchedItem.name : reviewQuery.data.name;
    setReviewContext({
      scenarioId: reviewQuery.data.id,
      scenarioName: reviewQuery.data.name,
      itemIds: initialIds,
      label,
    });
    const targetScope = matchedItem ? matchedItem.scope : reviewQuery.data.scope;
    const { productNodes, apgs } = targetScope;
    if (productNodes && productNodes.length > 0) setScope(productNodes);
    if (apgs && apgs.length > 0) setApg(apgs);
  }, [reviewQuery.data, reviewItemId, discardEdits, resetActivity, setScope, setApg, setReviewContext]);

  React.useEffect(() => {
    if (metaQuery.data?.dataRange) {
      setDataRange(metaQuery.data.dataRange);
    }
  }, [metaQuery.data?.dataRange]);

  const hierarchyQuery = useHierarchy();

  const hierarchyNodes = hierarchyQuery.data || [];

  const { data: kpis, isLoading: isKpisLoading, isError: isKpisError, error: kpisError, refetch: refetchKpis } = useKpis();
  const chartData = useChartData(hierarchyNodes);
  const { data: tableData, isLoading: isTableLoading } = useTableData();
  const { overlay: liveDraftOverlay } = useLiveDraftOverlay();
  const { deleteScenario } = useScenarios();
  const { presets, isLoading: isPresetsLoading } = usePresets();
  const { applyPreset } = useApplyPreset(hierarchyNodes);

  // Sync URL ?snapshot=MRF0926 <-> viewStore.snapshotId without fighting programmatic updates
  const prevUrlSnapshotRef = React.useRef<string | null | undefined>(undefined);
  React.useEffect(() => {
    const prevUrl = prevUrlSnapshotRef.current;
    prevUrlSnapshotRef.current = urlSnapshotParam;

    if (prevUrl === undefined) {
      // Initial mount on Summary page
      const parsedUrl = parseSnapshotParam(urlSnapshotParam);
      if (parsedUrl && parsedUrl !== snapshotId) {
        selectSnapshot(parsedUrl, { syncUrl: false });
      } else if (!urlSnapshotParam && snapshotId) {
        const urlVal = toSnapshotUrlParam(snapshotId);
        if (urlVal) {
          const next = new URLSearchParams(searchParams);
          next.set('snapshot', urlVal);
          setSearchParams(next, { replace: true });
        }
      }
      return;
    }

    if (prevUrl !== urlSnapshotParam) {
      const parsedUrl = parseSnapshotParam(urlSnapshotParam);
      if (parsedUrl !== snapshotId) {
        selectSnapshot(parsedUrl, { syncUrl: false });
      }
    }
  }, [urlSnapshotParam, snapshotId, selectSnapshot, searchParams, setSearchParams]);

  // Apply user's default preset once per session after login
  React.useEffect(() => {
    if (!user || isPresetsLoading || hierarchyNodes.length === 0) return;
    if (urlSnapshotParam || snapshotId) return;
    try {
      if (sessionStorage.getItem(DEFAULT_APPLIED_SESSION_KEY)) return;
      sessionStorage.setItem(DEFAULT_APPLIED_SESSION_KEY, '1');
      const defaultPreset = presets.find((p) => p.isDefault);
      if (defaultPreset) {
        applyPreset(defaultPreset, {
          toastMessage: `Applied your default view: ${defaultPreset.name}`,
        });
      }
    } catch {}
  }, [user, isPresetsLoading, presets, hierarchyNodes.length, applyPreset, urlSnapshotParam, snapshotId]);

  // Allowed product levels given current scope (all 1..5 in activity edit mode or highlight-changes mode)
  const allowed: ProductLevelNum[] =
    activityMode === 'edit' || highlightChanges
      ? [1, 2, 3, 4, 5]
      : allowedLevels(scope, hierarchyNodes);
  // If current level is below min allowed, auto-snap
  React.useEffect(() => {
    if (allowed.length > 0 && !allowed.includes(productLevel)) {
      setProductLevel(allowed[0]);
    }
  }, [allowed, productLevel, setProductLevel]);

  // Drill down: go to clicked bar/tile's nodeId at level+1
  const handleDrillDown = (barNodeIdOrLabel: string) => {
    const matchById = hierarchyNodes.find(n => n.id === barNodeIdOrLabel);
    if (matchById) {
      drillDown(matchById.id);
      setDesegregated(true, matchById.id);
      return;
    }
    const matchNode = hierarchyNodes.find(
      n => n.name === barNodeIdOrLabel && n.level === productLevel
    ) || hierarchyNodes.find(n => n.name === barNodeIdOrLabel);

    if (matchNode) {
      drillDown(matchNode.id);
      setDesegregated(true, matchNode.id);
    }
  };

  const handleDrillUp = () => {
    drillUp(hierarchyNodes);
    setDesegregated(false, undefined);
  };

  const handleTimeGrainChange = (grain: any) => {
    setTimeGrain(grain);
    if (activeSnapshot?.frozen) {
      const clamped = getSnapshotHorizonRangeForGrain(
        activeSnapshot.horizonStart,
        activeSnapshot.horizonEnd,
        grain
      );
      replaceAppliedFilters(
        { timeRange: clamped.range, startDate: clamped.from, endDate: clamped.to },
        grain
      );
    } else {
      syncWithGrain(grain);
    }
  };

  const handleResetHeader = () => {
    resetHeaderOnly();
    if (activeSnapshot?.frozen) {
      const clamped = getSnapshotHorizonRangeForGrain(
        activeSnapshot.horizonStart,
        activeSnapshot.horizonEnd,
        'month'
      );
      replaceAppliedFilters(
        { timeRange: clamped.range, startDate: clamped.from, endDate: clamped.to },
        'month'
      );
    } else {
      syncWithGrain('month');
    }
  };

  // Scenario operations
  const handleDeleteScenario = async () => {
    if (deleteScenarioTarget) {
      try { await deleteScenario(deleteScenarioTarget.id); addToast(labels.toasts.deleteSuccess, 'success'); }
      catch { addToast(labels.toasts.deleteError, 'error'); }
      finally { setDeleteScenarioTarget(null); }
    }
  };

  const handleConfirmDiscard = () => {
    discardEdits();
    setDiscardConfirmModalOpen(false);
  };

  // Filter badge = scope nodes count + apg filters + active snapshot / activity
  const isPlanningCycleActive = Boolean(snapshotId);
  const isActivityActive = appliedFilters.activity && appliedFilters.activity !== 'Demand driver';
  const activeFilterCount =
    scope.length +
    (apg.length > 0 ? 1 : 0) +
    (isPlanningCycleActive ? 1 : 0) +
    (isActivityActive ? 1 : 0) +
    (promoFilter !== 'all' ? 1 : 0) +
    (abcdFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0);

  const { charts: cl } = labels;
  const levelLabel = LEVEL_MAP[productLevel]?.label || 'Brand';
  const isCompareActive = compare.on && Boolean(compare.b);

  // Auto-ON / Auto-OFF highlightChanges based on entry panel, Viewing selection, and Compare
  const isEntryPanelOpen = activityMode !== 'none' && Boolean(activityDraft?.scope);
  const editedDraftDeltas = liveDraftOverlay?.activityOverlay ?? [];
  const draftOutOfView =
    !isReviewMode &&
    isEntryPanelOpen &&
    Boolean(activityDraft?.scope) &&
    isDraftOutsideView({
      draftScope: activityDraft?.scope,
      editedDeltas: editedDraftDeltas,
      headerScope: scope,
      headerApg: apg,
      headerFrom: appliedFilters.startDate,
      headerTo: appliedFilters.endDate,
      hierarchyNodes,
    });
  const handleShowDraftScope = () => {
    if (!activityDraft?.scope) return;
    const next = computeCoveringHeaderSelection({
      draftScope: activityDraft.scope,
      editedDeltas: editedDraftDeltas,
      headerGrain: timeGrain,
      headerFrom: appliedFilters.startDate,
      headerTo: appliedFilters.endDate,
    });
    setScope(next.scope);
    setApg(next.apg);
    replaceAppliedFilters(
      { timeRange: next.timeRange, startDate: next.startDate, endDate: next.endDate },
      timeGrain
    );
  };
  const isBaselineSelected = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const highlightContextKey = isCompareActive
    ? 'compare'
    : isEntryPanelOpen
      ? `entry:${activityDraft?.editingActivityId || 'new'}`
      : !isBaselineSelected && activeScenario
        ? `scenario:${activeScenario.id}`
        : customMixIds.length > 0
          ? `mix:${customMixIds.slice().sort().join(',')}`
          : 'none';
  const prevHighlightContextKeyRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (prevHighlightContextKeyRef.current === highlightContextKey) return;
    prevHighlightContextKeyRef.current = highlightContextKey;
    setHighlightChanges(highlightContextKey !== 'compare' && highlightContextKey !== 'none');
  }, [highlightContextKey, setHighlightChanges]);

  const highlightBanner =
    highlightChanges && !isCompareActive ? (
      <div className="px-3.5 py-1 border-b border-border bg-primary-50/50 flex items-center justify-between gap-2 text-[11px] shrink-0">
        <span className="inline-flex items-center gap-1.5 font-medium text-text-secondary">
          <span className="w-1.5 h-1.5 rounded-full bg-primary-700 shrink-0" />
          In context · all products
        </span>
        <button
          type="button"
          onClick={() => setHighlightChanges(false)}
          className="text-primary-700 hover:text-primary-900 font-medium underline cursor-pointer"
        >
          Back to filtered view
        </button>
      </div>
    ) : undefined;
  const isCompareSnapshot =
    isCompareActive &&
    (Boolean(getSnapshotById(compare.b)) || compare.b === labels.header.compare.defaultCycle);

  const [barChartMode, setBarChartMode] = React.useState<'buildup' | 'composition' | 'byLevel'>(() =>
    isCompareActive ? (isCompareSnapshot ? 'composition' : 'byLevel') : 'buildup',
  );
  const prevCompareActiveRef = React.useRef<boolean>(isCompareActive);
  const prevCompareSnapshotRef = React.useRef<boolean>(isCompareSnapshot);

  React.useEffect(() => {
    const wasCompareActive = prevCompareActiveRef.current;
    const wasCompareSnapshot = prevCompareSnapshotRef.current;

    if (!wasCompareActive && isCompareActive) {
      setBarChartMode(isCompareSnapshot ? 'composition' : 'byLevel');
    } else if (wasCompareActive && !isCompareActive) {
      if (barChartMode === 'composition') {
        setBarChartMode('buildup');
      }
    } else if (isCompareActive && wasCompareSnapshot !== isCompareSnapshot) {
      if (isCompareSnapshot && barChartMode === 'buildup') {
        setBarChartMode('composition');
      } else if (!isCompareSnapshot && barChartMode !== 'byLevel') {
        setBarChartMode('byLevel');
      }
    }

    prevCompareActiveRef.current = isCompareActive;
    prevCompareSnapshotRef.current = isCompareSnapshot;
  }, [isCompareActive, isCompareSnapshot, barChartMode]);

  const effectiveBarChartMode: 'buildup' | 'composition' | 'byLevel' = !isCompareActive
    ? barChartMode === 'composition'
      ? 'buildup'
      : barChartMode
    : isCompareSnapshot
      ? barChartMode === 'buildup'
        ? 'composition'
        : barChartMode
      : 'byLevel';
  const stackedBarTitle =
    effectiveBarChartMode === 'byLevel' ? cl.forecastBy(levelLabel) : cl.forecastBuildup;
  const { totalText: totalRangeText } = formatAppliedRange(
    appliedFilters.startDate,
    appliedFilters.endDate,
    timeGrain,
  );
  const stackedBarSubtitle = effectiveBarChartMode === 'byLevel' ? totalRangeText : undefined;
  const buildupVisibility = useBuildupVisibility(chartData.buildup.data);

  // Map numeric level to legacy 'brand'|'product' for chart components
  const legacyLevel = productLevel >= 4 ? 'product' : 'brand';

  const drillToolbar = (
    <DrillToolbar
      level={productLevel}
      minLevel={allowed[0] ?? 1}
      maxLevel={5}
      drillOn={barDrillOn}
      onUp={handleDrillUp}
      onToggleDown={() => setBarDrillOn((v) => !v)}
      drillHistoryEmpty={drillHistory.length === 0}
      disabled={effectiveBarChartMode !== 'byLevel'}
      disabledTooltip={`Drill is available in the By ${levelLabel} view`}
    />
  );

  const renderBarHeaderAction = (includeSeriesPopover: boolean) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <div
        role="group"
        aria-label={cl.barChartViewAria}
        className="inline-flex items-center rounded-card border border-border bg-primary-50/40 p-0.5 text-[11px]"
      >
        {!isCompareActive ? (
          <button
            type="button"
            onClick={() => setBarChartMode('buildup')}
            className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
              effectiveBarChartMode === 'buildup'
                ? 'bg-surface text-primary-700 shadow-sm border border-border/60'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {cl.buildupToggle}
          </button>
        ) : (
          <button
            type="button"
            disabled={!isCompareSnapshot}
            title={!isCompareSnapshot ? cl.compositionNeedsCycle : undefined}
            onClick={() => {
              if (isCompareSnapshot) setBarChartMode('composition');
            }}
            className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors ${
              !isCompareSnapshot
                ? 'opacity-40 cursor-not-allowed text-text-secondary'
                : effectiveBarChartMode === 'composition'
                  ? 'bg-surface text-primary-700 shadow-sm border border-border/60 cursor-pointer'
                  : 'text-text-secondary hover:text-text-primary cursor-pointer'
            }`}
          >
            {cl.compositionToggle}
          </button>
        )}
        <button
          type="button"
          onClick={() => setBarChartMode('byLevel')}
          className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
            effectiveBarChartMode === 'byLevel'
              ? 'bg-surface text-primary-700 shadow-sm border border-border/60'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          {cl.byLevelToggle(levelLabel)}
        </button>
      </div>
      {isCompareActive && !isCompareSnapshot && (
        <span className="text-[11px] text-text-secondary">{cl.compositionNeedsCycle}</span>
      )}
      {effectiveBarChartMode === 'buildup' && <BuildupDetailControl />}
      {effectiveBarChartMode === 'buildup' && <BuildupAdjustmentsToggle />}
      {effectiveBarChartMode === 'buildup' && includeSeriesPopover && (
        <BuildupSeriesPopover data={chartData.buildup.data} visibility={buildupVisibility} />
      )}
      {drillToolbar}
    </div>
  );

  const treemapDrillToolbar = (
    <DrillToolbar
      level={productLevel}
      minLevel={allowed[0] ?? 1}
      maxLevel={5}
      drillOn={treemapDrillOn}
      onUp={handleDrillUp}
      onToggleDown={() => setTreemapDrillOn((v) => !v)}
      drillHistoryEmpty={drillHistory.length === 0}
    />
  );

  const lineSeries = chartData.forecastLines.data?.series ?? [];
  const lineVisibility = useForecastLineVisibility(lineSeries);
  const hasLineBandData = (chartData.forecastLine.data?.points?.length ?? 0) > 0;
  const lineHeaderAction = !(compare.on && Boolean(compare.b)) && !(activityMode === 'edit' && Boolean(activityDraft?.scope)) ? (
    <ForecastLineSeriesPopover
      apiSeries={lineSeries}
      hasBandData={hasLineBandData}
      visibility={lineVisibility}
      overlayMode={chartData.forecastLines.data?.overlayMode}
      anchorYear={chartData.forecastLines.data?.anchorYear}
    />
  ) : undefined;

  const lineExportConfig: ChartExportConfig = {
    chartId: 'chart-line',
    area: 'ForecastTrend',
    title: cl.forecastTrend,
    compareACycle: chartData.forecastLine.data?.cycleA,
    getSheetModel: () =>
      buildForecastTrendExportData({
        points: chartData.forecastLine.data?.points,
        forecastLines: chartData.forecastLines.data,
        compare,
        isSeriesVisible: lineVisibility.isSeriesVisible,
      }),
  };

  const stackedExportConfig: ChartExportConfig = {
    chartId: 'chart-stacked',
    area:
      effectiveBarChartMode === 'buildup'
        ? 'ForecastBuildup'
        : effectiveBarChartMode === 'composition'
          ? 'ForecastComposition'
          : 'ForecastByLevel',
    title: stackedBarTitle,
    compareACycle: chartData.stackedBar.data?.cycleA,
    getSheetModel: () =>
      effectiveBarChartMode === 'buildup'
        ? buildBuildupExportData({
            data: chartData.buildup.data,
            bars: buildupVisibility.orderedBars,
            isVisible: buildupVisibility.isVisible,
          })
        : effectiveBarChartMode === 'composition'
          ? buildBuildupCompositionExportData(chartData.buildupComposition.data)
          : buildStackedBarExportData({
              items: chartData.stackedBar.data?.items,
              compare,
              cycleA: chartData.stackedBar.data?.cycleA,
            }),
  };

  const activeBridgeData = chartData.forecastBridge.data?.[bridgePeriod];

  const bridgeHeaderControls = (
    <ForecastBridgeHeaderControls
      period={bridgePeriod}
      onChangePeriod={setBridgePeriod}
      view={bridgeView}
      onChangeView={setBridgeView}
    />
  );

  const waterfallExportConfig: ChartExportConfig = {
    chartId: 'chart-waterfall',
    area: 'ForecastBridge',
    title: cl.forecastBridge,
    getSheetModel: () => buildForecastBridgeExportData(activeBridgeData, bridgeView),
  };

  const treemapExportConfig: ChartExportConfig = {
    chartId: 'chart-treemap',
    area: 'ProductMix',
    title: cl.productMix,
    getSheetModel: () => buildTreemapExportData(chartData.treemap.data?.data),
  };

  const forecastHealthExportConfig: ChartExportConfig = {
    chartId: 'chart-forecast-health',
    area: 'ForecastHealth',
    title: cl.forecastHealth,
    getSheetModel: () => buildForecastHealthExportData(chartData.forecastHealth.data),
  };

  return (
    <AppShell
      roleTitle={user?.roleTitle || labels.header.avatarRole}
      userName={user?.name || 'Nishtha Agarwal'}
      metaOptions={metaQuery.data || null}
      hierarchyNodes={hierarchyNodes}
      productLevel={productLevel}
      allowedLevels={allowed}
      onCreateActivity={isReviewMode ? undefined : (kind) => {
        if (isSnapshotReadOnly) return;
        setCreateKind(kind);
        setReturnToActivityModal(false);
        setIsActivityDetailsOpen(true);
      }}
      isReviewMode={isReviewMode}
      reviewAdjustmentId={reviewId}
      customerView={customerView}
      measure={measure}
      timeGrain={timeGrain}
      apg={apg}
      onProductLevelChange={setProductLevel}
      onCustomerViewChange={setCustomerView}
      onMeasureChange={setMeasure}
      onTimeGrainChange={handleTimeGrainChange}
      onApgChange={setApg}
      onResetHeaderOnly={handleResetHeader}
      isTableActive={false}
      bottomDockPadding={!isReviewMode && !fullscreenChartId ? entryDockHeight : 0}
      activeFilterCount={activeFilterCount}
      isFilterOpen={isFilterDrawerOpen}
      onCloseFilter={() => setFilterDrawerOpen(!isFilterDrawerOpen)}
      onApplyFilter={() => { applyFilters(); }}
      onResetFilter={() => { resetAll(); }}
      isScenarioOpen={isScenarioDrawerOpen}
      onCloseScenario={() => setScenarioDrawerOpen(!isScenarioDrawerOpen)}
      deleteTarget={deleteScenarioTarget}
      onCloseDeleteModal={() => setDeleteScenarioTarget(null)}
      onConfirmDelete={handleDeleteScenario}
      isDiscardModalOpen={isDiscardConfirmModalOpen}
      onCloseDiscardModal={() => setDiscardConfirmModalOpen(false)}
      onConfirmDiscard={handleConfirmDiscard}
      selectionRow={<SelectionKpiRow hierarchyNodes={hierarchyNodes} isReviewMode={isReviewMode} />}
    >
      {isReviewMode && (() => {
        const scenarioItems = reviewQuery.data?.items || [];
        const matchedItem = reviewItemId ? scenarioItems.find((i) => i.id === reviewItemId) : undefined;
        const selectedIds = reviewContext?.itemIds ?? scenarioItems.map((i) => i.id);
        const allSelected = scenarioItems.length > 0 && selectedIds.length === scenarioItems.length;

        const toggleReviewItem = (itemId: string) => {
          if (!reviewQuery.data) return;
          const nextIds = selectedIds.includes(itemId)
            ? selectedIds.filter((id) => id !== itemId)
            : [...selectedIds, itemId];
          setReviewContext({
            scenarioId: reviewQuery.data.id,
            scenarioName: reviewQuery.data.name,
            itemIds: nextIds,
            label: reviewContext?.label || reviewQuery.data.name,
          });
        };

        const resetReviewItems = () => {
          if (!reviewQuery.data) return;
          setReviewContext({
            scenarioId: reviewQuery.data.id,
            scenarioName: reviewQuery.data.name,
            itemIds: scenarioItems.map((i) => i.id),
            label: reviewQuery.data.name,
          });
        };

        return (
          <div className="mb-4 px-4 py-2.5 rounded-card bg-primary-50 border border-primary-200 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-primary-900">
                <Eye className="w-4 h-4 text-primary-700 shrink-0" />
                <span>
                  <strong className="font-semibold">
                    {matchedItem && reviewQuery.data
                      ? `Reviewing: ${matchedItem.name} (from ${reviewQuery.data.name})`
                      : `Reviewing: ${reviewQuery.data?.name || reviewId}`}
                  </strong>
                  {!matchedItem && reviewQuery.data?.plannerName ? ` by ${reviewQuery.data.plannerName}` : ''}
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-surface border border-primary-200 text-[10px] font-medium text-primary-700">
                    Read-only
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {scenarioItems.length > 0 && !allSelected && (
                  <button
                    type="button"
                    onClick={resetReviewItems}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-card bg-surface border border-primary-200 text-xs font-medium text-primary-700 hover:bg-primary-100/50 transition-colors cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/leadership')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-card bg-surface border border-border text-xs font-medium text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Leadership</span>
                </button>
              </div>
            </div>

            {scenarioItems.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-primary-200/70">
                <span className="text-[11px] font-medium text-primary-800 mr-1">Items:</span>
                {scenarioItems.map((item) => {
                  const active = selectedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleReviewItem(item.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary-700 text-white border-primary-700'
                          : 'bg-surface text-text-secondary border-border opacity-75 hover:opacity-100'
                      }`}
                    >
                      <span className="text-[10px] opacity-80">
                        {item.kind === 'adjustment' ? 'Adj' : 'Act'}
                      </span>
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      <CycleFrozenBanner className="mb-4" />

      {/* 1. Numbers row */}
      <section aria-label="Key performance indicators">
        <FeedbackAnchor
          page={labels.feedback.pages.summary}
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
      </section>

      {/* 2. Charts */}
      <section
        ref={chartsSectionRef}
        aria-label="Forecast visualisations"
      >
        {draftOutOfView && (
          <div
            role="status"
            className="mb-3 px-3.5 py-2 rounded-card border flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: 'var(--color-chart-draft-bg)',
              borderColor: 'var(--color-chart-draft)',
              color: 'var(--color-text-primary)',
            }}
          >
            <span className="font-medium inline-flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--color-chart-draft)' }}
              />
              {cl.draftOutsideTitle}
            </span>
            <button
              type="button"
              onClick={handleShowDraftScope}
              className="px-2.5 py-1 rounded-card bg-surface border text-xs font-semibold hover:bg-primary-50 transition-colors cursor-pointer"
              style={{
                borderColor: 'var(--color-chart-draft)',
                color: 'var(--color-chart-draft)',
              }}
            >
              {cl.showDraftScope}
            </button>
          </div>
        )}
        {fullscreenChartId ? (
          (() => {
            type SummaryFullscreenKey = 'trend' | 'buildup' | 'composition' | 'byLevel' | 'bridge' | 'productMix' | 'forecastHealth';
            const activeFullscreenKey: SummaryFullscreenKey =
              fullscreenChartId === 'chart-line'
                ? 'trend'
                : fullscreenChartId === 'chart-stacked'
                  ? effectiveBarChartMode === 'buildup'
                    ? 'buildup'
                    : effectiveBarChartMode === 'composition'
                      ? 'composition'
                      : 'byLevel'
                  : fullscreenChartId === 'chart-waterfall'
                    ? 'bridge'
                    : fullscreenChartId === 'chart-forecast-health'
                      ? 'forecastHealth'
                      : 'productMix';

            const fullscreenChartOptions: FullscreenChartOption[] = [
              { key: 'trend', label: cl.forecastTrend },
              ...(!isCompareActive
                ? [{ key: 'buildup' as const, label: cl.forecastBuildup }]
                : [
                    {
                      key: 'composition' as const,
                      label: cl.compositionToggle,
                      disabled: !isCompareSnapshot,
                      disabledReason: cl.compositionNeedsCycle,
                    },
                  ]),
              { key: 'byLevel', label: cl.byLevelToggle(levelLabel) },
              { key: 'bridge', label: cl.forecastBridge },
              { key: 'productMix', label: cl.productMix },
              { key: 'forecastHealth', label: cl.forecastHealth },
            ];

            const handleSwitchFullscreenChart = (nextKey: SummaryFullscreenKey) => {
              if (nextKey === 'trend') {
                setFullscreenChartId('chart-line');
              } else if (nextKey === 'buildup') {
                if (isCompareActive) return;
                setBarChartMode('buildup');
                setFullscreenChartId('chart-stacked');
              } else if (nextKey === 'composition') {
                if (!isCompareSnapshot) return;
                setBarChartMode('composition');
                setFullscreenChartId('chart-stacked');
              } else if (nextKey === 'byLevel') {
                setBarChartMode('byLevel');
                setFullscreenChartId('chart-stacked');
              } else if (nextKey === 'bridge') {
                setFullscreenChartId('chart-waterfall');
              } else if (nextKey === 'productMix') {
                setFullscreenChartId('chart-treemap');
              } else if (nextKey === 'forecastHealth') {
                setFullscreenChartId('chart-forecast-health');
              }
            };

            const visibleRowCount = Math.max(1, ROW_DEFS.length - hiddenRows.length);
            const fullscreenTableSlot = tableVisible ? (
              <BottomDockInline
                tableData={tableData}
                level={legacyLevel}
                productLevelNum={productLevel}
                isLoading={isTableLoading}
                isFullscreen={true}
                onClose={handleRequestHideTable}
              />
            ) : undefined;
            const showTableHandler = !tableVisible ? handleShowFullscreenTable : undefined;

            const fullscreenConfigByKey: Record<
              SummaryFullscreenKey,
              {
                title: string;
                subtitle?: string;
                headerAction?: React.ReactNode;
                contextBanner?: React.ReactNode;
                exportConfig: ChartExportConfig;
                content: React.ReactNode;
              }
            > = {
              trend: {
                title: cl.forecastTrend,
                headerAction: lineHeaderAction,
                exportConfig: lineExportConfig,
                content: (
                  <ForecastLineChart
                    data={chartData.forecastLine.data?.points}
                    forecastLines={chartData.forecastLines.data}
                    isLoading={chartData.forecastLine.isLoading || chartData.forecastLines.isLoading}
                    isError={chartData.forecastLine.isError}
                    isFullscreen
                    visibility={lineVisibility}
                    onRetry={() => {
                      chartData.forecastLine.refetch();
                      chartData.forecastLines.refetch();
                    }}
                  />
                ),
              },
              buildup: {
                title: cl.forecastBuildup,
                headerAction: (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <BuildupDetailControl />
                    <BuildupAdjustmentsToggle />
                    <BuildupSeriesPopover data={chartData.buildup.data} visibility={buildupVisibility} />
                  </div>
                ),
                exportConfig: stackedExportConfig,
                content: (
                  <BuildupChart
                    data={chartData.buildup.data}
                    isLoading={chartData.buildup.isLoading}
                    isError={chartData.buildup.isError}
                    isFullscreen
                    visibility={buildupVisibility}
                    onRetry={chartData.buildup.refetch}
                  />
                ),
              },
              composition: {
                title: cl.forecastBuildup,
                exportConfig: stackedExportConfig,
                content: (
                  <BuildupCompositionChart
                    data={chartData.buildupComposition.data}
                    isLoading={chartData.buildupComposition.isLoading}
                    isError={chartData.buildupComposition.isError}
                    isFullscreen
                    onRetry={chartData.buildupComposition.refetch}
                  />
                ),
              },
              byLevel: {
                title: cl.byLevelToggle(levelLabel),
                subtitle: totalRangeText,
                headerAction: drillToolbar,
                contextBanner: highlightBanner,
                exportConfig: stackedExportConfig,
                content: (
                  <StackedBarChart
                    data={chartData.stackedBar.data?.items}
                    drillOn={barDrillOn}
                    onToggleDrillOn={setBarDrillOn}
                    onDrillDown={handleDrillDown}
                    isLoading={chartData.stackedBar.isLoading}
                    isError={chartData.stackedBar.isError}
                    onRetry={chartData.stackedBar.refetch}
                    isFullscreen
                  />
                ),
              },
              bridge: {
                title: cl.forecastBridge,
                subtitle: totalRangeText,
                headerAction: bridgeHeaderControls,
                exportConfig: waterfallExportConfig,
                content: (
                  <ForecastBridgeChart
                    data={activeBridgeData}
                    view={bridgeView}
                    isLoading={chartData.forecastBridge.isLoading}
                    isError={chartData.forecastBridge.isError}
                    onRetry={chartData.forecastBridge.refetch}
                    isFullscreen={true}
                  />
                ),
              },
              productMix: {
                title: cl.productMix,
                subtitle: totalRangeText,
                headerAction: treemapDrillToolbar,
                contextBanner: highlightBanner,
                exportConfig: treemapExportConfig,
                content: (
                  <TreemapChart
                    data={chartData.treemap.data?.data}
                    level={legacyLevel}
                    productLevelNum={productLevel}
                    isLoading={chartData.treemap.isLoading}
                    isError={chartData.treemap.isError}
                    onRetry={chartData.treemap.refetch}
                    drillOn={treemapDrillOn}
                    onDrillDown={handleDrillDown}
                    isFullscreen={true}
                  />
                ),
              },
              forecastHealth: {
                title: cl.forecastHealth,
                headerAction: (
                  <div className="flex flex-wrap items-center gap-2">
                    <ForecastHealthYtdBadge data={chartData.forecastHealth.data} />
                    <ForecastHealthHeaderControls view={healthView} onChangeView={setHealthView} />
                  </div>
                ),
                exportConfig: forecastHealthExportConfig,
                content: (
                  <ForecastHealthChart
                    data={chartData.forecastHealth.data}
                    view={healthView}
                    isLoading={chartData.forecastHealth.isLoading}
                    isError={chartData.forecastHealth.isError}
                    onRetry={chartData.forecastHealth.refetch}
                    isFullscreen={true}
                  />
                ),
              },
            };

            const activeConfig = fullscreenConfigByKey[activeFullscreenKey];

            return (
              <div className="w-full">
                <FullscreenChartFrame
                  title={activeConfig.title}
                  titleSlot={
                    <FullscreenChartSwitcher
                      options={fullscreenChartOptions}
                      value={activeFullscreenKey}
                      onChange={(k) => handleSwitchFullscreenChart(k as SummaryFullscreenKey)}
                    />
                  }
                  chartKey={activeFullscreenKey}
                  subtitle={activeConfig.subtitle}
                  onClose={handleRequestCloseFullscreen}
                  stackedHeader={activeFullscreenKey === 'buildup' || activeFullscreenKey === 'byLevel'}
                  headerAction={activeConfig.headerAction}
                  contextBanner={activeConfig.contextBanner}
                  exportConfig={activeConfig.exportConfig}
                  tableSlot={fullscreenTableSlot}
                  visibleRowCount={visibleRowCount}
                  onShowTable={showTableHandler}
                >
                  {activeConfig.content}
                </FullscreenChartFrame>
              </div>
            );
          })()
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FeedbackAnchor
              page={labels.feedback.pages.summary}
              section={labels.feedback.sections.forecastTrend}
              inline
            >
              <ChartCard
                title={cl.forecastTrend}
                onToggleFullscreen={() => openFullscreen('chart-line')}
                headerAction={lineHeaderAction}
                exportConfig={lineExportConfig}
              >
                <ForecastLineChart
                  data={chartData.forecastLine.data?.points}
                  forecastLines={chartData.forecastLines.data}
                  isLoading={chartData.forecastLine.isLoading || chartData.forecastLines.isLoading}
                  isError={chartData.forecastLine.isError}
                  visibility={lineVisibility}
                  onRetry={() => {
                    chartData.forecastLine.refetch();
                    chartData.forecastLines.refetch();
                  }}
                />
              </ChartCard>
            </FeedbackAnchor>

            <FeedbackAnchor
              page={labels.feedback.pages.summary}
              section={labels.feedback.sections.forecastBuildup}
              inline
            >
              <ChartCard
                title={stackedBarTitle}
                subtitle={stackedBarSubtitle}
                stackedHeader
                onToggleFullscreen={() => openFullscreen('chart-stacked')}
                headerAction={renderBarHeaderAction(true)}
                contextBanner={effectiveBarChartMode === 'byLevel' ? highlightBanner : undefined}
                exportConfig={stackedExportConfig}
              >
                {effectiveBarChartMode === 'buildup' ? (
                  <BuildupChart
                    data={chartData.buildup.data}
                    isLoading={chartData.buildup.isLoading}
                    isError={chartData.buildup.isError}
                    visibility={buildupVisibility}
                    onRetry={chartData.buildup.refetch}
                  />
                ) : effectiveBarChartMode === 'composition' ? (
                  <BuildupCompositionChart
                    data={chartData.buildupComposition.data}
                    isLoading={chartData.buildupComposition.isLoading}
                    isError={chartData.buildupComposition.isError}
                    onRetry={chartData.buildupComposition.refetch}
                  />
                ) : (
                  <StackedBarChart
                    data={chartData.stackedBar.data?.items}
                    drillOn={barDrillOn}
                    onToggleDrillOn={setBarDrillOn}
                    onDrillDown={handleDrillDown}
                    isLoading={chartData.stackedBar.isLoading}
                    isError={chartData.stackedBar.isError}
                    onRetry={chartData.stackedBar.refetch}
                  />
                )}
              </ChartCard>
            </FeedbackAnchor>

            <FeedbackAnchor
              page={labels.feedback.pages.summary}
              section={labels.feedback.sections.forecastBridge}
              inline
            >
              <ChartCard
                title={cl.forecastBridge}
                subtitle={totalRangeText}
                stackedHeader
                headerAction={bridgeHeaderControls}
                onToggleFullscreen={() => openFullscreen('chart-waterfall')}
                exportConfig={waterfallExportConfig}
              >
                <ForecastBridgeChart
                  data={activeBridgeData}
                  view={bridgeView}
                  isLoading={chartData.forecastBridge.isLoading}
                  isError={chartData.forecastBridge.isError}
                  onRetry={chartData.forecastBridge.refetch}
                />
              </ChartCard>
            </FeedbackAnchor>

            <FeedbackAnchor
              page={labels.feedback.pages.summary}
              section={labels.feedback.sections.productMix}
              inline
            >
              <ChartCard
                title={cl.productMix}
                subtitle={totalRangeText}
                onToggleFullscreen={() => openFullscreen('chart-treemap')}
                headerAction={treemapDrillToolbar}
                contextBanner={highlightBanner}
                exportConfig={treemapExportConfig}
              >
                <TreemapChart
                  data={chartData.treemap.data?.data}
                  level={legacyLevel}
                  productLevelNum={productLevel}
                  isLoading={chartData.treemap.isLoading}
                  isError={chartData.treemap.isError}
                  onRetry={chartData.treemap.refetch}
                  drillOn={treemapDrillOn}
                  onDrillDown={handleDrillDown}
                />
              </ChartCard>
            </FeedbackAnchor>

            <FeedbackAnchor
              page={labels.feedback.pages.summary}
              section={labels.feedback.sections.forecastHealth}
              inline
            >
              <ChartCard
                title={cl.forecastHealth}
                titleSlot={
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
                    <h3 className="text-sm font-semibold text-text-primary tracking-tight truncate">
                      {cl.forecastHealth}
                    </h3>
                    <ForecastHealthYtdBadge data={chartData.forecastHealth.data} />
                  </div>
                }
                stackedHeader
                onToggleFullscreen={() => openFullscreen('chart-forecast-health')}
                headerAction={
                  <ForecastHealthHeaderControls view={healthView} onChangeView={setHealthView} />
                }
                exportConfig={forecastHealthExportConfig}
              >
                <ForecastHealthChart
                  data={chartData.forecastHealth.data}
                  view={healthView}
                  isLoading={chartData.forecastHealth.isLoading}
                  isError={chartData.forecastHealth.isError}
                  onRetry={chartData.forecastHealth.refetch}
                />
              </ChartCard>
            </FeedbackAnchor>
          </div>
        )}
      </section>

      {/* 3. Docked activity / adjustment entry panel (only in this flow) */}
      {!isReviewMode && !isSnapshotReadOnly && !fullscreenChartId && (
        <ActivityEntryTable
          hierarchyNodes={hierarchyNodes}
          onHeightChange={setEntryDockHeight}
        />
      )}

      {!isReviewMode && <SavePresetModal hierarchyNodes={hierarchyNodes} />}
      {!isReviewMode && (
        <ActivityDetailsModal
          isOpen={isActivityDetailsOpen}
          isHidden={returnToActivityModal && isFilterDrawerOpen}
          onClose={() => {
            setIsActivityDetailsOpen(false);
            setReturnToActivityModal(false);
          }}
          onChangeScope={() => {
            setReturnToActivityModal(true);
            setFilterDrawerOpen(true);
          }}
          hierarchyNodes={hierarchyNodes}
          initialKind={createKind}
        />
      )}
      <ExportReportModal
        isOpen={isExportReportModalOpen}
        onClose={() => setExportReportModalOpen(false)}
        kpis={kpis}
        chartTitles={{
          forecastTrend: cl.forecastTrend,
          buildupOrByLevel: stackedBarTitle,
          forecastBridge: cl.forecastBridge,
          productMix: cl.productMix,
        }}
        compareACycle={tableData?.cycleA}
      />
    </AppShell>
  );
};
