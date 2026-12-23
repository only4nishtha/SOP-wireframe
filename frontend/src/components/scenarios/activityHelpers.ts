import {
  Briefcase,
  CircleDot,
  DollarSign,
  Megaphone,
  Rocket,
  Sparkles,
  Tag,
  Target,
} from 'lucide-react';
import { Activity, DemandDriver, DemandDriverId, HierarchyNode } from '../../types';
import { APG_OPTIONS, APG_NORM_MAP } from '../../constants/hierarchy';
import { MONTHS, periodToMonthYear } from '../../utils/dateRange';

export function getDriverIcon(driverId?: DemandDriverId) {
  switch (driverId) {
    case 'promotion_discount':
      return Tag;
    case 'price_change':
      return DollarSign;
    case 'trade_scheme':
      return Briefcase;
    case 'marketing_campaign':
      return Megaphone;
    case 'launch_distribution':
      return Rocket;
    case 'competitor_activity':
      return Target;
    case 'festive_seasonal':
      return Sparkles;
    case 'other':
    default:
      return CircleDot;
  }
}

export type ActivityRoType = 'risk' | 'opportunity' | 'mixed';

export interface ActivityFilterState {
  search: string;
  nodeIds: string[];
  apgs: string[];
  periodFrom: string;
  periodTo: string;
  driverId: string;
  status: string;
  roType: string;
  showConverted?: boolean;
}

export const DEFAULT_ACTIVITY_FILTERS: ActivityFilterState = {
  search: '',
  nodeIds: [],
  apgs: [],
  periodFrom: '',
  periodTo: '',
  driverId: 'all',
  status: 'all',
  roType: 'all',
  showConverted: false,
};

export function countActiveActivityFilters(f: ActivityFilterState): number {
  let count = 0;
  if (f.nodeIds.length > 0) count += 1;
  if (f.apgs.length > 0) count += 1;
  if (f.periodFrom || f.periodTo) count += 1;
  if (f.driverId !== 'all') count += 1;
  if (f.status !== 'all') count += 1;
  if (f.roType && f.roType !== 'all') count += 1;
  if (f.showConverted) count += 1;
  return count;
}

export function getActivityRoType(activity: Activity): ActivityRoType {
  if (activity.leafDeltas && activity.leafDeltas.length > 0) {
    let hasRisk = false;
    let hasOpp = false;
    for (const ld of activity.leafDeltas) {
      if (ld.roType === 'risk') {
        hasRisk = true;
      } else if (ld.roType === 'opportunity') {
        hasOpp = true;
      } else if (ld.deltaUnits < 0) {
        hasRisk = true;
      } else if (ld.deltaUnits > 0) {
        hasOpp = true;
      }
      if (hasRisk && hasOpp) return 'mixed';
    }
    if (hasRisk) return 'risk';
    if (hasOpp) return 'opportunity';
  }

  if (activity.roType === 'risk' || activity.roType === 'opportunity') {
    return activity.roType;
  }

  if (activity.uplift && activity.uplift.mode !== 'new_value') {
    let hasRisk = false;
    let hasOpp = false;
    const inspect = (v: number) => {
      if (v < 0) hasRisk = true;
      else if (v > 0) hasOpp = true;
    };
    if (activity.uplift.byRow) {
      for (const row of Object.values(activity.uplift.byRow)) {
        if (row.sameInAllPeriods && row.uniformValue !== undefined) {
          inspect(row.uniformValue);
        } else if (row.byPeriod) {
          for (const v of Object.values(row.byPeriod)) inspect(v);
        }
        if (hasRisk && hasOpp) return 'mixed';
      }
    }
    if (!hasRisk && !hasOpp && activity.uplift.byPeriod) {
      for (const v of Object.values(activity.uplift.byPeriod)) {
        inspect(v);
        if (hasRisk && hasOpp) return 'mixed';
      }
    }
    if (hasRisk) return 'risk';
    if (hasOpp) return 'opportunity';
  }

  const u = activity.totalUpliftUnits ?? 0;
  const p = activity.totalUpliftPct ?? 0;
  return u < 0 || (u === 0 && p < 0) ? 'risk' : 'opportunity';
}

export function getActivityLikelihood(activity: Activity): number {
  const raw = activity.likelihood;
  if (raw === undefined || raw === null || !Number.isFinite(Number(raw))) {
    return 100;
  }
  return Math.round(Math.min(100, Math.max(0, Number(raw))));
}

/** Parse month label like "Apr 26" or "Apr 2026" to comparable YYYY*12+M integer. */
export function parseMonthToNum(label?: string): number | null {
  if (!label) return null;
  const parts = label.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const mStr = parts[0].charAt(0).toUpperCase() + parts[0].slice(1, 3).toLowerCase();
  const mIdx = MONTHS.indexOf(mStr);
  if (mIdx < 0) return null;
  let yr = parseInt(parts[1], 10);
  if (Number.isNaN(yr)) return null;
  if (yr < 100) yr += 2000;
  return yr * 12 + mIdx;
}

