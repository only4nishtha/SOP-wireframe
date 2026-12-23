import { describe, expect, it, beforeEach } from 'vitest';
import { computeEntryMath } from '@shared/activityDisaggregation';
import { ActivityLeafSeed } from '../types';
import {
  aggregateEntryRows,
  applyLeafDeltasToSeed,
  buildLeafDeltasPayload,
  buildPreviewFuLines,
  cellKey,
  useEntryDeltaStore,
} from './entryDeltaStore';

function makeSeed(): ActivityLeafSeed {
  return {
    months: ['Oct 26', 'Nov 26', 'Dec 26'],
    isActualByMonth: {
      'Oct 26': true,  // actualized -> must never change
      'Nov 26': false,
      'Dec 26': false,
    },
    weeks: [
      { wLabel: 'W45 26', isActual: false, monthShares: [{ month: 'Nov 26', share: 0.5 }] },
      { wLabel: 'W46 26', isActual: false, monthShares: [{ month: 'Nov 26', share: 0.5 }] },
      { wLabel: 'W49 26', isActual: false, monthShares: [{ month: 'Dec 26', share: 1 }] },
    ],
    items: [
      {
        fuId: 'fu_1',
        forecastUnit: 'Unit 1',
        fgId: 'fg_1',
        forecastGroup: 'Group 1',
        brandId: 'br_1',
        brand: 'Brand 1',
        sopId: 'sop_1',
        sop: 'SOP 1',
        categoryId: 'cat_1',
        category: 'Cat 1',
        apg: 'Modern Trade',
        unitsPerCase: 10,
        kgPerUnit: 1,
        price: 50,
        baseByMonth: { 'Oct 26': 50, 'Nov 26': 60, 'Dec 26': 100 },
        deltaByMonth: { 'Oct 26': 0, 'Nov 26': 0, 'Dec 26': 0 },
      },
      {
        fuId: 'fu_2',
        forecastUnit: 'Unit 2',
        fgId: 'fg_1',
        forecastGroup: 'Group 1',
        brandId: 'br_1',
        brand: 'Brand 1',
        sopId: 'sop_1',
        sop: 'SOP 1',
        categoryId: 'cat_1',
        category: 'Cat 1',
        apg: 'Modern Trade',
        unitsPerCase: 10,
        kgPerUnit: 1,
        price: 50,
        baseByMonth: { 'Oct 26': 50, 'Nov 26': 40, 'Dec 26': 100 },
        deltaByMonth: { 'Oct 26': 0, 'Nov 26': 0, 'Dec 26': 0 },
      },
    ],
  };
}

