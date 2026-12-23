import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { DemandDriver, HierarchyNode, TimeGrain } from '../../types';
import { APG_OPTIONS } from '../../constants/hierarchy';
import { labels } from '../../constants/labels';
import { MONTHS, YEARS, getGrainPeriods, isPeriodActualized, periodToMonthYear } from '../../utils/dateRange';
import { HierarchyTreePicker } from '../filters/HierarchyTreePicker';
import { FilterSelect, SingleFilterSelect } from '../filters/FilterSelect';
import {
  ActivityFilterState,
  DEFAULT_ACTIVITY_FILTERS,
  countActiveActivityFilters,
  parseMonthToNum,
} from './activityHelpers';

export function numToMonthLabel(num: number): string {
  const yr = Math.floor(num / 12);
  const mIdx = ((num % 12) + 12) % 12;
  return `${MONTHS[mIdx]} ${yr}`;
}

export function getBucketBounds(monthNum: number, grain: TimeGrain): { start: number; end: number } {
  const yr = Math.floor(monthNum / 12);
  const mIdx = ((monthNum % 12) + 12) % 12;
  if (grain === 'year') {
    return { start: yr * 12, end: yr * 12 + 11 };
  }
  if (grain === 'half') {
    const startIdx = Math.floor(mIdx / 6) * 6;
    return { start: yr * 12 + startIdx, end: yr * 12 + startIdx + 5 };
  }
  if (grain === 'quarter') {
    const startIdx = Math.floor(mIdx / 3) * 3;
    return { start: yr * 12 + startIdx, end: yr * 12 + startIdx + 2 };
  }
  return { start: monthNum, end: monthNum };
}

export function isBucketActualized(startNum: number, endNum: number): boolean {
  for (let n = startNum; n <= endNum; n += 1) {
    if (isPeriodActualized(numToMonthLabel(n), 'month').actualized) {
      return true;
    }
  }
  return false;
}

export function getWeeksForMonthRange(fromMonth: string, toMonth?: string): string[] {
  const fromNum = parseMonthToNum(fromMonth);
  const toNum = parseMonthToNum(toMonth || fromMonth);
  if (fromNum === null || toNum === null) return [];
  const lo = Math.min(fromNum, toNum);
  const hi = Math.max(fromNum, toNum);
  return getGrainPeriods('week').filter((w) => {
    const wStart = parseMonthToNum(periodToMonthYear(w, 'start'));
    const wEnd = parseMonthToNum(periodToMonthYear(w, 'end'));
    if (wStart === null || wEnd === null) return false;
    return wEnd >= lo && wStart <= hi;
  });
}

export function formatPeriodSummary(
  fromMonth: string,
  toMonth: string,
  grain: TimeGrain,
  selectedWeeks?: string[]
): string {
  if (!fromMonth) return '';
  if (grain === 'week' && selectedWeeks && selectedWeeks.length > 0) {
    const first = selectedWeeks[0];
    const last = selectedWeeks[selectedWeeks.length - 1];
    if (selectedWeeks.length === 1) {
      const sMy = periodToMonthYear(first, 'start');
      const eMy = periodToMonthYear(first, 'end');
      return `${first} (${sMy === eMy ? sMy : `${sMy}–${eMy}`})`;
    }
    const fMatch = first.match(/^(W\d+)\s+(\d{4})$/);
    const lMatch = last.match(/^(W\d+)\s+(\d{4})$/);
    const range = fMatch && lMatch && fMatch[2] === lMatch[2]
      ? `${fMatch[1]}–${lMatch[1]} ${fMatch[2]}`
      : `${first}–${last}`;
    return `${range} (${selectedWeeks.length} weeks)`;
  }

  const fromNum = parseMonthToNum(fromMonth);
  const toNum = parseMonthToNum(toMonth || fromMonth);
  if (fromNum === null || toNum === null) return fromMonth;
  const lo = Math.min(fromNum, toNum);
  const hi = Math.max(fromNum, toNum);
  const loY = Math.floor(lo / 12);
  const hiY = Math.floor(hi / 12);
  const loM = MONTHS[lo % 12];
  const hiM = MONTHS[hi % 12];

  if (grain === 'year') {
    return loY === hiY ? `FY${loY} (${loM}–${hiM})` : `FY${loY}–FY${hiY} (${loM} ${loY}–${hiM} ${hiY})`;
  }
  if (grain === 'half') {
    const loH = Math.floor((lo % 12) / 6) + 1;
    const hiH = Math.floor((hi % 12) / 6) + 1;
    return loY === hiY && loH === hiH
      ? `H${loH} ${loY} (${loM}–${hiM})`
      : `H${loH} ${loY}–H${hiH} ${hiY} (${loM} ${loY}–${hiM} ${hiY})`;
  }
  if (grain === 'quarter') {
    const loQ = Math.floor((lo % 12) / 3) + 1;
    const hiQ = Math.floor((hi % 12) / 3) + 1;
    return loY === hiY && loQ === hiQ
      ? `Q${loQ} ${loY} (${loM}–${hiM})`
      : `Q${loQ} ${loY}–Q${hiQ} ${hiY} (${loM} ${loY}–${hiM} ${hiY})`;
  }
  return lo === hi ? numToMonthLabel(lo) : `${numToMonthLabel(lo)}–${numToMonthLabel(hi)}`;
}

