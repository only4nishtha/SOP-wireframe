export const SHARE_HISTORY_MONTHS = 6;
export const RECONCILIATION_EPSILON = 0.01;

export type ProductLevelNum = 1 | 2 | 3 | 4 | 5;
export type EntryMode = 'pct' | 'abs' | 'new_value';
export type EntryRowType = 'opportunity' | 'risk';

export const ENTRY_CHANGE_RAG_THRESHOLDS = {
  amberPct: 10,
  redPct: 15,
} as const;

export type EntryChangeRag = 'none' | 'amber' | 'red';

export function getEntryChangeRag(pctChange: number | null): EntryChangeRag {
  if (pctChange === null || !Number.isFinite(pctChange)) return 'none';
  const abs = Math.abs(pctChange);
  if (abs > ENTRY_CHANGE_RAG_THRESHOLDS.redPct) return 'red';
  if (abs > ENTRY_CHANGE_RAG_THRESHOLDS.amberPct) return 'amber';
  return 'none';
}

export interface EntryCellMathInput {
  mode: EntryMode;
  /** Current selected forecast for this cell at the level shown */
  base: number;
  /** User-typed value in the active mode (used when delta is omitted) */
  typed?: number;
  /** Pre-computed delta (e.g. rolled up from children or server preview) */
  delta?: number;
  /** Display scale divisor (e.g. 1, 1000, 1_000_000) */
  divisor?: number;
  /** Display rounding decimals (e.g. 0, 1, 2) */
  decimals?: number;
}

export interface EntryCellDisplay {
  base: number;
  delta: number;
  newValue: number;
  deltaPct: number | null;
  baseText: string;
  deltaText: string;
  newValueText: string;
  deltaPctText: string;
}

