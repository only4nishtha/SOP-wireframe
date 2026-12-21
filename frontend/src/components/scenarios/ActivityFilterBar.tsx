import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { DemandDriver, HierarchyNode } from '../../types';
import { APG_OPTIONS } from '../../constants/hierarchy';
import { labels } from '../../constants/labels';
import { MONTHS, YEARS, isPeriodActualized } from '../../utils/dateRange';
import { HierarchyTreePicker } from '../filters/HierarchyTreePicker';
import { FilterSelect, SingleFilterSelect } from '../filters/FilterSelect';
import {
  ActivityFilterState,
  DEFAULT_ACTIVITY_FILTERS,
  countActiveActivityFilters,
  parseMonthToNum,
} from './activityHelpers';

interface ActivityFilterBarProps {
  filters: ActivityFilterState;
  onChange: (next: ActivityFilterState) => void;
  hierarchyNodes: HierarchyNode[];
  drivers: DemandDriver[];
  placeholder?: string;
  showConvertedOption?: boolean;
}

export const ActivityFilterBar: React.FC<ActivityFilterBarProps> = ({
  filters,
  onChange,
  hierarchyNodes,
  drivers,
  placeholder = 'Search…',
  showConvertedOption = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [calendarYear, setCalendarYear] = useState<number>(() =>
    YEARS.includes(2026) ? 2026 : YEARS[0] ?? 2026
  );
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const activeCount = countActiveActivityFilters(filters);

  const minYear = YEARS[0] ?? 2025;
  const maxYear = YEARS[YEARS.length - 1] ?? 2027;

  const rangeStartNum = parseMonthToNum(filters.periodFrom);
  const rangeEndNum = parseMonthToNum(filters.periodTo) ?? rangeStartNum;
  const loNum =
    rangeStartNum !== null && rangeEndNum !== null ? Math.min(rangeStartNum, rangeEndNum) : null;
  const hiNum =
    rangeStartNum !== null && rangeEndNum !== null ? Math.max(rangeStartNum, rangeEndNum) : null;

  const handleMonthClick = (monthLabel: string) => {
    const clickedNum = parseMonthToNum(monthLabel);
    if (clickedNum === null) return;
    if (!filters.periodFrom || (filters.periodFrom && filters.periodTo)) {
      onChange({ ...filters, periodFrom: monthLabel, periodTo: '' });
      return;
    }
    const fromNum = parseMonthToNum(filters.periodFrom);
    if (fromNum === null || clickedNum >= fromNum) {
      onChange({ ...filters, periodTo: monthLabel });
    } else {
      onChange({ ...filters, periodFrom: monthLabel, periodTo: filters.periodFrom });
    }
  };

  const driverOptions = useMemo(
    () => [
      { value: 'all', label: 'All drivers' },
      ...drivers.map((d) => ({ value: d.id, label: d.label })),
    ],
    [drivers]
  );

  const statusOptions = [
    { value: 'all', label: 'All statuses' },
    { value: 'enabled', label: 'Enabled' },
    { value: 'disabled', label: 'Disabled' },
  ];

  const nodeById = useMemo(
    () => new Map(hierarchyNodes.map((n) => [n.id, n])),
    [hierarchyNodes]
  );

  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d.label])), [drivers]);

  const clearAll = () => {
    onChange({ ...DEFAULT_ACTIVITY_FILTERS, search: filters.search });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-text-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder={placeholder}
            className="w-full h-8 pl-8 pr-2.5 text-xs bg-surface border border-border rounded-card focus:outline-none focus:border-primary-700"
          />
        </div>

        <div ref={popoverRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            aria-expanded={isOpen}
            aria-haspopup="dialog"
            className={`h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-card border transition-colors cursor-pointer ${
              isOpen || activeCount > 0
                ? 'bg-primary-50 border-primary-700 text-primary-700'
                : 'bg-surface border-border text-text-primary hover:border-border-strong'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-primary-700 text-white text-[10px] font-bold leading-none">
                {activeCount}
              </span>
            )}
          </button>

          {isOpen && (
            <div
              role="dialog"
              aria-label="Filter adjustments and assumptions (R/O)"
              className="absolute right-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-card shadow-xl p-3.5 z-40 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-xs font-bold text-text-primary">Filters</span>
                <div className="flex items-center gap-2">
                  {activeCount > 0 && (
                    <button
                      type="button"
                      onClick={clearAll}
                      className="text-[11px] font-medium text-primary-700 hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close filters"
                    className="p-0.5 rounded text-text-secondary hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Product tree */}
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary uppercase tracking-wider mb-1">
                  Product
                </label>
                <HierarchyTreePicker
                  nodes={hierarchyNodes}
                  value={filters.nodeIds}
                  onChange={(nodeIds) => onChange({ ...filters, nodeIds })}
                  placeholder="Search products…"
                />
              </div>

              {/* Customer (APG) */}
              <FilterSelect
                label="Customer"
                options={APG_OPTIONS as unknown as string[]}
                selected={filters.apgs}
                onChange={(apgs) => onChange({ ...filters, apgs })}
                allLabel="All APGs"
              />

              {/* Period (month-range calendar picker) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                    Period
                  </label>
                  {(filters.periodFrom || filters.periodTo) && (
                    <button
                      type="button"
                      onClick={() => onChange({ ...filters, periodFrom: '', periodTo: '' })}
                      className="text-[10px] font-medium text-primary-700 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="border border-border rounded-card p-2 bg-bg-subtle/40 space-y-2">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      disabled={calendarYear <= minYear}
                      onClick={() => setCalendarYear((y) => Math.max(minYear, y - 1))}
                      aria-label="Previous year"
                      className="p-1 rounded hover:bg-bg-subtle text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-semibold text-text-primary">{calendarYear}</span>
                    <button
                      type="button"
                      disabled={calendarYear >= maxYear}
                      onClick={() => setCalendarYear((y) => Math.min(maxYear, y + 1))}
                      aria-label="Next year"
                      className="p-1 rounded hover:bg-bg-subtle text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {MONTHS.map((m) => {
                      const label = `${m} ${calendarYear}`;
                      const act = isPeriodActualized(label, 'month');
                      const mNum = parseMonthToNum(label);
                      const isEdge =
                        mNum !== null &&
                        loNum !== null &&
                        hiNum !== null &&
                        (mNum === loNum || mNum === hiNum);
                      const isInRange =
                        mNum !== null &&
                        loNum !== null &&
                        hiNum !== null &&
                        mNum > loNum &&
                        mNum < hiNum;

                      return (
                        <button
                          key={label}
                          type="button"
                          disabled={act.actualized}
                          title={act.actualized ? act.tooltip : label}
                          onClick={() => handleMonthClick(label)}
                          className={`py-1 text-[11px] rounded transition-colors ${
                            act.actualized
                              ? 'opacity-35 text-text-secondary bg-bg-subtle cursor-not-allowed'
                              : isEdge
                                ? 'bg-primary-700 text-white font-semibold cursor-pointer'
                                : isInRange
                                  ? 'bg-primary-100 text-primary-900 font-medium cursor-pointer'
                                  : 'bg-surface text-text-primary border border-border hover:border-primary-700 hover:bg-primary-50 cursor-pointer'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Demand driver & Status */}
              <div className="grid grid-cols-2 gap-2">
                <SingleFilterSelect
                  label="Demand driver"
                  options={driverOptions}
                  value={filters.driverId}
                  onChange={(driverId) => onChange({ ...filters, driverId })}
                />
                <SingleFilterSelect
                  label="Status"
                  options={statusOptions}
                  value={filters.status}
                  onChange={(status) => onChange({ ...filters, status })}
                />
              </div>

              {showConvertedOption && (
                <label className="flex items-center gap-2 pt-2 border-t border-border text-xs text-text-primary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(filters.showConverted)}
                    onChange={(e) => onChange({ ...filters, showConverted: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-border text-primary-700 focus:ring-primary-500 cursor-pointer"
                  />
                  <span>{labels.activity.convert.showConverted}</span>
                </label>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Active filter chips */}
      {activeCount > 0 && (
        <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
          {filters.nodeIds.length > 0 && (
            <FilterChip
              label={
                filters.nodeIds.length === 1
                  ? `Product: ${nodeById.get(filters.nodeIds[0])?.name || filters.nodeIds[0]}`
                  : `Products: ${filters.nodeIds.length}`
              }
              onRemove={() => onChange({ ...filters, nodeIds: [] })}
            />
          )}
          {filters.apgs.length > 0 && (
            <FilterChip
              label={
                filters.apgs.length === 1
                  ? `Customer: ${filters.apgs[0]}`
                  : `Customers: ${filters.apgs.length}`
              }
              onRemove={() => onChange({ ...filters, apgs: [] })}
            />
          )}
          {(filters.periodFrom || filters.periodTo) && (
            <FilterChip
              label={
                filters.periodFrom && (!filters.periodTo || filters.periodFrom === filters.periodTo)
                  ? `Period: ${filters.periodFrom}`
                  : `Period: ${filters.periodFrom || 'Any'}–${filters.periodTo || 'Any'}`
              }
              onRemove={() => onChange({ ...filters, periodFrom: '', periodTo: '' })}
            />
          )}
          {filters.driverId !== 'all' && (
            <FilterChip
              label={`Driver: ${driverMap.get(filters.driverId as any) || filters.driverId}`}
              onRemove={() => onChange({ ...filters, driverId: 'all' })}
            />
          )}
          {filters.status !== 'all' && (
            <FilterChip
              label={`Status: ${filters.status === 'enabled' ? 'Enabled' : 'Disabled'}`}
              onRemove={() => onChange({ ...filters, status: 'all' })}
            />
          )}
          {showConvertedOption && filters.showConverted && (
            <FilterChip
              label={labels.activity.convert.showConverted}
              onRemove={() => onChange({ ...filters, showConverted: false })}
            />
          )}
          <button
            type="button"
            onClick={clearAll}
            className="text-[11px] font-medium text-primary-700 hover:underline px-1 cursor-pointer"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
};

const FilterChip: React.FC<{ label: string; onRemove: () => void }> = ({ label, onRemove }) => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary-50 text-primary-800 border border-primary-200">
    <span className="truncate max-w-40">{label}</span>
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${label}`}
      className="hover:text-primary-950 cursor-pointer"
    >
      <X className="w-2.5 h-2.5" />
    </button>
  </span>
);
