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
