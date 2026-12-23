import { useMemo } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { chartService } from '../services/chartService';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useTableStore } from '../store/tableStore';
import { useScenarioStore } from '../store/scenarioStore';
import { useActivities } from './useActivities';
import { useLiveDraftOverlay } from './useLiveDraftOverlay';
import { getSnapshotById } from '@shared/snapshots';
import { resolveCompareBaseParams } from '../utils/compareUtils';
import { APG_DISPLAY_ORDER, APG_NORM_MAP } from '../constants/hierarchy';
import { ActivityFuLine, ActivityScope, ForecastBridgePeriodData, HierarchyNode, ProductLevelNum, TreemapNode } from '../types';
import {
  toMeasureUnits,
  editMatchesFilters,
  periodMatchesGrain,
  matchNodeAtLevel,
} from '../utils/editsOverlay';

function getFuLineNodeId(line: ActivityFuLine, level: ProductLevelNum): string {
  switch (level) {
    case 1: return line.categoryId;
    case 2: return line.sopId;
    case 3: return line.brandId;
    case 4: return line.fgId;
    case 5: return line.fuId;
    default: return line.brandId;
  }
}

function buildScopeEvaluator(hierarchyNodes: HierarchyNode[], scopes: ActivityScope[]) {
  const parentById = new Map<string, string | null>();
  const childrenById = new Map<string, string[]>();
  for (const n of hierarchyNodes) {
    parentById.set(n.id, n.parentId);
    if (n.parentId) {
      const list = childrenById.get(n.parentId) || [];
      list.push(n.id);
      childrenById.set(n.parentId, list);
    }
  }

  const compiled = scopes.map((sc) => {
    let nodeSet: Set<string> | null = null;
    if (sc.nodeIds && sc.nodeIds.length > 0) {
      nodeSet = new Set<string>();
      for (const id of sc.nodeIds) {
        nodeSet.add(id);
        // Walk ancestors
        let cur = parentById.get(id);
        while (cur) {
          nodeSet.add(cur);
          cur = parentById.get(cur);
        }
        // Walk descendants
        const queue = [...(childrenById.get(id) || [])];
        while (queue.length > 0) {
          const child = queue.shift()!;
          if (!nodeSet.has(child)) {
            nodeSet.add(child);
            const grand = childrenById.get(child);
            if (grand) queue.push(...grand);
          }
        }
      }
    }
    const apgs = (sc.apgs || []).map((a) => APG_NORM_MAP[a] || a);
    return { nodeSet, apgs };
  });

  const isMemberInScope = (nodeId?: string): boolean => {
    if (compiled.length === 0) return false;
    return compiled.some((c) => c.nodeSet === null || (Boolean(nodeId) && c.nodeSet.has(nodeId!)));
  };

  const isSegmentInScope = (nodeId: string | undefined, apgName: string): boolean => {
    if (compiled.length === 0) return false;
    const normApg = APG_NORM_MAP[apgName] || apgName;
    return compiled.some(
      (c) =>
        (c.nodeSet === null || (Boolean(nodeId) && c.nodeSet.has(nodeId!))) &&
        (c.apgs.length === 0 || c.apgs.includes(normApg))
    );
  };

  return { isMemberInScope, isSegmentInScope };
}

