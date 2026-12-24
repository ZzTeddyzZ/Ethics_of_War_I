# ETHICS OF WAR I — TECHNICAL PLAN

**Document status:** Initial implementation plan, version 0.1  
**Engine baseline inspected:** Ethics I Engine **0.2.0**, public API **2**  
**Inspected upstream commit:** [d11c432efb28a7e9157776fdf561bc7cf1062111](https://github.com/ZzTeddyzZ/Ethics_I_Engine/commit/d11c432efb28a7e9157776fdf561bc7cf1062111)

## 1. Technical objective

Build a separate game application that consumes the reusable Ethics I Engine without copying game-specific content into the engine or creating an accidental fork.

The game repository owns its runtime composition, content, configuration, game state, HUD composition, and tests. The engine remains an independently maintained upstream dependency.

The initial target is the engine's current supported platform: desktop browser, WebGL 2, keyboard/mouse, and WebAssembly support for the Havok physics backend.

## 2. Verified engine baseline

The current upstream source was inspected at the commit above. The repository README and public API documentation identify these available systems:

| Area | Available capability |
| --- | --- |
| Runtime | Ordered EngineRuntime, fixed-step simulation, pause/resume, disposal |
| Input | Keyboard/mouse actions, rebinding, pointer lock and drag-to-look fallback |
| Player | First-person kinematic movement, collision, jump, sprint, crouch, slide, noclip |
| World | Data-driven LevelDefinition, static geometry, spawn points, props |
| Physics | Optional Havok rigid-body service and explicit player/physics bridges |
| Combat | Damage, health/team components, hitscan, projectile and melee behaviours |
| Weapons | Armory, weapon controller/system, ammo/reload, recoil/spread and feedback |
| Enemies | Perception, line of sight, state machine, common states, grid navigation |
| Rendering | Babylon.js WebGL 2, materials, procedural textures, lights, shadows, effects, shaders |
| HUD/audio | HUD widgets and synthesized Web Audio sounds |
| Developer tools | Overlay, probes, debug drawing, physics/AI/render diagnostics |

Important current limitations:
- WebGPU rendering is not implemented.
- There is no general model-import or glTF/GLB pipeline.
- There is no general imported-audio asset pipeline; audio is synthesized through Web Audio.
- There is no general-purpose interaction framework.
- There is no general save-game framework or networking/multiplayer layer.
- Gamepad and touch input are not implemented.
- The engine does not claim deterministic Havok simulation.
- Visual rendering and hardware-GPU performance require human/device validation beyond the software-WebGL browser harness.

Do not write game code against any of these absent capabilities as if they already exist.

## 3. Engine consumption strategy

### Preferred approach: pinned Git submodule

The preferred initial integration is to include the public Ethics_I_Engine repository as a Git submodule at:

    vendor/ethics-i-engine

Pin it initially to the inspected commit:

    d11c432efb28a7e9157776fdf561bc7cf1062111

The game should import the engine through:

    vendor/ethics-i-engine/engine/index.ts

This keeps engine history and ownership separate, records the exact engine revision used by the game, and makes upstream updates explicit. The engine repository is currently public, so a normal submodule checkout does not require exposing this private game repository.

**Required integration spike before relying on this approach:**
1. Add the submodule at the exact commit.
2. Create a game-owned root package.json, lockfile, TypeScript config, Vite config, and minimal browser entry point.
3. Confirm Vite and TypeScript can import the engine source from the submodule.
4. Confirm a clean clone with recursive submodule checkout can install, build, and run.
5. Configure GitHub Actions checkout to initialize submodules and run the game's verification commands.

If the source-submodule approach causes brittle tooling or dependency duplication, stop and record the issue before proceeding. The fallback is to define a proper package boundary in the engine project. Do not silently copy engine source files into this repository or depend on an unpinned moving branch.

### Dependency ownership

The game root owns its application dependencies and lockfile. At minimum, the initial application is expected to need the exact compatible runtime packages used by the engine baseline:
- @babylonjs/core **9.40.0**
- @babylonjs/havok **1.3.14**

The game will also need its own pinned TypeScript, Vite, test, and browser-test tooling. Exact versions should be established in the integration spike and committed in the game's lockfile.

Do not import React merely because the engine's laboratory application uses it. The engine's public first-person factory does not require the laboratory application shell. Start with a small game-owned browser shell; add UI dependencies only when justified.

## 4. Runtime composition

### First-person composition

Use createFirstPersonEngine(options) from the engine public entry point. It constructs the standard input, world, player, audio, rendering, optional physics, HUD, and developer systems. It starts paused and exposes enterPlay(), leavePlay(), respawn(), and dispose().

Call enterPlay() in response to a user gesture. The engine uses pointer capture and unlocks browser audio through that call.

### Combat composition

Use createCombatFramework(parts, options) where its current API matches the game requirements. Add its returned systems through the systems(parts) callback passed to createFirstPersonEngine.

The combat framework currently composes damage, movers, weapons, enemies, projectiles, feedback, effects, and optional physics/destruction bridges. Weapon loadouts and enemy definitions remain game-owned data.

### Game-specific systems

Implement the encounter objective, success/failure/retry flow, game-specific player damage rules, and mission state as game-layer systems. Add them through the engine's documented system extension point. Do not modify engine internals to implement a one-game objective.

Keep system order explicit. Respect the engine's fixed-step scheduling and lifecycle; release subscriptions and other resources during disposal.

## 5. Proposed repository layout

The initial structure should remain small:

    /
    ├── .github/
    │   └── workflows/
    │       └── verify.yml
    ├── docs/
    │   ├── GAME_CHARTER.md
    │   ├── GAMEPLAY_SPEC.md
    │   ├── TECHNICAL_PLAN.md
    │   └── MILESTONES.md
    ├── vendor/
    │   └── ethics-i-engine/       # pinned Git submodule
    ├── src/
    │   ├── main.ts                # browser entry and startup
    │   ├── game/                  # game composition and rules
    │   ├── levels/                # LevelDefinition data
    │   ├── weapons/               # game-owned loadouts
    │   ├── enemies/               # game-owned enemy definitions
    │   └── ui/                    # game-owned HUD/menu presentation
    ├── tests/
    │   ├── unit/
    │   └── browser/
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── tsconfig.json
    └── vite.config.ts

The layout is a starting point, not a requirement to create empty folders. Add a folder when it receives real code.

## 6. Level, assets, and rendering

- Author the first graybox level as engine LevelDefinition data.
- Use engine-owned geometry, materials, lighting, and texture helpers through public APIs.
- Keep authored level definitions, game-specific visuals, and encounter rules in src/.
- Prefer simple collision geometry and explicit names for colliders.
- Avoid importing Babylon modules directly into game systems during the first slice. If game-specific rendering requires an engine extension, propose and review that API separately.
- Do not assume model import, skeletal animation, or imported sound assets exist. Record any temporary procedural or placeholder presentation honestly.

## 7. Build and verification

The game repository needs its own verification workflow. It must not rely on the engine repository's green badge as evidence that the game itself works.

The expected pipeline is:
1. clean checkout, including the pinned engine submodule;
2. install from the committed lockfile;
3. TypeScript typecheck;
4. headless game logic/unit tests;
5. production build;
6. Playwright/Chromium browser acceptance tests.

The first browser tests should cover startup, pointer-capture pause/resume, basic movement, weapon firing, enemy/objective state, and retry. Add tests alongside behaviour rather than postponing all coverage until the slice is complete.

Automated checks are not a substitute for:
- a human playthrough;
- visual review on a representative hardware GPU/browser;
- checking feel, readability, difficulty, and pacing.

Report these as separate evidence categories.

## 8. Engine update policy

- Pin the exact upstream engine commit.
- Do not follow an unpinned branch for game builds.
- An engine update must be a deliberate change to the submodule reference.
- Review upstream changelog, public API version, and relevant tests before updating.
- Run the full game verification pipeline after every engine update.
- If a game requirement exposes a reusable engine gap, first implement a game-layer workaround only when appropriate; propose an engine change separately when the capability is genuinely reusable.

## 9. Implementation order

1. **Integration spike:** prove the submodule and independent game build.
2. **Application shell:** start/pause the game and initialize the engine.
3. **Graybox level:** create a spawn, route, cover, and objective space.
4. **Combat:** add one weapon and one enemy.
5. **Encounter rules:** implement objective, success/failure, and retry.
6. **Verification:** add unit and browser acceptance checks.
7. **Playtest:** tune movement, weapon feedback, enemy behaviour, and encounter pacing.

Do not expand content while a lower-level integration or gameplay gate is failing.
