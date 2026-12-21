import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { CommentLinkType, CommentThreadLink, LeadershipAdjustment } from '../../types';

export interface ResolvedCommentLink {
  name: string;
  kindLabel: string | null;
  kind: CommentLinkType;
  navigateTo: string | null;
}

export function resolveCommentLinkMeta(
  link: CommentThreadLink | undefined,
  adjustments: LeadershipAdjustment[]
): ResolvedCommentLink {
  if (!link || link.type === 'general' || !link.id) {
    return { name: 'General', kindLabel: null, kind: 'general', navigateTo: null };
  }

  if (link.type === 'scenario') {
    const scen = adjustments.find((a) => a.id === link.id);
    return {
      name: scen ? scen.name : 'Scenario',
      kindLabel: 'Scenario',
      kind: 'scenario',
      navigateTo: scen ? `/summary?review=${encodeURIComponent(scen.id)}` : null,
    };
  }

  for (const scen of adjustments) {
    const item = (scen.items || []).find((it) => it.id === link.id);
    if (item) {
      const kind = item.kind === 'adjustment' ? 'adjustment' : 'activity';
      return {
        name: item.name,
        kindLabel: kind === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment',
        kind,
        navigateTo: `/summary?review=${encodeURIComponent(scen.id)}&item=${encodeURIComponent(item.id)}`,
      };
    }
  }

  return {
    name: link.type === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment',
    kindLabel: link.type === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment',
    kind: link.type,
    navigateTo: null,
  };
}

export const LinkKindChip: React.FC<{ kind: CommentLinkType }> = ({ kind }) => {
  if (kind === 'general') return null;
  const styles =
    kind === 'adjustment'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : kind === 'activity'
        ? 'bg-sky-50 text-sky-800 border-sky-200'
        : 'bg-primary-50 text-primary-700 border-primary-200';
  const label = kind === 'adjustment' ? 'Assumption (R/O)' : kind === 'activity' ? 'Adjustment' : 'Scenario';

  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${styles}`}>
      {label}
    </span>
  );
};

function isSameLink(a: CommentThreadLink | null, b: CommentThreadLink | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.type === b.type && (a.id ?? null) === (b.id ?? null);
}

interface CommentLinkPickerProps {
  label?: string;
  labelClassName?: string;
  adjustments: LeadershipAdjustment[];
  value: CommentThreadLink | null;
  onChange: (link: CommentThreadLink | null) => void;
  allowAll?: boolean;
  placement?: 'top' | 'bottom';
}

export const CommentLinkPicker: React.FC<CommentLinkPickerProps> = ({
  label,
  labelClassName = 'block text-[10px] font-medium text-text-muted mb-0.5',
  adjustments,
  value,
  onChange,
  allowAll = false,
  placement = 'bottom',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return adjustments.map((scen) => ({ scen, items: scen.items || [], scenMatches: true }));
    }
    return adjustments
      .map((scen) => {
        const scenMatches = scen.name.toLowerCase().includes(q);
        const matchingItems = (scen.items || []).filter((it) => it.name.toLowerCase().includes(q));
        if (!scenMatches && matchingItems.length === 0) return null;
        return {
          scen,
          items: scenMatches ? scen.items || [] : matchingItems,
          scenMatches,
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
  }, [adjustments, query]);

  const q = query.trim().toLowerCase();
  const showAllOption = allowAll && (!q || 'all links'.includes(q));
  const showGeneralOption = !q || 'general (no link)'.includes(q);

  const selectedSummary = useMemo(() => {
    if (allowAll && value === null) {
      return { text: 'All links', kind: null as CommentLinkType | null };
    }
    if (!value || value.type === 'general') {
      return { text: allowAll ? 'General' : 'General (no link)', kind: null as CommentLinkType | null };
    }
    const meta = resolveCommentLinkMeta(value, adjustments);
    return { text: meta.name, kind: meta.kind };
  }, [allowAll, value, adjustments]);

  const selectOption = (next: CommentThreadLink | null) => {
    onChange(next);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      {label && <label className={labelClassName}>{label}</label>}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={label || 'Link filter'}
        className="w-full h-8 flex items-center justify-between gap-1.5 px-2.5 bg-surface border border-border rounded-card text-left text-xs font-medium text-text-primary hover:border-border-strong transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus:border-primary-700 cursor-pointer"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="truncate">{selectedSummary.text}</span>
          {selectedSummary.kind && selectedSummary.kind !== 'general' && (
            <LinkKindChip kind={selectedSummary.kind} />
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-text-secondary transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 bg-surface border border-border rounded-card shadow-lg z-40 overflow-hidden flex flex-col ${
            placement === 'top' ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          <div className="p-1.5 border-b border-border bg-bg-subtle">
            <div className="relative">
              <Search className="w-3 h-3 text-text-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search scenarios or items..."
                className="w-full h-7 pl-6 pr-2 text-xs bg-surface border border-border rounded text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-500"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
            {showAllOption && (
              <button
                type="button"
                role="option"
                aria-selected={value === null}
                onClick={() => selectOption(null)}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                  value === null ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-text-primary hover:bg-primary-50'
                }`}
              >
                <span className="truncate">All links</span>
                {value === null && <Check className="w-3 h-3 text-primary-700 shrink-0" />}
              </button>
            )}

            {showGeneralOption && (
              <button
                type="button"
                role="option"
                aria-selected={value?.type === 'general'}
                onClick={() => selectOption({ type: 'general', id: null })}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                  value?.type === 'general'
                    ? 'bg-primary-50 text-primary-700 font-semibold'
                    : 'text-text-primary hover:bg-primary-50'
                }`}
              >
                <span className="truncate">{allowAll ? 'General' : 'General (no link)'}</span>
                {value?.type === 'general' && <Check className="w-3 h-3 text-primary-700 shrink-0" />}
              </button>
            )}

            {filteredGroups.map(({ scen, items }) => {
              const scenLink: CommentThreadLink = { type: 'scenario', id: scen.id };
              const scenSelected = isSameLink(value, scenLink);

              return (
                <div key={scen.id} className="pt-1 border-t border-border/60 first:border-t-0">
                  <button
                    type="button"
                    role="option"
                    aria-selected={scenSelected}
                    onClick={() => selectOption(scenLink)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                      scenSelected
                        ? 'bg-primary-50 text-primary-700 font-semibold'
                        : 'text-text-primary font-medium hover:bg-primary-50'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{scen.name}</span>
                      <LinkKindChip kind="scenario" />
                    </span>
                    {scenSelected && <Check className="w-3 h-3 text-primary-700 shrink-0" />}
                  </button>

                  {items.map((item) => {
                    const itemKind: CommentLinkType = item.kind === 'adjustment' ? 'adjustment' : 'activity';
                    const itemLink: CommentThreadLink = { type: itemKind, id: item.id };
                    const itemSelected = isSameLink(value, itemLink);

                    return (
                      <button
                        key={`${scen.id}__${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={itemSelected}
                        onClick={() => selectOption(itemLink)}
                        className={`w-full flex items-center justify-between gap-2 pl-5 pr-2 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                          itemSelected
                            ? 'bg-primary-50 text-primary-700 font-semibold'
                            : 'text-text-secondary hover:bg-primary-50 hover:text-text-primary'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{item.name}</span>
                          <LinkKindChip kind={itemKind} />
                        </span>
                        {itemSelected && <Check className="w-3 h-3 text-primary-700 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {!showAllOption && !showGeneralOption && filteredGroups.length === 0 && (
              <div className="px-2 py-3 text-center text-[11px] text-text-muted">
                No matching scenarios or items
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

