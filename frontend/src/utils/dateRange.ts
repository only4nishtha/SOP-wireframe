import { TimeGrain, DataRange } from '../types';

export const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const DATA_RANGE: DataRange = {
  start: '2025-01',
  end: '2027-12',
};

/** Actuals cut-off date (mirrors backend ACTUALS_CUTOFF); periods ending before this are actualized. */
export const ACTUALS_CUTOFF = '2026-11-17';

let currentDataRange: DataRange = { ...DATA_RANGE };

export function getDataRange(): DataRange {
  return currentDataRange;
}

export function computeYears(range: DataRange = currentDataRange): number[] {
  const startYear = parseInt(range.start.split('-')[0], 10);
  const endYear = parseInt(range.end.split('-')[0], 10);
  const years: number[] = [];
  for (let y = startYear; y <= endYear; y++) {
    years.push(y);
  }
  return years;
}

export const YEARS: number[] = computeYears();

export function getWeeksInYear(year: number): number {
  const d = new Date(year, 11, 31);
  const day = d.getDay();
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  return day === 4 || (day === 3 && isLeap) ? 53 : 52;
}

function buildGrainPeriods(years: number[]): Record<string, string[]> {
  return {
    year: years.map((y) => `FY${y}`),
    half: years.flatMap((y) => [`H1 ${y}`, `H2 ${y}`]),
    quarter: years.flatMap((y) => [`Q1 ${y}`, `Q2 ${y}`, `Q3 ${y}`, `Q4 ${y}`]),
    month: years.flatMap((y) => MONTHS.map((m) => `${m} ${y}`)),
    week: years.flatMap((y) => {
      const count = getWeeksInYear(y);
      return Array.from({ length: count }, (_, i) => `W${String(i + 1).padStart(2, '0')} ${y}`);
    }),
  };
}

let GRAIN_PERIODS: Record<string, string[]> = buildGrainPeriods(YEARS);

export function setDataRange(range: DataRange) {
  if (range && range.start && range.end) {
    currentDataRange = { ...range };
    YEARS.length = 0;
    YEARS.push(...computeYears(currentDataRange));
    GRAIN_PERIODS = buildGrainPeriods(YEARS);
  }
}

export function normalizeGrain(grain?: string): string {
  if (!grain) return 'month';
  const g = grain.toLowerCase().trim();
  if (g === 'half' || g === 'half-year' || g === 'half_year') return 'half';
  return g;
}

export function getGrainPeriods(grain?: TimeGrain | string): string[] {
  const g = normalizeGrain(grain);
  return GRAIN_PERIODS[g] || GRAIN_PERIODS.month;
}

export function normalizeDateInput(d: string): string {
  return d
    .replace(/\bFY25\b/g, 'FY2025')
    .replace(/\bFY26\b/g, 'FY2026')
    .replace(/\bFY27\b/g, 'FY2027')
    .replace(/\b25\b/g, '2025')
    .replace(/\b26\b/g, '2026')
    .replace(/\b27\b/g, '2027')
    .trim();
}

export function getDefaultRangeForGrain(grain?: TimeGrain | string): {
  from: string;
  to: string;
  range: [number, number];
} {
  const g = normalizeGrain(grain);
  const periods = getGrainPeriods(g);
  const currentYear = YEARS.includes(2026) ? 2026 : YEARS[0];

  let from = periods[0];
  let to = periods[periods.length - 1];

  if (g === 'year') {
    from = `FY${YEARS[0]}`;
    to = `FY${YEARS[YEARS.length - 1]}`;
  } else if (g === 'half') {
    from = `H1 ${currentYear}`;
    to = `H2 ${currentYear}`;
  } else if (g === 'quarter') {
    from = `Q1 ${currentYear}`;
    to = `Q4 ${currentYear}`;
  } else if (g === 'month') {
    from = `Jan ${currentYear}`;
    to = `Dec ${currentYear}`;
  } else if (g === 'week') {
    from = `W40 ${currentYear}`;
    to = `W${getWeeksInYear(currentYear)} ${currentYear}`;
  }

  let startIdx = periods.indexOf(from);
  let endIdx = periods.indexOf(to);
  if (startIdx < 0) startIdx = 0;
  if (endIdx < 0) endIdx = periods.length - 1;
  if (startIdx > endIdx) [startIdx, endIdx] = [endIdx, startIdx];

  // 104-period clamp
  if (endIdx - startIdx + 1 > 104) {
    endIdx = startIdx + 103;
  }

  return {
    from: periods[startIdx],
    to: periods[endIdx],
    range: [startIdx, endIdx],
  };
}

