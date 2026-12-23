import assert from 'node:assert';
import { chartRepository } from './chartRepository';

async function testTreemapHierarchy() {
  console.log('Testing Treemap hierarchy grouping and Rexona/Closeup bug...');

  // Test Level 3 (Brand tiles grouped by S&OP parent)
  const resL3 = await chartRepository.getTreemap({ productLevel: 3 });
  assert.strictEqual(resL3.level, 'brand');
  assert.ok(resL3.data.length > 0, 'Should have parent groups');

  const skinCleansing = resL3.data.find(p => p.name === 'Skin Cleansing');
  assert.ok(skinCleansing, 'Skin Cleansing parent group should exist');
  const scChildren = skinCleansing.children?.map(c => c.name) || [];
  assert.ok(scChildren.includes('Lux'), 'Lux should be under Skin Cleansing');
  assert.ok(scChildren.includes('Lifebuoy'), 'Lifebuoy should be under Skin Cleansing');
  assert.ok(!scChildren.includes('Rexona'), 'Rexona must NOT be under Skin Cleansing');
  assert.ok(!scChildren.includes('Closeup'), 'Closeup must NOT be under Skin Cleansing');

  const deodorants = resL3.data.find(p => p.name === 'Deodorants');
  assert.ok(deodorants, 'Deodorants parent group should exist');
  const deoChildren = deodorants.children?.map(c => c.name) || [];
  assert.ok(deoChildren.includes('Rexona'), 'Rexona must sit under its true parent Deodorants');

  const oralCare = resL3.data.find(p => p.name === 'Oral Care');
  assert.ok(oralCare, 'Oral Care parent group should exist');
  const ocChildren = oralCare.children?.map(c => c.name) || [];
  assert.ok(ocChildren.includes('Closeup'), 'Closeup must sit under its true parent Oral Care');

  // Verify that EVERY tile sits under its true parent from the hierarchy
  for (const parent of resL3.data) {
    for (const child of parent.children || []) {
      assert.strictEqual(
        child.parentId,
        parent.id,
        `Tile ${child.name} (parentId: ${child.parentId}) must sit under parent ${parent.name} (id: ${parent.id})`
      );
    }
  }

  // Test Level 1 (flat with no band)
  const resL1 = await chartRepository.getTreemap({ productLevel: 1 });
  assert.ok(resL1.data.length > 0);
  for (const node of resL1.data) {
    assert.strictEqual(node.children, undefined, 'Level 1 must be flat with no children/bands');
  }

  // Cross-check total: tiles total = bar chart total
  for (const lvl of [1, 2, 3, 4, 5] as const) {
    const sb = await chartRepository.getStackedBar({ productLevel: lvl });
    const sbTotal = sb.items.reduce((s, it) => s + it.total, 0);
    const tm = await chartRepository.getTreemap({ productLevel: lvl });
    let tmTotal = 0;
    if (lvl === 1) {
      tmTotal = tm.data.reduce((s, d) => s + (d.value || 0), 0);
    } else {
      tmTotal = tm.data.reduce((s, p) => s + (p.children || []).reduce((cs, c) => cs + (c.value || 0), 0), 0);
    }
    assert.strictEqual(
      tmTotal,
      sbTotal,
      `Level ${lvl}: Treemap tiles total (${tmTotal}) must equal bar chart total (${sbTotal})`
    );
  }

  console.log('✓ All Treemap hierarchy and grouping tests passed successfully!');
}

async function testDraftForecastLines() {
  console.log('Testing ForecastLines draft overlays (activity & adjustment) across grains...');
  const masterData = (await import('../data/masterData.json')).default as { items: Array<{ fuId: string; apg: string }> };
  const leaf = masterData.items[0];
  for (const grain of ['year', 'half', 'quarter', 'month', 'week'] as const) {
    const base = await chartRepository.getForecastLines({ productLevel: 3, timeGrain: grain });
    assert.ok(base.x.length > 0, `${grain}: should have periods`);
    const sampleIdx = Math.min(base.x.length - 1, Math.max(0, base.currentPeriodIndex ?? 0));
    const samplePeriod = base.x[sampleIdx];

    // 1. Apply to forecast (activity): adds separate 'withDraft' ("With adjustment") line, original 'af' unchanged
    const actRes = await chartRepository.getForecastLines({
      productLevel: 3,
      timeGrain: grain,
      activityOverlay: [{ fuId: leaf.fuId, apg: leaf.apg, period: samplePeriod, grain, deltaUnits: 5000 }],
      overlayKind: 'activity',
    });
    const baseAf = base.series.find(s => s.id === 'af');
    const actAf = actRes.series.find(s => s.id === 'af');
    const withDraft = actRes.series.find(s => s.id === 'withDraft');
    assert.deepStrictEqual(actAf?.values, baseAf?.values, `${grain}: original af line must stay unchanged`);
    assert.ok(withDraft, `${grain}: activity draft must emit withDraft series`);
    assert.strictEqual(withDraft.label, 'With adjustment');
    assert.deepStrictEqual(actRes.opportunity, base.opportunity, `${grain}: activity draft must not alter opp band`);
    assert.deepStrictEqual(actRes.risk, base.risk, `${grain}: activity draft must not alter risk band`);

    // 2. Keep as risk/opportunity (adjustment): keeps original opp/risk band, emits separate draftOpportunity & draftRisk
    const adjRes = await chartRepository.getForecastLines({
      productLevel: 3,
      timeGrain: grain,
      activityOverlay: [
        { fuId: leaf.fuId, apg: leaf.apg, period: samplePeriod, grain, deltaUnits: 4000 },
        { fuId: leaf.fuId, apg: leaf.apg, period: samplePeriod, grain, deltaUnits: -3000 },
      ],
      overlayKind: 'adjustment',
    });
    assert.deepStrictEqual(adjRes.opportunity, base.opportunity, `${grain}: original opp band must stay unchanged`);
    assert.deepStrictEqual(adjRes.risk, base.risk, `${grain}: original risk band must stay unchanged`);
    assert.ok(adjRes.draftOpportunity?.some(v => v > 0), `${grain}: adjustment draft must emit positive draftOpportunity`);
    assert.ok(adjRes.draftRisk?.some(v => v < 0), `${grain}: adjustment draft must emit negative draftRisk`);
    assert.ok(!adjRes.series.find(s => s.id === 'withDraft'), `${grain}: adjustment draft must not emit withDraft line`);
  }
  console.log('✓ All ForecastLines draft overlay tests passed!');
}

Promise.all([testTreemapHierarchy(), testDraftForecastLines()]).catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
