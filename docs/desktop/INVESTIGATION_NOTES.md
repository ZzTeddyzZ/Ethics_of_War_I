# Desktop build: investigation notes

Chronology of problems found while bringing up the Windows build, including failed attempts. Kept so the decision documents stay short. Each entry names the evidence. Items are ordered by time.

## Problems found by CI and fixed

Each item was found by a CI run, not by reasoning alone:

- **Installer lookup** missed the nested artifact folder (run `51672360576`).
- **Registry paths** carried quotes and stray separators (run `51674066827`).
- **Merge commit named as source.** `GITHUB_SHA` on pull requests is the synthetic merge commit, so the artifact name, the menu, and the lockfile bootstrap named the wrong commit (run `51675203658`). The PR head is now used throughout.
- **DevTools arguments.** `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` does not reach WebView2 in this app, because wry supplies its own arguments (run `51676941230`). The debugging port is now set only on the test-only build.
- **Colour check.** `fetch(data:)` is correctly blocked by the application's CSP (`connect-src 'self' ipc:`). The helper now decodes the screenshot without `fetch`.
- **Menu version and commit.** The upgraded test build showed `v0.1.0` and the merge commit. Fixed in `vite.config.ts` and the workflow.
- **Stale-key check.** It pressed W for the first time after resume, so it tested the wrong thing. It now follows the browser suite.
- **Focus-loss method.** `AppActivate` cannot move focus from a non-interactive session (foreground lock). Focus loss is now produced by minimising the game window, with a helper window present. Focus is regained with thread attachment, then a title-bar click. Each step checks the foreground window.
- **Main window lookup.** `Process.MainWindowHandle` returned a 16×16 window of the game after the focus steps. The main window is now found by enumeration.
- **Maximise check.** It assumed a 200 px change. It now compares direction in both dimensions against the window.

## Focus restoration: investigation of the blur path (after `04f8f09`)

Question: when the game window loses focus, does the game pause and stop taking input?

1. **Code reading.** `src/game/app.ts` handled `blur` by calling `input.setEnabled(false)` only, and only when the runtime was `running`. The runtime stayed `running`. Pointer-capture loss, by contrast, calls `runtime.pause()` in `createFirstPersonEngine.ts`. So the blur path had no pause.
2. **Why CI did not show it.** Minimising a pointer-locked window also loses capture, which pauses the game. The smoke assertion accepted "paused **or** input disabled", so the capture pause satisfied it. The earlier pass (run `51698038095`) cannot be attributed to the blur path.
3. **Fix** (`28a2e87`). A pure function, `pauseForWindowBlur`, pauses a running game and disables input. Blur calls it. The assertion now requires both conditions. Unit tests cover running, paused, and pre-start/disposed states.
4. **Result.** Desktop run `51701066376` (`28a2e87`) and run `51702454407` (`f7e4ee4`): the smoke job succeeded, so the tightened step passed.

Limits: this exercises minimise, not Alt+Tab. The browser suite has no separate blur check; the packaged smoke test is the evidence.

## Failed attempts (do not retry as described)

| Attempt | Outcome | Evidence |
| --- | --- | --- |
| Move focus to another app with `AppActivate` | Blocked by the foreground lock in a non-interactive session. Abandoned. | Run `51684965525` |
| Plain `SetForegroundWindow` to the game | Blocked by the foreground lock. | Helper comment in `tests/desktop/win32.ps1` |
| Read the game window from `Process.MainWindowHandle` | Returned a 16×16 window, not the game. Replaced by enumeration. | Commit `2fd6975` |
| Set `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` for the DevTools port | Not passed to WebView2 (wry supplies its own arguments). Replaced by `additionalBrowserArgs` in the test-only config. | Run `51676941230` |
| Decode the colour check screenshot with `fetch(data:)` | Blocked by the application's CSP. Decoded in-process instead. | Commit `08fb3b7` |
| `gh repo view --json visibility` | Field unknown in this `gh` version. `isPrivate` used instead (`false`: repository is public). | Session command |

## Sandbox limits (environment, not product)

- **Artifact downloads fail.** `gh run download` for the smoke report of `51698038095` and the release artifact of `51702454407` failed with EOF or "error downloading" from the Azure blob host. The job logs endpoint fails the same way. The artifacts API still lists names, sizes, and digests, and the job and step conclusions are readable. So `BUILD-INFO.txt`, the smoke report, and the installer's SHA-256 have not been read from the sandbox.
- **Playwright browser download fails.** `npx playwright install` cannot reach its CDN. Local `npm run test:browser` therefore cannot run in this sandbox; the browser acceptance checks are evidenced by CI only.
- **No Cargo in the sandbox.** The Rust build is verified by the Windows runner only.

## Lockfile bootstrap (removed in `f7e4ee4`)

Before the lockfile was committed, the build generated `src-tauri/Cargo.lock` and published it as gzip+base64 chunks in check-run outputs (`scripts/desktop/publish-cargo-lock.mjs`), which `scripts/desktop/restore-cargo-lock.mjs` reassembled. That was needed because artifacts could not be downloaded from the sandbox. The lockfile is committed (`eebea4b`), so both scripts, the non-`--locked` fallback, and `checks: write` were removed after a green run (`51701066376`).
