/**
 * Captures the model-review views to docs/screenshots/m1_1/. The review page is bundled with esbuild
 * into a temporary directory and served from a local static server. It is never part of the game build.
 * Run with `node tests/visual/shoot-model.mjs` (set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH if needed).
 */
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { chromium } from 'playwright';
import { build } from 'esbuild';

const root = new URL('../../', import.meta.url).pathname;
const outDir = join(root, 'docs/screenshots/m1_1');
await mkdir(outDir, { recursive: true });

const dist = await mkdtemp(join(tmpdir(), 'review-'));
await build({
  entryPoints: [join(root, 'tests/visual/weaponViewer.ts')],
  bundle: true,
  format: 'esm',
  outfile: join(dist, 'weaponViewer.js'),
  logLevel: 'error',
});
const html = (await readFile(join(root, 'tests/visual/weaponViewer.html'), 'utf8')).replace('./weaponViewer.ts', './weaponViewer.js');
await writeFile(join(dist, 'index.html'), html);
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  const name = req.url.split('?')[0] === '/' ? '/index.html' : req.url.split('?')[0];
  let body;
  try {
    body = await readFile(join(dist, name));
  } catch {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': types[extname(name)] ?? 'application/octet-stream' });
  res.end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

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

const shots = (process.env.SHOTS ?? 'weapon:side,weapon:threeQuarter,weapon:top,weapon:front').split(',');
for (const shot of shots) {
  const [model, arg] = shot.split(':');
  const query = model === 'townie' ? `model=townie&anim=${arg}&view=threeQuarter` : `model=weapon&view=${arg}`;
  const name = model === 'townie' ? `townie-${arg}` : `weapon-${arg}`;
  await page.goto(`${base}/?${query}`);
  try {
    await page.waitForFunction(() => window.__REVIEW_READY__ === true, null, { timeout: 60000 });
  } catch (e) {
    console.log('NOT READY', shot, JSON.stringify(errors.slice(0, 5)));
    throw e;
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log('saved', `${name}.png`);
}
console.log('errors', JSON.stringify(errors.slice(0, 5)));
await browser.close();
server.close();
