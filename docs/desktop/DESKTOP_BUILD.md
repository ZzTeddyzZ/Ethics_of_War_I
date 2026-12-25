# Windows desktop build (Tauri 2, NSIS)

Status: **M0.5 in review. Not accepted.** The installer pipeline and the packaged-application smoke test exist and have run on GitHub's Windows runner. The verification record below states what each run showed. Nothing is desktop-accepted until a human has run the installer on a real Windows PC (see Verification record).

## What ships

One Windows x64 NSIS installer, built from the same TypeScript source and the same `dist/` bundle as the browser build:

```
TypeScript source + Ethics I Engine (pinned submodule)
  → Vite build (dist/)
  → Tauri 2 shell (src-tauri/, Rust, no game logic)
  → NSIS installer (Ethics-of-War-I-<version>-<commit>-x64-setup.exe)
```

## Commands

| Command | Where | What it does |
| --- | --- | --- |
| `npm run dev` | any | Browser development server on `127.0.0.1:5173` |
| `npm run build` | any | Browser production bundle in `dist/` |
| `npm test` | any | Headless unit tests |
| `npm run test:browser` | any | Playwright acceptance checks against `dist/` |
| `npm run desktop:dev` | Windows (or any host with Rust and Tauri prerequisites) | Tauri window running the Vite dev server, with hot reload. **Not yet run.** `beforeDevCommand` is `npm run dev`, which binds `127.0.0.1` by default (loopback), so `devUrl` matches. |
| `npm run desktop:build` | Windows | Builds `dist/`, then the NSIS installer in `src-tauri/target/release/bundle/nsis/` |

## Decisions

| Area | Decision | Reason | Revisit when |
| --- | --- | --- | --- |
| Identifier | `com.confluencefoundry.ethicsofwar1` (provisional) | Stable reverse-DNS id; upgrades depend on it | **Before any public release.** Changing it breaks upgrades. Owner to confirm. |
| Publisher / copyright | `Confluence Foundry` (provisional) | Shown in Add/Remove Programs | Owner to confirm the legal name |
| Install mode | NSIS `currentUser` | No administrator prompt; per-user install suits beta testers | If machine-wide install is needed |
| WebView2 | `downloadBootstrapper`, silent | Keeps the installer small. Windows 10 1803+ and Windows 11 include WebView2. | If testers lack internet access on machines without WebView2, switch to an offline or embedded bootstrapper |
| Frontend source | `frontendDist: ../dist` (embedded) | The production app must not depend on a running Vite server | Never for production |
| Dev URL | `http://127.0.0.1:5173` | Loopback only, matching the Vite server policy | — |
| CSP | Restrictive: `'self'`, `wasm-unsafe-eval` for Havok, `'unsafe-inline'` styles only | Limits injected script; no remote origins | If Babylon or Havok needs more; tighten, do not loosen silently |
| Native surface | `core:default` only; no plugins, no filesystem, shell, or network | Minimal permissions until a game requirement exists | Add per requirement, with a written reason |
| Version | `package.json` is the single source (`"version": "../package.json"`) | One place to bump | — |
| Signing | Unsigned | No certificate yet. SmartScreen will warn on first run. | Before wider beta distribution |
| Icon | Temporary, generated from `src-tauri/icon-source/app-icon-1024.png` | Placeholder branding is acceptable for M0.5 | Polished branding later |
| Rust deps | Exact pins (`=2.13.1`, `=2.8.1`). `Cargo.lock` **not yet committed**: CI generates it (see Workflow) | Reproducible builds once committed | On each Tauri upgrade, with a full desktop run |
| Vite dev server host | Loopback by default (`127.0.0.1`). Extra hosts only by `ETHICS_OF_WAR_ALLOWED_HOSTS` (explicit, no wildcards). `allowedHosts: true` is not used. | Tauri dev needs loopback; the Arena preview needs an explicit host, and wildcards allow DNS rebinding (Vite server-options guidance) | When a new preview host is needed |

## Artifact naming and traceability

Tauri writes `Ethics of War I_<version>_x64-setup.exe`. The workflow copies it to a name that includes the version and the short commit, because a plain product name cannot identify the source commit:

`Ethics-of-War-I-<version>-<shortcommit>-x64-setup.exe`

This is a deliberate deviation from the `Ethics of War I-Setup.exe` name in the brief. Spaces in artifact file names are awkward in download links and scripts. The owner can ask for a different scheme.

