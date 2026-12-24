#!/usr/bin/env node
/**
 * Writes a Tauri configuration override for the TEST-ONLY upgrade installer.
 *
 * Why this exists: the smoke test drives the packaged WebView2 through the DevTools
 * protocol. The shipped configuration must not expose a debugging port. wry passes its own
 * default browser arguments on Windows, and those take precedence over the
 * WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS environment variable (observed in CI, run 51676941230:
 * WebView2 child processes had no remote-debugging flag). The window's `additionalBrowserArgs`
 * is the supported way to set them, and it applies only to the build produced from this file.
 *
 * The override repeats the complete window object, because Tauri's config merge replaces
 * arrays rather than merging them. Usage:
 *   node tests/desktop/make-test-config.mjs --out <file> [--version <x.y.z>]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const out = flag('--out');
if (!out) throw new Error('usage: make-test-config.mjs --out <file> [--version <x.y.z>]');

// wry's default flags, kept, plus the test-only debugging and software-GL switches.
const BROWSER_ARGS = [
  '--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection',
  '--remote-debugging-port=9222',
  '--remote-allow-origins=*',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
].join(' ');

const tauriConfig = JSON.parse(readFileSync(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8'));
const windows = tauriConfig.app.windows.map((window) => ({ ...window, additionalBrowserArgs: BROWSER_ARGS }));

const override = { app: { windows } };
const version = flag('--version');
if (version) override.version = version;

mkdirSync(path.dirname(path.resolve(root, out)), { recursive: true });
writeFileSync(path.resolve(root, out), `${JSON.stringify(override, null, 2)}\n`);
console.log(`Wrote test-only configuration override: ${out}${version ? ` (version ${version})` : ''}`);
