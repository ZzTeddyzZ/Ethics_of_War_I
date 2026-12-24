/**
 * Build identity injected by Vite (see `vite.config.ts`). Testers can compare the
 * label shown in the menu with the installer name and the workflow's BUILD-INFO
 * file to confirm exactly which source produced the build they are running.
 */
declare const __APP_VERSION__: string;
declare const __BUILD_COMMIT__: string;
declare const __BUILD_TIME__: string;

export const APP_VERSION: string = __APP_VERSION__;
export const BUILD_COMMIT: string = __BUILD_COMMIT__;
export const BUILD_TIME: string = __BUILD_TIME__;

/** Short human-readable identity, for example `v0.1.0 · 3f2a9c1`. */
export function formatBuildLabel(): string {
  const commit = BUILD_COMMIT === 'unknown' ? 'unknown commit' : BUILD_COMMIT.slice(0, 7);
  return `v${APP_VERSION} · ${commit}`;
}
