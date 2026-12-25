# Huerfano .45 — first weapon for First Contact

Status: **implemented and browser-verified in the production build; visual quality review and packaged Tauri verification are not yet done.** Numbers are provisional and set for playtesting (see `docs/GAMEPLAY_SPEC.md` §5.3).

## 1. Reference status

**No original reference was available.** A search of this repository, the engine submodule (`ZzTeddyzZ/Ethics_I_Engine`), the repository history, GitHub code and repository search, and the public web found no Huerfano .45, no Ethics of War weapon art, models, textures, or documents. The appearance below is therefore **a new design**, not a reproduction. If the owner supplies the original (image, model, or notes), the "recognisable traits" section must be redone against it before the model is treated as the Huerfano .45.

## 2. Established vs. new

| Item | Source |
|---|---|
| Name "Huerfano .45", id `huerfano-45`, caliber .45 | Name only; used in the HUD and slide lettering. The engraving text is ours. |
| Semi-automatic hitscan sidearm, first and provisional | `GAMEPLAY_SPEC.md` §5.1 and `MILESTONES.md` M1 |
| Ammo, reload, damage, recoil, and spread are playtest values | `GAMEPLAY_SPEC.md` §5.3 |
| Weapon data lives in the game repo | `GAMEPLAY_SPEC.md` §5.2 |
| Refined, industrial, utilitarian look; gunmetal and graphite; restrained brass accent, gold never dominant; integration-chamber UI feel | Brief |
| Silhouette, proportions, slide profile, grip shape, sights, trigger guard, machining, markings | **New.** No prior form exists to match. |

## 3. Design (new)

Dimensions are metres in weapon space (+z toward the muzzle). Built in `src/game/viewmodel/huerfano45Model.ts`.

- **Slide**: chamfered side profile, 0.188 m long, 0.030 m tall, 0.033 m wide. Serrations on the rear, an ejection port, and a fine machined groove on each side.
- **Frame**: 0.19 m, tucked under the slide, with two recessed fasteners per side.
- **Grip**: a raked parallelogram with diamond checkering (generated texture), and a dark base plate.
- **Barrel**: radius 0.0072 m, protruding 0.02 m past the slide, with a dark bore.
- **Trigger guard, trigger, hammer**: a wire-swept guard, a small trigger, and a hammer at the slide rear.
- **Sights**: a rear notch on a base plate, and a front post with a small brass dot (the only brass on the model).
- **Markings**: "HUERFANO .45 / MK I CAL .45 / No. 0001" on both slide sides, generated on a canvas texture.

Materials (`materials.ts`, all generated in code, seeded, no image files): gunmetal steel with a machining-grain bump, dark steel, graphite polymer, checkered polymer grip, muted brass (front dot only), and a near-black bore. Gold appears only as a small accent in the HUD and the enemy visor.

## 4. First-person presentation

The engine has **no viewmodel or attachment system** (`GAMEPLAY_SPEC.md` §5.2; `vendor/ethics-i-engine/docs/WEAPON_CREATION.md` "Current limitations"). The engine is not modified. The solution is game-owned:

