# ETHICS OF WAR I

**A first-person science-fiction shooter set across the Solar System, built on the reusable Ethics I Engine.**

This repository contains the game: its missions, locations, weapons, enemies, rules, progression, and presentation. The reusable engine is maintained separately in [Ethics I Engine](https://github.com/ZzTeddyzZ/Ethics_I_Engine) and consumed here as a pinned Git submodule.

## Project documents

- [Game Charter](docs/GAME_CHARTER.md): identity, design intent, scope, and unresolved creative decisions.
- [Gameplay Specification](docs/GAMEPLAY_SPEC.md): the first playable loop, controls, combat, enemy, objective, and acceptance criteria.
- [Technical Plan](docs/TECHNICAL_PLAN.md): engine integration, runtime composition, repository structure, and verification.
- [Milestones](docs/MILESTONES.md): staged development and exit criteria.

## Current status

**Milestone:** M0 (engine integration baseline) complete in review; M0.5 (Windows desktop shell with Tauri 2) in progress
**Engine baseline:** Ethics I Engine `0.2.0`, public API `2`
**Pinned submodule:** `vendor/ethics-i-engine` at `d11c432efb28a7e9157776fdf561bc7cf1062111`

The repository currently contains a minimal, runnable application proving independent engine consumption: strict TypeScript typechecking, headless unit tests, a Vite production build, Playwright/Chromium browser acceptance tests, and a Tauri 2 desktop shell that packages the same web build as a Windows NSIS installer. **The M0 chamber is an integration proof, not the M1 First Contact encounter.** First-person combat, weapons, enemies, and mission objectives follow after the desktop foundation is accepted.

## Requirements

- **Node.js** `^20.19.0 || >=22.12.0` (Node.js 22 recommended) and **npm**
- **Git** with submodule support
- A desktop browser with **WebGL 2** and **WebAssembly** support (Havok physics)
- For desktop builds only: **Rust** (stable) and the Windows prerequisites in the [Tauri documentation](https://v2.tauri.app/start/prerequisites/). Browser development does not need Rust.

## Clean clone and local development

Clone the repository together with the pinned Ethics I Engine submodule:

```sh
git clone --recurse-submodules https://github.com/ZzTeddyzZ/Ethics_of_War_I.git
cd Ethics_of_War_I
```

If you already cloned without `--recurse-submodules`, initialize the pinned engine submodule:

```sh
git submodule update --init --recursive
```

Install dependencies from the committed lockfile:

```sh
npm ci
```

Start the local Vite development server:

```sh
npm run dev
```

The server binds to **loopback only** (`http://127.0.0.1:5173`). Open that URL and click **Start** to enter play. The app starts paused and unlocks pointer capture (or falls back to drag-to-look if an embedded context refuses pointer lock) and Web Audio from that user gesture.

### Dev-server exposure and hosts

Exposure is opt-in and explicit. Nothing is reachable from the network by default.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ETHICS_OF_WAR_DEV_HOST` | `127.0.0.1` | Interface the dev and preview servers bind to. Set `0.0.0.0` only when a remote preview proxy must reach the server. |
| `ETHICS_OF_WAR_ALLOWED_HOSTS` | (none) | Comma-separated extra `Host` header names to accept, for example one specific preview hostname. Wildcards and `allowedHosts: true` are rejected by design (see the [Vite server options](https://vite.dev/config/server-options) and its DNS-rebinding warning). |

## Desktop application (Windows, Tauri 2)

The desktop application is a thin Tauri 2 shell around the same TypeScript source and the same `dist/` build that the browser version uses. It does not contain a second copy of the game, and it does not need Node.js or an HTML file on the player's machine.

```
Ethics of War I TypeScript source → Ethics I Engine → Vite build (dist/) → Tauri 2 shell → NSIS installer
```

| Command | Purpose |
| --- | --- |
| `npm run desktop:dev` | Run the game in a Tauri window, using the Vite dev server on `127.0.0.1:5173` (hot reload for TypeScript and CSS). |
| `npm run desktop:build` | Build `dist/`, then produce the Windows NSIS installer in `src-tauri/target/release/bundle/nsis/`. Run on Windows. |

- **Configuration:** `src-tauri/tauri.conf.json`. Identifier `com.confluencefoundry.ethicsofwar1` (provisional; confirm before any public release because changing it breaks upgrades).
- **Native surface:** no plugins, no filesystem, shell, network, or other native permissions. The only capability is `core:default` for the main window (`src-tauri/capabilities/default.json`).
- **Installer:** NSIS, per-user install (no administrator prompt), WebView2 `downloadBootstrapper` mode (needs internet access only on machines that lack WebView2; Windows 10 1803+ and Windows 11 include it).
- **Icons:** temporary project icon generated from `src-tauri/icon-source/app-icon-1024.png`.

Desktop build artifacts are produced by `.github/workflows/desktop-build.yml`, which uploads the installer as a GitHub Actions artifact named with the version and source commit. See [docs/desktop/DESKTOP_BUILD.md](docs/desktop/DESKTOP_BUILD.md) for the verification record and the list of what has and has not been tested.

## Verification sequence

Every pull request and push to `main` runs the browser sequence in `.github/workflows/verify.yml`:

```sh
npm ci
npx playwright install --with-deps chromium   # once per machine
npm run verify
```

Individual commands:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server (loopback by default) |
| `npm run typecheck` | Run strict TypeScript checking (`tsc --noEmit`) |
| `npm test` | Run headless Vitest unit and integration tests |
| `npm run build` | Create the production browser bundle in `dist/` |
| `npm run preview` | Serve the built `dist/` production bundle locally |
| `npm run test:browser` | Run Playwright/Chromium browser acceptance checks against `dist/` |
| `npm run verify` | Run `typecheck`, `test`, `build`, and `test:browser` in order |
| `npm run desktop:dev` | Run the Tauri desktop shell in development |
| `npm run desktop:build` | Build the Windows NSIS installer (Windows) |

To capture diagnostic screenshots during browser checks, run:

```sh
SCREENSHOTS=.shots npm run test:browser
```

Automated software-WebGL browser checks verify startup, rendering output, input/capture behaviour, collision, pause/resume, and clean teardown. They do not replace human visual quality review or real-GPU performance testing.

## Architecture and boundaries

- **`vendor/ethics-i-engine/`**: pinned Git submodule of `ZzTeddyzZ/Ethics_I_Engine`. Do not edit engine source files inside this repository. Import exclusively through its public entry point (`vendor/ethics-i-engine/engine/index.ts`).
- **`src/main.ts`**: browser entry point, startup, `pagehide` teardown, and HMR disposal wiring. Shared by the browser and desktop builds.
- **`src/game/app.ts`**: game application lifecycle around `createFirstPersonEngine`, pause/resume handling, OS key-repeat stale-input guard, and clean disposal.
- **`src/game/staleKeyGuard.ts`**: game-level workaround for an upstream engine issue (see below). Guards every keyboard code the engine binds by default and excludes mouse and wheel codes.
- **`src/game/sessionLevel.ts`**: minimal graybox `LevelDefinition` for M0 integration verification (not canonical fiction or First Contact level design).
- **`src/buildInfo.ts`**: version and commit identity injected at build time, shown in the menu's **Build** row so testers can match an installed build to its source.
- **`src/ui/overlay.ts`**: lightweight DOM menu overlay (no React dependency).
- **`src-tauri/`**: Tauri 2 desktop shell (Rust, minimal; no game logic).
- **`tests/unit/`**, **`tests/browser/`**: headless logic tests and Playwright/Chromium acceptance checks against `dist/`.
- **`docs/upstream/`**: engine issue reports prepared for the engine maintainers.

## Known upstream issue and game-level workaround

Ethics I Engine `d11c432` lets OS auto-repeat re-arm a held key after pause and resume. The game works around it in `src/game/staleKeyGuard.ts`. The full reproduction, affected engine source, and proposed fix are in [docs/upstream/ENGINE_REPORT_HELD_KEY_REPEAT.md](docs/upstream/ENGINE_REPORT_HELD_KEY_REPEAT.md). The workaround stays until the upstream correction is merged, pinned, and verified.

## Engine updates

The engine revision is pinned to an exact Git commit in the submodule gitlink. Updating the engine is an explicit change that should review upstream changes and re-run the full `npm run verify` pipeline, plus the desktop workflow.
