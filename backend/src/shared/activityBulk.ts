import { rowKey, ProductLevelNum } from './activityDisaggregation';

export const BULK_ACTIVITY_TYPES = ['Adjustment', 'Assumption'] as const;
export const BULK_RO_OPTIONS = ['Opportunity', 'Risk'] as const;

export const BULK_ACTIVITY_HEADERS = [
  'Type',
  'Name',
  'Demand driver',
  'Product',
  'Customer',
  'Period',
  'Value',
  'Risk/Opportunity',
  'Likelihood %',
  'Submit as',
] as const;

export const BULK_DATA_RANGE = { start: '2025-01', end: '2027-12' } as const;
export const BULK_ACTUALS_CUTOFF = '2026-11-17';

const MO_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export interface BulkActivityRawRow {
  rowNumber: number; // 1-based Excel row number (header is row 1)
  type: string;
  name: string;
  driver: string;
  product: string;
  customer: string;
  period: string;
  value: string | number;
  riskOpportunity: string;
  likelihood: string | number;
  submitAs?: string;
  rawRow: Array<string | number>;
}

export interface BulkActivityErrorRow {
  rowNumber: number;
  errors: string[];
  rawRow: Array<string | number>;
}

export interface BulkActivityDriverRef {
  id: string;
  label: string;
}

export interface BulkActivityNodeRef {
  id: string;
  name: string;
  level: number;
}

export interface BulkActivityValidationContext {
  drivers: BulkActivityDriverRef[];
  nodes: BulkActivityNodeRef[];
  apgs: readonly string[];
  measure?: string;
  dataRange?: { start: string; end: string };
  actualsCutoff?: string;
}

export interface BulkActivityItemPayload {
  kind: 'activity' | 'adjustment';
  name: string;
  driverIds: string[];
  driverLabel: string;
  notes: string;
  scope: {
    productLevel: ProductLevelNum;
    nodeIds: string[];
    apgs: string[];
    timeGrain: 'month';
    monthRange: { from: string; to: string };
  };
  inputLevel: ProductLevelNum;
  uplift: {
    mode: 'abs';
    sameInAllPeriods: false;
    byPeriod: Record<string, number>;
    byRow: Record<
      string,
      {
        nodeId: string;
        apg: string;
        sameInAllPeriods: false;
        byPeriod: Record<string, number>;
      }
    >;
  };
  overrides: [];
  enabled: true;
  measure?: string;
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
  rowCount: number;
  totalValue: number;
  periods: string[];
  productNames: string[];
}

export interface BulkActivityValidationResult {
  totalRows: number;
  validRowCount: number;
  errorRows: BulkActivityErrorRow[];
  items: BulkActivityItemPayload[];
}

export interface ParsedBulkPeriod {
  ym: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  shortLabel: string; // e.g. 'Nov 26'
  displayLabel: string; // e.g. 'Nov 2026'
}

