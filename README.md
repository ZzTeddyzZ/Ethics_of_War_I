# ETHICS OF WAR I

**A first-person science-fiction shooter set across the Solar System, built on the reusable Ethics I Engine.**

This repository contains the game: its missions, locations, weapons, enemies, rules, progression, and presentation. The reusable engine is maintained separately in [Ethics I Engine](https://github.com/ZzTeddyzZ/Ethics_I_Engine).

## Project status

**Phase:** Project foundation / First Contact  
**Current build:** Documentation baseline; gameplay implementation has not started.

The first playable target is a compact, replayable FPS encounter. We will build outward from a complete experience rather than attempting the entire Solar System at once.

## Project documents

- [Game Charter](docs/GAME_CHARTER.md) — identity, design intent, scope, and unresolved creative decisions.
- [Gameplay Specification](docs/GAMEPLAY_SPEC.md) — the first playable loop, controls, combat, enemy, objective, and acceptance criteria.
- [Technical Plan](docs/TECHNICAL_PLAN.md) — engine integration, runtime composition, repository structure, and verification.
- [Milestones](docs/MILESTONES.md) — staged development and exit criteria.

## First Contact

The first vertical slice will establish first-person movement, one weapon, one enemy archetype, one objective, and reliable success/failure/retry behaviour in a small graybox environment. Its location and story framing remain open until the creative direction is settled.

## Development principles

- Keep game-specific code and content in this repository.
- Keep reusable technology in Ethics I Engine.
- Import only documented public engine APIs.
- Pin the engine revision; do not build against a moving branch.
- Test game logic, browser behaviour, and human playability as distinct forms of evidence.
- Label placeholders and unresolved design assumptions honestly.

See [docs/TECHNICAL_PLAN.md](docs/TECHNICAL_PLAN.md) for the current engine baseline and integration strategy.
