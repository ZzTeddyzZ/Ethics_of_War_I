# ETHICS OF WAR I — MILESTONES

**Document status:** Initial roadmap, version 0.1  
**Planning principle:** Each milestone should produce a verifiable, playable result. Dates are intentionally omitted until the scope and working cadence are established.

## Roadmap overview

| Milestone | Purpose | Exit condition |
| --- | --- | --- |
| M0 — Project foundation | Establish the game/engine boundary and a reproducible build | Clean checkout installs, typechecks, builds, and runs |
| M1 — First Contact | Deliver the first complete graybox FPS encounter | All First Contact acceptance criteria pass and the encounter is human-playable |
| M2 — Combat feel | Refine movement, weapons, enemies, feedback, and pacing | A repeatable encounter feels coherent and readable in playtests |
| M3 — First canonical mission | Replace placeholder framing with an approved setting and mission | One authored mission communicates its premise, objective, and resolution |
| M4 — Solar System expansion | Extend the game with additional destinations and encounter types | Each new location adds a tested gameplay distinction rather than only more map area |

## M0 — Project foundation

**Goal:** Make the repository a reliable game project that consumes a known engine revision.

Work:
- Finalize the game charter, gameplay specification, technical plan, and this roadmap.
- Pin the Ethics I Engine source at the inspected upstream commit.
- Prove the proposed source-submodule integration.
- Establish the root application, build, typecheck, test, and browser-test commands.
- Add GitHub Actions verification for pull requests and pushes to the default branch.
- Document local setup and the submodule checkout requirement.

**Exit criteria:**
- A clean recursive clone can install dependencies.
- TypeScript passes.
- The production build succeeds.
- A minimal browser page initializes and disposes the engine without uncaught errors.
- CI runs the same documented verification sequence.

**Out of scope:** gameplay content beyond a minimal startup smoke test.

## M1 — First Contact

**Goal:** Make one complete, replayable FPS encounter.

Work:
- Build a compact graybox level with safe spawn, navigable route, cover, and objective space.
- Tune the existing first-person controller for the level.
- Add one provisional hitscan sidearm.
- Add one enemy archetype using the existing AI and combat frameworks.
- Implement one game-owned objective and explicit encounter states.
- Add clear player/enemy damage feedback and minimum HUD information.
- Implement reliable success, failure, and retry.
- Add unit and browser acceptance tests.

**Exit criteria:**
- Every item in [GAMEPLAY_SPEC.md — First Contact acceptance criteria](GAMEPLAY_SPEC.md#9-first-contact-acceptance-criteria) passes.
- A human can complete the encounter without developer noclip or console intervention.
- The encounter can be restarted repeatedly without stale enemies, duplicate objectives, or retained combat state.
- Automated verification passes on the proposed commit.
- Visual quality and hardware-GPU performance have been reviewed separately and reported honestly.

## M2 — Combat feel and encounter polish

**Goal:** Improve the quality of the central loop before increasing content volume.

Candidate work:
- Tune acceleration, stopping, jump, sprint, crouch, and camera feel.
- Tune weapon cadence, recoil, hit response, reload timing, and audio feedback.
- Improve enemy readability, navigation, attack telegraphing, and difficulty.
- Improve HUD clarity and objective communication.
- Add a second encounter layout only if it tests a meaningful variation.
- Conduct repeated playtests and record concrete findings.

**Exit criteria:**
- The player can explain the controls and objective without external instruction.
- Combat feedback is readable and consistent.
- Enemy behaviour is predictable enough to learn but not trivial.
- No high-priority gameplay defect remains open in the tested slice.

## M3 — First canonical mission

**Goal:** Replace neutral prototype framing with approved fiction and authored content.

Prerequisites:
- Decide player identity and role.
- Decide the opening location, conflict premise, and relevant factions.
- Decide how the title's ethical dimension appears in this mission.
- Select an art direction and an initial asset strategy.

Candidate work:
- Author one mission with an intentional opening, objective, encounter progression, and resolution.
- Add only the narrative delivery needed to make its stakes understandable.
- Replace placeholder visuals/audio according to an approved asset plan.
- Decide whether mission results or player state need persistence.

**Exit criteria:**
- The mission has a coherent premise and resolution.
- Its gameplay supports its narrative purpose.
- Any ethical choices and their consequences are understandable without relying on an unexplained score.

## M4 — Solar System expansion

**Goal:** Add destinations and systems without sacrificing the quality of the core experience.

Potential additions:
- Additional planetary or orbital environments.
- Distinct encounter rules and environmental hazards.
- Expanded weapon and enemy rosters.
- Mission-to-mission progression and, if justified, saving.
- Vehicles or travel transitions, if approved by the design.

Each destination must justify its existence through a distinct gameplay or narrative contribution. Do not build a planet-scale environment simply to claim that a planet is present.

**Exit criteria:** To be defined when the first canonical mission and the intended structure of the wider game are known.

## Cross-milestone quality gates

Every milestone is subject to these gates:

1. **Source quality:** strict typecheck and relevant automated tests pass.
2. **Build quality:** clean production build succeeds from a documented setup.
3. **Browser behaviour:** critical acceptance paths pass in the supported browser harness.
4. **Playability:** a human can perform the intended task without developer-only intervention.
5. **Presentation:** visual and audio review is reported separately from code-level tests.
6. **Scope control:** unimplemented engine capabilities and temporary placeholders are labelled honestly.
7. **Traceability:** meaningful decisions and engine revisions are recorded.

A milestone is not complete because its files exist or because one automated check is green. It is complete when its stated exit conditions are evidenced.
