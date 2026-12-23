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
  Pencil,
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
} from '@shared/activityDisaggregation';
import {
  periodPluralLabel,
} from '../../../../backend/src/shared/activityDisaggregation';
import {
  ActivityOverride,
  ActivityPreviewResponse,
  ActivityRowEntry,
  ActivityValidationIssue,
  DemandDriverId,
  HierarchyNode,
  ProductLevelNum,
} from '../../types';
import { LEVELS, LEVEL_MAP } from '../../constants/hierarchy';
import {
  ENTRY_CHANGE_RAG_THRESHOLDS,
  EntryChangeRag,
  formatEntryRagTooltip,
  getEntryChangeRag,
} from '../../constants/entryThresholds';
import { labels } from '../../constants/labels';
import { useViewStore } from '../../store/viewStore';
import { useUiStore } from '../../store/uiStore';
import { useActivities } from '../../hooks/useActivities';
import { TableScale, formatScaledNumber } from '../../utils/tableScale';
import { DockResizeHandle } from '../table/DockResizeHandle';
import { ConfirmDialog } from '../layout/ConfirmDialog';
import { ActivityWarningsDialog } from './ActivityWarningsDialog';
import { ActivitySaveConfirmDialog } from './ActivitySaveConfirmDialog';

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

interface InlineNumberCellProps {
  rawInputValue: number;
  displayText: string;
  title?: string;
  disabled?: boolean;
  highlight?: 'overridden' | EntryChangeRag;
  hasIndicator?: boolean;
  onCommit: (nextVal: number) => void;
  onRevert?: () => void;
}

const InlineNumberCell: React.FC<InlineNumberCellProps> = ({
  rawInputValue,
  displayText,
  title,
  disabled = false,
  highlight = 'none',
  hasIndicator = false,
  onCommit,
  onRevert,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(Number(rawInputValue.toFixed(4))));

  useEffect(() => {
    if (!focused) {
      setDraft(String(Number(rawInputValue.toFixed(4))));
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
    const disabledCls =
      highlight === 'red'
        ? 'bg-status-red-bg border border-status-red text-status-red font-semibold'
        : highlight === 'amber'
          ? 'bg-status-amber-bg border border-status-amber text-status-amber font-semibold'
          : 'text-text-secondary';
    return (
      <span
        title={title}
        className={`flex items-center justify-end gap-1 px-1.5 py-1 rounded text-xs tabular-nums text-right select-none ${disabledCls}`}
      >
        {ragCue}
        <span>{displayText}</span>
      </span>
    );
  }

  const commit = () => {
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

  const bgCls =
    highlight === 'red'
      ? 'bg-status-red-bg border-status-red text-status-red font-semibold'
      : highlight === 'amber'
        ? 'bg-status-amber-bg border-status-amber text-status-amber font-semibold'
        : highlight === 'overridden'
          ? 'bg-primary-50 border-primary-500 text-primary-900 font-semibold'
          : 'bg-surface border-border text-text-primary';

  if (!focused) {
    return (
      <div
        role="textbox"
        tabIndex={0}
        title={title}
        onFocus={() => {
          setDraft(String(Number(rawInputValue.toFixed(4))));
          setFocused(true);
        }}
        onClick={() => {
          setDraft(String(Number(rawInputValue.toFixed(4))));
          setFocused(true);
        }}
        className={`relative w-full min-w-[76px] h-8 px-1.5 flex items-center justify-end gap-1 text-xs text-right tabular-nums rounded border cursor-text hover:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 ${bgCls}`}
      >
        {ragCue}
        <span>{displayText}</span>
        {hasIndicator && (
          <span className="absolute top-0.5 left-0.5 w-1.5 h-1.5 rounded-full bg-primary-600 pointer-events-none" />
        )}
      </div>
    );
  }

  return (
    <input
      type="number"
      step="any"
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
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
          setDraft(String(Number(rawInputValue.toFixed(4))));
          setFocused(false);
        }
      }}
      className="w-full min-w-[68px] h-8 px-1.5 text-xs text-right tabular-nums rounded border border-primary-600 bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500/30"
    />
  );
};

interface ActivityEntryTableProps {
  hierarchyNodes?: HierarchyNode[];
  onHeightChange?: (height: number) => void;
}

const MIN_DOCK_HEIGHT = 110;
const COLLAPSED_DOCK_HEIGHT = 48;

function getMaxAutoHeight(): number {
  if (typeof window === 'undefined') return 450;
  return Math.max(MIN_DOCK_HEIGHT, Math.floor(window.innerHeight * 0.5));
}

