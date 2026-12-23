import assert from 'node:assert';
import {
  computeEntryMath,
  disaggregateAndReconcile,
  DisaggItemInput,
  rowKey,
} from './activityDisaggregation';

const items: DisaggItemInput[] = [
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
    hist6m: 900, // Deliberately different from base to ensure base is used, NOT hist6m
    baseByPeriod: { 'Nov 26': 60, 'Dec 26': 100 },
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
    hist6m: 100, // Deliberately different from base to ensure base is used, NOT hist6m
    baseByPeriod: { 'Nov 26': 40, 'Dec 26': 100 },
  },
];

// 1. computeEntryMath: all 3 modes
{
  const pct = computeEntryMath({ mode: 'pct', base: 100, typed: 20 });
  assert.strictEqual(pct.delta, 20);
  assert.strictEqual(pct.newValue, 120);
  assert.strictEqual(pct.deltaPct, 20);
  assert.strictEqual(pct.rag, 'red'); // >15%
  assert.strictEqual(pct.display.deltaPctText, '+20.0%');

  const abs = computeEntryMath({ mode: 'abs', base: 100, typed: 12 });
  assert.strictEqual(abs.delta, 12);
  assert.strictEqual(abs.newValue, 112);
  assert.strictEqual(abs.deltaPct, 12);
  assert.strictEqual(abs.rag, 'amber'); // >10% and <=15%

  const newVal = computeEntryMath({ mode: 'new_value', base: 100, typed: 105 });
  assert.strictEqual(newVal.delta, 5);
  assert.strictEqual(newVal.newValue, 105);
  assert.strictEqual(newVal.deltaPct, 5);
  assert.strictEqual(newVal.rag, 'none');

  // Negative (risk assumption: full impact, type sets sign)
  const risk = computeEntryMath({ mode: 'pct', base: 200, typed: -15 });
  assert.strictEqual(risk.delta, -30);
  assert.strictEqual(risk.newValue, 170);
  assert.strictEqual(risk.deltaPct, -15);
  assert.strictEqual(risk.rag, 'amber'); // strictly >15% for red

  // Mode round-trip preserves exact delta
  const backToAbs = computeEntryMath({ mode: 'abs', base: 100, delta: pct.delta });
  assert.strictEqual(backToAbs.inputValue, 20);
  const backToNew = computeEntryMath({ mode: 'new_value', base: 100, delta: pct.delta });
  assert.strictEqual(backToNew.inputValue, 120);
}

// 2. Rounding invariant: tooltip example base 43.0 + change 8.6 must show 51.6
{
  const m = computeEntryMath({
    mode: 'pct',
    base: 43040,
    typed: 20,
    divisor: 1000,
    decimals: 1,
  });
  assert.strictEqual(m.display.baseText, '43.0');
  assert.strictEqual(m.display.deltaText, '+8.6');
  assert.strictEqual(m.display.newValueText, '51.6');
  assert.strictEqual(m.display.deltaPctText, '+20.0%');
  assert.strictEqual(m.rag, 'red');

  // Edge case where independent rounding of base + delta could drift from round(base + delta)
  const edge = computeEntryMath({
    mode: 'abs',
    base: 43040,
    typed: 8610,
    divisor: 1000,
    decimals: 1,
  });
  assert.strictEqual(edge.display.baseText, '43.0');
  assert.strictEqual(edge.display.deltaText, '+8.6');
  assert.strictEqual(edge.display.newValueText, '51.6');
}

// 3. Change % on a Forecast Group (level 4) shows exact same % on every child unit (level 5) and sums correctly
{
  const res = disaggregateAndReconcile({
    items,
    entryLevel: 4,
    periods: ['Nov 26', 'Dec 26'],
    uplift: {
      mode: 'pct',
      sameInAllPeriods: true,
      byPeriod: {},
      byRow: {
        [rowKey('fg_1', 'Modern Trade')]: {
          nodeId: 'fg_1',
          apg: 'Modern Trade',
          sameInAllPeriods: true,
          uniformValue: 20,
          byPeriod: { 'Nov 26': 20, 'Dec 26': 20 },
        },
      },
    },
  });

  assert.strictEqual(res.reconciliation.hasMismatch, false);

  for (const p of ['Nov 26', 'Dec 26']) {
    const brandRow = res.rowsByLevel[3][0];
    const fgRow = res.rowsByLevel[4][0];
    const fuRows = res.rowsByLevel[5];

    const sumFuDelta = fuRows.reduce((s, r) => s + r.deltaByPeriod[p], 0);
    assert.ok(Math.abs(sumFuDelta - fgRow.deltaByPeriod[p]) < 1e-9, `Children deltas must sum to FG delta (${p})`);
    assert.ok(Math.abs(fgRow.deltaByPeriod[p] - brandRow.deltaByPeriod[p]) < 1e-9, `FG delta must equal brand delta (${p})`);

    for (const r of [brandRow, fgRow, ...fuRows]) {
      const m = computeEntryMath({ mode: 'pct', base: r.baseByPeriod[p], delta: r.deltaByPeriod[p] });
      assert.ok(Math.abs((m.deltaPct ?? 0) - 20) < 1e-9, `${r.name} (${p}) must show exactly 20%`);
      assert.strictEqual(m.display.deltaPctText, '+20.0%');
      assert.ok(Math.abs(m.newValue - (r.baseByPeriod[p] + r.deltaByPeriod[p])) < 1e-9, 'new value = base + delta');
    }
  }
}

