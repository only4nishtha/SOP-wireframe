#!/usr/bin/env node
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5001';
const SHOTS_MANIFEST_PATH = path.resolve(process.cwd(), 'docs/shots.json');
const OUT_DIR = path.resolve(process.cwd(), 'docs/screenshots');
const VIDEOS_DIR = path.resolve(process.cwd(), 'docs/videos');
const VIDEOS_TMP_DIR = path.resolve(process.cwd(), 'docs/videos/.tmp');
const VIEWPORT = { width: 1440, height: 900 };
const MIN_PNG_BYTES = 5000;

function hasBinary(name) {
  try {
    execFileSync('which', [name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const HAS_FFMPEG = hasBinary('ffmpeg');
const HAS_OPTIPNG = hasBinary('optipng');
const HAS_PNGQUANT = hasBinary('pngquant');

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

async function resetBackendDemoState() {
  const res = await fetch(`${BACKEND_URL}/api/demo/reset`, { method: 'POST' });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Demo reset failed (${res.status}): ${body}`);
  }
}

async function completeDemoSignoff() {
  const res = await fetch(`${BACKEND_URL}/api/demo/complete-signoff`, { method: 'POST' });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Demo complete-signoff failed (${res.status}): ${body}`);
  }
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
      vite-error-overlay,
      [data-sonner-toaster],
      .Toastify {
        display: none !important;
      }
    `,
  });
}

async function waitForCharts(page) {
  await page.waitForFunction(() => {
    const svgs = Array.from(document.querySelectorAll('svg.recharts-surface'));
    if (svgs.length === 0) return true;
    return svgs.every((svg) => {
      const rect = svg.getBoundingClientRect();
      return rect.width > 50 && rect.height > 50;
    });
  }, { timeout: 10000 }).catch(() => { });
}

async function waitForSettle(page, { expectCharts = false, delayMs = 350 } = {}) {
  await page.waitForLoadState('networkidle').catch(() => { });
  if (expectCharts) {
    await page.locator('svg.recharts-surface').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => { });
    await waitForCharts(page);
  }
  await page.evaluate(
    (ms) =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, ms)))
      ),
    delayMs
  );
  await injectDeterministicStyles(page);
}

async function setAuthAndNavigate(page, authPayload, route) {
  if (!page.url().startsWith(FRONTEND_URL)) {
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'domcontentloaded' });
  }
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
  const targetUrl = `${FRONTEND_URL}${route}`;
  const currentPathname = new URL(page.url()).pathname;
  const targetPathname = new URL(targetUrl).pathname;
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
  if (currentPathname === targetPathname) {
    await page.reload({ waitUntil: 'domcontentloaded' });
  }
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error(`${path.basename(filePath)} is not a valid PNG`);
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function optimizePng(filePath) {
  if (HAS_PNGQUANT) {
    try {
      execFileSync('pngquant', ['--force', '--ext', '.png', '--quality=75-95', filePath], { stdio: 'ignore' });
      return;
    } catch { }
  }
  if (HAS_OPTIPNG) {
    try {
      execFileSync('optipng', ['-o2', '-quiet', filePath], { stdio: 'ignore' });
    } catch { }
  }
}

async function saveShot(page, id, results) {
  const filePath = path.join(OUT_DIR, `${id}.png`);
  await page.screenshot({ path: filePath, type: 'png', animations: 'disabled' });
  optimizePng(filePath);
  const stat = fs.statSync(filePath);
  const { width, height } = readPngDimensions(filePath);
  if (stat.size < MIN_PNG_BYTES) {
    throw new Error(`Screenshot ${id}.png looks blank/tiny (${stat.size} bytes)`);
  }
  if (width !== VIEWPORT.width || height !== VIEWPORT.height) {
    throw new Error(`Screenshot ${id}.png unexpected dimensions ${width}x${height} (expected ${VIEWPORT.width}x${VIEWPORT.height})`);
  }
  results.set(id, { status: 'captured', bytes: stat.size, width, height });
  console.log(`  ✓ ${id}.png (${Math.round(stat.size / 1024)} KB, ${width}x${height})`);
}

async function openHeaderSelectForShot(page, index) {
  await page.evaluate((idx) => {
    const selects = document.querySelectorAll('header select');
    const el = selects[idx];
    if (!el) return;
    el.dataset.prevStyle = el.getAttribute('style') || '';
    el.size = Math.max(el.options.length, 2);
    el.style.position = 'relative';
    el.style.zIndex = '70';
    el.style.background = '#ffffff';
    el.style.color = '#1A1C2E';
    el.style.borderRadius = '6px';
    el.style.padding = '4px';
    el.style.boxShadow = '0 8px 24px rgba(0,0,0,0.22)';
  }, index);
  await page.waitForTimeout(150);
}

async function closeHeaderSelectForShot(page, index) {
  await page.evaluate((idx) => {
    const selects = document.querySelectorAll('header select');
    const el = selects[idx];
    if (!el) return;
    el.size = 0;
    const prev = el.dataset.prevStyle || '';
    if (prev) el.setAttribute('style', prev);
    else el.removeAttribute('style');
    delete el.dataset.prevStyle;
  }, index);
  await page.waitForTimeout(100);
}

async function clickEchartsNodeAtCol(page, colFraction = 0.80, matchIndex = 0) {
  const pos = await page.evaluate(({ frac, idx }) => {
    const canvas = document.querySelector('div[role="dialog"] canvas') || document.querySelector('canvas');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const dpr = canvas.width / rect.width;
    const x = Math.round(canvas.width * frac);
    const col = ctx.getImageData(x, 0, 1, canvas.height).data;
    const clusters = [];
    let inCluster = false;
    let startY = 0;
    for (let y = 0; y < canvas.height; y++) {
      const i = y * 4;
      const r = col[i], g = col[i + 1], b = col[i + 2], a = col[i + 3];
      const isWhiteOrTransparent = a < 40 || (r > 240 && g > 240 && b > 240);
      if (!isWhiteOrTransparent && !inCluster) {
        inCluster = true;
        startY = y;
      } else if (isWhiteOrTransparent && inCluster) {
        inCluster = false;
        clusters.push((startY + y - 1) / 2);
      }
    }
    if (clusters.length === 0) return null;
    const targetY = clusters[Math.min(idx, clusters.length - 1)];
    return { x: rect.left + x / dpr, y: rect.top + targetY / dpr };
  }, { frac: colFraction, idx: matchIndex });
  if (pos) {
    await page.mouse.move(pos.x, pos.y, { steps: 6 });
    await page.mouse.click(pos.x, pos.y);
    await page.waitForTimeout(450);
    return true;
  }
  return false;
}

async function smoothClick(page, locator, pauseMs = 550) {
  await locator.waitFor({ state: 'visible', timeout: 8000 });
  const box = await locator.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
    await page.waitForTimeout(120);
  }
  await locator.click();
  await page.waitForTimeout(pauseMs);
}

async function buildGifWithPil(frames, gifDest) {
  const manifestPath = `${gifDest}.frames.json`;
  fs.writeFileSync(manifestPath, JSON.stringify(frames), 'utf8');
  const pyScript = `
import json, sys
from PIL import Image

with open(sys.argv[1]) as f:
    frames = json.load(f)
gif_dest = sys.argv[2]

imgs = []
durations = []
for i, fr in enumerate(frames):
    im = Image.open(fr["path"]).convert("RGB")
    if im.size != (960, 600):
        im = im.resize((960, 600), Image.Resampling.LANCZOS)
    im = im.quantize(colors=128, method=Image.Quantize.MEDIANCUT)
    imgs.append(im)
    if i + 1 < len(frames):
        dt = max(80, min(1500, frames[i + 1]["t"] - fr["t"]))
    else:
        dt = 900
    durations.append(dt)

if not imgs:
    raise RuntimeError("No frames captured for GIF")

imgs[0].save(
    gif_dest,
    save_all=True,
    append_images=imgs[1:],
    duration=durations,
    loop=0,
    optimize=True,
)
`;
  execFileSync('python3', ['-c', pyScript, manifestPath, gifDest], { stdio: 'inherit' });
  fs.rmSync(manifestPath, { force: true });
}

async function recordClip(browser, clipName, fn, videoResults, results = null) {
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });
  fs.mkdirSync(VIDEOS_TMP_DIR, { recursive: true });
  const contextOptions = {
    viewport: VIEWPORT,
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  };
  if (HAS_FFMPEG) {
    contextOptions.recordVideo = { dir: VIDEOS_TMP_DIR, size: VIEWPORT };
  }
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);

  const framesDir = path.join(VIDEOS_TMP_DIR, `${clipName}-frames`);
  const frames = [];
  let cdp = null;
  let lastFrameTime = 0;

  if (!HAS_FFMPEG) {
    fs.mkdirSync(framesDir, { recursive: true });
    cdp = await context.newCDPSession(page);
    cdp.on('Page.screencastFrame', async ({ data, sessionId }) => {
      const now = Date.now();
      if (now - lastFrameTime >= 90) {
        lastFrameTime = now;
        const framePath = path.join(framesDir, `frame-${String(frames.length).padStart(4, '0')}.png`);
        fs.writeFileSync(framePath, Buffer.from(data, 'base64'));
        frames.push({ path: framePath, t: now });
      }
      await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => { });
    });
    await cdp.send('Page.startScreencast', {
      format: 'png',
      maxWidth: 960,
      maxHeight: 600,
      everyNthFrame: 2,
    });
  }

  const video = HAS_FFMPEG ? page.video() : null;
  try {
    await fn(page);
    await page.waitForTimeout(600);
    if (!HAS_FFMPEG) {
      const finalPath = path.join(framesDir, `frame-${String(frames.length).padStart(4, '0')}.png`);
      await page.screenshot({ path: finalPath, type: 'png', animations: 'disabled' });
      frames.push({ path: finalPath, t: Date.now() });
      await cdp.send('Page.stopScreencast').catch(() => { });
    }
  } finally {
    await context.close();
  }

  const gifDest = path.join(VIDEOS_DIR, `${clipName}.gif`);
  if (HAS_FFMPEG) {
    const tmpVideoPath = await video.path();
    const webmDest = path.join(VIDEOS_DIR, `${clipName}.webm`);
    fs.copyFileSync(tmpVideoPath, webmDest);
    fs.rmSync(tmpVideoPath, { force: true });
    const palettePath = path.join(VIDEOS_TMP_DIR, `${clipName}-palette.png`);
    execFileSync(
      'ffmpeg',
      ['-y', '-i', webmDest, '-vf', 'fps=10,scale=960:-1:flags=lanczos,palettegen', palettePath],
      { stdio: 'ignore' }
    );
    execFileSync(
      'ffmpeg',
      ['-y', '-i', webmDest, '-i', palettePath, '-lavfi', 'fps=10,scale=960:-1:flags=lanczos[x];[x][1:v]paletteuse', gifDest],
      { stdio: 'ignore' }
    );
    fs.rmSync(palettePath, { force: true });
    fs.rmSync(webmDest, { force: true });
  } else {
    await buildGifWithPil(frames, gifDest);
    fs.rmSync(framesDir, { recursive: true, force: true });
  }

  const stat = fs.statSync(gifDest);
  if (stat.size > 8 * 1024 * 1024) {
    throw new Error(`GIF ${clipName}.gif exceeds 8MB (${stat.size} bytes)`);
  }
  videoResults.push({ name: `${clipName}.gif`, bytes: stat.size });
  if (results) {
    results.set(clipName, { status: 'captured', bytes: stat.size, width: 960, height: 600, isClip: true });
  }
  console.log(`  🎬 ${clipName}.gif (${Math.round(stat.size / 1024)} KB)`);
}

function writeScreenshotsReadme(manifest, results, videoResults) {
  const lines = [
    '# Documentation Screenshots & Clips',
    '',
    'Generated by `npm run docs:screenshots` from `docs/shots.json` (1440×900, deterministic demo data).',
    '',
    '## Screenshots',
    '',
    '| ID | Title | Image |',
    '| --- | --- | --- |',
  ];
  for (const shot of manifest.shots) {
    const r = results.get(shot.id);
    let imgCell;
    if (r?.status === 'captured') {
      imgCell = r.isClip ? `![${shot.id}](../videos/${shot.id}.gif)` : `![${shot.id}](./${shot.id}.png)`;
    } else {
      imgCell = `_Skipped: ${r?.reason || 'unknown'}_`;
    }
    lines.push(`| \`${shot.id}\` | ${shot.title} | ${imgCell} |`);
  }
  lines.push('', '## Video Clips (`docs/videos/`)', '');
  for (const v of videoResults) {
    lines.push(`- [${v.name}](../videos/${v.name}) (${Math.round(v.bytes / 1024)} KB)`);
  }
  lines.push('');
  fs.writeFileSync(path.join(OUT_DIR, 'README.md'), lines.join('\n'), 'utf8');
}

