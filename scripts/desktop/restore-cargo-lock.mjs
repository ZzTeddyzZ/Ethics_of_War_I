#!/usr/bin/env node
/**
 * Reassembles src-tauri/Cargo.lock from the bootstrap check runs published by
 * publish-cargo-lock.mjs for one commit.
 *
 * Usage: node scripts/desktop/restore-cargo-lock.mjs <commit-sha> [--repo owner/name]
 * Requires an authenticated `gh` CLI with read access to the repository.
 */
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sha = process.argv[2];
if (!sha) throw new Error('usage: restore-cargo-lock.mjs <commit-sha> [--repo owner/name]');
const repoIndex = process.argv.indexOf('--repo');
const repo = repoIndex > 0 ? process.argv[repoIndex + 1] : 'ZzTeddyzZ/Ethics_of_War_I';

const gh = (...args) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const runs = JSON.parse(gh(`repos/${repo}/commits/${sha}/check-runs?per_page=100`)).check_runs
  .filter((run) => run.name.startsWith('cargo-lock-bootstrap '));
if (runs.length === 0) throw new Error(`no cargo-lock-bootstrap check runs found for ${sha}`);

const parts = [];
for (const run of runs) {
  const match = run.name.match(/(\d+)\/(\d+)$/);
  const detail = JSON.parse(gh(`repos/${repo}/check-runs/${run.id}`));
  parts.push({ index: Number(match[1]), total: Number(match[2]), text: detail.output.text });
}
parts.sort((a, b) => a.index - b.index);
const total = parts[0].total;
if (parts.length !== total || parts.some((part, i) => part.index !== i + 1)) {
  throw new Error(`incomplete chunk set: have ${parts.length} of ${total}`);
}
const lock = gunzipSync(Buffer.from(parts.map((part) => part.text).join(''), 'base64'));
writeFileSync(path.join(root, 'src-tauri/Cargo.lock'), lock);
console.log(`Restored src-tauri/Cargo.lock (${lock.length} bytes) from ${total} chunk(s) for ${sha}.`);
