#!/usr/bin/env node
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5001';
const FAIL_DIR = path.resolve(process.cwd(), 'test-results/chart-check-failures');

const PERIOD_RANGES = {
  year: {
    shortest: ['FY2026', 'FY2026', 1],
    '12': ['FY2026', 'FY2026', 1],
    '20': ['FY2025', 'FY2026', 2],
    '36': ['FY2025', 'FY2027', 3],
  },
  half: {
    shortest: ['H1 2026', 'H1 2026', 1],
    '12': ['H1 2026', 'H2 2026', 2],
    '20': ['H1 2025', 'H2 2026', 4],
    '36': ['H1 2025', 'H2 2027', 6],
  },
  quarter: {
    shortest: ['Q1 2026', 'Q1 2026', 1],
    '12': ['Q1 2026', 'Q4 2026', 4],
    '20': ['Q1 2025', 'Q3 2026', 7],
    '36': ['Q1 2025', 'Q4 2027', 12],
  },
  month: {
    shortest: ['Jan 2026', 'Mar 2026', 3],
    '12': ['Jan 2026', 'Dec 2026', 12],
    '20': ['Jan 2025', 'Aug 2026', 20],
    '36': ['Jan 2025', 'Dec 2027', 36],
  },
  week: {
    shortest: ['W01 2026', 'W04 2026', 4],
    '12': ['W01 2026', 'W52 2026', 52],
    '20': ['W01 2025', 'W34 2026', 86],
    '36': ['W01 2025', 'W52 2027', 156],
  },
};

