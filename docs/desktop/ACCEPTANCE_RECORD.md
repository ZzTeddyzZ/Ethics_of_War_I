# M0.5 acceptance record

Commit under review: **`f7e4ee4`** on `arena/ef5437ba-ethics-of-war-i` (PR #3). Latest commit that changed application code: `28a2e87`.

Marks:

- **PASS**: the stated check ran and met its stated criterion, with the evidence cited.
- **FAIL**: the check ran and did not meet its criterion.
- **NOT VERIFIED**: not run, or run but its result could not be read. Nothing is inferred.

A PASS says what was checked. It does not extend to what was not checked.

## 1. Compiled

| Item | Mark | Evidence |
| --- | --- | --- |
| TypeScript typecheck | PASS | Local `npm run typecheck` on `28a2e87`; CI Verify `51702454461` on `f7e4ee4` |
| Unit tests (21, including 3 new focus-policy tests) | PASS | Local `npm test` on `28a2e87`: 21 of 21; CI Verify `51702454461` |
| Production browser bundle | PASS | Local `npm run build` on `28a2e87`; CI Verify `51702454461` |
| Browser acceptance checks | PASS (CI only) | CI Verify `51702454461` on `f7e4ee4`, step "Run full verification sequence". **Not run locally:** the Playwright browser download is blocked in the development sandbox. |
| Rust shell and NSIS installer compile with the committed `Cargo.lock` under `--locked` | PASS | CI desktop build `51702454407` on `f7e4ee4`: "Build NSIS installer" success |
| Cargo pins match the lockfile (`tauri =2.13.1`, `tauri-build =2.8.1`) | PASS | `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock` agree; the `--locked` build in `51702454407` succeeded |
| Workflow YAML parses; build job has `contents: read` only | PASS | Parsed with PyYAML on `f7e4ee4` |
| Lockfile bootstrap removed | PASS | Bootstrap steps and both helper scripts removed in `f7e4ee4`; the previous run `51701066376` showed the bootstrap step `skipped` |

## 2. CI-automated

| Item | Mark | Evidence and limit |
| --- | --- | --- |
| Verify workflow on `f7e4ee4` | PASS | Run `51702454461`, job success |
| Desktop build on `f7e4ee4` | PASS | Run `51702454407`, build and smoke jobs success |
| Packaged smoke test, whole sequence (install, launch, in-app checks, upgrade, uninstall) | PASS | Smoke job success on `51702454407`. The driver exits non-zero unless its verdict is `pass`, so job success means all steps passed. **Per-step report not read:** the report artifact could not be downloaded. |
| Focus: window blur pauses the game and disables input (packaged app, minimise as proxy) | PASS | Same run. The stronger assertion (`paused` **and** input disabled) is in the step that passed on `28a2e87` (`51701066376`) and `f7e4ee4`. Minimise is a proxy for focus loss, not Alt+Tab. |
| Focus: regaining focus allows a fresh resume | PASS | Same step; the restore and fresh-resume checks are part of the passing sequence |
| Focus: harness proved activation moved before judging the game | PASS | Same step; `focusMoved` is asserted first |
| Earlier smoke report, 33 of 33 steps | PASS (superseded) | Reported by the smoke job of run `51698038095` on `04f8f09`, before this branch's focus fix. Its focus assertion accepted "paused **or** input disabled", so it did not prove the blur path. Superseded by the stronger assertion. |
| Release installer: install, registry entry, Start Menu shortcut, launch, window title, close, no lingering process | PASS | Same smoke run (driver rules above) |
| Installer provenance: version, source SHA, run URL | PASS | `0.1.0`, `f7e4ee4`, run `51702454407`; see [DESKTOP_BUILD.md](DESKTOP_BUILD.md#artifact-naming-and-provenance). The artifact exists with the expected name, from the artifacts API. |
| Installer provenance: installer SHA-256 and build date | NOT VERIFIED | In `BUILD-INFO.txt` inside the artifact. The artifact cannot be downloaded from the development sandbox. |
| Rendering in software WebGL on the test-only build | PASS (limited) | Smoke run. Proves non-blank frames with WebGL 2 and Havok on SwiftShader. Says nothing about a real GPU. |

## 3. Human-verified

Owner or testers, on real hardware. **None done.**

| Item | Mark |
| --- | --- |
| Clean install of the release installer on a real Windows PC | NOT VERIFIED |
| Install, first launch, and SmartScreen prompt on a real PC | NOT VERIFIED |
| Real focus switch to another application (Alt+Tab), and focus stealing | NOT VERIFIED |
| Multiple monitors and mixed DPI | NOT VERIFIED |
| Real-GPU rendering, visual quality, and performance | NOT VERIFIED |
| Feel of mouse and keyboard input | NOT VERIFIED |
| Upgrade on a machine with a previous human-installed build | NOT VERIFIED |
| Uninstall on a real PC | NOT VERIFIED |

## Focus-restoration classification

The first CI run of the focus step could have passed for reasons unrelated to the blur path. Each finding below is classified by evidence.

| Finding | Class | Evidence | Status |
| --- | --- | --- | --- |
| Window blur only disabled input; the runtime kept running | **Product defect** | Read in `src/game/app.ts` before the fix: blur called `input.setEnabled(false)` only. Pointer-capture loss pauses in the engine (`createFirstPersonEngine.ts`); blur had no equivalent. | Fixed in `28a2e87` (`pauseForWindowBlur`); unit-tested; packaged smoke passes |
| Smoke assertion accepted "paused **or** input disabled", so a capture-loss pause passed | **Harness defect** | Read in `tests/desktop/smoke.mjs` | Fixed in `28a2e87`: both conditions required. Not weakened. |
| Focus cannot be moved to another application from a non-interactive session (foreground lock) | **Runner limitation** | Earlier runs (`51684965525`); helper comments in `tests/desktop/win32.ps1` | Open. Minimise is used as the proxy. Alt+Tab is a human check. |
| Game window minimised but not actually deactivated | Harness defect (guarded) | `focusMoved` assertion fails the step first | Guarded since earlier fixes; not observed failing on `f7e4ee4` |

Failed attempts and their evidence are recorded in [INVESTIGATION_NOTES.md](INVESTIGATION_NOTES.md).

## What this record does not establish

- That the installer works on a real Windows PC with a GPU.
- That focus switching to another application behaves correctly.
- That the installer's SHA-256 matches the commit (not read from the artifact).
- That the browser acceptance checks pass on the sandbox machine (CI only).
- Anything about First Contact, M1, or the engine beyond the code read for the lifecycle notes.
