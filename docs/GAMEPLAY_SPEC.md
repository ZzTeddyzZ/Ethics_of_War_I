# ETHICS OF WAR I — GAMEPLAY SPECIFICATION

**Document status:** Working gameplay specification, version 0.1  
**Scope:** First playable vertical slice, **First Contact**  
**Relationship:** Implements the direction in [GAME_CHARTER.md](GAME_CHARTER.md). Provisional details are labelled as such.

## 1. Player experience

The player experiences the game from a first-person perspective. The initial prototype is a compact action encounter in which movement, aiming, firing, enemy response, and objective completion form one continuous loop.

The slice should answer five practical questions:

1. Is moving through the space satisfying?
2. Is aiming and firing understandable and responsive?
3. Can the player read what enemies are doing and why they are dangerous?
4. Does the objective give the encounter a purpose?
5. Can the player recognize success, failure, and the opportunity to try again?

## 2. Core gameplay loop

The First Contact loop is:

1. **Enter:** Load the encounter and place the player at a known spawn.
2. **Orient:** Show the player the immediate environment and objective.
3. **Traverse:** Move through a compact space with readable routes and cover.
4. **Engage:** Detect and fight at least one enemy.
5. **Resolve:** Meet one clearly communicated objective condition.
6. **Conclude:** Present success or failure and offer a reliable retry/restart.

The objective should be implemented as a game-layer rule. The engine does not currently provide a general-purpose interaction framework, so the prototype must not assume an interaction API exists. A simple objective trigger, a designated target, or another explicit game-owned condition is acceptable.

## 3. Player controls

Use the Ethics I Engine's existing keyboard/mouse action model as the initial baseline. The current default first-person bindings include:

| Input | Initial action |
| --- | --- |
| W / A / S / D | Move |
| Mouse | Look / aim |
| Space | Jump |
| Shift | Sprint |
| C | Crouch / slide where supported |
| Mouse 1 | Primary fire |
| Mouse 2 | Alternate fire, when the selected weapon provides it |
| R | Reload |
| F | Quick melee, if enabled in the game loadout |
| 1–5 | Select weapon slot |
| Mouse wheel | Cycle weapon |
| Escape | Pause / release pointer capture |

Bindings are configurable through the engine's input abstraction. The game may change the defaults after playtesting, but should not fork the engine's input system for a game-specific preference.

The first slice does not require every listed action to be used. Unused actions should not be advertised as functional.

## 4. Movement and camera

Use the engine's existing first-person controller and tune it through configuration. The prototype should validate:

- Ground movement and collision.
- Camera look and pointer-capture pause/resume.
- Jumping and landing.
- Sprinting and crouching if the encounter uses them.
- Stable movement against walls, steps, slopes, and level boundaries.

Do not add a second frame-driven movement or physics loop. The engine owns fixed-step simulation. Movement tuning should be based on repeatable playtests, not arbitrary realism targets.

The initial level should be designed around the current controller's capabilities. Specialized locomotion, zero-gravity movement, planetary gravity variants, and vehicle control are future design work unless a later approved slice requires them.

## 5. Combat

### 5.1 Initial weapon

**Recommended prototype default:** one semi-automatic hitscan sidearm.

This is a provisional test weapon chosen because the engine already implements hitscan behaviour and the existing engine project contains a useful example loadout. It is not a final weapon identity or visual design.

The first implementation should provide:
- A clear firing input.
- A defined fire interval and damage value.
- A visible hit response on valid targets.
- Ammo and reload behaviour if the chosen definition uses finite ammunition.
- Clear indication when the weapon cannot fire or needs reloading.

Do not add a broad arsenal before the first weapon is satisfying.

### 5.2 Weapon framework

Use the engine's Armory, WeaponController, WeaponSystem, and ProjectileSystem through createCombatFramework where appropriate. The framework currently supports hitscan, projectile, and melee behaviours. Weapon definitions and loadouts belong in the game repository.

The engine does not yet provide a general animated first-person viewmodel or imported-audio pipeline. Use the current supported feedback systems and simple presentation until a dedicated art/audio plan exists.