describe('entryDeltaStore (single source of truth)', () => {
  beforeEach(() => {
    useEntryDeltaStore.getState().clearSession();
  });

  it('persists 12% across all 3 modes, group/brand/unit levels, time views, and sameInAll toggle', () => {
    const store = useEntryDeltaStore.getState();
    store.initSession({
      sessionKey: 'test-session-1',
      seed: makeSeed(),
      mode: 'pct',
      sameInAllPeriods: true,
    });

    // Enter 12% on both units
    useEntryDeltaStore.getState().commitRowUniform({
      level: 5,
      nodeId: 'fu_1',
      apg: 'Modern Trade',
      grain: 'month',
      typed: 12,
      measure: 'units',
      currency: 'INR',
    });
    useEntryDeltaStore.getState().commitRowUniform({
      level: 5,
      nodeId: 'fu_2',
      apg: 'Modern Trade',
      grain: 'month',
      typed: 12,
      measure: 'units',
      currency: 'INR',
    });

    const snapshotAfterEntry = { ...useEntryDeltaStore.getState().deltaByCell };
    expect(snapshotAfterEntry[cellKey('fu_1', 'Modern Trade', 'Oct 26')]).toBe(0); // actualized untouched
    expect(snapshotAfterEntry[cellKey('fu_1', 'Modern Trade', 'Nov 26')]).toBeCloseTo(7.2, 9);
    expect(snapshotAfterEntry[cellKey('fu_2', 'Modern Trade', 'Nov 26')]).toBeCloseTo(4.8, 9);
    expect(snapshotAfterEntry[cellKey('fu_1', 'Modern Trade', 'Dec 26')]).toBeCloseTo(12, 9);
    expect(snapshotAfterEntry[cellKey('fu_2', 'Modern Trade', 'Dec 26')]).toBeCloseTo(12, 9);

    // Switch through all 3 modes + toggle sameInAllPeriods -> deltaByCell must be identical each time
    for (const mode of ['pct', 'abs', 'new_value', 'pct'] as const) {
      useEntryDeltaStore.getState().setMode(mode);
      useEntryDeltaStore.getState().setSameInAllPeriods(mode !== 'abs');
      const cur = useEntryDeltaStore.getState();
      expect(cur.deltaByCell).toEqual(snapshotAfterEntry);

      // Check Unit (5), Group (4), Brand (3), then back to Unit (5)
      for (const level of [5, 4, 3, 5] as const) {
        const agg = aggregateEntryRows(cur, {
          level,
          grain: 'month',
          measure: 'units',
          currency: 'INR',
        });
        const totalMath = computeEntryMath({
          mode: cur.mode,
          base: agg.totalBase,
          delta: agg.totalDelta,
        });
        expect(totalMath.deltaPct).toBeCloseTo(12, 9);
        expect(totalMath.display.deltaPctText).toBe('+12.0%');

        for (const r of agg.rows) {
          // Oct 26 is actualized -> always 0 delta
          expect(r.deltaByPeriod['Oct 26']).toBe(0);
          // Nov 26 & Dec 26 show exact 12%
          for (const p of ['Nov 26', 'Dec 26']) {
            const m = computeEntryMath({
              mode: cur.mode,
              base: r.baseByPeriod[p],
              delta: r.deltaByPeriod[p],
            });
            expect(m.deltaPct).toBeCloseTo(12, 9);
            if (mode === 'pct') expect(m.inputValue).toBeCloseTo(12, 9);
            if (mode === 'abs') expect(m.inputValue).toBeCloseTo(r.deltaByPeriod[p], 9);
            if (mode === 'new_value') expect(m.inputValue).toBeCloseTo(r.baseByPeriod[p] + r.deltaByPeriod[p], 9);
          }
        }
      }
    }

    // Time view switches (quarter, half, year, week, month) preserve exact total delta
    const expectedTotalDelta = 7.2 + 4.8 + 12 + 12; // 36.0
    for (const grain of ['quarter', 'half', 'year', 'week', 'month'] as const) {
      const agg = aggregateEntryRows(useEntryDeltaStore.getState(), {
        level: 4,
        grain,
        measure: 'units',
        currency: 'INR',
      });
      expect(agg.totalDelta).toBeCloseTo(expectedTotalDelta, 9);
      const fuLines = buildPreviewFuLines(useEntryDeltaStore.getState(), {
        grain,
        measure: 'units',
        currency: 'INR',
      });
      const previewTotalDelta = fuLines.reduce((s, l) => s + l.delta, 0);
      expect(previewTotalDelta).toBeCloseTo(expectedTotalDelta, 9);
    }

    // Re-calling initSession with same sessionKey never wipes edits
    useEntryDeltaStore.getState().initSession({
      sessionKey: 'test-session-1',
      seed: makeSeed(),
      mode: 'pct',
      sameInAllPeriods: true,
    });
    expect(useEntryDeltaStore.getState().deltaByCell).toEqual(snapshotAfterEntry);

    // Save payload matches store and excludes actualized Oct 26
    const payload = buildLeafDeltasPayload(useEntryDeltaStore.getState());
    expect(payload.some((d) => d.period === 'Oct 26')).toBe(false);
    expect(payload.reduce((s, d) => s + d.deltaUnits, 0)).toBeCloseTo(expectedTotalDelta, 9);
  });

  it('spreads parent edits preserving existing leaf proportions, and sum(leaves) === parent delta', () => {
    useEntryDeltaStore.getState().initSession({
      sessionKey: 'test-session-2',
      seed: makeSeed(),
      mode: 'abs',
      sameInAllPeriods: false,
    });

    // Establish asymmetric earlier leaf deltas in Nov 26: fu_1 = 30, fu_2 = 10 (75% / 25%)
    useEntryDeltaStore.getState().commitCell({
      level: 5,
      nodeId: 'fu_1',
      apg: 'Modern Trade',
      period: 'Nov 26',
      grain: 'month',
      typed: 30,
      measure: 'units',
      currency: 'INR',
    });
    useEntryDeltaStore.getState().commitCell({
      level: 5,
      nodeId: 'fu_2',
      apg: 'Modern Trade',
      period: 'Nov 26',
      grain: 'month',
      typed: 10,
      measure: 'units',
      currency: 'INR',
    });

    // Edit Group parent (level 4) in Nov 26 to total delta = 80
    useEntryDeltaStore.getState().commitCell({
      level: 4,
      nodeId: 'fg_1',
      apg: 'Modern Trade',
      period: 'Nov 26',
      grain: 'month',
      typed: 80,
      measure: 'units',
      currency: 'INR',
    });

    const d1 = useEntryDeltaStore.getState().deltaByCell[cellKey('fu_1', 'Modern Trade', 'Nov 26')];
    const d2 = useEntryDeltaStore.getState().deltaByCell[cellKey('fu_2', 'Modern Trade', 'Nov 26')];
    expect(d1).toBeCloseTo(60, 9); // kept 75% proportion
    expect(d2).toBeCloseTo(20, 9); // kept 25% proportion
    expect(d1 + d2).toBeCloseTo(80, 9); // exact sum invariant

    // Override single leaf afterwards (fu_1 -> 50); fu_2 remains 20, parent becomes 70
    useEntryDeltaStore.getState().commitCell({
      level: 5,
      nodeId: 'fu_1',
      apg: 'Modern Trade',
      period: 'Nov 26',
      grain: 'month',
      typed: 50,
      measure: 'units',
      currency: 'INR',
    });
    const brandAgg = aggregateEntryRows(useEntryDeltaStore.getState(), {
      level: 3,
      grain: 'month',
      measure: 'units',
      currency: 'INR',
    });
    expect(brandAgg.rows[0].deltaByPeriod['Nov 26']).toBeCloseTo(70, 9);
    expect(useEntryDeltaStore.getState().deltaByCell[cellKey('fu_2', 'Modern Trade', 'Nov 26')]).toBeCloseTo(20, 9);
  });

  it('spreads parent edits pro-rata to base when no earlier deltas exist, equal only when base is 0, and never alters actuals', () => {
    const seed = makeSeed();
    seed.items[0].baseByMonth['Dec 26'] = 0;
    seed.items[1].baseByMonth['Dec 26'] = 0;

    useEntryDeltaStore.getState().initSession({
      sessionKey: 'test-session-3',
      seed,
      mode: 'abs',
      sameInAllPeriods: false,
    });

    // Nov 26: base 60 / 40 -> delta 50 splits 30 / 20
    useEntryDeltaStore.getState().commitCell({
      level: 3,
      nodeId: 'br_1',
      apg: 'Modern Trade',
      period: 'Nov 26',
      grain: 'month',
      typed: 50,
      measure: 'units',
      currency: 'INR',
    });
    expect(useEntryDeltaStore.getState().deltaByCell[cellKey('fu_1', 'Modern Trade', 'Nov 26')]).toBeCloseTo(30, 9);
    expect(useEntryDeltaStore.getState().deltaByCell[cellKey('fu_2', 'Modern Trade', 'Nov 26')]).toBeCloseTo(20, 9);

    // Dec 26: base 0 / 0 -> delta 40 splits equally 20 / 20
    useEntryDeltaStore.getState().commitCell({
      level: 3,
      nodeId: 'br_1',
      apg: 'Modern Trade',
      period: 'Dec 26',
      grain: 'month',
      typed: 40,
      measure: 'units',
      currency: 'INR',
    });
    expect(useEntryDeltaStore.getState().deltaByCell[cellKey('fu_1', 'Modern Trade', 'Dec 26')]).toBeCloseTo(20, 9);
    expect(useEntryDeltaStore.getState().deltaByCell[cellKey('fu_2', 'Modern Trade', 'Dec 26')]).toBeCloseTo(20, 9);

    // Attempting to edit actualized Oct 26 is ignored
    useEntryDeltaStore.getState().commitCell({
      level: 3,
      nodeId: 'br_1',
      apg: 'Modern Trade',
      period: 'Oct 26',
      grain: 'month',
      typed: 999,
      measure: 'units',
      currency: 'INR',
    });
    expect(useEntryDeltaStore.getState().deltaByCell[cellKey('fu_1', 'Modern Trade', 'Oct 26')]).toBe(0);
    expect(useEntryDeltaStore.getState().deltaByCell[cellKey('fu_2', 'Modern Trade', 'Oct 26')]).toBe(0);

    // Clear on Save / Cancel resets store
    useEntryDeltaStore.getState().clearSession();
    expect(useEntryDeltaStore.getState().sessionKey).toBeNull();
    expect(Object.keys(useEntryDeltaStore.getState().deltaByCell)).toHaveLength(0);
  });

  it('save/edit round-trip: 15% entry with 3 cells edited to 5/14/17 restores exact cells, group/brand aggregate, and Total chip === confirm dialog', () => {
    const seed = makeSeed();
    useEntryDeltaStore.getState().initSession({
      sessionKey: 'rt-create',
      seed,
      mode: 'pct',
      sameInAllPeriods: true,
    });

    // Initial headline 15% on both units across editable periods
    for (const fuId of ['fu_1', 'fu_2']) {
      useEntryDeltaStore.getState().commitRowUniform({
        level: 5,
        nodeId: fuId,
        apg: 'Modern Trade',
        grain: 'month',
        typed: 15,
        measure: 'units',
        currency: 'INR',
      });
    }

    // Edit 3 cells to 5%, 14%, 17% (leave fu_2 Dec 26 at 15%)
    useEntryDeltaStore.getState().setSameInAllPeriods(false);
    useEntryDeltaStore.getState().commitCell({
      level: 5,
      nodeId: 'fu_1',
      apg: 'Modern Trade',
      period: 'Nov 26',
      grain: 'month',
      typed: 5,
      measure: 'units',
      currency: 'INR',
    });
    useEntryDeltaStore.getState().commitCell({
      level: 5,
      nodeId: 'fu_1',
      apg: 'Modern Trade',
      period: 'Dec 26',
      grain: 'month',
      typed: 14,
      measure: 'units',
      currency: 'INR',
    });
    useEntryDeltaStore.getState().commitCell({
      level: 5,
      nodeId: 'fu_2',
      apg: 'Modern Trade',
      period: 'Nov 26',
      grain: 'month',
      typed: 17,
      measure: 'units',
      currency: 'INR',
    });

    // Persist delta map (headline uplift stays 15%, only a label)
    const savedLeafDeltas = buildLeafDeltasPayload(useEntryDeltaStore.getState());
    const expectedTotalDelta = 60 * 0.05 + 100 * 0.14 + 40 * 0.17 + 100 * 0.15; // 3 + 14 + 6.8 + 15 = 38.8
    expect(savedLeafDeltas.reduce((s, d) => s + d.deltaUnits, 0)).toBeCloseTo(expectedTotalDelta, 9);

    // Close and reopen in Edit from saved leafDeltas (NOT headline 15%)
    useEntryDeltaStore.getState().clearSession();
    const rebuiltSeed = applyLeafDeltasToSeed(makeSeed(), savedLeafDeltas);
    useEntryDeltaStore.getState().initSession({
      sessionKey: 'rt-edit::v1',
      seed: rebuiltSeed,
      mode: 'pct',
      sameInAllPeriods: false,
    });

    const cur = useEntryDeltaStore.getState();
    expect(cur.deltaByCell[cellKey('fu_1', 'Modern Trade', 'Oct 26')]).toBe(0);
    expect(cur.deltaByCell[cellKey('fu_1', 'Modern Trade', 'Nov 26')]).toBeCloseTo(3, 9);
    expect(cur.deltaByCell[cellKey('fu_1', 'Modern Trade', 'Dec 26')]).toBeCloseTo(14, 9);
    expect(cur.deltaByCell[cellKey('fu_2', 'Modern Trade', 'Nov 26')]).toBeCloseTo(6.8, 9);
    expect(cur.deltaByCell[cellKey('fu_2', 'Modern Trade', 'Dec 26')]).toBeCloseTo(15, 9);

    // Verify exact cell values (5/14/17/15) + aggregates at Group (4) & Brand (3) across all 3 modes
    for (const mode of ['pct', 'abs', 'new_value'] as const) {
      useEntryDeltaStore.getState().setMode(mode);
      const state = useEntryDeltaStore.getState();

      const unitAgg = aggregateEntryRows(state, { level: 5, grain: 'month', measure: 'units', currency: 'INR' });
      const fu1 = unitAgg.rows.find((r) => r.nodeId === 'fu_1')!;
      const fu2 = unitAgg.rows.find((r) => r.nodeId === 'fu_2')!;
      expect(computeEntryMath({ mode, base: fu1.baseByPeriod['Nov 26'], delta: fu1.deltaByPeriod['Nov 26'] }).deltaPct).toBeCloseTo(5, 9);
      expect(computeEntryMath({ mode, base: fu1.baseByPeriod['Dec 26'], delta: fu1.deltaByPeriod['Dec 26'] }).deltaPct).toBeCloseTo(14, 9);
      expect(computeEntryMath({ mode, base: fu2.baseByPeriod['Nov 26'], delta: fu2.deltaByPeriod['Nov 26'] }).deltaPct).toBeCloseTo(17, 9);
      expect(computeEntryMath({ mode, base: fu2.baseByPeriod['Dec 26'], delta: fu2.deltaByPeriod['Dec 26'] }).deltaPct).toBeCloseTo(15, 9);

      for (const aggLevel of [4, 3] as const) {
        const agg = aggregateEntryRows(state, { level: aggLevel, grain: 'month', measure: 'units', currency: 'INR' });
        expect(agg.rows).toHaveLength(1);
        expect(agg.rows[0].deltaByPeriod['Nov 26']).toBeCloseTo(9.8, 9);
        expect(agg.rows[0].deltaByPeriod['Dec 26']).toBeCloseTo(29, 9);
        expect(agg.totalDelta).toBeCloseTo(expectedTotalDelta, 9);

        // Total chip math === Confirm dialog math (sum over non-actualized periods)
        const totalChipMath = computeEntryMath({ mode, base: agg.totalBase, delta: agg.totalDelta });
        const editablePeriods = agg.periods.filter((p) => !agg.isActualByPeriod[p]);
        const confirmBase = agg.rows.reduce((s, r) => s + editablePeriods.reduce((ps, p) => ps + r.baseByPeriod[p], 0), 0);
        const confirmDelta = agg.rows.reduce((s, r) => s + editablePeriods.reduce((ps, p) => ps + r.deltaByPeriod[p], 0), 0);
        const confirmMath = computeEntryMath({ mode, base: confirmBase, delta: confirmDelta });
        expect(totalChipMath.delta).toBeCloseTo(confirmMath.delta, 9);
        expect(totalChipMath.deltaPct).toBeCloseTo(confirmMath.deltaPct!, 9);
        expect(totalChipMath.display.deltaPctText).toBe(confirmMath.display.deltaPctText);
      }
    }
  });

  it('save in Quarter view and edit in Month view carries quarter delta pro-rata across non-actualized months', () => {
    const seed = makeSeed();
    useEntryDeltaStore.getState().initSession({
      sessionKey: 'qtr-create',
      seed,
      mode: 'abs',
      sameInAllPeriods: false,
    });

    // Enter +80 at Group level in Q4 26 (non-actualized months: Nov 26 base 100, Dec 26 base 200 -> 1/3 and 2/3)
    useEntryDeltaStore.getState().commitCell({
      level: 4,
      nodeId: 'fg_1',
      apg: 'Modern Trade',
      period: 'Q4 26',
      grain: 'quarter',
      typed: 90,
      measure: 'units',
      currency: 'INR',
    });

    const savedMonthly = buildLeafDeltasPayload(useEntryDeltaStore.getState());
    useEntryDeltaStore.getState().clearSession();

    // Edit in Month view from saved monthly map
    const rebuiltFromMonthly = applyLeafDeltasToSeed(makeSeed(), savedMonthly);
    useEntryDeltaStore.getState().initSession({
      sessionKey: 'qtr-edit-month-1',
      seed: rebuiltFromMonthly,
      mode: 'abs',
      sameInAllPeriods: false,
    });
    const mAgg1 = aggregateEntryRows(useEntryDeltaStore.getState(), {
      level: 4,
      grain: 'month',
      measure: 'units',
      currency: 'INR',
    });
    expect(mAgg1.rows[0].deltaByPeriod['Oct 26']).toBe(0); // actualized
    expect(mAgg1.rows[0].deltaByPeriod['Nov 26']).toBeCloseTo(30, 9); // 100/300 * 90
    expect(mAgg1.rows[0].deltaByPeriod['Dec 26']).toBeCloseTo(60, 9); // 200/300 * 90
    expect(mAgg1.totalDelta).toBeCloseTo(90, 9);

    // Also verify quarter-grain leafDeltas entry expands pro-rata when rebuilt in Month view
    useEntryDeltaStore.getState().clearSession();
    const rebuiltFromQtr = applyLeafDeltasToSeed(makeSeed(), [
      { fuId: 'fu_1', apg: 'Modern Trade', period: 'Q4 26', grain: 'quarter', deltaUnits: 80 },
    ]);
    useEntryDeltaStore.getState().initSession({
      sessionKey: 'qtr-edit-month-2',
      seed: rebuiltFromQtr,
      mode: 'abs',
      sameInAllPeriods: false,
    });
    const fu1Agg = aggregateEntryRows(useEntryDeltaStore.getState(), {
      level: 5,
      grain: 'month',
      measure: 'units',
      currency: 'INR',
    }).rows.find((r) => r.nodeId === 'fu_1')!;
    // fu_1 bases: Nov 60, Dec 100 (total 160) -> 30 and 50
    expect(fu1Agg.deltaByPeriod['Oct 26']).toBe(0);
    expect(fu1Agg.deltaByPeriod['Nov 26']).toBeCloseTo(30, 9);
    expect(fu1Agg.deltaByPeriod['Dec 26']).toBeCloseTo(50, 9);
  });
});
