import React, { useState, useRef, useEffect, useMemo } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { ROW_DEFS, RowDefGroup } from '../../constants/tableRows';
import { DEFAULT_HIDDEN_ROWS, useTableStore } from '../../store/tableStore';
import { labels } from '../../constants/labels';

interface TableRowsMenuProps {
  rowLabels?: Record<string, string>;
}

const GROUP_ORDER: RowDefGroup[] = ['forecast', 'actuals'];

export const TableRowsMenu: React.FC<TableRowsMenuProps> = ({ rowLabels }) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { hiddenRows, toggleRowVisibility, resetRowVisibility } = useTableStore();
  const l = labels.table.rowsMenu;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const availableDefs = useMemo(
    () =>
      ROW_DEFS.filter((def) => {
        if (rowLabels && def.id === 'actualsPY2' && !rowLabels.actualsPY2) {
          return false;
        }
        return true;
      }),
    [rowLabels]
  );

  const visibleCount = availableDefs.filter((d) => !hiddenRows.includes(d.id)).length;
  const totalCount = availableDefs.length;
  const isDefault = availableDefs.every(
    (d) => hiddenRows.includes(d.id) === DEFAULT_HIDDEN_ROWS.includes(d.id)
  );

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`h-8 px-2.5 rounded-card border text-xs font-medium flex items-center gap-1.5 shadow-sm transition-all ${open || !isDefault
            ? 'bg-primary-700 text-white border-primary-700'
            : 'bg-surface text-text-secondary border-border hover:border-primary-700 hover:text-primary-700 hover:bg-primary-50'
          }`}
        title={l.buttonTitle}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>
          {l.buttonLabel}
          {visibleCount < totalCount ? ` (${visibleCount}/${totalCount})` : ''}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-72 sm:w-80 bg-surface border border-border-strong rounded-lg shadow-lg z-50 py-2 text-xs">
          <div className="flex items-center justify-between px-3 pb-1.5 mb-1 border-b border-border">
            <span className="font-semibold text-text-primary">{l.heading}</span>
            <button
              type="button"
              onClick={resetRowVisibility}
              disabled={isDefault}
              className={`text-[11px] font-medium ${isDefault
                  ? 'text-text-secondary/50 cursor-default'
                  : 'text-primary-700 hover:underline cursor-pointer'
                }`}
            >
              {l.reset}
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto px-1 space-y-2">
            {GROUP_ORDER.map((groupKey) => {
              const groupDefs = availableDefs.filter((d) => d.group === groupKey);
              if (groupDefs.length === 0) return null;
              return (
                <div key={groupKey}>
                  <div className="px-2 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-text-tertiary">
                    {l.groups[groupKey]}
                  </div>
                  {groupDefs.map((def) => {
                    const checked = !hiddenRows.includes(def.id);
                    const label = rowLabels?.[def.id] || def.defaultLabel;
                    return (
                      <label
                        key={def.id}
                        className="flex items-start gap-2 px-2 py-1 rounded hover:bg-primary-50 cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRowVisibility(def.id)}
                          className="mt-0.5 shrink-0 rounded border-border text-primary-700 focus:ring-primary-500"
                        />
                        <span
                          className={`whitespace-normal leading-snug ${def.bold ? 'font-bold text-text-primary' : 'text-text-primary'
                            } ${def.indented ? 'pl-2 text-text-secondary' : ''}`}
                        >
                          {label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
