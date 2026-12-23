import assert from 'node:assert';
import { activityService } from './activityService';
import { activityRepository } from '../repositories/activityRepository';
import { chartRepository } from '../repositories/chartRepository';
import { kpiRepository } from '../repositories/kpiRepository';
import { tableRepository } from '../repositories/tableRepository';
import { SHARE_HISTORY_MONTHS, rowKey } from '../shared/activityDisaggregation';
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
  const baseOpp = baseKpis.find((k) => k.key === 'opportunity')!.value!;
  const baseRisk = baseKpis.find((k) => k.key === 'risk')!.value!;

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
    monthRange: { from: 'W46 26', to: 'W47 26' },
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
        byPeriod: { 'W46 26': 500, 'W47 26': 500 },
      },
      [rowKey('br_dove', 'General Trade')]: {
        nodeId: 'br_dove',
        apg: 'General Trade',
        sameInAllPeriods: true,
        uniformValue: -300, // -300/wk -> -600 Risk
        byPeriod: { 'W46 26': -300, 'W47 26': -300 },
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
  const postAdjOpp = postAdjKpis.find((k) => k.key === 'opportunity')!.value!;
  const postAdjRisk = postAdjKpis.find((k) => k.key === 'risk')!.value!;

  assert.strictEqual(postAdjTotalForecast, postActTotalForecast, 'Adjustment must leave forecast unchanged');
  assert.strictEqual(postAdjOpp - baseOpp, 1000, 'Positive adjustment cells must add +1000 to Opportunity KPI');
  assert.strictEqual(postAdjRisk - baseRisk, -600, 'Negative adjustment cells must add -600 to Risk KPI');

  // Also verify Week grain KPI matches Month-aggregated effects for W46..W47
  const weekLines = await chartRepository.getForecastLines({
    timeGrain: 'week',
    from: 'W46 26',
    to: 'W47 26',
    userId: TEST_USER.id,
  });
  const wOppSum = (weekLines.opportunity || []).reduce((s, v) => s + v, 0);
  const wRiskSum = (weekLines.risk || []).reduce((s, v) => s + v, 0);
  assert.ok(wOppSum > 0 && wRiskSum < 0, 'Week grain forecast-lines opp/risk band reflects adjustment');

  clearUserActivities();
  console.log('✓ All activity & adjustment disaggregation, reconciliation, grain, bridge, and overlap tests passed!');
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
