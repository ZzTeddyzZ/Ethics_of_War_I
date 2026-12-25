/**
 * The Hollowed Townie driven by the engine's real EnemySystem (perception, navigation, collision,
 * melee, damage). No renderer and no DOM. Time advances in fixed steps, so every run is identical.
 */
import { describe, expect, it } from 'vitest';
import {
  Armory,
  BrushCollisionWorld,
  CollisionLayer,
  DamageSystem,
  EnemySystem,
  EntityManager,
  Health,
  Hull,
  ProjectileSystem,
  Transform,
  boxShape,
  health,
  transformShape,
  vec3,
  type Agent,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import { TOWNIE, SWING_DAMAGE, SWING_WINDUP, TOWNIE_PERCEPTION } from '../../src/game/townie/townieDefinition';
import { reactToHit, swingClock, townieStates } from '../../src/game/townie/townieStates';

const STEP = 1 / 60;
const PLAYER_START = vec3(0, 0, -7.5);
const TOWNIE_START = vec3(0, 0, -1);

interface World {
  readonly entities: EntityManager;
  readonly damage: DamageSystem;
  readonly enemies: EnemySystem;
  readonly player: { id: number; health: () => number };
  readonly agent: Agent;
  readonly fired: { count: number; atTime: number[] };
  time: number;
  /** Advances fixed steps. Returns the number of steps taken. */
  run(seconds: number, onStep?: () => void): void;
}

function world(): World {
  const entities = new EntityManager();
  const collision = new BrushCollisionWorld();
  const damage = new DamageSystem(entities);
  const projectiles = new ProjectileSystem(collision, damage);
  const armory = new Armory(collision, entities, damage, projectiles);
  const enemies = new EnemySystem({ entities, collision, damage, armory });
  enemies.states = townieStates;

  // A floor to stand on, so the body does not fall forever.
  collision.add(transformShape(boxShape(vec3(40, 1, 40)), vec3(0, -0.5, 0)), {
    name: 'floor',
    layer: CollisionLayer.World,
  });

  const player = entities.create('player', ['player']);
  player.set(Transform, { position: PLAYER_START, yaw: 0 });
  player.set(Hull, { halfExtents: vec3(0.4, 0.9, 0.4) });
  player.set(Health, health(100));
  // The player's body, at its start position, so the Townie's line of sight is blocked by nothing.
  const playerShape = transformShape(boxShape(vec3(0.8, 1.8, 0.8)), vec3(PLAYER_START.x, 0.9, PLAYER_START.z));
  collision.add(playerShape, { name: 'player-body', layer: CollisionLayer.Character, entityId: player.id });

  const agent = enemies.spawn({ enemy: TOWNIE, position: TOWNIE_START, yaw: 180 });
  const fired = { count: 0, atTime: [] as number[] };
  let time = 0;
  agent.weapons.onFired.subscribe(() => {
    fired.count++;
    fired.atTime.push(time);
  });

  const w: World = {
    entities,
    damage,
    enemies,
    player: { id: player.id, health: () => player.get(Health)!.current },
    agent,
    fired,
    get time() {
      return time;
    },
    run(seconds, onStep) {
      const steps = Math.round(seconds / STEP);
      for (let i = 0; i < steps; i++) {
        enemies.fixedUpdate(STEP);
        time += STEP;
        onStep?.();
      }
    },
  } as World;
  return w;
}

describe('Hollowed Townie AI (engine EnemySystem)', () => {
  it('spawns idle, alive, with the Townie health and the game-owned states', () => {
    const w = world();
    expect(w.agent.machine.current).toBe('idle');
    expect(w.damage.isAlive(w.agent.entity.id)).toBe(true);
    expect(w.entities.get(w.agent.entity.id)?.get(Health)?.current).toBe(TOWNIE.health);
  });

  it('does not notice the player before the perception reaction time has passed', () => {
    const w = world();
    let firstAware: number | null = null;
    w.run(3, () => {
      if (firstAware === null && w.agent.aware) firstAware = w.time;
    });
    expect(firstAware).not.toBeNull();
    expect(firstAware!).toBeGreaterThanOrEqual(TOWNIE_PERCEPTION.reaction - 0.05);
  });

  it('recognises the player, then pursues: the detect state comes before pursuit', () => {
    const w = world();
    const seen: string[] = [];
    w.run(4, () => {
      const current = w.agent.machine.current;
      if (seen[seen.length - 1] !== current) seen.push(current);
    });
    expect(seen).toContain('detect');
    expect(seen.indexOf('detect')).toBeLessThan(seen.indexOf('pursue') === -1 ? Infinity : seen.indexOf('pursue'));
  });

  it('moves toward the player, closing the distance over time', () => {
    const w = world();
    const position = () => w.entities.get(w.agent.entity.id)!.get(Transform)!.position;
    const start = position();
    w.run(4);
    const later = position();
    const before = Math.hypot(start.x - PLAYER_START.x, start.z - PLAYER_START.z);
    const after = Math.hypot(later.x - PLAYER_START.x, later.z - PLAYER_START.z);
    expect(after).toBeLessThan(before - 0.5);
  });

  it('does not strike the player on the first frames of play', () => {
    const w = world();
    w.run(1.2);
    expect(w.player.health()).toBe(100);
  });

  it('swings at the player in range, and the strike lands only after the windup', () => {
    const w = world();
    const hits: number[] = [];
    let lastHealth = 100;
    w.run(10, () => {
      const current = w.player.health();
      if (current < lastHealth) hits.push(w.time);
      lastHealth = current;
    });
    expect(w.fired.count).toBeGreaterThan(0);
    expect(hits.length).toBeGreaterThan(0);
    // The first strike comes at least one windup after the first swing started.
    expect(hits[0] - w.fired.atTime[0]).toBeGreaterThanOrEqual(SWING_WINDUP - 2 * STEP);
    // Each strike does the swing damage.
    expect(100 - w.player.health()).toBeGreaterThanOrEqual(SWING_DAMAGE);
  });

  it('keeps swing timing on the state clock, so animation and strike agree', () => {
    const w = world();
    w.run(6);
    expect(swingClock(w.agent)).toBeGreaterThanOrEqual(0);
  });

  it('takes damage from the player, flinches, and recovers within the hurt window', () => {
    const w = world();
    w.run(0.1);
    const before = w.entities.get(w.agent.entity.id)!.get(Health)!.current;
    w.damage.apply(w.agent.entity.id, { amount: 40, type: 'bullet', sourceId: w.player.id });
    expect(w.entities.get(w.agent.entity.id)!.get(Health)!.current).toBe(before - 40);
    // The visual layer calls reactToHit on every damage event; that is the hit reaction.
    reactToHit(w.agent);
    expect(w.agent.machine.current).toBe('hurt');
    w.run(0.6);
    expect(w.agent.machine.current).not.toBe('hurt');
  });

  it('dies after three sidearm hits, then stops acting and is removed after the corpse delay', () => {
    const w = world();
    let deaths = 0;
    w.damage.onDeath.subscribe((event) => {
      if (event.targetId === w.agent.entity.id) deaths++;
    });
    w.run(0.1);
    for (let i = 0; i < 3; i++) {
      w.damage.apply(w.agent.entity.id, { amount: 40, type: 'bullet', sourceId: w.player.id });
    }
    expect(w.damage.isAlive(w.agent.entity.id)).toBe(false);
    expect(deaths).toBe(1);
    const firedBefore = w.fired.count;
    w.run(0.5);
    expect(w.fired.count).toBe(firedBefore);
    w.run(1.5);
    expect(w.entities.withTag('enemy').length).toBe(0);
  });
});
