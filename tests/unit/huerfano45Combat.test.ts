/**
 * The Huerfano .45 driven through the engine's real combat stack (no renderer, no DOM):
 * WeaponController -> Armory (hitscan) -> CollisionWorld (hit detection) -> DamageSystem.
 */
import { describe, expect, it } from 'vitest';
import {
  Armory,
  BrushCollisionWorld,
  CollisionLayer,
  DamageSystem,
  EntityManager,
  Health,
  ProjectileSystem,
  WeaponController,
  boxShape,
  health,
  transformShape,
  vec3,
  type Aim,
  type FireMode,
  type Triggers,
  type WeaponDefinition,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import { FIRST_CONTACT_LOADOUT, HUERFANO_45, HUERFANO_45_DAMAGE, HUERFANO_45_ID } from '../../src/game/weapons/huerfano45.ts';

const AIM_DOWN_Z: Aim = { origin: vec3(0, 1.6, 0), yaw: 0, pitch: 0, speed: 0, crouched: false };
const PRESS: Triggers = { primaryHeld: true, primaryPressed: true, alternateHeld: false, alternatePressed: false, reload: false };
const IDLE: Triggers = { primaryHeld: false, primaryPressed: false, alternateHeld: false, alternatePressed: false, reload: false };
/** Longer than the .45's fire interval (60 / 300 = 0.2 s), so each press is a fresh shot. */
const BETWEEN_SHOTS = 0.25;

/** A fresh world: one shooter, one target `distance` metres straight ahead, and the .45 equipped. */
function world(distance: number, targetHealth = 100, loadout: readonly WeaponDefinition[] = [HUERFANO_45]) {
  const entities = new EntityManager();
  const collision = new BrushCollisionWorld();
  const damage = new DamageSystem(entities);
  const projectiles = new ProjectileSystem(collision, damage);
  const armory = new Armory(collision, entities, damage, projectiles);

  const shooter = entities.create('shooter', ['player']);
  const shooterCollider = collision.add(boxShape(vec3(0.4, 1.8, 0.4)), {
    name: 'shooter',
    layer: CollisionLayer.Character,
    entityId: shooter.id,
  });
  const target = entities.create('target', ['enemy']).set(Health, health(targetHealth));
  collision.add(transformShape(boxShape(vec3(1, 2, 1)), vec3(0, 1, distance)), {
    name: 'target',
    layer: CollisionLayer.Character,
    entityId: target.id,
  });

  const controller = new WeaponController(armory, loadout, {
    entityId: shooter.id,
    colliders: () => [shooterCollider],
  });
  const fired: FireMode[] = [];
  controller.onFired.subscribe((mode) => fired.push(mode));
  return { entities, damage, controller, target, fired };
}

/** Advances the controller in fixed steps, so cadence and reloads behave as in play. */
function step(controller: WeaponController, triggers: Triggers, seconds: number): void {
  const frames = Math.max(1, Math.round(seconds * 60));
  for (let i = 0; i < frames; i++) controller.tick(i === 0 ? triggers : { ...triggers, primaryPressed: false, reload: false }, AIM_DOWN_Z, 1 / 60);
}

describe('Huerfano .45 definition', () => {
  it('is the only weapon in the First Contact loadout, with the expected identity', () => {
    expect(FIRST_CONTACT_LOADOUT.map((weapon) => weapon.id)).toEqual([HUERFANO_45_ID]);
    expect(HUERFANO_45.primary.trigger).toBe('single');
    expect(HUERFANO_45.ammo).toEqual({ magazine: 7, reserve: 49, reloadSeconds: 1.6 });
  });

  it('keeps the damage value in the hitscan spec that the engine reads', () => {
    expect(HUERFANO_45.primary.fire).toMatchObject({ behaviour: 'hitscan', damage: HUERFANO_45_DAMAGE });
  });
});

describe('firing through the engine combat API', () => {
  it('fires one round per press, emits onFired once, and uses a round from the magazine', () => {
    const w = world(10);
    expect(w.controller.ammo).toEqual({ magazine: 7, reserve: 49 });
    w.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    expect(w.fired).toHaveLength(1);
    expect(w.controller.ammo?.magazine).toBe(6);
    expect(w.controller.ammo?.reserve).toBe(49);
  });

  it('is semi-automatic: holding the trigger does not fire again', () => {
    const w = world(10);
    step(w.controller, PRESS, 1);
    expect(w.fired).toHaveLength(1);
    expect(w.controller.ammo?.magazine).toBe(6);
  });

  it('fires again on each new press once the cadence allows it', () => {
    const w = world(10);
    w.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    step(w.controller, IDLE, BETWEEN_SHOTS);
    w.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    expect(w.fired).toHaveLength(2);
  });

  it('hits a target ahead and applies the .45 damage through the engine damage system', () => {
    const w = world(10);
    w.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    expect(w.entities.get(w.target.id)?.get(Health)?.current).toBe(100 - HUERFANO_45_DAMAGE);
  });

  it('defeats a 100-health hostile in three hits', () => {
    const w = world(10, 100);
    for (let shot = 0; shot < 3; shot++) {
      w.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
      step(w.controller, IDLE, BETWEEN_SHOTS);
    }
    expect(w.damage.isAlive(w.target.id)).toBe(false);
  });

  it('misses a target it does not face, leaving its health untouched', () => {
    const w = world(10);
    w.controller.tick(PRESS, { ...AIM_DOWN_Z, yaw: Math.PI }, 1 / 60);
    expect(w.fired).toHaveLength(1);
    expect(w.entities.get(w.target.id)?.get(Health)?.current).toBe(100);
  });

  it('reloads from reserve, and an empty magazine does not fire', () => {
    const w = world(10);
    for (let shot = 0; shot < 7; shot++) {
      w.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
      step(w.controller, IDLE, BETWEEN_SHOTS);
    }
    expect(w.controller.ammo?.magazine).toBe(0);
    const firedBefore = w.fired.length;
    w.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    expect(w.fired).toHaveLength(firedBefore);

    w.controller.reload();
    step(w.controller, IDLE, 1.7);
    expect(w.controller.ammo).toEqual({ magazine: 7, reserve: 42 });
  });
});

describe('restart hygiene', () => {
  it('a fresh combat setup starts with full ammunition and no leftover fire state', () => {
    const first = world(10);
    first.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    first.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    const second = world(10);
    expect(second.controller.ammo).toEqual({ magazine: 7, reserve: 49 });
    second.controller.tick(PRESS, AIM_DOWN_Z, 1 / 60);
    expect(second.fired).toHaveLength(1);
  });
});
