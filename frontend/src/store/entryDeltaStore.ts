/**
 * entryDeltaStore – single source of truth for the bottom entry panel.
 *
 * State stores ONE delta per lowest-level cell (forecast unit × APG × canonical month)
 * in base units (measure = 'units').
 *
 * The three entry modes ('pct' | 'abs' | 'new_value'), Product view level (1..5),
 * Time view grain ('year' | 'half' | 'quarter' | 'month' | 'week'),
 * "Same value in all periods", panel collapse/resize, and save dialog scope are
 * strictly lenses over `deltaByCell` and NEVER clear or rewrite it.
 */
import { create } from 'zustand';
import {
  APG_CANONICAL_ORDER,
  ActivityEntryTableRow,
  EntryMode,
  EntryRowType,
  ProductLevelNum,
  computeEntryMath,
  levelIdField,
  rowKey,
} from '@shared/activityDisaggregation';
import { convertFromBaseUnits, convertToBaseUnits } from '@shared/measure';
import {
  ActivityFuLine,
  ActivityLeafDeltaDto,
  ActivityLeafSeed,
  ActivityLeafWeekWeight,
  TimeGrain,
} from '../types';

const EPS = 1e-12;
const PROP_EPS = 1e-9;

const MO_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export interface EntryLeafMeta {
  fuId: string;
  forecastUnit: string;
  fgId: string;
  forecastGroup: string;
  brandId: string;
  brand: string;
  sopId: string;
  sop: string;
  categoryId: string;
  category: string;
  apg: string;
  unitsPerCase: number;
  kgPerUnit: number;
  price: number;
}

export interface EntryDeltaSnapshot {
  sessionKey: string | null;
  mode: EntryMode;
  sameInAllPeriods: boolean;
  leaves: EntryLeafMeta[];
  months: string[];
  weeks: ActivityLeafWeekWeight[];
  baseByCell: Record<string, number>;
  isActualByMonth: Record<string, boolean>;
  deltaByCell: Record<string, number>;
  overriddenCells: Record<string, true>;
  defaultRoType: EntryRowType;
  defaultLikelihood: number | null;
  roTypeByCell: Record<string, EntryRowType>;
  likelihoodByCell: Record<string, number>;
  initialRoTypeByCell: Record<string, EntryRowType>;
  initialLikelihoodByCell: Record<string, number>;
  initialDeltaByCell: Record<string, number>;
}

export interface EntryRowMetaChange {
  rowKey: string;
  name: string;
  apg: string;
  typeBefore: EntryRowType | 'mixed';
  typeAfter: EntryRowType | 'mixed';
  typeChanged: boolean;
  likelihoodBefore: number | null | undefined;
  likelihoodAfter: number | null | undefined;
  likelihoodChanged: boolean;
  signFlipped: boolean;
}

export interface EntryPeriodSpec {
  label: string;
  /** Fraction of each canonical month included in this display period (0..1]. */
  monthShares: Array<{ month: string; share: number }>;
  isActual: boolean;
}

export interface AggregatedEntryResult {
  periods: string[];
  isActualByPeriod: Record<string, boolean>;
  rows: ActivityEntryTableRow[];
  totalBase: number;
  totalDelta: number;
}

export function cellKey(fuId: string, apg: string, month: string): string {
  return `${fuId}__${apg}__${month}`;
}

function parseMonthLabel(label: string): { monthIdx: number; year2: string } | null {
  const m = label.trim().match(/^([A-Za-z]{3})\s+(\d{2}|\d{4})$/);
  if (!m) return null;
  const idx = MO_ABBR.findIndex((x) => x.toLowerCase() === m[1].toLowerCase());
  if (idx < 0) return null;
  const year2 = m[2].length === 4 ? m[2].slice(-2) : m[2];
  return { monthIdx: idx, year2 };
}

function getCoarsePeriodLabel(monthLabel: string, grain: TimeGrain): string {
  const parsed = parseMonthLabel(monthLabel);
  if (!parsed) return monthLabel;
  const { monthIdx, year2 } = parsed;
  if (grain === 'year') return `FY${year2}`;
  if (grain === 'half') return `H${monthIdx < 6 ? 1 : 2} ${year2}`;
  if (grain === 'quarter') return `Q${Math.floor(monthIdx / 3) + 1} ${year2}`;
  return monthLabel;
}

export function buildPeriodSpecs(
  months: string[],
  grain: TimeGrain,
  isActualByMonth: Record<string, boolean>,
  weeks: ActivityLeafWeekWeight[] = []
): EntryPeriodSpec[] {
  if (grain === 'week' && weeks.length > 0) {
    const monthSet = new Set(months);
    return weeks
      .map((w) => {
        const shares = w.monthShares.filter((ms) => monthSet.has(ms.month) && ms.share > 0);
        if (shares.length === 0) return null;
        const isActual = w.isActual || shares.every((s) => Boolean(isActualByMonth[s.month]));
        return { label: w.wLabel, monthShares: shares, isActual };
      })
      .filter((x): x is EntryPeriodSpec => x !== null);
  }

  if (grain === 'month' || (grain === 'week' && weeks.length === 0)) {
    return months.map((m) => ({
      label: m,
      monthShares: [{ month: m, share: 1 }],
      isActual: Boolean(isActualByMonth[m]),
    }));
  }

  const order: string[] = [];
  const byLabel = new Map<string, string[]>();
  for (const m of months) {
    const lbl = getCoarsePeriodLabel(m, grain);
    let arr = byLabel.get(lbl);
    if (!arr) {
      arr = [];
      byLabel.set(lbl, arr);
      order.push(lbl);
    }
    arr.push(m);
  }
  return order.map((label) => {
    const ms = byLabel.get(label)!;
    return {
      label,
      monthShares: ms.map((m) => ({ month: m, share: 1 })),
      isActual: ms.every((m) => Boolean(isActualByMonth[m])),
    };
  });
}