export function monthIndexToDateString(index: number, grain?: TimeGrain | string): string {
  if (grain) {
    const periods = getGrainPeriods(grain);
    const clamped = Math.max(0, Math.min(periods.length - 1, index));
    return periods[clamped];
  }
  const startYear = parseInt(currentDataRange.start.split('-')[0], 10);
  const maxMonths = YEARS.length * 12 - 1;
  const clamped = Math.max(0, Math.min(maxMonths, index));
  const year = startYear + Math.floor(clamped / 12);
  const month = MONTHS[clamped % 12];
  return `${month} ${year}`;
}

export function dateStringToMonthIndex(dateString: string, grain?: TimeGrain | string): number {
  if (grain) {
    const periods = getGrainPeriods(grain);
    const norm = normalizeDateInput(dateString);
    const idx = periods.indexOf(norm);
    if (idx >= 0) return idx;
    const directIdx = periods.indexOf(dateString.trim());
    if (directIdx >= 0) return directIdx;
    const def = getDefaultRangeForGrain(grain);
    return def.range[0];
  }

  const parts = dateString.trim().split(' ');
  const startYear = parseInt(currentDataRange.start.split('-')[0], 10);
  if (parts.length < 2) return 12;
  const month = parts[0];
  let year = parseInt(parts[1], 10);
  if (year < 100) year += 2000;
  const monthIdx = MONTHS.indexOf(month);
  if (monthIdx === -1 || isNaN(year)) return 12;
  const yearOffset = Math.max(0, year - startYear);
  return yearOffset * 12 + monthIdx;
}

function expandShortYear(y: string): number {
  const num = parseInt(y, 10);
  return num < 100 ? 2000 + num : num;
}

export function periodToMonthYear(period: string, boundary: 'start' | 'end'): string {
  const norm = normalizeDateInput(period.trim());

  const fyMatch = norm.match(/^FY(\d{2,4})$/i);
  if (fyMatch) {
    const yr = expandShortYear(fyMatch[1]);
    return `${boundary === 'start' ? 'Jan' : 'Dec'} ${yr}`;
  }

  const halfMatch = norm.match(/^H([12])\s+(\d{2,4})$/i);
  if (halfMatch) {
    const h = parseInt(halfMatch[1], 10);
    const yr = expandShortYear(halfMatch[2]);
    const monthIdx = boundary === 'start' ? (h === 1 ? 0 : 6) : (h === 1 ? 5 : 11);
    return `${MONTHS[monthIdx]} ${yr}`;
  }

  const qMatch = norm.match(/^Q([1-4])\s+(\d{2,4})$/i);
  if (qMatch) {
    const q = parseInt(qMatch[1], 10);
    const yr = expandShortYear(qMatch[2]);
    const monthIdx = boundary === 'start' ? (q - 1) * 3 : q * 3 - 1;
    return `${MONTHS[monthIdx]} ${yr}`;
  }

  const weekMatch = norm.match(/^W(\d{1,2})\s+(\d{2,4})$/i);
  if (weekMatch) {
    const weekNum = parseInt(weekMatch[1], 10);
    const yr = expandShortYear(weekMatch[2]);
    const jan4 = new Date(Date.UTC(yr, 0, 4));
    const jan4Day = (jan4.getUTCDay() + 6) % 7;
    const mon1 = new Date(jan4.getTime() - jan4Day * 86400000);
    const offsetDays = (weekNum - 1) * 7 + (boundary === 'end' ? 6 : 0);
    const target = new Date(mon1.getTime() + offsetDays * 86400000);
    return `${MONTHS[target.getUTCMonth()]} ${target.getUTCFullYear()}`;
  }

  const monthMatch = norm.match(/^([A-Za-z]{3})\s+(\d{2,4})$/);
  if (monthMatch) {
    const m = monthMatch[1].charAt(0).toUpperCase() + monthMatch[1].slice(1, 3).toLowerCase();
    const yr = expandShortYear(monthMatch[2]);
    if (MONTHS.includes(m)) return `${m} ${yr}`;
  }

  return norm;
}

export interface FormattedAppliedRange {
  start: string;
  end: string;
  rangeText: string;
  totalText: string;
  grainLabel: string;
  periodCount: number;
  timeCardText: string;
}

export function formatAppliedRange(
  startDate?: string,
  endDate?: string,
  grain?: TimeGrain | string,
): FormattedAppliedRange {
  const g = normalizeGrain(grain);
  const def = getDefaultRangeForGrain(g);
  const periods = getGrainPeriods(g);

  const rawFrom = normalizeDateInput(startDate?.trim() || def.from);
  const rawTo = normalizeDateInput(endDate?.trim() || rawFrom || def.to);

  let startIdx = periods.indexOf(rawFrom);
  let endIdx = periods.indexOf(rawTo);
  if (startIdx < 0) startIdx = def.range[0];
  if (endIdx < 0) endIdx = def.range[1];
  const periodCount = Math.abs(endIdx - startIdx) + 1;

  const start = periodToMonthYear(rawFrom, 'start');
  const end = periodToMonthYear(rawTo, 'end');
  const rangeText = `${start} – ${end}`;
  const totalText = `Total for ${rangeText}`;
  const grainLabel = g === 'half' ? 'Half-year' : g.charAt(0).toUpperCase() + g.slice(1);
  const periodWord = periodCount === 1 ? 'period' : 'periods';
  const timeCardText = `${rangeText} · ${grainLabel} · ${periodCount} ${periodWord}`;

  return {
    start,
    end,
    rangeText,
    totalText,
    grainLabel,
    periodCount,
    timeCardText,
  };
}

