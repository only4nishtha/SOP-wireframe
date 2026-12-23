/**
 * aggregate.ts – single aggregate() used by all data endpoints.
 * One function ensures KPIs, charts, treemap and table always match.
 */
import masterData from '../data/masterData.json';
import { ACTUALS_CUTOFF, DATA_RANGE } from '../config';
import { DraftEditOverlay } from '../types';
import { activityRepository } from '../repositories/activityRepository';
import { scenarioRepository } from '../repositories/scenarioRepository';
import {
  ForecastSnapshot,
  CompareOverlapWindow,
  getSnapshotById,
  isMonthActualInSnapshot,
  isMonthInHorizon,
  isPeriodInCompareWindow,
} from '../shared/snapshots';
import {
  convertFromBaseUnits,
  normalizeCurrency,
  normalizeMeasure,
} from '../shared/measure';
import {
  AbcdFilter,
  computeDemandLayersForCell,
  createEmptyDemandLayers,
  DEMAND_LAYER_IDS,
  DemandLayerValues,
  finalizeRoundedDemandLayers,
  getFuAbcdSegment,
  getPromoShareForCell,
  PromoFilter,
  ScopeFilter,
} from '../shared/demandLayers';
export { normalizeMeasure };

export type MasterItem = typeof masterData.items[number];

const TODAY = ACTUALS_CUTOFF;

export interface PeriodInfo {
  label: string;
  start: string;
  end: string;
  isActual: boolean;
  priorYearLabel?: string;
  priorYear2Label?: string;
  grain: string;
}

/** Resolve all descendant fuIds for a set of scope node-ids */
export function descendantFuIds(scopeIds: Set<string>): Set<string> {
  if (scopeIds.size === 0) return new Set();

  const nodes = masterData.nodes as Array<{ id: string; parentId: string | null; level: number }>;
  const children: Record<string, string[]> = {};
  for (const n of nodes) {
    if (n.parentId) {
      (children[n.parentId] ||= []).push(n.id);
    }
  }

  const result = new Set<string>();
  const queue = [...scopeIds];
  while (queue.length) {
    const cur = queue.shift()!;
    const nodeInfo = nodes.find(n => n.id === cur);
    if (!nodeInfo) continue;
    if (nodeInfo.level === 5) {
      result.add(cur);
    }
    if (children[cur]) queue.push(...children[cur]);
  }
  return result;
}

/** Map a productLevel number to the item field name */
export function levelField(level: number): string {
  switch (level) {
    case 1: return 'categoryId';
    case 2: return 'sopId';
    case 3: return 'brandId';
    case 4: return 'fgId';
    case 5: return 'fuId';
    default: return 'categoryId';
  }
}

/** Human-readable field for grouping by level */
function levelNameField(level: number): string {
  switch (level) {
    case 1: return 'category';
    case 2: return 'sop';
    case 3: return 'brand';
    case 4: return 'forecastGroup';
    case 5: return 'forecastUnit';
    default: return 'category';
  }
}

/** Normalize time grain name */
export function normalizeGrain(grain?: string): 'year' | 'half' | 'quarter' | 'month' | 'week' {
  if (!grain) return 'month';
  const g = grain.toLowerCase().trim();
  if (g === 'year') return 'year';
  if (g === 'half' || g === 'half-year' || g === 'half_year') return 'half';
  if (g === 'quarter') return 'quarter';
  if (g === 'month') return 'month';
  if (g === 'week') return 'week';
  return 'month';
}

/** Normalize period label for matching */
export function normalizePeriodLabel(l: string): string {
  return l
    .replace(/\bFY2025\b/g, 'FY25')
    .replace(/\bFY2026\b/g, 'FY26')
    .replace(/\bFY2027\b/g, 'FY27')
    .replace(/\b2025\b/g, '25')
    .replace(/\b2026\b/g, '26')
    .replace(/\b2027\b/g, '27')
    .trim();
}

const MO_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface WeekWeight {
  week: any;
  weight: number;
}

/**
 * Returns period-to-weeks weights using allocation by days.
 * A week that straddles two months/quarters/years is split proportionally by days (d/7).
 */
export function getWeekWeightsForGrain(grainName?: string): Record<string, WeekWeight[]> {
  const norm = normalizeGrain(grainName);
  const weeks = masterData.weeks as any[];
  const result: Record<string, Map<string, { week: any; weight: number }>> = {};

  for (const w of weeks) {
    if (norm === 'week') {
      if (!result[w.wLabel]) result[w.wLabel] = new Map();
      result[w.wLabel].set(w.wLabel, { week: w, weight: 1.0 });
      continue;
    }

    const s = new Date(w.start + 'T00:00:00Z');
    for (let i = 0; i < 7; i++) {
      const cur = new Date(s.getTime() + i * 86400000);
      const yr = cur.getUTCFullYear();
      const yrStr = String(yr).slice(2);
      const mo = cur.getUTCMonth();
      let label = '';
      if (norm === 'month') {
        label = `${MO_NAMES[mo]} ${yrStr}`;
      } else if (norm === 'quarter') {
        label = `Q${Math.floor(mo / 3) + 1} ${yrStr}`;
      } else if (norm === 'half') {
        label = `H${mo < 6 ? 1 : 2} ${yrStr}`;
      } else if (norm === 'year') {
        label = `FY${yrStr}`;
      }

      if (!result[label]) result[label] = new Map();
      const existing = result[label].get(w.wLabel);
      if (existing) {
        existing.weight += 1 / 7;
      } else {
        result[label].set(w.wLabel, { week: w, weight: 1 / 7 });
      }
    }
  }

  const out: Record<string, WeekWeight[]> = {};
  for (const [pLabel, map] of Object.entries(result)) {
    out[pLabel] = Array.from(map.values());
  }
  return out;
}