Each artifact includes a `BUILD-INFO.txt` with: application version, bundle identifier, source commit, engine submodule commit, git ref, workflow run URL and attempt, build date (UTC), installer name, and SHA-256. The application shows the same version and short commit in its menu (**Build** row), so a tester can match what is installed to what was built.

**Source commit on pull requests.** GitHub's `GITHUB_SHA` on a `pull_request` event is a synthetic merge commit, not the PR head. The workflow therefore sets `SOURCE_SHA` and `ETHICS_OF_WAR_BUILD_COMMIT` to the PR head commit (`github.sha` on pushes). Installer names, BUILD-INFO, the smoke report, and the menu all use that value. An earlier run recorded the merge commit in the menu; that was a defect and is fixed in `vite.config.ts` and the workflow.

Artifacts are uploaded to the workflow run. **No GitHub Release is created.** Releases come with a later workflow.

Two installers are built per run:

- **Release installer** (`Ethics-of-War-I-<version>-<commit>-x64-setup.exe`): the artifact that would ship. It has no debugging port.
- **Test-only upgrade installer** (`Ethics-of-War-I-<version>-upgrade-test-<commit>-x64-setup.exe`, bumped patch version, uploaded to the smoke-artifact set): built with `tests/desktop/make-test-config.mjs`. It enables the WebView2 DevTools endpoint and sets the frontend version to its own. It is never published. The smoke test uses it for in-app checks.

## Workflow

`.github/workflows/desktop-build.yml`, `windows-latest`, triggered by pull requests to `main`, pushes to `main`, and manual dispatch.

1. **build**: recursive submodule checkout; Node 22; stable Rust; `npm ci`; typecheck, unit tests, the browser bundle, and the browser acceptance checks; `tauri build` (NSIS); verify and record the release installer; build the test-only upgrade installer; upload artifacts.
2. **smoke**: a fresh Windows runner installs the release installer silently, then upgrades in place to the test-only build, runs in-app checks on it, launches it from the Start Menu, and uninstalls. See below.

Actions are pinned to Node 24 majors: `checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8` (each declares `runs.using: node24`).

**`Cargo.lock` policy.** If `src-tauri/Cargo.lock` is committed, the build uses `--locked`. Until it is, the build generates it and does two things. It uploads it as an artifact, which the development sandbox cannot download. It also publishes it as gzip+base64 chunks in neutral check-run outputs on the PR head commit (`scripts/desktop/publish-cargo-lock.mjs`). `scripts/desktop/restore-cargo-lock.mjs <sha>` reassembles it. The lockfile must be committed from that output; the publish step then stops running.

## Packaged-application smoke test

`tests/desktop/smoke.mjs` (driver) and `tests/desktop/win32.ps1` (Windows helper). It drives the **installed** packages through the Windows shell, and the in-app checks through the WebView2 DevTools protocol on the test-only build.

| Phase | Steps |
| --- | --- |
| 1. Release install | Clean machine state; silent install exits 0; one registry entry with the expected version and install folder; Start Menu shortcut targets the executable; Start Menu launch shows a window titled `ETHICS OF WAR I`; screenshot; closing exits with no processes left |
| 2. Upgrade | Silent upgrade of the same identifier to the test-only build (bumped version) replaces the version in the same folder; one Start Menu shortcut |
| 3. In-app (test-only build) | Direct launch with the DevTools endpoint; page attaches; first-render screenshot; packaged bundle in `?inspect=1` starts the engine; WebGL 2 available; Havok initialised; sampled colour variety (not blank or white); the menu shows the upgraded version and the source commit; Start enters play and captures the pointer (or falls back to drag); WASD; mouse aim; Space jump and landing; Escape pauses and clears held input; stale held key across pause and resume (as in the browser suite); a fresh press moves again; window deactivation (minimise) and restore; maximize/restore; resize to 1100×640; still responsive; no page or console errors; closing shuts down with no processes left |
| 4. Start Menu | Launch of the upgraded build from the Start Menu; screenshot; close |
| 5. Uninstall | Uninstaller exits 0; registry entry, install folder, Start Menu shortcut, and processes are gone |

Each step writes a status to `desktop-smoke-report.json` (uploaded with the screenshots). Failures are also written as GitHub annotations, so they can be read through the REST API even when log downloads fail. The first failing step stops the run, because later steps depend on it.

Focus loss is produced by **minimising the game window** and restoring it, not by switching to another application. On a non-interactive CI session Windows' foreground lock prevents `AppActivate` from moving focus to another app (run 51684965525), so that route was abandoned. The helper confirms the game window actually lost activation before the game is judged; if it did not, the step fails as a harness problem. A switch to a separate application, with real focus stealing and multiple monitors, remains a human check.

