import React, { useState, useRef, useEffect } from 'react';
import { GitCompare, X, Check } from 'lucide-react';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { labels } from '../../constants/labels';
import { Tooltip } from '../common/Tooltip';

export const ComparePopover: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const { compare, setCompare, activityMode } = useViewStore();
  const isActivityActive = activityMode !== 'none';
  const { appliedFilters } = useFilterStore();

  const l = labels.header.compare;
  const cycleA = appliedFilters.planningCycle || l.defaultCycle;
  const otherCycles = l.cycles.filter((c) => c !== cycleA);

  const options = [
    ...otherCycles.map((c) => ({ label: c, value: c })),
    { label: l.actualsOption, value: 'Actuals' },
  ];

  // Close on click outside or Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (bValue: string) => {
    setCompare({ on: true, b: bValue });
    setIsOpen(false);
  };

  const handleExit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCompare({ on: false, b: '' });
  };

  const isCompareActive = compare.on && Boolean(compare.b);
  const fullCompareText = isCompareActive ? l.activeTooltip(cycleA, compare.b) : l.button;
  const shortCompareText = isCompareActive ? l.shortLabel(cycleA, compare.b) : l.button;

  return (
    <div className="relative flex items-center shrink-0" ref={popoverRef}>
      {isCompareActive ? (
        <div
          role="status"
          aria-label={fullCompareText}
          className={`h-8 min-[1500px]:h-9 px-2 min-[1500px]:px-2.5 flex items-center gap-1 rounded-full border transition-all shadow-sm max-w-[160px] min-[1500px]:max-w-[200px] ${
            isActivityActive
              ? 'opacity-40 cursor-not-allowed bg-white/10 text-white border-white/20'
              : 'bg-amber-500 text-white border-amber-400 font-semibold shadow-amber-900/20'
          }`}
        >
          <button
            type="button"
            onClick={() => !isActivityActive && setIsOpen(!isOpen)}
            disabled={isActivityActive}
            aria-label={l.ariaLabel}
            title={fullCompareText}
            className="min-w-0 flex items-center gap-1 text-left focus:outline-none cursor-pointer disabled:cursor-not-allowed"
          >
            <GitCompare className="w-3.5 h-3.5 min-[1500px]:w-4 min-[1500px]:h-4 shrink-0" />
            <span className="text-[11px] min-[1500px]:text-xs leading-none truncate">
              {shortCompareText}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            title={l.exit}
            aria-label={l.exit}
            className="p-0.5 rounded-full hover:bg-white/20 text-white/90 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ) : (
        <Tooltip content={l.button}>
          <button
            type="button"
            onClick={() => !isActivityActive && setIsOpen(!isOpen)}
            disabled={isActivityActive}
            aria-label={l.ariaLabel}
            className={`h-8 min-[1500px]:h-9 px-2 min-[1500px]:px-2.5 flex items-center gap-1.5 rounded-full border transition-all shadow-sm ${
              isActivityActive
                ? 'opacity-40 cursor-not-allowed bg-white/10 text-white border-white/20'
                : 'bg-white/15 text-white border-white/30 hover:bg-white/25 hover:border-white/50'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5 min-[1500px]:w-4 min-[1500px]:h-4 shrink-0" />
            <span className="text-xs whitespace-nowrap">{l.button}</span>
          </button>
        </Tooltip>
      )}

      {/* Popover */}
      {isOpen && (
        <div className="absolute top-full mt-2 right-0 w-72 bg-surface border border-border rounded-lg shadow-xl p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
            <span className="text-xs font-bold text-text-primary">
              {l.popoverTitle(cycleA)}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-background-hover transition-colors"
              aria-label={l.close}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            {options.map((opt) => {
              const isSelected = compare.on && compare.b === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelect(opt.value)}
                  className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${isSelected
                      ? 'bg-primary-50 text-primary-700 font-bold border border-primary-200'
                      : 'text-text-primary hover:bg-background-hover hover:text-primary-700'
                    }`}
                >
                  <span>{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-primary-700" />}
                </button>
              );
            })}
          </div>

          {compare.on && (
            <div className="mt-2 pt-2 border-t border-border flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setCompare({ on: false, b: '' });
                  setIsOpen(false);
                }}
                className="text-[11px] text-negative font-medium hover:underline"
              >
                {l.exit}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

