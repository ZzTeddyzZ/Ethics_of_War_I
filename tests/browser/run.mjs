/**
 * Browser acceptance checks against the production build (`dist/index.html`).
 *
 * Run `npm run build` first, then `npm run test:browser` (or `npm run verify`).
 * Requires Chromium once per machine: `npx playwright install --with-deps chromium`.
 * Set SCREENSHOTS=<folder> to save diagnostic screenshots, or ONLY=<pattern> to filter checks.
 * Optional PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH overrides the Chromium binary path.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';

const root = path.resolve(import.meta.dirname, '../..');
const distEntry = path.join(root, 'dist/index.html');
if (!existsSync(distEntry)) {
  console.error('dist/index.html is missing. Run "npm run build" first.');
  process.exit(1);
}

const screenshots = process.env.SCREENSHOTS;
if (screenshots) mkdirSync(screenshots, { recursive: true });

const server = await preview({
  root,
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0 },
});
const baseUrl = server.resolvedUrls.local[0];
const inspectUrl = `${baseUrl}?inspect=1`;

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
const webglArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ executablePath, args: webglArgs });

const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
const results = [];

async function check(name, body, { url = inspectUrl, setup, launcher = browser, expectErrors = false } = {}) {
  if (only && !only.test(name)) return;
  const context = await launcher.newContext({ viewport: { width: 960, height: 540 } });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  try {
    if (setup) await page.addInitScript(setup);
    await page.goto(url);
    await body(page);
    if (!expectErrors) {
      assert.deepEqual(problems, [], 'the browser reported console or page errors');
    }
    results.push(true);
    console.log(`  pass  ${name}`);
  } catch (error) {
    results.push(false);
    console.log(`  FAIL  ${name}\n        ${String(error.message).split('\n').join('\n        ')}`);
    if (problems.length > 0) console.log(`        errors: ${problems.join(' | ')}`);
    if (screenshots) {
      await page.screenshot({ path: path.join(screenshots, 'failure.png') }).catch(() => {});
    }
  } finally {
    await context.close();
  }
}

const shot = async (page, name) => {
  if (screenshots) {
    await page.screenshot({ path: path.join(screenshots, `${name}.png`) });
  }
};

const snapshot = (page) => page.evaluate(() => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot());
const waitForState = (page, state) =>
  page.waitForFunction((wanted) => window.__ETHICS_OF_WAR_INSPECT__?.getSnapshot().runtimeState === wanted, state, {
    timeout: 30000,
  });

async function colourCount(page) {
  const image = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const { data: pixels } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const seen = new Set();
    for (let i = 0; i < pixels.length; i += 16) {
      seen.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
    }
    return seen.size;
  }, image);
}

async function enterPlay(page) {
  await page.getByRole('button', { name: 'Start' }).click();
  await waitForState(page, 'running');
}

console.log('Ethics of War I — M0 browser acceptance checks');

await check('starts without uncaught errors and renders the level while paused', async (page) => {
  await waitForState(page, 'paused');
  await page.waitForTimeout(400);

  const state = await snapshot(page);
  assert.equal(state.runtimeState, 'paused');
  assert.equal(state.physicsReady, true, 'Havok physics backend should initialize');
  assert.equal(state.levelId, 'm0-integration-chamber');
  assert.equal(state.engineVersion, '0.2.0');
  assert.equal(state.engineApiVersion, 2);
  assert.equal(await page.locator('#game-viewport .ethics-canvas').count(), 1);
  assert.equal(await page.locator('#game-viewport .ethics-hud').count(), 1);
  await page.getByRole('heading', { name: 'Engine ready' }).waitFor();
  await page.getByRole('button', { name: 'Start' }).waitFor();

  const colours = await colourCount(page);
  assert.ok(colours > 50, `expected rendered 3D scene colours (>50), saw ${colours}`);
  await shot(page, 'ready');
});

await check('enters play from user gesture, locks pointer, moves, aims, and jumps', async (page) => {
  await waitForState(page, 'paused');
  await enterPlay(page);

  const initial = await snapshot(page);
  assert.equal(initial.captureMode, 'locked');
  assert.equal(initial.inputEnabled, true);
  assert.equal(await page.locator('.eow-overlay').isHidden(), true, 'menu overlay should hide while running');

  // Pointer lock must be genuinely held by the positioned game container element.
  assert.equal(await page.evaluate(() => document.pointerLockElement?.id), 'game-viewport');

  // Mouse look changes yaw and pitch (headless Chromium recentering cancels CDP mouse.move
  // deltas under pointer lock, so dispatch locked mousemove deltas directly through the DOM).
  const beforeLook = await snapshot(page);
  await page.evaluate(() => {
    const canvas = document.querySelector('#game-viewport canvas');
    canvas.dispatchEvent(new MouseEvent('mousemove', { movementX: 120, movementY: 45, bubbles: true }));
  });
  await page.waitForFunction(
    (startYaw) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerAngles.yaw > startYaw + 0.1,
    beforeLook.playerAngles.yaw,
    { timeout: 15000 },
  );
  const afterLook = await snapshot(page);
  assert.ok(afterLook.playerAngles.pitch > beforeLook.playerAngles.pitch, 'moving mouse down should pitch view down');

  // Keyboard WASD moves forward and strafes right.
  const beforeMove = await snapshot(page);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    (startZ) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > startZ + 1.2,
    beforeMove.playerPosition.z,
    { timeout: 15000 },
  );
  await page.keyboard.up('KeyW');

  const beforeStrafe = await snapshot(page);
  await page.keyboard.down('KeyD');
  await page.waitForFunction(
    (startX) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.x > startX + 0.8,
    beforeStrafe.playerPosition.x,
    { timeout: 15000 },
  );
  await page.keyboard.up('KeyD');
  await page.waitForFunction(() => {
    const v = window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerVelocity;
    return Math.hypot(v.x, v.z) < 0.05;
  }, null, { timeout: 15000 });

  // Space jumps and lands back on the floor.
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.y > 0.35, null, {
    timeout: 15000,
  });
  await page.waitForFunction(() => Math.abs(window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.y) < 0.05, null, {
    timeout: 15000,
  });

  await shot(page, 'playing');
});

await check('collides with chamber wall boundaries without escaping', async (page) => {
  await waitForState(page, 'paused');
  await enterPlay(page);

  const start = await snapshot(page);
  assert.ok(Math.abs(start.playerPosition.z - -7.5) < 0.1, 'player should spawn near z = -7.5');

  // Walking backward (-Z) from spawn presses against the north wall (inner face at z = -11).
  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z < -10.5, null, {
    timeout: 15000,
  });
  await page.waitForTimeout(400);
  const stopped = await snapshot(page);
  await page.keyboard.up('KeyS');

  assert.ok(
    stopped.playerPosition.z > -11.0 && stopped.playerPosition.z < -10.4,
    `expected wall collision near north wall (-10.6..-10.9), got z=${stopped.playerPosition.z}`,
  );
  assert.ok(Math.abs(stopped.playerPosition.y) < 0.05, 'player should stay grounded on floor');
});

await check('pauses on lost pointer capture, forgets held keys, and resumes without stale input', async (page) => {
  await waitForState(page, 'paused');
  await enterPlay(page);

  // Hold KeyW and confirm movement is active before losing pointer lock.
  const beforePause = await snapshot(page);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    (startZ) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > startZ + 0.5,
    beforePause.playerPosition.z,
    { timeout: 15000 },
  );
  assert.equal((await snapshot(page)).forwardHeld, true);

  // Lose pointer lock WITHOUT releasing KeyW.
  await page.evaluate(() => document.exitPointerLock());
  await waitForState(page, 'paused');

  const paused = await snapshot(page);
  assert.equal(paused.forwardHeld, false, 'held forward key must be cleared when paused');
  assert.equal(paused.inputEnabled, false, 'input must be disabled while paused');
  await page.getByRole('heading', { name: 'Paused' }).waitFor();

  // Position remains frozen while paused.
  await page.waitForTimeout(300);
  const stillPaused = await snapshot(page);
  assert.deepEqual(stillPaused.playerPosition, paused.playerPosition);
  await shot(page, 'paused');

  // Resume while KeyW is STILL physically down. Pressing an already-down key through
  // Playwright sends a genuine auto-repeat keydown (CDP autoRepeat: true, so event.repeat
  // is true), which is what the OS sends for a held key. A synthetic event would not
  // exercise the same path in the browser's input pipeline.
  await page.getByRole('button', { name: 'Resume' }).click();
  await waitForState(page, 'running');
  await page.keyboard.down('KeyW');

  assert.equal((await snapshot(page)).forwardHeld, false, 'stale held key must not re-arm on resume or OS repeat');
  await page.waitForFunction(() => {
    const v = window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerVelocity;
    return Math.hypot(v.x, v.z) < 0.05;
  }, null, { timeout: 15000 });

  const afterResume = await snapshot(page);
  assert.ok(
    afterResume.playerPosition.z - paused.playerPosition.z < 1.0,
    `stale held key should not keep driving player forward (moved ${afterResume.playerPosition.z - paused.playerPosition.z} m)`,
  );

  // Releasing and freshly pressing KeyW resumes normal movement.
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    (fromZ) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > fromZ + 0.5,
    afterResume.playerPosition.z,
    { timeout: 15000 },
  );
  assert.equal((await snapshot(page)).forwardHeld, true);
  await page.keyboard.up('KeyW');

  // Pressing Escape while running in locked mode also pauses and releases pointer lock.
  await page.keyboard.press('Escape');
  await waitForState(page, 'paused');
  assert.equal(await page.evaluate(() => document.pointerLockElement), null);
});

await check('falls back to drag-to-look when pointer lock is refused', async (page) => {
  await waitForState(page, 'paused');
  await enterPlay(page);

  const playing = await snapshot(page);
  assert.equal(playing.captureMode, 'drag');

  const beforeDrag = await snapshot(page);
  await page.mouse.move(480, 270);
  await page.mouse.down();
  await page.mouse.move(600, 290, { steps: 4 });
  await page.mouse.up();

  await page.waitForFunction(
    (startYaw) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerAngles.yaw > startYaw + 0.08,
    beforeDrag.playerAngles.yaw,
    { timeout: 15000 },
  );

  await page.keyboard.press('Escape');
  await waitForState(page, 'paused');
}, {
  setup: () => {
    Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('Refused', 'SecurityError'));
  },
});

await check('disposes the engine cleanly on shutdown and re-initializes without errors', async (page) => {
  await waitForState(page, 'paused');
  assert.equal(await page.locator('#game-viewport .ethics-canvas').count(), 1);
  assert.equal(await page.locator('#game-viewport .ethics-hud').count(), 1);

  await page.getByRole('button', { name: 'Shut down engine' }).click();
  await waitForState(page, 'disposed');
  await page.getByRole('heading', { name: 'Engine disposed' }).waitFor();

  assert.equal(await page.locator('#game-viewport .ethics-canvas').count(), 0, 'canvas should be removed on dispose');
  assert.equal(await page.locator('#game-viewport .ethics-hud').count(), 0, 'hud should be removed on dispose');

  await page.getByRole('button', { name: 'Re-initialize engine' }).click();
  await waitForState(page, 'paused');
  assert.equal(await page.locator('#game-viewport .ethics-canvas').count(), 1, 'canvas should be recreated on restart');
  assert.equal((await snapshot(page)).physicsReady, true);
});

const noGpu = await chromium.launch({
  executablePath,
  args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-3d-apis'],
});
await check('displays a clear error screen when WebGL is unavailable', async (page) => {
  await page.getByRole('heading', { name: 'Unable to start 3D engine' }).waitFor({ timeout: 20000 });
  await page.getByRole('alert').waitFor();
}, { url: baseUrl, expectErrors: true, launcher: noGpu });
await noGpu.close();

await browser.close();
await server.close();

const failed = results.filter((passed) => !passed).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
