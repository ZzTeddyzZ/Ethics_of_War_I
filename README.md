# ETHICS OF WAR I

**A first-person Solar System FPS built on the reusable Ethics I Engine.**

This repository contains the game application, its level data, rules, UI shell, and verification suite. The reusable first-person game engine is maintained separately in [Ethics I Engine](https://github.com/ZzTeddyzZ/Ethics_I_Engine) and consumed here as a pinned Git submodule.

## Current status

**Milestone:** M0 — Engine integration baseline  \
**Engine baseline:** Ethics I Engine `0.2.0`, public API `2`  \
**Pinned submodule:** `vendor/ethics-i-engine` at `d11c432efb28a7e9157776fdf561bc7cf1062111`

The repository currently contains a minimal, runnable browser application proving independent engine consumption: strict TypeScript typechecking, headless unit tests, a Vite production build, and Playwright/Chromium browser acceptance tests. **M0 is the integration proof, not the M1 First Contact gameplay encounter.** First-person combat, weapons, enemies, and mission objectives will follow once M0 is accepted.

> Note: The four governing project documents (`GAME_CHARTER.md`, `GAMEPLAY_SPEC.md`, `TECHNICAL_PLAN.md`, and `MILESTONES.md`) are currently under review in PR #1 (`docs/game-foundation-first-contact`). Reconcile `README.md` with PR #1 when merging.

## Requirements

- **Node.js** `^20.19.0 || >=22.12.0` (Node.js 22 recommended) and **npm**
- **Git** with submodule support
- A desktop browser with **WebGL 2** and **WebAssembly** support (Havok physics)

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

Open the printed local URL in your browser and click **Start** to enter play. The app starts paused and unlocks pointer capture (or falls back to drag-to-look if an embedded context refuses pointer lock) and Web Audio from that user gesture.

## Verification sequence

Every pull request and push to `main` runs the same sequence in `.github/workflows/verify.yml`:

```sh
npm ci
npx playwright install --with-deps chromium   # once per machine
npm run verify
```

Individual commands:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Run strict TypeScript checking (`tsc --noEmit`) |
| `npm test` | Run headless Vitest unit/integration tests |
| `npm run build` | Create the production bundle in `dist/` |
| `npm run preview` | Serve the built `dist/` production bundle locally |
| `npm run test:browser` | Run Playwright/Chromium browser acceptance checks against `dist/` |
| `npm run verify` | Run `typecheck`, `test`, `build`, and `test:browser` in order |

To capture diagnostic screenshots during browser checks, run:

```sh
SCREENSHOTS=.shots npm run test:browser
```

Automated software-WebGL browser checks verify startup, rendering output, input/capture behaviour, collision, pause/resume, and clean teardown. They do not replace human visual quality review or real-GPU performance testing.

## Architecture and boundaries

- **`vendor/ethics-i-engine/`** — pinned Git submodule of `ZzTeddyzZ/Ethics_I_Engine`. Do not edit engine source files inside this repository; import exclusively through its public entry point (`vendor/ethics-i-engine/engine/index.ts`).
- **`src/main.ts`** — browser entry point, startup, `pagehide` teardown, and HMR disposal wiring.
- **`src/game/app.ts`** — independent game application lifecycle around `createFirstPersonEngine`, pause/resume handling, OS key-repeat stale-input guard, and clean disposal.
- **`src/game/sessionLevel.ts`** — minimal graybox `LevelDefinition` used for M0 integration verification (not canonical fiction or First Contact level design).
- **`src/ui/overlay.ts`** — lightweight DOM menu overlay (no React dependency).
- **`tests/unit/`** and **`tests/browser/`** — headless logic tests and Playwright/Chromium acceptance checks against `dist/`.

## Engine updates

The engine revision is pinned to an exact Git commit in the submodule gitlink. Updating the engine is an explicit change that should review upstream changes and re-run the full `npm run verify` pipeline.