function apgSortIndex(apg: string): number {
  const idx = (APG_CANONICAL_ORDER as readonly string[]).indexOf(apg);
  return idx === -1 ? 999 : idx;
}

function toDisplayUnits(
  baseUnits: number,
  leaf: EntryLeafMeta,
  measure: string,
  currency: string
): number {
  return convertFromBaseUnits(baseUnits, measure, {
    unitsPerCase: leaf.unitsPerCase,
    kgPerUnit: leaf.kgPerUnit,
    price: leaf.price,
    currency,
  });
}

function leafMeasureFactor(leaf: EntryLeafMeta, measure: string, currency: string): number {
  const one = convertFromBaseUnits(1, measure, {
    unitsPerCase: leaf.unitsPerCase,
    kgPerUnit: leaf.kgPerUnit,
    price: leaf.price,
    currency,
  });
  return Number.isFinite(one) && one !== 0 ? one : 1;
}

/**
 * Spread target parent total delta D across editable leaf cells.
 * Rules:
 *  - Skip any actualized cell (actualized periods are NEVER changed).
 *  - If earlier leaf deltas exist with a non-zero sum, keep those exact leaf proportions.
 *  - Otherwise spread pro-rata to non-negative leaf base.
 *  - Fall back to equal split only when total base is 0.
 *  - Assign remainder to the last editable cell so sum(leaf deltas) === targetTotalDelta.
 */
export function spreadDeltaAcrossLeaves(params: {
  entries: Array<{ key: string; weightFactor: number; base: number; prevDelta: number; isActual: boolean }>;
  targetTotalDelta: number;
}): Record<string, number> {
  const { entries, targetTotalDelta } = params;
  const editable = entries.filter((e) => !e.isActual && e.weightFactor > 0);
  const updates: Record<string, number> = {};
  if (editable.length === 0) return updates;

  // Target delta in terms of weighted contribution (e.g. sum(delta * weightFactor) = targetTotalDelta)
  const prevWeightedSum = editable.reduce((s, e) => s + e.prevDelta * e.weightFactor, 0);
  const prevWeightedAbs = editable.reduce((s, e) => s + Math.abs(e.prevDelta * e.weightFactor), 0);
  const baseWeightedSum = editable.reduce((s, e) => s + Math.max(0, e.base * e.weightFactor), 0);

  const shares: number[] = [];
  if (prevWeightedAbs > PROP_EPS && Math.abs(prevWeightedSum) > PROP_EPS) {
    for (const e of editable) {
      shares.push((e.prevDelta * e.weightFactor) / prevWeightedSum);
    }
  } else if (baseWeightedSum > PROP_EPS) {
    for (const e of editable) {
      shares.push(Math.max(0, e.base * e.weightFactor) / baseWeightedSum);
    }
  } else {
    const eq = 1 / editable.length;
    for (let i = 0; i < editable.length; i++) shares.push(eq);
  }

  let assignedWeighted = 0;
  editable.forEach((e, idx) => {
    const partWeighted =
      idx === editable.length - 1
        ? targetTotalDelta - assignedWeighted
        : targetTotalDelta * shares[idx];
    assignedWeighted += partWeighted;
    const rawDelta = partWeighted / e.weightFactor;
    updates[e.key] = Math.abs(rawDelta) < EPS ? 0 : rawDelta;
  });

  return updates;
}

/** Convert a user-typed value in the active mode + measure into delta in base units. */
function typedToBaseUnitsDelta(params: {
  mode: EntryMode;
  typed: number;
  matching: Array<{ leaf: EntryLeafMeta; month: string; share: number; isActual: boolean }>;
  baseByCell: Record<string, number>;
  measure: string;
  currency: string;
}): number {
  const { mode, typed, matching, baseByCell, measure, currency } = params;
  const editable = matching.filter((m) => !m.isActual);
  if (editable.length === 0) return 0;

  let displayBaseSum = 0;
  let baseUnitsSum = 0;
  for (const m of editable) {
    const bUnits = (baseByCell[cellKey(m.leaf.fuId, m.leaf.apg, m.month)] || 0) * m.share;
    baseUnitsSum += bUnits;
    displayBaseSum += toDisplayUnits(bUnits, m.leaf, measure, currency);
  }

  if (mode === 'pct') {
    const safePct = Number.isFinite(typed) ? typed : 0;
    return baseUnitsSum * (safePct / 100);
  }

  const displayDelta = computeEntryMath({ mode, base: displayBaseSum, typed }).delta;
  if (Math.abs(displayBaseSum) > PROP_EPS) {
    // Convert proportionally to the effective mix factor of this row
    return displayDelta * (baseUnitsSum / displayBaseSum);
  }
  // If base is 0, use average leaf conversion factor
  const avgFactor =
    editable.reduce((s, m) => s + leafMeasureFactor(m.leaf, measure, currency), 0) / editable.length;
  return avgFactor !== 0 ? displayDelta / avgFactor : displayDelta;
}

