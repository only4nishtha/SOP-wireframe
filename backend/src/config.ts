export const DATA_RANGE = {
  start: '2025-01',
  end: '2027-12',
} as const;

export const ACTUALS_CUTOFF = '2026-11-17';

export type DataRange = typeof DATA_RANGE;