/** Generate period list for a grain */
export function getPeriodsForGrain(grainName?: string, from?: string, to?: string, snapshotId?: string) {
  const grain = normalizeGrain(grainName);
  const snapshot = getSnapshotById(snapshotId);
  const weeks = masterData.weeks as any[];

  const grainFieldMap: Record<string, string> = {
    week: 'wLabel',
    month: 'mLabel',
    quarter: 'qLabel',
    half: 'hLabel',
    year: 'yLabel',
  };
  const grainField = grainFieldMap[grain];

  const map = new Map<string, { label: string; start: string; end: string }>();

  if (grain === 'week') {
    for (const w of weeks) {
      map.set(w.wLabel, { label: w.wLabel, start: w.start, end: w.end });
    }
  } else {
    // Generate chronological periods using day-based calendar
    for (const w of weeks) {
      const s = new Date(w.start + 'T00:00:00Z');
      for (let i = 0; i < 7; i++) {
        const cur = new Date(s.getTime() + i * 86400000);
        const yr = cur.getUTCFullYear();
        const yrStr = String(yr).slice(2);
        const mo = cur.getUTCMonth();
        let label = '';
        if (grain === 'month') label = `${MO_NAMES[mo]} ${yrStr}`;
        else if (grain === 'quarter') label = `Q${Math.floor(mo / 3) + 1} ${yrStr}`;
        else if (grain === 'half') label = `H${mo < 6 ? 1 : 2} ${yrStr}`;
        else if (grain === 'year') label = `FY${yrStr}`;

        const isoDate = cur.toISOString().slice(0, 10);
        if (!map.has(label)) {
          map.set(label, { label, start: isoDate, end: isoDate });
        } else {
          const item = map.get(label)!;
          if (isoDate < item.start) item.start = isoDate;
          if (isoDate > item.end) item.end = isoDate;
        }
      }
    }
  }

  const weekByLabel = grain === 'week'
    ? new Map(weeks.map((w: any) => [w.wLabel, w]))
    : null;

  const allPeriods: PeriodInfo[] = Array.from(map.values()).map(p => {
    const prior = p.label.endsWith('26')
      ? p.label.replace(/26$/, '25')
      : p.label.endsWith('27')
        ? p.label.replace(/27$/, '26')
        : undefined;
    const prior2 = p.label.endsWith('27')
      ? p.label.replace(/27$/, '25')
      : undefined;
    const periodEndYm = weekByLabel
      ? (weekByLabel.get(p.label)?.thu?.slice(0, 7) ?? p.end.slice(0, 7))
      : p.end.slice(0, 7);
    const isActual = snapshot
      ? periodEndYm <= snapshot.actualsCutoff
      : p.end < TODAY;
    return {
      label: p.label,
      start: p.start,
      end: p.end,
      isActual,
      priorYearLabel: prior,
      priorYear2Label: prior2,
      grain,
    };
  });

  // Default range per grain:
  // Year = all years; Half/Quarter/Month = current FY (2026); Week = current quarter (Q4 26)
  let defaultFrom = allPeriods[0].label;
  let defaultTo = allPeriods[allPeriods.length - 1].label;

  const end27 = snapshot?.horizonEnd === '2027-12';
  if (grain === 'year') {
    defaultFrom = 'FY25';
    defaultTo = 'FY27';
  } else if (grain === 'half') {
    defaultFrom = 'H1 26';
    defaultTo = end27 ? 'H2 27' : 'H2 26';
  } else if (grain === 'quarter') {
    defaultFrom = 'Q1 26';
    defaultTo = end27 ? 'Q4 27' : 'Q4 26';
  } else if (grain === 'month') {
    defaultFrom = 'Jan 26';
    defaultTo = end27 ? 'Dec 27' : 'Dec 26';
  } else if (grain === 'week') {
    const targetWeeks = allPeriods.filter(p => {
      const match = weeks.find(w => w.wLabel === p.label);
      return match && (end27 ? (match.qLabel === 'Q4 26' || match.year === 2027) : match.qLabel === 'Q4 26');
    });
    if (targetWeeks.length > 0) {
      defaultFrom = targetWeeks[0].label;
      defaultTo = targetWeeks[targetWeeks.length - 1].label;
    }
  }

  const normFrom = from ? normalizePeriodLabel(from) : defaultFrom;
  const normTo = to ? normalizePeriodLabel(to) : defaultTo;

  const startYear = parseInt(DATA_RANGE.start.split('-')[0], 10);
  const endYear = parseInt(DATA_RANGE.end.split('-')[0], 10);

  const parseYear = (str: string) => {
    const m = str.match(/\b(19\d{2}|20\d{2})\b/) || str.match(/FY(\d{2,4})/) || str.match(/\b(\d{2})\b/);
    if (!m) return null;
    let yr = parseInt(m[1], 10);
    return yr < 100 ? yr + 2000 : yr;
  };

  let fromIdx = allPeriods.findIndex(p => p.label === normFrom);
  let toIdx = allPeriods.findIndex(p => p.label === normTo);

  if (fromIdx < 0) {
    const y = from ? parseYear(from) : null;
    if (y !== null && y < startYear) fromIdx = 0;
    else if (y !== null && y > endYear) fromIdx = allPeriods.length - 1;
    else fromIdx = allPeriods.findIndex(p => p.label === defaultFrom);
  }
  if (toIdx < 0) {
    const y = to ? parseYear(to) : null;
    if (y !== null && y > endYear) toIdx = allPeriods.length - 1;
    else if (y !== null && y < startYear) toIdx = 0;
    else toIdx = allPeriods.findIndex(p => p.label === defaultTo);
  }

  if (fromIdx < 0) fromIdx = 0;
  if (toIdx < 0) toIdx = allPeriods.length - 1;
  if (fromIdx > toIdx) [fromIdx, toIdx] = [toIdx, fromIdx];

  // 104-period clamp
  if (toIdx - fromIdx + 1 > 104) {
    toIdx = fromIdx + 103;
  }

  const activePeriods = allPeriods.slice(fromIdx, toIdx + 1);
  const firstForecastIdx = activePeriods.findIndex(p => !p.isActual);
  const currentPeriodIndex = firstForecastIdx >= 0 ? firstForecastIdx : activePeriods.length;

  return {
    allPeriods,
    activePeriods,
    currentPeriodIndex,
    defaultFrom,
    defaultTo,
  };
}

export interface DraftEntryDelta {
  fuId: string;
  apg: string;
  period: string;
  grain?: string;
  deltaUnits: number;
}

export interface DraftEntryOverlay {
  kind: 'activity' | 'adjustment';
  editingActivityId?: string;
  deltas: DraftEntryDelta[];
}

export interface AggregateParams {
  scope?: string;
  level?: number;
  apg?: string;
  timeGrain?: string;
  measure?: string;
  currency?: string;
  from?: string;
  to?: string;
  planningCycle?: string;
  snapshotId?: string;
  activity?: string;
  pureForecast?: boolean;
  pastPeriodsOnly?: boolean;
  edits?: DraftEditOverlay[] | Record<string, DraftEditOverlay>;
  userId?: string;
  scenarioId?: string;
  itemIds?: string[];
  excludeCommitted?: boolean;
  includeActivities?: boolean;
  activityOverlay?: Array<{ fuId: string; apg: string; period: string; grain?: string; deltaUnits: number }>;
  overlayKind?: 'activity' | 'adjustment';
  draftEntry?: DraftEntryOverlay;
  promo?: string;
  abcd?: string;
  layerScope?: string;
  compareWindow?: CompareOverlapWindow;
}

export interface AggregatedGroup {
  id: string;
  name: string;
  level: number;
  parentId?: string | null;
  items: MasterItem[];
  periodForecast: Record<string, number>;
  periodSelectedForecast: Record<string, number>;
  periodActivityUplift: Record<string, number>;
  periodActuals: Record<string, number>;
  periodPlanForecast: Record<string, number>;
  periodOpportunity: Record<string, number>;
  periodRisk: Record<string, number>;
  periodTotalAssumptions: Record<string, number>;
  periodSpecialPack: Record<string, number>;
  periodMixedBrand: Record<string, number>;
  periodCdForecast: Record<string, number>;
  periodTotalAhead: Record<string, number>;
  periodDemandLayers: Record<string, DemandLayerValues>;
  periodAf: Record<string, number>;
  periodActualsPY1: Record<string, number | null>;
  periodActualsPY2: Record<string, number | null>;
  periodAfPY1: Record<string, number | null>;
  periodAfPY2: Record<string, number | null>;
  periodGrowthCur: Record<string, number | null>;
  periodGrowthPY: Record<string, number | null>;
  monthlyForecast: Record<string, number>;
  monthlyActuals: Record<string, number>;
  monthlyOpportunity: Record<string, number>;
  monthlyRisk: Record<string, number>;
  totalForecast: number;
  totalTarget: number;
  totalActivityUplift: number;
  totalOpportunity: number;
  totalRisk: number;
  priorTotalForecast: number;
  ytdForecast: number;
  priorYtdForecast: number;
  ytgForecast: number;
  priorYtgForecast: number;
  apgForecast: Record<string, number>;
  periodDraftDelta?: Record<string, number>;
  periodDraftOpportunity?: Record<string, number>;
  periodDraftRisk?: Record<string, number>;
  totalDraftDelta?: number;
  totalDraftOpportunity?: number;
  totalDraftRisk?: number;
}

const MONTHS_GRAIN_MAP: Record<string, { q: string; h: string }> = {
  jan: { q: 'q1', h: 'h1' }, feb: { q: 'q1', h: 'h1' }, mar: { q: 'q1', h: 'h1' },
  apr: { q: 'q2', h: 'h1' }, may: { q: 'q2', h: 'h1' }, jun: { q: 'q2', h: 'h1' },
  jul: { q: 'q3', h: 'h2' }, aug: { q: 'q3', h: 'h2' }, sep: { q: 'q3', h: 'h2' },
  oct: { q: 'q4', h: 'h2' }, nov: { q: 'q4', h: 'h2' }, dec: { q: 'q4', h: 'h2' },
};

