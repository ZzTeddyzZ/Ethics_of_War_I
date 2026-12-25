# M1 lifecycle notes (First Contact)

Status: **design notes only.** No First Contact implementation exists or is started by this document. It records what the Ethics I Engine does on creation, level load, pause, disposal, and restart, so the M1 encounter can be built on those facts. Engine references are to `vendor/ethics-i-engine/engine/` at the pinned commit. The submodule is not modified.

## 1. Engine objects and who owns what

| Object | Source | Owns | Notes |
| --- | --- | --- | --- |
| `createFirstPersonEngine(options)` | `createFirstPersonEngine.ts` | Input, collision, entities, world, player, renderer, HUD, audio, optional physics, runtime, developer tools | Returns a `FirstPersonEngine`. The application shell (`src/game/app.ts`) calls it once per app instance. |
| `FirstPersonParts` | same file | The public parts listed above (`input`, `collision`, `entities`, `world`, `player`, `renderer`, `hud`, `audio`, optional `physics`, `platforms`, `physicsDebug`, `playerPhysics`) | Passed to `options.systems(parts)` and to `createCombatFramework`. |
| `createCombatFramework(parts, weaponOptions)` | `createCombatFramework.ts` | `DamageSystem`, `ProjectileSystem`, `Armory`, `WeaponSystem`, `EnemySystem`, `MoverSystem`, `EffectsSystem`, `WeaponFeedback`, optional destruction and weapon-physics bridges | **Constructs new instances on every call.** Call it once per engine. Its `systems` array is the list to return from `options.systems`. |
| `EnemySystem` | `enemies/EnemySystem.ts` | Enemy agents: spawn, AI, damage, corpses | Has **no level subscriptions**. See section 4. |
| `WorldSystem` | `world/WorldSystem.ts` | The current level, its props, its colliders, spawn points | `loadLevel` replaces the level. See section 3. |
| `PlayerSystem` | `player/PlayerSystem.ts` | Player position, angles, motion | Reset by `engine.respawn(spawnId?)`, which teleports only. |

### Construction order inside `createFirstPersonEngine`

1. Build the standard parts.
2. Call `options.systems(parts)`. Systems returned here are added to the runtime **before** the standard level renderer, HUD, and developer systems. Encounter systems are constructed here, before any level is loaded, so they must look up level entities when they run, not when they are constructed.
3. Subscribe to pointer-capture changes: losing capture sets input disabled and pauses the runtime.
4. `runtime.initialize()` runs each system's `initialize` in order. A failure disposes the systems and throws.
5. Add the crosshair, `world.loadLevel(options.level)`, `respawn()`. If any of these throws, the runtime is disposed and the error rethrown.
6. `runtime.start({ paused: true })`. The engine starts paused.

`enterPlay()` unlocks audio, requests pointer capture, and resumes if capture was granted. `leavePlay()` releases capture, which pauses.

## 2. Lifecycle states

```
create ──► initialize ──► ready ──► start (paused) ──► enterPlay ──► running
                                       ▲                    │
                                       └── pause ◄──────────┤  Escape, pointer-capture loss,
                                           (leavePlay,      │  window blur (game shell)
                                            blur, capture)  │
                                                            ▼
                                  dispose ◄── any state     failed (a system threw in a frame)
```

- **Pause** (`runtime.pause`): fixed-step simulation stops, `update` and `render` still run. Anything that counts simulation time stops advancing. Anything on wall-clock timers (`setTimeout`, `performance.now()`) keeps running. **Encounter timers must use simulation time.**
- **Failure** (`failed`): a system throwing in a frame stops the runtime and releases pointer capture. An encounter system must not throw from `update`, because the encounter ends with the engine.
- **Dispose** (`dispose`): disposes systems in reverse order, then the world (which unloads the level). Safe at any time, including during initialization.

### Pause and blur in the M0 shell

- Losing pointer capture pauses in the engine.
- Window blur while running pauses and disables input (`src/game/focusPolicy.ts`, `28a2e87`). An encounter must therefore tolerate a pause at any moment, including mid-attack.

## 3. Level loading and what it clears

`world.loadLevel(definition)`:

