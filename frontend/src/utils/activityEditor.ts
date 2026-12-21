import { Activity, ActivityVersionSnapshot } from '../types';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useTableStore } from '../store/tableStore';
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
    name: activity.name,
    driverIds: activity.driverIds,
    notes: activity.notes,
    scope: activity.scope,
    inputLevel: activity.inputLevel,
    uplift: activity.uplift,
    overrides: activity.overrides,
  };

  const view = useViewStore.getState();
  const filter = useFilterStore.getState();
  const grain = target.scope.timeGrain || 'month';

  view.setTimeGrain(grain);
  view.setProductLevel(target.scope.productLevel);
  view.setScope([...(target.scope.nodeIds || [])]);
  view.setApg([...(target.scope.apgs || [])]);

  const periods = getGrainPeriods(grain);
  const fromLabel = grain === 'month' ? toMonthPeriodLabel(target.scope.monthRange.from) : target.scope.monthRange.from;
  const toLabel = grain === 'month' ? toMonthPeriodLabel(target.scope.monthRange.to) : target.scope.monthRange.to;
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
      grain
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
      timeGrain: grain,
      monthRange: { ...target.scope.monthRange },
    },
    inputLevel: target.inputLevel || target.scope.productLevel,
    uplift: {
      mode: target.uplift.mode,
      sameInAllPeriods: target.uplift.sameInAllPeriods ?? true,
      byPeriod: { ...(target.uplift.byPeriod || {}) },
      byRow: clonedByRow,
    },
    overrides: (target.overrides || []).map((o) => ({ ...o })),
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
