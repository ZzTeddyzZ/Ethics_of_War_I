# Windows desktop build (Tauri 2, NSIS)

Status: **M0.5 in review. Not accepted.** The installer is built and the packaged app is smoke-tested on GitHub's Windows runner (commit `f7e4ee4`). No human has run the installer on a real Windows PC. Each claim, with its mark, is in [ACCEPTANCE_RECORD.md](ACCEPTANCE_RECORD.md). Investigation history is in [INVESTIGATION_NOTES.md](INVESTIGATION_NOTES.md).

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
| `npm run test:browser` | any with Chromium | Playwright acceptance checks against `dist/` |
| `npm run desktop:dev` | Windows | Tauri window over the Vite dev server. **Not yet run.** |
| `npm run desktop:build -- -- --locked` | Windows | Builds `dist/`, then the NSIS installer in `src-tauri/target/release/bundle/nsis/`. `--locked` fails the build if `src-tauri/Cargo.lock` does not match `Cargo.toml`. |

## Decisions

| Area | Decision | Reason | Revisit when |
| --- | --- | --- | --- |
| Identifier | `com.confluencefoundry.ethicsofwar1` (provisional) | Stable reverse-DNS id; upgrades depend on it | **Before any public release.** Changing it breaks upgrades. Owner to confirm. |
| Publisher / copyright | `Confluence Foundry` (provisional) | Shown in Add/Remove Programs | Owner to confirm the legal name |
| Install mode | NSIS `currentUser` | No administrator prompt; suits beta testers | If a machine-wide install is needed |
| WebView2 | `downloadBootstrapper`, silent | Keeps the installer small. Windows 10 1803+ and Windows 11 include WebView2. | If testers lack internet access on machines without WebView2 |
| Frontend source | `frontendDist: ../dist` (embedded) | The production app must not depend on a running Vite server | Never for production |
| CSP | `'self'`, `wasm-unsafe-eval` for Havok, `'unsafe-inline'` styles only | Limits injected script; no remote origins | Tighten, do not loosen silently |
| Native surface | `core:default` only; no plugins, filesystem, shell, or network | Minimal permissions until a game requirement exists | Add per requirement, with a written reason |
| Window focus | Window blur **pauses the game and disables input**. Losing pointer capture also pauses (engine behaviour). | Simulation must not run while the player is elsewhere; the pause menu then offers Resume | Revisit when M1 adds its own pause/encounter states |
| Version | `package.json` is the single source | One place to bump | — |
| Signing | Unsigned | No certificate yet. SmartScreen warns on first run. | Before wider beta distribution |
| Icon | Temporary, generated from `src-tauri/icon-source/app-icon-1024.png` | Placeholder branding is acceptable for M0.5 | Polished branding later |
| Rust deps | Exact pins (`tauri =2.13.1`, `tauri-build =2.8.1`). `src-tauri/Cargo.lock` is committed and every build uses `--locked`. | Reproducible builds | On each Tauri upgrade, with a full desktop run |
| Vite dev host | Loopback by default. Extra hosts only via `ETHICS_OF_WAR_ALLOWED_HOSTS` (explicit, no wildcards). `allowedHosts: true` is not used. | Wildcards allow DNS rebinding | When a new preview host is needed |
| Distribution | GitHub Actions artifacts only. **No public GitHub Release.** | The owner decides when a release exists | When the owner asks for a release workflow |

## Artifact naming and provenance

Tauri writes `Ethics of War I_<version>_x64-setup.exe`. The workflow copies it to a name with the version and short commit, because a plain product name cannot identify the source:

`Ethics-of-War-I-<version>-<shortcommit>-x64-setup.exe`

The uploaded artifact is `ethics-of-war-i-windows-x64-<version>-<shortcommit>`. This deviates from the product-name scheme in the original brief, because spaces in file names are awkward in links and scripts.

Each installer ships with `BUILD-INFO.txt`, which records: application version, source commit (the PR head, not the synthetic merge commit), engine submodule commit, git ref, workflow run URL and attempt, build date (UTC), installer name, and SHA-256. The application's menu (**Build** row) shows the same version and short commit.

**Provenance of the current build (commit `f7e4ee4`):**