### Test-only mechanisms (not product behaviour)

- **DevTools endpoint.** The test-only build sets `additionalBrowserArgs` on its window: `--remote-debugging-port=9222`, plus the software-GL switches. This is set in `tests/desktop/make-test-config.mjs`, not in the shipped `tauri.conf.json`. It is necessary because the environment variable `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` does not reach WebView2 here: wry passes its own default browser arguments, which take precedence (run 51676941230). The release installer has no debugging port.
- **Software GL.** GitHub's runner has no GPU, so the test build uses SwiftShader WebGL. Rendering checks therefore cannot judge real-GPU behaviour.
- **Version override.** The test build sets `ETHICS_OF_WAR_APP_VERSION` so the frontend bundle reports the version of the installer it is packaged in.
- **Snapshot.** The state snapshot needs `?inspect=1`, as in the browser build. The smoke test navigates to that URL after the first render, so the packaged bundle is otherwise unchanged.
- **Stale-key check.** The sequence matches `tests/browser/run.mjs`. Playwright sends the second key-down with `autoRepeat: true`, so `event.repeat` is true.
- **Content security.** The application's CSP is unchanged. The smoke helper decodes its screenshot without `fetch()`, because `connect-src 'self' ipc:` correctly blocks `data:` URLs.

## Verification record

Each line states what was observed. Evidence is grouped by category, and each category is verified only as far as its line says.