function getMatchingLeafCells(
  state: EntryDeltaSnapshot,
  level: ProductLevelNum,
  nodeId: string,
  apg: string | undefined,
  periodLabel: string,
  grain: TimeGrain
): Array<{ leaf: EntryLeafMeta; month: string; share: number; isActual: boolean }> {
  const specs = buildPeriodSpecs(state.months, grain, state.isActualByMonth, state.weeks);
  const spec = specs.find((s) => s.label === periodLabel);
  if (!spec) return [];
  const idKey = levelIdField(level);
  const result: Array<{ leaf: EntryLeafMeta; month: string; share: number; isActual: boolean }> = [];
  for (const leaf of state.leaves) {
    if (leaf[idKey] !== nodeId) continue;
    if (apg && leaf.apg !== apg) continue;
    for (const ms of spec.monthShares) {
      result.push({
        leaf,
        month: ms.month,
        share: ms.share,
        isActual: Boolean(state.isActualByMonth[ms.month]),
      });
    }
  }
  return result;
}

/** Pure state transition: edit one cell at any level/grain and spread to its editable leaves. */
export function applyCellEdit(
  state: EntryDeltaSnapshot,
  params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    period: string;
    grain: TimeGrain;
    mode: EntryMode;
    typed: number;
    measure: string;
    currency: string;
  }
): Pick<EntryDeltaSnapshot, 'deltaByCell' | 'overriddenCells'> {
  const matching = getMatchingLeafCells(
    state,
    params.level,
    params.nodeId,
    params.apg,
    params.period,
    params.grain
  );
  const editable = matching.filter((m) => !m.isActual);
  if (editable.length === 0) {
    return { deltaByCell: state.deltaByCell, overriddenCells: state.overriddenCells };
  }

  // In 'pct' mode on a parent cell, apply exact percentage to each leaf if there are no differing earlier deltas?
  // Wait: delta of parent = sum(leafBase) * pct/100; spreading with prev deltas or pro-rata to base guarantees:
  //  - If no earlier deltas: each leaf gets exact same pct!
  //  - If earlier deltas exist: existing leaf proportions are preserved and sum(leaf deltas) === parent delta!
  const targetTotalDelta = typedToBaseUnitsDelta({
    mode: params.mode,
    typed: params.typed,
    matching: editable,
    baseByCell: state.baseByCell,
    measure: params.measure,
    currency: params.currency,
  });

  // For multi-month week-straddle edits, calculate delta change relative to current period delta
  // so non-overlapping days of a month aren't clobbered incorrectly.
  const isWeightedPartial = editable.some((m) => m.share < 1 - PROP_EPS);
  let updates: Record<string, number>;
  if (isWeightedPartial) {
    const curWeightedSum = editable.reduce(
      (s, m) => s + (state.deltaByCell[cellKey(m.leaf.fuId, m.leaf.apg, m.month)] || 0) * m.share,
      0
    );
    const diffWeighted = targetTotalDelta - curWeightedSum;
    const prevWeightedSum = editable.reduce(
      (s, m) => s + (state.deltaByCell[cellKey(m.leaf.fuId, m.leaf.apg, m.month)] || 0) * m.share,
      0
    );
    const prevWeightedAbs = editable.reduce(
      (s, m) => s + Math.abs((state.deltaByCell[cellKey(m.leaf.fuId, m.leaf.apg, m.month)] || 0) * m.share),
      0
    );
    const baseWeightedSum = editable.reduce(
      (s, m) => s + Math.max(0, (state.baseByCell[cellKey(m.leaf.fuId, m.leaf.apg, m.month)] || 0) * m.share),
      0
    );
    updates = {};
    let assigned = 0;
    editable.forEach((m, idx) => {
      const k = cellKey(m.leaf.fuId, m.leaf.apg, m.month);
      const prev = state.deltaByCell[k] || 0;
      const sh =
        prevWeightedAbs > PROP_EPS && Math.abs(prevWeightedSum) > PROP_EPS
          ? (prev * m.share) / prevWeightedSum
          : baseWeightedSum > PROP_EPS
            ? Math.max(0, (state.baseByCell[k] || 0) * m.share) / baseWeightedSum
            : 1 / editable.length;
      const partW = idx === editable.length - 1 ? diffWeighted - assigned : diffWeighted * sh;
      assigned += partW;
      const next = prev + partW / m.share;
      updates[k] = Math.abs(next) < EPS ? 0 : next;
    });
  } else {
    updates = spreadDeltaAcrossLeaves({
      entries: editable.map((m) => {
        const k = cellKey(m.leaf.fuId, m.leaf.apg, m.month);
        return {
          key: k,
          weightFactor: m.share,
          base: state.baseByCell[k] || 0,
          prevDelta: state.deltaByCell[k] || 0,
          isActual: m.isActual,
        };
      }),
      targetTotalDelta,
    });
  }

  const nextDeltaByCell = { ...state.deltaByCell };
  const nextOverridden = { ...state.overriddenCells };
  for (const [k, v] of Object.entries(updates)) {
    nextDeltaByCell[k] = v;
    nextOverridden[k] = true;
  }
  return { deltaByCell: nextDeltaByCell, overriddenCells: nextOverridden };
}

