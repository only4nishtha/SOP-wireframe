import { getSnapshotById, SnapshotSummary } from '@shared/snapshots';
import { Scenario } from '../types';
import { labels } from '../constants/labels';

export const SCENARIO_TOKEN_PREFIX = 'scenario:';
export const BASELINE_COMPARE_TOKEN = 'scenario:baseline';
export const SYSTEM_FORECAST_COMPARE_TOKEN = 'scenario:system';

export const ACTUALS_TOKEN = 'actuals:current';
export const ACTUALS_LY_TOKEN = 'actuals:ly';
export const ACTUALS_N1_TOKEN = 'actuals:n-1';
export const ACTUALS_N2_TOKEN = 'actuals:n-2';
export const ACTUALS_N3_TOKEN = 'actuals:n-3';

export const FORECAST_N1_TOKEN = 'forecast:n-1';
export const FORECAST_N2_TOKEN = 'forecast:n-2';
export const FORECAST_N3_TOKEN = 'forecast:n-3';

export const PLAN_TARGET_TOKEN = 'plan:aop';

export function isActualsCompareToken(token?: string | null): boolean {
  if (!token) return false;
  const lower = token.trim().toLowerCase();
  return lower.startsWith('actuals:') || lower === 'actuals';
}

export function isForecastShiftedToken(token?: string | null): boolean {
  if (!token) return false;
  return token.trim().toLowerCase().startsWith('forecast:n-');
}

export function isPlanTargetToken(token?: string | null): boolean {
  if (!token) return false;
  const lower = token.trim().toLowerCase();
  return lower === PLAN_TARGET_TOKEN || lower === 'plan:target' || lower === 'aop';
}

export function isSpecialCompareToken(token?: string | null): boolean {
  return (
    isActualsCompareToken(token) ||
    isForecastShiftedToken(token) ||
    isPlanTargetToken(token)
  );
}

export function isCycleCompareToken(token?: string | null): boolean {
  if (!token) return false;
  if (isScenarioCompareToken(token) || isSpecialCompareToken(token)) return false;
  return token === labels.header.compare.defaultCycle || Boolean(getSnapshotById(token));
}

export function isScenarioCompareToken(token?: string | null): boolean {
  if (!token) return false;
  const lower = token.trim().toLowerCase();
  return lower.startsWith(SCENARIO_TOKEN_PREFIX) || lower === 'baseline';
}

export function getScenarioIdFromCompareToken(token?: string | null): string | undefined {
  if (!token) return undefined;
  const trimmed = token.trim();
  const lower = trimmed.toLowerCase();
  if (lower.startsWith(SCENARIO_TOKEN_PREFIX)) {
    return trimmed.slice(SCENARIO_TOKEN_PREFIX.length) || 'baseline';
  }
  if (lower === 'baseline') {
    return 'baseline';
  }
  return undefined;
}

export function resolveCompareBaseParams(
  compare: { on: boolean; a?: string; b: string },
  viewedSnapshotId: string | undefined,
  viewedPlanningCycle: string | undefined,
  viewedScenarioId: string
): {
  snapshotId: string | undefined;
  planningCycle: string | undefined;
  scenarioId: string;
} {
  if (!compare.on || !compare.b) {
    return {
      snapshotId: viewedSnapshotId,
      planningCycle: viewedSnapshotId || viewedPlanningCycle,
      scenarioId: viewedScenarioId,
    };
  }

  const baseToken = compare.a || viewedSnapshotId || labels.header.compare.defaultCycle;
  if (isSpecialCompareToken(baseToken)) {
    return {
      snapshotId: viewedSnapshotId,
      planningCycle: viewedSnapshotId || viewedPlanningCycle,
      scenarioId: viewedScenarioId,
    };
  }

  if (isScenarioCompareToken(baseToken)) {
    return {
      snapshotId: undefined,
      planningCycle: labels.header.compare.defaultCycle,
      scenarioId: getScenarioIdFromCompareToken(baseToken) || 'baseline',
    };
  }

  const snap = getSnapshotById(baseToken);
  if (snap?.frozen) {
    return {
      snapshotId: snap.id,
      planningCycle: snap.id,
      scenarioId: viewedScenarioId,
    };
  }

  return {
    snapshotId: undefined,
    planningCycle: labels.header.compare.defaultCycle,
    scenarioId: viewedScenarioId,
  };
}

export function resolveCompareItemLabel(
  token: string | undefined,
  snapshots: SnapshotSummary[],
  scenarios: Scenario[]
): string {
  if (!token) return '';
  if (token === labels.header.compare.defaultCycle) {
    const live = snapshots.find((s) => !s.frozen);
    return live ? `${live.label} (${labels.header.compare.currentBadge})` : labels.snapshot.currentName;
  }
  const snap = getSnapshotById(token);
  if (snap) {
    return snap.frozen
      ? snap.label
      : `${snap.label} (${labels.header.compare.currentBadge})`;
  }
  if (token === ACTUALS_TOKEN || token.toLowerCase() === 'actuals') {
    return labels.header.compare.actualsCurrent;
  }
  if (token === ACTUALS_LY_TOKEN) {
    return labels.header.compare.actualsLastYear;
  }
  if (token === ACTUALS_N1_TOKEN) {
    return labels.header.compare.actualsShift(1);
  }
  if (token === ACTUALS_N2_TOKEN) {
    return labels.header.compare.actualsShift(2);
  }
  if (token === ACTUALS_N3_TOKEN) {
    return labels.header.compare.actualsShift(3);
  }
  if (token === FORECAST_N1_TOKEN) {
    return labels.header.compare.forecastShift(1);
  }
  if (token === FORECAST_N2_TOKEN) {
    return labels.header.compare.forecastShift(2);
  }
  if (token === FORECAST_N3_TOKEN) {
    return labels.header.compare.forecastShift(3);
  }
  if (token === PLAN_TARGET_TOKEN || isPlanTargetToken(token)) {
    return labels.header.compare.planTargetAop;
  }
  if (isScenarioCompareToken(token)) {
    const scenId = getScenarioIdFromCompareToken(token);
    if (!scenId || scenId === 'baseline') {
      const committed = scenarios.find((s) => s.status === 'committed');
      return committed
        ? labels.header.compare.baselineWithCommittedLabel(committed.name)
        : labels.header.compare.baselineLabel;
    }
    if (scenId === 'system') {
      return labels.header.compare.systemForecastLabel;
    }
    const found = scenarios.find((s) => s.id === scenId);
    if (found?.status === 'committed') {
      return labels.header.compare.baselineWithCommittedLabel(found.name);
    }
    return found ? found.name : scenId;
  }
  return token;
}
