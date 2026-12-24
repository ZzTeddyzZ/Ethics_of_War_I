#!/usr/bin/env node
/**
 * Bootstrap helper, used only while src-tauri/Cargo.lock is not committed.
 *
 * Build artifacts are not readable outside GitHub, so the generated lockfile is
 * published as neutral check-run outputs on the same commit: gzip, base64, split
 * into chunks that fit the check-run text limit. Anyone with repository read access
 * can reassemble it with scripts/desktop/restore-cargo-lock.mjs. The lockfile is
 * then committed on the branch and this step stops running.
 *
 * Requires GH_TOKEN, GITHUB_REPOSITORY and SOURCE_SHA (the PR head, not the merge commit) and the
 * `checks: write` permission.
 */
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const lockPath = path.join(root, 'src-tauri/Cargo.lock');
if (!existsSync(lockPath)) throw new Error(`no lockfile at ${lockPath}`);

const repo = process.env.GITHUB_REPOSITORY;
const sha = process.env.SOURCE_SHA || process.env.GITHUB_SHA;
if (!repo || !sha) throw new Error('GITHUB_REPOSITORY and SOURCE_SHA (or GITHUB_SHA) are required');

const encoded = gzipSync(readFileSync(lockPath)).toString('base64');
const CHUNK = 60000; // GitHub check-run output text is limited to 65,535 characters.
const chunks = [];
for (let i = 0; i < encoded.length; i += CHUNK) chunks.push(encoded.slice(i, i + CHUNK));

chunks.forEach((text, index) => {
  const payload = {
    name: `cargo-lock-bootstrap ${index + 1}/${chunks.length}`,
    head_sha: sha,
    status: 'completed',
    conclusion: 'neutral',
    output: {
      title: `Cargo.lock chunk ${index + 1} of ${chunks.length}`,
      summary: `Bootstrap transfer of the generated src-tauri/Cargo.lock (gzip + base64). Reassemble with scripts/desktop/restore-cargo-lock.mjs. Chunk ${index + 1} of ${chunks.length}, ${text.length} characters.`,
      text,
    },
  };
  execFileSync('gh', ['api', '--method', 'POST', `repos/${repo}/check-runs`, '--input', '-'], {
    input: JSON.stringify(payload),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
});

console.log(`Published Cargo.lock as ${chunks.length} check-run chunk(s) for ${sha}.`);