// 4. Abs & New value modes spread pro-rata to base (NOT hist6m)
{
  const absRes = disaggregateAndReconcile({
    items,
    entryLevel: 4,
    periods: ['Nov 26'],
    uplift: {
      mode: 'abs',
      sameInAllPeriods: true,
      byPeriod: {},
      byRow: {
        [rowKey('fg_1', 'Modern Trade')]: {
          nodeId: 'fg_1',
          apg: 'Modern Trade',
          sameInAllPeriods: true,
          uniformValue: 50,
          byPeriod: { 'Nov 26': 50 },
        },
      },
    },
  });
  const fu1 = absRes.rowsByLevel[5].find((r) => r.fuId === 'fu_1')!;
  const fu2 = absRes.rowsByLevel[5].find((r) => r.fuId === 'fu_2')!;
  assert.ok(Math.abs(fu1.deltaByPeriod['Nov 26'] - 30) < 1e-9, '60/100 of 50 = 30');
  assert.ok(Math.abs(fu2.deltaByPeriod['Nov 26'] - 20) < 1e-9, '40/100 of 50 = 20');

  const nvRes = disaggregateAndReconcile({
    items,
    entryLevel: 4,
    periods: ['Nov 26'],
    uplift: {
      mode: 'new_value',
      sameInAllPeriods: true,
      byPeriod: {},
      byRow: {
        [rowKey('fg_1', 'Modern Trade')]: {
          nodeId: 'fg_1',
          apg: 'Modern Trade',
          sameInAllPeriods: true,
          uniformValue: 150, // base 100 -> delta 50
          byPeriod: { 'Nov 26': 150 },
        },
      },
    },
  });
  const nvFg = nvRes.rowsByLevel[4][0];
  const nvFu1 = nvRes.rowsByLevel[5].find((r) => r.fuId === 'fu_1')!;
  const nvFu2 = nvRes.rowsByLevel[5].find((r) => r.fuId === 'fu_2')!;
  assert.ok(Math.abs(nvFg.resultByPeriod['Nov 26'] - 150) < 1e-9);
  assert.ok(Math.abs(nvFg.deltaByPeriod['Nov 26'] - 50) < 1e-9);
  assert.ok(Math.abs(nvFu1.deltaByPeriod['Nov 26'] - 30) < 1e-9);
  assert.ok(Math.abs(nvFu2.deltaByPeriod['Nov 26'] - 20) < 1e-9);
}

// 5. Equal split fallback when parent base is 0
{
  const zeroBaseItems: DisaggItemInput[] = items.map((it) => ({
    ...it,
    baseByPeriod: { 'Nov 26': 0 },
  }));
  const res = disaggregateAndReconcile({
    items: zeroBaseItems,
    entryLevel: 4,
    periods: ['Nov 26'],
    uplift: {
      mode: 'abs',
      sameInAllPeriods: true,
      byPeriod: {},
      byRow: {
        [rowKey('fg_1', 'Modern Trade')]: {
          nodeId: 'fg_1',
          apg: 'Modern Trade',
          sameInAllPeriods: true,
          uniformValue: 40,
          byPeriod: { 'Nov 26': 40 },
        },
      },
    },
  });
  const fu1 = res.rowsByLevel[5].find((r) => r.fuId === 'fu_1')!;
  const fu2 = res.rowsByLevel[5].find((r) => r.fuId === 'fu_2')!;
  assert.strictEqual(fu1.deltaByPeriod['Nov 26'], 20);
  assert.strictEqual(fu2.deltaByPeriod['Nov 26'], 20);
  assert.strictEqual(res.flags.some((f) => f.type === 'zero_base_equal_split'), true);
}

console.log('✓ All shared entry math & disaggregation tests passed!');
