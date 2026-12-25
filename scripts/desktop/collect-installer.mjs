#!/usr/bin/env node
/**
 * Verifies the NSIS installer produced by `tauri build`, copies it under a
 * traceable name, and writes a build record next to it.
 *
 * Usage:
 *   node scripts/desktop/collect-installer.mjs --out <dir>
 *       Release-style artifact named with the application version and the short commit.
 *   node scripts/desktop/collect-installer.mjs --out <dir> --version <x.y.z> --upgrade-test
 *       Test-only installer built with a bumped version and the smoke test's DevTools
 *       endpoint, used to check upgrades and drive in-app checks. Never published as a release.
 *
 * Environment (GitHub Actions sets these; they are optional locally):
 *   SOURCE_SHA (PR head; falls back to GITHUB_SHA), GITHUB_REF, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_SERVER_URL,
 *   GITHUB_REPOSITORY, GITHUB_OUTPUT
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const outDir = path.resolve(root, flag('--out') ?? 'desktop-artifacts');
const upgradeTest = args.includes('--upgrade-test');

const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = flag('--version') ?? packageJson.version;

const tauriConfig = JSON.parse(readFileSync(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8'));
const identifier = tauriConfig.identifier;

const sourceCommit =
  process.env.SOURCE_SHA ?? process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const shortCommit = sourceCommit.slice(0, 7);
const engineCommit = execFileSync('git', ['-C', 'vendor/ethics-i-engine', 'rev-parse', 'HEAD'], {
  cwd: root,
  encoding: 'utf8',
}).trim();

const bundleDir = path.join(root, 'src-tauri/target/release/bundle/nsis');
if (!existsSync(bundleDir)) {
  throw new Error(`NSIS bundle folder not found: ${bundleDir}. Did "tauri build" run with the nsis target?`);
}
const candidates = readdirSync(bundleDir).filter((name) => name.endsWith('-setup.exe') && name.includes(`_${version}_`));
if (candidates.length !== 1) {
  throw new Error(
    `expected exactly one ${version} installer in ${bundleDir}, found ${candidates.length}: ${readdirSync(bundleDir).join(', ')}`,
  );
}
const source = path.join(bundleDir, candidates[0]);

const suffix = upgradeTest ? `${version}-upgrade-test` : version;
const installerName = `Ethics-of-War-I-${suffix}-${shortCommit}-x64-setup.exe`;
mkdirSync(outDir, { recursive: true });
const destination = path.join(outDir, installerName);
copyFileSync(source, destination);

const sha256 = createHash('sha256').update(readFileSync(destination)).digest('hex');
const runUrl =
  process.env.GITHUB_RUN_ID && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : 'local build (no workflow run)';

const record = [
  'Ethics of War I: Windows installer build record',
  '',
  `Application version : ${version}${upgradeTest ? '  (TEST-ONLY build: bumped version, WebView2 DevTools endpoint enabled for the smoke test; not a release)' : ''}`,
  `Bundle identifier   : ${identifier}`,
  `Source commit       : ${sourceCommit}`,
  `Git ref             : ${process.env.GITHUB_REF ?? 'local'}`,
  `Engine submodule    : vendor/ethics-i-engine @ ${engineCommit}`,
  `Workflow run        : ${runUrl}${process.env.GITHUB_RUN_ATTEMPT ? ` (attempt ${process.env.GITHUB_RUN_ATTEMPT})` : ''}`,
  `Build date (UTC)    : ${new Date().toISOString()}`,
  `Installer           : ${installerName}`,
  `Installer SHA-256   : ${sha256}`,
  `Installer format    : NSIS, x64, per-user install (no administrator prompt)`,
  `WebView2 runtime    : downloadBootstrapper, silent (needs internet only where WebView2 is missing)`,
  `Signing             : unsigned (Windows SmartScreen will warn on first run)`,
  '',
].join('\n');
writeFileSync(path.join(outDir, upgradeTest ? `BUILD-INFO-${suffix}.txt` : 'BUILD-INFO.txt'), record);

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    [
      `version=${version}`,
      `short_commit=${shortCommit}`,
      `installer=${installerName}`,
      `sha256=${sha256}`,
      '',
    ].join('\n'),
  );
}

console.log(`Installer verified and copied: ${installerName}`);
console.log(`SHA-256: ${sha256}`);
