import React, { useState, useEffect, useMemo } from 'react';
import { X, Megaphone, Sliders } from 'lucide-react';
import { labels } from '../../constants/labels';
import { APG_OPTIONS } from '../../constants/hierarchy';
import { ActivityKind, DemandDriverId, HierarchyNode, TimeGrain } from '../../types';
import { useActivities } from '../../hooks/useActivities';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import {
  clipRangeToForecast,
  getGrainPeriods,
  isPeriodActualized,
  periodToMonthYear,
} from '../../utils/dateRange';
import { formatCompactNumber } from '../../utils/formatters';
import { HierarchyTreePicker } from '../filters/HierarchyTreePicker';
import { FilterSelect } from '../filters/FilterSelect';
import {
  PeriodRangePicker,
  formatPeriodSummary,
  getBucketBounds,
  getWeeksForMonthRange,
  isBucketActualized,
  numToMonthLabel,
} from '../scenarios/ActivityFilterBar';
import { parseMonthToNum } from '../scenarios/activityHelpers';

const TIME_VIEW_OPTIONS = ['year', 'half', 'quarter', 'month', 'week'] as const;

function monthLabelToNum(label: string): number | null {
  return parseMonthToNum(label);
}

function getOverlappingPeriods(fromMonth: string, toMonth: string, grain: TimeGrain): string[] {
  const fromNum = monthLabelToNum(fromMonth);
  const toNum = monthLabelToNum(toMonth || fromMonth);
  if (fromNum === null || toNum === null) return [];
  const lo = Math.min(fromNum, toNum);
  const hi = Math.max(fromNum, toNum);

  const periods = getGrainPeriods(grain);
  return periods.filter((p) => {
    const startMy = periodToMonthYear(p, 'start');
    const endMy = periodToMonthYear(p, 'end');
    const pStart = monthLabelToNum(startMy);
    const pEnd = monthLabelToNum(endMy);
    if (pStart === null || pEnd === null) return false;
    return pEnd >= lo && pStart <= hi;
  });
}

function hasAnyForecastBucket(grain: TimeGrain): boolean {
  return getGrainPeriods(grain).some((p) => !isPeriodActualized(p, grain).actualized);
}

function snapRangeToGrain(
  fromMonth: string,
  toMonth: string,
  grain: TimeGrain
): { from: string; to: string; weeks: string[] } {
  if (!fromMonth) return { from: '', to: '', weeks: [] };
  const fromNum = monthLabelToNum(fromMonth);
  const toNum = monthLabelToNum(toMonth || fromMonth);
  if (fromNum === null || toNum === null) return { from: '', to: '', weeks: [] };
  const lo = Math.min(fromNum, toNum);
  const hi = Math.max(fromNum, toNum);

  if (grain === 'week') {
    const normFrom = numToMonthLabel(lo);
    const normTo = lo === hi ? '' : numToMonthLabel(hi);
    const validWeeks = getWeeksForMonthRange(normFrom, normTo || normFrom).filter(
      (w) => !isPeriodActualized(w, 'week').actualized
    );
    return { from: normFrom, to: normTo, weeks: validWeeks };
  }

  if (grain === 'month') {
    let firstValid: number | null = null;
    let lastValid: number | null = null;
    for (let n = lo; n <= hi; n += 1) {
      if (!isPeriodActualized(numToMonthLabel(n), 'month').actualized) {
        if (firstValid === null) firstValid = n;
        lastValid = n;
      }
    }
    if (firstValid === null || lastValid === null) return { from: '', to: '', weeks: [] };
    return {
      from: numToMonthLabel(firstValid),
      to: firstValid === lastValid ? '' : numToMonthLabel(lastValid),
      weeks: [],
    };
  }

  // Coarse grains: quarter, half, year
  const bStart = getBucketBounds(lo, grain).start;
  const bEnd = getBucketBounds(hi, grain).end;
  if (!isBucketActualized(bStart, bEnd)) {
    return { from: numToMonthLabel(bStart), to: numToMonthLabel(bEnd), weeks: [] };
  }

  const bucketStep = grain === 'year' ? 12 : grain === 'half' ? 6 : 3;
  const validInSpan: Array<{ start: number; end: number }> = [];
  for (let s = bStart; s <= bEnd; s += bucketStep) {
    const e = s + bucketStep - 1;
    if (!isBucketActualized(s, e)) validInSpan.push({ start: s, end: e });
  }
  if (validInSpan.length > 0) {
    return {
      from: numToMonthLabel(validInSpan[0].start),
      to: numToMonthLabel(validInSpan[validInSpan.length - 1].end),
      weeks: [],
    };
  }

  // Nearest valid forecast bucket in the data range
  const candidates = getGrainPeriods(grain)
    .map((p) => {
      const s = monthLabelToNum(periodToMonthYear(p, 'start'));
      const e = monthLabelToNum(periodToMonthYear(p, 'end'));
      return s !== null && e !== null && !isBucketActualized(s, e) ? { start: s, end: e } : null;
    })
    .filter((b): b is { start: number; end: number } => b !== null);

  if (candidates.length === 0) return { from: '', to: '', weeks: [] };

  const targetMid = (lo + hi) / 2;
  candidates.sort((a, b) => Math.abs((a.start + a.end) / 2 - targetMid) - Math.abs((b.start + b.end) / 2 - targetMid));
  return {
    from: numToMonthLabel(candidates[0].start),
    to: numToMonthLabel(candidates[0].end),
    weeks: [],
  };
}

