# Hollowed Townie (M1.1)

The one hostile in First Contact. It replaces the stationary sentry.

## Reference status: not available

The original Townie's behaviour is the stated reference. It could not be inspected:

- `git grep -i "townie|hollowed"` in the game repository and in `vendor/ethics-i-engine` returns no matches.
- Earlier searches of GitHub code and repositories, and of the web, found nothing.
- No reference file or recording has been supplied by the owner.

**Consequence.** The behaviour below is our own design, built on the engine's enemy plumbing. It is not a claim of fidelity to the original. When the reference is supplied, compare the behaviour against it and revise these assumptions.

## Assumptions

| Area | Assumption (ours, not verified against the original) |
|---|---|
| Health | 100. Three sidearm hits (40 each) defeat it. |
| Perception | Engine perception, range 26 m, field of view 110°, memory 5 s. Awareness needs 0.9 s of sight (`TOWNIE_PERCEPTION.reaction`). |
| Recognition | After awareness, 0.6 s of turning to face the player before committing (`RECOGNISE_SECONDS`). |
| Attack | Melee swing, 18 damage, reach 2.1 m, 80° arc. Windup 0.6 s, then the strike resolves. Recovery brings the total cycle to 1.5 s. |
| Movement | Wander 1.0 m/s, investigate 1.7 m/s, pursue 2.7 m/s. Wander stays within 2.2 m of its post. |
| Hit reaction | A flinch of 0.35 s on any hit. An already-committed windup still resolves. |
| Death | Stops acting at once. Collapses over 1.0 s, then the engine removes the entity after its 1.2 s corpse delay. |

The melee windup, the 1.5 s cycle, and the awareness delay give the player about two seconds from first sight to the first strike, which is the reaction window the brief requires. The browser suite checks that the player takes no damage on the first frame.

## Implementation

- `src/game/townie/townieDefinition.ts`: the enemy definition, the melee weapon, and the timing constants.
- `src/game/townie/townieStates.ts`: game-owned states on the engine `StateMachine` (idle, wander, detect, investigate, pursue, attack, hurt). The engine's standard states are not used, because the Townie needs a recognition beat, a fixed swing cycle, and a flinch. `reactToHit` is the single hit transition.
- `src/game/townie/townieMotion.ts`: pure pose maths for each animation state, with per-individual variation seeded from the entity id. No Babylon imports.
- `src/game/townie/townieModel.ts`: the figure, built from lofted solids (separate legs, boots, torso, arms, hands, head, neck, hair, and a face decal). Materials are generated from code.
- `src/game/townie/townieVisual.ts`: the game-owned system that shows the figure, drives it from the AI state, and releases it on destruction.

Decision: the figure is procedural, not GLB. No loader is in the dependency tree, and the brief asks for no new dependencies. A GLB would be justified only if a suitable asset were supplied.

Navigation: no navigation grid. The chamber is open, and the engine's straight-line steering with collision sliding is adequate for one Townie in it.

Visual layer: the engine's placeholder body is removed from the spawned entity (`Visual`), so only the game figure draws.

## Look

Recognisably human: a worn canvas jacket over a grey shirt collar, denim trousers, and leather boots. Deterioration is kept to the surface: greyed skin, a sunken-eyed face, and a dirtied jacket. There is no extra anatomy and no excessive decoration.

## Verification

- Unit (`tests/unit/townieMotion.test.ts`, 11): pose determinism and bounds, individual variation, pursuit against wander, windup and strike, recovery, flinch, death progression, and the timing contract (windup and cooldown match the weapon).
- Unit (`tests/unit/townieAI.test.ts`, 9): the real engine `EnemySystem` at fixed steps. Covers spawn, awareness after the reaction delay, detect before pursue, movement toward the player, no damage on the first 1.2 s, the strike landing after the windup, swing timing on the state clock, the flinch and recovery, and death with removal after the corpse delay.
- Browser (`tests/browser/run.mjs`): the Townie figure is drawn, and the player's health is exactly 100 at the start. The shooting and retry checks pass.
- Screenshots (`docs/screenshots/m1_1/`): the in-game start, firing, and reload frames come from the browser build. The `townie-*.png` poses come from the review page, with the same geometry but without game lighting.

## Not verified

- The death collapse has been reviewed only as a static pose in the review page. It has not been watched in play. The forward fall is an approximation, and a visual check is still needed.
- The packaged Windows app has not been built or tested. See the M1.1 report.
- No reference comparison (see above).
