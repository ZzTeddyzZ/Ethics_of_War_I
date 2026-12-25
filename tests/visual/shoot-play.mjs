/**
 * In-game screenshots from the built app (dist), served by Vite preview: start, firing, reload.
 * Output goes to docs/screenshots/m1_1/. Uses the same launch flags as the browser suite.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';

const root = new URL('../../', import.meta.url).pathname;
const outDir = join(root, 'docs/screenshots/m1_1');
await mkdir(outDir, { recursive: true });

const server = await preview({ root, logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.goto(`${base}/?inspect=1`);
await page.getByRole('button', { name: 'Start' }).click({ timeout: 45000 });
await page.waitForFunction(() => window.__ETHICS_OF_WAR_INSPECT__?.getSnapshot().runtimeState === 'running', null, { timeout: 40000 });
await page.waitForTimeout(800);
await page.screenshot({ path: join(outDir, 'play-start.png') });

// Fire with the keyboard binding (Enter), after blurring any focused button so Enter is not swallowed.
await page.evaluate(() => document.activeElement?.blur?.());
await page.keyboard.press('Enter');
await page.waitForTimeout(40);
await page.screenshot({ path: join(outDir, 'play-firing.png') });

// Reload with R, then capture mid-reload.
await page.waitForTimeout(400);
await page.keyboard.press('KeyR');
await page.waitForTimeout(500);
await page.screenshot({ path: join(outDir, 'play-reload.png') });

const info = (await page.evaluate(() => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot())).encounter;
console.log('encounter', JSON.stringify(info));
console.log('errors', JSON.stringify(errors.slice(0, 5)));
await browser.close();
await server.close();
