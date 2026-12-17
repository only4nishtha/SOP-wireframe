import { PlanningTableRow } from '../types';
import { ROW_DEFS } from '../constants/tableRows';

export type TableScaleKey = 'millions' | 'thousands' | 'units';

import { getCurrencySymbol } from '@shared/measure';

export interface TableScale {
  key: TableScaleKey;
  divisor: number;
  decimals: number;
}

const NON_PERCENT_LINE_KEYS = ROW_DEFS.filter((d) => d.format !== 'percent').map((d) => d.id);

export function computeTableScale(
  rows: PlanningTableRow[],
  period: string[],
  isComparing = false
): TableScale {
  let maxAbs = 0;

  for (const row of rows) {
    for (const m of period) {
      const candidates: Array<number | null | undefined> = [
        row.definitions?.opportunity?.[m],
        row.definitions?.actualFcst?.[m],
        row.definitions?.risk?.[m],
        row.pastActuals?.[m],
      ];

      if (isComparing && row.definitionsB) {
        candidates.push(
          row.definitionsB.opportunity?.[m],
          row.definitionsB.actualFcst?.[m],
          row.definitionsB.risk?.[m]
        );
      }

      const lines = row.lines as Record<string, Record<string, number | null> | undefined> | undefined;
      if (lines) {
        for (const key of NON_PERCENT_LINE_KEYS) {
          candidates.push(lines[key]?.[m]);
        }
      }

      for (const v of candidates) {
        if (typeof v === 'number' && !isNaN(v)) {
          const abs = Math.abs(v);
          if (abs > maxAbs) maxAbs = abs;
        }
      }
    }
  }

  if (maxAbs >= 10_000_000) {
    return { key: 'millions', divisor: 1_000_000, decimals: 1 };
  }
  if (maxAbs >= 10_000) {
    return { key: 'thousands', divisor: 1_000, decimals: 0 };
  }
  return { key: 'units', divisor: 1, decimals: 0 };
}

export function formatScaledNumber(
  value: number | null | undefined,
  scale: TableScale,
  options: { isNeutral?: boolean; withSign?: boolean } = {}
): string {
  if (value === null || value === undefined || isNaN(value)) return '–';
  if (value === 0) return '0';

  const { isNeutral = false, withSign = !isNeutral } = options;
  const scaled = Math.abs(value) / scale.divisor;
  const fixed = scaled.toFixed(scale.decimals);
  if (Number(fixed) === 0) return scale.decimals > 0 ? (0).toFixed(scale.decimals) : '0';

  const sign = value > 0 ? (withSign && !isNeutral ? '+' : '') : '-';
  return `${sign}${fixed}`;
}

export function formatExactNumber(
  value: number | null | undefined,
  options: { isNeutral?: boolean; withSign?: boolean; measure?: string; currency?: string } = {}
): string | undefined {
  if (value === null || value === undefined || isNaN(value)) return undefined;
  const { isNeutral = false, withSign = !isNeutral, measure, currency } = options;
  const sym = measure === 'value' ? getCurrencySymbol(currency) : '';
  if (value === 0) return `${sym}0`;
  const sign = value > 0 ? (withSign && !isNeutral ? '+' : '') : '-';
  const formatted = Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 6 });
  return `${sign}${sym}${formatted}`;
}

