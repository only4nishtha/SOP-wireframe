import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { labels } from '../../constants/labels';

export interface FullscreenChartOption {
  key: string;
  label: string;
  disabled?: boolean;
  disabledReason?: string;
}

interface FullscreenChartSwitcherProps {
  options: FullscreenChartOption[];
  value: string;
  onChange: (key: string) => void;
}

interface MenuPosition {
  top: number;
  left: number;
  minWidth: number;
}

/**
 * FullscreenChartSwitcher – dropdown replacing the fullscreen chart title so
 * users can swap between Summary charts without leaving fullscreen.
 */
export const FullscreenChartSwitcher: React.FC<FullscreenChartSwitcherProps> = ({
  options,
  value,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const currentOption = options.find((opt) => opt.key === value) ?? options[0];

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const minWidth = Math.max(220, Math.round(rect.width));
    const maxAllowedLeft = Math.max(8, window.innerWidth - minWidth - 8);
    const left = Math.min(Math.max(8, Math.round(rect.left)), maxAllowedLeft);
    setMenuPos({
      top: Math.round(rect.bottom + 4),
      left,
      minWidth,
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const activeIdx = options.findIndex((o) => o.key === value && !o.disabled);
    const fallbackIdx = options.findIndex((o) => !o.disabled);
    const targetIdx = activeIdx >= 0 ? activeIdx : fallbackIdx;
    const raf = requestAnimationFrame(() => {
      if (targetIdx >= 0) optionRefs.current[targetIdx]?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, options, value]);

  const moveFocus = useCallback(
    (direction: 1 | -1 | 'first' | 'last') => {
      const enabledIndices = options
        .map((opt, idx) => (opt.disabled ? -1 : idx))
        .filter((idx) => idx >= 0);
      if (enabledIndices.length === 0) return;

      if (direction === 'first') {
        optionRefs.current[enabledIndices[0]]?.focus();
        return;
      }
      if (direction === 'last') {
        optionRefs.current[enabledIndices[enabledIndices.length - 1]]?.focus();
        return;
      }

      const activeEl = document.activeElement;
      const currentPos = enabledIndices.findIndex((idx) => optionRefs.current[idx] === activeEl);
      const nextPos =
        currentPos < 0
          ? direction === 1
            ? 0
            : enabledIndices.length - 1
          : (currentPos + direction + enabledIndices.length) % enabledIndices.length;
      optionRefs.current[enabledIndices[nextPos]]?.focus();
    },
    [options]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveFocus(1);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveFocus(-1);
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        moveFocus('first');
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        moveFocus('last');
        return;
      }
      if (e.key === 'Tab') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, moveFocus, updatePosition]);

  const handleSelect = (opt: FullscreenChartOption) => {
    if (opt.disabled) return;
    onChange(opt.key);
    setIsOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setIsOpen(true);
    }
  };

  return (
    <div className="inline-flex items-center min-w-0 max-w-full">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${labels.charts.switchChartAria}: ${currentOption?.label ?? ''}`}
        className="inline-flex items-center gap-1 max-w-full min-w-0 px-1.5 py-0.5 -ml-1.5 rounded-card text-sm font-semibold text-text-primary tracking-tight hover:bg-primary-50/80 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 cursor-pointer"
      >
        <span className="truncate">{currentOption?.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-text-secondary shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={labels.charts.chartOptionsAria}
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              minWidth: `${menuPos.minWidth}px`,
            }}
            className="max-w-[calc(100vw-16px)] rounded-card bg-surface border border-border-strong shadow-lg py-1 z-50 animate-in fade-in zoom-in-95 duration-100"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.key === value;
              return (
                <button
                  key={opt.key}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  title={opt.disabled ? opt.disabledReason : undefined}
                  onClick={() => handleSelect(opt)}
                  className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-3 transition-colors focus:outline-none focus-visible:bg-primary-50 focus-visible:text-primary-700 ${
                    opt.disabled
                      ? 'opacity-40 cursor-not-allowed text-text-secondary'
                      : isSelected
                        ? 'bg-primary-50/70 text-primary-700 font-semibold cursor-pointer'
                        : 'text-text-primary hover:bg-primary-50 hover:text-primary-700 cursor-pointer'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-primary-700 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
};