1. Builds the level. An invalid definition throws **before** anything is unloaded.
2. Calls `unloadLevel()`: emits `onLevelUnloading`, destroys the entities the world created (props), and removes their colliders.
3. Adds the new level's colliders and props, sets `current`, and emits `onLevelLoaded`.

Subscribers in the engine:

- `PhysicsService`: builds physics bodies on load and unloads them on unloading.
- `LevelRenderer`: shows the level on load and clears it on unloading.

**`loadLevel` does not clear anything the game creates.** The following survive a reload unless the game removes them:

- Enemy agents (`EnemySystem`)
- Projectiles and armory state (`ProjectileSystem`, `Armory`)
- HUD elements (other than what the level renderer owns)
- Encounter state and objective state (game-owned)
- Player state beyond position and angles (health, weapon state, if any)

## 4. Restart and retry

### Restart (M0 behaviour)

`src/main.ts` `boot()` disposes the active app and creates a new one. The app's `onRestartRequested` calls `boot()` again. This is a full teardown, not a page reload. It is the only restart path that M0 exercises.

### Retry within an encounter: no duplicate enemies

`EnemySystem.spawn(spawn)` **adds one agent per call**. `EnemySystem.clear()` destroys every agent. `EnemySystem` does not react to `onLevelLoaded`, so spawning enemies from the level definition is never automatic. Game code owns enemy spawning.

Rule for M1: an encounter start is a single function that
1. calls `enemies.clear()`,
2. spawns each enemy from the encounter definition exactly once,
3. resets the objective and encounter state to their initial values.

Spawns must not happen in more than one place (for example, both in a level-loaded handler and at encounter start). Verify with a test that counts live enemies after several retries.

### Two retry options (owner decision)

| Option | How | Strength | Risk |
| --- | --- | --- | --- |
| **A. In-place reset** | `enemies.clear()`, reset game state, `engine.respawn()`, re-spawn once | Fast; no engine rebuild | Every system's transient state must be reset. Some (projectiles, armory) need checking against the engine API before M1 relies on them. |
| **B. Full teardown** | Dispose the engine and create a new one, as `boot()` does for restart | Simplest to reason about; no stale engine state | Slower; the audio and renderer are rebuilt on each retry |

Recommendation for the owner: start with **B** (it is already exercised by restart), and move to **A** only after an automated test shows a retry leaves no residue.

## 5. Player components available to encounter systems

- Encounter systems receive `parts` through `options.systems(parts)`. From there they can read `parts.player`, `parts.input`, `parts.entities`, `parts.collision`, `parts.world`, and `parts.audio`.
- **Dependencies.** Each system may declare `requires: [...]` with other system ids. The runtime rejects a system whose required system is not registered before it. The standard ids include `player` and `world`, which the bounds rule uses.
- Systems built by `createCombatFramework` are returned as `systems` and should be passed through `options.systems`. Do not add them to the runtime twice.
- Player state read by encounter code (position, angles, motion) is valid only after `respawn()`, which happens during creation. After a teardown and retry, read it again rather than caching it.

## 6. Lifecycle tests the M1 encounter needs

Each is a unit or browser test, written with the behaviour:

1. **Create, dispose, create again.** No leaked listeners; the second engine starts paused.
2. **Dispose during initialization.** No system is left initialized (covered by the engine's own design; verify through the game shell).
3. **Retry N times** (for example 5). Live enemy count equals the encounter definition each time, never more.
4. **Retry clears objective and combat state.** Objective is back to its first state; no projectiles remain.
5. **Blur during an enemy attack.** Game is paused, input disabled, no damage taken while unfocused, and resume works.
6. **Escape during an enemy attack.** Same as blur.
7. **Stale held key across retry.** A key held at the moment of death does not carry into the new attempt.
8. **Encounter timer across pause.** A timer based on simulation time does not advance while paused.
9. **System throws during an encounter frame.** The app shows a failure rather than a frozen game.

## 7. Open questions for the owner

- Retry method: option A or B (section 4).
- Whether enemies are spawned from the level definition or from an encounter script.
- Who owns the objective state machine: the game, not the engine (the spec says a game system, not engine rules).
