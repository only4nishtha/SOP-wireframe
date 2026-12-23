/**
 * viewStore – single source of truth for all header/view selections.
 * Persisted with zustand persist + version bump.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ProductLevelNum, Uom, TimeGrain, HierarchyNode, ActivityMode, ActivityDraft, ActivityScope, ActivityFuLine, DraftEntryDelta, SalesBasis, PackView, CurrencyCode } from '../types';
import { DEFAULT_CURRENCY } from '@shared/measure';
import { AbcdFilter, PromoFilter, ScopeFilter } from '@shared/demandLayers';
import { APG_OPTIONS } from '../constants/hierarchy';
import { PreSnapshotTimeFilter, parseSnapshotParam } from '../utils/snapshotUtils';

export type CustomerViewOption = 'apg';
export type BuildupDetailLevel = 1 | 2 | 3;
export type { PromoFilter, AbcdFilter, ScopeFilter };

export interface CompareState {
  on: boolean;
  a?: string;
  b: string;
}

export interface DrillState {
  level: ProductLevelNum;
  scope: string[];
}

interface ViewState {
  productLevel: ProductLevelNum;
  scope: string[];          // selected node ids (empty = all)
  customerView: CustomerViewOption;
  measure: Uom;
  currency: CurrencyCode;
  timeGrain: TimeGrain;
  salesBasis: SalesBasis;
  packView: PackView;
  apg: string[];            // selected APG values (empty = all)
  promoFilter: PromoFilter;
  abcdFilter: AbcdFilter;
  scopeFilter: ScopeFilter;
  drillHistory: DrillState[];
  compare: CompareState;
  compareOpen: boolean;
  activityMode: ActivityMode;
  activityDraft: ActivityDraft | null;
  activityPreviewFuLines: ActivityFuLine[];
  activityPreviewFuDeltas: DraftEntryDelta[];
  highlightChanges: boolean;
  tableVisible: boolean;
  buildupDetailLevel: BuildupDetailLevel;
  buildupAdjustmentsOnly: boolean;
  snapshotId: string | null;
  preSnapshotTimeFilter: PreSnapshotTimeFilter | null;

  setProductLevel: (level: ProductLevelNum) => void;
  setScope: (ids: string[]) => void;
  setCustomerView: (v: CustomerViewOption) => void;
  setMeasure: (m: Uom) => void;
  setCurrency: (c: CurrencyCode) => void;
  setTimeGrain: (grain: TimeGrain) => void;
  setSalesBasis: (basis: SalesBasis) => void;
  setPackView: (view: PackView) => void;
  setApg: (apg: string[]) => void;
  setPromoFilter: (promo: PromoFilter) => void;
  setAbcdFilter: (abcd: AbcdFilter) => void;
  setScopeFilter: (scopeFilter: ScopeFilter) => void;
  setCompare: (compare: CompareState | boolean, b?: string, a?: string) => void;
  setCompareOpen: (open: boolean) => void;
  drillDown: (nodeId: string, childLevel?: ProductLevelNum) => void;
  drillUp: (parentScopeOrNodes?: string[] | HierarchyNode[], parentLevel?: ProductLevelNum) => void;
  resetHeaderOnly: () => void;
  setActivityMode: (mode: ActivityMode) => void;
  setActivityDraft: (draft: ActivityDraft | null) => void;
  setActivityPreviewFuLines: (lines: ActivityFuLine[]) => void;
  setActivityPreviewFuDeltas: (deltas: DraftEntryDelta[]) => void;
  setHighlightChanges: (on: boolean) => void;
  updateActivityDraft: (partial: Partial<ActivityDraft>) => void;
  confirmActivityScope: (scope: ActivityScope, inputLevel: ProductLevelNum) => void;
  resetActivity: () => void;
  setTableVisible: (visible: boolean) => void;
  toggleTableVisible: () => void;
  setBuildupDetailLevel: (level: BuildupDetailLevel) => void;
  setBuildupAdjustmentsOnly: (on: boolean) => void;
  setSnapshotId: (snapshotId: string | null) => void;
  setPreSnapshotTimeFilter: (filter: PreSnapshotTimeFilter | null) => void;
  resetAll: () => void;
}

const DEFAULT: Pick<ViewState, 'productLevel' | 'customerView' | 'measure' | 'currency' | 'timeGrain' | 'salesBasis' | 'packView'> = {
  productLevel: 3,
  customerView: 'apg',
  measure: 'units',
  currency: DEFAULT_CURRENCY,
  timeGrain: 'month',
  salesBasis: 'primary',
  packView: 'unexploded',
};

export const useViewStore = create<ViewState>()(
  persist(
    (set) => ({
      productLevel: DEFAULT.productLevel,
      scope: [],
      customerView: DEFAULT.customerView,
      measure: DEFAULT.measure,
      currency: DEFAULT.currency,
      timeGrain: DEFAULT.timeGrain,
      salesBasis: DEFAULT.salesBasis,
      packView: DEFAULT.packView,
      apg: [],
      promoFilter: 'all',
      abcdFilter: 'all',
      scopeFilter: 'all',
      drillHistory: [],
      compare: { on: false, a: '', b: '' },
      compareOpen: false,
      activityMode: 'none',
      activityDraft: null,
      activityPreviewFuLines: [],
      activityPreviewFuDeltas: [],
      highlightChanges: false,
      tableVisible: false,
      buildupDetailLevel: 1,
      buildupAdjustmentsOnly: false,
      snapshotId: null,
      preSnapshotTimeFilter: null,

      setProductLevel: (level) => set({ productLevel: level }),
      setScope: (ids) => set({ scope: ids }),
      setCustomerView: (v) => set({ customerView: v }),
      setMeasure: (m) => set({ measure: m }),
      setCurrency: (c) => set({ currency: c }),
      setTimeGrain: (grain) => set({ timeGrain: grain }),
      setSalesBasis: (basis) => set({ salesBasis: basis }),
      setPackView: (view) => set({ packView: view }),
      setApg: (apg) => set({ apg }),
      setPromoFilter: (promoFilter) => set({ promoFilter }),
      setAbcdFilter: (abcdFilter) => set({ abcdFilter }),
      setScopeFilter: (scopeFilter) => set({ scopeFilter }),
      setCompare: (compare, b, a) =>
        set((state) => {
          if (typeof compare === 'boolean') {
            return {
              compare: {
                on: compare,
                a: compare ? (a ?? state.compare.a ?? '') : '',
                b: b ?? (compare ? state.compare.b : ''),
              },
            };
          }
          return {
            compare: {
              on: compare.on,
              a: compare.a ?? '',
              b: compare.b,
            },
          };
        }),
      setCompareOpen: (compareOpen) => set({ compareOpen }),

      drillDown: (nodeId, childLevel) =>
        set((state) => ({
          drillHistory: [...state.drillHistory, { level: state.productLevel, scope: state.scope }],
          productLevel: (childLevel ?? Math.min(state.productLevel + 1, 5)) as ProductLevelNum,
          scope: [nodeId],
        })),

      drillUp: (parentScopeOrNodes, parentLevel) =>
        set((state) => {
          if (parentLevel !== undefined && Array.isArray(parentScopeOrNodes)) {
            return { scope: parentScopeOrNodes as string[], productLevel: parentLevel };
          }
          if (state.drillHistory.length > 0) {
            const last = state.drillHistory[state.drillHistory.length - 1];
            return {
              drillHistory: state.drillHistory.slice(0, -1),
              productLevel: last.level,
              scope: last.scope,
            };
          }
          const prevLevel = Math.max(state.productLevel - 1, 1) as ProductLevelNum;
          const nodes = Array.isArray(parentScopeOrNodes) ? (parentScopeOrNodes as HierarchyNode[]) : undefined;
          const parentIds = nodes
            ? [...new Set(state.scope.map((id) => nodes.find((n) => n.id === id)?.parentId).filter((id): id is string => !!id))]
            : [];
          return {
            productLevel: prevLevel,
            scope: parentIds,
          };
        }),

      resetHeaderOnly: () =>
        set({
          productLevel: DEFAULT.productLevel,
          customerView: DEFAULT.customerView,
          measure: DEFAULT.measure,
          currency: DEFAULT.currency,
          timeGrain: DEFAULT.timeGrain,
          salesBasis: DEFAULT.salesBasis,
          packView: DEFAULT.packView,
          // scope and apg intentionally NOT reset
        }),

      setActivityMode: (mode) => set({ activityMode: mode }),
      setActivityDraft: (draft) => set({ activityDraft: draft }),
      setActivityPreviewFuLines: (lines) => set({ activityPreviewFuLines: lines }),
      setActivityPreviewFuDeltas: (deltas) => set({ activityPreviewFuDeltas: deltas }),
      setHighlightChanges: (on) => set({ highlightChanges: on }),
      updateActivityDraft: (partial) =>
        set((state) => ({
          activityDraft: state.activityDraft ? { ...state.activityDraft, ...partial } : null,
        })),
      confirmActivityScope: (scope, inputLevel) =>
        set((state) => ({
          activityMode: 'edit',
          activityDraft: state.activityDraft
            ? { ...state.activityDraft, scope, inputLevel }
            : null,
        })),
      resetActivity: () => set({ activityMode: 'none', activityDraft: null, activityPreviewFuLines: [], activityPreviewFuDeltas: [] }),
      setTableVisible: (visible) => set({ tableVisible: visible }),
      toggleTableVisible: () => set((state) => ({ tableVisible: !state.tableVisible })),
      setBuildupDetailLevel: (buildupDetailLevel) => set({ buildupDetailLevel }),
      setBuildupAdjustmentsOnly: (buildupAdjustmentsOnly) => set({ buildupAdjustmentsOnly }),
      setSnapshotId: (snapshotId) => set({ snapshotId: parseSnapshotParam(snapshotId) }),
      setPreSnapshotTimeFilter: (preSnapshotTimeFilter) => set({ preSnapshotTimeFilter }),
      resetAll: () => {
        try {
          localStorage.removeItem('view-store-v4');
        } catch {}
        set({
          productLevel: DEFAULT.productLevel,
          scope: [],
          customerView: DEFAULT.customerView,
          measure: DEFAULT.measure,
          currency: DEFAULT.currency,
          timeGrain: DEFAULT.timeGrain,
          salesBasis: DEFAULT.salesBasis,
          packView: DEFAULT.packView,
          apg: [],
          promoFilter: 'all',
          abcdFilter: 'all',
          scopeFilter: 'all',
          drillHistory: [],
          compare: { on: false, a: '', b: '' },
          compareOpen: false,
          activityMode: 'none',
          activityDraft: null,
          activityPreviewFuLines: [],
          activityPreviewFuDeltas: [],
          highlightChanges: false,
          tableVisible: false,
          buildupDetailLevel: 1,
          buildupAdjustmentsOnly: false,
          snapshotId: null,
          preSnapshotTimeFilter: null,
        });
      },
    }),
    {
      name: 'view-store-v4',
      version: 4,
      partialize: (state) => ({
        productLevel: state.productLevel,
        scope: state.scope,
        customerView: state.customerView,
        measure: state.measure,
        currency: state.currency,
        timeGrain: state.timeGrain,
        salesBasis: state.salesBasis,
        packView: state.packView,
        apg: state.apg,
        promoFilter: state.promoFilter,
        abcdFilter: state.abcdFilter,
        scopeFilter: state.scopeFilter,
        drillHistory: state.drillHistory,
        compare: state.compare,
        buildupDetailLevel: state.buildupDetailLevel,
        buildupAdjustmentsOnly: state.buildupAdjustmentsOnly,
      }),
    }
  )
);
