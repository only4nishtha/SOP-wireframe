import { Activity, ActivityVersionSnapshot, TimeGrain } from '../types';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { getGrainPeriods, MONTHS } from './dateRange';

function toMonthPeriodLabel(raw: string): string {
  const s = (raw || '').trim();
  const ym = s.match(/^(\d{4})-(\d{2})$/);
  if (ym) {
    const mo = parseInt(ym[2], 10);
    if (mo >= 1 && mo <= 12) return `${MONTHS[mo - 1]} ${ym[1]}`;
  }
  const short = s.match(/^([A-Za-z]{3})\s+(\d{2})$/);
  if (short) {
    return `${short[1]} 20${short[2]}`;
  }
  return s;
}

function periodToMonthBounds(raw: string, grain: TimeGrain): { start: string; end: string } | null {
  const s = (raw || '').trim();
  if (grain === 'month') {
    const m = toMonthPeriodLabel(s);
    return { start: m, end: m };
  }
  const fy = s.match(/^FY\s?(\d{2}|\d{4})$/i);
  if (fy) {
    const y = fy[1].length === 2 ? `20${fy[1]}` : fy[1];
    return { start: `Jan ${y}`, end: `Dec ${y}` };
  }
  const half = s.match(/^H([12])\s+(\d{2}|\d{4})$/i);
  if (half) {
    const y = half[2].length === 2 ? `20${half[2]}` : half[2];
    return half[1] === '1'
      ? { start: `Jan ${y}`, end: `Jun ${y}` }
      : { start: `Jul ${y}`, end: `Dec ${y}` };
  }
  const qtr = s.match(/^Q([1-4])\s+(\d{2}|\d{4})$/i);
  if (qtr) {
    const y = qtr[2].length === 2 ? `20${qtr[2]}` : qtr[2];
    const startIdx = (parseInt(qtr[1], 10) - 1) * 3;
    return { start: `${MONTHS[startIdx]} ${y}`, end: `${MONTHS[startIdx + 2]} ${y}` };
  }
  return null;
}

function mapLabelToGrain(label: string, fromGrain: TimeGrain, toGrain: TimeGrain, isEnd: boolean): string {
  const normalized = toGrain === 'month' ? toMonthPeriodLabel(label) : label;
  if (fromGrain === toGrain) return normalized;
  const bounds = periodToMonthBounds(label, fromGrain);
  if (!bounds) return normalized;
  const edge = isEnd ? bounds.end : bounds.start;
  if (toGrain === 'month') return edge;
  const m = edge.match(/^([A-Za-z]{3})\s+(\d{4})$/);
  if (!m) return normalized;
  const idx = MONTHS.findIndex((x) => x.toLowerCase() === m[1].toLowerCase());
  if (idx === -1) return normalized;
  const yr = m[2];
  if (toGrain === 'year') return `FY${yr}`;
  if (toGrain === 'half') return `H${idx < 6 ? 1 : 2} ${yr}`;
  if (toGrain === 'quarter') return `Q${Math.floor(idx / 3) + 1} ${yr}`;
  return edge;
}