function printCoverageTable(manifest, results) {
  console.log('\n=== Coverage Table ===');
  console.log('ID                                 | Type | Status   | Detail');
  console.log('-----------------------------------+------+----------+-------------------------------');
  let capturedCount = 0;
  let skippedCount = 0;
  for (const shot of manifest.shots) {
    const r = results.get(shot.id) || { status: 'skipped', reason: 'Not executed' };
    const idCol = shot.id.padEnd(34);
    const typeCol = shot.type.padEnd(4);
    const statusCol = r.status.padEnd(8);
    const detail = r.status === 'captured' ? `${Math.round(r.bytes / 1024)} KB (${r.width}x${r.height})` : r.reason;
    console.log(`${idCol} | ${typeCol} | ${statusCol} | ${detail}`);
    if (r.status === 'captured') capturedCount++;
    else skippedCount++;
  }
  console.log('-----------------------------------+------+----------+-------------------------------');
  console.log(`Total: ${manifest.shots.length} | Captured: ${capturedCount} | Skipped: ${skippedCount}\n`);
  return { capturedCount, skippedCount };
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(SHOTS_MANIFEST_PATH, 'utf8'));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });

  const children = [];
  const cleanup = () => {
    for (const c of children) {
      try {
        c.kill('SIGTERM');
      } catch { }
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

  const results = new Map();
  const videoResults = [];

  const ONLY_CLIP = process.env.ONLY_CLIP || '';
  if (!ONLY_CLIP) {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      reducedMotion: 'reduce',
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);

    const runShot = async (id, fn) => {
      try {
        await fn();
        await saveShot(page, id, results);
      } catch (err) {
        console.warn(`  ⚠ Skipped ${id}: ${err.message}`);
        results.set(id, { status: 'skipped', reason: err.message });
      }
    };

    console.log(`\nCapturing ${manifest.shots.length} shots from docs/shots.json...\n`);

    // GROUP 1: Unauthenticated & 404
    await resetBackendDemoState();
    await runShot('login-default', async () => {
      await setAuthAndNavigate(page, null, '/login');
      await page.getByRole('button', { name: /Enter workspace/i }).waitFor({ state: 'visible' });
      await waitForSettle(page);
    });

    await runShot('login-error', async () => {
      await setAuthAndNavigate(page, null, '/login');
      await page.route('**/api/auth/login', (route) =>
        route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Invalid credentials' }) })
      );
      await page.getByRole('button', { name: /Enter workspace/i }).click();
      await page.waitForTimeout(300);
      await waitForSettle(page);
      await page.unroute('**/api/auth/login');
    });

    await runShot('not-found', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/unknown-route');
      await waitForSettle(page);
    });

    // GROUP 2: Summary default, presets, popovers, compare, filters, empty/error
    await resetBackendDemoState();
    await runShot('summary-open-default', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('presets-dropdown', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await page.evaluate((userId) => {
        const key = `sop_demo_presets_${userId || 'default'}`;
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              id: 'preset_demo_1',
              userId: userId || 'user_1',
              name: 'Home Care Focus',
              isDefault: true,
              filters: { scope: ['Home Care'], apg: [], planningCycle: 'Current cycle', activity: 'Demand driver', timeRange: null },
              view: { productLevel: 3, timeGrain: 'month', measure: 'sales', customerView: 'apg' },
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ])
        );
      }, plannerAuth.user?.id);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitForSettle(page, { expectCharts: true });
      await page.locator('button[aria-label^="Filter preset"], button[aria-label^="Preset:"]').first().click();
      await page.waitForTimeout(250);
      await waitForSettle(page);
    });

    await runShot('summary-presets-menu', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await page.evaluate((userId) => {
        const key = `sop_demo_presets_${userId || 'default'}`;
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              id: 'preset_demo_1',
              userId: userId || 'user_1',
              name: 'Home Care Focus',
              isDefault: false,
              filters: { scope: ['Home Care'], apg: [], planningCycle: 'Current cycle', activity: 'Demand driver', timeRange: null },
              view: { productLevel: 3, timeGrain: 'month', measure: 'sales', customerView: 'apg' },
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ])
        );
      }, plannerAuth.user?.id);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitForSettle(page, { expectCharts: true });
      await page.locator('button[aria-label^="Filter preset"], button[aria-label^="Preset:"]').first().click();
      await page.waitForTimeout(200);
      const savePresetBtn = page.getByRole('button', { name: /Save current view as preset/i }).first();
      if (await savePresetBtn.count()) {
        await savePresetBtn.click();
      }
      await waitForSettle(page);
    });

    await runShot('summary-line-series-popover', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      const lineCard = page.locator('[data-export-chart="chart-line"]').locator('..');
      const seriesBtn = lineCard.getByRole('button', { name: /Series|\+\d/i }).first();
      if (await seriesBtn.count()) await seriesBtn.click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-buildup-series-popover', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      const buildupCard = page.locator('[data-export-chart="chart-stacked"]').locator('..');
      const seriesBtn = buildupCard.getByRole('button', { name: /Series|\+\d/i }).first();
      if (await seriesBtn.count()) await seriesBtn.click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-compare-mrf', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Compare/i }).first().click();
      await page.getByRole('button', { name: /^MRF$/i }).first().click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-compare-prior-snapshot', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Compare/i }).first().click();
      await page.getByRole('button', { name: /Prior cycle snapshot/i }).first().click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-compare-actuals', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Compare/i }).first().click();
      await page.getByRole('button', { name: /Actuals \(past periods only\)/i }).first().click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-filter-drawer', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: 'Filters' }).first().click();
      await page.getByRole('button', { name: 'Apply filters' }).waitFor({ state: 'visible' });
      await waitForSettle(page);
    });

    await runShot('filter-multiselect', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: 'Filters' }).first().click();
      await page.getByRole('button', { name: 'Apply filters' }).waitFor({ state: 'visible' });
      const expandBtns = page.locator('[role="treeitem"] button[aria-label="Expand"]');
      if (await expandBtns.count() >= 2) {
        await expandBtns.nth(0).click();
        await page.waitForTimeout(150);
        await expandBtns.nth(1).click();
        await page.waitForTimeout(150);
      }
      const treeItems = page.locator('[role="treeitem"]');
      if (await treeItems.count() >= 5) {
        await treeItems.nth(1).click();
        await treeItems.nth(4).click();
      }
      await waitForSettle(page);
    });

    await runShot('filter-before-apply', async () => {
      await waitForSettle(page);
    });

    await runShot('filter-after-apply', async () => {
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await page.waitForTimeout(400);
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-empty-error-states', async () => {
      await page.route('**/api/kpis**', (route) =>
        route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Demo error state' }) })
      );
      await page.route('**/api/charts/**', (route) =>
        route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Demo error state' }) })
      );
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page);
      await page.unroute('**/api/kpis**');
      await page.unroute('**/api/charts/**');
    });

    // GROUP 3: Grains, Drill, Selection popups
    await resetBackendDemoState();
    await runShot('summary-header-grains', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      const timeSelect = page.locator('header select').first();
      if (await timeSelect.count()) {
        await timeSelect.selectOption('quarter').catch(() => { });
      }
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-drill-levels', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      const drillBtn = page.getByRole('button', { name: /Drill down/i }).first();
      if (await drillBtn.count()) await drillBtn.click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-selection-popups', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      const expandSel = page.locator('button[title="See the product hierarchy"]').first();
      if (await expandSel.count()) await expandSel.click();
      await waitForSettle(page);
    });

    await runShot('hierarchy-default', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.locator('button[title="See the product hierarchy"]').first().click();
      await page.waitForTimeout(600);
      await clickEchartsNodeAtCol(page, 0.80, 0);
      await clickEchartsNodeAtCol(page, 0.80, 0);
      await waitForSettle(page);
    });

    await runShot('hierarchy-search', async () => {
      const searchInput = page.locator('div[role="dialog"] input[type="text"]').first();
      await searchInput.fill('Dove');
      await page.waitForTimeout(450);
      await waitForSettle(page);
    });

    await runShot('selection-customer-popup', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.locator('button[title="See the customer hierarchy"]').first().click();
      await page.waitForTimeout(500);
      await waitForSettle(page);
    });

    await runShot('selection-time-popup', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.locator('button[title="See the time periods"]').first().click();
      await page.waitForTimeout(500);
      await waitForSettle(page);
    });

    await runShot('drill-bar-category', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.locator('header select').nth(0).selectOption('1');
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /By Category and APG/i }).first().click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('drill-bar-brand', async () => {
      await page.locator('header select').nth(0).selectOption('3');
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /By Brand and APG/i }).first().click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('drill-bar-unit', async () => {
      await page.locator('header select').nth(0).selectOption('5');
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /By Forecast unit and APG/i }).first().click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('drill-treemap-category', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.locator('header select').nth(0).selectOption('1');
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('drill-treemap-brand', async () => {
      await page.locator('header select').nth(0).selectOption('3');
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('drill-treemap-unit', async () => {
      await page.locator('header select').nth(0).selectOption('5');
      await waitForSettle(page, { expectCharts: true });
    });

    // GROUP 4: Planning Table & Fullscreen Split
    await resetBackendDemoState();
    await runShot('summary-table-view-scale', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Table view|Show table/i }).first().click();
      await page.locator('table').first().waitFor({ state: 'visible' });
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('table-rows-menu', async () => {
      await page.getByRole('button', { name: /^Rows/i }).first().click();
      await page.waitForTimeout(200);
      await waitForSettle(page);
    });

    await runShot('table-view-menu', async () => {
      await page.getByRole('button', { name: /^View$/i }).first().click();
      await page.waitForTimeout(200);
      await waitForSettle(page);
    });

    await runShot('summary-table-edit-mode', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Table view|Show table/i }).first().click();
      await page.locator('table').first().waitFor({ state: 'visible' });
      const editBtn = page.getByRole('button', { name: /Edit mode|Edit/i }).first();
      if (await editBtn.count()) await editBtn.click();
      const cellInput = page.locator('table input[type="number"], table input[type="text"]').first();
      if (await cellInput.count()) {
        await cellInput.fill('12500');
        await cellInput.press('Enter');
      }
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('table-edit-save', async () => {
      const saveBtn = page.getByRole('button', { name: /Save changes/i }).first();
      if (await saveBtn.count()) {
        await saveBtn.click();
        await page.waitForTimeout(500);
      }
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-table-delta-mode', async () => {
      const deltaBtn = page.getByRole('button', { name: /Delta/i }).first();
      if (await deltaBtn.count()) await deltaBtn.click();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('summary-fullscreen-split', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      const fsBtn = page.locator('[data-export-chart="chart-line"]').locator('..').getByRole('button', { name: /Expand|Fullscreen/i }).first();
      await fsBtn.click();
      await waitForSettle(page, { expectCharts: true });
    });

    // GROUP 5: Scenarios, Activities (Cycle Open), Calendar, Comments, Exports
    await resetBackendDemoState();
    await runShot('summary-scenarios-drawer', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: 'Scenarios' }).first().click();
      await waitForSettle(page);
    });

    await runShot('summary-save-commit-scenario', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Save scenario/i }).first().click();
      await waitForSettle(page);
    });

    await runShot('activity-create-flow', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: 'Create activity' }).first().click();
      const nameInput = page.locator('form input[type="text"]').first();
      await nameInput.waitFor({ state: 'visible' });
      await nameInput.fill('Q3 Promotional Push');
      await page.locator('form button[type="submit"]').click();
      await page.getByRole('button', { name: 'Confirm scope' }).waitFor({ state: 'visible' });
      await page.getByRole('button', { name: 'Confirm scope' }).click();
      await page.getByRole('button', { name: 'Save activity' }).waitFor({ state: 'visible' });
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: 'Save activity' }).click();
      await page.waitForTimeout(400);
    });

    await runShot('activity-versions-delete', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: 'Scenarios' }).first().click();
      await page.waitForTimeout(300);
      const versionsBtn = page.getByRole('button', { name: /Versions/i }).first();
      if (await versionsBtn.count()) {
        await versionsBtn.click();
      }
      await waitForSettle(page);
    });

    await runShot('header-product-view', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await openHeaderSelectForShot(page, 0);
      await waitForSettle(page);
    });

    await runShot('header-time-view', async () => {
      await closeHeaderSelectForShot(page, 0);
      await openHeaderSelectForShot(page, 1);
      await waitForSettle(page);
    });

    await runShot('header-customer-view', async () => {
      await closeHeaderSelectForShot(page, 1);
      await openHeaderSelectForShot(page, 2);
      await waitForSettle(page);
    });

    await runShot('header-measure', async () => {
      await closeHeaderSelectForShot(page, 2);
      await openHeaderSelectForShot(page, 3);
      await waitForSettle(page);
    });

    await runShot('header-compare-menu', async () => {
      await closeHeaderSelectForShot(page, 3);
      await page.getByRole('button', { name: /Compare/i }).first().click();
      await page.waitForTimeout(200);
      await waitForSettle(page);
    });

    await runShot('header-readiness-tooltip', async () => {
      await page.keyboard.press('Escape');
      const readinessBtn = page.locator('header button[aria-label*="readiness"]').first();
      await readinessBtn.focus();
      await readinessBtn.hover();
      await page.waitForTimeout(200);
      await waitForSettle(page);
    });

    await runShot('header-calendar-popover', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Calendar/i }).first().click();
      await waitForSettle(page);
    });

    await runShot('comments-drawer', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Comments/i }).first().click();
      await waitForSettle(page);
    });

    await runShot('exports-menus-modals', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Export report/i }).first().click();
      await waitForSettle(page);
    });

    // GROUP 6: Data Review (Cycle Open)
    await resetBackendDemoState();
    await runShot('data-review-pipeline-history', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/data-review#pipeline');
      await page.locator('#pipeline').waitFor({ state: 'visible' });
      const histBtn = page.getByRole('button', { name: /View History/i }).first();
      if (await histBtn.count()) await histBtn.click();
      await waitForSettle(page);
    });

    await runShot('data-review-master-transactional', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/data-review#review');
      const el = page.locator('#review');
      await el.waitFor({ state: 'visible' });
      await el.scrollIntoViewIfNeeded();
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('data-review-validation-tabs', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/data-review#validation');
      const el = page.locator('#validation');
      await el.waitFor({ state: 'visible' });
      await el.scrollIntoViewIfNeeded();
      await waitForSettle(page);
    });

    await runShot('data-review-override-dialog', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/data-review#validation');
      const el = page.locator('#validation');
      await el.waitFor({ state: 'visible' });
      await el.scrollIntoViewIfNeeded();
      const overrideBtn = page.getByRole('button', { name: /Override check/i }).first();
      await overrideBtn.click();
      await waitForSettle(page);
    });

    await runShot('data-review-innovation', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/data-review#innovation');
      const el = page.locator('#innovation');
      await el.waitFor({ state: 'visible' });
      await el.scrollIntoViewIfNeeded();
      const addBtn = page.getByRole('button', { name: /Add innovation/i }).first();
      if (await addBtn.count()) await addBtn.click();
      await waitForSettle(page);
    });

    await runShot('data-review-special-packs', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/data-review#packs');
      const el = page.locator('#packs');
      await el.waitFor({ state: 'visible' });
      await el.scrollIntoViewIfNeeded();
      const manageBtn = page.getByRole('button', { name: /Manage combo packs/i }).first();
      if (await manageBtn.count()) await manageBtn.click();
      await waitForSettle(page);
    });

    await runShot('data-review-signoff', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/data-review#signoff');
      const el = page.locator('#signoff');
      await el.waitFor({ state: 'visible' });
      await el.scrollIntoViewIfNeeded();
      await waitForSettle(page);
    });

    // GROUP 7: Leadership Open & Graph (Cycle Open)
    await resetBackendDemoState();
    await runShot('leadership-open-table', async () => {
      await setAuthAndNavigate(page, leadershipAuth, '/leadership');
      await page.locator('table').first().waitFor({ state: 'visible' });
      await waitForSettle(page);
    });

    await runShot('leadership-graph-view', async () => {
      await setAuthAndNavigate(page, leadershipAuth, '/leadership');
      await page.getByRole('button', { name: /Graph/i }).first().click();
      await waitForSettle(page, { expectCharts: true });
    });

    // GROUP 8: Freeze, Frozen Planner, Lock & Post-Lock Actions (LAST!)
    await resetBackendDemoState();
    await completeDemoSignoff();
    await runShot('leadership-freeze-cycle', async () => {
      await setAuthAndNavigate(page, leadershipAuth, '/leadership');
      await page.getByRole('button', { name: /Freeze cycle/i }).first().click();
      const noteInput = page.locator('textarea').first();
      if (await noteInput.count()) await noteInput.fill('Readiness 6/6 verified; freezing cycle.');
      await page.getByRole('button', { name: /^Freeze$/i }).first().click();
      await page.waitForTimeout(400);
      await waitForSettle(page);
    });

    await runShot('planner-frozen-banner', async () => {
      await setAuthAndNavigate(page, plannerAuth, '/summary');
      await waitForSettle(page, { expectCharts: true });
      await page.getByRole('button', { name: /Table view|Show table/i }).first().click();
      await page.locator('table').first().waitFor({ state: 'visible' });
      await waitForSettle(page, { expectCharts: true });
    });

    await runShot('leadership-lock-cycle', async () => {
      await setAuthAndNavigate(page, leadershipAuth, '/leadership');
      await page.getByRole('button', { name: /Lock cycle/i }).first().click();
      const noteInput = page.locator('textarea').first();
      if (await noteInput.count()) await noteInput.fill('Leadership sign-off complete; locking cycle.');
      await page.getByRole('button', { name: /^Lock$/i }).first().click();
      await page.waitForTimeout(400);
      await waitForSettle(page);
    });

    await runShot('leadership-post-lock-actions', async () => {
      await setAuthAndNavigate(page, leadershipAuth, '/leadership');
      await waitForSettle(page);
      const runButtons = page.getByRole('button', { name: /^Run$/i });
      const count = await runButtons.count();
      for (let i = 0; i < count; i++) {
        await runButtons.nth(0).click().catch(() => { });
        await page.waitForTimeout(300);
      }
      await page.waitForTimeout(3200);
      await waitForSettle(page);
    });

    await context.close();
  }

  // RECORD 6 VIDEO CLIPS
  console.log('\nRecording walkthrough clips in docs/videos/...\n');

  if (!ONLY_CLIP || ONLY_CLIP === 'summary-tour') {
    await resetBackendDemoState();
    await recordClip(browser, 'summary-tour', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await p.locator('svg.recharts-surface').first().waitFor({ state: 'visible', timeout: 10000 });
      await injectDeterministicStyles(p);
      await p.waitForTimeout(500);
      await smoothClick(p, p.getByRole('button', { name: 'Filters' }).first(), 500);
      const apgBtn = p.getByRole('button', { name: /Modern Trade|E-Commerce|General Trade/i }).first();
      if (await apgBtn.count()) {
        await smoothClick(p, apgBtn, 400);
      }
      const applyBtn = p.getByRole('button', { name: 'Apply filters' }).first();
      if (await applyBtn.isEnabled()) {
        await smoothClick(p, applyBtn, 600);
      } else {
        await p.keyboard.press('Escape');
        await p.waitForTimeout(400);
      }
      const timeSelect = p.locator('header select').first();
      if (await timeSelect.count()) {
        await timeSelect.selectOption('quarter').catch(() => { });
        await p.waitForTimeout(700);
      }
      const drillBtn = p.getByRole('button', { name: /Drill down/i }).first();
      if (await drillBtn.count()) {
        await smoothClick(p, drillBtn, 650);
      }
      await smoothClick(p, p.getByRole('button', { name: /Compare/i }).first(), 450);
      await smoothClick(p, p.getByRole('button', { name: /^MRF$/i }).first(), 800);
    }, videoResults);
  }

  if (!ONLY_CLIP) {

    await resetBackendDemoState();
    await recordClip(browser, 'fullscreen-table-edit', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 900 });
      const fsBtn = p.locator('[data-export-chart="chart-line"]').locator('..').getByRole('button', { name: /Expand|Fullscreen/i }).first();
      await smoothClick(p, fsBtn, 900);
      const tblBtn = p.getByRole('button', { name: /Table view|Show table|Table/i }).first();
      if (await tblBtn.count()) await smoothClick(p, tblBtn, 900);
      const editBtn = p.getByRole('button', { name: /Edit mode|Edit/i }).first();
      if (await editBtn.count()) await smoothClick(p, editBtn, 700);
      const cellInput = p.locator('table input[type="number"], table input[type="text"]').first();
      if (await cellInput.count()) {
        await cellInput.fill('14200');
        await cellInput.press('Enter');
        await p.waitForTimeout(900);
      }
      await smoothClick(p, p.getByRole('button', { name: /Save changes|Save scenario/i }).first(), 900);
    }, videoResults);

    await resetBackendDemoState();
    await recordClip(browser, 'create-activity', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 900 });
      await smoothClick(p, p.getByRole('button', { name: 'Create activity' }).first(), 800);
      const nameInput = p.locator('form input[type="text"]').first();
      await nameInput.fill('Diwali Promo Uplift');
      await p.waitForTimeout(700);
      await smoothClick(p, p.locator('form button[type="submit"]'), 900);
      await smoothClick(p, p.getByRole('button', { name: 'Confirm scope' }), 1000);
      await smoothClick(p, p.getByRole('button', { name: 'Save activity' }), 1200);
    }, videoResults);

    await resetBackendDemoState();
    await recordClip(browser, 'data-readiness-signoff', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/data-review#validation');
      await p.locator('#validation').waitFor({ state: 'visible' });
      await p.locator('#validation').scrollIntoViewIfNeeded();
      await waitForSettle(p, { delayMs: 900 });
      await smoothClick(p, p.getByRole('button', { name: /Override check/i }).first(), 800);
      const reasonInput = p.locator('textarea').first();
      if (await reasonInput.count()) {
        await reasonInput.fill('Confirmed remaining SKU mappings with master data team.');
        await p.waitForTimeout(700);
      }
      await smoothClick(p, p.getByRole('button', { name: /Confirm override|Confirm/i }).first(), 1000);
      await completeDemoSignoff();
      await p.goto(`${FRONTEND_URL}/data-review#signoff`, { waitUntil: 'domcontentloaded' });
      await p.locator('#signoff').scrollIntoViewIfNeeded();
      await waitForSettle(p, { delayMs: 1200 });
    }, videoResults);

    await resetBackendDemoState();
    await completeDemoSignoff();
    await recordClip(browser, 'leadership-review', async (p) => {
      await setAuthAndNavigate(p, leadershipAuth, '/leadership');
      await waitForSettle(p, { delayMs: 900 });
      await smoothClick(p, p.getByRole('button', { name: /Comments/i }).first(), 900);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(600);
      await smoothClick(p, p.getByRole('button', { name: /Freeze cycle/i }).first(), 800);
      const freezeNote = p.locator('textarea').first();
      if (await freezeNote.count()) await freezeNote.fill('Freezing for leadership review.');
      await smoothClick(p, p.getByRole('button', { name: /^Freeze$/i }).first(), 1000);
      await smoothClick(p, p.getByRole('button', { name: /Lock cycle/i }).first(), 800);
      const lockNote = p.locator('textarea').first();
      if (await lockNote.count()) await lockNote.fill('Locking cycle after review.');
      await smoothClick(p, p.getByRole('button', { name: /^Lock$/i }).first(), 1000);
      const runBtn = p.getByRole('button', { name: /^Run$/i }).first();
      if (await runBtn.count()) await smoothClick(p, runBtn, 1200);
    }, videoResults);

    await resetBackendDemoState();
    await recordClip(browser, 'export', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 900 });
      await smoothClick(p, p.getByRole('button', { name: /Export report/i }).first(), 1200);
    }, videoResults, results);

    await resetBackendDemoState();
    await recordClip(browser, 'hierarchy-tour', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 500 });
      await smoothClick(p, p.locator('button[title="See the product hierarchy"]').first(), 600);
      await clickEchartsNodeAtCol(p, 0.80, 0);
      await p.waitForTimeout(400);
      await clickEchartsNodeAtCol(p, 0.80, 0);
      await p.waitForTimeout(500);
      const searchInput = p.locator('div[role="dialog"] input[type="text"]').first();
      await searchInput.fill('Dove');
      await p.waitForTimeout(700);
      await clickEchartsNodeAtCol(p, 0.80, 0);
      await p.waitForTimeout(500);
    }, videoResults, results);

    await resetBackendDemoState();
    await recordClip(browser, 'drill-bar', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 500 });
      await p.locator('header select').nth(0).selectOption('1');
      await p.waitForTimeout(450);
      await smoothClick(p, p.getByRole('button', { name: /By Category and APG/i }).first(), 550);
      const stackedCard = p.locator('[data-export-chart="chart-stacked"]').locator('..');
      const downBtn = stackedCard.getByRole('button', { name: /Drill down/i }).first();
      await smoothClick(p, downBtn, 450);
      const bar1 = stackedCard.locator('svg.recharts-surface .recharts-bar-rectangle path').first();
      if (await bar1.count()) await smoothClick(p, bar1, 700);
      const bar2 = stackedCard.locator('svg.recharts-surface .recharts-bar-rectangle path').first();
      if (await bar2.count()) await smoothClick(p, bar2, 700);
      const upBtn = stackedCard.getByRole('button', { name: /Drill up/i }).first();
      await smoothClick(p, upBtn, 650);
      await smoothClick(p, upBtn, 650);
    }, videoResults, results);

    await resetBackendDemoState();
    await recordClip(browser, 'drill-treemap', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 500 });
      await p.locator('header select').nth(0).selectOption('1');
      await p.waitForTimeout(450);
      const treemapCard = p.locator('[data-export-chart="chart-treemap"]').locator('..');
      const downBtn = treemapCard.getByRole('button', { name: /Drill down/i }).first();
      await smoothClick(p, downBtn, 450);
      for (let step = 0; step < 2; step++) {
        const box = await treemapCard.locator('svg.recharts-surface').first().boundingBox();
        if (box) {
          await p.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.45, { steps: 6 });
          await p.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.45);
          await p.waitForTimeout(700);
        }
      }
      const upBtn = treemapCard.getByRole('button', { name: /Drill up/i }).first();
      await smoothClick(p, upBtn, 650);
      await smoothClick(p, upBtn, 650);
    }, videoResults, results);

    await resetBackendDemoState();
    await recordClip(browser, 'filter-multiselect-apply', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 500 });
      await smoothClick(p, p.getByRole('button', { name: 'Filters' }).first(), 500);
      const expandBtns = p.locator('[role="treeitem"] button[aria-label="Expand"]');
      if (await expandBtns.count() >= 2) {
        await smoothClick(p, expandBtns.nth(0), 300);
        await smoothClick(p, expandBtns.nth(1), 300);
      }
      const treeItems = p.locator('[role="treeitem"]');
      if (await treeItems.count() >= 5) {
        await smoothClick(p, treeItems.nth(1), 350);
        await smoothClick(p, treeItems.nth(4), 450);
      }
      await smoothClick(p, p.getByRole('button', { name: 'Apply filters' }).first(), 900);
    }, videoResults, results);

    await resetBackendDemoState();
    await recordClip(browser, 'header-tour', async (p) => {
      await setAuthAndNavigate(p, plannerAuth, '/summary');
      await waitForSettle(p, { expectCharts: true, delayMs: 500 });
      for (let i = 0; i < 4; i++) {
        await openHeaderSelectForShot(p, i);
        await p.waitForTimeout(500);
        await closeHeaderSelectForShot(p, i);
      }
      await smoothClick(p, p.getByRole('button', { name: /Compare/i }).first(), 600);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(250);
      await smoothClick(p, p.getByRole('button', { name: /Calendar/i }).first(), 600);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(250);
      const readinessBtn = p.locator('header button[aria-label*="readiness"]').first();
      await readinessBtn.focus();
      await readinessBtn.hover();
      await p.waitForTimeout(700);
    }, videoResults, results);
  }

  fs.rmSync(VIDEOS_TMP_DIR, { recursive: true, force: true });
  await browser.close();
  cleanup();

  if (!ONLY_CLIP) {
    writeScreenshotsReadme(manifest, results, videoResults);
    const { skippedCount } = printCoverageTable(manifest, results);
    if (skippedCount > 0) {
      process.exit(1);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
