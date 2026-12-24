import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const packageJson = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Dev and preview server exposure policy.
 *
 * - Default: bind to loopback only (127.0.0.1). Tauri's `devUrl` points here, and
 *   nothing is exposed to the local network.
 * - ETHICS_OF_WAR_DEV_HOST: interface to bind, for example `0.0.0.0` when a remote
 *   preview proxy must reach the server.
 * - ETHICS_OF_WAR_ALLOWED_HOSTS: comma-separated extra Host header names to accept,
 *   for example one specific preview hostname. Wildcards and `allowedHosts: true`
 *   are intentionally not supported (Vite warns that disabling host validation
 *   exposes the server to DNS rebinding).
 *
 * See https://vite.dev/config/server-options
 */
const devHost = process.env.ETHICS_OF_WAR_DEV_HOST?.trim() || '127.0.0.1';
const extraAllowedHosts = (process.env.ETHICS_OF_WAR_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim())
  .filter((host) => host.length > 0);
const allowedHosts = ['localhost', '127.0.0.1', '[::1]', ...extraAllowedHosts];

for (const host of allowedHosts) {
  if (host.includes('*')) {
    throw new Error(`ETHICS_OF_WAR_ALLOWED_HOSTS does not accept wildcards: "${host}"`);
  }
}

/**
 * Commit identifier shown in the menu so testers can match an installer to source.
 * CI sets ETHICS_OF_WAR_BUILD_COMMIT to the commit under test. GITHUB_SHA is not used:
 * on pull_request events it names the synthetic merge commit, not the PR head.
 */
function resolveBuildCommit(): string {
  const fromEnv = process.env.ETHICS_OF_WAR_BUILD_COMMIT?.trim();
  if (fromEnv) return fromEnv;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  define: {
    // ETHICS_OF_WAR_APP_VERSION is set only by the smoke-test build, so the menu shows the
    // version of the test installer it is packaged in. Release builds use package.json.
    __APP_VERSION__: JSON.stringify(process.env.ETHICS_OF_WAR_APP_VERSION?.trim() || packageJson.version),
    __BUILD_COMMIT__: JSON.stringify(resolveBuildCommit()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  resolve: {
    dedupe: ['@babylonjs/core', '@babylonjs/havok'],
  },
  server: {
    host: devHost,
    port: 5173,
    strictPort: true,
    allowedHosts,
  },
  preview: {
    host: devHost,
    port: 4173,
    allowedHosts,
  },
  build: {
    target: 'es2022',
  },
});