export function loadActivityIntoEditor(
  activity: Activity,
  snapshot?: ActivityVersionSnapshot,
  onDone?: () => void
): void {
  const target: ActivityVersionSnapshot = snapshot || {
    version: activity.version || 1,
    savedAt: activity.updatedAt,
    savedBy: activity.ownerUserId,
    note: '',
    kind: activity.kind,
    name: activity.name,
    driverIds: activity.driverIds,
    notes: activity.notes,
    scope: activity.scope,
    inputLevel: activity.inputLevel,
    viewTimeGrain: activity.viewTimeGrain,
    viewProductLevel: activity.viewProductLevel,
    uplift: activity.uplift,
    overrides: activity.overrides,
    leafDeltas: activity.leafDeltas,
    roType: activity.roType,
    likelihood: activity.likelihood,
  };

  const view = useViewStore.getState();
  const filter = useFilterStore.getState();
  const scopeGrain: TimeGrain = target.scope.timeGrain || 'month';
  const restoredGrain: TimeGrain = target.viewTimeGrain || scopeGrain;
  const restoredProductLevel = target.viewProductLevel || target.inputLevel || target.scope.productLevel;

  view.setTimeGrain(restoredGrain);
  view.setProductLevel(restoredProductLevel);
  view.setScope([...(target.scope.nodeIds || [])]);
  view.setApg([...(target.scope.apgs || [])]);

  const periods = getGrainPeriods(restoredGrain);
  const fromLabel = mapLabelToGrain(target.scope.monthRange.from, scopeGrain, restoredGrain, false);
  const toLabel = mapLabelToGrain(target.scope.monthRange.to, scopeGrain, restoredGrain, true);
  const startIdx = periods.indexOf(fromLabel);
  const endIdx = periods.indexOf(toLabel);

  if (startIdx !== -1 && endIdx !== -1 && endIdx >= startIdx) {
    filter.replaceAppliedFilters(
      {
        ...filter.appliedFilters,
        timeRange: [startIdx, endIdx],
        startDate: periods[startIdx],
        endDate: periods[endIdx],
      },
      restoredGrain
    );
  }

  const clonedByRow = target.uplift.byRow
    ? Object.fromEntries(
        Object.entries(target.uplift.byRow).map(([k, v]) => [
          k,
          { ...v, byPeriod: { ...(v.byPeriod || {}) } },
        ])
      )
    : {};

  const legacyRoType = target.leafDeltas?.find(
    (d) => d.roType === 'opportunity' || d.roType === 'risk'
  )?.roType;
  const legacyLikelihood = target.leafDeltas?.find(
    (d) => d.likelihood !== undefined && Number.isFinite(Number(d.likelihood))
  )?.likelihood;
  const roType = target.roType ?? activity.roType ?? legacyRoType;
  const likelihood = target.likelihood ?? activity.likelihood ?? legacyLikelihood;

  view.setActivityDraft({
    editingActivityId: activity.id,
    editingVersion: activity.version || 1,
    baseVersion: target.version,
    kind: target.kind ?? activity.kind ?? 'activity',
    name: target.name,
    driverIds: [...(target.driverIds || [])],
    notes: target.notes || '',
    scope: {
      productLevel: target.scope.productLevel,
      nodeIds: [...(target.scope.nodeIds || [])],
      apgs: [...(target.scope.apgs || [])],
      timeGrain: scopeGrain,
      monthRange: { ...target.scope.monthRange },
    },
    inputLevel: target.inputLevel || target.scope.productLevel,
    viewTimeGrain: restoredGrain,
    viewProductLevel: restoredProductLevel,
    uplift: {
      mode: target.uplift.mode,
      sameInAllPeriods: target.uplift.sameInAllPeriods ?? true,
      byPeriod: { ...(target.uplift.byPeriod || {}) },
      byRow: clonedByRow,
    },
    overrides: (target.overrides || []).map((o) => ({ ...o })),
    ...(target.leafDeltas !== undefined
      ? { leafDeltas: target.leafDeltas.map((d) => ({ ...d })) }
      : {}),
    ...(roType !== undefined ? { roType } : {}),
    ...(likelihood !== undefined ? { likelihood } : {}),
  });
  view.setActivityMode('edit');
  view.setTableVisible(true);
  onDone?.();
}

export function loadAssumptionForConversion(
  activity: Activity,
  onDone?: () => void
): void {
  loadActivityIntoEditor(activity, undefined, undefined);
  const view = useViewStore.getState();
  view.updateActivityDraft({
    editingActivityId: undefined,
    editingVersion: undefined,
    baseVersion: undefined,
    convertingFromAssumptionId: activity.id,
    convertingFromAssumptionName: activity.name,
    kind: 'activity',
  });
  onDone?.();
}
