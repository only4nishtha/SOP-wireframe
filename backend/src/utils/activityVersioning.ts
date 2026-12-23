export interface SharedActivityScope {
  productLevel: 1 | 2 | 3 | 4 | 5;
  nodeIds: string[];
  apgs: string[];
  timeGrain?: 'year' | 'half' | 'half_year' | 'quarter' | 'month' | 'week';
  monthRange: {
    from: string;
    to: string;
  };
}

export interface SharedActivityRowEntry {
  nodeId: string;
  apg: string;
  sameInAllPeriods?: boolean;
  uniformValue?: number;
  byPeriod: Record<string, number>;
}

export interface SharedActivityUplift {
  mode: 'pct' | 'abs' | 'new_value';
  sameInAllPeriods?: boolean;
  byPeriod: Record<string, number>;
  byRow?: Record<string, SharedActivityRowEntry>;
}

export interface SharedActivityOverride {
  level: 1 | 2 | 3 | 4 | 5;
  nodeId: string;
  apg?: string;
  period: string;
  value: number;
}

export type SharedActivityKind = 'activity' | 'adjustment';

export interface SharedActivityLeafDelta {
  fuId: string;
  apg: string;
  period: string;
  grain?: string;
  deltaUnits: number;
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
}

export interface SharedActivityVersionSnapshot {
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  kind?: SharedActivityKind;
  name: string;
  driverIds: string[];
  notes: string;
  scope: SharedActivityScope;
  inputLevel: 1 | 2 | 3 | 4 | 5;
  viewTimeGrain?: 'year' | 'half' | 'half_year' | 'quarter' | 'month' | 'week';
  viewProductLevel?: 1 | 2 | 3 | 4 | 5;
  uplift: SharedActivityUplift;
  overrides: SharedActivityOverride[];
  leafDeltas?: SharedActivityLeafDelta[];
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
}

