import { ActivityLeafDeltaDto, ActivityScope, HierarchyNode, TimeGrain } from '../types';
import { getGrainPeriods, MONTHS } from './dateRange';

export interface DraftOverlayPayload {
  activityOverlay: ActivityLeafDeltaDto[];
  overlayKind: 'activity' | 'adjustment';
  excludeActivityId?: string;
}

export function fingerprintOverlay(overlay?: DraftOverlayPayload): string {
  if (!overlay || overlay.activityOverlay.length === 0) return '';
  let hash = 2166136261;
  const key = `${overlay.overlayKind}|${overlay.excludeActivityId || ''}|${overlay.activityOverlay.length}|`;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (const d of overlay.activityOverlay) {
    const s = `${d.fuId}:${d.apg}:${d.period}:${Math.round(d.deltaUnits * 1000) / 1000}|`;
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
  }
  return `${overlay.overlayKind}:${overlay.activityOverlay.length}:${(hash >>> 0).toString(36)}`;
}

function collectDescendantFuIds(nodeIds: string[], hierarchyNodes: HierarchyNode[]): Set<string> {
  if (nodeIds.length === 0) return new Set();
  const children = new Map<string, string[]>();
  const byId = new Map<string, HierarchyNode>();
  for (const n of hierarchyNodes) {
    byId.set(n.id, n);
    if (n.parentId) {
      const list = children.get(n.parentId);
      if (list) list.push(n.id);
      else children.set(n.parentId, [n.id]);
    }
  }
  const result = new Set<string>();
  const queue = [...nodeIds];
  const visited = new Set<string>();
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const node = byId.get(cur);
    if (node?.level === 5) result.add(cur);
    const kids = children.get(cur);
    if (kids) queue.push(...kids);
  }
  return result;
}

/** Parse any period label (e.g. "Nov 26", "Jan 2026", "Q4 26", "H2 2026", "FY26", "W48 2026") to [startYm, endYm]. */
export function periodLabelToYmBounds(label: string): [string, string] | null {
  const s = (label || '').trim();
  if (!s) return null;

  const fy = s.match(/^FY\s*(\d{2}|\d{4})$/i);
  if (fy) {
    const y = fy[1].length === 2 ? `20${fy[1]}` : fy[1];
    return [`${y}-01`, `${y}-12`];
  }
  const h = s.match(/^H([12])\s*(\d{2}|\d{4})$/i);
  if (h) {
    const y = h[2].length === 2 ? `20${h[2]}` : h[2];
    return h[1] === '1' ? [`${y}-01`, `${y}-06`] : [`${y}-07`, `${y}-12`];
  }
  const q = s.match(/^Q([1-4])\s*(\d{2}|\d{4})$/i);
  if (q) {
    const y = q[2].length === 2 ? `20${q[2]}` : q[2];
    const startM = (Number(q[1]) - 1) * 3 + 1;
    const endM = startM + 2;
    return [
      `${y}-${String(startM).padStart(2, '0')}`,
      `${y}-${String(endM).padStart(2, '0')}`,
    ];
  }
  const m = s.match(/^([A-Za-z]{3})\s*(\d{2}|\d{4})$/);
  if (m) {
    const idx = MONTHS.findIndex((x) => x.toLowerCase() === m[1].toLowerCase());
    if (idx >= 0) {
      const y = m[2].length === 2 ? `20${m[2]}` : m[2];
      const mm = String(idx + 1).padStart(2, '0');
      return [`${y}-${mm}`, `${y}-${mm}`];
    }
  }
  const w = s.match(/^W(\d{1,2})\s*(\d{2}|\d{4})$/i);
  if (w) {
    const y = w[2].length === 2 ? `20${w[2]}` : w[2];
    const wk = Number(w[1]);
    const approxMonth = Math.min(12, Math.max(1, Math.ceil((wk / 52) * 12)));
    const mm = String(approxMonth).padStart(2, '0');
    return [`${y}-${mm}`, `${y}-${mm}`];
  }
  return null;
}

