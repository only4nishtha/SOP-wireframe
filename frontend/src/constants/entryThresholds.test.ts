import { describe, expect, it } from 'vitest';
import { computeEntryMath } from '@shared/activityDisaggregation';
import {
  ENTRY_CHANGE_RAG_THRESHOLDS,
  formatEntryMathTooltip,
  formatEntryRagTooltip,
  getEntryChangeRag,
} from './entryThresholds';
import {
  DEFAULT_ACTIVITY_FILTERS,
  filterActivities,
} from '../components/scenarios/activityHelpers';
import { Activity } from '../types';

describe('ENTRY_CHANGE_RAG_THRESHOLDS and RAG helpers', () => {
  const { amberPct, redPct } = ENTRY_CHANGE_RAG_THRESHOLDS;

  it('classifies RAG strictly using shared threshold config', () => {
    expect(getEntryChangeRag(0)).toBe('none');
    expect(getEntryChangeRag(amberPct)).toBe('none');
    expect(getEntryChangeRag(-amberPct)).toBe('none');
    expect(getEntryChangeRag(amberPct + 0.1)).toBe('amber');
    expect(getEntryChangeRag(-(amberPct + 0.1))).toBe('amber');
    expect(getEntryChangeRag(redPct)).toBe('amber');
    expect(getEntryChangeRag(-redPct)).toBe('amber');
    expect(getEntryChangeRag(redPct + 0.1)).toBe('red');
    expect(getEntryChangeRag(-(redPct + 0.1))).toBe('red');
    expect(getEntryChangeRag(null)).toBe('none');
    expect(getEntryChangeRag(Number.NaN)).toBe('none');
  });

  it('formats tooltips with percent change and configured thresholds', () => {
    const tip = formatEntryRagTooltip(12.34, 'Growth % · Nov 26');
    expect(tip).toContain('Growth % · Nov 26');
    expect(tip).toContain('+12.3%');
    expect(tip).toContain(`>${amberPct}% amber`);
    expect(tip).toContain(`>${redPct}% red`);

    expect(formatEntryRagTooltip(null)).toContain('N/A (base is 0)');

    const math = computeEntryMath({ mode: 'pct', base: 100, delta: 20 });
    expect(math.rag).toBe('red');
    const mathTip = formatEntryMathTooltip(math, 'Total');
    expect(mathTip).toContain(`>${redPct}%`);
    expect(mathTip).toContain('+20.0%');
  });
});

describe('filterActivities under default drawer filters', () => {
  const makeItem = (overrides: Partial<Activity>): Activity => ({
    id: 'act_1',
    kind: 'activity',
    name: 'Test Item',
    driverIds: ['promotion_discount'],
    notes: '',
    ownerUserId: 'usr_1',
    scope: {
      productLevel: 3,
      nodeIds: ['br_dove'],
      apgs: ['Modern Trade'],
      timeGrain: 'month',
      monthRange: { from: 'Nov 26', to: 'Dec 26' },
    },
    inputLevel: 3,
    uplift: { mode: 'pct', byPeriod: { 'Nov 26': 12 } },
    overrides: [],
    enabled: true,
    status: 'saved',
    version: 1,
    versions: [],
    roType: 'opportunity',
    likelihood: 85,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  });

  it('shows newly saved adjustment and assumption with type, likelihood, and status under default filters', () => {
    const adjustment = makeItem({
      id: 'adj_saved',
      kind: 'activity',
      roType: 'opportunity',
      likelihood: 85,
      status: 'saved',
    });
    const assumption = makeItem({
      id: 'ro_saved',
      kind: 'adjustment',
      roType: 'risk',
      likelihood: 45,
      status: 'saved',
      driverIds: undefined as unknown as Activity['driverIds'],
    });

    const result = filterActivities(
      [adjustment, assumption],
      DEFAULT_ACTIVITY_FILTERS,
      new Map(),
      []
    );
    expect(result.map((r) => r.id)).toEqual(['adj_saved', 'ro_saved']);
    expect(result[0]).toMatchObject({ kind: 'activity', roType: 'opportunity', likelihood: 85, status: 'saved' });
    expect(result[1]).toMatchObject({ kind: 'adjustment', roType: 'risk', likelihood: 45, status: 'saved' });
  });
});