/** Pure state transition: apply uniform typed value across all non-actualized periods of a row. */
export function applyRowUniformEdit(
  state: EntryDeltaSnapshot,
  params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    grain: TimeGrain;
    mode: EntryMode;
    typed: number;
    measure: string;
    currency: string;
  }
): Pick<EntryDeltaSnapshot, 'deltaByCell' | 'overriddenCells'> {
  const specs = buildPeriodSpecs(state.months, params.grain, state.isActualByMonth, state.weeks);
  let deltaByCell = state.deltaByCell;
  let overriddenCells = state.overriddenCells;

  for (const spec of specs) {
    if (spec.isActual) continue;
    const next = applyCellEdit(
      { ...state, deltaByCell, overriddenCells },
      {
        level: params.level,
        nodeId: params.nodeId,
        apg: params.apg,
        period: spec.label,
        grain: params.grain,
        mode: params.mode,
        typed: params.typed,
        measure: params.measure,
        currency: params.currency,
      }
    );
    deltaByCell = next.deltaByCell;
    overriddenCells = next.overriddenCells;
  }

  return { deltaByCell, overriddenCells };
}

/** Pure state transition: revert a cell back to 0 delta (never touches actualized periods). */
export function applyCellRevert(
  state: EntryDeltaSnapshot,
  params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    period: string;
    grain: TimeGrain;
  }
): Pick<EntryDeltaSnapshot, 'deltaByCell' | 'overriddenCells'> {
  const matching = getMatchingLeafCells(
    state,
    params.level,
    params.nodeId,
    params.apg,
    params.period,
    params.grain
  );
  const editable = matching.filter((m) => !m.isActual);
  if (editable.length === 0) {
    return { deltaByCell: state.deltaByCell, overriddenCells: state.overriddenCells };
  }
  const nextDeltaByCell = { ...state.deltaByCell };
  const nextOverridden = { ...state.overriddenCells };
  for (const m of editable) {
    const k = cellKey(m.leaf.fuId, m.leaf.apg, m.month);
    nextDeltaByCell[k] = 0;
    delete nextOverridden[k];
  }
  return { deltaByCell: nextDeltaByCell, overriddenCells: nextOverridden };
}

/**
 * Pure aggregation: roll up lowest-level cell deltas to ANY Product level (1..5)
 * and ANY Time grain ('year' | 'half' | 'quarter' | 'month' | 'week').
 * Read-only — NEVER mutates state.
 */
export function aggregateEntryRows(
  state: EntryDeltaSnapshot,
  params: {
    level: ProductLevelNum;
    grain: TimeGrain;
    measure: string;
    currency: string;
    apgFilter?: string | null;
  }
): AggregatedEntryResult {
  const { level, grain, measure, currency, apgFilter } = params;
  const specs = buildPeriodSpecs(state.months, grain, state.isActualByMonth, state.weeks);
  const periods = specs.map((s) => s.label);
  const isActualByPeriod: Record<string, boolean> = {};
  for (const s of specs) isActualByPeriod[s.label] = s.isActual;

  const idKey = levelIdField(level);
  const nameKey =
    level === 1
      ? 'category'
      : level === 2
        ? 'sop'
        : level === 3
          ? 'brand'
          : level === 4
            ? 'forecastGroup'
            : 'forecastUnit';

  const grouped = new Map<string, EntryLeafMeta[]>();
  for (const leaf of state.leaves) {
    if (apgFilter && apgFilter !== 'all' && leaf.apg !== apgFilter) continue;
    const key = rowKey(leaf[idKey], leaf.apg);
    let arr = grouped.get(key);
    if (!arr) {
      arr = [];
      grouped.set(key, arr);
    }
    arr.push(leaf);
  }

  let totalScopeBase = 0;
  for (const leaves of grouped.values()) {
    for (const leaf of leaves) {
      for (const spec of specs) {
        for (const ms of spec.monthShares) {
          const bUnits = (state.baseByCell[cellKey(leaf.fuId, leaf.apg, ms.month)] || 0) * ms.share;
          totalScopeBase += Math.max(0, toDisplayUnits(bUnits, leaf, measure, currency));
        }
      }
    }
  }

  const rows: ActivityEntryTableRow[] = [];
  let totalBase = 0;
  let totalDelta = 0;

  for (const [rKey, leaves] of grouped.entries()) {
    const sample = leaves[0];
    const baseByPeriod: Record<string, number> = {};
    const deltaByPeriod: Record<string, number> = {};
    const resultByPeriod: Record<string, number> = {};
    const enteredDeltaByPeriod: Record<string, number> = {};
    const diffByPeriod: Record<string, number> = {};
    const overriddenPeriods: string[] = [];
    let rowBaseTotal = 0;

    for (const spec of specs) {
      let bSum = 0;
      let dSum = 0;
      let hasOv = false;
      for (const leaf of leaves) {
        for (const ms of spec.monthShares) {
          const k = cellKey(leaf.fuId, leaf.apg, ms.month);
          const bUnits = (state.baseByCell[k] || 0) * ms.share;
          const dUnits = state.isActualByMonth[ms.month] ? 0 : (state.deltaByCell[k] || 0) * ms.share;
          bSum += toDisplayUnits(bUnits, leaf, measure, currency);
          dSum += toDisplayUnits(dUnits, leaf, measure, currency);
          if (state.overriddenCells[k] && Math.abs(state.deltaByCell[k] || 0) > EPS) {
            hasOv = true;
          }
        }
      }
      if (Math.abs(dSum) < EPS) dSum = 0;
      baseByPeriod[spec.label] = bSum;
      deltaByPeriod[spec.label] = dSum;
      resultByPeriod[spec.label] = bSum + dSum;
      enteredDeltaByPeriod[spec.label] = dSum;
      diffByPeriod[spec.label] = 0;
      if (hasOv) overriddenPeriods.push(spec.label);
      rowBaseTotal += Math.max(0, bSum);
      if (!spec.isActual) {
        totalBase += bSum;
        totalDelta += dSum;
      }
    }

    const rowKeys = getRowEditableCellKeys(state, leaves);
    const rowType = rollupTypes(rowKeys, state.roTypeByCell, state.defaultRoType);
    const likelihood = rollupLikelihoods(rowKeys, state.likelihoodByCell, state.defaultLikelihood);

    rows.push({
      rowKey: rKey,
      nodeId: sample[idKey],
      name: sample[nameKey],
      level,
      categoryId: sample.categoryId,
      category: sample.category,
      sopId: sample.sopId,
      sop: sample.sop,
      brandId: sample.brandId,
      brand: sample.brand,
      fgId: sample.fgId,
      forecastGroup: sample.forecastGroup,
      fuId: sample.fuId,
      forecastUnit: sample.forecastUnit,
      apg: sample.apg,
      share: totalScopeBase > 0 ? rowBaseTotal / totalScopeBase : 1 / Math.max(1, grouped.size),
      baseByPeriod,
      deltaByPeriod,
      resultByPeriod,
      enteredDeltaByPeriod,
      diffByPeriod,
      hasMismatch: false,
      overriddenPeriods,
      rowType,
      likelihood,
    });
  }

  rows.sort((a, b) => {
    const cmpCat = a.category.localeCompare(b.category);
    if (cmpCat !== 0) return cmpCat;
    if (level >= 2) {
      const cmpSop = a.sop.localeCompare(b.sop);
      if (cmpSop !== 0) return cmpSop;
    }
    if (level >= 3) {
      const cmpBrand = a.brand.localeCompare(b.brand);
      if (cmpBrand !== 0) return cmpBrand;
    }
    if (level >= 4) {
      const cmpFg = a.forecastGroup.localeCompare(b.forecastGroup);
      if (cmpFg !== 0) return cmpFg;
    }
    if (level >= 5) {
      const cmpFu = a.forecastUnit.localeCompare(b.forecastUnit);
      if (cmpFu !== 0) return cmpFu;
    }
    const ai = apgSortIndex(a.apg);
    const bi = apgSortIndex(b.apg);
    if (ai !== bi) return ai - bi;
    return a.apg.localeCompare(b.apg);
  });

  if (Math.abs(totalDelta) < EPS) totalDelta = 0;

  return { periods, isActualByPeriod, rows, totalBase, totalDelta };
}

