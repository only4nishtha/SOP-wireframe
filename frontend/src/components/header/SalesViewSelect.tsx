import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { labels } from '../../constants/labels';
import { useViewStore } from '../../store/viewStore';
import { PackView, SalesBasis } from '../../types';

export function formatSalesViewLabel(salesBasis: SalesBasis, packView: PackView): string {
  const p = labels.header.selects.salesViewPopover;
  return p.formatValue(p.basisOptions[salesBasis], p.packsOptions[packView]);
}

interface SegmentedToggleProps<T extends string> {
  label: string;
  helper: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}

function SegmentedToggle<T extends string>({
  label,
  helper,
  value,
  options,
  onChange,
}: SegmentedToggleProps<T>) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
        {label}
      </div>
      <div
        role="group"
        aria-label={label}
        className="grid grid-cols-2 gap-1 p-1 rounded-card bg-bg-page border border-border"
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={`px-2.5 py-1.5 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-primary-700 text-white shadow-xs'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] leading-snug text-text-secondary whitespace-pre-line">{helper}</p>
    </div>
  );
}

interface SalesViewPanelProps {
  onClose: () => void;
  className?: string;
}

export const SalesViewPanel: React.FC<SalesViewPanelProps> = ({ onClose, className = '' }) => {
  const { salesBasis, packView, setSalesBasis, setPackView } = useViewStore();
  const p = labels.header.selects.salesViewPopover;

  return (
    <div
      role="dialog"
      aria-label={p.title}
      className={`bg-surface border border-border shadow-xl p-3.5 z-50 ${className}`}
    >
      <div className="flex items-center justify-between pb-2 mb-3 border-b border-border">
        <span className="text-xs font-bold text-text-primary">{p.title}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label={p.close}
          className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-bg-page transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-3">
        <SegmentedToggle<SalesBasis>
          label={p.basisLabel}
          helper={p.basisHelper}
          value={salesBasis}
          options={[
            { value: 'primary', label: p.basisOptions.primary },
            { value: 'secondary', label: p.basisOptions.secondary },
          ]}
          onChange={setSalesBasis}
        />

        <SegmentedToggle<PackView>
          label={p.packsLabel}
          helper={p.packsHelper}
          value={packView}
          options={[
            { value: 'unexploded', label: p.packsOptions.unexploded },
            { value: 'exploded', label: p.packsOptions.exploded },
          ]}
          onChange={setPackView}
        />
      </div>
    </div>
  );
};

/**
 * SalesViewSelect – header control next to Measure (>= 1280px).
 * Matches LabeledSelect styling; click opens a popover (full-width sheet on phone).
 */
interface SalesViewSelectProps {
  disabled?: boolean;
  title?: string;
}

export const SalesViewSelect: React.FC<SalesViewSelectProps> = ({ disabled = false, title }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { salesBasis, packView } = useViewStore();
  const { selects } = labels.header;
  const displayValue = formatSalesViewLabel(salesBasis, packView);

  useEffect(() => {
    if (disabled && isOpen) setIsOpen(false);
  }, [disabled, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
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

  return (
    <div className="relative hidden xl:inline-flex shrink" ref={containerRef}>
      <button
        type="button"
        onClick={() => !disabled && setIsOpen((o) => !o)}
        disabled={disabled}
        title={title}
        aria-label={`${selects.salesView}: ${displayValue}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="relative inline-flex flex-col justify-center min-w-[130px] min-[1500px]:min-w-[165px] max-w-[180px] min-[1500px]:max-w-none shrink px-2 min-[1500px]:px-2.5 py-1.5 bg-white/12 border border-white/25 rounded-card hover:bg-white/20 disabled:opacity-50 disabled:hover:bg-white/12 disabled:cursor-not-allowed transition-colors cursor-pointer text-left"
      >
        <span className="text-[10px] font-medium text-white/70 uppercase tracking-wider leading-none mb-0.5 truncate">
          {selects.salesView}
        </span>
        <div className="flex items-center justify-between gap-1.5 min-w-0 w-full">
          <span className="text-xs min-[1500px]:text-sm font-semibold text-white truncate">
            {displayValue}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-white/70 shrink-0" />
        </div>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/40 z-40 sm:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <SalesViewPanel
            onClose={() => setIsOpen(false)}
            className="fixed inset-x-0 bottom-0 rounded-t-card sm:rounded-card sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-80"
          />
        </>
      )}
    </div>
  );
};

