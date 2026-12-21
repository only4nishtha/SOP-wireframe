import React, { useState, useRef, useEffect, useMemo } from 'react';
import { GitCompare, X, Check, ArrowLeftRight, Search } from 'lucide-react';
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

interface CompareOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  group: 'cycles' | 'scenarios';
}

interface CompareColumnProps {
  title: string;
  tag: string;
  selectedValue: string;
  disabledValue: string;
  search: string;
  onSearchChange: (val: string) => void;
  onSelect: (val: string) => void;
  cycles: CompareOption[];
  scenarios: CompareOption[];
  l: typeof labels.header.compare;
}

const CompareColumn: React.FC<CompareColumnProps> = ({
  title,
  tag,
  selectedValue,
  disabledValue,
  search,
  onSearchChange,
  onSelect,
  cycles,
  scenarios,
  l,
}) => {
  const q = search.trim().toLowerCase();
  const filteredCycles = useMemo(
    () =>
      q
        ? cycles.filter(
            (c) =>
              c.label.toLowerCase().includes(q) ||
              (c.sublabel && c.sublabel.toLowerCase().includes(q))
          )
        : cycles,
    [cycles, q]
  );
  const filteredScenarios = useMemo(
    () =>
      q
        ? scenarios.filter(
            (s) =>
              s.label.toLowerCase().includes(q) ||
              (s.badge && s.badge.toLowerCase().includes(q))
          )
        : scenarios,
    [scenarios, q]
  );

  const renderOption = (opt: CompareOption) => {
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
        onClick={() => !isDisabled && onSelect(opt.value)}
        className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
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
  };

  return (
    <div className="flex flex-col min-w-0 border border-border rounded-md bg-surface overflow-hidden">
      <div className="px-2.5 py-1.5 bg-bg-page border-b border-border flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-primary">{title}</span>
        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary-100 text-primary-700">
          {tag}
        </span>
      </div>

      <div className="p-2 border-b border-border">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-text-secondary absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={l.searchPlaceholder}
            aria-label={`${title} ${l.searchPlaceholder}`}
            className="w-full pl-7 pr-2 py-1.5 text-xs bg-bg-page border border-border rounded text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-primary-500"
          />
        </div>
      </div>

      <div
        role="listbox"
        aria-label={title}
        className="flex-1 max-h-56 sm:max-h-64 overflow-y-auto p-1.5 space-y-2"
      >
        {filteredCycles.length > 0 && (
          <div>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
              {l.forecastCyclesGroup}
            </div>
            <div className="space-y-0.5">{filteredCycles.map(renderOption)}</div>
          </div>
        )}

        {filteredScenarios.length > 0 && (
          <div>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
              {l.scenariosGroup}
            </div>
            <div className="space-y-0.5">{filteredScenarios.map(renderOption)}</div>
          </div>
        )}

        {filteredCycles.length === 0 && filteredScenarios.length === 0 && (
          <div className="px-2 py-4 text-center text-xs text-text-secondary">
            {l.noMatches}
          </div>
        )}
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

  const viewedCycleToken = useMemo(() => {
    const activeSnap = snapshotId ? getSnapshotById(snapshotId) : undefined;
    return activeSnap?.frozen ? activeSnap.id : l.defaultCycle;
  }, [snapshotId, l.defaultCycle]);

  const [draftA, setDraftA] = useState<string>(viewedCycleToken);
  const [draftB, setDraftB] = useState<string>('');
  const [searchA, setSearchA] = useState('');
  const [searchB, setSearchB] = useState('');

  // Sync draft state whenever popover opens
  useEffect(() => {
    if (!compareOpen) return;
    const baseA = compare.on && compare.a ? compare.a : viewedCycleToken;
    const baseB = compare.on && compare.b ? compare.b : '';
    setDraftA(baseA);
    setDraftB(baseB === baseA ? '' : baseB);
    setSearchA('');
    setSearchB('');
  }, [compareOpen, compare.on, compare.a, compare.b, viewedCycleToken]);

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
        group: 'cycles',
      },
      ...frozenSorted.map((s) => ({
        value: s.id,
        label: s.label,
        group: 'cycles' as const,
      })),
    ];
  }, [snapshots, l.defaultCycle, l.currentBadge]);

  const scenarioOptions = useMemo<CompareOption[]>(() => {
    const items: CompareOption[] = [
      {
        value: BASELINE_COMPARE_TOKEN,
        label: l.baselineLabel,
        group: 'scenarios',
      },
    ];
    for (const scen of scenarios) {
      items.push({
        value: `${SCENARIO_TOKEN_PREFIX}${scen.id}`,
        label: scen.name,
        badge: scen.status === 'committed' ? l.committedBadge : undefined,
        group: 'scenarios',
      });
    }
    return items;
  }, [scenarios, l.baselineLabel, l.committedBadge]);

  const isCompareActive = compare.on && Boolean(compare.b);
  const fullTooltip = isCompareActive
    ? l.activeTooltip(
        resolveCompareItemLabel(compare.a || viewedCycleToken, snapshots, scenarios),
        resolveCompareItemLabel(compare.b, snapshots, scenarios)
      )
    : l.button;

  const canApply = Boolean(draftA && draftB && draftA !== draftB);

  const handleSwapDraft = () => {
    if (!draftA && !draftB) return;
    const nextA = draftB;
    const nextB = draftA;
    setDraftA(nextA);
    setDraftB(nextB);
  };

  const handlePresetPrevCycle = () => {
    const prev = getPreviousMrfSnapshot(snapshotId);
    const targetB = prev?.id || cycleOptions.find((c) => c.value !== viewedCycleToken)?.value || '';
    setDraftA(viewedCycleToken);
    setDraftB(targetB === viewedCycleToken ? '' : targetB);
  };

  const handlePresetVsBaseline = () => {
    const hasActiveNonCommitted =
      !isBaselineOnly && activeScenario && activeScenario.status !== 'committed';
    const nextA = hasActiveNonCommitted
      ? `${SCENARIO_TOKEN_PREFIX}${activeScenario.id}`
      : viewedCycleToken;
    setDraftA(nextA);
    setDraftB(BASELINE_COMPARE_TOKEN);
  };

  const handlePresetScenarioVsBaseline = () => {
    const nonCommitted =
      (!isBaselineOnly && activeScenario && activeScenario.status !== 'committed'
        ? activeScenario
        : scenarios.find((s) => s.status !== 'committed')) || scenarios[0];
    const nextA = nonCommitted
      ? `${SCENARIO_TOKEN_PREFIX}${nonCommitted.id}`
      : viewedCycleToken;
    setDraftA(nextA);
    setDraftB(BASELINE_COMPARE_TOKEN);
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
          className={`h-8 min-[1500px]:h-9 px-2 min-[1500px]:px-2.5 flex items-center gap-1.5 rounded-full border transition-all shadow-sm cursor-pointer disabled:cursor-not-allowed ${
            isActivityActive
              ? 'opacity-40 bg-white/10 text-white border-white/20'
              : isCompareActive
                ? 'bg-white/25 text-white border-white/60 font-semibold hover:bg-white/30'
                : 'bg-white/15 text-white border-white/30 hover:bg-white/25 hover:border-white/50'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5 min-[1500px]:w-4 min-[1500px]:h-4 shrink-0" />
          <span className="text-xs whitespace-nowrap">{l.button}</span>
          {isCompareActive && (
            <span
              className="w-2 h-2 rounded-full bg-warning shrink-0"
              aria-hidden="true"
            />
          )}
        </button>
      </Tooltip>

      {compareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={l.title}
          className="fixed inset-0 z-50 bg-surface flex flex-col sm:inset-auto sm:absolute sm:top-full sm:mt-2 sm:right-0 sm:w-[580px] md:w-[640px] sm:max-w-[calc(100vw-2rem)] sm:rounded-lg sm:border sm:border-border sm:shadow-xl animate-in fade-in zoom-in-95 duration-150"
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
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-stretch">
              <CompareColumn
                title={l.baseColumn}
                tag={l.baseTag}
                selectedValue={draftA}
                disabledValue={draftB}
                search={searchA}
                onSearchChange={setSearchA}
                onSelect={setDraftA}
                cycles={cycleOptions}
                scenarios={scenarioOptions}
                l={l}
              />

              <div className="flex items-center justify-center">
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
                selectedValue={draftB}
                disabledValue={draftA}
                search={searchB}
                onSearchChange={setSearchB}
                onSelect={setDraftB}
                cycles={cycleOptions}
                scenarios={scenarioOptions}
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
