import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  CircleDot,
  DollarSign,
  Megaphone,
  Minus,
  Plus,
  Rocket,
  RotateCcw,
  Sliders,
  Sparkles,
  Tag,
  Target,
} from 'lucide-react';
import {
  ActivityEntryTableRow,
  ActivityReconciliationSummary,
  EntryMode,
  EntryRowType,
  computeEntryMath,
} from '@shared/activityDisaggregation';
import {
  periodPluralLabel,
} from '../../../../backend/src/shared/activityDisaggregation';
import {
  ActivityPreviewResponse,
  ActivityValidationIssue,
  DemandDriverId,
  HierarchyNode,
  ProductLevelNum,
  TimeGrain,
} from '../../types';
import { LEVELS, LEVEL_MAP } from '../../constants/hierarchy';
import {
  ENTRY_CHANGE_RAG_THRESHOLDS,
  EntryChangeRag,
  formatEntryMathTooltip,
} from '../../constants/entryThresholds';
import { labels } from '../../constants/labels';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useUiStore } from '../../store/uiStore';
import {
  aggregateEntryRows,
  buildLeafDeltasPayload,
  buildPreviewFuLines,
  getItemLikelihoodChange,
  useEntryDeltaStore,
} from '../../store/entryDeltaStore';
import { useActivities } from '../../hooks/useActivities';
import { useLiveDraftOverlay } from '../../hooks/useLiveDraftOverlay';
import { TableScale } from '../../utils/tableScale';
import { Tooltip } from '../common/Tooltip';
import { DockResizeHandle } from '../table/DockResizeHandle';
import { ConfirmDialog } from '../layout/ConfirmDialog';
import { ActivityWarningsDialog } from './ActivityWarningsDialog';
import { ActivitySaveConfirmDialog } from './ActivitySaveConfirmDialog';
import { ActivityCompositionTable } from './ActivityCompositionTable';

function getDriverIcon(driverId?: DemandDriverId) {
  switch (driverId) {
    case 'promotion_discount':
      return Tag;
    case 'price_change':
      return DollarSign;
    case 'trade_scheme':
      return Briefcase;
    case 'marketing_campaign':
      return Megaphone;
    case 'launch_distribution':
      return Rocket;
    case 'competitor_activity':
      return Target;
    case 'festive_seasonal':
      return Sparkles;
    case 'other':
    default:
      return CircleDot;
  }
}

function getRowLevelValue(row: ActivityEntryTableRow, levelId: number): string {
  switch (levelId) {
    case 1: return row.category || '—';
    case 2: return row.sop || '—';
    case 3: return row.brand || '—';
    case 4: return row.forecastGroup || '—';
    case 5: return row.forecastUnit || '—';
    default: return '—';
  }
}

function formatPeriodSpan(periodList: string[]): string {
  if (periodList.length === 0) return '';
  if (periodList.length === 1) return periodList[0];
  const first = periodList[0].trim();
  const last = periodList[periodList.length - 1].trim();
  const fm = first.match(/^([A-Za-z]{3})\s+(\d{2,4})$/);
  const lm = last.match(/^([A-Za-z]{3})\s+(\d{2,4})$/);
  if (fm && lm) {
    const fYr = fm[2].length === 4 ? fm[2].slice(-2) : fm[2];
    const lYr = lm[2].length === 4 ? lm[2].slice(-2) : lm[2];
    if (fYr === lYr) return `${fm[1]}–${lm[1]} ${lYr}`;
    return `${fm[1]} ${fYr}–${lm[1]} ${lYr}`;
  }
  return `${first}–${last}`;
}

function isNewValueViolation(roType: EntryRowType, delta: number): boolean {
  const tol = 1e-6;
  return roType === 'opportunity' ? delta < -tol : delta > tol;
}

interface InlineNumberCellProps {
  rawInputValue: number;
  displayText: string;
  tooltip?: string;
  disabled?: boolean;
  highlight?: 'overridden' | EntryChangeRag;
  hasError?: boolean;
  signTextClass?: string;
  hasIndicator?: boolean;
  onCommit: (nextVal: number) => void;
  onRevert?: () => void;
}

const InlineNumberCell: React.FC<InlineNumberCellProps> = ({
  rawInputValue,
  displayText,
  tooltip,
  disabled = false,
  highlight = 'none',
  hasError = false,
  signTextClass,
  hasIndicator = false,
  onCommit,
  onRevert,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(Number(rawInputValue.toFixed(4))));
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(Number(rawInputValue.toFixed(4))));
      dirtyRef.current = false;
    }
  }, [rawInputValue, focused]);

  const ragCue =
    highlight === 'red' ? (
      <>
        <AlertOctagon className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="sr-only"> (Red: over {ENTRY_CHANGE_RAG_THRESHOLDS.redPct}% change)</span>
      </>
    ) : highlight === 'amber' ? (
      <>
        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="sr-only"> (Amber: over {ENTRY_CHANGE_RAG_THRESHOLDS.amberPct}% change)</span>
      </>
    ) : null;

  if (disabled) {
    const textCls = signTextClass || (
      highlight === 'red'
        ? 'text-status-red'
        : highlight === 'amber'
          ? 'text-status-amber'
          : 'text-text-secondary'
    );
    const disabledCls =
      highlight === 'red'
        ? `bg-status-red-bg font-semibold ${textCls}`
        : highlight === 'amber'
          ? `bg-status-amber-bg font-semibold ${textCls}`
          : textCls;
    const node = (
      <span
        className={`flex items-center justify-end gap-1 px-1.5 py-1 rounded text-xs tabular-nums text-right select-none w-full ${disabledCls}`}
      >
        {ragCue}
        <span>{displayText}</span>
      </span>
    );
    return tooltip ? (
      <Tooltip content={tooltip} align="right" wrap className="w-full">
        {node}
      </Tooltip>
    ) : (
      node
    );
  }

  const commit = () => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    const trimmed = draft.trim();
    if (trimmed === '') {
      if (onRevert) {
        onRevert();
      } else {
        onCommit(0);
      }
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      setDraft(String(Number(rawInputValue.toFixed(4))));
      return;
    }
    onCommit(num);
  };

  const bgCls = hasError
    ? 'bg-negative-bg border-negative font-semibold text-negative'
    : highlight === 'red'
      ? `bg-status-red-bg border-border font-semibold ${signTextClass || 'text-status-red'}`
      : highlight === 'amber'
        ? `bg-status-amber-bg border-border font-semibold ${signTextClass || 'text-status-amber'}`
        : highlight === 'overridden'
          ? `bg-primary-50 border-primary-500 font-semibold ${signTextClass || 'text-primary-900'}`
          : `bg-surface border-border-strong ${signTextClass || 'text-text-primary'}`;

  if (!focused) {
    const box = (
      <div
        role="textbox"
        tabIndex={0}
        onFocus={() => {
          setDraft(String(Number(rawInputValue.toFixed(4))));
          dirtyRef.current = false;
          setFocused(true);
        }}
        onClick={() => {
          setDraft(String(Number(rawInputValue.toFixed(4))));
          dirtyRef.current = false;
          setFocused(true);
        }}
        className={`relative w-full min-w-[72px] h-8 px-1.5 flex items-center justify-end gap-1 text-xs text-right tabular-nums rounded border cursor-text hover:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 ${bgCls}`}
      >
        {ragCue}
        <span>{displayText}</span>
        {hasIndicator && (
          <span className="absolute top-0.5 left-0.5 w-1.5 h-1.5 rounded-full bg-primary-600 pointer-events-none" />
        )}
      </div>
    );
    return tooltip ? (
      <Tooltip content={tooltip} align="right" wrap className="w-full">
        {box}
      </Tooltip>
    ) : (
      box
    );
  }

  return (
    <input
      type="number"
      step="any"
      autoFocus
      value={draft}
      onChange={(e) => {
        dirtyRef.current = true;
        setDraft(e.target.value);
      }}
      onBlur={() => {
        commit();
        setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Tab') {
          commit();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          dirtyRef.current = false;
          setDraft(String(Number(rawInputValue.toFixed(4))));
          setFocused(false);
        }
      }}
      className="w-full min-w-[68px] h-8 px-1.5 text-xs text-right tabular-nums rounded border border-primary-600 bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500/30"
    />
  );
};

