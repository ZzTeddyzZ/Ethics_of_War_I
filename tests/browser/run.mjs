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

const lookBy = (page, movementX, movementY) =>
  page.evaluate(([x, y]) => {
    document.querySelector('#game-viewport canvas').dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y, bubbles: true }));
  }, [movementX, movementY]);
const anglesOf = async (page) => (await snapshot(page)).playerAngles;
/**
 * Re-centres the view on yaw 0 / pitch 0. Synthetic mouse input (including the Start click) can turn the view
 * under pointer lock, so measure the look gain with a probe and then correct it. Keeps hits deterministic.
 */
const aimStraight = async (page) => {
  await page.waitForTimeout(300);
  const start = await anglesOf(page);
  await lookBy(page, 60, 40);
  await page.waitForTimeout(250);
  const probed = await anglesOf(page);
  const gainYaw = Math.abs(probed.yaw - start.yaw) > 1e-4 ? (probed.yaw - start.yaw) / 60 : -0.002;
  const gainPitch = Math.abs(probed.pitch - start.pitch) > 1e-4 ? (probed.pitch - start.pitch) / 40 : 0.002;
  for (let i = 0; i < 6; i++) {
    const { yaw, pitch } = await anglesOf(page);
    if (Math.abs(yaw) < 0.003 && Math.abs(pitch) < 0.003) return;
    await lookBy(page, -yaw / gainYaw, -pitch / gainPitch);
    await page.waitForTimeout(250);
  }
};
const fireAt = async (page, shots) => {
  // Aim is straight ahead at the hostile Townie. Fire with the keyboard binding (Enter), not synthetic mouse
  // clicks: Playwright's mouse events register as look input under pointer lock, which turns the view away.
  await aimStraight(page);
  // Enter also activates a focused button, so drop focus from the overlay's Start button first.
  await page.evaluate(() => document.activeElement?.blur());
  for (let i = 0; i < shots; i++) {
    // Hold the key for a few frames: the engine samples input once per frame, and this page renders slowly.
    await page.keyboard.down('Enter');
    await page.waitForTimeout(80);
    await page.keyboard.up('Enter');
    await page.waitForTimeout(320);
  }
};
// The objective pad (src/game/sessionLevel.ts) is 6 m north of the start, behind a barrier and past the Townie.
// The route runs east of the barrier (x 2.5), then west onto the pad. Yaw stays 0 (no look input), so W is +Z
// and D is +X. Keys are held in short bursts and steered from the reported position. The Townie pursues and
// physically blocks, so a walk started with it alive stops at it; callers defeat it first (the pad still wins).
const PAD_ROUTE = [[2.5, -6], [2.5, 4], [0, 6]];
const walkToPad = async (page, timeoutMs = 45000) => {
  const deadline = Date.now() + timeoutMs;
  for (const [tx, tz] of PAD_ROUTE) {
    for (;;) {
      if (Date.now() > deadline) throw new Error(`walk to pad timed out; state ${JSON.stringify((await snapshot(page)).encounter)}`);
      const snap = await snapshot(page);
      if (snap.encounter?.status === 'success') return;
      const { x, z } = snap.playerPosition;
      const dx = tx - x;
      const dz = tz - z;
      if (Math.hypot(dx, dz) < 0.6) break;
      const key = Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 'KeyW' : 'KeyS') : (dx > 0 ? 'KeyD' : 'KeyA');
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.down(key);
      await page.waitForTimeout(250);
      await page.keyboard.up(key);
      await page.waitForTimeout(60);
    }
  }
};
const waitForHostileDown = async (page) => {
  await page.waitForFunction(() => window.__ETHICS_OF_WAR_INSPECT__?.getSnapshot().encounter?.hostileAlive === false, null, { timeout: 30000, polling: 100 });
};
const waitForSuccess = async (page) => {
  try {
    await page.waitForFunction(() => window.__ETHICS_OF_WAR_INSPECT__?.getSnapshot().encounter?.status === 'success', null, { timeout: 30000, polling: 100 });
  } catch (error) {
    const info = (await snapshot(page)).encounter;
    throw new Error(`encounter did not succeed; state ${JSON.stringify(info)}`);
  }
};