interface ActivityDetailsModalProps {
  isOpen: boolean;
  isHidden?: boolean;
  onClose: () => void;
  onChangeScope?: () => void;
  hierarchyNodes: HierarchyNode[];
  initialKind?: ActivityKind;
}

export const ActivityDetailsModal: React.FC<ActivityDetailsModalProps> = ({
  isOpen,
  isHidden = false,
  onClose,
  hierarchyNodes,
  initialKind = 'activity',
}) => {
  const { detailsModal: l } = labels.activity;
  const { drivers, previewActivity } = useActivities();
  const {
    productLevel,
    timeGrain,
    measure,
    currency,
    scope,
    apg,
    setActivityDraft,
    confirmActivityScope,
  } = useViewStore();
  const { appliedFilters } = useFilterStore();

  const [kind, setKind] = useState<ActivityKind>(initialKind);
  const [name, setName] = useState('');
  const [driverId, setDriverId] = useState<DemandDriverId | ''>('');
  const [notes, setNotes] = useState('');

  // Inline scope & time grain state
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedApgs, setSelectedApgs] = useState<string[]>([]);
  const [periodFrom, setPeriodFrom] = useState('');
  const [periodTo, setPeriodTo] = useState('');
  const [selectedWeeks, setSelectedWeeks] = useState<string[]>([]);
  const [selectedTimeGrain, setSelectedTimeGrain] = useState<TimeGrain>(timeGrain);

  // Change % and R/O fields
  const [roType, setRoType] = useState<'opportunity' | 'risk'>('opportunity');
  const [likelihoodInput, setLikelihoodInput] = useState('');
  const [changePctInput, setChangePctInput] = useState('');

  // Live preview state
  const [previewDelta, setPreviewDelta] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Validation errors
  const [error, setError] = useState<string | null>(null);
  const [driverError, setDriverError] = useState<string | null>(null);
  const [periodError, setPeriodError] = useState<string | null>(null);
  const [likelihoodError, setLikelihoodError] = useState<string | null>(null);
  const [changePctError, setChangePctError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setKind(initialKind);
    setName('');
    setDriverId('');
    setNotes('');
    setSelectedNodeIds(scope);
    setSelectedApgs(apg);
    setRoType('opportunity');
    setLikelihoodInput('');
    setChangePctInput('');
    setPreviewDelta(null);
    setPreviewLoading(false);
    setError(null);
    setDriverError(null);
    setPeriodError(null);
    setLikelihoodError(null);
    setChangePctError(null);

    const startMonth = periodToMonthYear(appliedFilters.startDate, 'start');
    const endMonth = periodToMonthYear(appliedFilters.endDate, 'end');
    const clipped = clipRangeToForecast(startMonth, endMonth, 'month');
    const initFrom = clipped.hasForecast ? clipped.clippedFrom : '';
    const initTo = clipped.hasForecast
      ? clipped.clippedTo === clipped.clippedFrom
        ? ''
        : clipped.clippedTo
      : '';
    const nextGrain = hasAnyForecastBucket(timeGrain) ? timeGrain : 'month';
    const snapped = snapRangeToGrain(initFrom, initTo, nextGrain);
    setSelectedTimeGrain(nextGrain);
    setPeriodFrom(snapped.from);
    setPeriodTo(snapped.to);
    setSelectedWeeks(snapped.weeks);
  }, [isOpen, initialKind]); // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveScopePeriods = useMemo(() => {
    if (selectedTimeGrain === 'week' && selectedWeeks.length > 0) {
      return selectedWeeks.filter((w) => !isPeriodActualized(w, 'week').actualized);
    }
    if (!periodFrom) return [];
    const overlapping = getOverlappingPeriods(periodFrom, periodTo || periodFrom, selectedTimeGrain);
    return overlapping.filter((p) => !isPeriodActualized(p, selectedTimeGrain).actualized);
  }, [periodFrom, periodTo, selectedTimeGrain, selectedWeeks]);

  const periodSummary = useMemo(
    () => formatPeriodSummary(periodFrom, periodTo, selectedTimeGrain, selectedWeeks),
    [periodFrom, periodTo, selectedTimeGrain, selectedWeeks]
  );

  const effectiveNodeIds = useMemo(() => {
    if (selectedNodeIds.length > 0) return selectedNodeIds;
    return hierarchyNodes.filter((n) => n.level === productLevel).map((n) => n.id);
  }, [selectedNodeIds, hierarchyNodes, productLevel]);

  const parsedSignedPct = useMemo((): number | null => {
    const trimmed = changePctInput.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return null;
    if (kind === 'adjustment') {
      if (num < 0) return null;
      return roType === 'risk' ? -Math.abs(num) : Math.abs(num);
    }
    return num;
  }, [changePctInput, kind, roType]);

  const parsedLikelihood = useMemo((): number | null => {
    if (kind !== 'adjustment') return null;
    const trimmed = likelihoodInput.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 100) return null;
    return num;
  }, [kind, likelihoodInput]);

  const weightedImpact = useMemo((): number | null => {
    if (kind !== 'adjustment' || parsedSignedPct === null || parsedLikelihood === null) {
      return null;
    }
    return parsedSignedPct * (parsedLikelihood / 100);
  }, [kind, parsedSignedPct, parsedLikelihood]);

  // Debounced live preview of total volume change
  useEffect(() => {
    if (!isOpen || parsedSignedPct === null || parsedSignedPct === 0 || effectiveScopePeriods.length === 0) {
      setPreviewDelta(null);
      setPreviewLoading(false);
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);
    const timer = setTimeout(async () => {
      try {
        const byPeriod = Object.fromEntries(effectiveScopePeriods.map((p) => [p, parsedSignedPct]));
        const res = await previewActivity({
          scope: {
            productLevel,
            nodeIds: effectiveNodeIds,
            apgs: selectedApgs,
            timeGrain: selectedTimeGrain,
            monthRange: {
              from: effectiveScopePeriods[0],
              to: effectiveScopePeriods[effectiveScopePeriods.length - 1],
            },
          },
          inputLevel: productLevel,
          uplift: {
            mode: 'pct',
            sameInAllPeriods: false,
            byPeriod,
            byRow: {},
          },
          overrides: [],
          measure,
        });
        if (!cancelled) {
          setPreviewDelta(res.delta?.total ?? 0);
        }
      } catch {
        if (!cancelled) setPreviewDelta(null);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isOpen,
    parsedSignedPct,
    effectiveScopePeriods,
    effectiveNodeIds,
    selectedApgs,
    selectedTimeGrain,
    productLevel,
    measure,
    previewActivity,
  ]);

  if (!isOpen || isHidden) return null;

  const measureUnitLabel =
    measure === 'value' ? l.measureUnits.value : measure === 'cases' ? l.measureUnits.cases : l.measureUnits.units;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    let hasError = false;

    if (!trimmed) {
      setError(l.nameRequired);
      hasError = true;
    }
    if (!driverId) {
      setDriverError(l.driverRequired);
      hasError = true;
    }
    if (effectiveScopePeriods.length === 0) {
      setPeriodError(l.periodRequired);
      hasError = true;
    }

    let likelihoodValue: number | undefined;
    if (kind === 'adjustment') {
      const trimmedLikelihood = likelihoodInput.trim();
      const parsedLikelihood = trimmedLikelihood === '' ? NaN : Number(trimmedLikelihood);
      if (!Number.isFinite(parsedLikelihood) || parsedLikelihood < 0 || parsedLikelihood > 100) {
        setLikelihoodError(l.likelihoodRequired);
        hasError = true;
      } else {
        likelihoodValue = parsedLikelihood;
      }
    }

    const trimmedPct = changePctInput.trim();
    let signedPct = 0;
    if (kind === 'activity') {
      if (trimmedPct === '') {
        setChangePctError(l.changePctRequiredError);
        hasError = true;
      } else {
        const num = Number(trimmedPct);
        if (!Number.isFinite(num)) {
          setChangePctError(l.changePctInvalidError);
          hasError = true;
        } else if (num === 0) {
          setChangePctError(l.changePctNonZeroError);
          hasError = true;
        } else {
          signedPct = num;
        }
      }
    } else if (trimmedPct !== '') {
      const num = Number(trimmedPct);
      if (!Number.isFinite(num)) {
        setChangePctError(l.changePctInvalidError);
        hasError = true;
      } else if (num < 0) {
        setChangePctError(l.changePctPositiveError);
        hasError = true;
      } else {
        signedPct = roType === 'risk' ? -Math.abs(num) : Math.abs(num);
      }
    }

    if (hasError || !driverId) return;

    const byPeriod =
      signedPct !== 0
        ? Object.fromEntries(effectiveScopePeriods.map((p) => [p, signedPct]))
        : {};

    setActivityDraft({
      kind,
      name: trimmed,
      driverIds: [driverId],
      notes: notes.trim(),
      scope: null,
      inputLevel: null,
      uplift: {
        mode: 'pct',
        sameInAllPeriods: false,
        byPeriod,
        byRow: {},
      },
      overrides: [],
      roType: kind === 'adjustment' ? roType : (signedPct < 0 ? 'risk' : 'opportunity'),
      ...(likelihoodValue !== undefined ? { likelihood: likelihoodValue } : {}),
    });

    confirmActivityScope(
      {
        productLevel,
        nodeIds: effectiveNodeIds,
        apgs: selectedApgs,
        timeGrain: selectedTimeGrain,
        monthRange: {
          from: effectiveScopePeriods[0],
          to: effectiveScopePeriods[effectiveScopePeriods.length - 1],
        },
      },
      productLevel
    );
    onClose();
  };

  const HeaderIcon = kind === 'adjustment' ? Sliders : Megaphone;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
      <div className="bg-surface border border-border rounded-card shadow-lg w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <HeaderIcon className="w-4 h-4 text-primary-700" />
            <h2 className="text-base font-semibold text-text-primary">{l.titleByKind[kind]}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
            aria-label={l.cancel}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body + sticky footer */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
            {/* Kind selector */}
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1.5">
                {l.typeLabel}
              </label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={l.typeLabel}>
                {(['activity', 'adjustment'] as const).map((option) => {
                  const active = kind === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setKind(option);
                        setLikelihoodError(null);
                        setChangePctError(null);
                      }}
                      className={`px-3 py-2 text-xs font-semibold rounded-card border transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary-50 text-primary-700 border-primary-400'
                          : 'bg-surface text-text-secondary border-border hover:bg-bg-subtle'
                      }`}
                    >
                      {l.typeOptions[option]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Name */}
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">
                {l.nameLabel} <span className="text-negative">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={l.namePlaceholderByKind[kind]}
                autoFocus
                className="w-full px-3 py-2 text-sm border border-border rounded-card bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              {error && <p className="text-xs text-negative mt-1">{error}</p>}
            </div>

            {/* Demand driver */}
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1.5">
                {l.driversLabel} <span className="text-negative">*</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 border border-border rounded-card bg-bg-subtle/40">
                {drivers.map((d) => {
                  const checked = driverId === d.id;
                  return (
                    <label
                      key={d.id}
                      className="flex items-center gap-2 text-xs text-text-primary cursor-pointer py-1 px-1.5 rounded hover:bg-bg-subtle"
                    >
                      <input
                        type="radio"
                        name="demandDriver"
                        checked={checked}
                        onChange={() => {
                          setDriverId(d.id);
                          if (driverError) setDriverError(null);
                        }}
                        className="border-border text-primary-700 focus:ring-primary-500"
                      />
                      <span className="truncate">{d.label}</span>
                    </label>
                  );
                })}
              </div>
              {driverError && <p className="text-xs text-negative mt-1">{driverError}</p>}
            </div>

            {/* Inline scope pickers (Product, Customer, Period, Time view) */}
            <div className="p-3 border border-border rounded-card bg-bg-subtle/30 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary uppercase tracking-wider mb-1">
                  {l.productLabel}
                </label>
                <HierarchyTreePicker
                  nodes={hierarchyNodes}
                  value={selectedNodeIds}
                  onChange={setSelectedNodeIds}
                  placeholder={l.searchProducts}
                />
              </div>

              <FilterSelect
                label={l.customerLabel}
                options={APG_OPTIONS as unknown as string[]}
                selected={selectedApgs}
                onChange={setSelectedApgs}
                allLabel={l.allApgs}
              />

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary uppercase tracking-wider mb-1.5">
                  {l.timeViewLabel}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1" role="radiogroup" aria-label={l.timeViewLabel}>
                  {TIME_VIEW_OPTIONS.map((g) => {
                    const disabled = !hasAnyForecastBucket(g);
                    const active = selectedTimeGrain === g && !disabled;
                    return (
                      <button
                        key={g}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={disabled}
                        title={disabled ? l.timeViewActualizedTooltip : l.timeViewOptions[g]}
                        onClick={() => {
                          if (g === selectedTimeGrain) return;
                          const snapped = snapRangeToGrain(periodFrom, periodTo, g);
                          setSelectedTimeGrain(g);
                          setPeriodFrom(snapped.from);
                          setPeriodTo(snapped.to);
                          setSelectedWeeks(snapped.weeks);
                          if (periodError) setPeriodError(null);
                        }}
                        className={`py-1.5 px-1 text-[11px] font-medium rounded-card border transition-colors ${
                          disabled
                            ? 'opacity-35 bg-bg-subtle text-text-secondary border-border cursor-not-allowed'
                            : active
                              ? 'bg-primary-700 text-white border-primary-700 font-semibold cursor-pointer'
                              : 'bg-surface text-text-primary border-border hover:border-primary-400 hover:bg-primary-50 cursor-pointer'
                        }`}
                      >
                        {l.timeViewOptions[g]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <PeriodRangePicker
                label={l.periodLabel}
                periodFrom={periodFrom}
                periodTo={periodTo}
                grain={selectedTimeGrain}
                selectedWeeks={selectedWeeks}
                onWeeksChange={(weeks) => {
                  setSelectedWeeks(weeks);
                  if (periodError) setPeriodError(null);
                }}
                summaryText={periodSummary}
                clearLabel={l.periodClear}
                prevYearLabel={l.periodPrevYear}
                nextYearLabel={l.periodNextYear}
                weeksHeading={l.periodWeeksHeading}
                noWeeksLabel={l.periodNoWeeks}
                actualizedBucketTooltip={l.periodActualizedBucketTooltip}
                onChange={(from, to) => {
                  setPeriodFrom(from);
                  setPeriodTo(to);
                  if (selectedTimeGrain === 'week') {
                    const nextWeeks = from
                      ? getWeeksForMonthRange(from, to || from).filter(
                          (w) => !isPeriodActualized(w, 'week').actualized
                        )
                      : [];
                    setSelectedWeeks(nextWeeks);
                  }
                  if (periodError) setPeriodError(null);
                }}
              />
              {periodError && <p className="text-xs text-negative -mt-2">{periodError}</p>}
            </div>

            {/* R/O specific fields: Type & Likelihood */}
            {kind === 'adjustment' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1.5">
                    {l.roTypeLabel}
                  </label>
                  <div className="grid grid-cols-2 items-stretch gap-2" role="radiogroup" aria-label={l.roTypeLabel}>
                    {(['opportunity', 'risk'] as const).map((option) => {
                      const active = roType === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setRoType(option)}
                          className={`flex items-center justify-center h-full min-h-[38px] px-2.5 py-2 text-xs font-semibold leading-tight text-center rounded-card border transition-colors cursor-pointer ${
                            active
                              ? option === 'opportunity'
                                ? 'bg-positive-bg text-positive border-positive/50'
                                : 'bg-negative-bg text-negative border-negative/50'
                              : 'bg-surface text-text-secondary border-border hover:bg-bg-subtle'
                          }`}
                        >
                          {l.roTypeOptions[option]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    {l.likelihoodLabel} <span className="text-negative">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={likelihoodInput}
                    onChange={(e) => {
                      setLikelihoodInput(e.target.value);
                      if (likelihoodError) setLikelihoodError(null);
                    }}
                    placeholder={l.likelihoodPlaceholder}
                    className="w-full px-3 py-2 text-sm border border-border rounded-card bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 tabular-nums"
                  />
                  <p className="text-[11px] text-text-secondary mt-1">{l.likelihoodHelper}</p>
                  {likelihoodError && <p className="text-xs text-negative mt-1">{likelihoodError}</p>}
                </div>
              </div>
            )}

            {/* Change % + live preview */}
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1">
                <label className="text-xs font-semibold text-text-primary">
                  {kind === 'adjustment' ? l.changePctLabelRo : l.changePctLabel}
                  {kind === 'activity' && <span className="text-negative"> *</span>}
                </label>
                {kind === 'adjustment' && (
                  <span className="text-[11px] text-text-secondary">
                    {l.changePctPositiveHint}
                  </span>
                )}
              </div>
              <input
                type="number"
                step="any"
                min={kind === 'adjustment' ? 0 : undefined}
                value={changePctInput}
                onChange={(e) => {
                  setChangePctInput(e.target.value);
                  if (changePctError) setChangePctError(null);
                }}
                placeholder={kind === 'adjustment' ? l.changePctPositivePlaceholder : l.changePctPlaceholder}
                className="w-full px-3 py-2 text-sm border border-border rounded-card bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 tabular-nums"
              />
              {kind === 'activity' && (
                <p className="text-[11px] text-text-secondary mt-1">{l.changePctHint}</p>
              )}
              {changePctError && <p className="text-xs text-negative mt-1">{changePctError}</p>}

              {kind === 'adjustment' && parsedSignedPct !== null && parsedSignedPct !== 0 && (() => {
                const isPositive = parsedSignedPct > 0;
                const isNegative = parsedSignedPct < 0;
                const toneClass = isPositive
                  ? 'text-positive'
                  : isNegative
                    ? 'text-negative'
                    : 'text-text-primary';
                const bgClass = isPositive
                  ? 'bg-positive-bg'
                  : isNegative
                    ? 'bg-negative-bg'
                    : 'bg-bg-subtle';
                const formatSignedPct = (val: number) =>
                  val > 0
                    ? `+${val.toFixed(1)}%`
                    : val < 0
                      ? `−${Math.abs(val).toFixed(1)}%`
                      : '0.0%';
                const formatSignedVol = (val: number) => {
                  const formatted = formatCompactNumber(val, { measure, currency, withSign: true }).replace(/^-/, '−');
                  return `${formatted}${measure !== 'value' ? ` ${measureUnitLabel}` : ''}`;
                };
                const weightedDelta =
                  previewDelta !== null && parsedLikelihood !== null
                    ? previewDelta * (parsedLikelihood / 100)
                    : null;

                return (
                  <div className={`mt-2 px-3 py-2 rounded-card ${bgClass} space-y-1 text-xs leading-5`}>
                    <p className="flex flex-wrap items-baseline gap-x-1">
                      <span className="text-text-secondary">{l.impactIfHappensLabel}</span>
                      <span className={`font-semibold tabular-nums ${previewLoading ? 'text-text-secondary' : toneClass}`}>
                        {previewLoading
                          ? `${l.previewLoading} (${formatSignedPct(parsedSignedPct)})`
                          : previewDelta !== null
                            ? `${formatSignedVol(previewDelta)} (${formatSignedPct(parsedSignedPct)})`
                            : formatSignedPct(parsedSignedPct)}
                      </span>
                    </p>
                    {parsedLikelihood !== null && weightedImpact !== null && (
                      <p className="flex flex-wrap items-baseline gap-x-1">
                        <span className="text-text-secondary">{l.weightedAtLikelihoodLabel(parsedLikelihood)}</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            previewLoading
                              ? 'text-text-secondary'
                              : weightedImpact > 0
                                ? 'text-positive'
                                : weightedImpact < 0
                                  ? 'text-negative'
                                  : 'text-text-primary'
                          }`}
                        >
                          {previewLoading
                            ? `${l.previewLoading} (${formatSignedPct(weightedImpact)})`
                            : weightedDelta !== null
                              ? `${formatSignedVol(weightedDelta)} (${formatSignedPct(weightedImpact)})`
                              : formatSignedPct(weightedImpact)}
                        </span>
                      </p>
                    )}
                  </div>
                );
              })()}

              {kind === 'activity' &&
                parsedSignedPct !== null &&
                parsedSignedPct !== 0 &&
                effectiveScopePeriods.length > 0 &&
                (previewLoading || previewDelta !== null) && (
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-1 text-xs leading-5">
                    <span className="text-text-secondary">{l.previewLabel}</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        previewLoading
                          ? 'text-text-secondary'
                          : previewDelta !== null && previewDelta > 0
                            ? 'text-positive'
                            : previewDelta !== null && previewDelta < 0
                              ? 'text-negative'
                              : 'text-text-primary'
                      }`}
                    >
                      {previewLoading
                        ? l.previewLoading
                        : `${formatCompactNumber(previewDelta!, { measure, currency, withSign: true }).replace(/^-/, '−')}${measure !== 'value' ? ` ${measureUnitLabel}` : ''}`}
                    </span>
                  </p>
                )}
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">
                {l.notesLabel}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={l.notesPlaceholder}
                className="w-full px-3 py-2 text-sm border border-border rounded-card bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
              />
            </div>
          </div>

          {/* Sticky footer */}
          <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-2.5 border-t border-border bg-surface">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-sm font-medium text-text-secondary bg-surface border border-border rounded-card hover:bg-bg-subtle cursor-pointer"
            >
              {l.cancel}
            </button>
            <button
              type="submit"
              disabled={effectiveScopePeriods.length === 0}
              className="px-4 py-1.5 text-sm font-semibold text-white bg-primary-700 rounded-card hover:bg-primary-900 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {l.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