interface HeaderLikelihoodInputProps {
  value: number;
  onCommit: (next: number) => void;
}

const HeaderLikelihoodInput: React.FC<HeaderLikelihoodInputProps> = ({ value, onCommit }) => {
  const [draft, setDraft] = useState(() => String(Number(value.toFixed(1))));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(Number(value.toFixed(1))));
    }
  }, [value, focused]);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed === '') {
      setDraft(String(Number(value.toFixed(1))));
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      setDraft(String(Number(value.toFixed(1))));
      return;
    }
    const clamped = Math.min(100, Math.max(0, num));
    onCommit(clamped);
    setDraft(String(Number(clamped.toFixed(1))));
  };

  return (
    <label className="inline-flex items-center gap-1 text-[11px] text-text-secondary shrink-0">
      <span className="font-medium">{labels.activity.editBar.likelihoodHeaderLabel}</span>
      <span className="relative inline-flex items-center w-[58px]">
        <input
          type="number"
          min={0}
          max={100}
          step="any"
          aria-label={labels.activity.editBar.likelihoodHeaderAria}
          value={draft}
          onFocus={() => setFocused(true)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            setFocused(false);
            commit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setDraft(String(Number(value.toFixed(1))));
              setFocused(false);
            }
          }}
          className="w-full h-6 pl-1.5 pr-4 text-[11px] font-semibold text-right tabular-nums rounded border border-border-strong bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500/30"
        />
        <span className="absolute right-1.5 text-[10px] text-text-secondary pointer-events-none">%</span>
      </span>
    </label>
  );
};

interface ActivityEntryTableProps {
  hierarchyNodes?: HierarchyNode[];
  onHeightChange?: (height: number) => void;
}

const MIN_DOCK_HEIGHT = 110;
const COLLAPSED_DOCK_HEIGHT = 48;

function getMaxAutoHeight(): number {
  if (typeof window === 'undefined') return 315;
  return Math.max(MIN_DOCK_HEIGHT, Math.round(window.innerHeight * 0.35));
}

function getMaxDragHeight(): number {
  if (typeof window === 'undefined') return 640;
  return Math.max(MIN_DOCK_HEIGHT, Math.floor(window.innerHeight * 0.8));
}