/** Build FU-level preview lines synchronously from the delta store for live chart preview. */
export function buildPreviewFuLines(
  state: EntryDeltaSnapshot,
  params: { grain: TimeGrain; measure: string; currency: string }
): ActivityFuLine[] {
  const { grain, measure, currency } = params;
  const specs = buildPeriodSpecs(state.months, grain, state.isActualByMonth, state.weeks);
  const lines: ActivityFuLine[] = [];

  for (const leaf of state.leaves) {
    for (const spec of specs) {
      let bUnits = 0;
      let dUnits = 0;
      for (const ms of spec.monthShares) {
        const k = cellKey(leaf.fuId, leaf.apg, ms.month);
        bUnits += (state.baseByCell[k] || 0) * ms.share;
        dUnits += state.isActualByMonth[ms.month] ? 0 : (state.deltaByCell[k] || 0) * ms.share;
      }
      const base = toDisplayUnits(bUnits, leaf, measure, currency);
      const delta = Math.abs(dUnits) < EPS ? 0 : toDisplayUnits(dUnits, leaf, measure, currency);
      lines.push({
        fuId: leaf.fuId,
        forecastUnit: leaf.forecastUnit,
        fgId: leaf.fgId,
        forecastGroup: leaf.forecastGroup,
        brandId: leaf.brandId,
        brand: leaf.brand,
        sopId: leaf.sopId,
        sop: leaf.sop,
        categoryId: leaf.categoryId,
        category: leaf.category,
        apg: leaf.apg,
        period: spec.label,
        share: 0,
        base,
        delta,
        result: base + delta,
      });
    }
  }
  return lines;
}

function getRowEditableCellKeys(state: EntryDeltaSnapshot, leaves: EntryLeafMeta[]): string[] {
  const keys: string[] = [];
  for (const leaf of leaves) {
    for (const m of state.months) {
      if (state.isActualByMonth[m]) continue;
      keys.push(cellKey(leaf.fuId, leaf.apg, m));
    }
  }
  return keys;
}

function rollupTypes(
  keys: string[],
  roTypeByCell: Record<string, EntryRowType>,
  fallback: EntryRowType
): EntryRowType | 'mixed' {
  if (keys.length === 0) return fallback;
  let seen: EntryRowType | null = null;
  for (const k of keys) {
    const t = roTypeByCell[k] ?? fallback;
    if (seen === null) seen = t;
    else if (seen !== t) return 'mixed';
  }
  return seen ?? fallback;
}