function getMaxDragHeight(): number {
  if (typeof window === 'undefined') return 640;
  return Math.max(MIN_DOCK_HEIGHT, Math.floor(window.innerHeight * 0.8));
}

export const ActivityEntryTable: React.FC<ActivityEntryTableProps> = ({
  hierarchyNodes = [],
  onHeightChange,
}) => {
  const {
    productLevel,
    measure,
    timeGrain,
    activityMode,
    activityDraft,
    updateActivityDraft,
    resetActivity,
    setActivityPreviewFuLines,
    setActivityPreviewFuDeltas,
  } = useViewStore();
  const { addToast } = useUiStore();
  const { drivers, previewActivity, isPreviewing, createActivity, isCreating, updateActivity, isUpdating, convertAssumption } =
    useActivities();

  const [viewMode, setViewMode] = useState<'edit' | 'delta'>('edit');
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
  const sectionRef = useRef<HTMLElement | null>(null);
  const reqSeqRef = useRef(0);
  const initialDraftSnapshotRef = useRef<string | null>(null);
  const draftSessionKeyRef = useRef<string | null>(null);

  const isSaving = isCreating || isUpdating;
  const isOpen = activityMode === 'edit' && Boolean(activityDraft?.scope);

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
    if (isOpen && activityDraft?.scope) {
      const sessionKey = `${activityDraft.editingActivityId ?? 'new'}::${activityDraft.name}::${JSON.stringify(activityDraft.scope)}`;
      if (draftSessionKeyRef.current !== sessionKey) {
        draftSessionKeyRef.current = sessionKey;
        initialDraftSnapshotRef.current = JSON.stringify({
          uplift: activityDraft.uplift,
          overrides: activityDraft.overrides,
        });
        setIsCollapsed(false);
        setManualHeight(null);
      }
    } else {
      draftSessionKeyRef.current = null;
      initialDraftSnapshotRef.current = null;
      setIsSaveConfirmOpen(false);
      setIsDiscardOpen(false);
    }
  }, [isOpen, activityDraft]);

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
    if (!isOpen || !activityDraft || initialDraftSnapshotRef.current === null) return false;
    const current = JSON.stringify({
      uplift: activityDraft.uplift,
      overrides: activityDraft.overrides,
    });
    return current !== initialDraftSnapshotRef.current;
  }, [isOpen, activityDraft]);

  const handleConfirmDiscard = useCallback(() => {
    setIsDiscardOpen(false);
    setSaveError(null);
    resetActivity();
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

  const scope = activityDraft?.scope ?? null;
  const entryLevel: ProductLevelNum =
    activityDraft?.inputLevel || scope?.productLevel || 3;
  const effectiveGrain = scope?.timeGrain || timeGrain;
  const pluralPeriods = periodPluralLabel(effectiveGrain);
  const inputMode = activityDraft?.uplift.mode || 'pct';
  const sameInAllPeriods = activityDraft?.uplift.sameInAllPeriods ?? true;

  const runPreview = useCallback(
    async (
      draftOverride?: typeof activityDraft,
      autoBalance?: boolean | { nodeId?: string; apg?: string; period?: string }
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
          measure,
          editingActivityId: target.editingActivityId,
          autoBalance,
        });
        if (seq === reqSeqRef.current) {
          setPreviewData(res);
          setActivityPreviewFuLines(res.fuLines || []);
          setActivityPreviewFuDeltas(res.fuDeltas || []);
        }
        return res;
      } catch (err: any) {
        if (seq === reqSeqRef.current) {
          setPreviewError(err?.message || labels.activity.toasts.previewError);
        }
        return null;
      }
    },
    [activityDraft, measure, previewActivity]
  );

  useEffect(() => {
    if (!isOpen) {
      setPreviewData(null);
      setPreviewError(null);
      setActivityPreviewFuLines([]);
      setActivityPreviewFuDeltas([]);
      return;
    }
    const timer = setTimeout(() => {
      void runPreview();
    }, 80);
    return () => clearTimeout(timer);
  }, [
    isOpen,
    activityDraft?.scope,
    activityDraft?.inputLevel,
    activityDraft?.uplift,
    activityDraft?.overrides,
    measure,
    runPreview,
  ]);

  const rows: ActivityEntryTableRow[] = useMemo(() => {
    return previewData?.rowsByLevel?.[productLevel] || [];
  }, [previewData, productLevel]);

  const entryRows: ActivityEntryTableRow[] = useMemo(() => {
    return previewData?.rowsByLevel?.[entryLevel] || [];
  }, [previewData, entryLevel]);

  const periods = useMemo(() => previewData?.periods || [], [previewData]);

  const { totalPctChange, totalRag } = useMemo(() => {
    let baseSum = 0;
    let deltaSum = 0;
    for (const r of rows) {
      for (const p of periods) {
        baseSum += r.baseByPeriod[p] || 0;
        deltaSum += r.deltaByPeriod[p] || 0;
      }
    }
    const pct = baseSum !== 0 && deltaSum !== 0 ? (deltaSum / baseSum) * 100 : null;
    return {
      totalPctChange: pct,
      totalRag: deltaSum !== 0 ? getEntryChangeRag(pct) : ('none' as EntryChangeRag),
    };
  }, [rows, periods]);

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
      previewData?.reconciliation || {
        hasMismatch: false,
        mismatchCount: 0,
        mismatchedCells: [],
      },
    [previewData]
  );

  const activeLevels = useMemo(
    () => LEVELS.filter((l) => l.id <= productLevel),
    [productLevel]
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
      if (lvl.id === productLevel) return false;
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
  }, [rows, activeLevels, productLevel, showAllCols]);

  if (!isOpen || !activityDraft || !scope) return null;

  const isReadOnlyLevel = productLevel < entryLevel;
  const isEntryLevel = productLevel === entryLevel;
  const isOverrideLevel = productLevel > entryLevel;

  const ensureByRow = (): Record<string, ActivityRowEntry> => {
    const existing = { ...(activityDraft.uplift.byRow || {}) };
    for (const er of entryRows) {
      if (!existing[er.rowKey]) {
        const legacyVal = activityDraft.uplift.byPeriod?.[periods[0]] ?? 0;
        const perPeriod: Record<string, number> = {};
        for (const p of periods) {
          perPeriod[p] = activityDraft.uplift.byPeriod?.[p] ?? 0;
        }
        existing[er.rowKey] = {
          nodeId: er.nodeId,
          apg: er.apg,
          sameInAllPeriods,
          uniformValue: legacyVal,
          byPeriod: perPeriod,
        };
      }
    }
    return existing;
  };

  const handleToggleInputMode = (nextMode: 'pct' | 'abs') => {
    if (nextMode === inputMode) return;
    const nextByRow = ensureByRow();
    for (const er of entryRows) {
      const cur = nextByRow[er.rowKey];
      const avgBase =
        periods.length > 0
          ? periods.reduce((s, p) => s + (er.baseByPeriod[p] || 0), 0) / periods.length
          : 0;
      const convertVal = (val: number, base: number) => {
        if (inputMode === 'pct' && nextMode === 'abs') {
          return base * (val / 100);
        }
        return base !== 0 ? (val / base) * 100 : 0;
      };
      const convertedPeriods: Record<string, number> = {};
      for (const p of periods) {
        convertedPeriods[p] = convertVal(cur.byPeriod[p] ?? 0, er.baseByPeriod[p] || 0);
      }
      nextByRow[er.rowKey] = {
        ...cur,
        uniformValue: convertVal(cur.uniformValue ?? 0, avgBase),
        byPeriod: convertedPeriods,
      };
    }
    updateActivityDraft({
      uplift: {
        ...activityDraft.uplift,
        mode: nextMode,
        byRow: nextByRow,
      },
    });
  };

  const handleToggleSameInAll = (checked: boolean) => {
    const nextByRow = ensureByRow();
    for (const er of entryRows) {
      const cur = nextByRow[er.rowKey];
      if (!checked) {
        // Expand uniformValue into all periods if not customized
        const u = cur.uniformValue ?? 0;
        const filled: Record<string, number> = {};
        for (const p of periods) {
          filled[p] = cur.sameInAllPeriods !== false ? u : (cur.byPeriod[p] ?? u);
        }
        nextByRow[er.rowKey] = {
          ...cur,
          sameInAllPeriods: false,
          byPeriod: filled,
        };
      } else {
        const firstVal = periods.length > 0 ? (cur.byPeriod[periods[0]] ?? cur.uniformValue ?? 0) : (cur.uniformValue ?? 0);
        const filled: Record<string, number> = {};
        for (const p of periods) filled[p] = firstVal;
        nextByRow[er.rowKey] = {
          ...cur,
          sameInAllPeriods: true,
          uniformValue: firstVal,
          byPeriod: filled,
        };
      }
    }
    updateActivityDraft({
      uplift: {
        ...activityDraft.uplift,
        sameInAllPeriods: checked,
        byRow: nextByRow,
      },
    });
  };

  const handleEntryRowUniformChange = (row: ActivityEntryTableRow, rawVal: number) => {
    const nextByRow = ensureByRow();
    const avgBase =
      periods.length > 0
        ? periods.reduce((s, p) => s + (row.baseByPeriod[p] || 0), 0) / periods.length
        : 0;
    let storedVal = rawVal;
    if (viewMode === 'edit') {
      const deltaAbs = rawVal - avgBase;
      storedVal = inputMode === 'pct' ? (avgBase !== 0 ? (deltaAbs / avgBase) * 100 : 0) : deltaAbs;
    }
    const filled: Record<string, number> = {};
    for (const p of periods) filled[p] = storedVal;
    nextByRow[row.rowKey] = {
      nodeId: row.nodeId,
      apg: row.apg,
      sameInAllPeriods: true,
      uniformValue: storedVal,
      byPeriod: filled,
    };
    updateActivityDraft({
      uplift: {
        ...activityDraft.uplift,
        sameInAllPeriods: true,
        byRow: nextByRow,
      },
    });
  };

  const handleEntryCellChange = (row: ActivityEntryTableRow, period: string, rawVal: number) => {
    const nextByRow = ensureByRow();
    const cur = nextByRow[row.rowKey] || {
      nodeId: row.nodeId,
      apg: row.apg,
      sameInAllPeriods: false,
      byPeriod: {},
    };
    const base = row.baseByPeriod[period] || 0;
    let storedVal = rawVal;
    if (viewMode === 'edit') {
      const deltaAbs = rawVal - base;
      storedVal = inputMode === 'pct' ? (base !== 0 ? (deltaAbs / base) * 100 : 0) : deltaAbs;
    }
    nextByRow[row.rowKey] = {
      ...cur,
      sameInAllPeriods: false,
      byPeriod: {
        ...cur.byPeriod,
        [period]: storedVal,
      },
    };
    updateActivityDraft({
      uplift: {
        ...activityDraft.uplift,
        sameInAllPeriods: false,
        byRow: nextByRow,
      },
    });
  };

  const handleOverrideUniformChange = (row: ActivityEntryTableRow, rawVal: number) => {
    const avgBase =
      periods.length > 0
        ? periods.reduce((s, p) => s + (row.baseByPeriod[p] || 0), 0) / periods.length
        : 0;
    const uniformDelta =
      viewMode === 'edit'
        ? rawVal - avgBase
        : inputMode === 'pct'
          ? avgBase * (rawVal / 100)
          : rawVal;

    const nextOverrides: ActivityOverride[] = activityDraft.overrides.filter(
      (o) => !(o.level === productLevel && o.nodeId === row.nodeId && o.apg === row.apg)
    );
    for (const p of periods) {
      const pBase = row.baseByPeriod[p] || 0;
      const pDelta =
        viewMode === 'delta' && inputMode === 'pct' ? pBase * (rawVal / 100) : uniformDelta;
      nextOverrides.push({
        level: productLevel,
        nodeId: row.nodeId,
        apg: row.apg,
        period: p,
        value: pDelta,
      });
    }
    updateActivityDraft({ overrides: nextOverrides });
  };

  const handleOverrideCellChange = (row: ActivityEntryTableRow, period: string, rawVal: number) => {
    const base = row.baseByPeriod[period] || 0;
    const deltaVal =
      viewMode === 'edit'
        ? rawVal - base
        : inputMode === 'pct'
          ? base * (rawVal / 100)
          : rawVal;

    const nextOverrides = activityDraft.overrides.filter(
      (o) =>
        !(
          o.level === productLevel &&
          o.nodeId === row.nodeId &&
          (!o.apg || o.apg === row.apg) &&
          o.period === period
        )
    );
    nextOverrides.push({
      level: productLevel,
      nodeId: row.nodeId,
      apg: row.apg,
      period,
      value: deltaVal,
    });
    updateActivityDraft({ overrides: nextOverrides });
  };

  const handleRevertOverrideCell = (row: ActivityEntryTableRow, period: string) => {
    const nextOverrides = activityDraft.overrides.filter(
      (o) =>
        !(
          o.level === productLevel &&
          o.nodeId === row.nodeId &&
          (!o.apg || o.apg === row.apg) &&
          o.period === period
        )
    );
    updateActivityDraft({ overrides: nextOverrides });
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
    const payload = {
      kind: activityDraft.kind,
      name: activityDraft.name,
      driverIds: activityDraft.driverIds,
      notes: activityDraft.notes,
      scope: activityDraft.scope,
      inputLevel: entryLevel,
      uplift: activityDraft.uplift,
      overrides: activityDraft.overrides,
      measure,
      acknowledgeWarnings,
      note: '',
      ...(activityDraft.likelihood !== undefined ? { likelihood: activityDraft.likelihood } : {}),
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
      resetActivity();
    } catch (err: any) {
      setIsSaveConfirmOpen(false);
      const data = err?.data;
      if (data?.requiresAcknowledgement && Array.isArray(data.warnings) && data.warnings.length > 0) {
        setPendingWarnings(data.warnings);
        setIsWarningsOpen(true);
      } else {
        setSaveError(err?.message || labels.activity.toasts.createError);
      }
    }
  };

  const formatNum = (val: number, withSign = false) =>
    formatScaledNumber(val, tableScale, { isNeutral: !withSign, withSign });

  const formatDeltaDisplay = (row: ActivityEntryTableRow, period: string, storedPct?: number) => {
    const delta = row.deltaByPeriod[period] ?? 0;
    if (inputMode === 'pct') {
      const base = row.baseByPeriod[period] || 0;
      const pct = storedPct !== undefined ? storedPct : base !== 0 ? (delta / base) * 100 : 0;
      const sign = pct > 0 ? '+' : '';
      return `${sign}${pct.toFixed(1)}%`;
    }
    return formatNum(delta, true);
  };

  const scaleInputForCell = (rawVal: number, isPctValue: boolean) =>
    isPctValue ? rawVal : rawVal / tableScale.divisor;

  const unscaleInputFromCell = (inputVal: number, isPctValue: boolean) =>
    isPctValue ? inputVal : inputVal * tableScale.divisor;

  const HeaderIcon = activityDraft.kind === 'adjustment' ? Sliders : Megaphone;
  const primaryDriverId = activityDraft.driverIds?.[0];
  const driverLabel =
    drivers.find((d) => d.id === primaryDriverId)?.label ||
    (primaryDriverId ? primaryDriverId.replace(/_/g, ' ') : '');
  const DriverIcon = getDriverIcon(primaryDriverId);
  const hardError = previewData?.errors?.[0]?.message || previewError || saveError;
  const saveBlocked =
    isSaving ||
    isBalancing ||
    Boolean(previewData?.errors?.length) ||
    rows.length === 0;
  const currentDockHeight = manualHeight ?? measuredHeight;

  return (
    <section
      ref={sectionRef}
      aria-label="Adjustment and assumption (R/O) entry table"
      style={
        isCollapsed
          ? undefined
          : manualHeight !== null
            ? { height: `${manualHeight}px` }
            : { maxHeight: `${maxAutoHeight}px` }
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

      {/* Panel header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-primary-50 border-b border-border shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <HeaderIcon className="w-4 h-4 text-primary-700 shrink-0" />
          <span
            className="inline-flex items-center gap-1 min-w-0 max-w-[15.75rem]"
            title={activityDraft.name}
          >
            <span className="text-xs font-semibold text-primary-900 truncate">
              {activityDraft.name}
            </span>
            <Pencil className="w-3 h-3 text-text-secondary shrink-0" />
          </span>
          {driverLabel && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface text-text-primary border border-border whitespace-nowrap">
              <DriverIcon className="w-3 h-3 text-primary-700 shrink-0" />
              <span>{driverLabel}</span>
            </span>
          )}
          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface text-text-secondary border border-border whitespace-nowrap">
            {labels.table.scaleChip.format(measure, tableScale.key)}
          </span>
          {rows.length > 0 && (
            <span
              title={formatEntryRagTooltip(totalPctChange)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap tabular-nums shrink-0 ${
                totalRag === 'red'
                  ? 'bg-status-red-bg text-status-red border-status-red'
                  : totalRag === 'amber'
                    ? 'bg-status-amber-bg text-status-amber border-status-amber'
                    : 'bg-surface text-text-secondary border-border font-medium'
              }`}
            >
              {totalRag === 'red' && <AlertOctagon className="w-3 h-3 shrink-0" aria-hidden="true" />}
              {totalRag === 'amber' && <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>
                Total:{' '}
                {totalPctChange === null
                  ? '0.0%'
                  : `${totalPctChange > 0 ? '+' : ''}${totalPctChange.toFixed(1)}%`}
                {totalRag === 'red' ? ' · Red' : totalRag === 'amber' ? ' · Amber' : ''}
              </span>
            </span>
          )}
          {isOverrideLevel && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium border bg-amber-50 text-amber-900 border-amber-300 whitespace-nowrap">
              Override: {LEVEL_MAP[productLevel]?.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {/* Edit (resulting numbers) vs Delta (change) */}
          <div
            role="group"
            aria-label="Display and edit mode"
            className="inline-flex rounded-card border border-border overflow-hidden bg-surface"
          >
            {(['edit', 'delta'] as const).map((vm) => (
              <button
                key={vm}
                type="button"
                onClick={() => setViewMode(vm)}
                className={`px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === vm
                    ? 'bg-primary-700 text-white'
                    : 'text-text-secondary hover:bg-bg-subtle'
                }`}
              >
                {vm === 'edit' ? labels.activity.editBar.editMode : labels.activity.editBar.deltaView}
              </button>
            ))}
          </div>

          {/* % vs Abs */}
          <div
            role="group"
            aria-label="Input unit"
            className="inline-flex rounded-card border border-border overflow-hidden bg-surface"
          >
            {(['pct', 'abs'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleToggleInputMode(m)}
                className={`px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  inputMode === m
                    ? 'bg-primary-700 text-white'
                    : 'text-text-secondary hover:bg-bg-subtle'
                }`}
              >
                {m === 'pct' ? labels.activity.editBar.modePct : labels.activity.editBar.modeAbs}
              </button>
            ))}
          </div>

          {/* Same value in all {periods} */}
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={sameInAllPeriods}
              onChange={(e) => handleToggleSameInAll(e.target.checked)}
              className="rounded border-border text-primary-700 focus:ring-primary-500"
            />
            <span>{labels.activity.editBar.sameInAll(pluralPeriods)}</span>
          </label>

          {isPreviewing && (
            <span className="text-[11px] text-text-secondary italic">
              {labels.activity.editBar.previewing}
            </span>
          )}

          {!isReadOnlyLevel && reconciliation.hasMismatch && (
            <button
              type="button"
              onClick={() => handleAutoBalance()}
              disabled={isBalancing}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-card bg-status-amber-bg text-status-amber border border-status-amber hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{labels.activity.editBar.autoBalance}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRequestClose}
            disabled={isSaving}
            className="px-3 py-1 text-xs font-medium text-text-secondary bg-surface border border-border rounded-card hover:bg-bg-subtle disabled:opacity-50 cursor-pointer"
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

      {!isCollapsed && (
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

          {/* Entry matrix table */}
          <div className="flex-1 min-h-0 overflow-auto p-4">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-primary-700 text-white text-[11px] font-semibold">
                <tr>
                  {visibleLevels.map((lvl, idx) => (
                    <th
                      key={lvl.id}
                      style={{ left: `${idx * 130}px` }}
                      className="sticky z-30 bg-primary-700 py-2 px-3 w-[130px] min-w-[130px] whitespace-nowrap border-r border-primary-900/40"
                    >
                      {lvl.label}
                    </th>
                  ))}
                  {showApg && (
                    <th
                      style={{ left: `${visibleLevels.length * 130}px` }}
                      className="sticky z-30 bg-primary-700 py-2 px-3 w-[110px] min-w-[110px] whitespace-nowrap border-r border-primary-900/40"
                    >
                      APG
                    </th>
                  )}
                  {sameInAllPeriods && !isReadOnlyLevel && (
                    <th className="py-2 px-3 text-right whitespace-nowrap bg-primary-900 border-r border-primary-900/40">
                      All {pluralPeriods}
                    </th>
                  )}
                  {rows.length > 0 && (
                    <th className="py-2 px-3 text-right whitespace-nowrap border-r border-primary-900/40">
                      {labels.activity.editBar.diffCol}
                    </th>
                  )}
                  {periods.map((p) => (
                    <th key={p} className="py-2 px-2.5 text-right whitespace-nowrap min-w-[84px]">
                      {p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={visibleLevels.length + (showApg ? 1 : 0) + periods.length + 2}
                      className="py-6 text-center text-xs text-text-secondary"
                    >
                      {isPreviewing ? labels.activity.editBar.previewing : labels.generic.noData}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const draftRow = activityDraft.uplift.byRow?.[row.rowKey];
                    const avgBase =
                      periods.length > 0
                        ? periods.reduce((s, p) => s + (row.baseByPeriod[p] || 0), 0) / periods.length
                        : 0;
                    const avgDelta =
                      periods.length > 0
                        ? periods.reduce((s, p) => s + (row.deltaByPeriod[p] || 0), 0) / periods.length
                        : 0;
                    const avgResult = avgBase + avgDelta;

                    const totalBase = periods.reduce((s, p) => s + (row.baseByPeriod[p] || 0), 0);
                    const totalDelta = periods.reduce((s, p) => s + (row.deltaByPeriod[p] || 0), 0);
                    const totalEnteredDelta = periods.reduce(
                      (s, p) => s + (row.enteredDeltaByPeriod[p] ?? row.deltaByPeriod[p] ?? 0),
                      0
                    );
                    const rowPctChange =
                      totalBase !== 0 && totalDelta !== 0 ? (totalDelta / totalBase) * 100 : null;
                    const rowRag: EntryChangeRag =
                      totalDelta !== 0 ? getEntryChangeRag(rowPctChange) : 'none';
                    const fullRowName = [
                      row.category,
                      row.sop,
                      row.brand,
                      row.forecastGroup,
                      row.forecastUnit,
                    ]
                      .slice(0, productLevel)
                      .filter(Boolean)
                      .join(' › ');
                    const fullRowTooltip = showApg ? `${fullRowName} (${row.apg})` : fullRowName;
                    const wasVal = viewMode === 'edit' ? totalBase + totalEnteredDelta : totalEnteredDelta;
                    const nowVal = viewMode === 'edit' ? totalBase + totalDelta : totalDelta;

                    const uniformStoredPct = draftRow?.uniformValue ?? 0;
                    const uniformRawVal =
                      viewMode === 'edit'
                        ? avgResult
                        : isEntryLevel
                          ? inputMode === 'pct'
                            ? uniformStoredPct
                            : (draftRow?.uniformValue ?? avgDelta)
                          : inputMode === 'pct'
                            ? avgBase !== 0
                              ? (avgDelta / avgBase) * 100
                              : 0
                            : avgDelta;

                    const isUniformPct = viewMode === 'delta' && inputMode === 'pct';
                    const uniformDisplay =
                      viewMode === 'edit'
                        ? formatNum(avgResult)
                        : inputMode === 'pct'
                          ? `${uniformRawVal > 0 ? '+' : ''}${uniformRawVal.toFixed(1)}%`
                          : formatNum(uniformRawVal, true);

                    return (
                      <tr key={row.rowKey} className="h-10 group hover:bg-[#F7F7FD] transition-colors">
                        {visibleLevels.map((lvl, idx) => {
                          const isLastLevel = idx === visibleLevels.length - 1;
                          return (
                            <td
                              key={lvl.id}
                              style={{ left: `${idx * 130}px` }}
                              title={fullRowTooltip}
                              className="sticky z-10 bg-surface group-hover:bg-[#F7F7FD] py-1.5 px-3 w-[130px] min-w-[130px] font-medium text-text-primary whitespace-nowrap border-r border-border truncate max-w-[160px]"
                            >
                              <div className="truncate">{getRowLevelValue(row, lvl.id)}</div>
                              {isLastLevel && row.hasMismatch && (
                                <div
                                  className="text-[10px] font-normal text-status-amber truncate"
                                  title={labels.activity.editBar.diffFromParent}
                                >
                                  {labels.activity.editBar.wasNow(
                                    formatNum(wasVal, viewMode === 'delta'),
                                    formatNum(nowVal, viewMode === 'delta')
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        })}
                        {showApg && (
                          <td
                            style={{ left: `${visibleLevels.length * 130}px` }}
                            title={fullRowTooltip}
                            className="sticky z-10 bg-surface group-hover:bg-[#F7F7FD] py-1.5 px-3 w-[110px] min-w-[110px] text-text-secondary whitespace-nowrap border-r border-border"
                          >
                            {row.apg}
                          </td>
                        )}

                        {sameInAllPeriods && !isReadOnlyLevel && (() => {
                          const uniformPctChange =
                            avgDelta !== 0 && avgBase !== 0 ? (avgDelta / avgBase) * 100 : null;
                          const uniformRag =
                            avgDelta !== 0 ? getEntryChangeRag(uniformPctChange) : 'none';
                          return (
                            <td className="py-1 px-2 bg-primary-50/40 border-r border-border text-right">
                              <InlineNumberCell
                                rawInputValue={scaleInputForCell(uniformRawVal, isUniformPct)}
                                displayText={uniformDisplay}
                                title={`Base avg: ${formatNum(avgBase)} | ${formatEntryRagTooltip(uniformPctChange)}`}
                                highlight={uniformRag}
                                onCommit={(val) => {
                                  const nextVal = unscaleInputFromCell(val, isUniformPct);
                                  return isEntryLevel
                                    ? handleEntryRowUniformChange(row, nextVal)
                                    : handleOverrideUniformChange(row, nextVal);
                                }}
                              />
                            </td>
                          );
                        })()}

                        <td className="py-1 px-2 text-right whitespace-nowrap border-r border-border">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <span
                              title={`${fullRowTooltip} | ${formatNum(totalDelta, true)}${
                                rowPctChange !== null
                                  ? ` (${rowPctChange > 0 ? '+' : ''}${rowPctChange.toFixed(1)}%)`
                                  : ''
                              }`}
                              className={`tabular-nums ${
                                totalDelta === 0
                                  ? 'text-text-secondary'
                                  : rowRag === 'red'
                                    ? 'px-1.5 py-0.5 rounded bg-status-red-bg text-status-red border border-status-red font-semibold'
                                    : rowRag === 'amber'
                                      ? 'px-1.5 py-0.5 rounded bg-status-amber-bg text-status-amber border border-status-amber font-semibold'
                                      : totalDelta > 0
                                        ? 'text-positive font-semibold'
                                        : 'text-negative font-semibold'
                              }`}
                            >
                              {totalDelta === 0 ? '0' : formatNum(totalDelta, true)}
                            </span>
                            {row.hasMismatch && !isReadOnlyLevel && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAutoBalance({ nodeId: row.nodeId, apg: row.apg })
                                }
                                disabled={isBalancing}
                                className="px-1.5 py-0.5 rounded bg-status-amber-bg text-status-amber border border-status-amber text-[10px] font-semibold hover:opacity-90 cursor-pointer"
                              >
                                {labels.activity.editBar.autoBalance}
                              </button>
                            )}
                          </div>
                        </td>

                        {periods.map((p) => {
                          const base = row.baseByPeriod[p] || 0;
                          const delta = row.deltaByPeriod[p] || 0;
                          const result = row.resultByPeriod[p] ?? base + delta;
                          const isOverridden = row.overriddenPeriods.includes(p);
                          const cellDisabled = isReadOnlyLevel || sameInAllPeriods;
                          const storedCellVal = draftRow
                            ? draftRow.sameInAllPeriods === false
                              ? (draftRow.byPeriod?.[p] ?? activityDraft.uplift.byPeriod?.[p] ?? 0)
                              : (draftRow.uniformValue ?? activityDraft.uplift.byPeriod?.[p] ?? 0)
                            : (activityDraft.uplift.byPeriod?.[p] ?? 0);

                          const rawCellInput =
                            viewMode === 'edit'
                              ? result
                              : isEntryLevel && !sameInAllPeriods
                                ? storedCellVal
                                : inputMode === 'pct'
                                  ? base !== 0
                                    ? (delta / base) * 100
                                    : 0
                                  : delta;

                          const isCellPct = viewMode === 'delta' && inputMode === 'pct';
                          const displayCell =
                            viewMode === 'edit'
                              ? formatNum(result)
                              : formatDeltaDisplay(
                                  row,
                                  p,
                                  isEntryLevel && inputMode === 'pct' ? storedCellVal : undefined
                                );

                          const cellPctChange =
                            delta !== 0 && base !== 0 ? (delta / base) * 100 : null;
                          const cellRag =
                            delta !== 0 ? getEntryChangeRag(cellPctChange) : 'none';
                          const highlight: 'overridden' | EntryChangeRag =
                            cellRag !== 'none'
                              ? cellRag
                              : isOverridden
                                ? 'overridden'
                                : 'none';

                          return (
                            <td key={p} className="py-1 px-1.5 text-right">
                              <div className="flex items-center gap-0.5 justify-end">
                                <InlineNumberCell
                                  rawInputValue={scaleInputForCell(rawCellInput, isCellPct)}
                                  displayText={displayCell}
                                  disabled={cellDisabled}
                                  highlight={highlight}
                                  hasIndicator={isOverridden}
                                  title={`Base: ${formatNum(base)} | Change: ${formatNum(delta, true)} | Result: ${formatNum(result)} | ${formatEntryRagTooltip(cellPctChange)}`}
                                  onCommit={(val) => {
                                    const nextVal = unscaleInputFromCell(val, isCellPct);
                                    return isEntryLevel
                                      ? handleEntryCellChange(row, p, nextVal)
                                      : handleOverrideCellChange(row, p, nextVal);
                                  }}
                                  onRevert={
                                    isOverrideLevel && isOverridden
                                      ? () => handleRevertOverrideCell(row, p)
                                      : undefined
                                  }
                                />
                                {isOverrideLevel && isOverridden && !sameInAllPeriods && (
                                  <button
                                    type="button"
                                    onClick={() => handleRevertOverrideCell(row, p)}
                                    title="Revert override"
                                    className="p-0.5 text-text-secondary hover:text-negative cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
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
        productLevel={productLevel}
        rows={rows}
        periods={periods}
        reconciliation={reconciliation}
        tableScale={tableScale}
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