### 5.3 Damage and feedback

The player should receive clear, non-ambiguous feedback when taking damage. Enemies should visibly or otherwise clearly react to hits and defeat. The prototype should avoid making damage state depend only on a console message.

Exact health values, damage numbers, ammo capacity, reload time, fire rate, recoil, and damage feedback style are balancing decisions to be set through playtesting.

## 6. Enemy encounter

The first slice requires one enemy archetype. Its exact fictional identity is deliberately undecided.

Use the engine's existing enemy framework where it fits:
- perception by configured range, field of view, and line of sight;
- awareness and last-known-position handling;
- state transitions such as idle, patrol, investigate, pursue, engage, and return;
- grid-based navigation where the level needs it;
- damage and defeat through the combat framework.

The initial enemy should have a readable silhouette and a small, predictable behaviour set. Procedural/simple geometry is acceptable. Do not build a complex squad, tactical planner, or bespoke navigation stack for the first encounter.

The graybox level must provide valid navigation bounds/resolution if grid navigation is used. Verify that the enemy can reach the player and does not become stuck on authored geometry.

## 7. Objective and encounter state

The slice needs one objective that can be explained in one sentence and whose state is visible to the player.

Candidate implementation patterns:
- defeat a designated hostile or group;
- reach or hold a designated area;
- reach a marked destination after an encounter.

Choose one for the first implementation based on the simplest reliable engine integration. Do not combine several objective types in the first pass.

The game layer owns a small encounter state model, at minimum:
- ready / not yet started;
- active;
- success;
- failure.

The implementation should prevent duplicate completion, stop or pause combat when appropriate, and make retry restore a known initial state. A custom game system is preferable to adding one-off rules to the engine.

## 8. Level and presentation

The first level should be a compact graybox environment authored with LevelDefinition data. Prioritize:
- a safe spawn area;
- a readable route through the space;
- at least one useful cover/line-of-sight decision;
- enough room for the enemy to navigate;
- a clearly marked objective area or target;
- level boundaries that prevent accidental escape from the encounter.

Use the engine's current procedural geometry, materials, lighting, and HUD capabilities. Keep level data and game-specific UI in the game repository.

The minimum HUD should communicate only what the encounter needs: crosshair, current weapon/ammunition where applicable, player condition, and objective state. Avoid building a full menu/settings framework before the encounter works.

## 9. First Contact acceptance criteria

First Contact is accepted when all of the following are true:

### Runtime and controls
- The application starts from a clean install using documented commands.
- The game initializes without uncaught errors.
- The player spawns in the intended location.
- Keyboard/mouse movement and look work.
- Losing pointer capture pauses safely; resuming does not leave stale held-key input.
- The player collides with the level and can complete the route without developer noclip.

### Combat
- The primary weapon fires using the documented input.
- Fire timing, hit detection, and damage behave consistently.
- The enemy detects and responds to the player.
- The enemy can be damaged and defeated, or the chosen objective condition can otherwise be completed.
- Player damage/failure feedback is clear.

### Objective and replay
- The objective is communicated before or during the encounter.
- Objective completion is triggered exactly once.
- Success and failure states are distinguishable.
- Retry/restart returns the player, enemy, weapon, and objective to a known initial state.

### Verification
- Typechecking, unit/integration tests, production build, and browser acceptance tests pass in the game's own CI.
- Tests cover the game-specific encounter state and at least one objective/combat path.
- A human playtest confirms that the encounter is completable and understandable.
- Visual quality and real-GPU performance are reported separately from automated test results.

## 10. Deferred systems

Do not implement these merely to make the prototype feel like a larger game:

- multi-weapon arsenal and weapon upgrade trees;
- persistent player progression or save/load;
- inventory, crafting, and economy;
- dialogue, cutscenes, or branching campaign state;
- faction simulation and morality/reputation scoring;
- planetary travel, vehicles, and large streaming worlds;
- multiplayer;
- general-purpose interaction, asset, or animation frameworks.

These should be revisited only when the core encounter provides evidence that they are needed.
