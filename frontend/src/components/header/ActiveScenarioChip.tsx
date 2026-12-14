import React, { useState, useRef, useEffect } from 'react';
import { Eye, ChevronDown, Check } from 'lucide-react';
import { useScenarios } from '../../hooks/useScenarios';
import { useScenarioStore } from '../../store/scenarioStore';
import { useViewStore } from '../../store/viewStore';

export const ActiveScenarioChip: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { scenarios } = useScenarios();
  const { activeScenario, isBaselineOnly, customMixIds, setActiveScenario, setBaselineOnly } = useScenarioStore();
  const { activityMode, compare, highlightChanges, setHighlightChanges } = useViewStore();
  const isActivityActive = activityMode !== 'none';
  const isCompareActive = compare.on && Boolean(compare.b);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const isBaselineSelected = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const nonCommittedScenarios = scenarios.filter((s) => s.status !== 'committed');
  const activeLabel = isBaselineSelected
    ? customMixIds.length > 0
      ? `Baseline + ${customMixIds.length} ${customMixIds.length === 1 ? 'item' : 'items'}`
      : 'Baseline'
    : activeScenario.name;
  const hasChangeContext =
    isActivityActive || !isBaselineSelected || customMixIds.length > 0;
  const switchDisabled = isCompareActive || !hasChangeContext;
  const chipTooltip =
    'Choose which scenario layers on top of Baseline (system forecast + committed plan).';

  return (
    <div className="relative flex items-center shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => !isActivityActive && setIsOpen((o) => !o)}
        disabled={isActivityActive}
        aria-label={`Viewing: ${activeLabel}`}
        title={chipTooltip}
        className="h-8 min-[1500px]:h-9 px-2.5 flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 text-white hover:bg-white/25 hover:border-white/50 transition-all shadow-sm max-w-[210px] min-[1500px]:max-w-[260px] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        <Eye className="w-3.5 h-3.5 shrink-0" />
        <span className="text-[11px] min-[1500px]:text-xs font-medium truncate">
          Viewing: {activeLabel}
        </span>
        <ChevronDown className="w-3 h-3 shrink-0 opacity-80" />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Viewing scenario"
          className="absolute right-0 top-full mt-2 w-64 bg-surface border border-border rounded-card shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-secondary border-b border-border">
            Baseline
          </div>
          <button
            type="button"
            role="option"
            aria-selected={isBaselineSelected}
            onClick={() => {
              setBaselineOnly();
              setIsOpen(false);
            }}
            className="w-full px-3 py-2 text-left text-xs hover:bg-bg-page flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="font-medium text-text-primary">Baseline</span>
            {isBaselineSelected && <Check className="w-3.5 h-3.5 text-primary-700 shrink-0" />}
          </button>

          {nonCommittedScenarios.length > 0 && (
            <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-secondary border-t border-b border-border mt-1">
              Scenarios
            </div>
          )}

          <div className="max-h-60 overflow-y-auto">
            {nonCommittedScenarios.map((scen) => {
              const selected = !isBaselineSelected && activeScenario?.id === scen.id;
              return (
                <button
                  key={scen.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveScenario(scen);
                    setIsOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-bg-page flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium text-text-primary truncate">{scen.name}</span>
                  {selected && <Check className="w-3.5 h-3.5 text-primary-700 shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="border-t border-border mt-1 px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-primary">
              Highlight changes in charts
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={highlightChanges}
              aria-label="Highlight changes in charts"
              disabled={switchDisabled}
              title={
                isCompareActive
                  ? 'Unavailable while Compare is active'
                  : !hasChangeContext
                    ? 'Select a scenario or items to highlight changes'
                    : undefined
              }
              onClick={() => setHighlightChanges(!highlightChanges)}
              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                switchDisabled
                  ? 'opacity-40 cursor-not-allowed bg-border-strong'
                  : highlightChanges
                    ? 'bg-primary-700 cursor-pointer'
                    : 'bg-border-strong cursor-pointer'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-surface shadow-sm transition-transform ${
                  highlightChanges ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