function editPeriodMatches(editPeriod: string, targetPeriod: string): boolean {
  if (editPeriod === targetPeriod) return true;
  const ep = editPeriod.toLowerCase().trim();
  const tp = targetPeriod.toLowerCase().trim();
  if (ep === tp) return true;

  const mMatch = ep.match(/^([a-z]{3})\s*(\d{2,4})$/);
  if (mMatch) {
    const [, mon, yr] = mMatch;
    const yr2 = yr.slice(-2);
    const info = MONTHS_GRAIN_MAP[mon];
    if (info) {
      if (tp.includes(info.q) && tp.includes(yr2)) return true;
      if (tp.includes(info.h) && tp.includes(yr2)) return true;
      if (tp.includes(yr2) && (tp.includes('fy') || tp.match(/\b20\d\d\b/))) return true;
    }
  }

  const wMatch = ep.match(/^w(\d{1,2})\s*(\d{2,4})$/);
  if (wMatch) {
    const [, wNumStr, yr] = wMatch;
    const wNum = parseInt(wNumStr, 10);
    const yr2 = yr.slice(-2);
    let mon = 'jan';
    if (wNum >= 5 && wNum <= 8) mon = 'feb';
    else if (wNum >= 9 && wNum <= 13) mon = 'mar';
    else if (wNum >= 14 && wNum <= 17) mon = 'apr';
    else if (wNum >= 18 && wNum <= 21) mon = 'may';
    else if (wNum >= 22 && wNum <= 26) mon = 'jun';
    else if (wNum >= 27 && wNum <= 30) mon = 'jul';
    else if (wNum >= 31 && wNum <= 35) mon = 'aug';
    else if (wNum >= 36 && wNum <= 39) mon = 'sep';
    else if (wNum >= 40 && wNum <= 43) mon = 'oct';
    else if (wNum >= 44 && wNum <= 48) mon = 'nov';
    else if (wNum >= 49) mon = 'dec';

    if (tp.includes(mon) && tp.includes(yr2)) return true;
    const info = MONTHS_GRAIN_MAP[mon];
    if (info) {
      if (tp.includes(info.q) && tp.includes(yr2)) return true;
      if (tp.includes(info.h) && tp.includes(yr2)) return true;
      if (tp.includes(yr2) && (tp.includes('fy') || tp.match(/\b20\d\d\b/))) return true;
    }
  }
  return false;
}

function editMatchesItem(edit: DraftEditOverlay, it: any): boolean {
  const editApg = (edit.apg || '').toLowerCase().trim();
  if (editApg && editApg !== 'all' && editApg !== (it.apg || '').toLowerCase().trim()) {
    return false;
  }
  if (edit.fuId) {
    return edit.fuId === it.fuId;
  }
  if (edit.forecastUnit) {
    return edit.forecastUnit.toLowerCase().trim() === (it.forecastUnit || '').toLowerCase().trim();
  }
  return false;
}

export const APG_DISPLAY_NAMES: Record<string, string> = {
  'Modern Trade': 'Modern trade',
  'General Trade': 'General trade',
  'E-commerce': 'E-commerce',
  'Quick Commerce': 'Quick commerce',
  'Modern trade': 'Modern trade',
  'General trade': 'General trade',
  'Quick commerce': 'Quick commerce',
};

