export interface ForecastSnapshot {
  id: string;
  label: string;
  snapshotMonth: string; // YYYY-MM
  horizonStart: string;  // YYYY-MM
  horizonEnd: string;    // YYYY-MM
  actualsCutoff: string; // YYYY-MM
  monthCount: number;
  frozen: boolean;
  driftFactor: number;
}

export type SnapshotSummary = Omit<ForecastSnapshot, 'driftFactor'> & {
  horizon: string;
};

// Deterministic +/-1-4% drift per frozen snapshot (MRF 0126..MRF 1126); MRF 1226 is live (1.0)
const FROZEN_DRIFTS = [
  -0.03, // MRF 0126
  0.02,  // MRF 0226
  -0.02, // MRF 0326
  0.04,  // MRF 0426
  -0.01, // MRF 0526
  0.03,  // MRF 0626
  -0.04, // MRF 0726
  0.01,  // MRF 0826
  -0.02, // MRF 0926
  0.03,  // MRF 1026
  -0.01, // MRF 1126
];

function monthsBetweenInclusive(startYm: string, endYm: string): number {
  const [sy, sm] = startYm.split('-').map(Number);
  const [ey, em] = endYm.split('-').map(Number);
  return (ey - sy) * 12 + (em - sm) + 1;
}

function prevYearMonth(year: number, month: number): string {
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}

export function seedSnapshots(): ForecastSnapshot[] {
  const list: ForecastSnapshot[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    const id = `MRF ${mm}26`;
    const snapshotMonth = `2026-${mm}`;
    const horizonStart = snapshotMonth;
    const horizonEnd = m <= 5 ? '2026-12' : '2027-12';
    const actualsCutoff = prevYearMonth(2026, m);
    const monthCount = monthsBetweenInclusive(horizonStart, horizonEnd);
    const frozen = m < 12;
    const driftFactor = frozen ? +(1 + FROZEN_DRIFTS[m - 1]).toFixed(4) : 1.0;

    list.push({
      id,
      label: id,
      snapshotMonth,
      horizonStart,
      horizonEnd,
      actualsCutoff,
      monthCount,
      frozen,
      driftFactor,
    });
  }
  return list;
}

export const SNAPSHOTS: ForecastSnapshot[] = seedSnapshots();

export function getSnapshots(): SnapshotSummary[] {
  return SNAPSHOTS.map(({ driftFactor: _d, ...rest }) => ({
    ...rest,
    horizon: `${rest.horizonStart} to ${rest.horizonEnd}`,
  }));
}

export function getSnapshotById(id?: string | null): ForecastSnapshot | undefined {
  if (!id) return undefined;
  const norm = id.trim().toLowerCase();
  if (!norm) return undefined;
  const compact = norm.replace(/\s+/g, '');
  return SNAPSHOTS.find(
    (s) =>
      s.id.toLowerCase() === norm ||
      s.label.toLowerCase() === norm ||
      s.id.replace(/\s+/g, '').toLowerCase() === compact
  );
}

/** Return the MRF snapshot immediately preceding the given snapshot (or live cycle). */
export function getPreviousMrfSnapshot(currentSnapshotId?: string | null): ForecastSnapshot | undefined {
  if (!currentSnapshotId) {
    return SNAPSHOTS.length >= 2 ? SNAPSHOTS[SNAPSHOTS.length - 2] : undefined;
  }
  const current = getSnapshotById(currentSnapshotId);
  if (!current) return undefined;
  const idx = SNAPSHOTS.findIndex((s) => s.id === current.id);
  return idx > 0 ? SNAPSHOTS[idx - 1] : undefined;
}

export function isMonthInHorizon(ym: string, snapshot: ForecastSnapshot): boolean {
  return ym >= snapshot.horizonStart && ym <= snapshot.horizonEnd;
}

export function isMonthActualInSnapshot(ym: string, snapshot: ForecastSnapshot): boolean {
  return ym <= snapshot.actualsCutoff;
}

function nextMonthYm(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function resolveCompareSnapshot(cycle?: string | null): ForecastSnapshot | undefined {
  if (!cycle) return undefined;
  const byId = getSnapshotById(cycle);
  if (byId) return byId;
  if (cycle.trim().toLowerCase() === 'current cycle') {
    return SNAPSHOTS[SNAPSHOTS.length - 1];
  }
  return undefined;
}

export function parseScenarioCompareToken(token?: string | null): string | undefined {
  if (!token) return undefined;
  const trimmed = token.trim();
  if (trimmed.toLowerCase().startsWith('scenario:')) {
    return trimmed.slice('scenario:'.length) || 'baseline';
  }
  if (trimmed.toLowerCase() === 'baseline') {
    return 'baseline';
  }
  return undefined;
}

export interface CompareOverlapWindow {
  startYm: string;
  endYm: string;
}

export function getCompareOverlapWindow(
  snapA?: ForecastSnapshot,
  snapB?: ForecastSnapshot
): CompareOverlapWindow | undefined {
  if (!snapA && !snapB) return undefined;
  const starts: string[] = [];
  const ends: string[] = [];
  if (snapA) {
    const firstNonActual = nextMonthYm(snapA.actualsCutoff);
    starts.push(snapA.horizonStart > firstNonActual ? snapA.horizonStart : firstNonActual);
    ends.push(snapA.horizonEnd);
  }
  if (snapB) {
    const firstNonActual = nextMonthYm(snapB.actualsCutoff);
    starts.push(snapB.horizonStart > firstNonActual ? snapB.horizonStart : firstNonActual);
    ends.push(snapB.horizonEnd);
  }
  const startYm = starts.sort()[starts.length - 1];
  const endYm = ends.sort()[0];
  return { startYm, endYm };
}

export function isPeriodInCompareWindow(
  periodStart: string,
  periodEnd: string,
  window?: CompareOverlapWindow
): boolean {
  if (!window) return true;
  if (window.startYm > window.endYm) return false;
  const pStartYm = periodStart.slice(0, 7);
  const pEndYm = periodEnd.slice(0, 7);
  return pEndYm >= window.startYm && pStartYm <= window.endYm;
}