| Evidence category | Result | Source |
| --- | --- | --- |
| Source inspected (Tauri config, capabilities, CSP, Cargo pins, Vite allowlist) | Done | This branch |
| `tauri.conf.json` loads in the pinned CLI (2.13.1) | Done | Local, Linux, no Rust |
| Vite dev server host policy | Done: default accepts `localhost` and rejects a foreign host. With `ETHICS_OF_WAR_DEV_HOST=0.0.0.0` and `ETHICS_OF_WAR_ALLOWED_HOSTS=<preview host>`, the preview host returns 200, another `*.e2b.app` host returns 403, and the server listens on `0.0.0.0`. | Local, Linux |
| Typecheck, unit tests (18), production build, browser acceptance (7) | Passed on the final tree (`npm run verify`) | Local, Linux, headless Chromium with SwiftShader |
| Verify workflow | Passed on the PR head (`2fd6975`), run [51696028358](https://github.com/ZzTeddyzZ/Ethics_of_War_I/actions/runs/51696028358) | GitHub, Ubuntu |
| Rust shell compile, Cargo.lock committed, `--locked` build | Passed: the build used the committed lockfile, and the bootstrap step was skipped | Windows runner, same run |
| NSIS installer build and recording (SHA-256, BUILD-INFO) | Passed. Artifact `ethics-of-war-i-windows-x64-0.1.0-2fd6975`, named with the PR head commit | Windows runner, same run |
| Packaged-app smoke test on the test-only build | **33 of 33 steps passed** on `windows-latest` (software WebGL, 1024×768 display). Coverage listed below. | Windows runner, same run (`desktop-smoke-report-0.1.0-2fd6975` artifact) |
| Packaged-app smoke test on the **shipped** release binary | Install, registry, Start Menu shortcut, Start Menu launch, window title, screenshot, close, and no lingering processes passed. The in-app checks ran on the test-only build (see below). | Same run |
| Human testing on a real Windows PC with a GPU | **Not done** | Owner or testers |

### What the 33 smoke steps covered

1. **Release installer (shipped binary):** clean machine state; silent install exits 0; one registry entry with the expected version and install folder; Start Menu shortcut targets the executable; Start Menu launch shows a window titled `ETHICS OF WAR I`; screenshot; closing exits with no processes left.
2. **Upgrade over the same identifier:** silent upgrade from the release version to the test-only build (bumped patch version) in the same folder, with one Start Menu shortcut.
3. **In-app checks on the test-only build:** the page attaches over DevTools; the first render is captured; the packaged bundle in inspection mode starts the engine; WebGL 2 is available; Havok initialises; the rendered frame has more than 50 distinct sampled colours; the menu shows the upgraded version and the PR head commit; Start enters play; WASD moves the player; mouse aim changes yaw and pitch; Space jumps and lands; Escape pauses and clears held input; a key held across pause and resume, followed by an auto-repeat, does not re-arm movement; a fresh press moves again; window deactivation (minimise) pauses or disables input, and restoring the window returns focus; maximise and restore resize the page in the same direction as the window; resizing to 1100×640 resizes the page; the game stays responsive; no page or console errors; closing shuts the application down with no processes left.
4. **Start Menu launch of the upgraded build**, screenshot, close.
5. **Uninstall:** exit 0; registry entry, install folder, Start Menu shortcut, and processes are gone.

### Problems found by CI and fixed on this branch

Each item below was found by a CI run, not by reasoning alone:

- Installer lookup missed the nested artifact folder (run `51672360576`).
- Registry paths carried quotes and stray separators (run `51674066827`).
- `GITHUB_SHA` on pull requests is the merge commit, so the artifact name, the menu, and the Cargo.lock bootstrap named the wrong commit (run `51675203658`). The PR head is now used throughout.
- `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` does not reach WebView2 in this app, because wry supplies its own arguments (run `51676941230`). The debugging port is now set only on the test-only build.
- The colour check's `fetch(data:)` is correctly blocked by the application's CSP. The helper now decodes without `fetch`.
- The menu showed `v0.1.0` in the upgraded test build, and the merge commit. Fixed in `vite.config.ts` and the workflow.
- The stale-key check pressed W for the first time after resume, so it tested the wrong thing. It now follows the browser suite.
- Focus loss: `AppActivate` cannot move focus from a non-interactive session (foreground lock). Focus loss is now produced by minimising the game window, with a helper window present, and focus is regained with thread attachment or a title-bar click. Each step checks the foreground window.
- `Process.MainWindowHandle` returned a 16×16 window of the game after the focus steps. The game's main window is now found by enumeration.
- The maximise check assumed a 200 px change. The check now compares direction in both dimensions against the window.

## Known limitations

- **The in-app checks ran on a test-only build, not the shipped binary.** The shipped release installer passed the install, Start Menu, close, and upgrade-source checks. The test-only build differs only in its window's browser arguments (DevTools port and software GL) and its version string.
- **Software WebGL.** The runner has no GPU. Rendering checks prove the packaged app draws non-blank frames with WebGL 2 and Havok, not real-GPU performance or visual quality.
- **Focus loss is by minimise and restore.** Switching to a separate application (Alt-Tab), real focus stealing, and multi-monitor behaviour are not covered by CI. They remain human checks.
- **Display.** The runner's display is 1024×768, and the default window is 1280×720. The maximise check accounts for this, but it is still a single display configuration.
- **Not yet verified in the packaged WebView2:** which of the bundled assets it requests. See the bundle-size section.
- **Unsigned.** Windows SmartScreen will warn. Testers must choose "More info" then "Run anyway".
- **WebView2 bootstrapper** needs internet access on machines without WebView2.
- **Single window, no update channel.** There is no auto-update. Testers reinstall manually.
- **Temporary icon and provisional identifier and publisher** (see Decisions).
- **Artifacts are not downloadable from the development sandbox** (its Azure download path fails), so the installer and report were checked through the run's jobs, annotations, and artifact list, not by opening the files.
- **Human-only checks remain.** Visual quality, real GPU performance, feel of input, and behaviour with real focus stealing and multiple monitors are not covered by automation.

## Bundle-size observation (not optimised in M0.5)

Measured on the browser build in the development sandbox (`dist/`, Vite 7.3.8, Babylon.js 9.40.0, Havok 1.3.14). **The packaged WebView2 has not been checked for which of these files it requests**; that is open (see Known limitations).

- `dist/` total: about 6.3 MB across 171 files.
- Main application chunk: 2,962.95 kB (1,194.24 kB gzip). Vite warns above 500 kB.
- Emitted Havok WebAssembly: `HavokPhysics-*.wasm`, 2,094,563 bytes. Vite emits it because `@babylonjs/havok` references it with `new URL(..., import.meta.url)`.
- During startup and a short play session in headless Chromium, the browser requested **27 of 169** JavaScript chunks. **No `.wasm` file was requested.** Havok runs from the engine's embedded data (`havokWasm.data.ts`), so the emitted `.wasm` appears unused in this flow.
- The other 142 chunks are lazily imported Babylon.js modules (shaders and materials) that this scene did not need. Some may be needed by other features, so they are not removed.

Decision for M0.5: keep everything the build emits. Removing the `.wasm` or the chunks means changing how Vite treats Babylon and Havok, which is a risky bundling change outside this milestone. The installer size is recorded in each run's BUILD-INFO. Revisit before M1 closes, with a measured list of which emitted files each feature needs.
