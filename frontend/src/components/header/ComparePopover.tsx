import React, { useState, useRef, useEffect, useMemo, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { GitCompare, X, Check, ArrowLeftRight, Search, ChevronDown, Info } from 'lucide-react';
import { useViewStore } from '../../store/viewStore';
import { useScenarios } from '../../hooks/useScenarios';
import { useSnapshots } from '../../hooks/useCycle';
import { labels } from '../../constants/labels';
import { Tooltip } from '../common/Tooltip';
import { getPreviousMrfSnapshot, getSnapshotById } from '@shared/snapshots';
import {
  BASELINE_COMPARE_TOKEN,
  SYSTEM_FORECAST_COMPARE_TOKEN,
  SCENARIO_TOKEN_PREFIX,
  ACTUALS_TOKEN,
  ACTUALS_LY_TOKEN,
  ACTUALS_N1_TOKEN,
  ACTUALS_N2_TOKEN,
  ACTUALS_N3_TOKEN,
  FORECAST_N1_TOKEN,
  FORECAST_N2_TOKEN,
  FORECAST_N3_TOKEN,
  PLAN_TARGET_TOKEN,
  isActualsCompareToken,
  isForecastShiftedToken,
  isPlanTargetToken,
  resolveCompareItemLabel,
} from '../../utils/compareUtils';

export type CompareTypeId =
  | 'baseline'
  | 'cycle'
  | 'scenario'
  | 'actuals'
  | 'forecastShifted'
  | 'planTarget';

interface CompareTypeDef {
  id: CompareTypeId;
  label: string;
  badge?: string;
  disabled?: boolean;
}

interface CompareOption {
  value: string;
  label: string;
  badge?: string;
  type: CompareTypeId;
}

function inferCompareType(token: string): CompareTypeId {
  if (
    token === BASELINE_COMPARE_TOKEN ||
    token === SYSTEM_FORECAST_COMPARE_TOKEN
  ) {
    return 'baseline';
  }
  if (token.startsWith(SCENARIO_TOKEN_PREFIX)) {
    return 'scenario';
  }
  if (isActualsCompareToken(token)) {
    return 'actuals';
  }
  if (isForecastShiftedToken(token)) {
    return 'forecastShifted';
  }
  if (isPlanTargetToken(token)) {
    return 'planTarget';
  }
  return 'cycle';
}

interface CompareDropdownOption {
  value: string;
  label: string;
  badge?: string;
  disabled?: boolean;
}

interface CompareDropdownProps {
  label: string;
  ariaLabel: string;
  value: string;
  options: CompareDropdownOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  noMatchesLabel: string;
  onChange: (value: string) => void;
  searchableThreshold?: number;
}

const MENU_MAX_HEIGHT = 220;

const CompareDropdown: React.FC<CompareDropdownProps> = ({
  label,
  ariaLabel,
  value,
  options,
  placeholder,
  searchPlaceholder,
  noMatchesLabel,
  onChange,
  searchableThreshold = 6,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);

  const isSearchable = options.length > searchableThreshold;
  const selectedOption = options.find((o) => o.value === value);

  const filteredOptions = useMemo(() => {
    if (!isSearchable) return options;
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, search, isSearchable]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 4;
    const estHeight = Math.min(MENU_MAX_HEIGHT + (isSearchable ? 44 : 8), 264);
    const spaceBelow = window.innerHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const openUpward = spaceBelow < estHeight && spaceAbove > spaceBelow;

    setMenuStyle({
      position: 'fixed',
      left: rect.left,
      width: rect.width,
      zIndex: 100,
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + gap }
        : { top: rect.bottom + gap }),
    });
  }, [isSearchable]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, filteredOptions.length]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
    const timer = window.setTimeout(() => {
      if (isSearchable) {
        searchInputRef.current?.focus();
      } else {
        listboxRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, isSearchable, options, value]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onDocKeyDown, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onDocKeyDown, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  const moveActive = (delta: 1 | -1) => {
    if (filteredOptions.length === 0) return;
    let next = activeIndex;
    for (let i = 0; i < filteredOptions.length; i++) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[next].disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handlePick = (opt: CompareDropdownOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveActive(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveActive(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opt = filteredOptions[activeIndex];
      if (opt && !opt.disabled) handlePick(opt);
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
    }
  };

  return (
    <div>
      <label className="block text-[11px] font-medium text-text-secondary mb-1">
        {label}
      </label>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleTriggerKeyDown}
        className="w-full px-2.5 py-1.5 text-xs bg-bg-page border border-border rounded text-left text-text-primary hover:border-primary-300 focus:outline-none focus:border-primary-500 flex items-center justify-between gap-2 cursor-pointer"
      >
        <span className="min-w-0 flex-1 flex items-center gap-1.5 truncate">
          {selectedOption ? (
            <>
              <span className="truncate font-medium">{selectedOption.label}</span>
              {selectedOption.badge && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary-100 text-primary-700 shrink-0">
                  {selectedOption.badge}
                </span>
              )}
            </>
          ) : (
            <span className="text-text-secondary">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-text-secondary shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            data-compare-dropdown-menu="true"
            style={menuStyle}
            onKeyDown={handleMenuKeyDown}
            className="border border-border rounded-md bg-surface shadow-xl overflow-hidden"
          >
            {isSearchable && (
              <div className="p-1.5 border-b border-border bg-bg-page">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-text-secondary absolute left-2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setActiveIndex(0);
                    }}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder ? `${ariaLabel} ${searchPlaceholder}` : ariaLabel}
                    className="w-full pl-7 pr-2 py-1 text-xs bg-surface border border-border rounded text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-primary-500"
                  />
                </div>
              </div>
            )}

            <div
              ref={listboxRef}
              role="listbox"
              tabIndex={-1}
              aria-label={ariaLabel}
              className="max-h-52 overflow-y-auto p-1 space-y-0.5 focus:outline-none"
            >
              {filteredOptions.length > 0 ? (
                filteredOptions.map((opt, idx) => {
                  const isSelected = value === opt.value;
                  const isActive = idx === activeIndex && !opt.disabled;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={opt.disabled}
                      disabled={opt.disabled}
                      onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                      onClick={() => handlePick(opt)}
                      className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors flex items-center justify-between gap-2 ${
                        opt.disabled
                          ? 'opacity-40 cursor-not-allowed text-text-secondary bg-bg-page'
                          : isSelected
                            ? 'bg-primary-50 text-primary-700 font-semibold border border-primary-200 cursor-pointer'
                            : isActive
                              ? 'bg-bg-page text-text-primary cursor-pointer'
                              : 'text-text-primary hover:bg-bg-page cursor-pointer'
                      }`}
                    >
                      <span className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                        <span className="break-words">{opt.label}</span>
                        {opt.badge && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary-100 text-primary-700 shrink-0">
                            {opt.badge}
                          </span>
                        )}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-primary-700 shrink-0" />}
                    </button>
                  );
                })
              ) : (
                <div className="px-2 py-3 text-center text-xs text-text-secondary">
                  {noMatchesLabel}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface CompareColumnProps {
  title: string;
  tag: string;
  selectedType: CompareTypeId;
  selectedValue: string;
  disabledValue: string;
  typeDefs: CompareTypeDef[];
  optionsByType: Record<CompareTypeId, CompareOption[]>;
  onTypeChange: (type: CompareTypeId) => void;
  onSelect: (val: string) => void;
  l: typeof labels.header.compare;
}

const CompareColumn: React.FC<CompareColumnProps> = ({
  title,
  tag,
  selectedType,
  selectedValue,
  disabledValue,
  typeDefs,
  optionsByType,
  onTypeChange,
  onSelect,
  l,
}) => {
  const typeOptions = useMemo<CompareDropdownOption[]>(
    () => typeDefs.map((t) => ({ value: t.id, label: t.label, badge: t.badge, disabled: t.disabled })),
    [typeDefs]
  );

  const itemOptions = useMemo<CompareDropdownOption[]>(
    () =>
      (optionsByType[selectedType] || []).map((o) => ({
        value: o.value,
        label: o.label,
        badge: o.badge,
        disabled: disabledValue === o.value,
      })),
    [optionsByType, selectedType, disabledValue]
  );

  return (
    <div className="flex flex-col min-w-0 border border-border rounded-md bg-surface">
      <div className="px-2.5 py-1.5 bg-bg-page border-b border-border flex items-center justify-between gap-2 rounded-t-md">
        <span className="text-xs font-semibold text-text-primary">{title}</span>
        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary-100 text-primary-700">
          {tag}
        </span>
      </div>

      <div className="p-2.5 space-y-2.5">
        <CompareDropdown
          label={l.typeLabel}
          ariaLabel={`${title} ${l.typeLabel}`}
          value={selectedType}
          options={typeOptions}
          noMatchesLabel={l.noMatches}
          onChange={(val) => onTypeChange(val as CompareTypeId)}
        />

        <CompareDropdown
          label={l.itemLabel}
          ariaLabel={`${title} ${l.itemLabel}`}
          value={selectedValue}
          options={itemOptions}
          placeholder={l.selectItemPlaceholder}
          searchPlaceholder={l.searchItemPlaceholder}
          noMatchesLabel={l.noMatches}
          onChange={onSelect}
        />
      </div>
    </div>
  );
};

export const ComparePopover: React.FC = () => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const {
    compare,
    setCompare,
    compareOpen,
    setCompareOpen,
    activityMode,
    snapshotId,
  } = useViewStore();
  const { scenarios } = useScenarios();
  const { data: snapshots = [] } = useSnapshots();

  const isActivityActive = activityMode !== 'none';
  const l = labels.header.compare;

  const committedScenario = useMemo(
    () => scenarios.find((s) => s.status === 'committed'),
    [scenarios]
  );

  const uncommittedScenarios = useMemo(
    () => scenarios.filter((s) => s.status !== 'committed'),
    [scenarios]
  );

  const normalizeToken = useCallback(
    (token: string) => {
      if (
        committedScenario &&
        token === `${SCENARIO_TOKEN_PREFIX}${committedScenario.id}`
      ) {
        return BASELINE_COMPARE_TOKEN;
      }
      return token;
    },
    [committedScenario]
  );

  const typeDefs = useMemo<CompareTypeDef[]>(
    () => [
      { id: 'baseline', label: l.typeBaseline },
      { id: 'cycle', label: l.typeForecastCycle },
      {
        id: 'scenario',
        label:
          uncommittedScenarios.length > 0
            ? l.typeScenario
            : `${l.typeScenario} (${l.noOtherScenarios})`,
        disabled: uncommittedScenarios.length === 0,
      },
      { id: 'actuals', label: l.typeActuals },
      { id: 'forecastShifted', label: l.typeForecastShifted },
      { id: 'planTarget', label: l.typePlanTarget },
    ],
    [
      l.typeBaseline,
      l.typeForecastCycle,
      l.typeScenario,
      l.typeActuals,
      l.typeForecastShifted,
      l.typePlanTarget,
      l.noOtherScenarios,
      uncommittedScenarios.length,
    ]
  );

  const viewedCycleToken = useMemo(() => {
    const activeSnap = snapshotId ? getSnapshotById(snapshotId) : undefined;
    return activeSnap?.frozen ? activeSnap.id : l.defaultCycle;
  }, [snapshotId, l.defaultCycle]);

  const cycleOptions = useMemo<CompareOption[]>(() => {
    const live = snapshots.find((s) => !s.frozen);
    const frozenSorted = snapshots
      .filter((s) => s.frozen)
      .slice()
      .sort((a, b) => b.snapshotMonth.localeCompare(a.snapshotMonth));

    return [
      {
        value: l.defaultCycle,
        label: live ? live.label : labels.snapshot.currentName,
        badge: l.currentBadge,
        type: 'cycle',
      },
      ...frozenSorted.map((s) => ({
        value: s.id,
        label: s.label,
        type: 'cycle' as const,
      })),
    ];
  }, [snapshots, l.defaultCycle, l.currentBadge]);

  const baselineOptions = useMemo<CompareOption[]>(() => {
    const items: CompareOption[] = [
      {
        value: BASELINE_COMPARE_TOKEN,
        label: committedScenario
          ? l.baselineWithCommittedLabel(committedScenario.name)
          : l.baselineLabel,
        type: 'baseline',
      },
    ];
    if (committedScenario) {
      items.push({
        value: SYSTEM_FORECAST_COMPARE_TOKEN,
        label: l.systemForecastLabel,
        type: 'baseline',
      });
    }
    return items;
  }, [committedScenario, l.baselineLabel, l.baselineWithCommittedLabel, l.systemForecastLabel]);

  const scenarioOptions = useMemo<CompareOption[]>(() => {
    return uncommittedScenarios.map((scen) => ({
      value: `${SCENARIO_TOKEN_PREFIX}${scen.id}`,
      label: scen.name,
      type: 'scenario',
    }));
  }, [uncommittedScenarios]);

  const actualsOptions = useMemo<CompareOption[]>(
    () => [
      { value: ACTUALS_TOKEN, label: l.actualsCurrent, type: 'actuals' },
      { value: ACTUALS_LY_TOKEN, label: l.actualsLastYear, type: 'actuals' },
      { value: ACTUALS_N1_TOKEN, label: l.actualsShift(1), type: 'actuals' },
      { value: ACTUALS_N2_TOKEN, label: l.actualsShift(2), type: 'actuals' },
      { value: ACTUALS_N3_TOKEN, label: l.actualsShift(3), type: 'actuals' },
    ],
    [l]
  );

  const forecastShiftedOptions = useMemo<CompareOption[]>(
    () => [
      { value: FORECAST_N1_TOKEN, label: l.forecastShift(1), type: 'forecastShifted' },
      { value: FORECAST_N2_TOKEN, label: l.forecastShift(2), type: 'forecastShifted' },
      { value: FORECAST_N3_TOKEN, label: l.forecastShift(3), type: 'forecastShifted' },
    ],
    [l]
  );

  const planTargetOptions = useMemo<CompareOption[]>(
    () => [
      { value: PLAN_TARGET_TOKEN, label: l.planTargetAop, type: 'planTarget' },
    ],
    [l]
  );

  const optionsByType = useMemo<Record<CompareTypeId, CompareOption[]>>(
    () => ({
      baseline: baselineOptions,
      cycle: cycleOptions,
      scenario: scenarioOptions,
      actuals: actualsOptions,
      forecastShifted: forecastShiftedOptions,
      planTarget: planTargetOptions,
    }),
    [
      baselineOptions,
      cycleOptions,
      scenarioOptions,
      actualsOptions,
      forecastShiftedOptions,
      planTargetOptions,
    ]
  );

  const [typeA, setTypeA] = useState<CompareTypeId>('cycle');
  const [typeB, setTypeB] = useState<CompareTypeId>('cycle');
  const [draftA, setDraftA] = useState<string>(viewedCycleToken);
  const [draftB, setDraftB] = useState<string>('');

  // Sync draft state whenever popover opens
  useEffect(() => {
    if (!compareOpen) return;
    const rawA = compare.on && compare.a ? compare.a : viewedCycleToken;
    const baseA = normalizeToken(rawA);
    const prevSnap = getPreviousMrfSnapshot(snapshotId);
    const defaultB =
      prevSnap?.id ||
      cycleOptions.find((c) => c.value !== baseA)?.value ||
      '';
    const rawB = compare.on && compare.b ? compare.b : defaultB;
    const baseB = normalizeToken(rawB);
    const resolvedB = baseB === baseA ? '' : baseB;

    setDraftA(baseA);
    setDraftB(resolvedB);
    setTypeA(inferCompareType(baseA));
    setTypeB(resolvedB ? inferCompareType(resolvedB) : 'cycle');
  }, [compareOpen, compare.on, compare.a, compare.b, viewedCycleToken, snapshotId, cycleOptions, normalizeToken]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!compareOpen) return;
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-compare-dropdown-menu="true"]')) return;
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setCompareOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setCompareOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [compareOpen, setCompareOpen]);

  const isCompareActive = compare.on && Boolean(compare.b);
  const fullTooltip = isCompareActive
    ? l.activeTooltip(
        resolveCompareItemLabel(compare.a || viewedCycleToken, snapshots, scenarios),
        resolveCompareItemLabel(compare.b, snapshots, scenarios)
      )
    : l.button;

  const disabledPairReason = useMemo(() => {
    if (!draftA || !draftB) return null;
    if (draftA === draftB) return l.impossibleSameSeries;
    if (draftA === ACTUALS_TOKEN && draftB === ACTUALS_TOKEN) return l.impossibleActualsPair;
    if (isPlanTargetToken(draftA) && isPlanTargetToken(draftB)) return l.impossiblePlanTargetPair;
    return null;
  }, [draftA, draftB, l.impossibleSameSeries, l.impossibleActualsPair, l.impossiblePlanTargetPair]);

  const canApply = Boolean(draftA && draftB && !disabledPairReason);

  const handleTypeAChange = (nextType: CompareTypeId) => {
    setTypeA(nextType);
    const list = optionsByType[nextType] || [];
    const first = list.find((o) => o.value !== draftB) || list[0];
    const nextA = first?.value || '';
    setDraftA(nextA);
    if (nextA && nextA === draftB) {
      setDraftB('');
    }
  };

  const handleTypeBChange = (nextType: CompareTypeId) => {
    setTypeB(nextType);
    const list = optionsByType[nextType] || [];
    const first = list.find((o) => o.value !== draftA);
    setDraftB(first?.value || '');
  };

  const handleSelectA = (val: string) => {
    setDraftA(val);
    if (val === draftB) {
      setDraftB('');
    }
  };

  const handleSwapDraft = () => {
    if (!draftA && !draftB) return;
    const nextA = draftB;
    const nextB = draftA;
    setDraftA(nextA);
    setDraftB(nextB);
    setTypeA(nextA ? inferCompareType(nextA) : typeB);
    setTypeB(nextB ? inferCompareType(nextB) : typeA);
  };

  const applyDraftPair = (nextA: string, nextB: string) => {
    const resolvedB = nextB === nextA ? '' : nextB;
    setDraftA(nextA);
    setDraftB(resolvedB);
    setTypeA(inferCompareType(nextA));
    setTypeB(resolvedB ? inferCompareType(resolvedB) : 'cycle');
  };

  const handlePresetPrevCycle = () => {
    const prev = getPreviousMrfSnapshot(snapshotId);
    const targetB = prev?.id || cycleOptions.find((c) => c.value !== viewedCycleToken)?.value || '';
    applyDraftPair(viewedCycleToken, targetB);
  };

  const handlePresetVsBaseline = () => {
    applyDraftPair(viewedCycleToken, BASELINE_COMPARE_TOKEN);
  };

  const handlePresetScenarioVsBaseline = () => {
    const firstUncommitted = uncommittedScenarios[0];
    if (!firstUncommitted) return;
    applyDraftPair(`${SCENARIO_TOKEN_PREFIX}${firstUncommitted.id}`, BASELINE_COMPARE_TOKEN);
  };

  const handleApply = () => {
    if (!canApply) return;
    setCompare({ on: true, a: draftA, b: draftB });
    setCompareOpen(false);
  };

  const handleClear = () => {
    setCompare({ on: false, a: '', b: '' });
    setCompareOpen(false);
  };

  return (
    <div className="relative flex items-center shrink-0" ref={popoverRef}>
      <Tooltip content={fullTooltip}>
        <button
          type="button"
          onClick={() => !isActivityActive && setCompareOpen(!compareOpen)}
          disabled={isActivityActive}
          aria-label={l.ariaLabel}
          aria-expanded={compareOpen}
          aria-pressed={isCompareActive}
          className={`h-8 min-[1500px]:h-9 px-2.5 min-[1500px]:px-3 flex items-center gap-1.5 rounded-full border transition-all shadow-sm cursor-pointer disabled:cursor-not-allowed ${
            isActivityActive
              ? 'opacity-40 bg-white/10 text-white border-white/20'
              : isCompareActive
                ? 'bg-warning-bg text-warning border-warning font-semibold hover:bg-warning-bg/90'
                : 'bg-white/15 text-white border-white/30 hover:bg-white/25 hover:border-white/50'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5 min-[1500px]:w-4 min-[1500px]:h-4 shrink-0" />
          <span className="text-xs whitespace-nowrap">
            {isCompareActive ? l.activeButton : l.button}
          </span>
        </button>
      </Tooltip>

      {compareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={l.title}
          className="fixed inset-0 z-50 bg-surface flex flex-col sm:inset-auto sm:absolute sm:top-full sm:mt-2 sm:right-0 sm:w-[560px] md:w-[620px] sm:max-w-[calc(100vw-2rem)] sm:rounded-lg sm:border sm:border-border sm:shadow-xl animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-text-primary">{l.title}</h2>
              <Tooltip content={l.shiftTooltip}>
                <button
                  type="button"
                  aria-label={l.shiftTooltip}
                  className="p-0.5 rounded-full text-text-secondary hover:text-text-primary transition-colors cursor-help"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
            <button
              type="button"
              onClick={() => setCompareOpen(false)}
              aria-label={l.close}
              className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-bg-page transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 sm:min-h-[210px]">
            {/* Quick presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-text-secondary mr-1">
                {l.presetsLabel}:
              </span>
              <button
                type="button"
                onClick={handlePresetPrevCycle}
                className="px-2.5 py-1 rounded-full border border-border bg-bg-page hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 text-xs font-medium text-text-primary transition-colors cursor-pointer"
              >
                {l.presetVsPrevCycle}
              </button>
              <button
                type="button"
                onClick={handlePresetVsBaseline}
                className="px-2.5 py-1 rounded-full border border-border bg-bg-page hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 text-xs font-medium text-text-primary transition-colors cursor-pointer"
              >
                {l.presetVsBaseline}
              </button>
              <button
                type="button"
                onClick={handlePresetScenarioVsBaseline}
                disabled={uncommittedScenarios.length === 0}
                className="px-2.5 py-1 rounded-full border border-border bg-bg-page hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 text-xs font-medium text-text-primary transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-bg-page disabled:hover:border-border disabled:hover:text-text-primary"
              >
                {l.presetScenarioVsBaseline}
              </button>
            </div>

            {/* Two columns + Swap */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-start">
              <CompareColumn
                title={l.baseColumn}
                tag={l.baseTag}
                selectedType={typeA}
                selectedValue={draftA}
                disabledValue=""
                typeDefs={typeDefs}
                optionsByType={optionsByType}
                onTypeChange={handleTypeAChange}
                onSelect={handleSelectA}
                l={l}
              />

              <div className="flex items-center justify-center sm:pt-12">
                <button
                  type="button"
                  onClick={handleSwapDraft}
                  disabled={!draftA && !draftB}
                  aria-label={l.swapAria}
                  title={l.swap}
                  className="p-2 rounded-full border border-border bg-bg-page text-text-secondary hover:text-primary-700 hover:border-primary-300 hover:bg-primary-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <CompareColumn
                title={l.compareWithColumn}
                tag={l.compareWithTag}
                selectedType={typeB}
                selectedValue={draftB}
                disabledValue={draftA}
                typeDefs={typeDefs}
                optionsByType={optionsByType}
                onTypeChange={handleTypeBChange}
                onSelect={setDraftB}
                l={l}
              />
            </div>
            {disabledPairReason && (
              <p className="text-[11px] font-medium text-warning bg-warning-bg/60 border border-warning/30 rounded px-2.5 py-1.5">
                {disabledPairReason}
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-3 border-t border-border bg-bg-page flex items-center justify-between gap-2 shrink-0 sm:rounded-b-lg">
            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-1.5 rounded-card text-xs font-medium text-negative hover:bg-negative/10 transition-colors cursor-pointer"
            >
              {l.clear}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="px-3 py-1.5 rounded-card border border-border bg-surface text-xs font-medium text-text-primary hover:bg-bg-page transition-colors cursor-pointer"
              >
                {l.cancel}
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={!canApply}
                className="px-3.5 py-1.5 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {l.apply}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