export function getBulkForecastMonthLabels(
  dataRange: { start: string; end: string } = BULK_DATA_RANGE,
  actualsCutoff: string = BULK_ACTUALS_CUTOFF
): string[] {
  const [sy, sm] = dataRange.start.split('-').map(Number);
  const [ey, em] = dataRange.end.split('-').map(Number);
  const cutoffYm = actualsCutoff.slice(0, 7);
  const out: string[] = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    if (ym >= cutoffYm) {
      out.push(`${MO_NAMES[m - 1]} ${y}`);
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function parseBulkMonthPeriod(raw: string): ParsedBulkPeriod | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;

  let year: number | null = null;
  let month: number | null = null;

  // YYYY-MM or YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (iso) {
    year = parseInt(iso[1], 10);
    month = parseInt(iso[2], 10);
  }

  // "Nov 2026", "November 2026", "Nov 26", "Nov-2026"
  if (year === null || month === null) {
    const txt = s.match(/^([A-Za-z]+)[\s\-'/]+(\d{2,4})$/);
    if (txt) {
      const moPrefix = txt[1].slice(0, 3).toLowerCase();
      const idx = MO_NAMES.findIndex((n) => n.toLowerCase() === moPrefix);
      if (idx >= 0) {
        month = idx + 1;
        const yrRaw = parseInt(txt[2], 10);
        year = txt[2].length === 2 ? 2000 + yrRaw : yrRaw;
      }
    }
  }

  // MM/YYYY or MM-YYYY
  if (year === null || month === null) {
    const slash = s.match(/^(\d{1,2})[/\-](\d{4})$/);
    if (slash) {
      month = parseInt(slash[1], 10);
      year = parseInt(slash[2], 10);
    }
  }

  if (!year || !month || month < 1 || month > 12) return null;

  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const moName = MO_NAMES[month - 1];
  return {
    ym,
    year,
    month,
    shortLabel: `${moName} ${String(year).slice(-2)}`,
    displayLabel: `${moName} ${year}`,
  };
}

function parseFiniteNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const cleaned = s.replace(/,/g, '').replace(/%$/, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeType(raw: string): 'activity' | 'adjustment' | null {
  const s = raw.trim().toLowerCase();
  if (s === 'adjustment' || s === 'adjustments') return 'activity';
  if (s === 'assumption' || s === 'assumptions' || s === 'assumption (r/o)' || s === 'r/o') {
    return 'adjustment';
  }
  return null;
}

function normalizeRo(raw: string): 'opportunity' | 'risk' | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s === 'opportunity' || s === 'opp' || s === 'o') return 'opportunity';
  if (s === 'risk' || s === 'r') return 'risk';
  return null;
}

export function validateBulkActivityRows(
  rows: BulkActivityRawRow[],
  context: BulkActivityValidationContext
): BulkActivityValidationResult {
  const dataRange = context.dataRange ?? BULK_DATA_RANGE;
  const actualsCutoff = context.actualsCutoff ?? BULK_ACTUALS_CUTOFF;
  const cutoffYm = actualsCutoff.slice(0, 7);

  // Lookup maps
  const driverByKey = new Map<string, BulkActivityDriverRef>();
  for (const d of context.drivers) {
    driverByKey.set(d.id.toLowerCase(), d);
    driverByKey.set(d.label.toLowerCase(), d);
  }

  // Prefer forecast unit (5) and brand (3)
  const productByKey = new Map<string, BulkActivityNodeRef>();
  for (const n of context.nodes) {
    if (n.level === 3 || n.level === 5) {
      productByKey.set(n.id.toLowerCase(), n);
      productByKey.set(n.name.toLowerCase(), n);
    }
  }

  const apgByKey = new Map<string, string>();
  for (const a of context.apgs) {
    apgByKey.set(a.toLowerCase(), a);
  }

  interface ValidRow {
    rowNumber: number;
    kind: 'activity' | 'adjustment';
    name: string;
    driver: BulkActivityDriverRef;
    node: BulkActivityNodeRef;
    apg: string;
    period: ParsedBulkPeriod;
    signedValue: number;
    roType?: 'opportunity' | 'risk';
    likelihood?: number;
    rawRow: Array<string | number>;
  }

  const errorRows: BulkActivityErrorRow[] = [];
  const validRows: ValidRow[] = [];

  for (const row of rows) {
    const errs: string[] = [];

    let kind = normalizeType(row.type);
    const submitAsRaw = (row.submitAs ?? '').trim();
    if (submitAsRaw) {
      const submitAsKind = normalizeType(submitAsRaw);
      if (!submitAsKind) {
        errs.push(`Invalid Submit as "${submitAsRaw}" (use Adjustment or Assumption)`);
      } else if (!kind) {
        kind = submitAsKind;
      } else if (submitAsKind !== kind) {
        errs.push(`Submit as "${submitAsRaw}" does not match Type "${row.type}"`);
      }
    }
    if (!kind) {
      errs.push(`Invalid Type "${row.type}" (use Adjustment or Assumption)`);
    }

    const name = row.name.trim();
    if (!name) {
      errs.push('Name is required');
    }

    const driver = driverByKey.get(row.driver.trim().toLowerCase());
    if (!driver) {
      errs.push(
        row.driver.trim()
          ? `Unknown demand driver "${row.driver.trim()}"`
          : 'Demand driver is required'
      );
    }

    const node = productByKey.get(row.product.trim().toLowerCase());
    if (!node) {
      errs.push(
        row.product.trim()
          ? `Unknown product "${row.product.trim()}" (must be a forecast unit or brand)`
          : 'Product is required'
      );
    }

    const apg = apgByKey.get(row.customer.trim().toLowerCase());
    if (!apg) {
      errs.push(
        row.customer.trim()
          ? `Unknown customer (APG) "${row.customer.trim()}"`
          : 'Customer (APG) is required'
      );
    }

    const parsedPeriod = parseBulkMonthPeriod(row.period);
    if (!parsedPeriod) {
      errs.push(
        row.period.trim()
          ? `Invalid period "${row.period.trim()}" (e.g. Nov 2026)`
          : 'Period is required'
      );
    } else if (parsedPeriod.ym < dataRange.start || parsedPeriod.ym > dataRange.end) {
      errs.push(
        `Period "${parsedPeriod.displayLabel}" is outside planning horizon (${dataRange.start} to ${dataRange.end})`
      );
    } else if (parsedPeriod.ym < cutoffYm) {
      errs.push(`Period "${parsedPeriod.displayLabel}" is actualized and cannot be edited`);
    }

    const rawNum = parseFiniteNumber(row.value);
    if (rawNum === null) {
      errs.push(
        String(row.value ?? '').trim()
          ? `Non-numeric value "${String(row.value).trim()}"`
          : 'Value is required'
      );
    }

    let signedValue = rawNum ?? 0;
    let roType: 'opportunity' | 'risk' | undefined;
    let likelihood: number | undefined;

    const roRaw = row.riskOpportunity.trim();
    if (roRaw) {
      const parsedRo = normalizeRo(roRaw);
      if (!parsedRo) {
        errs.push(`Invalid Risk/Opportunity "${roRaw}" (use Opportunity or Risk)`);
      } else {
        roType = parsedRo;
        if (kind === 'adjustment' && rawNum !== null) {
          signedValue = parsedRo === 'risk' ? -Math.abs(rawNum) : Math.abs(rawNum);
        }
      }
    }

    if (kind === 'adjustment') {
      if (roType === undefined && rawNum !== null) {
        roType = rawNum < 0 ? 'risk' : 'opportunity';
      }
      const lkRaw = String(row.likelihood ?? '').trim();
      if (!lkRaw) {
        likelihood = 100;
      } else {
        const lkNum = parseFiniteNumber(row.likelihood);
        if (lkNum === null) {
          errs.push(`Invalid Likelihood % "${lkRaw}" (use 0–100)`);
        } else if (lkNum < 0 || lkNum > 100) {
          errs.push(`Likelihood % "${lkNum}" must be between 0 and 100`);
        } else {
          likelihood = lkNum;
        }
      }
    } else if (String(row.likelihood ?? '').trim()) {
      const lkNum = parseFiniteNumber(row.likelihood);
      if (lkNum === null || lkNum < 0 || lkNum > 100) {
        errs.push(`Likelihood % "${String(row.likelihood).trim()}" must be between 0 and 100`);
      } else {
        likelihood = lkNum;
      }
    }

    if (errs.length > 0) {
      errorRows.push({ rowNumber: row.rowNumber, errors: errs, rawRow: row.rawRow });
      continue;
    }

    validRows.push({
      rowNumber: row.rowNumber,
      kind: kind!,
      name,
      driver: driver!,
      node: node!,
      apg: apg!,
      period: parsedPeriod!,
      signedValue,
      roType,
      likelihood,
      rawRow: row.rawRow,
    });
  }

  // Group valid rows by Name (one Type and one Likelihood per item)
  const groups = new Map<string, ValidRow[]>();
  for (const r of validRows) {
    const key = r.name.toLowerCase();
    const arr = groups.get(key);
    if (arr) {
      arr.push(r);
    } else {
      groups.set(key, [r]);
    }
  }

  const items: BulkActivityItemPayload[] = [];
  let validRowCount = 0;

  for (const grpRows of groups.values()) {
    const first = grpRows[0];
    const baseLevel = first.node.level as ProductLevelNum;
    const consistentRows: ValidRow[] = [];

    for (const r of grpRows) {
      const grpErrs: string[] = [];
      if (r.kind !== first.kind) {
        grpErrs.push(
          `Mixed Type for "${first.name}": expected "${first.kind === 'adjustment' ? 'Assumption' : 'Adjustment'}"`
        );
      }
      if (r.node.level !== baseLevel) {
        grpErrs.push(
          `Mixed product levels for "${first.name}": expected level ${baseLevel} (${first.node.name})`
        );
      }
      if (r.roType !== first.roType) {
        grpErrs.push(
          `Mixed Risk/Opportunity for "${first.name}": expected "${first.roType ?? 'blank'}" (one per item)`
        );
      }
      const likA = first.likelihood;
      const likB = r.likelihood;
      const likDiff =
        (likA === undefined) !== (likB === undefined) ||
        (likA !== undefined && likB !== undefined && Math.abs(likA - likB) > 1e-6);
      if (likDiff) {
        grpErrs.push(
          `Mixed Likelihood % for "${first.name}": expected "${first.likelihood ?? 'blank'}" (one per item)`
        );
      }
      if (grpErrs.length > 0) {
        errorRows.push({
          rowNumber: r.rowNumber,
          errors: grpErrs,
          rawRow: r.rawRow,
        });
      } else {
        consistentRows.push(r);
      }
    }

    if (consistentRows.length === 0) continue;
    validRowCount += consistentRows.length;

    const nodeIdsSet = new Set<string>();
    const nodeNamesSet = new Set<string>();
    const apgsSet = new Set<string>();
    const periodMap = new Map<string, ParsedBulkPeriod>();
    const byPeriod: Record<string, number> = {};
    const byRow: BulkActivityItemPayload['uplift']['byRow'] = {};
    let totalValue = 0;

    for (const r of consistentRows) {
      nodeIdsSet.add(r.node.id);
      nodeNamesSet.add(r.node.name);
      apgsSet.add(r.apg);
      periodMap.set(r.period.ym, r.period);
      byPeriod[r.period.shortLabel] = (byPeriod[r.period.shortLabel] || 0) + r.signedValue;
      totalValue += r.signedValue;

      const rk = rowKey(r.node.id, r.apg);
      if (!byRow[rk]) {
        byRow[rk] = {
          nodeId: r.node.id,
          apg: r.apg,
          sameInAllPeriods: false,
          byPeriod: {},
        };
      }
      byRow[rk].byPeriod[r.period.shortLabel] =
        (byRow[rk].byPeriod[r.period.shortLabel] || 0) + r.signedValue;
    }

    const sortedPeriods = Array.from(periodMap.values()).sort((a, b) => a.ym.localeCompare(b.ym));
    const from = sortedPeriods[0].shortLabel;
    const to = sortedPeriods[sortedPeriods.length - 1].shortLabel;

    items.push({
      kind: first.kind,
      name: first.name,
      driverIds: [first.driver.id],
      driverLabel: first.driver.label,
      notes: '',
      scope: {
        productLevel: baseLevel,
        nodeIds: Array.from(nodeIdsSet),
        apgs: Array.from(apgsSet),
        timeGrain: 'month',
        monthRange: { from, to },
      },
      inputLevel: baseLevel,
      uplift: {
        mode: 'abs',
        sameInAllPeriods: false,
        byPeriod,
        byRow,
      },
      overrides: [],
      enabled: true,
      ...(context.measure ? { measure: context.measure } : {}),
      ...(first.roType !== undefined ? { roType: first.roType } : {}),
      ...(first.likelihood !== undefined ? { likelihood: first.likelihood } : {}),
      rowCount: consistentRows.length,
      totalValue,
      periods: sortedPeriods.map((p) => p.displayLabel),
      productNames: Array.from(nodeNamesSet),
    });
  }

  errorRows.sort((a, b) => a.rowNumber - b.rowNumber);

  return {
    totalRows: rows.length,
    validRowCount,
    errorRows,
    items,
  };
}