export function isDraftOutsideView(params: {
  draftScope: ActivityScope | null | undefined;
  editedDeltas: ActivityLeafDeltaDto[];
  headerScope: string[];
  headerApg: string[];
  headerFrom: string;
  headerTo: string;
  hierarchyNodes: HierarchyNode[];
}): boolean {
  const { draftScope, editedDeltas, headerScope, headerApg, headerFrom, headerTo, hierarchyNodes } = params;
  if (!draftScope) return false;

  const hasHeaderScope = headerScope.length > 0;
  const hasHeaderApg = headerApg.length > 0;

  // Product check
  let productOutside = false;
  if (hasHeaderScope && hierarchyNodes.length > 0) {
    const headerFuSet = collectDescendantFuIds(headerScope, hierarchyNodes);
    if (editedDeltas.length > 0) {
      productOutside = !editedDeltas.some((d) => headerFuSet.has(d.fuId));
    } else if (draftScope.nodeIds.length > 0) {
      const draftFuSet = collectDescendantFuIds(draftScope.nodeIds, hierarchyNodes);
      if (draftFuSet.size > 0) {
        productOutside = !Array.from(draftFuSet).some((id) => headerFuSet.has(id));
      }
    } else {
      // Draft covers all products while header is filtered — partial, still in view if header has any product
      productOutside = false;
    }
  }

  // Customer (APG) check
  let customerOutside = false;
  if (hasHeaderApg) {
    const headerApgSet = new Set(headerApg.map((a) => a.toLowerCase().trim()));
    if (editedDeltas.length > 0) {
      customerOutside = !editedDeltas.some((d) => headerApgSet.has(d.apg.toLowerCase().trim()));
    } else if (draftScope.apgs.length > 0) {
      customerOutside = !draftScope.apgs.some((a) => headerApgSet.has(a.toLowerCase().trim()));
    }
  }

  // Period check
  let periodOutside = false;
  const hStart = periodLabelToYmBounds(headerFrom)?.[0];
  const hEnd = periodLabelToYmBounds(headerTo)?.[1];
  if (hStart && hEnd) {
    if (editedDeltas.length > 0) {
      periodOutside = !editedDeltas.some((d) => {
        const b = periodLabelToYmBounds(d.period);
        return b ? b[1] >= hStart && b[0] <= hEnd : true;
      });
    } else if (draftScope.monthRange?.from && draftScope.monthRange?.to) {
      const dStart = periodLabelToYmBounds(draftScope.monthRange.from)?.[0];
      const dEnd = periodLabelToYmBounds(draftScope.monthRange.to)?.[1];
      if (dStart && dEnd) {
        periodOutside = dEnd < hStart || dStart > hEnd;
      }
    }
  }

  return productOutside || customerOutside || periodOutside;
}

export function computeCoveringHeaderSelection(params: {
  draftScope: ActivityScope;
  editedDeltas: ActivityLeafDeltaDto[];
  headerGrain: TimeGrain;
  headerFrom: string;
  headerTo: string;
}): {
  scope: string[];
  apg: string[];
  startDate: string;
  endDate: string;
  timeRange: [number, number];
} {
  const { draftScope, editedDeltas, headerGrain, headerFrom, headerTo } = params;
  const scope = draftScope.nodeIds.length > 0 ? [...draftScope.nodeIds] : [];
  const apg = draftScope.apgs.length > 0 ? [...draftScope.apgs] : [];

  // Target YM bounds covering draft
  let targetStartYm = periodLabelToYmBounds(draftScope.monthRange.from)?.[0] || '';
  let targetEndYm = periodLabelToYmBounds(draftScope.monthRange.to)?.[1] || '';
  for (const d of editedDeltas) {
    const b = periodLabelToYmBounds(d.period);
    if (!b) continue;
    if (!targetStartYm || b[0] < targetStartYm) targetStartYm = b[0];
    if (!targetEndYm || b[1] > targetEndYm) targetEndYm = b[1];
  }

  const periods = getGrainPeriods(headerGrain);
  let startIdx = periods.indexOf(headerFrom);
  let endIdx = periods.indexOf(headerTo);
  if (startIdx < 0) startIdx = 0;
  if (endIdx < 0) endIdx = periods.length - 1;

  if (targetStartYm && targetEndYm) {
    const firstMatch = periods.findIndex((p) => {
      const b = periodLabelToYmBounds(p);
      return b ? b[1] >= targetStartYm : false;
    });
    let lastMatch = -1;
    for (let i = periods.length - 1; i >= 0; i--) {
      const b = periodLabelToYmBounds(periods[i]);
      if (b && b[0] <= targetEndYm) {
        lastMatch = i;
        break;
      }
    }
    if (firstMatch >= 0 && lastMatch >= firstMatch) {
      startIdx = firstMatch;
      endIdx = lastMatch;
    }
  }

  return {
    scope,
    apg,
    startDate: periods[startIdx] ?? headerFrom,
    endDate: periods[endIdx] ?? headerTo,
    timeRange: [startIdx, endIdx],
  };
}
