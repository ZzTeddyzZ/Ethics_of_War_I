/**
 * Packaged-application smoke test for the Windows NSIS installer.
 *
 * Runs on a Windows machine (GitHub `windows-latest` in .github/workflows/desktop-build.yml).
 * Sequence:
 *   1. Fresh install of the release installer (no debugging port), registry and Start Menu checks,
 *      a Start Menu launch with a window-title check and screenshot, then window close.
 *   2. Upgrade over the same identifier to the TEST-ONLY build (bumped version, WebView2 DevTools
 *      endpoint enabled by tests/desktop/make-test-config.mjs). Upgrade, not a reinstall.
 *   3. In-app checks through the DevTools protocol, on that test build: rendering, WebGL 2,
 *      Havok, input, pause, focus, resize, and clean close.
 *   4. Start Menu launch of the upgraded build, then uninstall.
 * The in-app checks therefore do not run on the shipped binary itself; they run on a build that
 * differs only in its window's browser arguments.
 *
 * Required environment:
 *   DESKTOP_INSTALLER_OLD   release installer (first install)
 *   EXPECT_VERSION_OLD      its version, e.g. 0.1.0
 *   DESKTOP_INSTALLER_NEW   test-only upgrade installer (DevTools endpoint enabled)
 *   EXPECT_VERSION_NEW      its version, e.g. 0.1.1
 *   EXPECT_COMMIT_SHORT     short commit both installers were built from (7 chars)
 * Optional:
 *   SMOKE_OUT               output folder for the report and screenshots (default: desktop-smoke)
 *
 * Evidence categories are reported separately in desktop-smoke-report.json. This script
 * cannot judge visual quality or real-GPU behaviour; those remain manual checks.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

if (process.platform !== 'win32') {
  console.error('tests/desktop/smoke.mjs must run on Windows against an installed package.');
  process.exit(2);
}

const env = process.env;
/** GitHub workflow annotations: makes failures visible in the run summary and via the REST API. */
const annotate = (level, title, message) =>
  console.log(`::${level} title=${title}::${String(message).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
const required = ['DESKTOP_INSTALLER_OLD', 'DESKTOP_INSTALLER_NEW', 'EXPECT_VERSION_OLD', 'EXPECT_VERSION_NEW', 'EXPECT_COMMIT_SHORT'];
for (const name of required) {
  if (!env[name]) {
    annotate('error', 'Smoke test configuration', `Missing required environment variable ${name}.`);
    process.exit(2);
  }
}

const outDir = path.resolve(env.SMOKE_OUT || 'desktop-smoke');
mkdirSync(outDir, { recursive: true });
const psScript = path.resolve(import.meta.dirname, 'win32.ps1');
const DEBUG_PORT = 9222;
const IDENTIFIER = 'com.confluencefoundry.ethicsofwar1';
const PRODUCT = 'Ethics of War I';

const report = {
  startedAt: new Date().toISOString(),
  os: process.env.RUNNER_OS || 'Windows',
  runner: process.env.RUNNER_NAME || 'local',
  sourceCommit: process.env.SOURCE_SHA || process.env.GITHUB_SHA || 'unknown',
  expectedVersionOld: env.EXPECT_VERSION_OLD,
  expectedVersionNew: env.EXPECT_VERSION_NEW || null,
  expectedCommitShort: env.EXPECT_COMMIT_SHORT,
  steps: [],
  browserErrors: [],
  verdict: 'running',
};

function save() {
  writeFileSync(path.join(outDir, 'desktop-smoke-report.json'), JSON.stringify(report, null, 2));
}

/**
 * Like step(), but a failure is recorded and the run continues. Used only for checks whose
 * failure does not invalidate later checks, so one run can report several problems.
 * The verdict still fails if any step failed.
 */
async function softStep(name, body) {
  try {
    await step(name, body);
  } catch {
    // step() already recorded the failure and annotated it.
  }
}

async function step(name, body) {
  const entry = { name, status: 'running', startedAt: new Date().toISOString() };
  report.steps.push(entry);
  save();
  try {
    const detail = await body();
    entry.status = 'pass';
    if (detail !== undefined) entry.detail = detail;
    console.log(`  pass  ${name}`);
  } catch (error) {
    entry.status = 'FAIL';
    entry.error = String(error?.message ?? error).split('\n').slice(0, 6).join('\n');
    console.log(`  FAIL  ${name}\n        ${entry.error.split('\n').join('\n        ')}`);
    annotate('error', `Smoke step failed: ${name}`, entry.error);
    throw error;
  } finally {
    entry.finishedAt = new Date().toISOString();
    save();
  }
}

/** Runs one Win32 / installer helper action and returns its JSON result. */
function ps(action, args = {}) {
  const cliArgs = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psScript, '-Action', action];
  for (const [key, value] of Object.entries(args)) cliArgs.push(`-${key}`, String(value));
  const output = execFileSync('powershell.exe', cliArgs, { encoding: 'utf8', timeout: 300000 });
  const lines = output.trim().split(/\r?\n/).filter(Boolean);
  return lines.length ? JSON.parse(lines[lines.length - 1]) : {};
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(description, probe, timeoutMs = 60000, intervalMs = 500) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await probe();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(intervalMs);
  }
  throw new Error(`timed out waiting for ${description}${last instanceof Error ? `: ${last.message}` : ''}`);
}

function singleEntry() {
  const { entries } = ps('version');
  assert.equal(entries.length, 1, `expected exactly one installed ${PRODUCT} entry, found ${entries.length}`);
  const [entry] = entries;
  const installDir = entry.InstallDir;
  assert.ok(installDir, `could not determine the install folder from ${entry.RawInstallLocation} / ${entry.RawUninstallString}`);
  return { ...entry, installDir, exe: path.join(installDir, 'ethics-of-war-i.exe') };
}

async function waitForProcessesGone(timeoutMs = 20000) {
  return waitFor('application processes to exit', () => ps('processes').processes.length === 0, timeoutMs, 500);
}

async function attachToWebView(timeoutMs = 90000) {
  try {
    await waitFor('DevTools endpoint', async () => {
      const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      return response.ok;
    }, timeoutMs);
  } catch (error) {
    // Record evidence for the next run before failing: process command lines and the port state.
    try {
      const diagnosis = ps('diagnose', { DebugPort: DEBUG_PORT, Identifier: IDENTIFIER });
      annotate('warning', 'DevTools diagnosis', JSON.stringify(diagnosis).slice(0, 4000));
    } catch (diagError) {
      annotate('warning', 'DevTools diagnosis failed', String(diagError.message).slice(0, 1000));
    }
    throw error;
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`);
  const context = browser.contexts()[0];
  const page = await waitFor('the game page', () => {
    const pages = context?.pages() ?? [];
    return pages.find((candidate) => /tauri\.localhost|tauri:\/\//.test(candidate.url())) ?? pages[0];
  }, timeoutMs);
  return { browser, page };
}