function matchesHierarchyScope(
  activityNodeIds: string[],
  selectedNodeIds: string[],
  nodeById: Map<string, HierarchyNode>
): boolean {
  if (selectedNodeIds.length === 0) return true;
  if (activityNodeIds.length === 0) return false;
  const selectedSet = new Set(selectedNodeIds);

  // Check if any activity node is in selectedSet or has an ancestor in selectedSet
  for (const actId of activityNodeIds) {
    let cur: HierarchyNode | undefined = nodeById.get(actId);
    if (!cur && selectedSet.has(actId)) return true;
    while (cur) {
      if (selectedSet.has(cur.id)) return true;
      cur = cur.parentId ? nodeById.get(cur.parentId) : undefined;
    }
  }

  // Check if any selected node has an ancestor in activityNodeIds (e.g. activity scoped at L1/L2, user filters at L3)
  const actSet = new Set(activityNodeIds);
  for (const selId of selectedNodeIds) {
    let cur: HierarchyNode | undefined = nodeById.get(selId);
    while (cur) {
      if (actSet.has(cur.id)) return true;
      cur = cur.parentId ? nodeById.get(cur.parentId) : undefined;
    }
  }

  return false;
}

function normalizeApg(apg: string): string {
  return (APG_NORM_MAP[apg] || apg).toLowerCase();
}

function matchesApgScope(activityApgs: string[], selectedApgs: string[]): boolean {
  if (selectedApgs.length === 0) return true;
  if (!activityApgs || activityApgs.length === 0) return true;
  const selNorm = new Set(selectedApgs.map(normalizeApg));
  return activityApgs.some((a) => selNorm.has(normalizeApg(a)));
}

function matchesPeriodScope(
  monthRange: { from?: string; to?: string } | undefined,
  filterFrom: string,
  filterTo: string
): boolean {
  if (!filterFrom && !filterTo) return true;
  const rawFrom = monthRange?.from?.trim();
  const rawTo = monthRange?.to?.trim() || rawFrom;
  if (!rawFrom) return false;

  const actFrom = parseMonthToNum(periodToMonthYear(rawFrom, 'start'));
  const actTo = parseMonthToNum(periodToMonthYear(rawTo!, 'end'));
  if (actFrom === null && actTo === null) return false;
  const aStart = actFrom ?? actTo!;
  const aEnd = actTo ?? actFrom!;

  const fStart = parseMonthToNum(filterFrom || filterTo);
  const fEnd = parseMonthToNum(filterTo || filterFrom);
  if (fStart === null || fEnd === null) return true;
  const lo = Math.min(fStart, fEnd);
  const hi = Math.max(fStart, fEnd);
  return lo <= aEnd && hi >= aStart;
}

export function filterActivities(
  list: Activity[],
  f: ActivityFilterState,
  nodeById: Map<string, HierarchyNode>,
  drivers: DemandDriver[] = []
): Activity[] {
  const q = f.search.trim().toLowerCase();
  const driverMap = q ? new Map(drivers.map((d) => [d.id, d.label.toLowerCase()])) : null;

  return list.filter((a) => {
    const driverIds = Array.isArray(a.driverIds) ? a.driverIds : [];
    if (q) {
      const nameMatch = (a.name || '').toLowerCase().includes(q);
      const kindMatch = (a.kind || 'activity').toLowerCase().includes(q);
      const driverMatch =
        driverMap !== null &&
        driverIds.some((id) => (driverMap.get(id) || id).toLowerCase().includes(q));
      if (!nameMatch && !kindMatch && !driverMatch) return false;
    }
    if (f.driverId !== 'all' && !driverIds.includes(f.driverId as any)) return false;
    if (f.status === 'enabled' && !a.enabled) return false;
    if (f.status === 'disabled' && a.enabled) return false;
    if (f.roType && f.roType !== 'all' && getActivityRoType(a) !== f.roType) return false;
    if (!matchesHierarchyScope(a.scope?.nodeIds || [], f.nodeIds, nodeById)) return false;
    if (!matchesApgScope(a.scope?.apgs || [], f.apgs)) return false;
    if (!matchesPeriodScope(a.scope?.monthRange, f.periodFrom, f.periodTo)) return false;
    return true;
  });
}

export function formatProductScope(
  nodeIds: string[],
  nodeById: Map<string, HierarchyNode>
): { label: string; tooltip: string } {
  if (!nodeIds || nodeIds.length === 0) return { label: 'All products', tooltip: 'All products' };
  const names = nodeIds.map((id) => nodeById.get(id)?.name || id);
  if (names.length === 1) return { label: names[0], tooltip: names[0] };
  return { label: `${names[0]} +${names.length - 1}`, tooltip: names.join(', ') };
}

export function formatCustomerScope(apgs: string[]): { label: string; tooltip: string } {
  if (!apgs || apgs.length === 0 || apgs.length >= APG_OPTIONS.length) {
    return { label: 'All APGs', tooltip: APG_OPTIONS.join(', ') };
  }
  if (apgs.length === 1) return { label: apgs[0], tooltip: apgs[0] };
  return { label: `${apgs[0]} +${apgs.length - 1}`, tooltip: apgs.join(', ') };
}

export function formatPeriodRange(from?: string, to?: string): string {
  if (from && to) return from === to ? from : `${from}–${to}`;
  return from || to || '';
}

export function formatImpact(units?: number, pct?: number): { text: string; isNegative: boolean } {
  const u = Math.round(units ?? 0);
  const p = pct ?? 0;
  const uSign = u > 0 ? '+' : '';
  const pSign = p > 0 ? '+' : '';
  return {
    text: `${uSign}${u.toLocaleString()} units (${pSign}${p.toFixed(1)}%)`,
    isNegative: u < 0 || (u === 0 && p < 0),
  };
}
