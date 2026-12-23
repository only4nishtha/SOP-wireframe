import assert from 'node:assert';
import { activityService } from './activityService';
import { activityRepository } from '../repositories/activityRepository';
import { chartRepository } from '../repositories/chartRepository';
import { kpiRepository } from '../repositories/kpiRepository';
import { tableRepository } from '../repositories/tableRepository';
import { SHARE_HISTORY_MONTHS, computeEntryMath, rowKey } from '../shared/activityDisaggregation';
import { User } from '../types';

const TEST_USER: User = {
  id: 'usr_test_activity_flow',
  name: 'Test Planner',
  role: 'demand_planner',
  roleTitle: 'Demand Planner',
};

function clearUserActivities() {
  const all = activityRepository.getAllSync();
  for (const a of all) {
    if (a.ownerUserId === TEST_USER.id) {
      void activityRepository.delete(a.id, TEST_USER.id);
    }
  }
}

async function runTests() {
  clearUserActivities();
  assert.strictEqual(SHARE_HISTORY_MONTHS, 6, '6-month actual share window must be a constant = 6');

  // Baseline totals before creating any activities/adjustments
  const baseKpis = await kpiRepository.getKpis({
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const baseTotalForecast = baseKpis.find((k) => k.key === 'total_forecast')!.value!;
  const baseOppRisk = baseKpis.find((k) => k.key === 'opportunity_risk')!;
  const baseOpp = baseOppRisk.opportunityValue!;
  const baseRisk = baseOppRisk.riskValue!;

  const baseTable = await tableRepository.getTable({
    productLevel: 3,
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const baseDoveRow = baseTable.rows.find((r) => r.brand === 'Dove')!;
  const baseDoveTaNov = baseDoveRow.lines!.totalAssumptions['Nov 26'] ?? 0;
  const baseDoveAheadNov = baseDoveRow.lines!.totalAhead['Nov 26'] ?? 0;
  const baseDoveSelectedNov = baseDoveRow.lines!.selected['Nov 26'] ?? 0;

  // 1. Preview & save Activity at Brand level with Month grain (including override + mismatch + auto-balance)
  console.log('1. Testing Activity at Brand level with Month grain, override, mismatch block, auto-balance...');
  const actScope = {
    productLevel: 3 as const,
    nodeIds: ['br_dove'],
    apgs: ['Modern Trade', 'General Trade'],
    timeGrain: 'month' as const,
    monthRange: { from: 'Nov 26', to: 'Dec 26' },
  };
  const actUplift = {
    mode: 'abs' as const,
    sameInAllPeriods: true,
    byPeriod: {},
    byRow: {
      [rowKey('br_dove', 'Modern Trade')]: {
        nodeId: 'br_dove',
        apg: 'Modern Trade',
        sameInAllPeriods: true,
        uniformValue: 1000,
        byPeriod: { 'Nov 26': 1000, 'Dec 26': 1000 },
      },
      [rowKey('br_dove', 'General Trade')]: {
        nodeId: 'br_dove',
        apg: 'General Trade',
        sameInAllPeriods: true,
        uniformValue: -200, // negative value allowed
        byPeriod: { 'Nov 26': -200, 'Dec 26': -200 },
      },
    },
  };

  const preview1 = await activityService.previewActivity({
    scope: actScope,
    inputLevel: 3,
    uplift: actUplift,
    overrides: [],
    measure: 'units',
  }, TEST_USER.id);

  assert.strictEqual(preview1.reconciliation?.hasMismatch, false, 'Unoverridden preview should reconcile to 0');
  assert.ok((preview1.rowsByLevel?.[1] || []).length > 0, 'Should roll up to Category (level 1)');
  assert.ok((preview1.rowsByLevel?.[5] || []).length > 0, 'Should disaggregate to Forecast unit (level 5)');

  // Verify level 4 Forecast groups under br_dove
  const l4Rows = (preview1.rowsByLevel?.[4] || []).filter((r) => r.apg === 'Modern Trade');
  assert.ok(l4Rows.length >= 2, 'br_dove Modern Trade should have >= 2 Forecast groups');
  const firstFg = l4Rows[0];

  // Override one FG without adjusting sibling -> mismatch detected, save still succeeds (leaf-level truth)
  const mismatchedOverrides = [
    {
      level: 4 as const,
      nodeId: firstFg.nodeId,
      apg: 'Modern Trade',
      period: 'Nov 26',
      value: 900,
    },
  ];
  const mismatchPreview = await activityService.previewActivity({
    scope: actScope,
    inputLevel: 3,
    uplift: actUplift,
    overrides: mismatchedOverrides,
    measure: 'units',
  }, TEST_USER.id);
  assert.strictEqual(mismatchPreview.reconciliation?.hasMismatch, true, 'Override mismatch must be detected');

  const savedUnbalanced = await activityService.createActivity(TEST_USER, {
    kind: 'activity',
    name: 'Dove Promo Month Unbalanced',
    scope: actScope,
    inputLevel: 3,
    uplift: actUplift,
    overrides: mismatchedOverrides,
    measure: 'units',
  });
  assert.ok(savedUnbalanced.id, 'Save must succeed when leaf-level values differ from typed parent');
  await activityService.deleteActivity(savedUnbalanced.id, TEST_USER.id);

  // Auto-balance resolves mismatch
  const balancedPreview = await activityService.previewActivity({
    scope: actScope,
    inputLevel: 3,
    uplift: actUplift,
    overrides: mismatchedOverrides,
    measure: 'units',
    autoBalance: true,
  }, TEST_USER.id);
  assert.strictEqual(balancedPreview.reconciliation?.hasMismatch, false, 'Auto-balance must resolve mismatch');
  assert.ok(balancedPreview.balancedOverrides && balancedPreview.balancedOverrides.length >= 2);

  const savedAct = await activityService.createActivity(TEST_USER, {
    kind: 'activity',
    name: 'Dove Promo Month',
    scope: actScope,
    inputLevel: 3,
    uplift: actUplift,
    overrides: balancedPreview.balancedOverrides,
    measure: 'units',
    note: 'v1 balanced',
  });
  assert.strictEqual(savedAct.kind, 'activity');

  // Verify Activity adds to Total assumptions & moves Total header forecast, and totals match across KPIs/charts/table
  const postActKpis = await kpiRepository.getKpis({
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const postActTotalForecast = postActKpis.find((k) => k.key === 'total_forecast')!.value!;
  // Net uplift = (1000 - 200) * 2 months = +1600
  assert.strictEqual(postActTotalForecast - baseTotalForecast, 1600, 'KPI total_forecast should move by +1600');

  const postActTable = await tableRepository.getTable({
    productLevel: 3,
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const postDoveRow = postActTable.rows.find((r) => r.brand === 'Dove')!;
  assert.strictEqual(postDoveRow.lines!.selected['Nov 26'], baseDoveSelectedNov, 'Selected forecast stays unchanged');
  assert.strictEqual(
    (postDoveRow.lines!.totalAssumptions['Nov 26'] ?? 0) - baseDoveTaNov,
    800,
    'Total assumptions moves by +800 in Nov 26'
  );
  assert.strictEqual(
    (postDoveRow.lines!.totalAhead['Nov 26'] ?? 0) - baseDoveAheadNov,
    800,
    'Total header forecast moves by +800 in Nov 26'
  );

  const postActWf = await chartRepository.getWaterfall({
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  assert.deepStrictEqual(
    postActWf.steps.map((s) => s.name),
    ['Baseline', 'Activities', 'Adjustments', 'Final forecast'],
    'Forecast bridge bars must be Baseline, Activities, Adjustments, Final forecast'
  );
  const wfFinal = postActWf.steps.find((s) => s.name === 'Final forecast')!.value;
  assert.strictEqual(wfFinal, postActTotalForecast, 'Waterfall Final forecast must match KPI total_forecast');

  const postActBar = await chartRepository.getStackedBar({
    productLevel: 3,
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const barTotal = postActBar.items.reduce((s, it) => s + it.total, 0);
  assert.strictEqual(barTotal, postActTotalForecast, 'StackedBar total must match KPI total_forecast');

  const postActTm = await chartRepository.getTreemap({
    productLevel: 3,
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const tmTotal = postActTm.data.reduce(
    (s, p) => s + (p.children || []).reduce((cs, c) => cs + (c.value || 0), 0),
    0
  );
  assert.strictEqual(tmTotal, postActTotalForecast, 'Treemap total must match KPI total_forecast');

  // 2. Save overlapping Adjustment at Brand level with Week grain (+ to opp, - to risk, forecast unchanged, overlap warning)
  console.log('2. Testing Adjustment at Brand level with Week grain & overlap warning...');
  const adjScope = {
    productLevel: 3 as const,
    nodeIds: ['br_dove'],
    apgs: ['Modern Trade', 'General Trade'],
    timeGrain: 'week' as const,
    monthRange: { from: 'W47 26', to: 'W48 26' },
  };
  const adjUplift = {
    mode: 'abs' as const,
    sameInAllPeriods: true,
    byPeriod: {},
    byRow: {
      [rowKey('br_dove', 'Modern Trade')]: {
        nodeId: 'br_dove',
        apg: 'Modern Trade',
        sameInAllPeriods: true,
        uniformValue: 500, // +500/wk -> +1000 Opp
        byPeriod: { 'W47 26': 500, 'W48 26': 500 },
      },
      [rowKey('br_dove', 'General Trade')]: {
        nodeId: 'br_dove',
        apg: 'General Trade',
        sameInAllPeriods: true,
        uniformValue: -300, // -300/wk -> -600 Risk
        byPeriod: { 'W47 26': -300, 'W48 26': -300 },
      },
    },
  };

  // Without acknowledgeWarnings, overlap with savedAct in Nov 26 (W46/W47) triggers soft warning
  await assert.rejects(
    () =>
      activityService.createActivity(TEST_USER, {
        kind: 'adjustment',
        name: 'Dove Upside/Risk Week',
        scope: adjScope,
        inputLevel: 3,
        uplift: adjUplift,
        measure: 'units',
      }),
    (err: any) =>
      err.requiresAcknowledgement === true &&
      Array.isArray(err.warnings) &&
      err.warnings.some((w: any) => w.code === 'OVERLAPPING_ITEM')
  );

  // Acknowledge soft warning -> save succeeds
  const savedAdj = await activityService.createActivity(TEST_USER, {
    kind: 'adjustment',
    name: 'Dove Upside/Risk Week',
    scope: adjScope,
    inputLevel: 3,
    uplift: adjUplift,
    measure: 'units',
    acknowledgeWarnings: true,
  });
  assert.strictEqual(savedAdj.kind, 'adjustment');

  // Verify Adjustment routes + to opportunity and - to risk, forecast unchanged
  const postAdjKpis = await kpiRepository.getKpis({
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const postAdjTotalForecast = postAdjKpis.find((k) => k.key === 'total_forecast')!.value!;
  const postAdjOppRisk = postAdjKpis.find((k) => k.key === 'opportunity_risk')!;
  const postAdjOpp = postAdjOppRisk.opportunityValue!;
  const postAdjRisk = postAdjOppRisk.riskValue!;

  assert.strictEqual(postAdjTotalForecast, postActTotalForecast, 'Adjustment must leave forecast unchanged');
  assert.strictEqual(postAdjOpp - baseOpp, 1000, 'Positive adjustment cells must add +1000 to Opportunity KPI');
  assert.strictEqual(postAdjRisk - baseRisk, -600, 'Negative adjustment cells must add -600 to Risk KPI');

  // Also verify Week grain KPI matches Month-aggregated effects for W46..W47
  const weekLines = await chartRepository.getForecastLines({
    timeGrain: 'week',
    from: 'W47 26',
    to: 'W48 26',
    userId: TEST_USER.id,
  });
  const wOppSum = (weekLines.opportunity || []).reduce((s, v) => s + v, 0);
  const wRiskSum = (weekLines.risk || []).reduce((s, v) => s + v, 0);
  assert.ok(wOppSum > 0 && wRiskSum < 0, 'Week grain forecast-lines opp/risk band reflects adjustment');

  // 3. 20% on a forecast group shows +20.0% on every child unit & confirm dialog total = planning table total change after Save
  console.log('3. Testing 20% on Forecast group across levels and Save total invariant...');
  clearUserActivities();
  const fgScope = {
    productLevel: 4 as const,
    nodeIds: [firstFg.nodeId],
    apgs: ['Modern Trade'],
    timeGrain: 'month' as const,
    monthRange: { from: 'Nov 26', to: 'Dec 26' },
  };
  const fgUplift = {
    mode: 'pct' as const,
    sameInAllPeriods: true,
    byPeriod: {},
    byRow: {
      [rowKey(firstFg.nodeId, 'Modern Trade')]: {
        nodeId: firstFg.nodeId,
        apg: 'Modern Trade',
        sameInAllPeriods: true,
        uniformValue: 20,
        byPeriod: { 'Nov 26': 20, 'Dec 26': 20 },
      },
    },
  };
  const preFgTable = await tableRepository.getTable({
    productLevel: 4,
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const preFgTotalTa = preFgTable.rows.reduce(
    (s, r) => s + (r.lines!.totalAssumptions['Nov 26'] ?? 0) + (r.lines!.totalAssumptions['Dec 26'] ?? 0),
    0
  );
  const fgPreview = await activityService.previewActivity({
    scope: fgScope,
    inputLevel: 4,
    uplift: fgUplift,
    overrides: [],
    measure: 'units',
  }, TEST_USER.id);
  const fgUnitRows = fgPreview.rowsByLevel?.[5] || [];
  assert.ok(fgUnitRows.length > 0, 'FG should have child units');
  for (const p of ['Nov 26', 'Dec 26']) {
    for (const ur of fgUnitRows) {
      const m = computeEntryMath({ mode: 'pct', base: ur.baseByPeriod[p] || 0, delta: ur.deltaByPeriod[p] || 0 });
      if ((ur.baseByPeriod[p] || 0) > 0) {
        assert.ok(Math.abs((m.deltaPct ?? 0) - 20) < 1e-6, `Unit ${ur.name} (${p}) must be +20%`);
        assert.strictEqual(m.display.deltaPctText, '+20.0%');
      }
    }
  }
  const confirmDialogTotal = (fgPreview.rowsByLevel?.[4] || []).reduce(
    (s, r) => s + (r.deltaByPeriod['Nov 26'] || 0) + (r.deltaByPeriod['Dec 26'] || 0),
    0
  );
  await activityService.createActivity(TEST_USER, {
    kind: 'activity',
    name: 'FG +20%',
    scope: fgScope,
    inputLevel: 4,
    uplift: fgUplift,
    overrides: [],
    measure: 'units',
    acknowledgeWarnings: true,
  });
  const postFgTable = await tableRepository.getTable({
    productLevel: 4,
    timeGrain: 'month',
    from: 'Nov 26',
    to: 'Dec 26',
    userId: TEST_USER.id,
  });
  const postFgTotalTa = postFgTable.rows.reduce(
    (s, r) => s + (r.lines!.totalAssumptions['Nov 26'] ?? 0) + (r.lines!.totalAssumptions['Dec 26'] ?? 0),
    0
  );
  assert.strictEqual(
    postFgTotalTa - preFgTotalTa,
    Math.round(confirmDialogTotal),
    `Planning table total change (${postFgTotalTa - preFgTotalTa}) must equal rounded confirm dialog total (${Math.round(confirmDialogTotal)})`
  );

  // 7. Persisting leafDeltas + view metadata, versioning on edit, old-item fallback, and quarter->month pro-rata
  console.log('7. Testing leafDeltas persistence, versioning, fallback, and quarter->month pro-rata...');
  const rtScope = {
    productLevel: 3 as const,
    nodeIds: ['br_dove'],
    apgs: ['Modern Trade'],
    timeGrain: 'month' as const,
    monthRange: { from: 'Nov 26', to: 'Dec 26' },
  };
  const rtHeadlineUplift = {
    mode: 'pct' as const,
    sameInAllPeriods: false,
    byPeriod: { 'Nov 26': 15, 'Dec 26': 15 },
    byRow: {},
  };
  const basePreview = await activityService.previewActivity(
    { scope: rtScope, inputLevel: 3, uplift: rtHeadlineUplift, measure: 'units' },
    TEST_USER.id
  );
  const seedItems = basePreview.leafSeed!.items;
  assert.ok(seedItems.length >= 2, 'Expected >= 2 leaf items for br_dove Modern Trade');
  const [it0, it1] = seedItems;
  const v1LeafDeltas = seedItems.map((it, idx) => {
    const novBase = it.baseByMonth['Nov 26'] || 0;
    const decBase = it.baseByMonth['Dec 26'] || 0;
    const novPct = idx === 0 ? 5 : idx === 1 ? 17 : 15;
    const decPct = idx === 0 ? 14 : 15;
    return [
      { fuId: it.fuId, apg: it.apg, period: 'Nov 26', grain: 'month', deltaUnits: novBase * (novPct / 100) },
      { fuId: it.fuId, apg: it.apg, period: 'Dec 26', grain: 'month', deltaUnits: decBase * (decPct / 100) },
    ];
  }).flat();

  const savedV1 = await activityService.createActivity(TEST_USER, {
    kind: 'adjustment',
    name: 'RO Headline 15% Custom',
    scope: rtScope,
    inputLevel: 5,
    viewTimeGrain: 'month',
    viewProductLevel: 5,
    uplift: rtHeadlineUplift,
    leafDeltas: v1LeafDeltas,
    likelihood: 60,
    measure: 'units',
    acknowledgeWarnings: true,
  });
  assert.strictEqual(savedV1.viewTimeGrain, 'month');
  assert.strictEqual(savedV1.viewProductLevel, 5);
  assert.strictEqual(savedV1.likelihood, 60);
  assert.ok(Array.isArray(savedV1.leafDeltas) && savedV1.leafDeltas.length === v1LeafDeltas.length, 'leafDeltas must be persisted on Activity');

  // Edit preview with saved leafDeltas restores 5/14/17, NOT headline 15%
  const editPreview = await activityService.previewActivity(
    {
      scope: savedV1.scope,
      inputLevel: savedV1.inputLevel,
      uplift: savedV1.uplift,
      leafDeltas: savedV1.leafDeltas,
      measure: 'units',
      editingActivityId: savedV1.id,
    },
    TEST_USER.id
  );
  const e0 = editPreview.leafSeed!.items.find((x) => x.fuId === it0.fuId && x.apg === it0.apg)!;
  const e1 = editPreview.leafSeed!.items.find((x) => x.fuId === it1.fuId && x.apg === it1.apg)!;
  assert.ok(Math.abs((e0.deltaByMonth['Nov 26'] / e0.baseByMonth['Nov 26']) * 100 - 5) < 1e-6, 'it0 Nov must be 5%');
  assert.ok(Math.abs((e0.deltaByMonth['Dec 26'] / e0.baseByMonth['Dec 26']) * 100 - 14) < 1e-6, 'it0 Dec must be 14%');
  assert.ok(Math.abs((e1.deltaByMonth['Nov 26'] / e1.baseByMonth['Nov 26']) * 100 - 17) < 1e-6, 'it1 Nov must be 17%');

  // Saving an edit creates v2 while keeping v1 snapshot with old leafDeltas intact
  const v2LeafDeltas = v1LeafDeltas.map((d) => ({ ...d, deltaUnits: d.deltaUnits * 2 }));
  const savedV2 = await activityService.updateActivity(savedV1.id, TEST_USER, {
    kind: 'adjustment',
    name: 'RO Headline 15% Custom',
    scope: savedV1.scope,
    inputLevel: 5,
    viewTimeGrain: 'quarter',
    viewProductLevel: 4,
    uplift: { ...rtHeadlineUplift, mode: 'abs' },
    leafDeltas: v2LeafDeltas,
    likelihood: 80,
    measure: 'units',
    acknowledgeWarnings: true,
  });
  assert.strictEqual(savedV2.version, 2);
  assert.strictEqual(savedV2.versions.length, 2);
  assert.strictEqual(savedV2.versions[0].version, 1);
  assert.strictEqual(savedV2.versions[0].likelihood, 60);
  assert.strictEqual(savedV2.versions[0].leafDeltas![0].deltaUnits, v1LeafDeltas[0].deltaUnits);
  assert.strictEqual(savedV2.versions[1].version, 2);
  assert.strictEqual(savedV2.versions[1].viewTimeGrain, 'quarter');
  assert.strictEqual(savedV2.versions[1].viewProductLevel, 4);
  assert.strictEqual(savedV2.versions[1].likelihood, 80);

  // Old item without leafDeltas still rebuilds from headline 15%
  const fallbackPreview = await activityService.previewActivity(
    { scope: rtScope, inputLevel: 3, uplift: rtHeadlineUplift, measure: 'units' },
    TEST_USER.id
  );
  const f0 = fallbackPreview.leafSeed!.items.find((x) => x.fuId === it0.fuId && x.apg === it0.apg)!;
  assert.ok(Math.abs((f0.deltaByMonth['Nov 26'] / f0.baseByMonth['Nov 26']) * 100 - 15) < 1e-6, 'Legacy item without leafDeltas must rebuild from headline 15%');

  // Quarter-grain leafDeltas expands pro-rata across non-actualized months
  const qScope = {
    productLevel: 3 as const,
    nodeIds: ['br_dove'],
    apgs: ['Modern Trade'],
    timeGrain: 'quarter' as const,
    monthRange: { from: 'Q1 27', to: 'Q1 27' },
  };
  const qPreview = await activityService.previewActivity(
    {
      scope: qScope,
      inputLevel: 5,
      uplift: { mode: 'abs', sameInAllPeriods: true, byPeriod: {} },
      leafDeltas: [{ fuId: it0.fuId, apg: it0.apg, period: 'Q1 27', grain: 'quarter', deltaUnits: 300 }],
      measure: 'units',
    },
    TEST_USER.id
  );
  const qItem = qPreview.leafSeed!.items.find((x) => x.fuId === it0.fuId && x.apg === it0.apg)!;
  const editableQMonths = qPreview.leafSeed!.months.filter((m) => !qPreview.leafSeed!.isActualByMonth[m]);
  const qBaseSum = editableQMonths.reduce((s, m) => s + (qItem.baseByMonth[m] || 0), 0);
  const qDeltaSum = editableQMonths.reduce((s, m) => s + (qItem.deltaByMonth[m] || 0), 0);
  assert.ok(Math.abs(qDeltaSum - 300) < 1e-6, 'Quarter delta must sum to 300 across editable months');
  for (const m of editableQMonths) {
    const expected = qBaseSum > 0 ? 300 * ((qItem.baseByMonth[m] || 0) / qBaseSum) : 300 / editableQMonths.length;
    assert.ok(Math.abs((qItem.deltaByMonth[m] || 0) - expected) < 1e-6, `Month ${m} must receive quarter delta pro-rata`);
  }

  clearUserActivities();

  // 8. Save one adjustment and one assumption, then verify both appear in listActivities with type, likelihood, and status
  console.log('8. Testing save -> listActivities round-trip for adjustment and assumption (R/O)...');
  const savedAdjustmentItem = await activityService.createActivity(TEST_USER, {
    kind: 'activity',
    name: 'Test Adjustment Item',
    driverIds: ['promotion_discount'],
    scope: rtScope,
    inputLevel: 3,
    viewTimeGrain: 'month',
    viewProductLevel: 3,
    uplift: { mode: 'pct', sameInAllPeriods: false, byPeriod: { 'Nov 26': 12, 'Dec 26': 12 }, byRow: {} },
    leafDeltas: [{ fuId: it0.fuId, apg: it0.apg, period: 'Nov 26', grain: 'month', deltaUnits: 500 }],
    roType: 'opportunity',
    likelihood: 85,
    measure: 'units',
    acknowledgeWarnings: true,
  });
  const savedAssumptionItem = await activityService.createActivity(TEST_USER, {
    kind: 'adjustment',
    name: 'Test Assumption R/O Item',
    driverIds: ['competitor_activity'],
    scope: rtScope,
    inputLevel: 3,
    viewTimeGrain: 'month',
    viewProductLevel: 3,
    uplift: { mode: 'pct', sameInAllPeriods: false, byPeriod: { 'Nov 26': -8, 'Dec 26': -8 }, byRow: {} },
    leafDeltas: [{ fuId: it0.fuId, apg: it0.apg, period: 'Nov 26', grain: 'month', deltaUnits: -300 }],
    roType: 'risk',
    likelihood: 45,
    measure: 'units',
    acknowledgeWarnings: true,
  });

  const listed = await activityService.listActivities(TEST_USER.id);
  const foundAdj = listed.find((a) => a.id === savedAdjustmentItem.id);
  const foundAssump = listed.find((a) => a.id === savedAssumptionItem.id);
  assert.ok(foundAdj, 'Saved adjustment must appear in listActivities');
  assert.strictEqual(foundAdj!.kind, 'activity');
  assert.strictEqual(foundAdj!.roType, 'opportunity');
  assert.strictEqual(foundAdj!.likelihood, 85);
  assert.strictEqual(foundAdj!.status, 'saved');
  assert.strictEqual(foundAdj!.enabled, true);

  assert.ok(foundAssump, 'Saved assumption (R/O) must appear in listActivities');
  assert.strictEqual(foundAssump!.kind, 'adjustment');
  assert.strictEqual(foundAssump!.roType, 'risk');
  assert.strictEqual(foundAssump!.likelihood, 45);
  assert.strictEqual(foundAssump!.status, 'saved');
  assert.strictEqual(foundAssump!.enabled, true);

  clearUserActivities();
  console.log('✓ All activity & adjustment disaggregation, reconciliation, grain, bridge, and overlap tests passed!');
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