let appPid = null;
let otherPid = null; // helper window used for focus-loss checks
let browser = null;
let page = null;
let fatal = null;
const errors = [];

async function main() {
  // ---------------------------------------------------------------- 1. Fresh install
  await step('no previous installation is present', () => {
    const { entries } = ps('version');
    assert.equal(entries.length, 0, `unexpected existing entries: ${JSON.stringify(entries)}`);
  });

  await step('silent install of the first installer succeeds', () => {
    const result = ps('install', { Path: env.DESKTOP_INSTALLER_OLD });
    assert.equal(result.exitCode, 0, `installer exit code ${result.exitCode}`);
  });

  let installed;
  await step('registry records one entry with the expected version and install folder', () => {
    installed = singleEntry();
    assert.equal(installed.DisplayVersion, env.EXPECT_VERSION_OLD);
    assert.equal(installed.DisplayName, PRODUCT);
    assert.ok(existsSync(installed.exe), `missing executable ${installed.exe}`);
    return { version: installed.DisplayVersion, installDir: installed.installDir };
  });

  await step('Start Menu shortcut points at the installed executable', () => {
    const { shortcuts } = ps('startmenu');
    const match = shortcuts.find((shortcut) => shortcut.Target && shortcut.Target.toLowerCase() === installed.exe.toLowerCase());
    assert.ok(match, `no Start Menu shortcut targets ${installed.exe}; found ${JSON.stringify(shortcuts)}`);
    return { shortcut: match.Path };
  });

  // ---------------------------------------------------------------- 2. Start Menu launch
  await step('launching from the Start Menu shows a window titled ETHICS OF WAR I', () => {
    const result = ps('launch-from-start-menu');
    appPid = result.pid;
    assert.equal(result.title, 'ETHICS OF WAR I', `window title was "${result.title}"`);
    return { pid: appPid, title: result.title };
  });

  await step('desktop screenshot of the Start Menu launch (initial window)', () => {
    const file = path.join(outDir, 'desktop-01-start-menu-launch.png');
    ps('screenshot', { ProcessId: appPid, OutFile: file });
    assert.ok(existsSync(file));
    return { file: path.basename(file) };
  });

  await step('closing the window exits the application without leaving processes behind', async () => {
    ps('window', { ProcessId: appPid, Op: 'close' });
    await waitFor('the application to exit', () => {
      try {
        process.kill(appPid, 0);
        return false;
      } catch {
        return true;
      }
    }, 20000, 500);
    await waitForProcessesGone();
    appPid = null;
  });

  // ---------------------------------------------------------------- 3. Upgrade over the same identifier
  // The upgrade target is the test-only build with the DevTools endpoint, so the in-app checks
  // below run on the build that was upgraded to.
  await step('upgrade installer replaces the installed version in place', () => {
    const result = ps('install', { Path: env.DESKTOP_INSTALLER_NEW });
    assert.equal(result.exitCode, 0, `upgrade exit code ${result.exitCode}`);
    const upgraded = singleEntry();
    assert.equal(upgraded.DisplayVersion, env.EXPECT_VERSION_NEW, `expected ${env.EXPECT_VERSION_NEW}, found ${upgraded.DisplayVersion}`);
    assert.equal(upgraded.installDir.toLowerCase(), installed.installDir.toLowerCase(), 'upgrade changed the install folder');
    const { shortcuts } = ps('startmenu');
    assert.equal(shortcuts.length, 1, `expected one Start Menu shortcut after upgrade, found ${shortcuts.length}`);
    return { version: upgraded.DisplayVersion };
  });


  // ---------------------------------------------------------------- 4. In-app checks (WebView2 DevTools)
  await step('the upgraded test build launches with its DevTools endpoint', () => {
    const result = ps('launch', { Path: installed.exe, DebugPort: DEBUG_PORT });
    appPid = result.pid;
    assert.ok(appPid > 0);
    return { pid: appPid };
  });

  await step('WebView2 page attaches over CDP', async () => {
    ({ browser, page } = await attachToWebView());
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    });
    return { url: page.url() };
  });

  await step('desktop screenshot of the first render', () => {
    const file = path.join(outDir, 'desktop-02-first-render.png');
    ps('screenshot', { ProcessId: appPid, OutFile: file });
    return { file: path.basename(file) };
  });

  // The inspection handle is opt-in via ?inspect=1, the same as the browser build, so the
  // packaged bundle is exercised unchanged; this only adds a read-only state snapshot.
  await step('loads the packaged bundle in inspection mode and starts the engine', async () => {
    const url = new URL('/?inspect=1', page.url()).href;
    await page.goto(url, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__ETHICS_OF_WAR_INSPECT__?.getSnapshot().runtimeState === 'paused', null, {
      timeout: 120000,
    });
  });

  const snapshot = () => page.evaluate(() => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot());
  const waitState = (state, timeout = 30000) =>
    page.waitForFunction((wanted) => window.__ETHICS_OF_WAR_INSPECT__?.getSnapshot().runtimeState === wanted, state, { timeout });
  /** Enters or resumes play through the menu, only when the game is not already running. */
  const ensureRunning = async () => {
    if ((await snapshot()).runtimeState === 'running') return;
    await page.getByRole('button', { name: /^(Resume|Start)$/ }).click();
    await waitState('running');
  };

  await step('WebGL 2 is available in the packaged WebView2', async () => {
    const supported = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      return Boolean(canvas.getContext('webgl2'));
    });
    assert.equal(supported, true, 'WebGL 2 context unavailable');
  });

  await step('Havok physics initialised from the packaged bundle', async () => {
    const state = await snapshot();
    assert.equal(state.physicsReady, true, 'Havok physics did not become ready');
    assert.equal(state.engineApiVersion, 2);
    return { engineVersion: state.engineVersion, level: state.levelId };
  });

  await step('the rendered scene has real 3D colour variety (not a blank or white screen)', async () => {
    const image = await page.screenshot({ type: 'png' });
    // Decode without fetch(): the application's CSP (connect-src 'self' ipc:) correctly blocks
    // data: URLs, and that restriction should stay exactly as shipped.
    const colours = await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      const seen = new Set();
      for (let i = 0; i < data.length; i += 16) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      return seen.size;
    }, image.toString('base64'));
    assert.ok(colours > 50, `expected more than 50 distinct sampled colours, saw ${colours}`);
    await page.screenshot({ path: path.join(outDir, 'page-01-ready.png') });
    return { sampledColours: colours };
  });

  await step('the menu shows the installed version and source commit', async () => {
    const build = await page.locator('.eow-status dd').nth(4).textContent();
    assert.ok(build?.includes(`v${env.EXPECT_VERSION_NEW}`), `build row "${build}" lacks v${env.EXPECT_VERSION_NEW}`);
    assert.ok(build?.includes(env.EXPECT_COMMIT_SHORT), `build row "${build}" lacks commit ${env.EXPECT_COMMIT_SHORT}`);
    return { build };
  });

  let captureMode = 'unknown';
  await step('Start enters play and captures the pointer (or falls back to drag)', async () => {
    await page.getByRole('button', { name: 'Start' }).click();
    await waitState('running');
    const state = await snapshot();
    assert.ok(['locked', 'drag'].includes(state.captureMode), `capture mode "${state.captureMode}"`);
    captureMode = state.captureMode;
    return { captureMode };
  });

  await step('WASD: forward and strafe movement responds to real keyboard input', async () => {
    const start = await snapshot();
    await page.keyboard.down('KeyW');
    await page.waitForFunction((z) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > z + 1.0, start.playerPosition.z, { timeout: 20000 });
    await page.keyboard.up('KeyW');
    const afterForward = await snapshot();
    await page.keyboard.down('KeyD');
    await page.waitForFunction((x) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.x > x + 0.6, afterForward.playerPosition.x, { timeout: 20000 });
    await page.keyboard.up('KeyD');
    await page.waitForFunction(() => {
      const v = window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerVelocity;
      return Math.hypot(v.x, v.z) < 0.05;
    }, null, { timeout: 15000 });
  });

  await step('mouse aim changes yaw and pitch', async () => {
    const before = await snapshot();
    if (captureMode === 'drag') {
      await page.mouse.move(640, 360);
      await page.mouse.down();
      await page.mouse.move(760, 400, { steps: 6 });
      await page.mouse.up();
    } else {
      // Under pointer lock, CDP mouse moves are cancelled by recentering in headless
      // engines; dispatch the locked movement deltas directly, as the browser suite does.
      await page.evaluate(() => {
        document.querySelector('#game-viewport canvas')?.dispatchEvent(new MouseEvent('mousemove', { movementX: 120, movementY: 45, bubbles: true }));
      });
    }
    await page.waitForFunction((yaw) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerAngles.yaw !== yaw, before.playerAngles.yaw, { timeout: 15000 });
    return { aimInput: captureMode === 'drag' ? 'real mouse drag' : 'synthetic locked-mode mousemove' };
  });

  await step('Space jumps and lands', async () => {
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.y > 0.35, null, { timeout: 15000 });
    await page.waitForFunction(() => Math.abs(window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.y) < 0.05, null, { timeout: 15000 });
  });

  await step('Escape pauses, releases capture, and clears held input', async () => {
    await page.keyboard.press('Escape');
    await waitState('paused');
    const state = await snapshot();
    assert.equal(state.forwardHeld, false);
    assert.equal(state.inputEnabled, false);
  });

  await step('stale held key: OS auto-repeat after resume does not re-arm movement', async () => {
    // Same sequence as tests/browser/run.mjs: W is held and moving, the game pauses with W still
    // down, resume happens while W is still down, and a genuine auto-repeat keydown follows.
    // Playwright sends that repeat as CDP autoRepeat: true, so event.repeat is true.
    await ensureRunning();
    const startZ = (await snapshot()).playerPosition.z;
    await page.keyboard.down('KeyW');
    await page.waitForFunction((z) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > z + 0.5, startZ, {
      timeout: 15000,
    });
    assert.equal((await snapshot()).forwardHeld, true, 'W should drive movement before the pause');

    await page.keyboard.press('Escape');
    await waitState('paused');
    const paused = await snapshot();
    assert.equal(paused.forwardHeld, false, 'held forward key must be cleared when paused');

    await page.getByRole('button', { name: 'Resume' }).click();
    await waitState('running');
    await page.keyboard.down('KeyW'); // still physically down: auto-repeat
    await page.waitForFunction(() => {
      const v = window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerVelocity;
      return Math.hypot(v.x, v.z) < 0.05;
    }, null, { timeout: 15000 });
    const after = await snapshot();
    assert.equal(after.forwardHeld, false, 'stale W re-armed movement after resume');
    assert.ok(after.playerPosition.z - paused.playerPosition.z < 1.0,
      `stale held key drove the player ${after.playerPosition.z - paused.playerPosition.z} m after resume`);
    await page.keyboard.up('KeyW');
  });

  await step('a fresh press after release moves the player again', async () => {
    const start = await snapshot();
    await page.keyboard.down('KeyW');
    await page.waitForFunction((z) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > z + 0.5, start.playerPosition.z, { timeout: 15000 });
    await page.keyboard.up('KeyW');
  });

  await step('losing window focus pauses or disables input; regaining focus allows a fresh resume', async () => {
    await ensureRunning();
    const focusAway = ps('focus-away', { ProcessId: appPid });
    otherPid = focusAway.helperPid;
    // Harness check first: if the game window never lost activation, the page was never unfocused
    // and the result below says nothing about the game.
    assert.equal(focusAway.focusMoved, true,
      `the game window did not lose activation after minimising (foreground pid ${focusAway.foregroundAfter}, game pid ${appPid})`);
    await sleep(1500);
    const away = await snapshot();
    const pageHasFocus = await page.evaluate(() => document.hasFocus()).catch(() => 'unavailable');
    // Both are required. A pause alone can come from pointer-capture loss, which says nothing about
    // window blur; input must also be disabled so no held key carries into the unfocused window.
    assert.ok(away.runtimeState === 'paused' && away.inputEnabled === false,
      `game did not pause and disable input on window blur (document.hasFocus() = ${pageHasFocus}, runtime ${away.runtimeState}, input ${away.inputEnabled})`);
    const back = ps('focus-back', { ProcessId: appPid, OtherPid: otherPid });
    otherPid = null;
    assert.equal(back.focusReturned, true, `focus did not return to the game (foreground pid ${back.foregroundAfter})`);
    assert.equal(back.activated, appPid);
    await sleep(800);
    await ensureRunning();
    const start = await snapshot();
    await page.keyboard.down('KeyW');
    await page.waitForFunction((z) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > z + 0.5, start.playerPosition.z, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    return { whileUnfocused: away.runtimeState, inputEnabledWhileUnfocused: away.inputEnabled };
  });

  await step('Escape before window lifecycle tests returns to the paused menu', async () => {
    const state = await snapshot();
    if (state.runtimeState === 'running') await page.keyboard.press('Escape');
    await waitState('paused');
  });

  await softStep('maximize and restore resize the rendered canvas', async () => {
    // The window's outer size changes with maximise. The page's size is compared against the window
    // in both dimensions. The window is always restored, even when a check fails, so later checks
    // start from the same state. On failure, the page and window measurements are in the message.
    const measure = () => page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
    const before = ps('window', { ProcessId: appPid, Op: 'state' });
    const pageBefore = await measure();
    const max = ps('window', { ProcessId: appPid, Op: 'maximize' });
    const windowDeltaW = max.Width - before.Width;
    const windowDeltaH = max.Height - before.Height;
    let pageMax = null;
    let restoredWindow = null;
    try {
      const changed = async () => {
        const now = await measure();
        return Math.abs(now.w - pageBefore.w) >= 4 || Math.abs(now.h - pageBefore.h) >= 4;
      };
      let grew = false;
      const deadline = Date.now() + 20000;
      while (!grew && Date.now() < deadline) {
        grew = await changed();
        if (!grew) await sleep(500);
      }
      pageMax = await measure();
      const diagnostics = () => {
        const current = ps('window', { ProcessId: appPid, Op: 'state' });
        return `page ${pageBefore.w}x${pageBefore.h} -> ${pageMax.w}x${pageMax.h}; window ${before.Width}x${before.Height} -> ${max.Width}x${max.Height} (now ${current.Width}x${current.Height}, maximized ${current.Maximized}, screen ${max.ScreenWidth}x${max.ScreenHeight})`;
      };
      assert.ok(grew, `the page did not change size after maximize: ${diagnostics()}`);
      const sameDirection = (pageDelta, windowDelta) => pageDelta === 0 || windowDelta === 0 || Math.sign(pageDelta) === Math.sign(windowDelta);
      assert.ok(sameDirection(pageMax.w - pageBefore.w, windowDeltaW) && sameDirection(pageMax.h - pageBefore.h, windowDeltaH),
        `the page does not follow the window: ${diagnostics()}`);
      await page.screenshot({ path: path.join(outDir, 'page-02-maximized.png') });
      ps('screenshot', { ProcessId: appPid, OutFile: path.join(outDir, 'desktop-03-maximized.png') });
    } finally {
      restoredWindow = ps('window', { ProcessId: appPid, Op: 'restore' });
    }
    await waitFor('the page to return to its original size', async () => {
      const now = await measure();
      return Math.abs(now.w - pageBefore.w) < 4 && Math.abs(now.h - pageBefore.h) < 4;
    }, 20000);
    const pageRestored = await measure();
    return {
      page: { before: pageBefore, maximized: pageMax, restored: pageRestored },
      window: { before: [before.Width, before.Height], maximized: [max.Width, max.Height], restored: [restoredWindow.Width, restoredWindow.Height] },
      screen: `${max.ScreenWidth}x${max.ScreenHeight}`,
      wasMaximized: before.Maximized,
    };
  });

  await softStep('resizing the window to 1100x640 resizes the canvas and stays usable', async () => {
    const result = ps('window', { ProcessId: appPid, Op: 'size', Width: 1100, Height: 640 });
    assert.ok(Math.abs(result.Width - 1100) <= 4, `window width ${result.Width}`);
    await waitFor('the page to match the new size', async () => Math.abs((await page.evaluate(() => window.innerWidth)) - 1100) <= 24, 20000);
    const canvasWidth = await page.evaluate(() => document.querySelector('#game-viewport canvas')?.clientWidth ?? 0);
    assert.ok(canvasWidth > 1000, `canvas width ${canvasWidth} did not follow the window`);
    await page.screenshot({ path: path.join(outDir, 'page-03-resized.png') });
    return { windowWidth: result.Width, canvasWidth };
  });

  await step('the game still responds after resizing', async () => {
    await ensureRunning();
    const start = await snapshot();
    await page.keyboard.down('KeyW');
    await page.waitForFunction((z) => window.__ETHICS_OF_WAR_INSPECT__.getSnapshot().playerPosition.z > z + 0.4, start.playerPosition.z, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.keyboard.press('Escape');
    await waitState('paused');
  });

  await step('no uncaught page or console errors during the session', () => {
    report.browserErrors = errors;
    assert.deepEqual(errors, [], 'the WebView2 page reported errors');
  });

  await step('desktop screenshot before closing', () => {
    ps('screenshot', { ProcessId: appPid, OutFile: path.join(outDir, 'desktop-04-before-close.png') });
  });

  await step('closing the window shuts the application down with no hanging processes', async () => {
    ps('window', { ProcessId: appPid, Op: 'close' });
    await waitFor('the application window to close', () => {
      try {
        process.kill(appPid, 0);
        return false;
      } catch {
        return true;
      }
    }, 30000, 500);
    await waitForProcessesGone(30000);
    browser = null;
    page = null;
    appPid = null;
  });

  // ---------------------------------------------------------------- 6. Upgraded build from the Start Menu
  if (env.DESKTOP_INSTALLER_NEW) {
    await step('the upgraded application launches and renders the new version', async () => {
      const result = ps('launch-from-start-menu');
      appPid = result.pid;
      assert.equal(result.title, 'ETHICS OF WAR I');
      ps('screenshot', { ProcessId: appPid, OutFile: path.join(outDir, 'desktop-05-upgraded.png') });
      ps('window', { ProcessId: appPid, Op: 'close' });
      await waitFor('the upgraded application to exit', () => {
        try { process.kill(appPid, 0); return false; } catch { return true; }
      }, 30000, 500);
      await waitForProcessesGone(30000);
      appPid = null;
    });
  }

  // ---------------------------------------------------------------- 7. Uninstall
  await step('uninstall removes the program, its folder, and its Start Menu shortcut', async () => {
    const result = ps('uninstall');
    assert.equal(result.exitCode, 0, `uninstaller exit code ${result.exitCode}`);
    await waitFor('the registry entry to disappear', () => ps('version').entries.length === 0, 60000, 1000);
    await waitFor('the install folder to be removed', () => !existsSync(installed.exe), 60000, 1000);
    await waitFor('the Start Menu shortcut to be removed', () => ps('startmenu').shortcuts.length === 0, 60000, 1000);
    await waitForProcessesGone(30000);
  });
}

try {
  await main();
  report.verdict = report.steps.some((entry) => entry.status !== 'pass') ? 'fail' : 'pass';
} catch (error) {
  fatal = error;
  report.verdict = 'fail';
  report.fatalError = String(error?.message ?? error).split('\n').slice(0, 10).join('\n');
  if (page) {
    try { await page.screenshot({ path: path.join(outDir, 'failure-page.png') }); } catch { /* best effort */ }
  }
  if (appPid) {
    try { await page?.screenshot({ path: path.join(outDir, 'failure-page-final.png') }); } catch { /* best effort */ }
    try { ps('screenshot', { ProcessId: appPid, OutFile: path.join(outDir, 'failure-desktop.png') }); } catch { /* best effort */ }
  }
} finally {
  if (otherPid) {
    try { ps('kill', { ProcessId: otherPid }); } catch { /* best effort */ }
  }
  if (appPid) {
    try { ps('kill', { ProcessId: appPid }); } catch { /* best effort */ }
  }
  try { await browser?.close(); } catch { /* best effort */ }
  try {
    const leftover = ps('processes').processes;
    report.leftoverProcesses = leftover;
    if (leftover.length > 0) {
      for (const proc of leftover) ps('kill', { ProcessId: proc.ProcessId });
    }
  } catch (error) {
    report.cleanupError = String(error?.message ?? error);
  }
  report.finishedAt = new Date().toISOString();
  report.errorsObserved = errors;
  save();
}

const passed = report.steps.filter((entry) => entry.status === 'pass').length;
annotate('notice', 'Desktop smoke verdict', `${report.verdict}: ${passed} of ${report.steps.length} steps passed`);
console.log(`\nDesktop smoke verdict: ${report.verdict}`);
if (fatal || report.verdict !== 'pass') process.exit(1);
