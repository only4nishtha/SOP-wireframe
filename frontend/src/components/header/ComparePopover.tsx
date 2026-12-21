import React, { useState, useRef, useEffect, useMemo } from 'react';
import { GitCompare, X, Check, ArrowLeftRight, Search, ChevronDown } from 'lucide-react';
import { useViewStore } from '../../store/viewStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useScenarios } from '../../hooks/useScenarios';
import { useSnapshots } from '../../hooks/useCycle';
import { labels } from '../../constants/labels';
import { Tooltip } from '../common/Tooltip';
import { getPreviousMrfSnapshot, getSnapshotById } from '@shared/snapshots';
import {
  BASELINE_COMPARE_TOKEN,
  SCENARIO_TOKEN_PREFIX,
  resolveCompareItemLabel,
} from '../../utils/compareUtils';

export type CompareTypeId = 'cycle' | 'scenario';

interface CompareTypeDef {
  id: CompareTypeId;
  label: string;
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
    token.startsWith(SCENARIO_TOKEN_PREFIX)
  ) {
    return 'scenario';
  }
  return 'cycle';
}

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
  const [itemOpen, setItemOpen] = useState(false);
  const [search, setSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const itemContainerRef = useRef<HTMLDivElement>(null);

  const typeOptions = optionsByType[selectedType] || [];
  const selectedOption = typeOptions.find((o) => o.value === selectedValue);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return typeOptions;
    return typeOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [typeOptions, search]);

  useEffect(() => {
    if (itemOpen) {
      setSearch('');
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [itemOpen]);

  useEffect(() => {
    if (!itemOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (itemContainerRef.current && !itemContainerRef.current.contains(e.target as Node)) {
        setItemOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [itemOpen]);

  const handleTypeSelect = (nextType: CompareTypeId) => {
    setItemOpen(false);
    onTypeChange(nextType);
  };

  const handleOptionPick = (opt: CompareOption) => {
    if (opt.value === disabledValue) return;
    onSelect(opt.value);
    setItemOpen(false);
  };

  return (
    <div className="flex flex-col min-w-0 border border-border rounded-md bg-surface">
      <div className="px-2.5 py-1.5 bg-bg-page border-b border-border flex items-center justify-between gap-2 rounded-t-md">
        <span className="text-xs font-semibold text-text-primary">{title}</span>
        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary-100 text-primary-700">
          {tag}
        </span>
      </div>

      <div className="p-2.5 space-y-2.5">
        {/* Type dropdown */}
        <div>
          <label className="block text-[11px] font-medium text-text-secondary mb-1">
            {l.typeLabel}
          </label>
          <select
            aria-label={`${title} ${l.typeLabel}`}
            value={selectedType}
            onChange={(e) => handleTypeSelect(e.target.value as CompareTypeId)}
            className="w-full px-2.5 py-1.5 text-xs bg-bg-page border border-border rounded text-text-primary focus:outline-none focus:border-primary-500 cursor-pointer"
          >
            {typeDefs.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        {/* Searchable Item dropdown */}
        <div ref={itemContainerRef}>
          <label className="block text-[11px] font-medium text-text-secondary mb-1">
            {l.itemLabel}
          </label>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={itemOpen}
            aria-label={`${title} ${l.itemLabel}`}
            onClick={() => setItemOpen((v) => !v)}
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
                <span className="text-text-secondary">{l.selectItemPlaceholder}</span>
              )}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-text-secondary shrink-0 transition-transform ${
                itemOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {itemOpen && (
            <div className="mt-1 border border-border rounded-md bg-surface shadow-md overflow-hidden">
              <div className="p-1.5 border-b border-border bg-bg-page">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-text-secondary absolute left-2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={l.searchItemPlaceholder}
                    aria-label={`${title} ${l.searchItemPlaceholder}`}
                    className="w-full pl-7 pr-2 py-1 text-xs bg-surface border border-border rounded text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-primary-500"
                  />
                </div>
              </div>

              <div
                role="listbox"
                aria-label={`${title} ${l.itemLabel}`}
                className="max-h-44 overflow-y-auto p-1 space-y-0.5"
              >
                {filteredOptions.length > 0 ? (
                  filteredOptions.map((opt) => {
                    const isSelected = selectedValue === opt.value;
                    const isDisabled = disabledValue === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        aria-disabled={isDisabled}
                        disabled={isDisabled}
                        onClick={() => handleOptionPick(opt)}
                        className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors flex items-center justify-between gap-2 ${
                          isDisabled
                            ? 'opacity-40 cursor-not-allowed text-text-secondary bg-bg-page'
                            : isSelected
                              ? 'bg-primary-50 text-primary-700 font-semibold border border-primary-200 cursor-pointer'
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
                    {l.noMatches}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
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
  const { activeScenario, isBaselineOnly } = useScenarioStore();
  const { scenarios } = useScenarios();
  const { data: snapshots = [] } = useSnapshots();

  const isActivityActive = activityMode !== 'none';
  const l = labels.header.compare;

  const typeDefs = useMemo<CompareTypeDef[]>(
    () => [
      { id: 'cycle', label: l.typeForecastCycle },
      { id: 'scenario', label: l.typeScenario },
    ],
    [l.typeForecastCycle, l.typeScenario]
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

  const scenarioOptions = useMemo<CompareOption[]>(() => {
    const items: CompareOption[] = [
      {
        value: BASELINE_COMPARE_TOKEN,
        label: l.baselineLabel,
        type: 'scenario',
      },
    ];
    for (const scen of scenarios) {
      items.push({
        value: `${SCENARIO_TOKEN_PREFIX}${scen.id}`,
        label: scen.name,
        badge: scen.status === 'committed' ? l.committedBadge : undefined,
        type: 'scenario',
      });
    }
    return items;
  }, [scenarios, l.baselineLabel, l.committedBadge]);

  const optionsByType = useMemo<Record<CompareTypeId, CompareOption[]>>(
    () => ({
      cycle: cycleOptions,
      scenario: scenarioOptions,
    }),
    [cycleOptions, scenarioOptions]
  );

  const [typeA, setTypeA] = useState<CompareTypeId>('cycle');
  const [typeB, setTypeB] = useState<CompareTypeId>('cycle');
  const [draftA, setDraftA] = useState<string>(viewedCycleToken);
  const [draftB, setDraftB] = useState<string>('');

  // Sync draft state whenever popover opens
  useEffect(() => {
    if (!compareOpen) return;
    const baseA = compare.on && compare.a ? compare.a : viewedCycleToken;
    const prevSnap = getPreviousMrfSnapshot(snapshotId);
    const defaultB =
      prevSnap?.id ||
      cycleOptions.find((c) => c.value !== baseA)?.value ||
      '';
    const baseB = compare.on && compare.b ? compare.b : defaultB;
    const resolvedB = baseB === baseA ? '' : baseB;

    setDraftA(baseA);
    setDraftB(resolvedB);
    setTypeA(inferCompareType(baseA));
    setTypeB(resolvedB ? inferCompareType(resolvedB) : 'cycle');
  }, [compareOpen, compare.on, compare.a, compare.b, viewedCycleToken, snapshotId, cycleOptions]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!compareOpen) return;
    function handleClickOutside(event: MouseEvent) {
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

  const canApply = Boolean(draftA && draftB && draftA !== draftB);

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
    const hasActiveNonCommitted =
      !isBaselineOnly && activeScenario && activeScenario.status !== 'committed';
    const nextA = hasActiveNonCommitted
      ? `${SCENARIO_TOKEN_PREFIX}${activeScenario.id}`
      : viewedCycleToken;
    applyDraftPair(nextA, BASELINE_COMPARE_TOKEN);
  };

  const handlePresetScenarioVsBaseline = () => {
    const nonCommitted =
      (!isBaselineOnly && activeScenario && activeScenario.status !== 'committed'
        ? activeScenario
        : scenarios.find((s) => s.status !== 'committed')) || scenarios[0];
    const nextA = nonCommitted
      ? `${SCENARIO_TOKEN_PREFIX}${nonCommitted.id}`
      : viewedCycleToken;
    applyDraftPair(nextA, BASELINE_COMPARE_TOKEN);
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
            <h2 className="text-sm font-bold text-text-primary">{l.title}</h2>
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
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
                className="px-2.5 py-1 rounded-full border border-border bg-bg-page hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 text-xs font-medium text-text-primary transition-colors cursor-pointer"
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
