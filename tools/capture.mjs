// Capture the four screenshots from the live game: each ?shot= scene is painted by the real code
// in headless Chromium at 1280x720 and saved as a JPEG under screenshots/.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, statSync } from 'node:fs';

const CANDIDATES = [
  process.env.VF_PLAYWRIGHT,
  '/home/agentuser/.npm/_npx/e41f203b7505f1fb/node_modules/playwright',
].filter(Boolean);
const pkg = CANDIDATES.find((p) => existsSync(p));
if (!pkg) throw new Error('playwright not found');
const { chromium } = createRequire(pkg + '/index.js')(pkg);

const BASE = process.env.VF_BASE ?? 'http://localhost:8080/';
const EXE = process.env.VF_CHROME ?? '/opt/ms-playwright/chromium-1208/chrome-linux64/chrome';
const SEED = process.env.VF_SEED ?? '7';

const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--force-device-scale-factor=1'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const shots = [
  ['1-start.jpg', 'start'],
  ['2-build.jpg', 'build'],
  ['3-flip.jpg', 'flip'],
  ['4-win.jpg', 'win'],
];

mkdirSync('screenshots', { recursive: true });
const report = [];
for (const [file, scene] of shots) {
  await page.goto(`${BASE}?shot=${scene}&seed=${SEED}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  const path = `screenshots/${file}`;
  await page.screenshot({ path, type: 'jpeg', quality: 88, animations: 'disabled' });
  report.push({ file, scene, bytes: statSync(path).size });
}
await browser.close();

for (const row of report) console.log(`${row.file.padEnd(12)} ${String(row.bytes).padStart(7)} bytes  ${row.scene}`);
const over = report.filter((r) => r.bytes > 256000);
if (over.length) {
  console.error('OVER SIZE', over.map((r) => r.file).join(', '));
  process.exit(1);
}
console.log('SHOTS OK');