const PANEL_TIME_GRAIN_OPTIONS: Array<{ value: TimeGrain; label: string }> = [
  { value: 'year', label: 'Year' },
  { value: 'half', label: 'Half-year' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
];

export const ActivityEntryTable: React.FC<ActivityEntryTableProps> = ({
  hierarchyNodes = [],
  onHeightChange,
}) => {
  const {
    productLevel,
    measure,
    currency,
    snapshotId,
    timeGrain,
    promoFilter,
    abcdFilter,
    scopeFilter,
    activityMode,
    activityDraft,
    updateActivityDraft,
    resetActivity,
    setActivityPreviewFuLines,
  } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { activeScenario, isBaselineOnly, customMixIds, reviewContext } = useScenarioStore();
  const { addToast } = useUiStore();
  const { overlay: liveDraftOverlay } = useLiveDraftOverlay();
  const entryStore = useEntryDeltaStore();
  const { drivers, previewActivity, isPreviewing, createActivity, isCreating, updateActivity, isUpdating, convertAssumption } =
    useActivities();

  const [panelView, setPanelView] = useState<'composition' | 'override'>('composition');
  const [showAllCols, setShowAllCols] = useState(false);
  const [previewData, setPreviewData] = useState<ActivityPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingWarnings, setPendingWarnings] = useState<ActivityValidationIssue[]>([]);
  const [isWarningsOpen, setIsWarningsOpen] = useState(false);
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState(false);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const [isBalancing, setIsBalancing] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [manualHeight, setManualHeight] = useState<number | null>(null);
  const [measuredHeight, setMeasuredHeight] = useState<number>(COLLAPSED_DOCK_HEIGHT);
  const [maxAutoHeight, setMaxAutoHeight] = useState<number>(() => getMaxAutoHeight());
  const [maxDragHeight, setMaxDragHeight] = useState<number>(() => getMaxDragHeight());
  const [panelProductLevel, setPanelProductLevel] = useState<ProductLevelNum>(productLevel);
  const [panelTimeGrain, setPanelTimeGrain] = useState<TimeGrain>(timeGrain);
  const [isViewMenuOpen, setIsViewMenuOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const reqSeqRef = useRef(0);
  const draftSessionKeyRef = useRef<string | null>(null);

  const isSaving = isCreating || isUpdating;
  const isOpen = activityMode === 'edit' && Boolean(activityDraft?.scope);
  const activeSessionKey =
    isOpen && activityDraft?.scope
      ? `${activityDraft.editingActivityId ?? activityDraft.convertingFromAssumptionId ?? 'new'}::v${activityDraft.editingVersion ?? ''}::b${activityDraft.baseVersion ?? ''}::${activityDraft.name}::${JSON.stringify(activityDraft.scope)}`
      : null;

  useEffect(() => {
    const onResize = () => {
      const nextAuto = getMaxAutoHeight();
      const nextDrag = getMaxDragHeight();
      setMaxAutoHeight(nextAuto);
      setMaxDragHeight(nextDrag);
      setManualHeight((prev) =>
        prev !== null ? Math.min(nextDrag, Math.max(MIN_DOCK_HEIGHT, prev)) : null
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (isOpen && activeSessionKey) {
      if (draftSessionKeyRef.current !== activeSessionKey) {
        draftSessionKeyRef.current = activeSessionKey;
        setIsCollapsed(false);
        setManualHeight(null);
        setPanelView('composition');
        // Default panel grain from header once when opened; never sync afterwards
        setPanelProductLevel(productLevel);
        setPanelTimeGrain(timeGrain);
      }
    } else {
      draftSessionKeyRef.current = null;
      setIsSaveConfirmOpen(false);
      setIsDiscardOpen(false);
      entryStore.clearSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeSessionKey]);

  useEffect(() => {
    if (!isOpen) {
      setMeasuredHeight(0);
      return;
    }
    const el = sectionRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const h = Math.round(entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height);
        if (h > 0) setMeasuredHeight(h);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen]);

  const reportedHeight = !isOpen
    ? 0
    : isCollapsed
      ? COLLAPSED_DOCK_HEIGHT
      : manualHeight ?? measuredHeight;

  useEffect(() => {
    onHeightChange?.(reportedHeight);
  }, [reportedHeight, onHeightChange]);

  useEffect(() => () => onHeightChange?.(0), [onHeightChange]);

  const hasUnsavedChanges = useMemo(() => {
    return isOpen && entryStore.hasChanges;
  }, [isOpen, entryStore.hasChanges]);

  const handleConfirmDiscard = useCallback(() => {
    setIsDiscardOpen(false);
    setSaveError(null);
    entryStore.clearSession();
    resetActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetActivity]);

  const handleRequestClose = useCallback(() => {
    if (isSaving) return;
    if (hasUnsavedChanges) {
      setIsDiscardOpen(true);
    } else {
      handleConfirmDiscard();
    }
  }, [isSaving, hasUnsavedChanges, handleConfirmDiscard]);

  useEffect(() => {
    if (!isOpen || isWarningsOpen || isSaveConfirmOpen || isDiscardOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleRequestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isWarningsOpen, isSaveConfirmOpen, isDiscardOpen, handleRequestClose]);

  useEffect(() => {
    if (!isViewMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setIsViewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isViewMenuOpen]);

  const scope = activityDraft?.scope ?? null;
  const entryLevel: ProductLevelNum =
    activityDraft?.inputLevel || scope?.productLevel || 3;
  // Panel grains are strictly decoupled from header productLevel/timeGrain after open
  const effectiveGrain: TimeGrain = panelTimeGrain || scope?.timeGrain || 'month';
  const pluralPeriods = periodPluralLabel(effectiveGrain);
  const singularPeriod = effectiveGrain === 'half' ? 'half-year' : effectiveGrain;
  const isStoreReady = Boolean(activeSessionKey && entryStore.sessionKey === activeSessionKey && entryStore.leaves.length > 0);
  const inputMode: EntryMode = isStoreReady ? entryStore.mode : (activityDraft?.uplift.mode || 'pct');
  const sameInAllPeriods = isStoreReady ? entryStore.sameInAllPeriods : (activityDraft?.uplift.sameInAllPeriods ?? true);
  const effectivePlanningCycle = snapshotId || appliedFilters.planningCycle || 'Current cycle';

  const runPreview = useCallback(
    async (
      draftOverride?: typeof activityDraft,
      autoBalance?: boolean | { nodeId?: string; apg?: string; period?: string },
      seedKey?: string
    ) => {
      const target = draftOverride || activityDraft;
      if (!target?.scope) return null;
      const seq = ++reqSeqRef.current;
      try {
        setPreviewError(null);
        const res = await previewActivity({
          scope: target.scope,
          inputLevel: target.inputLevel || target.scope.productLevel,
          uplift: target.uplift,
          overrides: target.overrides,
          ...(target.leafDeltas !== undefined ? { leafDeltas: target.leafDeltas } : {}),
          measure,
          currency,
          planningCycle: effectivePlanningCycle,
          editingActivityId: target.editingActivityId,
          autoBalance,
        });
        if (seq === reqSeqRef.current) {
          setPreviewData(res);
          if (seedKey && res.leafSeed) {
            useEntryDeltaStore.getState().initSession({
              sessionKey: seedKey,
              seed: res.leafSeed,
              mode: target.uplift.mode || 'pct',
              sameInAllPeriods: target.uplift.sameInAllPeriods ?? true,
              defaultRoType: target.roType,
              defaultLikelihood: target.likelihood,
            });
          }
        }
        return res;
      } catch (err: any) {
        if (seq === reqSeqRef.current) {
          setPreviewError(err?.message || labels.activity.toasts.previewError);
        }
        return null;
      }
    },
    [activityDraft, measure, currency, effectivePlanningCycle, previewActivity]
  );

  // Fetch initial leaf seed once per session — mode, productLevel, timeGrain, and sameInAllPeriods NEVER re-fetch or overwrite edits
  useEffect(() => {
    if (!isOpen || !activeSessionKey) {
      setPreviewData(null);
      setPreviewError(null);
      setActivityPreviewFuLines([]);
      return;
    }
    if (useEntryDeltaStore.getState().sessionKey === activeSessionKey && useEntryDeltaStore.getState().leaves.length > 0) {
      return;
    }
    void runPreview(activityDraft, undefined, activeSessionKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeSessionKey, effectivePlanningCycle]);

  // Synchronously aggregate display rows, totals, and live chart preview from the single delta store
  const aggregated = useMemo(() => {
    if (!isStoreReady) {
      return {
        periods: previewData?.periods || [],
        isActualByPeriod: {} as Record<string, boolean>,
        rows: previewData?.rowsByLevel?.[panelProductLevel] || [],
        totalBase: 0,
        totalDelta: 0,
      };
    }
    return aggregateEntryRows(entryStore, {
      level: panelProductLevel,
      grain: effectiveGrain,
      measure,
      currency,
    });
  }, [
    isStoreReady,
    entryStore.sessionKey,
    entryStore.leaves,
    entryStore.months,
    entryStore.weeks,
    entryStore.baseByCell,
    entryStore.isActualByMonth,
    entryStore.deltaByCell,
    entryStore.overriddenCells,
    entryStore.roType,
    entryStore.likelihood,
    panelProductLevel,
    effectiveGrain,
    measure,
    currency,
    previewData,
  ]);

  // Push synchronous FU preview lines to chart store whenever leaf deltas or view lenses change
  useEffect(() => {
    if (!isOpen || !isStoreReady) return;
    const fuLines = buildPreviewFuLines(entryStore, {
      grain: effectiveGrain,
      measure,
      currency,
    });
    setActivityPreviewFuLines(fuLines);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    isStoreReady,
    entryStore.deltaByCell,
    entryStore.baseByCell,
    entryStore.leaves,
    entryStore.months,
    effectiveGrain,
    measure,
    currency,
    setActivityPreviewFuLines,
  ]);

  const rows: ActivityEntryTableRow[] = aggregated.rows;
  const periods = aggregated.periods;
  const isActualByPeriod = aggregated.isActualByPeriod;

  const itemRoType: EntryRowType = isStoreReady
    ? entryStore.roType
    : activityDraft?.roType === 'risk'
      ? 'risk'
      : 'opportunity';
  const itemLikelihood: number = isStoreReady
    ? entryStore.likelihood
    : activityDraft?.likelihood !== undefined && Number.isFinite(activityDraft.likelihood)
      ? Math.min(100, Math.max(0, activityDraft.likelihood))
      : 100;

  const likelihoodChange = useMemo(() => {
    if (!isStoreReady || !isSaveConfirmOpen) return null;
    return getItemLikelihoodChange(entryStore);
  }, [isStoreReady, isSaveConfirmOpen, entryStore.initialLikelihood, entryStore.likelihood]);

  const invalidRowKeys = useMemo(() => {
    const bad = new Set<string>();
    if (inputMode !== 'new_value') return bad;
    const editable = periods.filter((p) => !isActualByPeriod[p]);
    for (const r of rows) {
      let rowDelta = 0;
      let cellBad = false;
      for (const p of editable) {
        const d = r.deltaByPeriod[p] || 0;
        rowDelta += d;
        if (isNewValueViolation(itemRoType, d)) {
          cellBad = true;
        }
      }
      if (cellBad || isNewValueViolation(itemRoType, rowDelta)) {
        bad.add(r.rowKey);
      }
    }
    return bad;
  }, [inputMode, rows, periods, isActualByPeriod, itemRoType]);

  const tableScale: TableScale = useMemo(() => {
    let maxAbs = 0;
    for (const r of rows) {
      for (const p of periods) {
        for (const v of [r.baseByPeriod[p], r.deltaByPeriod[p], r.resultByPeriod[p]]) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            const abs = Math.abs(v);
            if (abs > maxAbs) maxAbs = abs;
          }
        }
      }
    }
    if (maxAbs >= 10_000_000) return { key: 'millions', divisor: 1_000_000, decimals: 2 };
    if (maxAbs >= 10_000) return { key: 'thousands', divisor: 1_000, decimals: 1 };
    return { key: 'units', divisor: 1, decimals: 0 };
  }, [rows, periods]);

  const totalMath = useMemo(() => {
    const editable = periods.filter((p) => !isActualByPeriod[p]);
    let baseSum = 0;
    let deltaSum = 0;
    for (const r of rows) {
      for (const p of editable) {
        baseSum += r.baseByPeriod[p] || 0;
        deltaSum += r.deltaByPeriod[p] || 0;
      }
    }
    if (rows.length === 0 && isStoreReady) {
      baseSum = aggregated.totalBase;
      deltaSum = aggregated.totalDelta;
    }
    return computeEntryMath({
      mode: inputMode,
      base: baseSum,
      delta: deltaSum,
      divisor: tableScale.divisor,
      decimals: tableScale.decimals,
    });
  }, [isStoreReady, aggregated.totalBase, aggregated.totalDelta, rows, periods, isActualByPeriod, inputMode, tableScale]);

  const entryDeltaByPeriod = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of periods) {
      let sum = 0;
      for (const r of rows) sum += r.deltaByPeriod[p] || 0;
      map[p] = sum;
    }
    return map;
  }, [rows, periods]);

  const isBaseline = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const effectiveScenarioId = reviewContext
    ? reviewContext.scenarioId
    : isBaseline
      ? 'baseline'
      : activeScenario.id;
  const effectiveItemIds = reviewContext
    ? reviewContext.itemIds.join(',')
    : isBaseline && customMixIds.length > 0
      ? customMixIds.join(',')
      : undefined;
  const effectiveExcludeCommitted = Boolean(reviewContext);

  const scopeChips = useMemo(() => {
    if (!scope) return { product: '', customer: '', time: '' };
    const scopeLevelLabel = LEVEL_MAP[scope.productLevel]?.label || 'Brand';
    const allAtLevel = hierarchyNodes.filter((n) => n.level === scope.productLevel);
    const nodeNameMap = new Map(hierarchyNodes.map((n) => [n.id, n.name]));
    const product =
      scope.nodeIds.length === 0 || (allAtLevel.length > 0 && scope.nodeIds.length >= allAtLevel.length)
        ? `All (${scopeLevelLabel})`
        : scope.nodeIds.map((id) => nodeNameMap.get(id) || id).join(', ');
    const customer = scope.apgs.length === 0 ? 'All APGs' : scope.apgs.join(', ');
    const grainName =
      effectiveGrain === 'half'
        ? 'Half-year'
        : effectiveGrain.charAt(0).toUpperCase() + effectiveGrain.slice(1);
    const time = `${scope.monthRange.from} – ${scope.monthRange.to} · ${grainName}`;
    return { product, customer, time };
  }, [scope, hierarchyNodes, effectiveGrain]);

  const reconciliation: ActivityReconciliationSummary = useMemo(
    () =>
      isStoreReady
        ? {
            hasMismatch: false,
            mismatchCount: 0,
            mismatchedCells: [],
          }
        : previewData?.reconciliation || {
            hasMismatch: false,
            mismatchCount: 0,
            mismatchedCells: [],
          },
    [isStoreReady, previewData]
  );

  const activeLevels = useMemo(
    () => LEVELS.filter((l) => l.id <= panelProductLevel),
    [panelProductLevel]
  );

  const { visibleLevels, showApg, contextText, hasHiddenConstants } = useMemo(() => {
    if (!rows || rows.length === 0) {
      return {
        visibleLevels: activeLevels,
        showApg: true,
        contextText: '',
        hasHiddenConstants: false,
      };
    }
    const constantLevels = activeLevels.filter((lvl) => {
      if (lvl.id === panelProductLevel) return false;
      const first = getRowLevelValue(rows[0], lvl.id);
      return rows.every((r) => getRowLevelValue(r, lvl.id) === first);
    });
    const constantIds = new Set(constantLevels.map((l) => l.id));
    const firstApg = rows[0].apg;
    const isApgConstant = rows.every((r) => r.apg === firstApg);

    const levelParts = constantLevels
      .map((l) => getRowLevelValue(rows[0], l.id))
      .filter((v) => v && v !== '—')
      .join(' › ');
    const apgPart = isApgConstant ? `APG: ${firstApg}` : '';
    const ctx = [levelParts, apgPart].filter(Boolean).join(' · ');
    const hasConst = constantLevels.length > 0 || isApgConstant;

    return {
      visibleLevels: showAllCols ? activeLevels : activeLevels.filter((l) => !constantIds.has(l.id)),
      showApg: showAllCols ? true : !isApgConstant,
      contextText: ctx,
      hasHiddenConstants: hasConst,
    };
  }, [rows, activeLevels, panelProductLevel, showAllCols]);

  if (!isOpen || !activityDraft || !scope) return null;

  const isReadOnlyLevel = false;
  const isOverrideLevel = panelProductLevel > entryLevel;

  // Mode switch is strictly an input/display lens — NEVER clears or rewrites deltaByCell
  const handleSwitchMode = (nextMode: EntryMode) => {
    if (nextMode === inputMode) return;
    entryStore.setMode(nextMode);
    updateActivityDraft({
      uplift: {
        ...activityDraft.uplift,
        mode: nextMode,
      },
    });
  };

  // Toggle is strictly a display/entry control — NEVER clears or rewrites deltaByCell
  const handleToggleSameInAll = (checked: boolean) => {
    entryStore.setSameInAllPeriods(checked);
    updateActivityDraft({
      uplift: {
        ...activityDraft.uplift,
        sameInAllPeriods: checked,
      },
    });
  };

  const handleRowUniformChange = (row: ActivityEntryTableRow, rawVal: number) => {
    if (!isStoreReady) return;
    let signedVal = rawVal;
    if (inputMode !== 'new_value') {
      const sign = itemRoType === 'risk' ? -1 : 1;
      signedVal = Math.abs(rawVal) * sign;
    }
    entryStore.commitRowUniform({
      level: panelProductLevel,
      nodeId: row.nodeId,
      apg: row.apg,
      grain: effectiveGrain,
      typed: signedVal,
      measure,
      currency,
    });
  };

  const handleCellChange = (row: ActivityEntryTableRow, period: string, rawVal: number) => {
    if (!isStoreReady || isActualByPeriod[period]) return;
    let signedVal = rawVal;
    if (inputMode !== 'new_value') {
      const sign = itemRoType === 'risk' ? -1 : 1;
      signedVal = Math.abs(rawVal) * sign;
    }
    entryStore.commitCell({
      level: panelProductLevel,
      nodeId: row.nodeId,
      apg: row.apg,
      period,
      grain: effectiveGrain,
      typed: signedVal,
      measure,
      currency,
    });
  };

  const handleLikelihoodChange = (nextLikelihood: number) => {
    if (isStoreReady) {
      entryStore.setLikelihood(nextLikelihood);
    }
    updateActivityDraft({ likelihood: nextLikelihood });
  };

  const handleRevertCell = (row: ActivityEntryTableRow, period: string) => {
    if (!isStoreReady || isActualByPeriod[period]) return;
    entryStore.revertCell({
      level: panelProductLevel,
      nodeId: row.nodeId,
      apg: row.apg,
      period,
      grain: effectiveGrain,
    });
  };

  const handleAutoBalance = async (target?: { nodeId?: string; apg?: string; period?: string }) => {
    setIsBalancing(true);
    try {
      const res = await runPreview(activityDraft, target || true);
      if (res?.balancedOverrides) {
        updateActivityDraft({ overrides: res.balancedOverrides });
      }
    } finally {
      setIsBalancing(false);
    }
  };

  const handleSave = async (acknowledgeWarnings = false) => {
    if (!activityDraft.scope) return;
    setSaveError(null);
    const leafDeltas = isStoreReady
      ? buildLeafDeltasPayload(useEntryDeltaStore.getState())
      : activityDraft.leafDeltas;
    const payload = {
      kind: activityDraft.kind,
      name: activityDraft.name,
      driverIds: activityDraft.driverIds,
      notes: activityDraft.notes,
      scope: activityDraft.scope,
      inputLevel: entryLevel,
      viewTimeGrain: effectiveGrain,
      viewProductLevel: panelProductLevel,
      uplift: {
        ...activityDraft.uplift,
        mode: inputMode,
        sameInAllPeriods,
      },
      overrides: activityDraft.overrides,
      ...(leafDeltas !== undefined ? { leafDeltas } : {}),
      measure,
      currency,
      planningCycle: effectivePlanningCycle,
      acknowledgeWarnings,
      note: '',
      roType: itemRoType,
      likelihood: itemLikelihood,
    };
    try {
      if (activityDraft.convertingFromAssumptionId) {
        const res = await convertAssumption({ id: activityDraft.convertingFromAssumptionId, payload });
        addToast(labels.activity.convert.confirmTitle(res.adjustment.name), 'success');
      } else if (activityDraft.editingActivityId) {
        const saved = await updateActivity({ id: activityDraft.editingActivityId, payload });
        addToast(labels.activity.toasts.updated(saved.version), 'success');
      } else {
        await createActivity(payload);
        addToast(labels.activity.toasts.created, 'success');
      }
      setIsSaveConfirmOpen(false);
      setIsWarningsOpen(false);
      setPendingWarnings([]);
      setSaveError(null);
      entryStore.clearSession();
      resetActivity();
    } catch (err: any) {
      setIsSaveConfirmOpen(false);
      const data = err?.data;
      if (data?.requiresAcknowledgement && Array.isArray(data.warnings) && data.warnings.length > 0) {
        setPendingWarnings(data.warnings);
        setIsWarningsOpen(true);
      } else {
        const detailList = Array.isArray(data?.errors)
          ? data.errors.map((e: any) => e?.message).filter(Boolean)
          : [];
        const msg =
          detailList.length > 0
            ? detailList.join(' · ')
            : err?.message || labels.activity.toasts.createError;
        setSaveError(msg);
        setIsCollapsed(false);
        addToast(msg, 'error');
      }
    }
  };

  const scaleInputForCell = (rawVal: number, isPctValue: boolean) =>
    isPctValue ? rawVal : rawVal / tableScale.divisor;

  const unscaleInputFromCell = (inputVal: number, isPctValue: boolean) =>
    isPctValue ? inputVal : inputVal * tableScale.divisor;

  const isPctMode = inputMode === 'pct';
  const formatCellDisplay = (math: ReturnType<typeof computeEntryMath>) => {
    if (isPctMode) {
      const raw = math.deltaPct === null && math.delta === 0 ? '0.0%' : math.display.deltaPctText;
      return raw.replace(/^[+-]/, '');
    }
    if (inputMode === 'new_value') {
      return math.display.newValueText;
    }
    return math.display.deltaText.replace(/^[+-]/, '');
  };

  const HeaderIcon = activityDraft.kind === 'adjustment' ? Sliders : Megaphone;
  const primaryDriverId = activityDraft.driverIds?.[0];
  const driverLabel =
    drivers.find((d) => d.id === primaryDriverId)?.label ||
    (primaryDriverId ? primaryDriverId.replace(/_/g, ' ') : '');
  const DriverIcon = getDriverIcon(primaryDriverId);
  const hardError = previewData?.errors?.[0]?.message || previewError || saveError;
  const editableSessionPeriods = periods.filter((p) => !isActualByPeriod[p]);
  const totalSpanText = formatPeriodSpan(editableSessionPeriods.length > 0 ? editableSessionPeriods : periods);
  const totalSpanLabel = totalSpanText ? labels.activity.editBar.totalSpan(totalSpanText) : '';
  const hasNewValueErrors = invalidRowKeys.size > 0;
  const saveBlocked =
    isSaving ||
    isBalancing ||
    Boolean(previewData?.errors?.length) ||
    rows.length === 0 ||
    hasNewValueErrors ||
    (isStoreReady && editableSessionPeriods.length === 0);
  const currentDockHeight = manualHeight ?? measuredHeight;
  const totalPctDisplay =
    totalMath.deltaPct === null && totalMath.delta === 0
      ? '0.0%'
      : totalMath.display.deltaPctText;
  const showUniformOnly = sameInAllPeriods && !isReadOnlyLevel;

  return (
    <section
      ref={sectionRef}
      aria-label="Adjustment and assumption (R/O) entry table"
      style={
        isCollapsed
          ? undefined
          : { height: `${manualHeight ?? maxAutoHeight}px` }
      }
      className="fixed bottom-14 md:bottom-0 left-0 md:left-[var(--rail-width)] right-0 z-30 bg-surface border-t-[3px] border-t-primary-700 rounded-t-[12px] shadow-dock overflow-hidden flex flex-col"
    >
      {!isCollapsed && (
        <DockResizeHandle
          height={currentDockHeight}
          minHeight={MIN_DOCK_HEIGHT}
          maxHeight={maxDragHeight}
          defaultHeight={maxAutoHeight}
          onChange={setManualHeight}
        />
      )}

      {/* Panel header: Row 1 (identity, Type, Likelihood, Version, Total, View mode, Collapse) + Row 2 (Controls) */}
      <div className="bg-primary-50 border-b border-border shrink-0">
        {/* Row 1 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-border/60">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
            <HeaderIcon className="w-4 h-4 text-primary-700 shrink-0" />
            <span
              className="text-xs font-semibold text-primary-900 truncate max-w-[14rem] sm:max-w-[18rem]"
              title={activityDraft.name}
            >
              {activityDraft.name}
            </span>
            {driverLabel && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface text-text-primary border border-border whitespace-nowrap shrink-0">
                <DriverIcon className="w-3 h-3 text-primary-700 shrink-0" />
                <span>{driverLabel}</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                itemRoType === 'risk'
                  ? 'bg-negative-bg text-negative border-negative/40'
                  : 'bg-positive-bg text-positive border-positive/40'
              }`}
            >
              {itemRoType === 'risk' ? (
                <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>
                {itemRoType === 'risk'
                  ? labels.activity.editBar.typeRisk
                  : labels.activity.editBar.typeOpportunity}
              </span>
            </span>
            <HeaderLikelihoodInput
              value={itemLikelihood}
              onCommit={handleLikelihoodChange}
            />
            {activityDraft.editingActivityId && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary-100 text-primary-900 whitespace-nowrap tabular-nums shrink-0">
                {labels.activity.editBar.editingBadge(
                  activityDraft.baseVersion ?? activityDraft.editingVersion ?? 1,
                  (activityDraft.editingVersion ?? 1) + 1
                )}
              </span>
            )}
            {rows.length > 0 && (
              <Tooltip content={formatEntryMathTooltip(totalMath, labels.activity.saveDialog.totalRow)} wrap>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap tabular-nums shrink-0 ${
                    totalMath.rag === 'red'
                      ? 'bg-status-red-bg text-status-red'
                      : totalMath.rag === 'amber'
                        ? 'bg-status-amber-bg text-status-amber'
                        : 'bg-surface text-text-primary'
                  }`}
                >
                  {totalMath.rag === 'red' && <AlertOctagon className="w-3 h-3 shrink-0" aria-hidden="true" />}
                  {totalMath.rag === 'amber' && <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />}
                  <span>
                    {labels.activity.editBar.totalChip(totalMath.display.deltaText, totalPctDisplay)}
                  </span>
                </span>
              </Tooltip>
            )}
            <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface text-text-secondary whitespace-nowrap">
              {labels.table.scaleChip.format(measure, tableScale.key)}
            </span>
            {isOverrideLevel && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-warning-bg text-warning whitespace-nowrap">
                Override: {LEVEL_MAP[panelProductLevel]?.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              role="group"
              aria-label={labels.activity.editBar.viewToggleAria}
              className="inline-flex rounded-card border border-border overflow-hidden bg-surface"
            >
              {(
                [
                  { id: 'composition' as const, label: labels.activity.editBar.viewComposition },
                  { id: 'override' as const, label: labels.activity.editBar.viewOverride },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={panelView === opt.id}
                  onClick={() => setPanelView(opt.id)}
                  className={`px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    panelView === opt.id
                      ? 'bg-primary-700 text-white'
                      : 'text-text-secondary hover:bg-primary-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setIsCollapsed((c) => !c)}
              aria-label={isCollapsed ? 'Expand entry panel' : 'Collapse entry panel'}
              title={isCollapsed ? 'Expand panel' : 'Collapse panel'}
              className="p-1 text-text-secondary hover:text-text-primary hover:bg-surface rounded border border-transparent hover:border-border cursor-pointer"
            >
              {isCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Row 2: Mode toggle | View group (Level, Time) | Same value in all months | Cancel | Save */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-1.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {/* 3-mode selector: Change % | Change (abs) | New value (abs) */}
            <div
              role="group"
              aria-label="Entry mode"
              className="inline-flex rounded-card border border-border overflow-hidden bg-surface max-w-full"
            >
              {(
                [
                  { id: 'pct' as const, label: labels.activity.editBar.modeChangePct },
                  { id: 'abs' as const, label: labels.activity.editBar.modeChangeAbs },
                  { id: 'new_value' as const, label: labels.activity.editBar.modeNewValue },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSwitchMode(opt.id)}
                  className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    inputMode === opt.id
                      ? 'bg-primary-700 text-white'
                      : 'text-text-secondary hover:bg-primary-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Labelled "View" group (Level, Time) — inline on sm+, behind menu on phone */}
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-card bg-surface border border-border shrink-0">
              <span className="text-[11px] font-semibold text-text-secondary pr-1 border-r border-border">
                {labels.activity.editBar.viewGroupLabel}
              </span>
              <label className="inline-flex items-center gap-1 text-[11px] text-text-secondary">
                <span>{labels.activity.editBar.panelProductLevel}</span>
                <select
                  aria-label={labels.activity.editBar.panelProductLevel}
                  value={panelProductLevel}
                  onChange={(e) => setPanelProductLevel(Number(e.target.value) as ProductLevelNum)}
                  className="bg-transparent text-text-primary font-semibold focus:outline-none cursor-pointer"
                >
                  {LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <span className="h-3 w-px bg-border" aria-hidden="true" />
              <label className="inline-flex items-center gap-1 text-[11px] text-text-secondary">
                <span>{labels.activity.editBar.panelTimeView}</span>
                <select
                  aria-label={labels.activity.editBar.panelTimeView}
                  value={panelTimeGrain}
                  onChange={(e) => setPanelTimeGrain(e.target.value as TimeGrain)}
                  className="bg-transparent text-text-primary font-semibold focus:outline-none cursor-pointer"
                >
                  {PANEL_TIME_GRAIN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Phone View menu */}
            <div ref={viewMenuRef} className="relative sm:hidden shrink-0">
              <button
                type="button"
                aria-label={labels.activity.editBar.viewMenuAria}
                aria-expanded={isViewMenuOpen}
                onClick={() => setIsViewMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-card bg-surface border border-border text-[11px] font-semibold text-text-primary cursor-pointer"
              >
                <span>{labels.activity.editBar.viewGroupLabel}</span>
                <ChevronDown className="w-3 h-3 text-text-secondary" />
              </button>
              {isViewMenuOpen && (
                <div className="absolute left-0 top-8 z-50 w-44 p-2.5 rounded-card border border-border bg-surface shadow-lg space-y-2 text-xs">
                  <label className="flex flex-col gap-1 text-[11px] text-text-secondary">
                    <span className="font-medium">{labels.activity.editBar.panelProductLevel}</span>
                    <select
                      aria-label={labels.activity.editBar.panelProductLevel}
                      value={panelProductLevel}
                      onChange={(e) => setPanelProductLevel(Number(e.target.value) as ProductLevelNum)}
                      className="w-full h-7 px-1.5 rounded border border-border bg-surface text-text-primary font-semibold"
                    >
                      {LEVELS.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-text-secondary">
                    <span className="font-medium">{labels.activity.editBar.panelTimeView}</span>
                    <select
                      aria-label={labels.activity.editBar.panelTimeView}
                      value={panelTimeGrain}
                      onChange={(e) => setPanelTimeGrain(e.target.value as TimeGrain)}
                      className="w-full h-7 px-1.5 rounded border border-border bg-surface text-text-primary font-semibold"
                    >
                      {PANEL_TIME_GRAIN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>

            {panelView === 'override' && (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-text-primary cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sameInAllPeriods}
                  onChange={(e) => handleToggleSameInAll(e.target.checked)}
                  className="rounded border-border text-primary-700 focus:ring-primary-500"
                />
                <span>{labels.activity.editBar.sameInAll(pluralPeriods)}</span>
              </label>
            )}

            {isPreviewing && (
              <span className="text-[11px] text-text-secondary italic">
                {labels.activity.editBar.previewing}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isReadOnlyLevel && reconciliation.hasMismatch && (
              <button
                type="button"
                onClick={() => handleAutoBalance()}
                disabled={isBalancing}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-card bg-status-amber-bg text-status-amber hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{labels.activity.editBar.autoBalance}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRequestClose}
              disabled={isSaving}
              className="px-3 py-1 text-xs font-medium text-text-secondary bg-surface border border-border rounded-card hover:bg-primary-50 disabled:opacity-50 cursor-pointer"
            >
              {labels.activity.editBar.footerCancel}
            </button>
            <button
              type="button"
              onClick={() => setIsSaveConfirmOpen(true)}
              disabled={saveBlocked}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-primary-700 rounded-card hover:bg-primary-900 disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {isSaving
                  ? labels.activity.editBar.saving
                  : labels.activity.editBar.footerSaveByKind(activityDraft.kind)}
              </span>
            </button>
          </div>
        </div>
      </div>

      {!isCollapsed && panelView === 'composition' && (
        <>
          {hardError && (
            <div className="bg-negative-bg border-b border-negative/30 px-4 py-1.5 text-xs font-medium text-negative shrink-0">
              {hardError}
            </div>
          )}
          <ActivityCompositionTable
            scope={scope}
            effectiveGrain={effectiveGrain}
            periods={periods}
            isActualByPeriod={isActualByPeriod}
            entryDeltaByPeriod={entryDeltaByPeriod}
            kind={activityDraft.kind}
            inputMode={inputMode}
            tableScale={tableScale}
            measure={measure}
            currency={currency}
            planningCycle={effectivePlanningCycle}
            snapshotId={snapshotId || undefined}
            scenarioId={effectiveScenarioId}
            itemIds={effectiveItemIds}
            excludeCommitted={effectiveExcludeCommitted}
            promo={promoFilter}
            abcd={abcdFilter}
            layerScope={scopeFilter}
            activityOverlay={liveDraftOverlay?.activityOverlay}
            excludeActivityId={activityDraft.editingActivityId}
          />
        </>
      )}

      {!isCollapsed && panelView === 'override' && (
        <>
          {/* Constant columns banner + Show all columns toggle */}
          {hasHiddenConstants && (
            <div className="bg-primary-50/60 border-b border-border px-4 py-1.5 flex items-center justify-between text-[11px] text-text-secondary shrink-0">
              <span className="truncate">
                <span className="font-medium text-text-primary">{contextText}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowAllCols((v) => !v)}
                className="ml-3 shrink-0 text-primary-700 hover:underline font-medium cursor-pointer"
              >
                {showAllCols ? labels.activity.editBar.hideConstCols : labels.activity.editBar.showAllCols}
              </button>
            </div>
          )}

          {hardError && (
            <div className="bg-negative-bg border-b border-negative/30 px-4 py-1.5 text-xs font-medium text-negative shrink-0">
              {hardError}
            </div>
          )}

          {hasNewValueErrors && (
            <div className="bg-negative-bg border-b border-negative/30 px-4 py-1.5 text-xs font-medium text-negative shrink-0 flex items-center gap-1.5">
              <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{labels.activity.editBar.newValueInvalidBanner(invalidRowKeys.size)}</span>
            </div>
          )}

          {/* Entry matrix table: Row name | Current | Change | New | period inputs */}
          <div className="flex-1 min-h-0 overflow-auto p-2 sm:p-3">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-primary-700 text-white text-[11px] font-semibold">
                <tr>
                  <th className="sticky left-0 z-30 bg-primary-700 py-2 px-2.5 sm:px-3 min-w-[140px] sm:min-w-[190px] whitespace-nowrap border-r border-white/15">
                    {labels.activity.editBar.rowNameCol}
                  </th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap min-w-[96px]">
                    <div className="flex flex-col items-end leading-tight">
                      <span>{labels.activity.editBar.currentCol}</span>
                      {totalSpanLabel && (
                        <span className="text-[9px] font-normal opacity-80">{totalSpanLabel}</span>
                      )}
                    </div>
                  </th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap min-w-[126px]">
                    <div className="flex flex-col items-end leading-tight">
                      <span>{labels.activity.editBar.changeCol}</span>
                      {totalSpanLabel && (
                        <span className="text-[9px] font-normal opacity-80">{totalSpanLabel}</span>
                      )}
                    </div>
                  </th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap min-w-[96px] border-r border-white/15">
                    <div className="flex flex-col items-end leading-tight">
                      <span>{labels.activity.editBar.newCol}</span>
                      {totalSpanLabel && (
                        <span className="text-[9px] font-normal opacity-80">{totalSpanLabel}</span>
                      )}
                    </div>
                  </th>
                  {showUniformOnly ? (
                    <th className="py-2 px-2.5 text-right whitespace-nowrap bg-primary-900 min-w-[110px]">
                      {labels.activity.editBar.everyPeriod(singularPeriod)}
                    </th>
                  ) : (
                    periods.map((p) => (
                      <th key={p} className="py-2 px-2 text-right whitespace-nowrap min-w-[90px]">
                        <div className="flex flex-col items-end leading-tight">
                          <span>{p}</span>
                          {isActualByPeriod[p] && (
                            <span className="text-[9px] font-normal opacity-80">
                              {labels.activity.editBar.actualizedBadge}
                            </span>
                          )}
                        </div>
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4 + (showUniformOnly ? 1 : periods.length)}
                      className="py-6 text-center text-xs text-text-secondary"
                    >
                      {isPreviewing ? labels.activity.editBar.previewing : labels.generic.noData}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const editablePeriods = periods.filter((p) => !isActualByPeriod[p]);
                    const totalBase = editablePeriods.reduce((s, p) => s + (row.baseByPeriod[p] || 0), 0);
                    const totalDelta = editablePeriods.reduce((s, p) => s + (row.deltaByPeriod[p] || 0), 0);
                    const totalEnteredDelta = editablePeriods.reduce(
                      (s, p) => s + (row.enteredDeltaByPeriod[p] ?? row.deltaByPeriod[p] ?? 0),
                      0
                    );
                    const avgBase = editablePeriods.length > 0 ? totalBase / editablePeriods.length : 0;
                    const avgDelta = editablePeriods.length > 0 ? totalDelta / editablePeriods.length : 0;

                    const rowMath = computeEntryMath({
                      mode: inputMode,
                      base: totalBase,
                      delta: totalDelta,
                      divisor: tableScale.divisor,
                      decimals: tableScale.decimals,
                    });
                    const uniformMath = computeEntryMath({
                      mode: inputMode,
                      base: avgBase,
                      delta: avgDelta,
                      divisor: tableScale.divisor,
                      decimals: tableScale.decimals,
                    });
                    const enteredRowMath = computeEntryMath({
                      mode: inputMode,
                      base: totalBase,
                      delta: totalEnteredDelta,
                      divisor: tableScale.divisor,
                      decimals: tableScale.decimals,
                    });

                    const primaryName = getRowLevelValue(row, panelProductLevel);
                    const extraParts = [
                      ...visibleLevels
                        .filter((lvl) => lvl.id !== panelProductLevel)
                        .map((lvl) => getRowLevelValue(row, lvl.id)),
                      ...(showApg && row.apg ? [row.apg] : []),
                    ].filter((v) => v && v !== '—');
                    const fullRowName = [
                      row.category,
                      row.sop,
                      row.brand,
                      row.forecastGroup,
                      row.forecastUnit,
                    ]
                      .slice(0, panelProductLevel)
                      .filter(Boolean)
                      .join(' › ');
                    const fullRowTooltip = showApg ? `${fullRowName} (${row.apg})` : fullRowName;
                    const wasText = isPctMode
                      ? enteredRowMath.display.deltaPctText
                      : inputMode === 'new_value'
                        ? enteredRowMath.display.newValueText
                        : enteredRowMath.display.deltaText;
                    const nowText = isPctMode
                      ? rowMath.display.deltaPctText
                      : inputMode === 'new_value'
                        ? rowMath.display.newValueText
                        : rowMath.display.deltaText;
                    const rowSignTextCls =
                      rowMath.delta > 0
                        ? 'text-positive'
                        : rowMath.delta < 0
                          ? 'text-negative'
                          : 'text-text-secondary';
                    const rowPctText =
                      rowMath.deltaPct === null && rowMath.delta === 0
                        ? '0.0%'
                        : rowMath.display.deltaPctText;
                    const isRowInvalid = invalidRowKeys.has(row.rowKey);
                    const rowErrorMsg =
                      itemRoType === 'opportunity'
                        ? labels.activity.editBar.newValueOppError
                        : labels.activity.editBar.newValueRiskError;
                    const uniformInvalid =
                      inputMode === 'new_value' &&
                      isNewValueViolation(itemRoType, uniformMath.delta);

                    return (
                      <tr key={row.rowKey} className="group hover:bg-primary-50/40 transition-colors">
                        {/* Sticky first column: Row name */}
                        <td
                          title={fullRowTooltip}
                          className="sticky left-0 z-10 bg-surface group-hover:bg-primary-50/40 py-2 px-2.5 sm:px-3 min-w-[140px] max-w-[240px] border-r border-border/60"
                        >
                          <div className="font-medium text-text-primary truncate">{primaryName}</div>
                          {extraParts.length > 0 && (
                            <div className="text-[10px] text-text-secondary truncate">
                              {extraParts.join(' · ')}
                            </div>
                          )}
                          {isRowInvalid && (
                            <div className="text-[10px] font-medium text-negative flex items-center gap-1 mt-0.5">
                              <AlertOctagon className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{rowErrorMsg}</span>
                            </div>
                          )}
                          {row.hasMismatch && (
                            <div
                              className="text-[10px] font-normal text-status-amber truncate flex items-center gap-1 mt-0.5"
                              title={labels.activity.editBar.diffFromParent}
                            >
                              <span className="truncate">
                                {labels.activity.editBar.wasNow(wasText, nowText)}
                              </span>
                              {!isReadOnlyLevel && (
                                <button
                                  type="button"
                                  onClick={() => handleAutoBalance({ nodeId: row.nodeId, apg: row.apg })}
                                  disabled={isBalancing}
                                  className="shrink-0 underline font-semibold hover:opacity-80 cursor-pointer"
                                >
                                  {labels.activity.editBar.autoBalance}
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Read-only Current */}
                        <td className="py-2 px-2.5 text-right tabular-nums text-text-secondary whitespace-nowrap">
                          <Tooltip content={formatEntryMathTooltip(rowMath, fullRowTooltip)} align="right" wrap className="w-full justify-end">
                            <span className="select-none">{rowMath.display.baseText}</span>
                          </Tooltip>
                        </td>

                        {/* Read-only Change (abs and %, soft RAG tint + icon) */}
                        <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                          <Tooltip content={formatEntryMathTooltip(rowMath, fullRowTooltip)} align="right" wrap className="w-full justify-end">
                            <span
                              className={`inline-flex items-center justify-end gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-semibold select-none ${
                                rowMath.rag === 'red'
                                  ? 'bg-status-red-bg text-status-red'
                                  : rowMath.rag === 'amber'
                                    ? 'bg-status-amber-bg text-status-amber'
                                    : rowSignTextCls
                              }`}
                            >
                              {rowMath.rag === 'red' && (
                                <AlertOctagon className="w-3 h-3 shrink-0" aria-hidden="true" />
                              )}
                              {rowMath.rag === 'amber' && (
                                <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                              )}
                              <span>
                                {rowMath.display.deltaText} ({rowPctText})
                              </span>
                            </span>
                          </Tooltip>
                        </td>

                        {/* Read-only New */}
                        <td
                          className={`py-2 px-2.5 text-right tabular-nums font-medium whitespace-nowrap border-r border-border/60 ${
                            totalDelta !== 0 ? rowSignTextCls : 'text-text-primary'
                          }`}
                        >
                          <Tooltip content={formatEntryMathTooltip(rowMath, fullRowTooltip)} align="right" wrap className="w-full justify-end">
                            <span className="select-none">{rowMath.display.newValueText}</span>
                          </Tooltip>
                        </td>

                        {/* Input column(s): ONE "Every month" column when sameInAllPeriods is on, else per-period columns */}
                        {showUniformOnly ? (
                          <td className="py-1.5 px-2 bg-primary-50/25 text-right">
                            <InlineNumberCell
                              rawInputValue={
                                inputMode === 'new_value'
                                  ? scaleInputForCell(uniformMath.inputValue, false)
                                  : Math.abs(scaleInputForCell(uniformMath.inputValue, isPctMode))
                              }
                              displayText={formatCellDisplay(uniformMath)}
                              tooltip={formatEntryMathTooltip(
                                uniformMath,
                                labels.activity.editBar.everyPeriod(singularPeriod)
                              )}
                              highlight={uniformMath.rag}
                              hasError={uniformInvalid}
                              signTextClass={uniformMath.delta !== 0 ? rowSignTextCls : undefined}
                              disabled={editablePeriods.length === 0}
                              onCommit={(val) => {
                                const nextVal = unscaleInputFromCell(val, isPctMode);
                                handleRowUniformChange(row, nextVal);
                              }}
                            />
                          </td>
                        ) : (
                          periods.map((p) => {
                            const base = row.baseByPeriod[p] || 0;
                            const delta = row.deltaByPeriod[p] || 0;
                            const isPeriodActual = Boolean(isActualByPeriod[p]);
                            const isOverridden = !isPeriodActual && row.overriddenPeriods.includes(p);
                            const cellDisabled = isReadOnlyLevel || isPeriodActual;
                            const cellMath = computeEntryMath({
                              mode: inputMode,
                              base,
                              delta,
                              divisor: tableScale.divisor,
                              decimals: tableScale.decimals,
                            });
                            const cellInvalid =
                              !isPeriodActual &&
                              inputMode === 'new_value' &&
                              isNewValueViolation(itemRoType, delta);
                            const highlight: 'overridden' | EntryChangeRag =
                              cellMath.rag !== 'none'
                                ? cellMath.rag
                                : isOverridden
                                  ? 'overridden'
                                  : 'none';
                            const cellSignTextCls =
                              delta > 0
                                ? 'text-positive'
                                : delta < 0
                                  ? 'text-negative'
                                  : undefined;

                            return (
                              <td key={p} className="py-1.5 px-1.5 text-right">
                                <div className="flex items-center gap-0.5 justify-end">
                                  <InlineNumberCell
                                    rawInputValue={
                                      inputMode === 'new_value'
                                        ? scaleInputForCell(cellMath.inputValue, false)
                                        : Math.abs(scaleInputForCell(cellMath.inputValue, isPctMode))
                                    }
                                    displayText={formatCellDisplay(cellMath)}
                                    disabled={cellDisabled}
                                    highlight={highlight}
                                    hasError={cellInvalid}
                                    signTextClass={cellSignTextCls}
                                    hasIndicator={isOverridden}
                                    tooltip={
                                      isPeriodActual
                                        ? labels.activity.editBar.actualizedCellTooltip
                                        : formatEntryMathTooltip(cellMath, p)
                                    }
                                    onCommit={(val) => {
                                      const nextVal = unscaleInputFromCell(val, isPctMode);
                                      handleCellChange(row, p, nextVal);
                                    }}
                                    onRevert={
                                      isOverridden && !isPeriodActual
                                        ? () => handleRevertCell(row, p)
                                        : undefined
                                    }
                                  />
                                  {isOverridden && !isPeriodActual && (
                                    <button
                                      type="button"
                                      onClick={() => handleRevertCell(row, p)}
                                      title="Revert override"
                                      className="p-0.5 text-text-secondary hover:text-negative cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <ActivitySaveConfirmDialog
        isOpen={isSaveConfirmOpen}
        onClose={() => setIsSaveConfirmOpen(false)}
        onConfirm={() => void handleSave(false)}
        isSaving={isSaving}
        kind={activityDraft.kind}
        name={activityDraft.name}
        mode={inputMode}
        productLevel={panelProductLevel}
        rows={rows}
        periods={
          periods.some((p) => !isActualByPeriod[p])
            ? periods.filter((p) => !isActualByPeriod[p])
            : periods
        }
        reconciliation={reconciliation}
        tableScale={tableScale}
        likelihoodChange={likelihoodChange}
      />

      <ActivityWarningsDialog
        isOpen={isWarningsOpen}
        warnings={pendingWarnings}
        isSaving={isSaving}
        onCancel={() => setIsWarningsOpen(false)}
        onAcknowledge={() => void handleSave(true)}
      />

      <ConfirmDialog
        isOpen={isDiscardOpen}
        onClose={() => setIsDiscardOpen(false)}
        onConfirm={handleConfirmDiscard}
        title="Discard unsaved changes?"
        message="You have unsaved changes in this entry table. Are you sure you want to discard them?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        isDestructive
      />
    </section>
  );
};

