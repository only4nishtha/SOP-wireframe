#!/usr/bin/env node
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5001';
const OUT_DIR = path.resolve(process.cwd(), 'docs/screenshots');
const VIEWPORT = { width: 1440, height: 900 };

async function isUp(url) {
  try {
    const res = await fetch(url);
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

async function waitForUrl(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isUp(url)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function loginRole(role) {
  const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  });
  const json = await res.json();
  if (!res.ok || !json.token) {
    throw new Error(`Demo login failed for role=${role}: ${JSON.stringify(json)}`);
  }
  return {
    token: json.token,
    user: json.user,
    layoutManifest: json.layoutManifest || json.layout,
  };
}

async function injectDeterministicStyles(page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        transition-duration: 0s !important;
        transition-delay: 0s !important;
      }
      [aria-live="polite"].fixed,
      vite-error-overlay {
        display: none !important;
      }
    `,
  });
}

async function waitForSettle(page, { expectCharts = false } = {}) {
  await page.waitForLoadState('networkidle').catch(() => {});
  if (expectCharts) {
    await page.locator('svg.recharts-surface').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  }
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 400)))
      )
  );
  await injectDeterministicStyles(page);
}

async function setAuthAndResetState(page, authPayload, route) {
  await page.evaluate((payload) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('sop_store_version', '3');
    if (payload) {
      localStorage.setItem('sop_token', payload.token);
      localStorage.setItem('sop_user', JSON.stringify(payload.user));
      localStorage.setItem('sop_layout', JSON.stringify(payload.layoutManifest));
    }
  }, authPayload);
  await page.goto(`${FRONTEND_URL}${route}`, { waitUntil: 'domcontentloaded' });
}

async function saveShot(page, name, results) {
  const filePath = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: filePath, type: 'png', animations: 'disabled' });
  const stat = fs.statSync(filePath);
  if (stat.size < 5000) {
    throw new Error(`Screenshot ${name}.png looks blank/too small (${stat.size} bytes)`);
  }
  results.captured.push({ name, bytes: stat.size });
  console.log(`  ✓ ${name}.png (${Math.round(stat.size / 1024)} KB)`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const children = [];
  const cleanup = () => {
    for (const c of children) {
      try {
        c.kill('SIGTERM');
      } catch {}
    }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => {
    cleanup();
    process.exit(1);
  });

  const demoEnv = { ...process.env, DEMO_MODE: 'true', VITE_DEMO_MODE: 'true' };

  if (!(await isUp(`${BACKEND_URL}/api/health`))) {
    console.log('Starting backend in demo mode...');
    const be = spawn('npm', ['run', 'dev:backend'], { stdio: ['ignore', 'pipe', 'pipe'], env: demoEnv });
    be.stderr.on('data', (d) => process.stderr.write(`[be] ${d}`));
    children.push(be);
    await waitForUrl(`${BACKEND_URL}/api/health`);
  }
  if (!(await isUp(FRONTEND_URL))) {
    console.log('Starting frontend in demo mode...');
    const fe = spawn('npm', ['run', 'dev:frontend'], { stdio: ['ignore', 'pipe', 'pipe'], env: demoEnv });
    fe.stderr.on('data', (d) => process.stderr.write(`[fe] ${d}`));
    children.push(fe);
    await waitForUrl(FRONTEND_URL);
  }

  const plannerAuth = await loginRole('demand_planner');
  const leadershipAuth = await loginRole('leadership');

  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath: fs.existsSync(chromePath) ? chromePath : undefined,
    headless: true,
  });

  const context = await browser.newContext({
    viewport: VIEWPORT,
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);

  const results = { captured: [], skipped: [] };

  const runShot = async (name, fn) => {
    try {
      await fn();
      await saveShot(page, name, results);
    } catch (err) {
      console.warn(`  ⚠ Skipped ${name}: ${err.message}`);
      results.skipped.push({ name, reason: err.message });
    }
  };

  console.log(`\nCapturing documentation screenshots to ${OUT_DIR}...\n`);

  // 1. login
  await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'domcontentloaded' });
  await runShot('login', async () => {
    await setAuthAndResetState(page, null, '/login');
    await page.getByRole('button').first().waitFor({ state: 'visible', timeout: 8000 });
    await waitForSettle(page);
  });

  // 2. summary-default
  await runShot('summary-default', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
  });

  // 3. summary-fullscreen-table
  await runShot('summary-fullscreen-table', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
    const fsBtn = page
      .locator('[data-export-chart="chart-stacked"]')
      .locator('..')
      .getByRole('button', { name: /Expand|Fullscreen/i })
      .first();
    await fsBtn.click();
    await page.waitForTimeout(250);
    const tableBtn = page.getByRole('button', { name: /Table view|Show table|Table/i }).first();
    if (await tableBtn.count()) {
      await tableBtn.click();
    }
    await waitForSettle(page, { expectCharts: true });
  });

  // 4. compare-mode
  await runShot('compare-mode', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
    await page.getByRole('button', { name: /Compare/i }).first().click();
    await page.getByRole('button', { name: /Prior Cycle/i }).first().click();
    await waitForSettle(page, { expectCharts: true });
  });

  // 5. filter-drawer
  await runShot('filter-drawer', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
    await page.getByRole('button', { name: 'Filters' }).first().click();
    await page.getByRole('button', { name: 'Apply filters' }).waitFor({ state: 'visible', timeout: 5000 });
    await waitForSettle(page);
  });

  // 6. scenarios-drawer
  await runShot('scenarios-drawer', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
    await page.getByRole('button', { name: 'Scenarios' }).first().click();
    await page.waitForTimeout(300);
    await waitForSettle(page);
  });

  // 7. create-activity-scope & 8. create-activity-edit
  await runShot('create-activity-scope', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
    await page.getByRole('button', { name: 'Create activity' }).first().click();
    const input = page.locator('form input[type="text"]').first();
    await input.waitFor({ state: 'visible', timeout: 5000 });
    await input.fill('Q3 Promotional Push');
    await page.locator('form button[type="submit"]').click();
    await page.getByRole('button', { name: 'Confirm scope' }).waitFor({ state: 'visible', timeout: 5000 });
    await waitForSettle(page, { expectCharts: true });
  });

  await runShot('create-activity-edit', async () => {
    const confirmBtn = page.getByRole('button', { name: 'Confirm scope' });
    if (!(await confirmBtn.count())) {
      throw new Error('Scope banner not active');
    }
    await confirmBtn.click();
    await page.locator('table').first().waitFor({ state: 'visible', timeout: 8000 });
    await waitForSettle(page, { expectCharts: true });
  });

  // 9. data-review-pipeline
  await runShot('data-review-pipeline', async () => {
    await setAuthAndResetState(page, plannerAuth, '/data-review#pipeline');
    await page.locator('#pipeline').waitFor({ state: 'visible', timeout: 8000 });
    await waitForSettle(page);
  });

  // 10. data-review-validation
  await runShot('data-review-validation', async () => {
    await setAuthAndResetState(page, plannerAuth, '/data-review#validation');
    const el = page.locator('#validation');
    await el.waitFor({ state: 'visible', timeout: 8000 });
    await el.scrollIntoViewIfNeeded();
    await waitForSettle(page);
  });

  // 11. data-review-signoff
  await runShot('data-review-signoff', async () => {
    await setAuthAndResetState(page, plannerAuth, '/data-review#signoff');
    const el = page.locator('#signoff');
    await el.waitFor({ state: 'visible', timeout: 8000 });
    await el.scrollIntoViewIfNeeded();
    await waitForSettle(page);
  });

  // 12. leadership-table
  await runShot('leadership-table', async () => {
    await setAuthAndResetState(page, leadershipAuth, '/leadership');
    await page.locator('table').first().waitFor({ state: 'visible', timeout: 8000 });
    await waitForSettle(page);
  });

  // 13. leadership-graph
  await runShot('leadership-graph', async () => {
    await setAuthAndResetState(page, leadershipAuth, '/leadership');
    await page.getByRole('button', { name: /Graph/i }).first().click();
    await waitForSettle(page, { expectCharts: true });
  });

  // 14. comments-drawer
  await runShot('comments-drawer', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
    await page.getByRole('button', { name: /Comments/i }).first().click();
    await page.waitForTimeout(300);
    await waitForSettle(page);
  });

  // 15. export-dialog
  await runShot('export-dialog', async () => {
    await setAuthAndResetState(page, plannerAuth, '/summary');
    await waitForSettle(page, { expectCharts: true });
    await page.getByRole('button', { name: /Export report/i }).first().click();
    await page.waitForTimeout(300);
    await waitForSettle(page);
  });

  await browser.close();
  cleanup();

  console.log(`\nDone: ${results.captured.length} captured, ${results.skipped.length} skipped.`);
  if (results.skipped.length > 0) {
    console.log('Skipped:', results.skipped);
  }
  if (results.captured.length < 12) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