export interface EntryCellMathResult {
  mode: EntryMode;
  base: number;
  delta: number;
  newValue: number;
  deltaPct: number | null;
  /** Editable value in the active mode (unscaled for abs/new_value, % for pct) */
  inputValue: number;
  rag: EntryChangeRag;
  display: EntryCellDisplay;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((val + Number.EPSILON * Math.sign(val)) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Single pure entry-panel maths function shared by the panel, RAG, tooltip,
 * confirm dialog, disaggregation, and live preview.
 * Assumptions: typed value is always the full impact (type sets sign); likelihood is never applied.
 */
export function computeEntryMath(input: EntryCellMathInput): EntryCellMathResult {
  const { mode, base: rawBase, typed = 0, delta: deltaOverride, divisor = 1, decimals = 0 } = input;
  const base = Number.isFinite(rawBase) ? rawBase : 0;
  const safeDivisor = Number.isFinite(divisor) && divisor !== 0 ? divisor : 1;
  const safeDecimals = Math.max(0, Math.floor(Number.isFinite(decimals) ? decimals : 0));

  let delta: number;
  if (deltaOverride !== undefined && Number.isFinite(deltaOverride)) {
    delta = deltaOverride;
  } else {
    const t = Number.isFinite(typed) ? typed : 0;
    if (mode === 'pct') {
      delta = base * (t / 100);
    } else if (mode === 'new_value') {
      delta = t - base;
    } else {
      delta = t;
    }
  }

  // Treat sub-floating-point noise as exact 0
  if (Math.abs(delta) < 1e-12) delta = 0;

  const newValue = base + delta;
  const deltaPct = base !== 0 ? (delta / base) * 100 : null;
  const cleanDeltaPct = deltaPct !== null && Math.abs(deltaPct) < 1e-12 ? 0 : deltaPct;
  const inputValue =
    mode === 'pct'
      ? (cleanDeltaPct ?? 0)
      : mode === 'new_value'
        ? newValue
        : delta;
  const rag: EntryChangeRag = delta === 0 ? 'none' : getEntryChangeRag(cleanDeltaPct);

  // Round base & delta independently at display scale, then derive displayNew = round(displayBase + displayDelta)
  // so displayed numbers always add up cleanly (e.g. 43.0 + 8.6 = 51.6).
  const displayBase = roundTo(base / safeDivisor, safeDecimals);
  const displayDelta = roundTo(delta / safeDivisor, safeDecimals);
  const displayNew = roundTo(displayBase + displayDelta, safeDecimals);
  const displayDeltaPct = cleanDeltaPct !== null ? roundTo(cleanDeltaPct, 1) : null;

  const baseText = displayBase.toFixed(safeDecimals);
  const newValueText = displayNew.toFixed(safeDecimals);
  const deltaText =
    displayDelta === 0
      ? (safeDecimals > 0 ? (0).toFixed(safeDecimals) : '0')
      : `${displayDelta > 0 ? '+' : ''}${displayDelta.toFixed(safeDecimals)}`;
  const deltaPctText =
    displayDeltaPct === null
      ? 'N/A'
      : displayDeltaPct === 0
        ? '0.0%'
        : `${displayDeltaPct > 0 ? '+' : ''}${displayDeltaPct.toFixed(1)}%`;

  return {
    mode,
    base,
    delta,
    newValue,
    deltaPct: cleanDeltaPct,
    inputValue,
    rag,
    display: {
      base: displayBase,
      delta: displayDelta,
      newValue: displayNew,
      deltaPct: displayDeltaPct,
      baseText,
      deltaText,
      newValueText,
      deltaPctText,
    },
  };
}

export const APG_CANONICAL_ORDER = [
  'Modern Trade',
  'General Trade',
  'E-commerce',
  'Quick Commerce',
] as const;

export interface DisaggItemInput {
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
  hist6m: number;
  baseByPeriod: Record<string, number>;
}

export interface ActivityRowEntryInput {
  nodeId: string;
  apg: string;
  sameInAllPeriods?: boolean;
  uniformValue?: number;
  byPeriod: Record<string, number>;
}

export interface ActivityUpliftInput {
  mode: EntryMode;
  sameInAllPeriods?: boolean;
  byPeriod: Record<string, number>;
  byRow?: Record<string, ActivityRowEntryInput>;
}

export interface ActivityOverrideInput {
  level: ProductLevelNum;
  nodeId: string;
  apg?: string;
  period: string;
  value: number;
}

export interface ActivityFuLineResult {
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
  period: string;
  share: number;
  base: number;
  delta: number;
  result: number;
}

export interface ActivityEntryTableRow {
  rowKey: string;
  nodeId: string;
  name: string;
  level: ProductLevelNum;
  categoryId: string;
  category: string;
  sopId: string;
  sop: string;
  brandId: string;
  brand: string;
  fgId: string;
  forecastGroup: string;
  fuId: string;
  forecastUnit: string;
  apg: string;
  share: number;
  baseByPeriod: Record<string, number>;
  deltaByPeriod: Record<string, number>;
  resultByPeriod: Record<string, number>;
  enteredDeltaByPeriod: Record<string, number>;
  diffByPeriod: Record<string, number>;
  hasMismatch: boolean;
  overriddenPeriods: string[];
  rowType?: EntryRowType | 'mixed';
  likelihood?: number | null;
}

export interface ActivityReconciliationCell {
  level: ProductLevelNum;
  nodeId: string;
  nodeName: string;
  apg: string;
  period: string;
  enteredDelta: number;
  childrenDelta: number;
  diff: number;
}

export interface ActivityReconciliationSummary {
  hasMismatch: boolean;
  mismatchCount: number;
  mismatchedCells: ActivityReconciliationCell[];
}

export interface DisaggFlag {
  type: string;
  level?: number;
  nodeId?: string;
  parentId?: string;
  period?: string;
  message: string;
}

export interface DisaggResult {
  fuLines: ActivityFuLineResult[];
  rowsByLevel: Record<number, ActivityEntryTableRow[]>;
  reconciliation: ActivityReconciliationSummary;
  delta: { total: number; byPeriod: Record<string, number> };
  flags: DisaggFlag[];
}

export function rowKey(nodeId: string, apg: string): string {
  return `${nodeId}__${apg}`;
}

export function periodPluralLabel(grain?: string): string {
  switch ((grain || 'month').toLowerCase()) {
    case 'year': return 'years';
    case 'half':
    case 'half-year':
    case 'half_year': return 'half-years';
    case 'quarter': return 'quarters';
    case 'week': return 'weeks';
    case 'month':
    default: return 'months';
  }
}

export function levelIdField(
  level: number
): keyof Pick<DisaggItemInput, 'categoryId' | 'sopId' | 'brandId' | 'fgId' | 'fuId'> {
  switch (level) {
    case 1: return 'categoryId';
    case 2: return 'sopId';
    case 3: return 'brandId';
    case 4: return 'fgId';
    case 5:
    default: return 'fuId';
  }
}

function levelNameField(
  level: number
): keyof Pick<DisaggItemInput, 'category' | 'sop' | 'brand' | 'forecastGroup' | 'forecastUnit'> {
  switch (level) {
    case 1: return 'category';
    case 2: return 'sop';
    case 3: return 'brand';
    case 4: return 'forecastGroup';
    case 5:
    default: return 'forecastUnit';
  }
}

function apgSortIndex(apg: string): number {
  const idx = (APG_CANONICAL_ORDER as readonly string[]).indexOf(apg);
  return idx === -1 ? 999 : idx;
}

function sortByHierarchyAndApg<T extends { level: number; category: string; sop: string; brand: string; forecastGroup: string; forecastUnit: string; apg: string }>(
  rows: T[]
): T[] {
  return rows.sort((a, b) => {
    const cmpCat = a.category.localeCompare(b.category);
    if (cmpCat !== 0) return cmpCat;
    if (a.level >= 2) {
      const cmpSop = a.sop.localeCompare(b.sop);
      if (cmpSop !== 0) return cmpSop;
    }
    if (a.level >= 3) {
      const cmpBrand = a.brand.localeCompare(b.brand);
      if (cmpBrand !== 0) return cmpBrand;
    }
    if (a.level >= 4) {
      const cmpFg = a.forecastGroup.localeCompare(b.forecastGroup);
      if (cmpFg !== 0) return cmpFg;
    }
    if (a.level >= 5) {
      const cmpFu = a.forecastUnit.localeCompare(b.forecastUnit);
      if (cmpFu !== 0) return cmpFu;
    }
    const ai = apgSortIndex(a.apg);
    const bi = apgSortIndex(b.apg);
    if (ai !== bi) return ai - bi;
    return a.apg.localeCompare(b.apg);
  });
}

/**
 * Compute top-down shares from startLevel down to forecast units (level 5)
 * within each (startNodeId, apg) group pro-rata to the current selected forecast (base),
 * falling back to equal split only when the parent base is 0.
 */
function computeFuSharesWithinGroup(
  items: DisaggItemInput[],
  startLevel: ProductLevelNum,
  parentId: string,
  period: string,
  flags: DisaggFlag[],
  emitFlags: boolean
): Map<DisaggItemInput, number> {
  const shares = new Map<DisaggItemInput, number>();
  const itemWeight = (it: DisaggItemInput) => Math.max(0, it.baseByPeriod[period] || 0);

  const walk = (subset: DisaggItemInput[], level: number, curParentId: string, parentShare: number) => {
    if (level >= 5) {
      const sumBase = subset.reduce((s, it) => s + itemWeight(it), 0);
      if (sumBase > 0) {
        for (const it of subset) {
          shares.set(it, parentShare * (itemWeight(it) / sumBase));
        }
      } else {
        const eq = subset.length > 0 ? parentShare / subset.length : 0;
        for (const it of subset) shares.set(it, eq);
        if (emitFlags && subset.length > 1) {
          flags.push({
            type: 'zero_base_equal_split',
            level: 5,
            parentId: curParentId,
            period,
            message: `Zero base forecast under ${curParentId} (${period}); split equally across ${subset.length} items.`,
          });
        }
      }
      return;
    }

    const nextField = levelIdField(level + 1);
    const byChild = new Map<string, DisaggItemInput[]>();
    for (const it of subset) {
      const cId = it[nextField];
      let arr = byChild.get(cId);
      if (!arr) {
        arr = [];
        byChild.set(cId, arr);
      }
      arr.push(it);
    }

    let totalBase = 0;
    const childBase = new Map<string, number>();
    for (const [cId, cItems] of byChild.entries()) {
      const b = cItems.reduce((s, it) => s + itemWeight(it), 0);
      childBase.set(cId, b);
      totalBase += b;
    }

    const childCount = byChild.size;
    if (emitFlags && totalBase <= 0 && childCount > 1) {
      flags.push({
        type: 'zero_base_equal_split',
        level: level + 1,
        parentId: curParentId,
        period,
        message: `Zero base forecast under ${curParentId} (${period}); split equally across ${childCount} children.`,
      });
    }

    for (const [cId, cItems] of byChild.entries()) {
      const share = totalBase > 0 ? childBase.get(cId)! / totalBase : 1 / childCount;
      walk(cItems, level + 1, cId, parentShare * share);
    }
  };

  walk(items, startLevel, parentId, 1.0);
  return shares;
}

function getRowInputValue(
  uplift: ActivityUpliftInput,
  entryNodeId: string,
  apg: string,
  period: string
): number | null {
  const byRow = uplift.byRow;
  if (byRow && Object.keys(byRow).length > 0) {
    const entry = byRow[rowKey(entryNodeId, apg)];
    if (!entry) return 0;
    const useUniform = entry.sameInAllPeriods ?? uplift.sameInAllPeriods ?? true;
    if (useUniform) {
      return Number(entry.uniformValue) || 0;
    }
    return Number(entry.byPeriod?.[period]) || 0;
  }
  return null;
}

/**
 * Pure disaggregation + rollup + reconciliation across hierarchy levels 1..5
 * grouped by (product node at level, APG).
 */
export function disaggregateAndReconcile(params: {
  items: DisaggItemInput[];
  entryLevel: ProductLevelNum;
  periods: string[];
  uplift: ActivityUpliftInput;
  overrides?: ActivityOverrideInput[];
}): DisaggResult {
  const { items, entryLevel, periods, uplift, overrides = [] } = params;
  const flags: DisaggFlag[] = [];
  const entryField = levelIdField(entryLevel);

  // Group items by entry-level row: (entryNodeId, apg)
  const itemsByEntryRow = new Map<string, { nodeId: string; apg: string; items: DisaggItemInput[] }>();
  for (const it of items) {
    const nodeId = it[entryField];
    const key = rowKey(nodeId, it.apg);
    let grp = itemsByEntryRow.get(key);
    if (!grp) {
      grp = { nodeId, apg: it.apg, items: [] };
      itemsByEntryRow.set(key, grp);
    }
    grp.items.push(it);
  }

  // Compute total scope base across selected periods for summary share metadata
  let totalScopeBase = 0;
  for (const it of items) {
    for (const p of periods) totalScopeBase += Math.max(0, it.baseByPeriod[p] || 0);
  }
  const entryRowCount = itemsByEntryRow.size || 1;

  // Track entered delta at entry level per (entryRowKey, period)
  const enteredDeltaByRowPeriod = new Map<string, Record<string, number>>();
  const fuLines: ActivityFuLineResult[] = [];
  const lineByItemPeriod = new Map<string, { line: ActivityFuLineResult; item: DisaggItemInput }>();
  const mode: EntryMode = uplift?.mode || 'pct';

  // Precompute per-period entry row global share (pro-rata to base, equal fallback) for legacy byPeriod fallback
  const entryRowGlobalShareByPeriod = new Map<string, Map<string, number>>();
  for (const p of periods) {
    const shareMap = new Map<string, number>();
    let periodTotalBase = 0;
    const rowBaseMap = new Map<string, number>();
    for (const [eKey, grp] of itemsByEntryRow.entries()) {
      const b = grp.items.reduce((s, it) => s + Math.max(0, it.baseByPeriod[p] || 0), 0);
      rowBaseMap.set(eKey, b);
      periodTotalBase += b;
    }
    for (const eKey of itemsByEntryRow.keys()) {
      shareMap.set(
        eKey,
        periodTotalBase > 0 ? (rowBaseMap.get(eKey)! / periodTotalBase) : (1 / entryRowCount)
      );
    }
    entryRowGlobalShareByPeriod.set(p, shareMap);
  }

  for (const [eKey, grp] of itemsByEntryRow.entries()) {
    const enteredByP: Record<string, number> = {};
    for (const p of periods) {
      const rowBase = grp.items.reduce((s, it) => s + (it.baseByPeriod[p] || 0), 0);
      const rowInput = getRowInputValue(uplift, grp.nodeId, grp.apg, p);
      let rowDelta = 0;
      if (rowInput !== null) {
        rowDelta = computeEntryMath({ mode, base: rowBase, typed: rowInput }).delta;
      } else {
        const legacyVal = Number(uplift?.byPeriod?.[p]) || 0;
        const gShare = entryRowGlobalShareByPeriod.get(p)?.get(eKey) || 0;
        if (mode === 'pct') {
          rowDelta = computeEntryMath({ mode: 'pct', base: rowBase, typed: legacyVal }).delta;
        } else if (mode === 'new_value') {
          rowDelta = computeEntryMath({ mode: 'new_value', base: rowBase, typed: legacyVal * gShare }).delta;
        } else {
          rowDelta = computeEntryMath({ mode: 'abs', base: rowBase, typed: legacyVal * gShare }).delta;
        }
      }
      enteredByP[p] = rowDelta;

      const periodShares = computeFuSharesWithinGroup(grp.items, entryLevel, grp.nodeId, p, flags, true);
      for (const it of grp.items) {
        const share = periodShares.get(it) || 0;
        const base = it.baseByPeriod[p] || 0;
        const delta = rowDelta * share;
        const line: ActivityFuLineResult = {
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
          period: p,
          share,
          base,
          delta,
          result: base + delta,
        };
        fuLines.push(line);
        lineByItemPeriod.set(`${it.fuId}__${it.apg}__${p}`, { line, item: it });
      }
    }
    enteredDeltaByRowPeriod.set(eKey, enteredByP);
  }

  // Apply overrides (higher level <5 first, then FU level 5 as source of truth)
  const sortedOverrides = [...overrides]
    .filter((ov) => ov.level > entryLevel)
    .sort((a, b) => a.level - b.level);

  const overrideTargets = new Map<string, number>(); // `${level}__${nodeId}__${apg}__${period}` -> value
  const overriddenRowPeriods = new Map<string, Set<string>>(); // `${level}__${nodeId}__${apg}` -> Set<period>

  for (const ov of sortedOverrides) {
    const idKey = levelIdField(ov.level);
    const matchingEntries = Array.from(lineByItemPeriod.values()).filter(
      ({ line }) =>
        line.period === ov.period &&
        line[idKey] === ov.nodeId &&
        (!ov.apg || line.apg === ov.apg)
    );
    if (matchingEntries.length === 0) continue;

    // Group matching entries by APG so shares are computed per APG row
    const byApg = new Map<string, Array<{ line: ActivityFuLineResult; item: DisaggItemInput }>>();
    for (const entry of matchingEntries) {
      let arr = byApg.get(entry.line.apg);
      if (!arr) {
        arr = [];
        byApg.set(entry.line.apg, arr);
      }
      arr.push(entry);
    }

    for (const [apgName, entries] of byApg.entries()) {
      const localShares = computeFuSharesWithinGroup(
        entries.map((e) => e.item),
        ov.level,
        ov.nodeId,
        ov.period,
        flags,
        false
      );
      // If override had no apg, split proportionally across matching APGs by base; otherwise full ov.value
      let targetVal = Number(ov.value) || 0;
      if (!ov.apg && byApg.size > 1) {
        const apgBase = entries.reduce((s, e) => s + Math.max(0, e.item.baseByPeriod[ov.period] || 0), 0);
        const allBase = matchingEntries.reduce((s, e) => s + Math.max(0, e.item.baseByPeriod[ov.period] || 0), 0);
        targetVal = allBase > 0 ? targetVal * (apgBase / allBase) : targetVal / byApg.size;
      }

      for (const entry of entries) {
        const sh = localShares.get(entry.item) || 0;
        entry.line.delta = targetVal * sh;
        entry.line.result = entry.line.base + entry.line.delta;
      }

      const ovKey = `${ov.level}__${ov.nodeId}__${apgName}`;
      overrideTargets.set(`${ovKey}__${ov.period}`, targetVal);
      let pSet = overriddenRowPeriods.get(ovKey);
      if (!pSet) {
        pSet = new Set();
        overriddenRowPeriods.set(ovKey, pSet);
      }
      pSet.add(ov.period);
    }
  }

  // Roll up from FU lines to all levels 1..5 grouped by (nodeId, apg)
  const rowsByLevel: Record<number, ActivityEntryTableRow[]> = {};
  const mismatchedCells: ActivityReconciliationCell[] = [];

  for (const lvl of [1, 2, 3, 4, 5] as ProductLevelNum[]) {
    const idKey = levelIdField(lvl);
    const nameKey = levelNameField(lvl);

    const groupedItems = new Map<string, DisaggItemInput[]>();
    for (const it of items) {
      const nId = it[idKey];
      const key = rowKey(nId, it.apg);
      let arr = groupedItems.get(key);
      if (!arr) {
        arr = [];
        groupedItems.set(key, arr);
      }
      arr.push(it);
    }

    const levelRows: ActivityEntryTableRow[] = [];
    for (const [rKey, rItems] of groupedItems.entries()) {
      const sample = rItems[0];
      const nodeId = sample[idKey];
      const name = sample[nameKey];
      const apg = sample.apg;
      const rowBaseTotal = rItems.reduce(
        (s, it) => s + periods.reduce((ps, p) => ps + Math.max(0, it.baseByPeriod[p] || 0), 0),
        0
      );
      const share = totalScopeBase > 0 ? rowBaseTotal / totalScopeBase : 1 / groupedItems.size;

      const baseByPeriod: Record<string, number> = {};
      const deltaByPeriod: Record<string, number> = {};
      const resultByPeriod: Record<string, number> = {};
      const enteredDeltaByPeriod: Record<string, number> = {};
      const diffByPeriod: Record<string, number> = {};

      const ovKey = `${lvl}__${nodeId}__${apg}`;
      const ovPeriods = overriddenRowPeriods.get(ovKey);
      let hasMismatch = false;

      for (const p of periods) {
        let baseSum = 0;
        let deltaSum = 0;
        for (const it of rItems) {
          const entry = lineByItemPeriod.get(`${it.fuId}__${apg}__${p}`);
          if (entry) {
            baseSum += entry.line.base;
            deltaSum += entry.line.delta;
          }
        }
        baseByPeriod[p] = baseSum;
        deltaByPeriod[p] = deltaSum;
        resultByPeriod[p] = baseSum + deltaSum;

        if (lvl === entryLevel) {
          const entered = enteredDeltaByRowPeriod.get(rKey)?.[p] ?? deltaSum;
          enteredDeltaByPeriod[p] = entered;
          const diff = entered - deltaSum;
          const cleanDiff = Math.abs(diff) <= RECONCILIATION_EPSILON ? 0 : diff;
          diffByPeriod[p] = cleanDiff;
          if (cleanDiff !== 0) {
            hasMismatch = true;
            mismatchedCells.push({
              level: lvl,
              nodeId,
              nodeName: name,
              apg,
              period: p,
              enteredDelta: entered,
              childrenDelta: deltaSum,
              diff: cleanDiff,
            });
          }
        } else if (lvl > entryLevel && lvl < 5 && overrideTargets.has(`${ovKey}__${p}`)) {
          const entered = overrideTargets.get(`${ovKey}__${p}`)!;
          enteredDeltaByPeriod[p] = entered;
          const diff = entered - deltaSum;
          const cleanDiff = Math.abs(diff) <= RECONCILIATION_EPSILON ? 0 : diff;
          diffByPeriod[p] = cleanDiff;
          if (cleanDiff !== 0) {
            hasMismatch = true;
            mismatchedCells.push({
              level: lvl,
              nodeId,
              nodeName: name,
              apg,
              period: p,
              enteredDelta: entered,
              childrenDelta: deltaSum,
              diff: cleanDiff,
            });
          }
        } else {
          enteredDeltaByPeriod[p] = deltaSum;
          diffByPeriod[p] = 0;
        }
      }

      levelRows.push({
        rowKey: rKey,
        nodeId,
        name,
        level: lvl,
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
        apg,
        share,
        baseByPeriod,
        deltaByPeriod,
        resultByPeriod,
        enteredDeltaByPeriod,
        diffByPeriod,
        hasMismatch,
        overriddenPeriods: ovPeriods ? Array.from(ovPeriods) : [],
      });
    }

    rowsByLevel[lvl] = sortByHierarchyAndApg(levelRows);
  }

  let totalDelta = 0;
  const deltaByPeriod: Record<string, number> = {};
  for (const p of periods) deltaByPeriod[p] = 0;
  for (const line of fuLines) {
    totalDelta += line.delta;
    deltaByPeriod[line.period] = (deltaByPeriod[line.period] || 0) + line.delta;
  }

  return {
    fuLines,
    rowsByLevel,
    reconciliation: {
      hasMismatch: mismatchedCells.length > 0,
      mismatchCount: mismatchedCells.length,
      mismatchedCells,
    },
    delta: {
      total: totalDelta,
      byPeriod: deltaByPeriod,
    },
    flags,
  };
}

/**
 * Spread remainder by 6-month actual shares so children sum to entered value
 * for all mismatched cells (or a single target row/period).
 */
export function autoBalanceOverrides(params: {
  items: DisaggItemInput[];
  entryLevel: ProductLevelNum;
  periods: string[];
  uplift: ActivityUpliftInput;
  overrides: ActivityOverrideInput[];
  target?: { nodeId?: string; apg?: string; period?: string };
}): ActivityOverrideInput[] {
  const { items, entryLevel, periods, uplift, overrides, target } = params;
  if (entryLevel >= 5) return overrides;

  const entryField = levelIdField(entryLevel);
  const nextOverrides = overrides.map((o) => ({ ...o }));

  const findOverrideIdx = (lvl: ProductLevelNum, nodeId: string, apg: string, period: string) =>
    nextOverrides.findIndex(
      (o) => o.level === lvl && o.nodeId === nodeId && (!o.apg || o.apg === apg) && o.period === period
    );

  const upsertOverride = (lvl: ProductLevelNum, nodeId: string, apg: string, period: string, value: number) => {
    const idx = findOverrideIdx(lvl, nodeId, apg, period);
    if (idx >= 0) {
      nextOverrides[idx] = { level: lvl, nodeId, apg, period, value };
    } else {
      nextOverrides.push({ level: lvl, nodeId, apg, period, value });
    }
  };

  // Group items by (entryNodeId, apg)
  const entryGroups = new Map<string, { nodeId: string; apg: string; items: DisaggItemInput[] }>();
  for (const it of items) {
    const nId = it[entryField];
    const key = rowKey(nId, it.apg);
    let grp = entryGroups.get(key);
    if (!grp) {
      grp = { nodeId: nId, apg: it.apg, items: [] };
      entryGroups.set(key, grp);
    }
    grp.items.push(it);
  }

  const targetPeriods = target?.period ? [target.period] : periods;

  for (const grp of entryGroups.values()) {
    if (target?.apg && grp.apg !== target.apg) continue;
    if (target?.nodeId && grp.nodeId !== target.nodeId) {
      // Allow matching if target.nodeId is an intermediate node under grp
      const hasTarget = grp.items.some((it) =>
        ([1, 2, 3, 4, 5] as ProductLevelNum[]).some((l) => it[levelIdField(l)] === target.nodeId)
      );
      if (!hasTarget) continue;
    }

    for (const p of targetPeriods) {
      let current = disaggregateAndReconcile({
        items: grp.items,
        entryLevel,
        periods: [p],
        uplift,
        overrides: nextOverrides,
      });

      const balanceNode = (lvl: ProductLevelNum, parentId: string, parentTargetDelta: number) => {
        if (lvl >= 5) return;
        const childLevel = (lvl + 1) as ProductLevelNum;
        const parentField = levelIdField(lvl);
        const childField = levelIdField(childLevel);

        const parentItems = grp.items.filter((it) => it[parentField] === parentId);
        const childrenMap = new Map<string, DisaggItemInput[]>();
        for (const it of parentItems) {
          const cId = it[childField];
          let arr = childrenMap.get(cId);
          if (!arr) {
            arr = [];
            childrenMap.set(cId, arr);
          }
          arr.push(it);
        }
        const childIds = Array.from(childrenMap.keys());
        if (childIds.length === 0) return;

        // Current rolled-up delta per child from current state
        const childRowMap = new Map(
          (current.rowsByLevel[childLevel] || []).map((r) => [r.nodeId, r])
        );
        const childCurrentDelta = new Map<string, number>();
        for (const cId of childIds) {
          childCurrentDelta.set(cId, childRowMap.get(cId)?.deltaByPeriod[p] ?? 0);
        }

        const currentSum = childIds.reduce((s, cId) => s + (childCurrentDelta.get(cId) || 0), 0);
        const diff = parentTargetDelta - currentSum;

        if (Math.abs(diff) > RECONCILIATION_EPSILON) {
          // Determine which children are locked by an explicit override at childLevel or deeper
          const isChildLocked = (cId: string): boolean => {
            if (findOverrideIdx(childLevel, cId, grp.apg, p) >= 0) return true;
            const cItems = childrenMap.get(cId) || [];
            return nextOverrides.some(
              (o) =>
                o.level > childLevel &&
                (!o.apg || o.apg === grp.apg) &&
                o.period === p &&
                cItems.some((it) => it[levelIdField(o.level)] === o.nodeId)
            );
          };

          const unlocked = childIds.filter((cId) => !isChildLocked(cId));
          const adjustTargets = unlocked.length > 0 ? unlocked : childIds;

          const lockedSum = childIds
            .filter((cId) => !adjustTargets.includes(cId))
            .reduce((s, cId) => s + (childCurrentDelta.get(cId) || 0), 0);
          const targetTotalForAdjust = parentTargetDelta - lockedSum;
          const currentAdjustSum = adjustTargets.reduce(
            (s, cId) => s + (childCurrentDelta.get(cId) || 0),
            0
          );
          const rem = unlocked.length > 0 ? targetTotalForAdjust : parentTargetDelta - currentSum;

          const baseByChild = new Map<string, number>();
          let totalBase = 0;
          for (const cId of adjustTargets) {
            const b = (childrenMap.get(cId) || []).reduce((s, it) => s + Math.max(0, it.baseByPeriod[p] || 0), 0);
            baseByChild.set(cId, b);
            totalBase += b;
          }

          let assigned = 0;
          adjustTargets.forEach((cId, idx) => {
            const share =
              totalBase > 0 ? baseByChild.get(cId)! / totalBase : 1 / adjustTargets.length;
            let newVal: number;
            if (unlocked.length > 0) {
              newVal =
                idx === adjustTargets.length - 1
                  ? targetTotalForAdjust - assigned
                  : targetTotalForAdjust * share;
              assigned += newVal;
            } else {
              const deltaShare =
                idx === adjustTargets.length - 1 ? rem - assigned : rem * share;
              assigned += deltaShare;
              newVal = (childCurrentDelta.get(cId) || 0) + deltaShare;
            }
            upsertOverride(childLevel, cId, grp.apg, p, newVal);
            childCurrentDelta.set(cId, newVal);

            // If child had deeper overrides below it, clear or update them so they sum to newVal
            const cItems = childrenMap.get(cId) || [];
            if (childLevel < 5 && currentAdjustSum !== undefined) {
              for (let i = nextOverrides.length - 1; i >= 0; i--) {
                const o = nextOverrides[i];
                if (
                  o.level > childLevel &&
                  (!o.apg || o.apg === grp.apg) &&
                  o.period === p &&
                  cItems.some((it) => it[levelIdField(o.level)] === o.nodeId)
                ) {
                  // Only keep deeper overrides if we didn't reset unlocked children;
                  // if child itself was locked, cascade below it.
                  if (unlocked.length > 0) {
                    nextOverrides.splice(i, 1);
                  }
                }
              }
            }
          });
        }

        // Recurse into children to ensure deeper levels reconcile to each child's target
        for (const cId of childIds) {
          const ovIdx = findOverrideIdx(childLevel, cId, grp.apg, p);
          const childTarget =
            ovIdx >= 0 ? nextOverrides[ovIdx].value : (childCurrentDelta.get(cId) || 0);
          balanceNode(childLevel, cId, childTarget);
        }
      };

      // Pass 1: balance any explicitly overridden intermediate nodes bottom-up (lvl = 4 down to entryLevel + 1)
      // so their rolled-up delta equals their own override target before balancing their parent.
      for (let lvl = 4; lvl > entryLevel; lvl--) {
        const lField = levelIdField(lvl);
        const nodeIdsAtLvl = Array.from(new Set(grp.items.map((it) => it[lField])));
        for (const nId of nodeIdsAtLvl) {
          const ovIdx = findOverrideIdx(lvl as ProductLevelNum, nId, grp.apg, p);
          if (ovIdx >= 0) {
            balanceNode(lvl as ProductLevelNum, nId, nextOverrides[ovIdx].value);
          }
        }
      }

      // Pass 2: balance from entryLevel top-down
      current = disaggregateAndReconcile({
        items: grp.items,
        entryLevel,
        periods: [p],
        uplift,
        overrides: nextOverrides,
      });
      const entryRow = (current.rowsByLevel[entryLevel] || []).find((r) => r.nodeId === grp.nodeId);
      const entryTarget = entryRow?.enteredDeltaByPeriod[p] ?? 0;
      balanceNode(entryLevel, grp.nodeId, entryTarget);
    }
  }

  return nextOverrides;
}
