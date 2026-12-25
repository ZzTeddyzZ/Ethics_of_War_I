# ETHICS OF WAR I — GAME CHARTER

**Project:** Ethics of War I  
**Working subtitle:** Solar System FPS  
**Document status:** Working charter, version 0.1  
**Authority:** This charter defines the current project direction. Decisions marked *provisional* are useful defaults for development, not immutable canon.

## 1. Identity and purpose

**Ethics of War I is a first-person science-fiction shooter set across the Solar System, built on the reusable Ethics I Engine.**

The game repository owns the player experience: its fiction, missions, locations, weapons, enemies, progression, presentation, and game-specific rules. Ethics I Engine supplies reusable technology. Game-specific content and rules should remain in this repository unless a later, demonstrated second use justifies promoting them into the engine.

The immediate objective is not to simulate the entire Solar System at once. It is to prove the central first-person experience in a small, complete, replayable slice, then expand deliberately.

The title invites the game to examine the conduct and consequences of war. It does **not** yet prescribe a morality meter, branching reputation system, faction structure, or particular political thesis. Those are creative decisions still to be developed.

## 2. Design intent

The game should combine responsive FPS play with the sense that the player is moving through a larger Solar System shaped by conflict. Locations should feel distinct and purposeful; combat should have context beyond simply accumulating kills.

The intended experience should be:

- **Immediate:** movement, aiming, firing, hit response, and enemy behaviour should feel understandable and responsive.
- **Tactically legible:** the player should be able to read threats, cover, routes, objectives, and combat feedback.
- **Exploratory:** locations should reward observation and movement rather than functioning only as interchangeable arenas.
- **Contextual:** missions and encounters should eventually communicate why a conflict exists and what is at stake.
- **Expandable:** new locations, enemy definitions, weapons, and mission rules should be added primarily in the game layer, without unnecessary engine changes.

These are design goals. They are not claims that the current prototype already satisfies them.

## 3. Working pillars

### 3.1 First-person action is the foundation

The core interaction is first-person movement and combat. The game should establish reliable locomotion, aim, weapon response, enemy feedback, and readable encounter pacing before adding broad progression or large-scale simulation.

### 3.2 The Solar System is a setting, not a scope requirement

Earth, the Moon, Mars, and other destinations provide a long-term canvas. Each location should have a reason to exist in gameplay and fiction. A convincing small location is more valuable than a huge empty map.

Differences in gravity, atmosphere, visibility, traversal, and environmental hazards are potential design tools. They must be implemented and tested as game features; they are not assumed to exist merely because a location is off-world.

### 3.3 Conflict has context

Combat should eventually sit inside a comprehensible situation: an objective, competing interests, constraints, and consequences. The title's ethical dimension should emerge through authored situations and player-facing choices rather than being reduced automatically to a score or alignment bar.

The exact narrative premise, factions, player role, and form of ethical choice remain open.

### 3.4 Build outward from complete experiences

Each milestone should deliver something playable, testable, and reviewable. Prefer a compact encounter with a beginning, middle, and end over disconnected systems or large amounts of unfinished content.

## 4. Initial product boundary

### Target for the first development phase

- Single-player.
- First-person perspective.
- Desktop browser.
- Keyboard and mouse.
- TypeScript application built around Ethics I Engine.
- A compact, restartable mission/encounter.
- Procedural or simple authored geometry until a model and asset pipeline is deliberately selected.

The target reflects the current engine's implemented platform. It is not a permanent statement about the game's eventual release platform.

### Not part of the first playable slice

- A continuous, planet-scale open world.
- Seamless travel between planets or orbital bodies.
- Vehicles, spacecraft piloting, or orbital simulation.
- Multiplayer, networking, or dedicated servers.
- A general-purpose inventory, crafting, or economy system.
- A complete campaign, faction simulator, or branching morality framework.
- A custom visual level editor.
- Large imported character/animation libraries.

These may be considered later. None should delay proving the core encounter.

## 5. First Contact

**First Contact** is the name of the first vertical-slice milestone. It is a development milestone, not a commitment about the game's opening story or the first canonical meeting between characters or factions.

Its purpose is to deliver one complete playable encounter in a small graybox environment:

1. The player enters a level and can move, look, jump, and navigate its space.
2. The player has one functional weapon and can fire it with clear feedback.
3. At least one enemy uses the engine's existing perception and combat behaviour.
4. The player can understand and complete one objective.
5. Success, failure, and restart/retry behaviour are clear.
6. The encounter can be repeated reliably.

The environment's final Solar System location, story context, art direction, and named characters are intentionally not fixed by this milestone.

## 6. Technical and creative boundaries

- Keep reusable engine systems in the Ethics I Engine repository.
- Keep game rules, level data, loadouts, enemy definitions, mission state, UI composition, and fiction here.
- Use documented public engine APIs. Do not depend on engine internals or invent APIs that do not exist.
- Do not add a runtime dependency without a clear need and an explicit record of the decision.
- Treat visual quality, real-GPU performance, and gameplay feel as separate validation tasks from compilation and automated tests.
- Use placeholder geometry honestly; do not present placeholders as finished art.
- Record significant design and architecture decisions so that they can be reviewed and revised.

## 7. Collaboration and verification

This project may be developed by the project owner, AI assistants, and other collaborators. Work must be reviewable and its verification reported accurately.

Every meaningful change should state:
- what changed;
- why it belongs in the game rather than the engine;
- what automated checks were run and their actual result;
- what was inspected manually;
- what remains uncertain or incomplete.

A green automated check does not establish visual quality, hardware-GPU performance, good game feel, or design success. Those require separate review.

The project owner retains final authority over creative direction and releases. Disagreement should be accompanied by reasons and alternatives, not hidden behind implementation.

## 8. Open design decisions

The following are intentionally unresolved and should be settled through focused design work rather than silently invented during implementation:

- Player identity, role, motivation, and point of view.
- Historical period, political situation, factions, and cause of the conflict.
- Opening location and the first canonical mission.
- Art direction, visual language, and tone.
- Weapon roster, weapon identities, and combat balance.
- Enemy types, intelligence, and faction relationships.
- Whether the game uses ethical decisions, and how consequences are represented.
- Progression, equipment persistence, and campaign structure.
- Space travel, vehicles, and transitions between destinations.
- Target release platform and distribution/licensing.

Until these are decided, the First Contact prototype should use neutral placeholders and avoid locking in story canon.

## 9. Change control

This charter is a working document. Update it when the project's identity or governing scope changes. Record material technical decisions in the technical plan or a dedicated decision record. Preserve unresolved questions as unresolved; do not turn a convenient prototype assumption into permanent canon without review.