function monthYearToYm(monthYear: string): string | null {
  const parts = monthYear.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const mIdx = MONTHS.indexOf(parts[0]);
  if (mIdx < 0) return null;
  const yr = expandShortYear(parts[1]);
  return `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
}

function weekEndIso(period: string): string | null {
  const norm = normalizeDateInput(period.trim());
  const weekMatch = norm.match(/^W(\d{1,2})\s+(\d{2,4})$/i);
  if (!weekMatch) return null;
  const weekNum = parseInt(weekMatch[1], 10);
  const yr = expandShortYear(weekMatch[2]);
  const jan4 = new Date(Date.UTC(yr, 0, 4));
  const jan4Day = (jan4.getUTCDay() + 6) % 7;
  const mon1 = new Date(jan4.getTime() - jan4Day * 86400000);
  const endTarget = new Date(mon1.getTime() + ((weekNum - 1) * 7 + 6) * 86400000);
  return endTarget.toISOString().slice(0, 10);
}

/**
 * Returns whether a period is actualized (or at coarse grains, contains any actualized month)
 * derived from ACTUALS_CUTOFF.
 */
export function isPeriodActualized(
  period: string,
  grain: TimeGrain | string = 'month'
): { actualized: boolean; tooltip?: string } {
  const g = normalizeGrain(grain);
  const cutoffYm = ACTUALS_CUTOFF.slice(0, 7); // '2026-11'

  if (g === 'week') {
    const endIso = weekEndIso(period);
    if (endIso && endIso < ACTUALS_CUTOFF) {
      return { actualized: true, tooltip: 'Actualized' };
    }
    return { actualized: false };
  }

  if (g === 'month') {
    const startMy = periodToMonthYear(period, 'start');
    const ym = monthYearToYm(startMy);
    if (ym && ym < cutoffYm) {
      return { actualized: true, tooltip: 'Actualized' };
    }
    return { actualized: false };
  }

  // Coarse grains: quarter, half, year
  const startMy = periodToMonthYear(period, 'start');
  const startYm = monthYearToYm(startMy);
  if (startYm && startYm < cutoffYm) {
    return {
      actualized: true,
      tooltip: 'Contains actualized months – switch to Month',
    };
  }
  return { actualized: false };
}

export function isYearFullyActualized(
  year: number,
  grain: TimeGrain | string = 'month'
): { actualized: boolean; tooltip?: string } {
  const g = normalizeGrain(grain);
  const periods = getGrainPeriods(g).filter((p) => {
    const norm = normalizeDateInput(p);
    return norm.endsWith(String(year));
  });
  if (periods.length === 0) return { actualized: false };
  const results = periods.map((p) => isPeriodActualized(p, g));
  if (results.every((r) => r.actualized)) {
    return { actualized: true, tooltip: results[0]?.tooltip };
  }
  return { actualized: false };
}

export function clipRangeToForecast(
  from: string,
  to: string,
  grain: TimeGrain | string = 'month'
): {
  clippedFrom: string;
  clippedTo: string;
  wasClipped: boolean;
  hasForecast: boolean;
} {
  const g = normalizeGrain(grain);
  const periods = getGrainPeriods(g);
  const normFrom = normalizeDateInput(from);
  const normTo = normalizeDateInput(to);
  let startIdx = periods.indexOf(normFrom);
  let endIdx = periods.indexOf(normTo);
  if (startIdx < 0) startIdx = 0;
  if (endIdx < 0) endIdx = periods.length - 1;
  if (startIdx > endIdx) [startIdx, endIdx] = [endIdx, startIdx];

  const slice = periods.slice(startIdx, endIdx + 1);
  const forecastSlice = slice.filter((p) => !isPeriodActualized(p, g).actualized);
  if (forecastSlice.length === 0) {
    return {
      clippedFrom: periods[startIdx],
      clippedTo: periods[endIdx],
      wasClipped: true,
      hasForecast: false,
    };
  }
  const clippedFrom = forecastSlice[0];
  const clippedTo = forecastSlice[forecastSlice.length - 1];
  const wasClipped = forecastSlice.length < slice.length;
  return {
    clippedFrom,
    clippedTo,
    wasClipped,
    hasForecast: true,
  };
}