export function useChartData(
  hierarchyNodes: HierarchyNode[] = []
) {
  const {
    productLevel,
    scope,
    apg,
    measure,
    currency,
    timeGrain,
    compare,
    salesBasis,
    packView,
    promoFilter,
    abcdFilter,
    scopeFilter,
    drillHistory,
    highlightChanges,
    activityMode,
    activityDraft,
    activityPreviewFuLines,
    snapshotId: viewSnapshotId,
  } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { draftEdits, savedEdits } = useTableStore();
  const { activeScenario, isBaselineOnly, customMixIds, reviewContext } = useScenarioStore();
  const { activities } = useActivities();
  const { overlay: draftOverlay, overlayKey: draftOverlayKey } = useLiveDraftOverlay();
  const isBaseline = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const scenarioId = reviewContext ? reviewContext.scenarioId : (isBaseline ? 'baseline' : activeScenario.id);
  const itemIds = reviewContext
    ? reviewContext.itemIds.join(',')
    : (isBaseline && customMixIds.length > 0 ? customMixIds.join(',') : undefined);
  const excludeCommitted = Boolean(reviewContext);

  const activeSnapshot = getSnapshotById(viewSnapshotId);
  const resolvedBase = resolveCompareBaseParams(
    compare,
    activeSnapshot?.id,
    appliedFilters.planningCycle,
    scenarioId
  );
  const snapshotId = resolvedBase.snapshotId;
  const effectivePlanningCycle = resolvedBase.planningCycle;
  const effectiveScenarioId = resolvedBase.scenarioId;
  const edits = activeSnapshot?.frozen
    ? {}
    : Object.keys(draftEdits).length > 0
      ? draftEdits
      : savedEdits;

  const scopeStr = scope.join(',') || undefined;
  const apgStr = apg.join(',') || undefined;
  const from = appliedFilters.startDate;
  const to = appliedFilters.endDate;
  const compareTo = compare.on && compare.b ? compare.b : undefined;
  const isEntryPanelOpen = activityMode !== 'none' && Boolean(activityDraft?.scope);
  const isHighlightActive = highlightChanges && !compareTo;
  const highlightScopeStr = isHighlightActive
    ? (drillHistory.length > 0 ? scopeStr : undefined)
    : scopeStr;
  const highlightApgStr = isHighlightActive ? undefined : apgStr;

  const params = {
    productLevel,
    scope: scopeStr,
    apg: apgStr,
    timeGrain,
    measure,
    currency,
    from,
    to,
    planningCycle: effectivePlanningCycle,
    snapshotId,
    compareTo,
    activity: appliedFilters.activity,
    scenarioId: effectiveScenarioId,
    itemIds,
    excludeCommitted,
    salesBasis,
    packView,
    promo: promoFilter,
    abcd: abcdFilter,
    layerScope: scopeFilter,
    ...(draftOverlay ? draftOverlay : {}),
  };

  const keyPrefix = [
    productLevel,
    scopeStr,
    apgStr,
    timeGrain,
    measure,
    currency,
    from,
    to,
    effectivePlanningCycle,
    snapshotId,
    compareTo,
    appliedFilters.activity,
    effectiveScenarioId,
    itemIds,
    excludeCommitted,
    salesBasis,
    packView,
    promoFilter,
    abcdFilter,
    scopeFilter,
    draftOverlayKey,
  ];

  const forecastLineQuery = useQuery({
    queryKey: ['forecast-line', ...keyPrefix],
    queryFn: () => chartService.getForecastLine(params),
    staleTime: 1000 * 60 * 5,
  });

  const forecastLinesQuery = useQuery({
    queryKey: ['forecast-lines', ...keyPrefix],
    queryFn: () => chartService.getForecastLines(params),
    staleTime: 1000 * 60 * 5,
    enabled: !compareTo,
    placeholderData: keepPreviousData,
  });

  const highlightParams = {
    ...params,
    scope: highlightScopeStr,
    apg: highlightApgStr,
  };

  const highlightKeyPrefix = [
    productLevel,
    highlightScopeStr,
    highlightApgStr,
    timeGrain,
    measure,
    currency,
    from,
    to,
    effectivePlanningCycle,
    snapshotId,
    compareTo,
    appliedFilters.activity,
    scenarioId,
    itemIds,
    excludeCommitted,
    salesBasis,
    packView,
    promoFilter,
    abcdFilter,
    scopeFilter,
  ];

  const stackedBarQuery = useQuery({
    queryKey: ['stacked-bar', ...highlightKeyPrefix],
    queryFn: () => chartService.getStackedBar(highlightParams),
    staleTime: 1000 * 60 * 5,
  });

  const stackedBarBaselineQuery = useQuery({
    queryKey: ['stacked-bar-baseline', productLevel, highlightScopeStr, timeGrain, measure, currency, from, to, effectivePlanningCycle, snapshotId, appliedFilters.activity, salesBasis, packView],
    queryFn: () =>
      chartService.getStackedBar({
        ...highlightParams,
        scenarioId: 'baseline',
        itemIds: undefined,
      }),
    staleTime: 1000 * 60 * 5,
    enabled: isHighlightActive && !isEntryPanelOpen,
  });

  const waterfallQuery = useQuery({
    queryKey: ['waterfall', ...keyPrefix],
    queryFn: () => chartService.getWaterfall(params),
    staleTime: 1000 * 60 * 5,
  });

  const forecastBridgeQuery = useQuery({
    queryKey: ['forecast-bridge', ...keyPrefix],
    queryFn: () => chartService.getForecastBridge(params),
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });

  const treemapQuery = useQuery({
    queryKey: ['treemap', ...highlightKeyPrefix],
    queryFn: () => chartService.getTreemap(highlightParams),
    staleTime: 1000 * 60 * 5,
  });

  const treemapBaselineQuery = useQuery({
    queryKey: ['treemap-baseline', productLevel, highlightScopeStr, timeGrain, measure, currency, from, to, effectivePlanningCycle, snapshotId, appliedFilters.activity, salesBasis, packView],
    queryFn: () =>
      chartService.getTreemap({
        ...highlightParams,
        scenarioId: 'baseline',
        itemIds: undefined,
      }),
    staleTime: 1000 * 60 * 5,
    enabled: isHighlightActive && !isEntryPanelOpen,
  });

  const buildupQuery = useQuery({
    queryKey: ['buildup', ...keyPrefix],
    queryFn: () => chartService.getBuildup(params),
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });

  const isCompareSnapshot = Boolean(
    compareTo && (Boolean(getSnapshotById(compareTo)) || compareTo === 'Current cycle')
  );

  const buildupCompositionQuery = useQuery({
    queryKey: ['buildup-composition', ...keyPrefix],
    queryFn: () => chartService.getBuildupComposition(params),
    staleTime: 1000 * 60 * 5,
    enabled: isCompareSnapshot,
  });

  const forecastHealthQuery = useQuery({
    queryKey: ['forecast-health', ...keyPrefix],
    queryFn: () => chartService.getForecastHealth(params),
    staleTime: 1000 * 60 * 5,
  });

  // Calculate total forecast delta in current scope/apg
  let totalForecastDelta = 0;
  const activeEditsList = Object.values(edits).filter((e) =>
    editMatchesFilters(e, scope, apg)
  );
  const highlightEditsList = isHighlightActive
    ? Object.values(edits).filter((e) =>
        editMatchesFilters(e, drillHistory.length > 0 ? scope : [], [])
      )
    : activeEditsList;

  const activeScopes = useMemo(() => {
    if (!isHighlightActive) return [];
    if (isEntryPanelOpen && activityDraft?.scope) {
      return [activityDraft.scope];
    }
    if (!isBaseline && activeScenario) {
      return activeScenario.items
        .map((ref) => activities.find((a) => a.id === ref.activityId)?.scope)
        .filter((s): s is ActivityScope => Boolean(s));
    }
    if (isBaseline && customMixIds.length > 0) {
      return customMixIds
        .map((id) => activities.find((a) => a.id === id)?.scope)
        .filter((s): s is ActivityScope => Boolean(s));
    }
    return [];
  }, [isHighlightActive, isEntryPanelOpen, activityDraft?.scope, isBaseline, activeScenario, customMixIds, activities]);

  const scopeEvaluator = useMemo(
    () => buildScopeEvaluator(hierarchyNodes, activeScopes),
    [hierarchyNodes, activeScopes]
  );

  const draftDeltaByNode = useMemo(() => {
    const map = new Map<string, number>();
    if (!isHighlightActive || !isEntryPanelOpen) return map;
    for (const line of activityPreviewFuLines) {
      const nid = getFuLineNodeId(line, productLevel);
      if (nid) {
        map.set(nid, (map.get(nid) || 0) + (line.delta || 0));
      }
    }
    return map;
  }, [isHighlightActive, isEntryPanelOpen, activityPreviewFuLines, productLevel]);

  for (const edit of activeEditsList) {
    if (edit.forecast) {
      totalForecastDelta += toMeasureUnits(
        edit.forecast,
        measure,
        edit.unitsPerCase,
        edit.price,
        edit.kgPerUnit,
        currency
      );
    }
  }

  // 1. Forecast Line overlay
  const forecastLineData = forecastLineQuery.data
    ? {
        ...forecastLineQuery.data,
        points: forecastLineQuery.data.points.map((p) => {
          let periodFcst = 0;
          let periodOpp = 0;
          let periodRisk = 0;

          for (const edit of activeEditsList) {
            if (periodMatchesGrain(edit.period, p.time)) {
              const upc = edit.unitsPerCase || 12;
              const kg = edit.kgPerUnit || 0.5;
              const price = edit.price || 100;
              if (edit.forecast) {
                periodFcst += toMeasureUnits(edit.forecast, measure, upc, price, kg, currency);
              }
              if (edit.opportunity) {
                periodOpp += toMeasureUnits(edit.opportunity, measure, upc, price, kg, currency);
              }
              if (edit.risk) {
                periodRisk += toMeasureUnits(edit.risk, measure, upc, price, kg, currency);
              }
            }
          }

          const forecast = p.forecast + periodFcst;
          const bestCase = p.bestCase + periodFcst + periodOpp;
          const worstCase = p.worstCase + periodFcst + periodRisk;

          return {
            ...p,
            forecast,
            bestCase,
            worstCase,
            seriesA: p.seriesA !== undefined && p.seriesA !== null ? p.seriesA + periodFcst : p.seriesA,
          };
        }),
      }
    : undefined;

  // 2. Waterfall overlay
  const waterfallData = waterfallQuery.data
    ? {
        ...waterfallQuery.data,
        steps: waterfallQuery.data.steps.map((s) => {
          if (s.name === 'Final forecast' && totalForecastDelta !== 0) {
            return { ...s, value: s.value + totalForecastDelta };
          }
          return s;
        }),
      }
    : undefined;

  // 3. Stacked Bar overlay
  const baselineBarMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!stackedBarBaselineQuery.data?.items) return map;
    for (const bi of stackedBarBaselineQuery.data.items) {
      map.set(bi.id || bi.category, bi.total);
    }
    return map;
  }, [stackedBarBaselineQuery.data]);

  const stackedBarData = stackedBarQuery.data
    ? {
        ...stackedBarQuery.data,
        items: stackedBarQuery.data.items.map((item) => {
          let barFcstDelta = 0;
          const segmentDeltas: Record<string, number> = {};

          for (const edit of highlightEditsList) {
            if (
              matchNodeAtLevel(
                edit,
                productLevel,
                item.category,
                item.id
              )
            ) {
              if (edit.forecast) {
                const delta = toMeasureUnits(
                  edit.forecast,
                  measure,
                  edit.unitsPerCase,
                  edit.price
                );
                barFcstDelta += delta;
                const segKey = edit.apg || 'Modern trade';
                segmentDeltas[segKey] = (segmentDeltas[segKey] || 0) + delta;
              }
            }
          }

          let updatedItem = item;
          if (barFcstDelta !== 0) {
            const updatedSegments = { ...item.segments };
            for (const [k, v] of Object.entries(segmentDeltas)) {
              const matchedKey =
                Object.keys(updatedSegments).find(
                  (sk) => sk.toLowerCase() === k.toLowerCase()
                ) || k;
              updatedSegments[matchedKey] = (updatedSegments[matchedKey] || 0) + v;
            }
            updatedItem = {
              ...item,
              total: item.total + barFcstDelta,
              segments: updatedSegments,
            };
          }

          if (!isHighlightActive) return updatedItem;

          const inScope = scopeEvaluator.isMemberInScope(updatedItem.id);
          const inScopeSegments: Record<string, boolean> = {};
          for (const cg of APG_DISPLAY_ORDER) {
            inScopeSegments[cg] = scopeEvaluator.isSegmentInScope(updatedItem.id, cg);
          }

          let changeDelta: number | undefined;
          let changePct: number | undefined;
          if (inScope) {
            if (isEntryPanelOpen) {
              changeDelta = updatedItem.id ? (draftDeltaByNode.get(updatedItem.id) ?? 0) : 0;
              changePct = updatedItem.total > 0 ? (changeDelta / updatedItem.total) * 100 : 0;
            } else {
              const baseTotal = baselineBarMap.get(updatedItem.id || updatedItem.category);
              if (baseTotal !== undefined) {
                changeDelta = updatedItem.total - baseTotal;
                changePct = baseTotal > 0 ? (changeDelta / baseTotal) * 100 : 0;
              }
            }
          }

          return {
            ...updatedItem,
            inScope,
            inScopeSegments,
            changeDelta,
            changePct,
          };
        }),
      }
    : undefined;

  // 4. Treemap overlay
  const baselineTreemapMap = useMemo(() => {
    const map = new Map<string, number>();
    const walk = (nodes: TreemapNode[]) => {
      for (const n of nodes) {
        if (n.children && n.children.length > 0) {
          walk(n.children);
        } else {
          map.set(n.id || n.name, n.value || 0);
        }
      }
    };
    if (treemapBaselineQuery.data?.data) {
      walk(treemapBaselineQuery.data.data);
    }
    return map;
  }, [treemapBaselineQuery.data]);

  const annotateTreemapLeaf = (leaf: TreemapNode): TreemapNode => {
    if (!isHighlightActive) return leaf;
    const inScope = scopeEvaluator.isMemberInScope(leaf.id);
    let changeDelta: number | undefined;
    let changePct: number | undefined;
    if (inScope) {
      if (isEntryPanelOpen) {
        changeDelta = leaf.id ? (draftDeltaByNode.get(leaf.id) ?? 0) : 0;
        changePct = (leaf.value || 0) > 0 ? (changeDelta / (leaf.value || 0)) * 100 : 0;
      } else {
        const baseVal = baselineTreemapMap.get(leaf.id || leaf.name);
        if (baseVal !== undefined) {
          changeDelta = (leaf.value || 0) - baseVal;
          changePct = baseVal > 0 ? (changeDelta / baseVal) * 100 : 0;
        }
      }
    }
    return { ...leaf, inScope, changeDelta, changePct };
  };

  const treemapData = treemapQuery.data
    ? {
        ...treemapQuery.data,
        data: treemapQuery.data.data.map((node) => {
          if (node.children && node.children.length > 0) {
            let nodeTotalDelta = 0;
            const updatedChildren = node.children.map((child) => {
              let childFcstDelta = 0;
              for (const edit of highlightEditsList) {
                if (
                  matchNodeAtLevel(
                    edit,
                    productLevel,
                    child.name,
                    child.id
                  )
                ) {
                  if (edit.forecast) {
                    childFcstDelta += toMeasureUnits(
                      edit.forecast,
                      measure,
                      edit.unitsPerCase,
                      edit.price,
                      edit.kgPerUnit,
                      currency
                    );
                  }
                }
              }
              nodeTotalDelta += childFcstDelta;
              return annotateTreemapLeaf({
                ...child,
                value: (child.value || 0) + childFcstDelta,
              });
            });
            const anyChildInScope = isHighlightActive
              ? updatedChildren.some((c) => c.inScope)
              : undefined;
            return {
              ...node,
              value: (node.value || 0) + nodeTotalDelta,
              children: updatedChildren,
              ...(isHighlightActive ? { inScope: anyChildInScope } : {}),
            };
          } else {
            let nodeFcstDelta = 0;
            for (const edit of highlightEditsList) {
              if (
                matchNodeAtLevel(
                  edit,
                  productLevel,
                  node.name,
                  node.id
                )
              ) {
                if (edit.forecast) {
                  nodeFcstDelta += toMeasureUnits(
                    edit.forecast,
                    measure,
                    edit.unitsPerCase,
                    edit.price,
                    edit.kgPerUnit,
                    currency
                  );
                }
              }
            }
            return annotateTreemapLeaf({
              ...node,
              value: (node.value || 0) + nodeFcstDelta,
            });
          }
        }),
      }
    : undefined;

  const forecastBridgeData = useMemo(() => {
    const raw = forecastBridgeQuery.data;
    if (!raw) return undefined;
    if (activeEditsList.length === 0) return raw;

    const applyEditsToSlice = (slice: ForecastBridgePeriodData): ForecastBridgePeriodData => {
      if (!slice.hasPeriods) return slice;
      let delta = 0;
      for (const edit of activeEditsList) {
        if (edit.forecast && slice.periodLabels.some((lbl) => periodMatchesGrain(edit.period, lbl))) {
          delta += toMeasureUnits(
            edit.forecast,
            measure,
            edit.unitsPerCase || 12,
            edit.price || 100,
            edit.kgPerUnit || 0.5,
            currency
          );
        }
      }
      if (delta === 0) return slice;

      const thisYearTotal = slice.thisYearTotal + delta;
      const steps = slice.steps.map((s, idx) => {
        if (idx === slice.steps.length - 1 && s.type === 'total') {
          return { ...s, value: thisYearTotal };
        }
        if (s.layerId === 'ml_baseline') {
          const nextThisYear = (s.thisYearValue ?? 0) + delta;
          const nextDelta = nextThisYear - (s.lastYearValue ?? 0);
          return {
            ...s,
            thisYearValue: nextThisYear,
            value: nextDelta,
            type: (nextDelta >= 0 ? 'increase' : 'decrease') as 'increase' | 'decrease',
          };
        }
        return s;
      });
      const drivers = slice.drivers.map((d) => {
        const value = d.id === 'ml_baseline' ? d.value + delta : d.value;
        const sharePct = thisYearTotal !== 0 ? +((value / thisYearTotal) * 100).toFixed(1) : 0;
        return { ...d, value, sharePct };
      });
      return { ...slice, thisYearTotal, steps, drivers };
    };

    return {
      fy: applyEditsToSlice(raw.fy),
      ytd: applyEditsToSlice(raw.ytd),
      ytg: applyEditsToSlice(raw.ytg),
    };
  }, [forecastBridgeQuery.data, activeEditsList, measure, currency]);

  return {
    forecastLine: { ...forecastLineQuery, data: forecastLineData },
    forecastLines: forecastLinesQuery,
    stackedBar: { ...stackedBarQuery, data: stackedBarData },
    waterfall: { ...waterfallQuery, data: waterfallData },
    forecastBridge: { ...forecastBridgeQuery, data: forecastBridgeData },
    treemap: { ...treemapQuery, data: treemapData },
    buildup: buildupQuery,
    buildupComposition: buildupCompositionQuery,
    forecastHealth: forecastHealthQuery,
    isLoading:
      forecastLineQuery.isLoading ||
      forecastLinesQuery.isLoading ||
      stackedBarQuery.isLoading ||
      waterfallQuery.isLoading ||
      treemapQuery.isLoading,
  };
}