export interface PeriodRangePickerProps {
  label?: string;
  periodFrom: string;
  periodTo: string;
  onChange: (from: string, to: string) => void;
  clearLabel?: string;
  grain?: TimeGrain;
  selectedWeeks?: string[];
  onWeeksChange?: (weeks: string[]) => void;
  summaryText?: string;
  prevYearLabel?: string;
  nextYearLabel?: string;
  weeksHeading?: string;
  noWeeksLabel?: string;
  actualizedBucketTooltip?: string;
}

export const PeriodRangePicker: React.FC<PeriodRangePickerProps> = ({
  label = 'Period',
  periodFrom,
  periodTo,
  onChange,
  clearLabel = 'Clear',
  grain = 'month',
  selectedWeeks = [],
  onWeeksChange,
  summaryText,
  prevYearLabel = 'Previous year',
  nextYearLabel = 'Next year',
  weeksHeading = 'Weeks',
  noWeeksLabel = 'Select a month above.',
  actualizedBucketTooltip = 'Contains actualized month',
}) => {
  const [calendarYear, setCalendarYear] = useState<number>(() => {
    const match = (periodFrom || '').match(/\b(20\d{2})\b/);
    const parsed = match ? parseInt(match[1], 10) : NaN;
    if (!Number.isNaN(parsed) && YEARS.includes(parsed)) return parsed;
    return YEARS.includes(2026) ? 2026 : YEARS[0] ?? 2026;
  });
  const [bucketAnchor, setBucketAnchor] = useState<{ start: number; end: number } | null>(null);
  const [weekAnchor, setWeekAnchor] = useState<string | null>(null);

  useEffect(() => {
    setBucketAnchor(null);
    setWeekAnchor(null);
  }, [grain]);

  useEffect(() => {
    const match = (periodFrom || '').match(/\b(20\d{2})\b/);
    const parsed = match ? parseInt(match[1], 10) : NaN;
    if (!Number.isNaN(parsed) && YEARS.includes(parsed)) {
      setCalendarYear(parsed);
    }
  }, [periodFrom]);

  const minYear = YEARS[0] ?? 2025;
  const maxYear = YEARS[YEARS.length - 1] ?? 2027;
  const isCoarseGrain = grain === 'quarter' || grain === 'half' || grain === 'year';

  const rangeStartNum = parseMonthToNum(periodFrom);
  const rangeEndNum = parseMonthToNum(periodTo) ?? rangeStartNum;
  const loNum =
    rangeStartNum !== null && rangeEndNum !== null ? Math.min(rangeStartNum, rangeEndNum) : null;
  const hiNum =
    rangeStartNum !== null && rangeEndNum !== null ? Math.max(rangeStartNum, rangeEndNum) : null;

  const availableWeeks = useMemo(
    () => (grain === 'week' && periodFrom ? getWeeksForMonthRange(periodFrom, periodTo || periodFrom) : []),
    [grain, periodFrom, periodTo]
  );

  const selectedWeekSet = useMemo(() => new Set(selectedWeeks), [selectedWeeks]);

  const handleMonthClick = (monthLabel: string) => {
    const clickedNum = parseMonthToNum(monthLabel);
    if (clickedNum === null) return;

    if (isCoarseGrain) {
      const bucket = getBucketBounds(clickedNum, grain);
      if (isBucketActualized(bucket.start, bucket.end)) return;
      if (
        bucketAnchor &&
        (bucketAnchor.start !== bucket.start || bucketAnchor.end !== bucket.end)
      ) {
        const nextLo = Math.min(bucketAnchor.start, bucket.start);
        const nextHi = Math.max(bucketAnchor.end, bucket.end);
        if (!isBucketActualized(nextLo, nextHi)) {
          onChange(numToMonthLabel(nextLo), numToMonthLabel(nextHi));
          setBucketAnchor(null);
          return;
        }
      }
      onChange(numToMonthLabel(bucket.start), numToMonthLabel(bucket.end));
      setBucketAnchor(bucket);
      return;
    }

    if (!periodFrom || (periodFrom && periodTo)) {
      onChange(monthLabel, '');
      return;
    }
    const fromNum = parseMonthToNum(periodFrom);
    if (fromNum === null || clickedNum >= fromNum) {
      onChange(periodFrom, monthLabel);
    } else {
      onChange(monthLabel, periodFrom);
    }
  };

  const handleWeekClick = (weekLabel: string) => {
    if (!onWeeksChange) return;
    const allWeeks = getGrainPeriods('week');
    const clickedIdx = allWeeks.indexOf(weekLabel);
    if (clickedIdx < 0) return;

    if (!weekAnchor || weekAnchor === weekLabel) {
      onWeeksChange([weekLabel]);
      setWeekAnchor(weekAnchor === weekLabel ? null : weekLabel);
      return;
    }
    const anchorIdx = allWeeks.indexOf(weekAnchor);
    if (anchorIdx < 0) {
      onWeeksChange([weekLabel]);
      setWeekAnchor(weekLabel);
      return;
    }
    const lo = Math.min(anchorIdx, clickedIdx);
    const hi = Math.max(anchorIdx, clickedIdx);
    const rangeWeeks = allWeeks.slice(lo, hi + 1).filter((w) => !isPeriodActualized(w, 'week').actualized);
    onWeeksChange(rangeWeeks.length > 0 ? rangeWeeks : [weekLabel]);
    setWeekAnchor(null);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
          {label}
        </label>
        {(periodFrom || periodTo || selectedWeeks.length > 0) && (
          <button
            type="button"
            onClick={() => {
              setBucketAnchor(null);
              setWeekAnchor(null);
              onChange('', '');
              onWeeksChange?.([]);
            }}
            className="text-[10px] font-medium text-primary-700 hover:underline cursor-pointer"
          >
            {clearLabel}
          </button>
        )}
      </div>
      <div className="border border-border rounded-card p-2 bg-bg-subtle/40 space-y-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={calendarYear <= minYear}
            onClick={() => setCalendarYear((y) => Math.max(minYear, y - 1))}
            aria-label={prevYearLabel}
            className="p-1 rounded hover:bg-bg-subtle text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-semibold text-text-primary">{calendarYear}</span>
          <button
            type="button"
            disabled={calendarYear >= maxYear}
            onClick={() => setCalendarYear((y) => Math.min(maxYear, y + 1))}
            aria-label={nextYearLabel}
            className="p-1 rounded hover:bg-bg-subtle text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1">
          {MONTHS.map((m) => {
            const monthLabel = `${m} ${calendarYear}`;
            const act = isPeriodActualized(monthLabel, 'month');
            const mNum = parseMonthToNum(monthLabel);
            const bucket = isCoarseGrain && mNum !== null ? getBucketBounds(mNum, grain) : null;
            const bucketDisabled = bucket ? isBucketActualized(bucket.start, bucket.end) : false;
            const isDisabled = act.actualized || bucketDisabled;
            const tooltip = act.actualized
              ? act.tooltip
              : bucketDisabled
                ? actualizedBucketTooltip
                : monthLabel;
            const isSelected =
              mNum !== null && loNum !== null && hiNum !== null && mNum >= loNum && mNum <= hiNum;
            const isEdge =
              mNum !== null &&
              loNum !== null &&
              hiNum !== null &&
              (isCoarseGrain ? isSelected : mNum === loNum || mNum === hiNum);
            const isInRange =
              !isCoarseGrain &&
              mNum !== null &&
              loNum !== null &&
              hiNum !== null &&
              mNum > loNum &&
              mNum < hiNum;

            return (
              <button
                key={monthLabel}
                type="button"
                disabled={isDisabled}
                title={tooltip}
                aria-pressed={isSelected}
                onClick={() => handleMonthClick(monthLabel)}
                className={`py-1.5 sm:py-1 text-[11px] rounded transition-colors ${
                  isDisabled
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

        {grain === 'week' && (
          <div className="pt-2 border-t border-border space-y-1.5">
            <p className="text-[10px] font-semibold text-text-secondary uppercase tracking-wider">
              {weeksHeading}
            </p>
            {availableWeeks.length === 0 ? (
              <p className="text-[11px] text-text-secondary">{noWeeksLabel}</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1 max-h-32 overflow-y-auto">
                {availableWeeks.map((w) => {
                  const wAct = isPeriodActualized(w, 'week');
                  const isWSelected = selectedWeekSet.has(w);
                  const shortLabel = w.split(' ')[0];
                  return (
                    <button
                      key={w}
                      type="button"
                      disabled={wAct.actualized}
                      title={wAct.actualized ? wAct.tooltip : w}
                      aria-pressed={isWSelected}
                      onClick={() => handleWeekClick(w)}
                      className={`py-1.5 sm:py-1 px-1 text-[11px] rounded transition-colors tabular-nums ${
                        wAct.actualized
                          ? 'opacity-35 text-text-secondary bg-bg-subtle cursor-not-allowed'
                          : isWSelected
                            ? 'bg-primary-700 text-white font-semibold cursor-pointer'
                            : 'bg-surface text-text-primary border border-border hover:border-primary-700 hover:bg-primary-50 cursor-pointer'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {summaryText && (
          <p className="pt-1.5 border-t border-border text-[11px] font-medium text-text-primary">
            {summaryText}
          </p>
        )}
      </div>
    </div>
  );
};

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

  const driverOptions = useMemo(
    () => [
      { value: 'all', label: 'All drivers' },
      ...drivers.map((d) => ({ value: d.id, label: d.label })),
    ],
    [drivers]
  );

  const { drawerSection: dl } = labels.activity;

  const statusOptions = [
    { value: 'all', label: 'All statuses' },
    { value: 'enabled', label: 'Enabled' },
    { value: 'disabled', label: 'Disabled' },
  ];

  const typeOptions = [
    { value: 'all', label: dl.filterTypeAll },
    { value: 'risk', label: dl.typeRisk },
    { value: 'opportunity', label: dl.typeOpportunity },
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
              <PeriodRangePicker
                periodFrom={filters.periodFrom}
                periodTo={filters.periodTo}
                onChange={(periodFrom, periodTo) => onChange({ ...filters, periodFrom, periodTo })}
              />

              {/* Demand driver, Status & Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                <div className="sm:col-span-2">
                  <SingleFilterSelect
                    label={dl.filterTypeLabel}
                    options={typeOptions}
                    value={filters.roType}
                    onChange={(roType) => onChange({ ...filters, roType })}
                  />
                </div>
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
          {filters.roType !== 'all' && (
            <FilterChip
              label={`${dl.filterTypeLabel}: ${filters.roType === 'risk' ? dl.typeRisk : dl.typeOpportunity}`}
              onRemove={() => onChange({ ...filters, roType: 'all' })}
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