| Field | Value | Where it can be checked |
| --- | --- | --- |
| Application version | `0.1.0` | `package.json`; artifact name |
| Source commit | `f7e4ee4` (PR head) | Artifact name; workflow run head SHA |
| Workflow run | [51702454407](https://github.com/ZzTeddyzZ/Ethics_of_War_I/actions/runs/51702454407) (Build NSIS installer, `success`) | GitHub Actions |
| Artifact | `ethics-of-war-i-windows-x64-0.1.0-f7e4ee4`, zip digest `sha256:37cd648e88aa15f608f833a4152bec391ba3ca6920f20b5414104ad561f596f5`, 3,891,158 bytes, retained 30 days | Artifacts API (digest of the zip, not of the installer) |
| Installer SHA-256 and build date (UTC) | **Inside `BUILD-INFO.txt` in the artifact. Not read in the development sandbox** (artifact downloads are blocked there). | Download the artifact from the run page |

Two installers are built per run:

- **Release installer** (`Ethics-of-War-I-<version>-<commit>-x64-setup.exe`): the artifact that would ship. It has no debugging port.
- **Test-only upgrade installer** (`Ethics-of-War-I-<version>-upgrade-test-<commit>-x64-setup.exe`, bumped patch version): built with `tests/desktop/make-test-config.mjs`. It enables the WebView2 DevTools endpoint and software GL. It is uploaded to the smoke-artifact set, never published, and is used only for in-app checks.

## Workflow

`.github/workflows/desktop-build.yml`, `windows-latest`, on pull requests to `main`, pushes to `main`, and manual dispatch. Permissions: `contents: read`.

1. **build**: recursive submodule checkout; Node 22; stable Rust; `npm ci`; typecheck, unit tests, browser bundle; `npm run desktop:build -- -- --locked`; record the release installer; build the test-only upgrade installer; upload artifacts.
2. **smoke**: a fresh Windows runner installs the release installer silently, upgrades in place to the test-only build, runs the in-app checks, launches from the Start Menu, and uninstalls. See below.

A separate **Verify** workflow runs the typecheck, tests, build, and browser acceptance checks on Ubuntu.

Actions are pinned to Node 24 majors: `checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`.

## Packaged-application smoke test

`tests/desktop/smoke.mjs` (driver) and `tests/desktop/win32.ps1` (Windows helper). It drives the **installed** packages through the Windows shell, and the in-app checks through the WebView2 DevTools protocol on the test-only build. The driver exits non-zero unless every step passes.

| Phase | Steps |
| --- | --- |
| 1. Release install | Silent install; registry entry with the expected version and folder; Start Menu shortcut; Start Menu launch shows window `ETHICS OF WAR I`; screenshot; close leaves no processes |
| 2. Upgrade | Silent upgrade of the same identifier to the test-only build in the same folder |
| 3. In-app (test-only build) | Page attaches; engine starts in inspection mode; WebGL 2; Havok initialises; frame is not blank; menu shows the upgraded version and source commit; Start captures the pointer (or falls back to drag); WASD; mouse aim; jump and landing; Escape pauses and clears held input; a key held across pause and resume does not re-arm movement; **window blur pauses the game and disables input; regaining focus allows a fresh resume**; maximise and restore; resize to 1100×640; no page or console errors; close leaves no processes |
| 4. Start Menu | Launch of the upgraded build; screenshot; close |
| 5. Uninstall | Exit 0; registry entry, folder, shortcut, and processes gone |

### Focus loss: what is and is not tested

- **Focus loss is produced by minimising the game window**, not by switching to another application. Minimise is a **proxy for focus loss**. It is not Alt+Tab. On a non-interactive CI session, Windows' foreground lock stops the helper from moving focus to another app.
- The helper confirms the game window actually lost activation before the game is judged. If it did not, the step fails as a harness problem.
- The focus assertion requires **both** `runtimeState === 'paused'` and `inputEnabled === false`. A pause alone can come from pointer-capture loss, so it does not prove the blur path works.
- Alt+Tab, real focus stealing by other software, and multi-monitor focus remain human checks.

### Test-only mechanisms (not product behaviour)

- **DevTools endpoint.** The test-only build sets `additionalBrowserArgs` (`--remote-debugging-port=9222`, software-GL switches) in `tests/desktop/make-test-config.mjs`, not in `tauri.conf.json`. The release installer has no debugging port.
- **Software GL.** The runner has no GPU, so the test build uses SwiftShader. Rendering checks prove non-blank frames with WebGL 2 and Havok, not real-GPU behaviour.
- **Version override.** `ETHICS_OF_WAR_APP_VERSION` makes the frontend report the version of the installer it is packaged in.
- **Snapshot.** The state snapshot needs `?inspect=1`, as in the browser build. The packaged bundle is otherwise unchanged.

## Known limitations

- **In-app checks ran on a test-only build, not the shipped binary.** The shipped release installer passed install, Start Menu, launch, close, and upgrade-source checks. The test-only build differs in its window's browser arguments and its version string.
- **Software WebGL.** No GPU on the runner. Real-GPU performance and visual quality are unverified.
- **Focus loss is by minimise and restore.** Alt+Tab and multi-monitor focus are not covered by CI.
- **Display.** The runner is 1024×768 with a 1280×720 default window. One display configuration only.
- **Unsigned.** SmartScreen warns. Testers choose "More info" then "Run anyway".
- **WebView2 bootstrapper** needs internet access on machines without WebView2.
- **Single window, no update channel.** Testers reinstall manually.
- **Temporary icon; provisional identifier and publisher** (see Decisions).
- **Sandbox artifact downloads are blocked** (Azure blob host unreachable), so the installer, BUILD-INFO, and smoke report contents have not been read from the development sandbox. Results are taken from job conclusions, the driver's exit rule, and the artifacts API.
- **Bundle size is not optimised** (see below).

## Bundle-size observation (not optimised in M0.5)

Measured on the browser build in the development sandbox (`dist/`, Vite 7.3.8, Babylon.js 9.40.0, Havok 1.3.14). The packaged WebView2's requests have not been checked.

- `dist/` total about 6.3 MB across 171 files. Main chunk 2,962.95 kB (1,194.24 kB gzip). Vite warns above 500 kB.
- Emitted `HavokPhysics-*.wasm` (2,094,563 bytes). In headless Chromium, startup and a short play session requested **27 of 169** JavaScript chunks and **no `.wasm`**. Havok runs from the engine's embedded data (`havokWasm.data.ts`).
- The other 142 chunks are lazily imported Babylon.js modules. Some may be needed by other features, so none are removed.

Decision for M0.5: keep everything the build emits. Revisit before M1 closes, with a measured list of which files each feature needs.