function rollupLikelihoods(
  keys: string[],
  likelihoodByCell: Record<string, number>,
  fallback: number | null
): number | null | undefined {
  if (keys.length === 0) return fallback ?? undefined;
  let seen: number | undefined;
  let anyUnset = false;
  for (const k of keys) {
    const v = likelihoodByCell[k] !== undefined ? likelihoodByCell[k] : (fallback ?? undefined);
    if (v === undefined) {
      anyUnset = true;
      if (seen !== undefined) return null;
      continue;
    }
    if (anyUnset) return null;
    if (seen === undefined) seen = v;
    else if (Math.abs(seen - v) > 1e-6) return null;
  }
  return seen;
}

/** Pure helper: derive before → after type/likelihood changes and sign flips per row. */
export function computeRowMetaChanges(
  state: EntryDeltaSnapshot,
  level: ProductLevelNum
): EntryRowMetaChange[] {
  const idKey = levelIdField(level);
  const nameKey =
    level === 1
      ? 'category'
      : level === 2
        ? 'sop'
        : level === 3
          ? 'brand'
          : level === 4
            ? 'forecastGroup'
            : 'forecastUnit';

  const grouped = new Map<string, EntryLeafMeta[]>();
  for (const leaf of state.leaves) {
    const key = rowKey(leaf[idKey], leaf.apg);
    let arr = grouped.get(key);
    if (!arr) {
      arr = [];
      grouped.set(key, arr);
    }
    arr.push(leaf);
  }

  const changes: EntryRowMetaChange[] = [];
  for (const [rKey, leaves] of grouped.entries()) {
    const keys = getRowEditableCellKeys(state, leaves);
    if (keys.length === 0) continue;

    let initDelta = 0;
    let currDelta = 0;
    for (const k of keys) {
      initDelta += state.initialDeltaByCell[k] || 0;
      currDelta += state.deltaByCell[k] || 0;
    }

    const storedBefore = rollupTypes(keys, state.initialRoTypeByCell, state.defaultRoType);
    const storedAfter = rollupTypes(keys, state.roTypeByCell, state.defaultRoType);
    const typeBefore: EntryRowType | 'mixed' =
      state.mode === 'new_value'
        ? (initDelta > EPS ? 'opportunity' : initDelta < -EPS ? 'risk' : storedBefore)
        : storedBefore;
    const typeAfter: EntryRowType | 'mixed' =
      state.mode === 'new_value'
        ? (currDelta > EPS ? 'opportunity' : currDelta < -EPS ? 'risk' : storedAfter)
        : storedAfter;

    const likelihoodBefore = rollupLikelihoods(keys, state.initialLikelihoodByCell, state.defaultLikelihood);
    const likelihoodAfter = rollupLikelihoods(keys, state.likelihoodByCell, state.defaultLikelihood);

    const typeChanged = typeBefore !== typeAfter;
    const likelihoodChanged =
      likelihoodBefore !== likelihoodAfter &&
      !(likelihoodBefore == null && likelihoodAfter == null);
    const signFlipped =
      (initDelta > EPS && currDelta < -EPS) || (initDelta < -EPS && currDelta > EPS);

    if (typeChanged || likelihoodChanged || signFlipped) {
      const sample = leaves[0];
      changes.push({
        rowKey: rKey,
        name: sample[nameKey],
        apg: sample.apg,
        typeBefore,
        typeAfter,
        typeChanged,
        likelihoodBefore,
        likelihoodAfter,
        likelihoodChanged,
        signFlipped,
      });
    }
  }
  return changes;
}

/** Build canonical monthly base-unit delta payload for Save / API. */
export function buildLeafDeltasPayload(state: EntryDeltaSnapshot): ActivityLeafDeltaDto[] {
  const out: ActivityLeafDeltaDto[] = [];
  for (const leaf of state.leaves) {
    for (const m of state.months) {
      if (state.isActualByMonth[m]) continue;
      const k = cellKey(leaf.fuId, leaf.apg, m);
      const d = state.deltaByCell[k] || 0;
      const roType = state.roTypeByCell[k] ?? state.defaultRoType;
      const likelihood = state.likelihoodByCell[k];
      const hasCustomType = roType !== state.defaultRoType;
      const hasCustomLikelihood =
        likelihood !== undefined &&
        (state.defaultLikelihood === null || Math.abs(likelihood - state.defaultLikelihood) > 1e-6);
      if (Math.abs(d) > EPS || hasCustomType || hasCustomLikelihood) {
        out.push({
          fuId: leaf.fuId,
          apg: leaf.apg,
          period: m,
          grain: 'month',
          deltaUnits: Math.abs(d) > EPS ? d : 0,
          roType,
          ...(likelihood !== undefined ? { likelihood } : {}),
        });
      }
    }
  }
  return out;
}

/**
 * Rebuild a seed's deltaByMonth map from a persisted per-cell delta map (`leafDeltas`).
 * Supports canonical monthly deltas directly and expands coarse-grain (quarter/half/year)
 * deltas across non-actualized months pro-rata to base (equal split when base is 0).
 */