export function aggregate(params: AggregateParams = {}): AggregatedGroup[] {
  const { scope, level = 3, apg, timeGrain, measure, currency, from, to, planningCycle, activity } = params;
  const normGrain = normalizeGrain(timeGrain);
  const normMeas = normalizeMeasure(measure);
  const normCurr = normalizeCurrency(currency);
  const normCycle = (planningCycle || 'Current cycle').toLowerCase().trim();
  const normActivity = (activity || 'Demand driver').toLowerCase().trim();
  const promoFilter = (params.promo as PromoFilter) || 'all';
  const abcdFilter = (params.abcd as AbcdFilter) || 'all';
  const layerScope = (params.layerScope as ScopeFilter) || 'all';
  const snapshot: ForecastSnapshot | undefined = getSnapshotById(
    params.snapshotId || (planningCycle && getSnapshotById(planningCycle) ? planningCycle : undefined)
  );

  let items = masterData.items as any[];

  if (apg) {
    const apgList = Array.isArray(apg) ? apg : String(apg).split(',');
    const apgSet = new Set(apgList.map(s => String(s).trim()));
    items = items.filter(it => apgSet.has(it.apg));
  }

  if (scope) {
    const scopeList = Array.isArray(scope) ? scope : String(scope).split(',');
    const scopeIds = new Set(scopeList.map(s => String(s).trim()).filter(Boolean));
    const fuIds = descendantFuIds(scopeIds);
    if (fuIds.size > 0) {
      items = items.filter(it => fuIds.has(it.fuId));
    }
  }

  if (abcdFilter !== 'all') {
    items = items.filter(it => getFuAbcdSegment(it.fuId) === abcdFilter);
  }

  const { activePeriods, allPeriods } = getPeriodsForGrain(normGrain, from, to, snapshot?.id);
  const periodWeights = getWeekWeightsForGrain(normGrain);
  const allPeriodByLabel = new Map(allPeriods.map(ap => [ap.label, ap]));

  // Normalize edit-draft overlay
  const rawEdits: DraftEditOverlay[] = snapshot?.frozen
    ? []
    : Array.isArray(params.edits)
      ? params.edits
      : params.edits
        ? Object.values(params.edits)
        : [];
  const editShareCount = new Map<DraftEditOverlay, number>();
  for (const ed of rawEdits) {
    if (!ed.forecast) continue;
    let cnt = 0;
    for (const it of masterData.items as any[]) {
      if (editMatchesItem(ed, it)) cnt++;
    }
    editShareCount.set(ed, Math.max(1, cnt));
  }
  const getEditForecastDelta = (it: any, periodLabel: string): number => {
    if (rawEdits.length === 0) return 0;
    let delta = 0;
    for (const ed of rawEdits) {
      if (!ed.forecast) continue;
      if (!editMatchesItem(ed, it)) continue;
      if (!editPeriodMatches(ed.period, periodLabel)) continue;
      delta += ed.forecast / (editShareCount.get(ed) || 1);
    }
    return delta;
  };

  // Build activity & adjustment delta lookups (enabled saved items + optional preview overlay)
  type DeltaEntry = { period: string; grain: 'year' | 'half' | 'quarter' | 'month' | 'week'; deltaUnits: number };
  const activityEntriesByItem = new Map<string, DeltaEntry[]>();
  const adjOppEntriesByItem = new Map<string, DeltaEntry[]>();
  const adjRiskEntriesByItem = new Map<string, DeltaEntry[]>();
  const draftActEntriesByItem = new Map<string, DeltaEntry[]>();
  const draftAdjOppEntriesByItem = new Map<string, DeltaEntry[]>();
  const draftAdjRiskEntriesByItem = new Map<string, DeltaEntry[]>();
  const hasDraftEntry = Boolean(params.draftEntry && !snapshot?.frozen && params.draftEntry.deltas?.length > 0);

  const pushDelta = (
    map: Map<string, DeltaEntry[]>,
    fuId: string,
    apgName: string,
    period: string,
    grain: 'year' | 'half' | 'quarter' | 'month' | 'week',
    deltaUnits: number
  ) => {
    if (!deltaUnits) return;
    const itemKey = `${fuId}__${apgName}`;
    let list = map.get(itemKey);
    if (!list) {
      list = [];
      map.set(itemKey, list);
    }
    list.push({ period, grain, deltaUnits });
  };

  if (params.includeActivities !== false && !snapshot?.frozen) {
    const isSystemOnly = params.scenarioId === 'system';
    const refs: Array<{ activityId: string; version: number }> = [];
    if (!params.excludeCommitted && !isSystemOnly) {
      const committedScenario = scenarioRepository.listAllSync().find((s) => s.status === 'committed');
      if (committedScenario) {
        for (const ref of committedScenario.items || []) {
          refs.push({ activityId: ref.activityId, version: ref.version });
        }
      }
    }

    if (params.scenarioId && params.scenarioId !== 'baseline' && !isSystemOnly) {
      const scenario = scenarioRepository.findByIdSync(params.scenarioId);
      if (scenario) {
        const allowedIds = params.itemIds !== undefined ? new Set(params.itemIds) : null;
        for (const ref of scenario.items || []) {
          if (allowedIds && !allowedIds.has(ref.activityId)) continue;
          refs.push({ activityId: ref.activityId, version: ref.version });
        }
      }
    } else if (params.itemIds && params.itemIds.length > 0) {
      for (const id of params.itemIds) {
        const act = activityRepository.findByIdSync(id);
        if (act) {
          refs.push({ activityId: act.id, version: act.version || 1 });
        }
      }
    } else if (!params.scenarioId && !params.excludeCommitted) {
      for (const act of activityRepository.getEnabledActivitiesSync(params.userId)) {
        refs.push({ activityId: act.id, version: act.version || 1 });
      }
    }

    const seen = new Set<string>();
    const editingActivityId = hasDraftEntry ? params.draftEntry?.editingActivityId : undefined;
    const entries: Array<{ kind: string; timeGrain?: string; fuDeltas: Array<{ fuId: string; apg: string; period: string; grain?: string; deltaUnits: number }> }> = [];
    for (const ref of refs) {
      if (editingActivityId && ref.activityId === editingActivityId) continue;
      const key = `${ref.activityId}::${ref.version}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const act = activityRepository.findByIdSync(ref.activityId);
      if (!act) continue;
      const deltas = activityRepository.getVersionFuDeltasSync(ref.activityId, ref.version) || [];
      entries.push({ kind: act.kind, timeGrain: act.scope?.timeGrain, fuDeltas: deltas });
    }

    for (const act of entries) {
      const actGrain = normalizeGrain(act.timeGrain || 'month');
      const isAdj = act.kind === 'adjustment';
      for (const d of act.fuDeltas) {
        const dGrain = normalizeGrain(d.grain || actGrain);
        if (isAdj) {
          if (d.deltaUnits > 0) pushDelta(adjOppEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
          else if (d.deltaUnits < 0) pushDelta(adjRiskEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
        } else {
          pushDelta(activityEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
        }
      }
    }
  }
  if (params.activityOverlay && !snapshot?.frozen) {
    const isAdjOverlay = params.overlayKind === 'adjustment';
    for (const d of params.activityOverlay) {
      const dGrain = normalizeGrain(d.grain || 'month');
      if (isAdjOverlay) {
        if (d.deltaUnits > 0) pushDelta(adjOppEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
        else if (d.deltaUnits < 0) pushDelta(adjRiskEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
      } else {
        pushDelta(activityEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
      }
    }
  }
  if (hasDraftEntry && params.draftEntry) {
    const isDraftAdj = params.draftEntry.kind === 'adjustment';
    for (const d of params.draftEntry.deltas) {
      const dGrain = normalizeGrain(d.grain || 'month');
      if (isDraftAdj) {
        if (d.deltaUnits > 0) pushDelta(draftAdjOppEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
        else if (d.deltaUnits < 0) pushDelta(draftAdjRiskEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
      } else {
        pushDelta(draftActEntriesByItem, d.fuId, d.apg, d.period, dGrain, d.deltaUnits);
      }
    }
  }

  const weekWeightsCache: Partial<Record<'year' | 'half' | 'quarter' | 'month' | 'week', Record<string, WeekWeight[]>>> = {};
  const getCachedWeekWeights = (g: 'year' | 'half' | 'quarter' | 'month' | 'week') => {
    if (!weekWeightsCache[g]) {
      weekWeightsCache[g] = g === normGrain ? periodWeights : getWeekWeightsForGrain(g);
    }
    return weekWeightsCache[g]!;
  };

  const resolveDeltaForPeriod = (
    entries: DeltaEntry[] | undefined,
    periodLabel: string,
    pWeights: WeekWeight[]
  ): number => {
    if (!entries || entries.length === 0) return 0;
    let total = 0;
    for (const e of entries) {
      if (e.grain === normGrain) {
        if (e.period === periodLabel) total += e.deltaUnits;
        continue;
      }
      if (e.grain === 'week' && normGrain !== 'week') {
        const match = pWeights.find((tw) => tw.week.wLabel === e.period);
        if (match) total += e.deltaUnits * match.weight;
        continue;
      }
      const srcWeights = getCachedWeekWeights(e.grain)[e.period];
      if (!srcWeights || srcWeights.length === 0) continue;
      const totalSrcW = srcWeights.reduce((s, x) => s + x.weight, 0) || 1;
      if (normGrain === 'week') {
        const wLabel = pWeights[0]?.week?.wLabel;
        if (!wLabel) continue;
        const match = srcWeights.find((x) => x.week.wLabel === wLabel);
        if (match) total += e.deltaUnits * (match.weight / totalSrcW);
      } else {
        for (const sw of srcWeights) {
          const tw = pWeights.find((x) => x.week.wLabel === sw.week.wLabel);
          if (tw) {
            total += e.deltaUnits * (sw.weight / totalSrcW) * tw.weight;
          }
        }
      }
    }
    return total;
  };

  // Also pre-map prior year periods (1 year and 2 years earlier)
  const priorPeriodMap: Record<string, string | undefined> = {};
  const prior2PeriodMap: Record<string, string | undefined> = {};
  for (const p of activePeriods) {
    if (p.priorYearLabel && allPeriodByLabel.has(p.priorYearLabel)) {
      priorPeriodMap[p.label] = p.priorYearLabel;
    }
    if (p.priorYear2Label && allPeriodByLabel.has(p.priorYear2Label)) {
      prior2PeriodMap[p.label] = p.priorYear2Label;
    }
  }

  const groupField = levelField(level);
  const nameField = levelNameField(level);
  const nodeById: Record<string, any> = Object.fromEntries(
    (masterData.nodes as any[]).map((n: any) => [n.id, n])
  );

  const groups: Record<string, AggregatedGroup> = {};

  for (const it of items) {
    const groupId = it[groupField];
    if (!groups[groupId]) {
      const node = nodeById[groupId];
      groups[groupId] = {
        id: groupId,
        name: it[nameField],
        level,
        parentId: node?.parentId ?? null,
        items: [],
        periodForecast: {},
        periodSelectedForecast: {},
        periodActivityUplift: {},
        periodActuals: {},
        periodPlanForecast: {},
        periodOpportunity: {},
        periodRisk: {},
        periodTotalAssumptions: {},
        periodSpecialPack: {},
        periodMixedBrand: {},
        periodCdForecast: {},
        periodTotalAhead: {},
        periodDemandLayers: {},
        periodAf: {},
        periodActualsPY1: {},
        periodActualsPY2: {},
        periodAfPY1: {},
        periodAfPY2: {},
        periodGrowthCur: {},
        periodGrowthPY: {},
        monthlyForecast: {},
        monthlyActuals: {},
        monthlyOpportunity: {},
        monthlyRisk: {},
        totalForecast: 0,
        totalTarget: 0,
        totalActivityUplift: 0,
        totalOpportunity: 0,
        totalRisk: 0,
        priorTotalForecast: 0,
        ytdForecast: 0,
        priorYtdForecast: 0,
        ytgForecast: 0,
        priorYtgForecast: 0,
        apgForecast: {},
        ...(hasDraftEntry
          ? {
              periodDraftDelta: {},
              periodDraftOpportunity: {},
              periodDraftRisk: {},
              totalDraftDelta: 0,
              totalDraftOpportunity: 0,
              totalDraftRisk: 0,
            }
          : {}),
      };
    }
    const g = groups[groupId];
    g.items.push(it);

    const unitsPerCase = it.unitsPerCase || 12;
    const kgPerUnit = it.kgPerUnit || 0.5;
    const price = it.price || 100;

    const isActualsCycle = normCycle.includes('actual');
    const cycleKey = normCycle.includes('mrf')
      ? 'MRF'
      : normCycle.includes('prior')
        ? 'Prior cycle snapshot'
        : 'Current cycle';

    const hasCycleData = Boolean(it.weeklyForecastByCycle?.[cycleKey]);
    let cycleFactor = 1.0;
    if (!hasCycleData) {
      if (normCycle.includes('prior')) {
        const str = it.fuId || it.id || 'seed';
        let h = 0;
        for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
        const noise = (((Math.abs(h) % 1000) / 1000) - 0.5) * 0.04;
        cycleFactor = 0.97 + noise;
      } else if (normCycle.includes('mrf')) {
        cycleFactor = 0.88;
      }
    }

    let activityFactor = 1.0;
    if (normActivity.includes('business')) {
      activityFactor = 0.95;
    } else if (normActivity.includes('demand')) {
      activityFactor = 1.04;
    }
    const factor = (snapshot ? snapshot.driftFactor : cycleFactor) * activityFactor;

    const convert = (baseUnits: number): number =>
      convertFromBaseUnits(baseUnits, normMeas, {
        unitsPerCase,
        kgPerUnit,
        price,
        currency: normCurr,
      });

    // Aggregate for each active period
    for (const p of activePeriods) {
      const pWeights = periodWeights[p.label] || [];
      const pStartYm = p.start.slice(0, 7);
      const pEndYm = p.end.slice(0, 7);
      const pInCompareWindow = isPeriodInCompareWindow(p.start, p.end, params.compareWindow);
      const pOverlapsHorizon =
        pInCompareWindow &&
        (!snapshot || (pEndYm >= snapshot.horizonStart && pStartYm <= snapshot.horizonEnd));
      let pUnits = 0;
      let pOpp = 0;
      let pRisk = 0;
      let pPlanUnits = 0;
      let pActUnits = 0;
      let pTotalAssumptionsUnits = 0;
      let pSpecialPackUnits = 0;
      let pMixedBrandUnits = 0;
      let pCdForecastUnits = 0;
      let pTargetUnits = 0;

      for (const { week: w, weight } of pWeights) {
        if (params.compareWindow) {
          const wYmCheck = normGrain === 'month' ? pStartYm : (w.thu ? w.thu.slice(0, 7) : w.start.slice(0, 7));
          if (wYmCheck < params.compareWindow.startYm || wYmCheck > params.compareWindow.endYm) {
            continue;
          }
        }
        const aopKey = `${it.fuId}__${it.apg}__${w.mLabel}`;
        let aopHash = 2166136261;
        for (let i = 0; i < aopKey.length; i++) {
          aopHash ^= aopKey.charCodeAt(i);
          aopHash = Math.imul(aopHash, 16777619);
        }
        const aopFactor = 0.95 + ((aopHash >>> 0) % 1001) / 10000; // deterministic 0.95..1.05 per FU x APG x month
        const baseAopWeek = (it.weeklyForecast?.[w.wLabel] ?? it.weeklyActuals?.[w.wLabel] ?? 0) * weight;
        pTargetUnits += baseAopWeek * aopFactor;

        if (snapshot) {
          const wYm = normGrain === 'month' ? pStartYm : (w.thu ? w.thu.slice(0, 7) : w.start.slice(0, 7));
          const wIsActual = isMonthActualInSnapshot(wYm, snapshot);
          const wInHorizon = isMonthInHorizon(wYm, snapshot);
          if (params.pastPeriodsOnly && !wIsActual) {
            continue;
          }
          const uAct = (it.weeklyActuals?.[w.wLabel] ?? 0) * weight;
          if (wIsActual) {
            pActUnits += uAct;
          }
          if (wInHorizon) {
            const rawFcst = it.weeklyForecast?.[w.wLabel] ?? 0;
            const uFcst = rawFcst * weight;
            pPlanUnits += uFcst;
            pTotalAssumptionsUnits += (it.weeklyTotalAssumptions?.[w.wLabel] ?? 0) * weight;
            pSpecialPackUnits += (it.weeklySpecialPack?.[w.wLabel] ?? 0) * weight;
            pMixedBrandUnits += (it.weeklyMixedBrand?.[w.wLabel] ?? 0) * weight;
            pCdForecastUnits += (it.weeklyCdForecast?.[w.wLabel] ?? rawFcst) * weight;
            pUnits += uFcst;
            pOpp += (it.weeklyOpportunity?.[w.wLabel] || 0) * weight;
            pRisk += (it.weeklyRisk?.[w.wLabel] || 0) * weight;
          }
          continue;
        }

        if (params.pastPeriodsOnly && !w.isActual) {
          continue;
        }

        const uAct = (it.weeklyActuals?.[w.wLabel] ?? 0) * weight;
        const rawFcst = it.weeklyForecastByCycle?.[cycleKey]?.[w.wLabel] ?? it.weeklyForecast?.[w.wLabel] ?? 0;
        const uFcst = rawFcst * weight;

        pTotalAssumptionsUnits += (it.weeklyTotalAssumptions?.[w.wLabel] ?? 0) * weight;
        pSpecialPackUnits += (it.weeklySpecialPack?.[w.wLabel] ?? 0) * weight;
        pMixedBrandUnits += (it.weeklyMixedBrand?.[w.wLabel] ?? 0) * weight;
        pCdForecastUnits += (it.weeklyCdForecast?.[w.wLabel] ?? (w.isActual ? (it.weeklyActuals?.[w.wLabel] ?? 0) : rawFcst)) * weight;

        if (w.isActual) {
          pActUnits += uAct;
        }
        pPlanUnits += uFcst;

        if (params.pureForecast) {
          if (isActualsCycle) {
            pUnits += w.isActual ? uAct : 0;
          } else {
            pUnits += uFcst;
            if (!w.isActual) {
              pOpp += (it.weeklyOpportunity?.[w.wLabel] || 0) * weight;
              pRisk += (it.weeklyRisk?.[w.wLabel] || 0) * weight;
            }
          }
        } else {
          if (w.isActual) {
            const u = isActualsCycle
              ? (it.weeklyActuals?.[w.wLabel] ?? 0)
              : (it.weeklyActuals?.[w.wLabel] ?? it.weeklyForecast?.[w.wLabel] ?? 0);
            pUnits += u * weight;
          } else {
            const u = it.weeklyForecastByCycle?.[cycleKey]?.[w.wLabel] ?? it.weeklyForecast?.[w.wLabel] ?? 0;
            pUnits += u * weight;
            pOpp += (it.weeklyOpportunity?.[w.wLabel] || 0) * weight;
            pRisk += (it.weeklyRisk?.[w.wLabel] || 0) * weight;
          }
        }
      }

      if (factor !== 1.0) {
        pUnits = pUnits * factor;
        pOpp = pOpp * factor;
        pRisk = pRisk * factor;
        pPlanUnits = pPlanUnits * factor;
        pTotalAssumptionsUnits = pTotalAssumptionsUnits * factor;
        pSpecialPackUnits = pSpecialPackUnits * factor;
        pMixedBrandUnits = pMixedBrandUnits * factor;
        pCdForecastUnits = pCdForecastUnits * factor;
      }

      let pSelectedUnits = pUnits;
      let pDraftActBase = 0;
      let pDraftOppBase = 0;
      let pDraftRiskBase = 0;
      if (pOverlapsHorizon) {
        // Edit-draft overlay: changes selectedForecast, af, totalAhead and growth, NOT assumptions
        const editDeltaBase = getEditForecastDelta(it, p.label);
        if (editDeltaBase !== 0) {
          pUnits += editDeltaBase;
          pPlanUnits += editDeltaBase;
        }

        const itemKey = `${it.fuId}__${it.apg}`;
        pSelectedUnits = pUnits;

        // Activity layer: adds to Total assumptions (so Total header forecast moves) & total forecast
        const actDeltaBase = resolveDeltaForPeriod(activityEntriesByItem.get(itemKey), p.label, pWeights);
        if (hasDraftEntry) {
          pDraftActBase = resolveDeltaForPeriod(draftActEntriesByItem.get(itemKey), p.label, pWeights);
        }
        const combinedActDeltaBase = actDeltaBase + pDraftActBase;
        if (combinedActDeltaBase !== 0) {
          pUnits += combinedActDeltaBase;
          pPlanUnits += combinedActDeltaBase;
          pTotalAssumptionsUnits += combinedActDeltaBase;
        }
        const actUpliftVal = convert(combinedActDeltaBase);
        g.periodActivityUplift[p.label] = (g.periodActivityUplift[p.label] || 0) + actUpliftVal;
        g.totalActivityUplift += actUpliftVal;

        // Adjustment layer: per cell, + goes to opportunity, - goes to risk; forecast unchanged
        const adjOppBase = resolveDeltaForPeriod(adjOppEntriesByItem.get(itemKey), p.label, pWeights);
        const adjRiskBase = resolveDeltaForPeriod(adjRiskEntriesByItem.get(itemKey), p.label, pWeights);
        if (hasDraftEntry) {
          pDraftOppBase = resolveDeltaForPeriod(draftAdjOppEntriesByItem.get(itemKey), p.label, pWeights);
          pDraftRiskBase = resolveDeltaForPeriod(draftAdjRiskEntriesByItem.get(itemKey), p.label, pWeights);
        }
        if (!p.isActual || (params.pureForecast && !isActualsCycle)) {
          pOpp += adjOppBase + pDraftOppBase;
          pRisk += adjRiskBase + pDraftRiskBase;
        }
      }

      if (promoFilter !== 'all') {
        const share = getPromoShareForCell(it.fuId, it.apg, p.label);
        const promoMult = promoFilter === 'promo' ? share : 1 - share;
        pUnits *= promoMult;
        pSelectedUnits *= promoMult;
        pOpp *= promoMult;
        pRisk *= promoMult;
        pPlanUnits *= promoMult;
        pActUnits *= promoMult;
        pTotalAssumptionsUnits *= promoMult;
        pSpecialPackUnits *= promoMult;
        pMixedBrandUnits *= promoMult;
        pCdForecastUnits *= promoMult;
        pTargetUnits *= promoMult;
        pDraftActBase *= promoMult;
        pDraftOppBase *= promoMult;
        pDraftRiskBase *= promoMult;
      }

      let cellLayers: DemandLayerValues | null = null;
      let scopeShare = 1;
      if (pOverlapsHorizon || layerScope !== 'all') {
        cellLayers = computeDemandLayersForCell({
          fuId: it.fuId,
          apg: it.apg,
          period: p.label,
          selected: pOverlapsHorizon ? pSelectedUnits : (pPlanUnits || pActUnits),
          totalAssumptions: pOverlapsHorizon ? pTotalAssumptionsUnits : 0,
          specialPack: pOverlapsHorizon ? pSpecialPackUnits : 0,
          mixedBrand: pOverlapsHorizon ? pMixedBrandUnits : 0,
        });
        if (layerScope !== 'all') {
          const refTotal =
            (pOverlapsHorizon ? pSelectedUnits : (pPlanUnits || pActUnits)) +
            (pOverlapsHorizon ? pTotalAssumptionsUnits : 0) +
            (pOverlapsHorizon ? pSpecialPackUnits : 0) +
            (pOverlapsHorizon ? pMixedBrandUnits : 0);
          const oosUnits = cellLayers.innovation_repack;
          const oosShare = refTotal !== 0 ? oosUnits / refTotal : 0;
          scopeShare = layerScope === 'out_of_scope' ? oosShare : 1 - oosShare;
          pUnits *= scopeShare;
          pActUnits *= scopeShare;
          pOpp *= scopeShare;
          pRisk *= scopeShare;
          pCdForecastUnits *= scopeShare;
          pPlanUnits *= scopeShare;
          pTargetUnits *= scopeShare;
          pDraftOppBase *= scopeShare;
          pDraftRiskBase *= scopeShare;
          if (pOverlapsHorizon) {
            if (layerScope === 'out_of_scope') {
              pTotalAssumptionsUnits = 0;
              pDraftActBase = 0;
              pSpecialPackUnits = cellLayers.special_pack;
              pMixedBrandUnits = cellLayers.mixed_brand;
              pSelectedUnits = oosUnits - pSpecialPackUnits - pMixedBrandUnits;
              cellLayers.ml_baseline = 0;
              cellLayers.post_processing = 0;
              cellLayers.planner_overrides = 0;
              cellLayers.sop_adjustment = 0;
              for (const id of DEMAND_LAYER_IDS) {
                if (id.startsWith('sop_')) cellLayers[id] = 0;
              }
            } else {
              const inScopeUnits = refTotal - oosUnits;
              pSpecialPackUnits = 0;
              pMixedBrandUnits = 0;
              pDraftActBase *= scopeShare;
              pSelectedUnits = inScopeUnits - pTotalAssumptionsUnits;
              cellLayers.innovation_repack = 0;
              cellLayers.new_products = 0;
              cellLayers.special_pack = 0;
              cellLayers.mixed_brand = 0;
              cellLayers.repack = 0;
              cellLayers.gifting = 0;
              cellLayers.shipper = 0;
              cellLayers.regular_repack = 0;
              cellLayers.other_out_of_scope = 0;
            }
          }
        }
      }

      const val = convert(pUnits);
      const targetVal = convert(pTargetUnits);
      g.totalTarget += targetVal;
      const selectedVal = convert(pSelectedUnits);
      const opp = convert(pOpp);
      const rsk = convert(pRisk);
      const planVal = convert(pPlanUnits);
      const actVal = convert(pActUnits);
      const totalAssumptionsVal = convert(pTotalAssumptionsUnits);
      const specialPackVal = convert(pSpecialPackUnits);
      const mixedBrandVal = convert(pMixedBrandUnits);
      const cdForecastVal = convert(pCdForecastUnits);
      const afVal = p.isActual ? actVal : (pOverlapsHorizon ? val : 0);

      g.periodActuals[p.label] = (g.periodActuals[p.label] || 0) + actVal;
      g.periodAf[p.label] = (g.periodAf[p.label] || 0) + afVal;
      g.monthlyActuals[p.label] = g.periodActuals[p.label] || 0;

      if (pOverlapsHorizon) {
        g.periodSelectedForecast[p.label] = (g.periodSelectedForecast[p.label] || 0) + selectedVal;
        g.periodPlanForecast[p.label] = (g.periodPlanForecast[p.label] || 0) + planVal;
        g.periodTotalAssumptions[p.label] = (g.periodTotalAssumptions[p.label] || 0) + totalAssumptionsVal;
        g.periodSpecialPack[p.label] = (g.periodSpecialPack[p.label] || 0) + specialPackVal;
        g.periodMixedBrand[p.label] = (g.periodMixedBrand[p.label] || 0) + mixedBrandVal;
        g.periodCdForecast[p.label] = (g.periodCdForecast[p.label] || 0) + cdForecastVal;

        if (cellLayers) {
          const accLayers = (g.periodDemandLayers[p.label] ||= createEmptyDemandLayers());
          for (const layerId of DEMAND_LAYER_IDS) {
            accLayers[layerId] += convert(cellLayers[layerId]);
          }
        }

        if (params.pureForecast) {
          g.periodForecast[p.label] = (g.periodForecast[p.label] || 0) + val;
          g.periodOpportunity[p.label] = (g.periodOpportunity[p.label] || 0) + opp;
          g.periodRisk[p.label] = (g.periodRisk[p.label] || 0) + rsk;
          g.totalOpportunity += opp;
          g.totalRisk += rsk;
          if (p.isActual) {
            g.ytdForecast += val;
          } else {
            g.ytgForecast += val;
          }
        } else {
          if (p.isActual) {
            g.periodForecast[p.label] = (g.periodForecast[p.label] || 0) + val;
            g.ytdForecast += val;
          } else {
            g.periodForecast[p.label] = (g.periodForecast[p.label] || 0) + val;
            g.periodOpportunity[p.label] = (g.periodOpportunity[p.label] || 0) + opp;
            g.periodRisk[p.label] = (g.periodRisk[p.label] || 0) + rsk;
            g.totalOpportunity += opp;
            g.totalRisk += rsk;
            g.ytgForecast += val;
          }
        }
        g.totalForecast += val;
        const apgKey = APG_DISPLAY_NAMES[it.apg] || it.apg;
        g.apgForecast[apgKey] = (g.apgForecast[apgKey] || 0) + val;

        // Backward compat aliases
        g.monthlyForecast[p.label] = g.periodForecast[p.label];
        g.monthlyOpportunity[p.label] = g.periodOpportunity[p.label] || 0;
        g.monthlyRisk[p.label] = g.periodRisk[p.label] || 0;

        if (hasDraftEntry) {
          const dActVal = convert(pDraftActBase);
          const dOppVal = !p.isActual || (params.pureForecast && !isActualsCycle) ? convert(pDraftOppBase) : 0;
          const dRiskVal = !p.isActual || (params.pureForecast && !isActualsCycle) ? convert(pDraftRiskBase) : 0;
          if (dActVal !== 0 || g.periodDraftDelta![p.label] === undefined) {
            g.periodDraftDelta![p.label] = (g.periodDraftDelta![p.label] || 0) + dActVal;
          }
          if (dOppVal !== 0 || g.periodDraftOpportunity![p.label] === undefined) {
            g.periodDraftOpportunity![p.label] = (g.periodDraftOpportunity![p.label] || 0) + dOppVal;
          }
          if (dRiskVal !== 0 || g.periodDraftRisk![p.label] === undefined) {
            g.periodDraftRisk![p.label] = (g.periodDraftRisk![p.label] || 0) + dRiskVal;
          }
          g.totalDraftDelta = (g.totalDraftDelta || 0) + dActVal;
          g.totalDraftOpportunity = (g.totalDraftOpportunity || 0) + dOppVal;
          g.totalDraftRisk = (g.totalDraftRisk || 0) + dRiskVal;
        }
      }

      // Prior year comparison (1 year and 2 years earlier)
      const priorLabel = priorPeriodMap[p.label];
      if (priorLabel) {
        const priorP = allPeriodByLabel.get(priorLabel);
        const priorPWeights = periodWeights[priorLabel] || [];
        let priorUnits = 0;
        let priorActUnits = 0;
        let priorFcstUnits = 0;
        for (const { week: pw, weight } of priorPWeights) {
          const pwAct = (it.weeklyActuals?.[pw.wLabel] ?? 0) * weight;
          const pwFcst = (it.weeklyForecastByCycle?.[cycleKey]?.[pw.wLabel] ?? it.weeklyForecast?.[pw.wLabel] ?? 0) * weight;
          priorUnits += (it.weeklyActuals?.[pw.wLabel] ?? (it.weeklyForecast?.[pw.wLabel] || 0)) * weight;
          if (pw.isActual) priorActUnits += pwAct;
          priorFcstUnits += pw.isActual ? (isActualsCycle ? pwAct : (it.weeklyActuals?.[pw.wLabel] ?? it.weeklyForecast?.[pw.wLabel] ?? 0) * weight) : pwFcst;
        }
        if (factor !== 1.0) {
          priorUnits = priorUnits * factor;
          priorFcstUnits = priorFcstUnits * factor;
        }
        const priorEditDelta = getEditForecastDelta(it, priorLabel);
        if (priorEditDelta !== 0) {
          priorFcstUnits += priorEditDelta;
        }
        if (promoFilter !== 'all') {
          const pShare = getPromoShareForCell(it.fuId, it.apg, priorLabel);
          const pMult = promoFilter === 'promo' ? pShare : 1 - pShare;
          priorUnits *= pMult;
          priorActUnits *= pMult;
          priorFcstUnits *= pMult;
        }
        if (layerScope !== 'all') {
          priorUnits *= scopeShare;
          priorActUnits *= scopeShare;
          priorFcstUnits *= scopeShare;
        }
        const priorVal = convert(priorUnits);
        g.priorTotalForecast += priorVal;
        if (p.isActual) {
          g.priorYtdForecast += priorVal;
        } else {
          g.priorYtgForecast += priorVal;
        }

        const priorActVal = convert(priorActUnits);
        const priorFcstVal = convert(priorFcstUnits);
        if (priorP?.isActual || priorActUnits > 0) {
          g.periodActualsPY1[p.label] = (g.periodActualsPY1[p.label] ?? 0) + priorActVal;
        } else if (g.periodActualsPY1[p.label] === undefined) {
          g.periodActualsPY1[p.label] = null;
        }
        const afPY1Item = priorP?.isActual ? priorActVal : priorFcstVal;
        g.periodAfPY1[p.label] = (g.periodAfPY1[p.label] ?? 0) + afPY1Item;
      } else {
        g.periodActualsPY1[p.label] = null;
        g.periodAfPY1[p.label] = null;
      }

      const prior2Label = prior2PeriodMap[p.label];
      if (prior2Label) {
        const prior2P = allPeriodByLabel.get(prior2Label);
        const prior2PWeights = periodWeights[prior2Label] || [];
        let prior2ActUnits = 0;
        for (const { week: pw2, weight } of prior2PWeights) {
          if (pw2.isActual) {
            prior2ActUnits += (it.weeklyActuals?.[pw2.wLabel] ?? 0) * weight;
          }
        }
        if (promoFilter !== 'all') {
          const p2Share = getPromoShareForCell(it.fuId, it.apg, prior2Label);
          prior2ActUnits *= promoFilter === 'promo' ? p2Share : 1 - p2Share;
        }
        if (layerScope !== 'all') {
          prior2ActUnits *= scopeShare;
        }
        const prior2ActVal = convert(prior2ActUnits);
        if (prior2P?.isActual || prior2ActUnits > 0) {
          g.periodActualsPY2[p.label] = (g.periodActualsPY2[p.label] ?? 0) + prior2ActVal;
          g.periodAfPY2[p.label] = (g.periodAfPY2[p.label] ?? 0) + prior2ActVal;
        } else {
          if (g.periodActualsPY2[p.label] === undefined) g.periodActualsPY2[p.label] = null;
          if (g.periodAfPY2[p.label] === undefined) g.periodAfPY2[p.label] = null;
        }
      } else {
        g.periodActualsPY2[p.label] = null;
        g.periodAfPY2[p.label] = null;
      }
    }
  }

  // Round totals appropriately for cases/value/units
  for (const g of Object.values(groups)) {
    g.totalForecast = Math.round(g.totalForecast);
    g.totalTarget = Math.round(g.totalTarget);
    g.totalActivityUplift = Math.round(g.totalActivityUplift);
    g.totalOpportunity = Math.round(g.totalOpportunity);
    g.totalRisk = Math.round(g.totalRisk);
    g.priorTotalForecast = Math.round(g.priorTotalForecast);
    g.ytdForecast = Math.round(g.ytdForecast);
    g.priorYtdForecast = Math.round(g.priorYtdForecast);
    g.ytgForecast = Math.round(g.ytgForecast);
    g.priorYtgForecast = Math.round(g.priorYtgForecast);
    for (const k of Object.keys(g.periodForecast)) {
      g.periodForecast[k] = Math.round(g.periodForecast[k]);
      g.periodSelectedForecast[k] = Math.round(g.periodSelectedForecast[k] || 0);
      g.periodActivityUplift[k] = Math.round(g.periodActivityUplift[k] || 0);
      g.monthlyForecast[k] = g.periodForecast[k];

      g.periodTotalAssumptions[k] = Math.round(g.periodTotalAssumptions[k] || 0);
      g.periodSpecialPack[k] = Math.round(g.periodSpecialPack[k] || 0);
      g.periodMixedBrand[k] = Math.round(g.periodMixedBrand[k] || 0);
      g.periodCdForecast[k] = Math.round(g.periodCdForecast[k] || 0);
      g.periodTotalAhead[k] =
        g.periodSelectedForecast[k] +
        g.periodTotalAssumptions[k] +
        g.periodSpecialPack[k] +
        g.periodMixedBrand[k];
      g.periodDemandLayers[k] = finalizeRoundedDemandLayers(
        g.periodDemandLayers[k],
        g.periodTotalAhead[k],
        g.periodTotalAssumptions[k],
        g.periodSpecialPack[k],
        g.periodMixedBrand[k],
        layerScope
      );
      g.periodAf[k] = Math.round(g.periodAf[k] || 0);

      const py1 = g.periodActualsPY1[k];
      g.periodActualsPY1[k] = py1 !== null && py1 !== undefined ? Math.round(py1) : null;
      const py2 = g.periodActualsPY2[k];
      g.periodActualsPY2[k] = py2 !== null && py2 !== undefined ? Math.round(py2) : null;

      const afPy1Raw = g.periodAfPY1[k];
      const afPy1 = afPy1Raw !== null && afPy1Raw !== undefined ? Math.round(afPy1Raw) : null;
      g.periodAfPY1[k] = afPy1;

      const afPy2Raw = g.periodAfPY2[k];
      const afPy2 = afPy2Raw !== null && afPy2Raw !== undefined ? Math.round(afPy2Raw) : null;
      g.periodAfPY2[k] = afPy2;

      g.periodGrowthCur[k] = afPy1 !== null && afPy1 !== 0 ? g.periodAf[k] / afPy1 - 1 : null;
      g.periodGrowthPY[k] = afPy1 !== null && afPy2 !== null && afPy2 !== 0 ? afPy1 / afPy2 - 1 : null;
    }
    for (const k of Object.keys(g.periodActuals)) {
      g.periodActuals[k] = Math.round(g.periodActuals[k]);
      g.monthlyActuals[k] = g.periodActuals[k];
    }
    for (const k of Object.keys(g.periodAf)) {
      g.periodAf[k] = Math.round(g.periodAf[k] || 0);
    }
    const ytgPeriodLabels = activePeriods
      .filter(p => !p.isActual)
      .map(p => p.label)
      .filter(l => g.periodAf[l] !== undefined);
    if (ytgPeriodLabels.length > 0) {
      const ytgAfSum = ytgPeriodLabels.reduce((s, l) => s + g.periodAf[l], 0);
      if (ytgAfSum !== g.ytgForecast) {
        const diff = g.ytgForecast - ytgAfSum;
        const largestLabel = ytgPeriodLabels.slice().sort((a, b) => g.periodAf[b] - g.periodAf[a])[0];
        g.periodAf[largestLabel] += diff;
      }
    }
    for (const k of Object.keys(g.periodOpportunity)) {
      g.periodOpportunity[k] = Math.round(g.periodOpportunity[k]);
      g.monthlyOpportunity[k] = g.periodOpportunity[k];
    }
    for (const k of Object.keys(g.periodRisk)) {
      g.periodRisk[k] = Math.round(g.periodRisk[k]);
      g.monthlyRisk[k] = g.periodRisk[k];
    }
    let apgSum = 0;
    for (const k of Object.keys(g.apgForecast)) {
      g.apgForecast[k] = Math.round(g.apgForecast[k]);
      apgSum += g.apgForecast[k];
    }
    if (apgSum !== g.totalForecast && Object.keys(g.apgForecast).length > 0) {
      const diff = g.totalForecast - apgSum;
      const largestKey = Object.entries(g.apgForecast).sort((a, b) => b[1] - a[1])[0][0];
      g.apgForecast[largestKey] += diff;
    }
    if (hasDraftEntry) {
      g.totalDraftDelta = Math.round(g.totalDraftDelta || 0);
      g.totalDraftOpportunity = Math.round(g.totalDraftOpportunity || 0);
      g.totalDraftRisk = Math.round(g.totalDraftRisk || 0);
      for (const k of Object.keys(g.periodDraftDelta || {})) {
        g.periodDraftDelta![k] = Math.round(g.periodDraftDelta![k] || 0);
      }
      for (const k of Object.keys(g.periodDraftOpportunity || {})) {
        g.periodDraftOpportunity![k] = Math.round(g.periodDraftOpportunity![k] || 0);
      }
      for (const k of Object.keys(g.periodDraftRisk || {})) {
        g.periodDraftRisk![k] = Math.round(g.periodDraftRisk![k] || 0);
      }
    }
  }

  return Object.values(groups);
}

export function computeDraftMeta(
  groups: AggregatedGroup[],
  draftEntry?: DraftEntryOverlay
): {
  hasDraft: boolean;
  outsideView: boolean;
  totalDraftDelta: number;
  totalDraftOpportunity: number;
  totalDraftRisk: number;
} {
  if (!draftEntry || !draftEntry.deltas || draftEntry.deltas.length === 0) {
    return { hasDraft: false, outsideView: false, totalDraftDelta: 0, totalDraftOpportunity: 0, totalDraftRisk: 0 };
  }
  const hasNonZero = draftEntry.deltas.some((d) => Number(d.deltaUnits) !== 0);
  if (!hasNonZero) {
    return { hasDraft: false, outsideView: false, totalDraftDelta: 0, totalDraftOpportunity: 0, totalDraftRisk: 0 };
  }
  let totalDraftDelta = 0;
  let totalDraftOpportunity = 0;
  let totalDraftRisk = 0;
  let anyMatched = false;
  for (const g of groups) {
    const dd = g.totalDraftDelta ?? 0;
    const dopp = g.totalDraftOpportunity ?? 0;
    const drsk = g.totalDraftRisk ?? 0;
    totalDraftDelta += dd;
    totalDraftOpportunity += dopp;
    totalDraftRisk += drsk;
    if (dd !== 0 || dopp !== 0 || drsk !== 0) anyMatched = true;
    if (!anyMatched && g.periodDraftDelta) {
      for (const v of Object.values(g.periodDraftDelta)) {
        if (v !== 0) { anyMatched = true; break; }
      }
    }
  }
  return {
    hasDraft: true,
    outsideView: !anyMatched,
    totalDraftDelta: Math.round(totalDraftDelta),
    totalDraftOpportunity: Math.round(totalDraftOpportunity),
    totalDraftRisk: Math.round(totalDraftRisk),
  };
}

export { masterData, levelNameField };