export interface SharedActivityRecord {
  id: string;
  kind?: SharedActivityKind;
  name: string;
  driverIds: string[];
  notes: string;
  ownerUserId: string;
  scope: SharedActivityScope;
  inputLevel: 1 | 2 | 3 | 4 | 5;
  viewTimeGrain?: 'year' | 'half' | 'half_year' | 'quarter' | 'month' | 'week';
  viewProductLevel?: 1 | 2 | 3 | 4 | 5;
  uplift: SharedActivityUplift;
  overrides: SharedActivityOverride[];
  leafDeltas?: SharedActivityLeafDelta[];
  enabled: boolean;
  status: string;
  version: number;
  versions: SharedActivityVersionSnapshot[];
  totalUpliftUnits?: number;
  totalUpliftPct?: number;
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
  batchId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityPayloadInput {
  kind?: SharedActivityKind;
  name: string;
  driverIds?: string[];
  notes?: string;
  scope: SharedActivityScope;
  inputLevel?: 1 | 2 | 3 | 4 | 5;
  viewTimeGrain?: 'year' | 'half' | 'half_year' | 'quarter' | 'month' | 'week';
  viewProductLevel?: 1 | 2 | 3 | 4 | 5;
  uplift: SharedActivityUplift;
  overrides?: SharedActivityOverride[];
  leafDeltas?: SharedActivityLeafDelta[];
  enabled?: boolean;
  status?: string;
  note?: string;
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
  batchId?: string;
}

export interface ActivityUpliftSummary {
  totalUpliftUnits: number;
  totalUpliftPct: number;
}

function cloneScope(scope: SharedActivityScope): SharedActivityScope {
  return {
    productLevel: scope.productLevel,
    nodeIds: [...(scope.nodeIds || [])],
    apgs: [...(scope.apgs || [])],
    ...(scope.timeGrain ? { timeGrain: scope.timeGrain } : {}),
    monthRange: {
      from: scope.monthRange.from,
      to: scope.monthRange.to,
    },
  };
}

function cloneUplift(uplift: SharedActivityUplift): SharedActivityUplift {
  const clonedByRow: Record<string, SharedActivityRowEntry> | undefined = uplift.byRow
    ? Object.fromEntries(
        Object.entries(uplift.byRow).map(([k, v]) => [
          k,
          { ...v, byPeriod: { ...(v.byPeriod || {}) } },
        ])
      )
    : undefined;
  return {
    mode: uplift.mode,
    ...(uplift.sameInAllPeriods !== undefined ? { sameInAllPeriods: uplift.sameInAllPeriods } : {}),
    byPeriod: { ...(uplift.byPeriod || {}) },
    ...(clonedByRow ? { byRow: clonedByRow } : {}),
  };
}

function cloneOverrides(overrides?: SharedActivityOverride[]): SharedActivityOverride[] {
  return (overrides || []).map((o) => ({ ...o }));
}

function cloneLeafDeltas(
  leafDeltas?: SharedActivityLeafDelta[]
): SharedActivityLeafDelta[] | undefined {
  if (leafDeltas === undefined) return undefined;
  return leafDeltas.map((d) => ({ ...d }));
}

export function createVersionedActivity<T extends SharedActivityRecord>(
  id: string,
  input: ActivityPayloadInput,
  ownerUserId: string,
  savedBy: string,
  now: string,
  summary?: ActivityUpliftSummary
): T {
  const kind: SharedActivityKind = input.kind === 'adjustment' ? 'adjustment' : 'activity';
  const trimmedName = input.name.trim();
  const driverIds = input.driverIds && input.driverIds.length > 0 ? [input.driverIds[0]] : [];
  const notes = input.notes || '';
  const scope = cloneScope(input.scope);
  const inputLevel = input.inputLevel || scope.productLevel || 3;
  const viewTimeGrain = input.viewTimeGrain || scope.timeGrain;
  const viewProductLevel = input.viewProductLevel || inputLevel;
  const uplift = cloneUplift(input.uplift);
  const overrides = cloneOverrides(input.overrides);
  const leafDeltas = cloneLeafDeltas(input.leafDeltas);
  const roType: 'opportunity' | 'risk' | undefined =
    input.roType === 'risk' || input.roType === 'opportunity' ? input.roType : undefined;
  const likelihood =
    input.likelihood !== undefined && Number.isFinite(Number(input.likelihood))
      ? Math.min(100, Math.max(0, Number(input.likelihood)))
      : undefined;

  const snapshot: SharedActivityVersionSnapshot = {
    version: 1,
    savedAt: now,
    savedBy,
    note: (input.note || '').trim(),
    kind,
    name: trimmedName,
    driverIds: [...driverIds],
    notes,
    scope: cloneScope(scope),
    inputLevel,
    ...(viewTimeGrain ? { viewTimeGrain } : {}),
    viewProductLevel,
    uplift: cloneUplift(uplift),
    overrides: cloneOverrides(overrides),
    ...(leafDeltas !== undefined ? { leafDeltas: cloneLeafDeltas(leafDeltas) } : {}),
    ...(roType !== undefined ? { roType } : {}),
    ...(likelihood !== undefined ? { likelihood } : {}),
  };

  return {
    id,
    kind,
    name: trimmedName,
    driverIds,
    notes,
    ownerUserId,
    scope,
    inputLevel,
    ...(viewTimeGrain ? { viewTimeGrain } : {}),
    viewProductLevel,
    uplift,
    overrides,
    ...(leafDeltas !== undefined ? { leafDeltas } : {}),
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : true,
    status: input.status || 'saved',
    version: 1,
    versions: [snapshot],
    totalUpliftUnits: summary?.totalUpliftUnits ?? 0,
    totalUpliftPct: summary?.totalUpliftPct ?? 0,
    ...(roType !== undefined ? { roType } : {}),
    ...(likelihood !== undefined ? { likelihood } : {}),
    ...(input.batchId ? { batchId: input.batchId } : {}),
    createdAt: now,
    updatedAt: now,
  } as T;
}

export function applyActivityVersion<T extends SharedActivityRecord>(
  existing: T,
  input: ActivityPayloadInput,
  savedBy: string,
  now: string,
  summary?: ActivityUpliftSummary
): T {
  const existingVersions = Array.isArray(existing.versions) ? existing.versions : [];
  const nextVersion = (existing.version || existingVersions.length || 1) + 1;
  const kind: SharedActivityKind = input.kind === 'adjustment' ? 'adjustment' : (input.kind === 'activity' ? 'activity' : (existing.kind || 'activity'));
  const trimmedName = input.name.trim();
  const driverIds = input.driverIds && input.driverIds.length > 0 ? [input.driverIds[0]] : [];
  const notes = input.notes || '';
  const scope = cloneScope(input.scope);
  const inputLevel = input.inputLevel || scope.productLevel || 3;
  const viewTimeGrain = input.viewTimeGrain || scope.timeGrain || existing.viewTimeGrain;
  const viewProductLevel = input.viewProductLevel || inputLevel;
  const uplift = cloneUplift(input.uplift);
  const overrides = cloneOverrides(input.overrides);
  const leafDeltas = cloneLeafDeltas(input.leafDeltas);
  const roType: 'opportunity' | 'risk' | undefined =
    input.roType === 'risk' || input.roType === 'opportunity' ? input.roType : existing.roType;
  const likelihood =
    input.likelihood !== undefined && Number.isFinite(Number(input.likelihood))
      ? Math.min(100, Math.max(0, Number(input.likelihood)))
      : existing.likelihood;

  const snapshot: SharedActivityVersionSnapshot = {
    version: nextVersion,
    savedAt: now,
    savedBy,
    note: (input.note || '').trim(),
    kind,
    name: trimmedName,
    driverIds: [...driverIds],
    notes,
    scope: cloneScope(scope),
    inputLevel,
    ...(viewTimeGrain ? { viewTimeGrain } : {}),
    viewProductLevel,
    uplift: cloneUplift(uplift),
    overrides: cloneOverrides(overrides),
    ...(leafDeltas !== undefined ? { leafDeltas: cloneLeafDeltas(leafDeltas) } : {}),
    ...(roType !== undefined ? { roType } : {}),
    ...(likelihood !== undefined ? { likelihood } : {}),
  };

  return {
    ...existing,
    kind,
    name: trimmedName,
    driverIds,
    notes,
    scope,
    inputLevel,
    ...(viewTimeGrain ? { viewTimeGrain } : {}),
    viewProductLevel,
    uplift,
    overrides,
    ...(leafDeltas !== undefined
      ? { leafDeltas }
      : existing.leafDeltas !== undefined
        ? { leafDeltas: existing.leafDeltas }
        : {}),
    version: nextVersion,
    versions: [...existingVersions, snapshot],
    totalUpliftUnits: summary?.totalUpliftUnits ?? existing.totalUpliftUnits ?? 0,
    totalUpliftPct: summary?.totalUpliftPct ?? existing.totalUpliftPct ?? 0,
    ...(roType !== undefined ? { roType } : {}),
    ...(likelihood !== undefined ? { likelihood } : {}),
    updatedAt: now,
  };
}

export function duplicateActivity<T extends SharedActivityRecord>(
  existing: T,
  newId: string,
  savedBy: string,
  now: string
): T {
  const kind: SharedActivityKind = existing.kind || 'activity';
  const copyName = `${existing.name} (copy)`;
  const scope = cloneScope(existing.scope);
  const inputLevel = existing.inputLevel || scope.productLevel || 3;
  const viewTimeGrain = existing.viewTimeGrain || scope.timeGrain;
  const viewProductLevel = existing.viewProductLevel || inputLevel;
  const uplift = cloneUplift(existing.uplift);
  const overrides = cloneOverrides(existing.overrides);
  const leafDeltas = cloneLeafDeltas(existing.leafDeltas);
  const driverIds = existing.driverIds && existing.driverIds.length > 0 ? [existing.driverIds[0]] : [];

  const snapshot: SharedActivityVersionSnapshot = {
    version: 1,
    savedAt: now,
    savedBy,
    note: `Duplicated from ${existing.name} v${existing.version || 1}`,
    kind,
    name: copyName,
    driverIds: [...driverIds],
    notes: existing.notes || '',
    scope: cloneScope(scope),
    inputLevel,
    ...(viewTimeGrain ? { viewTimeGrain } : {}),
    viewProductLevel,
    uplift: cloneUplift(uplift),
    overrides: cloneOverrides(overrides),
    ...(leafDeltas !== undefined ? { leafDeltas: cloneLeafDeltas(leafDeltas) } : {}),
    ...(existing.roType !== undefined ? { roType: existing.roType } : {}),
    ...(existing.likelihood !== undefined ? { likelihood: existing.likelihood } : {}),
  };

  return {
    ...existing,
    id: newId,
    kind,
    name: copyName,
    driverIds,
    scope,
    inputLevel,
    ...(viewTimeGrain ? { viewTimeGrain } : {}),
    viewProductLevel,
    uplift,
    overrides,
    ...(leafDeltas !== undefined ? { leafDeltas } : {}),
    ...(existing.roType !== undefined ? { roType: existing.roType } : {}),
    ...(existing.likelihood !== undefined ? { likelihood: existing.likelihood } : {}),
    version: 1,
    versions: [snapshot],
    createdAt: now,
    updatedAt: now,
  };
}

export function getActivityVersions(
  activity: Pick<SharedActivityRecord, 'versions'>
): SharedActivityVersionSnapshot[] {
  return [...(activity.versions || [])].sort((a, b) => b.version - a.version);
}

export function estimateDemoActivityUplift(
  uplift: SharedActivityUplift,
  overrides?: SharedActivityOverride[]
): ActivityUpliftSummary {
  const vals = Object.values(uplift?.byPeriod || {});
  const overrideSum = (overrides || []).reduce((s, o) => s + (Number(o.value) || 0), 0);
  if (uplift?.mode === 'abs') {
    const sum = vals.reduce((s, v) => s + (Number(v) || 0), 0) + overrideSum;
    return { totalUpliftUnits: sum, totalUpliftPct: 0 };
  }
  if (uplift?.mode === 'new_value') {
    return { totalUpliftUnits: overrideSum, totalUpliftPct: 0 };
  }
  const avgPct = vals.length > 0 ? vals.reduce((s, v) => s + (Number(v) || 0), 0) / vals.length : 0;
  return { totalUpliftUnits: overrideSum, totalUpliftPct: avgPct };
}