export function applyLeafDeltasToSeed(
  seed: ActivityLeafSeed,
  leafDeltas: ActivityLeafDeltaDto[]
): ActivityLeafSeed {
  const deltaByKeyMonth = new Map<string, Record<string, number>>();
  for (const it of seed.items) {
    const zero: Record<string, number> = {};
    for (const m of seed.months) zero[m] = 0;
    deltaByKeyMonth.set(`${it.fuId}__${it.apg}`, zero);
  }
  const baseByKeyMonth = new Map<string, Record<string, number>>();
  for (const it of seed.items) {
    baseByKeyMonth.set(`${it.fuId}__${it.apg}`, it.baseByMonth);
  }

  for (const ld of leafDeltas) {
    const dVal = Number(ld.deltaUnits) || 0;
    if (Math.abs(dVal) <= EPS) continue;
    const itemKey = `${ld.fuId}__${ld.apg}`;
    const dMap = deltaByKeyMonth.get(itemKey);
    if (!dMap) continue;

    if (ld.period in dMap) {
      if (!seed.isActualByMonth[ld.period]) {
        dMap[ld.period] = (dMap[ld.period] || 0) + dVal;
      }
      continue;
    }

    const grain: TimeGrain =
      ld.grain === 'quarter' || ld.grain === 'half' || ld.grain === 'year'
        ? ld.grain
        : /^Q[1-4]\s/i.test(ld.period)
          ? 'quarter'
          : /^H[12]\s/i.test(ld.period)
            ? 'half'
            : /^FY\s?\d/i.test(ld.period)
              ? 'year'
              : 'month';
    if (grain === 'month') continue;

    const targetMonths = seed.months.filter(
      (m) => !seed.isActualByMonth[m] && getCoarsePeriodLabel(m, grain) === ld.period
    );
    if (targetMonths.length === 0) continue;

    const bMap = baseByKeyMonth.get(itemKey) || {};
    const baseSum = targetMonths.reduce((s, m) => s + Math.max(0, bMap[m] || 0), 0);
    let assigned = 0;
    targetMonths.forEach((m, idx) => {
      const share = baseSum > PROP_EPS ? Math.max(0, bMap[m] || 0) / baseSum : 1 / targetMonths.length;
      const part = idx === targetMonths.length - 1 ? dVal - assigned : dVal * share;
      assigned += part;
      dMap[m] = (dMap[m] || 0) + part;
    });
  }

  return {
    ...seed,
    items: seed.items.map((it) => ({
      ...it,
      deltaByMonth: deltaByKeyMonth.get(`${it.fuId}__${it.apg}`) || {},
    })),
  };
}

/** Convert an ActivityLeafSeed from backend preview into an initial store snapshot. */
export function snapshotFromLeafSeed(params: {
  sessionKey: string;
  seed: ActivityLeafSeed;
  mode: EntryMode;
  sameInAllPeriods: boolean;
  defaultRoType?: EntryRowType;
  defaultLikelihood?: number;
}): EntryDeltaSnapshot {
  const {
    sessionKey,
    seed,
    mode,
    sameInAllPeriods,
    defaultRoType = 'opportunity',
    defaultLikelihood,
  } = params;
  const resolvedDefaultLikelihood =
    defaultLikelihood !== undefined && Number.isFinite(defaultLikelihood)
      ? Math.min(100, Math.max(0, defaultLikelihood))
      : null;
  const leaves: EntryLeafMeta[] = seed.items.map((it) => ({
    fuId: it.fuId,
    forecastUnit: it.forecastUnit,
    fgId: it.fgId,
    forecastGroup: it.forecastGroup,
    brandId: it.brandId,
    brand: it.brand,
    sopId: it.sopId,
    sop: it.sop,
    categoryId: it.categoryId,
    category: it.category,
    apg: it.apg,
    unitsPerCase: it.unitsPerCase,
    kgPerUnit: it.kgPerUnit,
    price: it.price,
  }));
  const baseByCell: Record<string, number> = {};
  const deltaByCell: Record<string, number> = {};
  const roTypeByCell: Record<string, EntryRowType> = {};
  const likelihoodByCell: Record<string, number> = {};
  const isActualByMonth: Record<string, boolean> = { ...seed.isActualByMonth };

  for (const it of seed.items) {
    for (const m of seed.months) {
      const k = cellKey(it.fuId, it.apg, m);
      baseByCell[k] = Number(it.baseByMonth[m]) || 0;
      // Actualized months are strictly 0
      const d = isActualByMonth[m] ? 0 : Number(it.deltaByMonth[m]) || 0;
      deltaByCell[k] = d;
      const savedType = it.roTypeByMonth?.[m];
      roTypeByCell[k] =
        savedType === 'opportunity' || savedType === 'risk'
          ? savedType
          : Math.abs(d) > EPS
            ? d < 0
              ? 'risk'
              : 'opportunity'
            : defaultRoType;
      const savedLik = it.likelihoodByMonth?.[m];
      if (savedLik !== undefined && Number.isFinite(Number(savedLik))) {
        likelihoodByCell[k] = Math.min(100, Math.max(0, Number(savedLik)));
      } else if (resolvedDefaultLikelihood !== null) {
        likelihoodByCell[k] = resolvedDefaultLikelihood;
      }
    }
  }

  return {
    sessionKey,
    mode,
    sameInAllPeriods,
    leaves,
    months: [...seed.months],
    weeks: seed.weeks ? seed.weeks.map((w) => ({ ...w, monthShares: [...w.monthShares] })) : [],
    baseByCell,
    isActualByMonth,
    deltaByCell,
    overriddenCells: {},
    defaultRoType,
    defaultLikelihood: resolvedDefaultLikelihood,
    roTypeByCell,
    likelihoodByCell,
    initialRoTypeByCell: { ...roTypeByCell },
    initialLikelihoodByCell: { ...likelihoodByCell },
    initialDeltaByCell: { ...deltaByCell },
  };
}