await check('First Contact: the sidearm and hostile are present when play starts', async (page) => {
  await page.getByRole('button', { name: 'Start' }).waitFor({ timeout: 30000 });
  await enterPlay(page);
  const info = (await snapshot(page)).encounter;
  assert.equal(info.status, 'active');
  assert.equal(info.hostileAlive, true);
  // The Townie must not hit the player on the first frame: it needs its awareness delay and a windup first.
  assert.equal(info.playerHealth, 100, 'no damage at the start of play');
  assert.deepEqual(info.weapon, { name: 'Huerfano .45', magazine: 7, reserve: 49 });
  assert.equal((await snapshot(page)).viewmodelBuilt, true);
  await page.getByText('Reach the gold pad. The Hollowed Townie is in the way.').waitFor();
  assert.equal((await snapshot(page)).townieFigures, 1, 'one Townie figure is drawn');
  await shot(page, 'first-contact-start');
});

await check('First Contact: held sidearm fires through the engine and hits the Townie (combat path)', async (page) => {
  await page.getByRole('button', { name: 'Start' }).waitFor({ timeout: 30000 });
  await enterPlay(page);
  await page.waitForTimeout(600);
  await fireAt(page, 3);
  await waitForHostileDown(page);
  const info = (await snapshot(page)).encounter;
  assert.equal(info.hostileAlive, false, 'three hits should defeat the Townie');
  assert.equal(info.weapon.magazine, 4, 'each click should spend exactly one round');
  // Hybrid objective: the Townie's death is not a win. The pad still decides the outcome.
  assert.equal(info.status, 'active', 'killing the Townie must not complete the objective');
});

await check('First Contact: walking onto the gold pad completes the objective once', async (page) => {
  await page.getByRole('button', { name: 'Start' }).waitFor({ timeout: 30000 });
  await enterPlay(page);
  await page.waitForTimeout(600);
  await fireAt(page, 3);
  await waitForHostileDown(page);
  await walkToPad(page);
  await waitForSuccess(page);
  const info = (await snapshot(page)).encounter;
  assert.equal(info.status, 'success');
  await page.getByText('Objective complete').waitFor();
  await page.getByRole('button', { name: 'Retry encounter' }).waitFor();
  await shot(page, 'first-contact-success');
});

await check('First Contact: retry rebuilds the encounter, and the pad completes again on the new attempt', async (page) => {
  await page.getByRole('button', { name: 'Start' }).waitFor({ timeout: 30000 });
  await enterPlay(page);
  await page.waitForTimeout(600);
  await fireAt(page, 3);
  await waitForHostileDown(page);
  await walkToPad(page);
  await waitForSuccess(page);

  // Pointer lock is still held after the outcome, so retry with the key the panel shows (R).
  await page.getByText('Press R to retry.').first().waitFor();
  await page.keyboard.press('KeyR');
  await waitForState(page, 'paused');
  await page.getByRole('button', { name: 'Start' }).waitFor({ timeout: 30000 });
  assert.equal(await page.locator('#game-viewport .ethics-canvas').count(), 1, 'one canvas after retry');
  assert.equal(await page.locator('#game-viewport .ethics-hud').count(), 1, 'one engine HUD after retry');
  assert.equal(await page.locator('#game-viewport .fc-hud').count(), 1, 'one objective HUD after retry');
  assert.equal(await page.locator('#game-viewport .fc-result').count(), 1, 'one result panel after retry');

  await enterPlay(page);
  const info = (await snapshot(page)).encounter;
  assert.equal(info.status, 'active');
  assert.equal(info.hostileAlive, true, 'a fresh Townie after retry');
  assert.deepEqual(info.weapon, { name: 'Huerfano .45', magazine: 7, reserve: 49 });
  await page.waitForTimeout(600);
  await fireAt(page, 1);
  assert.equal((await snapshot(page)).encounter.weapon.magazine, 6, 'one shot after retry spends one round, so no duplicate fire listener');
  // The pad must complete the new attempt too. The Townie is defeated first, as on the first attempt.
  await fireAt(page, 6);
  await waitForHostileDown(page);
  await walkToPad(page);
  await waitForSuccess(page);
  assert.equal((await snapshot(page)).encounter.status, 'success');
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
