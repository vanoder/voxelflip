// Headless boot check: load the game and each screenshot scene in Chromium, wait for the first
// painted frame and fail on any console error or page exception.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

// Playwright lives in the machine's npx cache, not in this repository: resolve it by path.
const CANDIDATES = [
  process.env.VF_PLAYWRIGHT,
  '/home/agentuser/.npm/_npx/e41f203b7505f1fb/node_modules/playwright',
  '/home/agentuser/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core',
].filter(Boolean);
const pkg = CANDIDATES.find((p) => existsSync(p));
if (!pkg) throw new Error('playwright not found');
const { chromium } = createRequire(pkg + '/index.js')(pkg);

const BASE = process.env.VF_BASE ?? 'http://localhost:8080/';
const EXE = process.env.VF_CHROME ?? '/opt/ms-playwright/chromium-1208/chrome-linux64/chrome';

const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
page.on('requestfailed', (req) => problems.push(`requestfailed: ${req.url()} ${req.failure()?.errorText}`));

async function load(query, mode) {
  await page.goto(`${BASE}?${query}`, { waitUntil: 'load' });
  if (mode === 'boot') await page.waitForFunction(() => window.__voxelflip?.ready === true, null, { timeout: 15000 });
  else await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 15000 });
  await page.waitForTimeout(400);
}

const routes = [
  ['seed=7', 'boot'],
  ['shot=start&seed=7', 'shot'],
  ['shot=build&seed=7', 'shot'],
  ['shot=flip&seed=7', 'shot'],
  ['shot=win&seed=7', 'shot'],
];

let booted = null;
let failure = null;
for (const [query, mode] of routes) {
  try {
    await load(query, mode);
  } catch (err) {
    failure = `${query}: ${err.message.split('\n')[0]}`;
    break;
  }
  if (mode === 'boot') {
    booted = await page.evaluate(() => ({ frames: window.__voxelflip.frames, mode: window.__voxelflip.mode, errors: window.__voxelflip.errors }));
    // play for a moment with real keys to exercise the loop
    await page.keyboard.down('KeyD');
    await page.keyboard.down('Space');
    await page.waitForTimeout(400);
    await page.keyboard.up('Space');
    await page.keyboard.up('KeyD');
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyC');
    await page.waitForTimeout(250);
    await page.keyboard.press('Digit1');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    booted.after = await page.evaluate(() => ({ frames: window.__voxelflip.frames, mode: window.__voxelflip.mode, errors: window.__voxelflip.errors }));
  }
}
await browser.close();

console.log(JSON.stringify({ booted, failure, problems }, null, 2));
if (failure || problems.length > 0 || !booted || booted.frames < 10) {
  console.error('BOOT CHECK FAILED');
  process.exit(1);
}
console.log('BOOT CHECK OK');