- `Huerfano45Viewmodel` is a normal engine `System`. It finds the engine's `first-person` camera by name (public Babylon API) and parents the weapon root to it.
- The weapon draws in rendering group 1 with its own depth clear, so world geometry cannot clip into it. The engine uses only group 0.
- `pose.ts` (pure, unit-tested) computes rest position, draw-up, recoil kick and recovery, slide cycling (computed; see limitations), look sway, walking bob, breathing, reload dip, and wall pull-back. Wall pull-back uses an engine collision raycast from the aim origin, so the barrel stays short of close surfaces.
- Recoil in the view comes from the engine (`WeaponSystem` kicks the player's view). The viewmodel's own kick is an additional, small motion.

Limitations of this approach are listed in §8.

## 5. Functional integration

- `src/game/weapons/huerfano45.ts`: the weapon definition, as game data, using the engine's `WeaponDefinition` types. Provisional values: magazine 7, reserve 49, reload 1.6 s, draw 0.35 s, hitscan damage 40, range 120 m, falloff from 30 to 90 m to 60%, semi-automatic at 300 rpm, spread 0.35° with bloom, recoil 2.4° up and 0.7° sideways.
- `src/game/app.ts` passes `DEFAULT_WEAPON_BINDINGS` (merged, because the engine's first-person defaults do not include the fire, reload, and melee keys), and builds `createCombatFramework(parts, { loadout })` inside the `systems` callback. The framework supplies firing, hitscan, hit detection, damage, and feedback.
- Feedback: the engine's tracer, impact, hit-highlight, and synthesised sounds (`WeaponFeedback`), plus the game's muzzle flash (additive billboard for 45 ms, on each shot) and the viewmodel's recoil.

## 6. First Contact encounter (minimal)

The brief's scope includes one enemy archetype, one objective, and success and failure states. I built the smallest reliable version on the engine's enemy framework (`src/game/encounter/`):

- **Enemy**: `HOSTILE_SENTRY`, a stationary archetype (`holdsPosition: true`, so no navigation grid is needed), 100 health, 26 m perception range, 110° field of view, sidearm attack at 7 damage, 100 rpm. Placed at `(0,0,-1)`, 6.5 m straight ahead of the start, so it is visible at once and has a clear line of fire. Its materials are declared in the chamber's level definition, using the project palette.
- **Objective**: "Reach the gold pad. The Hollowed Townie is in the way." Visible in the HUD with the state. (Hybrid objective, A1.1: the Townie's death is not a win.)
- **States** (`firstContactState.ts`, pure, unit-tested): `ready → active → success | failure`, idempotent, and a reset to `ready`. A second outcome is refused.
- **Failure**: the player has `Health` (100) set through the public API, so the engine's damage system resolves player death.
- **Outcome handling**: on either result, the sentry is cleared, input is disabled, and a result panel appears with a Retry button. Retry also works with `R`, because pointer lock swallows clicks on DOM buttons.
- **Retry**: a full teardown and rebuild, through the app's existing restart path (the "full teardown" option, B, in `docs/M1_LIFECYCLE.md`). Nothing carries over between attempts.

## 7. Lifecycle and cleanup

- All listeners the game adds are released: the damage-death subscription, the state subscription, the keyboard listener (`AbortController`), the viewmodel's fire subscription, and the HUD widget.
- The encounter and viewmodel are disposed by the app's cleanup list before the engine is disposed. The viewmodel's meshes, materials, and textures are disposed explicitly.
- The weapon model is built once per engine (lazily, on the first frame, when the scene exists) and is never duplicated: `built` is checked, the parent is set once, and dispose is idempotent.
- Repeated restarts are covered by the browser check that retries and then verifies a single canvas, a single engine HUD, a single objective HUD, a single result panel, and a fresh sentry with full ammunition.

## 8. Limitations and open items

- **No original reference**; the design is new (§1). Recognisability to the original cannot be assessed.
- **Visual quality is not reviewed.** Screenshots exist (`docs/weapons/screenshots/`), but no close-ups of the model or materials were taken, and the brief asks for them. Lettering and checkering are small at normal FOV; the brass dot is barely visible.
- **Slide cycling is computed but not drawn.** `ViewmodelPose` returns a slide value, but the slide mesh is not moved, so there is no visible slide travel on firing.
- **No hands or arms** (optional in the brief).
- **Ambient occlusion and post-processing on the viewmodel are unverified.** The viewmodel is drawn in group 1 after the world.
- **Packaged Tauri build not verified** for this change. Only the browser build was run. The brief's requirement that the packaged build match the browser build is open.
- **Hostile visibility at start** is confirmed in screenshots. It is 6.5 m away and engages immediately, so the player can lose health before they fire.
- **Shot reliability in headless tests**: synthetic mouse input turns the view under pointer lock, so the browser checks re-centre the aim before firing (`aimStraight` in `tests/browser/run.mjs`), and fire with the keyboard. One earlier run missed shots at this range, cause not isolated; the current checks pass consistently in the runs recorded below.
- **Font**: slide lettering uses the system monospace stack (Cascadia Mono, Consolas, Courier New), so it varies by OS.
- **Performance** on real GPUs is not measured. The browser checks run on SwiftShader.
- **Playtest values** (damage, magazine, cadence, spread, recoil, sentry stats) are unbalanced and need tuning.
- **Retry while pointer locked** uses `R` rather than a button, because a locked pointer cannot click DOM controls.

## 9. Acceptance checks (brief Part IV)

| # | Check | Evidence |
|---|---|---|
| 1 | Appears at First Contact start | Browser check "sidearm and hostile are present when play starts" (pass); `first-contact-start.png` |
| 2 | Stays positioned through movement and aiming | Pose unit tests (13, pass). Visually in the screenshots. **Not checked across a long movement and aiming session.** |
| 3 | Fires through the intended combat API | Browser check "held sidearm fires through the engine…" (pass). Unit: `huerfano45Combat.test.ts` (10 tests, pass) runs the real `WeaponController`, `Armory`, and `DamageSystem`. |
| 4 | Hits produce expected effects | Hits remove sentry health and end the encounter (browser pass); engine tracer, impact, and highlight; `first-contact-success.png` shows the outcome. |
| 5 | Feedback runs without console errors | Every browser check runs with the console-error guard on (pass). |
| 6 | Cleanup on encounter restart | Browser retry check (pass): one of each HUD element and a fresh sentry. |
| 7 | Repeated restarts do not duplicate | Covered by check 6 for one restart. **Multiple restarts not run.** |
| 8 | Packaged Tauri build shows the same weapon | **Not verified.** |

Automated results on the final code: `npm run typecheck` clean; `npx vitest run` 51 of 51 passing (7 files); `npm run build` passing; `node tests/browser/run.mjs` 10 of 10 passing on the final code (the last full run, after the aim and CSS changes, with no later code change). Screenshots are in `docs/weapons/screenshots/`.

## 10. Decisions and tradeoffs

- **Procedural Babylon over an authored GLB.** An authored model needs a pipeline (modelling tool, export, asset loading, licences) that the project does not have, and nothing in the brief needs photoreal detail. Procedural geometry keeps the weapon data-driven, deterministic, identical in browser and Tauri, and free of new dependencies (`@babylonjs/core` is already present).
- **Game-owned viewmodel over an engine feature.** The engine has none, and the brief forbids engine modification.
- **Full teardown on retry** over an in-place reset. It is simpler and avoids stale state. It costs a rebuild of the engine, which is acceptable for this scope.
- **Stationary sentry over patrolling enemies.** Navigation is not required, and the one-enemy scope is kept small and predictable.
- **Keyboard `R` for retry** because a locked pointer cannot click buttons.
- **No new dependencies.**

## M1.1 redesign (procedural, still provisional)

- Modelled with lofted solids (superellipse slide, raked grip, turned barrel and crowned muzzle, tube trigger guard) plus small boxes for serrations, the ejection port, fasteners, and sight blades. Source: `src/game/geometry/loftData.ts` (pure, unit-tested) and `src/game/viewmodel/huerfano45Model.ts`.
- Moving parts: the slide cycles rearward on each shot (`viewmodel/mechanics.ts`, unit-tested), and the magazine drops out of the grip during reload.
- Finish: dark gunmetal slide with subtle roughness variation, graphite polymer frame and grip with checkering, and a single muted brass front-sight dot.
- Markings are placeholders for review, not the owner's design: left slide "HUERFANO .45 / CAL .45 ACP", right slide "SN 00451 / PLACEHOLDER MARK".
- No GLB and no new dependency. The model is built in the game repository through the public Babylon API. The engine is not modified.
- Review images: `docs/screenshots/m1_1/weapon-*.png`, from the review page (`tests/visual/`), which is not part of the game build.