async function isUp(url) {
  try {
    const res = await fetch(url);
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

async function waitForUrl(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isUp(url)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function buildPairwiseCases() {
  const grains = ['year', 'half', 'quarter', 'month', 'week'];
  const ranges = ['shortest', '12', '20', '36'];
  const levels = [1, 2, 3];
  const charts = ['trend', 'buildup', 'byLevel', 'bridge', 'productMix'];
  const fullscreens = [false, true];
  const compares = [false, true];
  const widths = [1920, 1440, 1366, 1280, 1024, 768, 390];

  const cases = [];
  const seenPairs = new Set();

  const dims = [grains, ranges, levels, charts, fullscreens, compares, widths];
  const addCase = (tuple) => {
    const [g, r, l, c, fs, cmp, w] = tuple;
    // Buildup is disabled in Compare mode in Summary
    const effCmp = c === 'buildup' ? false : cmp;
    const key = `${g}|${r}|${l}|${c}|${fs}|${effCmp}|${w}`;
    if (cases.some((x) => x.key === key)) return;
    for (let i = 0; i < 7; i++) {
      for (let j = i + 1; j < 7; j++) {
        const vals = [g, r, l, c, fs, effCmp, w];
        seenPairs.add(`${i}:${vals[i]}-${j}:${vals[j]}`);
      }
    }
    cases.push({ key, grain: g, range: r, level: l, chart: c, fullscreen: fs, compare: effCmp, width: w });
  };

  // Explicit default Summary view checks at 1366 and 1440
  addCase(['month', '12', 3, 'trend', false, false, 1440]);
  addCase(['month', '12', 3, 'buildup', false, false, 1440]);
  addCase(['month', '12', 3, 'trend', false, false, 1366]);
  addCase(['month', '12', 3, 'buildup', false, false, 1366]);

  // Worst case: Week x 36 months x Forecast unit x 390px
  addCase(['week', '36', 3, 'trend', false, false, 390]);
  addCase(['week', '36', 3, 'buildup', false, false, 390]);
  addCase(['week', '36', 3, 'byLevel', false, false, 390]);

  // Greedy pairwise coverage up to ~75 runs
  const allCombos = [];
  for (const g of grains) {
    for (const r of ranges) {
      for (const l of levels) {
        for (const c of charts) {
          for (const fs of fullscreens) {
            for (const cmp of compares) {
              for (const w of widths) {
                if (c === 'buildup' && cmp) continue;
                allCombos.push([g, r, l, c, fs, cmp, w]);
              }
            }
          }
        }
      }
    }
  }

  while (cases.length < 75) {
    let best = null;
    let bestGain = 0;
    for (const tuple of allCombos) {
      let gain = 0;
      for (let i = 0; i < 7; i++) {
        for (let j = i + 1; j < 7; j++) {
          if (!seenPairs.has(`${i}:${tuple[i]}-${j}:${tuple[j]}`)) gain++;
        }
      }
      if (gain > bestGain) {
        bestGain = gain;
        best = tuple;
      }
    }
    if (!best || bestGain === 0) break;
    addCase(best);
  }

  return cases;
}

async function applyStateAndNavigate(page, authPayload, { route, grain, range, level, compare }) {
  const [from, to] = PERIOD_RANGES[grain][range];
  await page.evaluate(
    ({ authPayload, grain, range, from, to, level, compare }) => {
      localStorage.setItem('auth-storage', JSON.stringify(authPayload));
      localStorage.setItem(
        'view-store-v4',
        JSON.stringify({
          state: {
            productLevel: level,
            scope: [],
            customerView: 'apg',
            measure: 'units',
            timeGrain: grain,
            apg: [],
            drillHistory: [],
            compare: compare ? { on: true, b: 'Prior Cycle' } : { on: false, b: '' },
          },
          version: 4,
        })
      );
      localStorage.setItem(
        'filter-store-v2',
        JSON.stringify({
          state: {
            appliedFilters: {
              timeRange: range === 'shortest' ? 'custom' : `${range}m`,
              startDate: from,
              endDate: to,
              productLevels: [],
              customers: [],
              channels: [],
            },
            draftFilters: {
              timeRange: range === 'shortest' ? 'custom' : `${range}m`,
              startDate: from,
              endDate: to,
              productLevels: [],
              customers: [],
              channels: [],
            },
          },
          version: 2,
        })
      );
    },
    { authPayload, grain, range, from, to, level, compare }
  );

  await page.goto(`${FRONTEND_URL}${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
}

async function inspectVisibleCharts(page, { expectedTimeCount, chartFilter }) {
  return page.evaluate(
    ({ expectedTimeCount, chartFilter }) => {
      const issues = [];
      const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      if (docOverflow) {
        issues.push(
          `Horizontal page scroll: scrollWidth=${document.documentElement.scrollWidth} > clientWidth=${document.documentElement.clientWidth}`
        );
      }

      const chartMap = {
        trend: 'chart-line',
        buildup: 'chart-stacked',
        byLevel: 'chart-stacked',
        bridge: 'chart-waterfall',
        productMix: 'chart-treemap',
      };
      const targetChartId = chartFilter ? chartMap[chartFilter] : null;
      const containers = Array.from(document.querySelectorAll('[data-export-chart]'));

      for (const container of containers) {
        const chartId = container.getAttribute('data-export-chart');
        if (targetChartId && chartId !== targetChartId) continue;
        const cardRect = container.getBoundingClientRect();
        if (cardRect.width === 0 || cardRect.height === 0) continue;

        // Check legend clipping (CompactLegendRow or fullscreen chips)
        const legendRow = container.querySelector('.h-6.shrink-0');
        if (legendRow) {
          const style = window.getComputedStyle(legendRow);
          if (style.overflowX === 'hidden' && legendRow.scrollWidth > legendRow.clientWidth + 2) {
            issues.push(`${chartId}: legend row clipped (${legendRow.scrollWidth} > ${legendRow.clientWidth})`);
          }
          const plusBtn = legendRow.querySelector('button');
          if (plusBtn) {
            const btnRect = plusBtn.getBoundingClientRect();
            if (btnRect.width > 0 && btnRect.right > cardRect.right + 2) {
              issues.push(`${chartId}: "+N" legend button clipped on right`);
            }
          }
        }

        if (chartId === 'chart-treemap') continue;

        const isEcharts = chartId === 'chart-forecast-health';
        const svg = isEcharts
          ? container.querySelector('svg')
          : container.querySelector('svg.recharts-surface');
        if (!svg) {
          issues.push(`${chartId}: missing ${isEcharts ? 'svg' : 'svg.recharts-surface'}`);
          continue;
        }
        const svgRect = svg.getBoundingClientRect();
        const scrollParent = svg.closest('.overflow-x-auto');
        const isScrollable = scrollParent && scrollParent.scrollWidth > scrollParent.clientWidth + 2;

        if (isScrollable && scrollParent.scrollLeft !== 0) {
          issues.push(`${chartId}: horizontal scroll does not start at first period (scrollLeft=${scrollParent.scrollLeft})`);
        }

        const tickTexts = isEcharts
          ? Array.from(svg.querySelectorAll('text')).filter((t) => {
              const r = t.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.top >= svgRect.bottom - 32;
            })
          : (() => {
              const xAxis = svg.querySelector('.recharts-xAxis');
              return xAxis ? Array.from(xAxis.querySelectorAll('.recharts-cartesian-axis-tick text')) : null;
            })();
        if (!tickTexts) continue;

        if (tickTexts.length === 0) {
          issues.push(`${chartId}: 0 X-axis labels rendered`);
          continue;
        }

        if ((isEcharts || chartId === 'chart-line' || (chartId === 'chart-stacked' && chartFilter === 'buildup')) && expectedTimeCount) {
          if (tickTexts.length !== expectedTimeCount) {
            issues.push(`${chartId}: expected ${expectedTimeCount} period labels, rendered ${tickTexts.length}`);
          }
        }

        const rects = [];
        for (const t of tickTexts) {
          const txt = (t.textContent || '').trim();
          if (!txt) {
            issues.push(`${chartId}: empty X-axis tick text`);
            continue;
          }
          const r = t.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;

          // Check vertical clipping by card
          if (r.bottom > cardRect.bottom + 3 || r.top < cardRect.top - 2) {
            issues.push(`${chartId}: label "${txt}" vertically clipped by card`);
          }
          // Check horizontal clipping if not inside a horizontal scroll container
          if (!isScrollable) {
            if (r.left < cardRect.left - 4 || r.right > cardRect.right + 4) {
              issues.push(`${chartId}: label "${txt}" horizontally clipped by card`);
            }
          } else {
            if (r.left < svgRect.left - 4 || r.right > svgRect.right + 4) {
              issues.push(`${chartId}: label "${txt}" clipped outside SVG`);
            }
          }
          rects.push({ txt, r });
        }

        for (let i = 0; i < rects.length - 1; i++) {
          const a = rects[i].r;
          const b = rects[i + 1].r;
          const overlapX = a.right > b.left + 1 && b.right > a.left + 1;
          const overlapY = a.bottom > b.top + 1 && b.bottom > a.top + 1;
          if (overlapX && overlapY) {
            issues.push(`${chartId}: label "${rects[i].txt}" overlaps "${rects[i + 1].txt}"`);
          }
        }
      }

      return issues;
    },
    { expectedTimeCount, chartFilter }
  );
}

async function main() {
  fs.mkdirSync(FAIL_DIR, { recursive: true });
  for (const f of fs.readdirSync(FAIL_DIR)) {
    fs.unlinkSync(path.join(FAIL_DIR, f));
  }

  const children = [];
  const cleanup = () => {
    for (const c of children) {
      try { c.kill('SIGTERM'); } catch {}
    }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(1); });

  if (!(await isUp(`${BACKEND_URL}/api/health`))) {
    console.log('Starting backend...');
    const be = spawn('npm', ['run', 'dev:backend'], { stdio: ['ignore', 'pipe', 'pipe'] });
    be.stderr.on('data', (d) => process.stderr.write(`[be] ${d}`));
    children.push(be);
    await waitForUrl(`${BACKEND_URL}/api/health`);
  }
  if (!(await isUp(FRONTEND_URL))) {
    console.log('Starting frontend...');
    const fe = spawn('npm', ['run', 'dev:frontend'], { stdio: ['ignore', 'pipe', 'pipe'] });
    fe.stderr.on('data', (d) => process.stderr.write(`[fe] ${d}`));
    children.push(fe);
    await waitForUrl(FRONTEND_URL, 45000);
  }

  // Login to get real seeded demo auth payload
  const loginRes = await fetch(`${BACKEND_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'demand_planner' }),
  });
  const loginJson = await loginRes.json();
  if (!loginRes.ok || !loginJson.token) {
    throw new Error(`Demo login failed: ${JSON.stringify(loginJson)}`);
  }
  const authPayload = {
    state: {
      user: loginJson.user,
      token: loginJson.token,
      layout: loginJson.layout,
      isAuthenticated: true,
    },
    version: 0,
  };

  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath: fs.existsSync(chromePath) ? chromePath : undefined,
    headless: true,
  });

  const cases = buildPairwiseCases();
  console.log(`Running ${cases.length} pairwise chart checks + Leadership checks...`);

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(FRONTEND_URL, { waitUntil: 'domcontentloaded' });

  let failures = 0;

  for (let idx = 0; idx < cases.length; idx++) {
    const c = cases[idx];
    await page.setViewportSize({ width: c.width, height: 900 });
    await applyStateAndNavigate(page, authPayload, { route: '/', ...c });

    // Switch top-right bar chart between Build-up and By level & APG
    if (c.chart === 'byLevel' && !c.compare) {
      const btn = page.getByRole('button', { name: /By .* & APG|By level/i }).first();
      if (await btn.count()) {
        await btn.click();
        await page.waitForTimeout(300);
      }
    } else if (c.chart === 'buildup') {
      const btn = page.getByRole('button', { name: /Build-up/i }).first();
      if (await btn.count()) {
        await btn.click();
        await page.waitForTimeout(300);
      }
    }

    // Toggle fullscreen if requested
    if (c.fullscreen) {
      const chartIdMap = {
        trend: 'chart-line',
        buildup: 'chart-stacked',
        byLevel: 'chart-stacked',
        bridge: 'chart-waterfall',
        productMix: 'chart-treemap',
      };
      const targetId = chartIdMap[c.chart];
      const fsBtn = page
        .locator(`[data-export-chart="${targetId}"]`)
        .locator('..')
        .getByRole('button', { name: /Expand|Fullscreen/i })
        .first();
      if (await fsBtn.count()) {
        await fsBtn.click();
        await page.waitForTimeout(350);
      }
    }

    const expectedTimeCount = PERIOD_RANGES[c.grain][c.range][2];
    const issues = await inspectVisibleCharts(page, {
      expectedTimeCount,
      chartFilter: c.chart,
    });

    if (issues.length > 0) {
      failures++;
      const shotPath = path.join(FAIL_DIR, `fail-${idx + 1}-${c.key.replace(/[^a-z0-9]/gi, '_')}.png`);
      await page.screenshot({ path: shotPath, fullPage: true });
      console.error(`FAIL [${idx + 1}/${cases.length}] ${c.key}:\n  - ${issues.join('\n  - ')}\n  Screenshot: ${shotPath}`);
    }
  }

  // Also check Leadership view
  for (const w of [1440, 1366, 768, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    await applyStateAndNavigate(page, authPayload, {
      route: '/leadership',
      grain: 'month',
      range: '12',
      level: 3,
      compare: false,
    });
    const issues = await inspectVisibleCharts(page, { expectedTimeCount: 12, chartFilter: null });
    if (issues.length > 0) {
      failures++;
      const shotPath = path.join(FAIL_DIR, `fail-leadership-${w}.png`);
      await page.screenshot({ path: shotPath, fullPage: true });
      console.error(`FAIL [Leadership @ ${w}px]:\n  - ${issues.join('\n  - ')}\n  Screenshot: ${shotPath}`);
    }
  }

  await browser.close();
  cleanup();

  if (failures > 0) {
    console.error(`\n${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log(`\n✓ All ${cases.length} pairwise checks + 4 Leadership checks passed!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