/** Helper used only in unit tests to verify measure round-trips if needed. */
export { convertToBaseUnits };

interface EntryDeltaStore extends EntryDeltaSnapshot {
  hasChanges: boolean;
  initSession: (params: {
    sessionKey: string;
    seed: ActivityLeafSeed;
    mode: EntryMode;
    sameInAllPeriods: boolean;
    defaultRoType?: EntryRowType;
    defaultLikelihood?: number;
  }) => void;
  setMode: (mode: EntryMode) => void;
  setSameInAllPeriods: (sameInAllPeriods: boolean) => void;
  setRowType: (params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    roType: EntryRowType;
  }) => void;
  setRowLikelihood: (params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    likelihood: number | null;
  }) => void;
  commitCell: (params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    period: string;
    grain: TimeGrain;
    typed: number;
    measure: string;
    currency: string;
  }) => void;
  commitRowUniform: (params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    grain: TimeGrain;
    typed: number;
    measure: string;
    currency: string;
  }) => void;
  revertCell: (params: {
    level: ProductLevelNum;
    nodeId: string;
    apg?: string;
    period: string;
    grain: TimeGrain;
  }) => void;
  clearSession: () => void;
}

const EMPTY_SNAPSHOT: EntryDeltaSnapshot = {
  sessionKey: null,
  mode: 'pct',
  sameInAllPeriods: true,
  leaves: [],
  months: [],
  weeks: [],
  baseByCell: {},
  isActualByMonth: {},
  deltaByCell: {},
  overriddenCells: {},
  defaultRoType: 'opportunity',
  defaultLikelihood: null,
  roTypeByCell: {},
  likelihoodByCell: {},
  initialRoTypeByCell: {},
  initialLikelihoodByCell: {},
  initialDeltaByCell: {},
};

export const useEntryDeltaStore = create<EntryDeltaStore>((set) => ({
  ...EMPTY_SNAPSHOT,
  hasChanges: false,

  initSession: ({ sessionKey, seed, mode, sameInAllPeriods, defaultRoType, defaultLikelihood }) =>
    set((state) => {
      // Never re-initialize or wipe edits while the same session is active
      if (state.sessionKey === sessionKey && state.leaves.length > 0) {
        return state;
      }
      return {
        ...snapshotFromLeafSeed({
          sessionKey,
          seed,
          mode,
          sameInAllPeriods,
          defaultRoType,
          defaultLikelihood,
        }),
        hasChanges: false,
      };
    }),

  // Mode is strictly an input/display lens — NEVER touches deltaByCell
  setMode: (mode) => set({ mode }),

  // Toggle is strictly a display/entry switch — NEVER touches deltaByCell
  setSameInAllPeriods: (sameInAllPeriods) => set({ sameInAllPeriods }),

  setRowType: ({ level, nodeId, apg, roType }) =>
    set((state) => {
      if (!state.sessionKey) return state;
      const idKey = levelIdField(level);
      const nextRoType = { ...state.roTypeByCell };
      const nextDelta = { ...state.deltaByCell };
      const sign = roType === 'risk' ? -1 : 1;
      for (const leaf of state.leaves) {
        if (leaf[idKey] !== nodeId) continue;
        if (apg && leaf.apg !== apg) continue;
        for (const m of state.months) {
          if (state.isActualByMonth[m]) continue;
          const k = cellKey(leaf.fuId, leaf.apg, m);
          nextRoType[k] = roType;
          const d = nextDelta[k] || 0;
          if (Math.abs(d) > EPS) {
            nextDelta[k] = Math.abs(d) * sign;
          }
        }
      }
      return { roTypeByCell: nextRoType, deltaByCell: nextDelta, hasChanges: true };
    }),

  setRowLikelihood: ({ level, nodeId, apg, likelihood }) =>
    set((state) => {
      if (!state.sessionKey) return state;
      const idKey = levelIdField(level);
      const nextLik = { ...state.likelihoodByCell };
      const clamped =
        likelihood !== null && Number.isFinite(likelihood)
          ? Math.min(100, Math.max(0, likelihood))
          : null;
      for (const leaf of state.leaves) {
        if (leaf[idKey] !== nodeId) continue;
        if (apg && leaf.apg !== apg) continue;
        for (const m of state.months) {
          if (state.isActualByMonth[m]) continue;
          const k = cellKey(leaf.fuId, leaf.apg, m);
          if (clamped === null) {
            delete nextLik[k];
          } else {
            nextLik[k] = clamped;
          }
        }
      }
      return { likelihoodByCell: nextLik, hasChanges: true };
    }),

  commitCell: (params) =>
    set((state) => {
      if (!state.sessionKey) return state;
      const next = applyCellEdit(state, { ...params, mode: state.mode });
      return { ...next, hasChanges: true };
    }),

  commitRowUniform: (params) =>
    set((state) => {
      if (!state.sessionKey) return state;
      const next = applyRowUniformEdit(state, { ...params, mode: state.mode });
      return { ...next, hasChanges: true };
    }),

  revertCell: (params) =>
    set((state) => {
      if (!state.sessionKey) return state;
      const next = applyCellRevert(state, params);
      return { ...next, hasChanges: true };
    }),

  clearSession: () => set({ ...EMPTY_SNAPSHOT, hasChanges: false }),
}));
