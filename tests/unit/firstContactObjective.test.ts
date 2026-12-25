/**
 * First Contact's objective pad (hybrid objective, A1.1). Checks the level data, the completion trigger's
 * geometry, and the trigger on the real Havok backend with the player's hull size. The completion rules are in
 * encounterState.test.ts. Browser checks cover the full path.
 */
import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { BrushCollisionWorld, EntityManager, HavokBackend, NavGrid, PhysicsWorld, buildLevel, vec3, type PhysicsEvent } from '../../vendor/ethics-i-engine/engine/index.ts';
import { M0_OBJECTIVE_PAD, M0_SESSION_LEVEL } from '../../src/game/sessionLevel';
import { HOSTILE_POSITION, OBJECTIVE_TRIGGER } from '../../src/game/encounter/firstContact';

const pads = (M0_SESSION_LEVEL.props ?? []).filter((p) => p.tags?.includes('objective'));
const pad = pads[0];

function nav(): NavGrid {
  const collision = new BrushCollisionWorld();
  for (const solid of buildLevel(M0_SESSION_LEVEL).solids) collision.add(solid.shape, { name: solid.name });
  return NavGrid.build(collision, { min: vec3(-11, 0, -11), max: vec3(11, 1.1, 11), cellSize: 0.5, agentWidth: 0.8 });
}

describe('First Contact objective pad (M0 chamber)', () => {
  it('has exactly one objective pad: a walkable slab with no physics of its own', () => {
    expect(pads).toHaveLength(1);
    expect(pad.kind).toBe('box');
    if (pad.kind !== 'box') return;
    expect(pad.physics).toBeUndefined();
    expect(pad.position.y).toBe(0);
    expect(pad.size.y).toBeLessThan(0.45); // a step height, so it is walked onto, not climbed
  });

  it('sits inside the chamber, clear of the Townie spawn', () => {
    expect(Math.abs(pad.position.x)).toBeLessThan(11 - 1.5);
    expect(Math.abs(pad.position.z)).toBeLessThan(11 - 1.5);
    const d = Math.hypot(pad.position.x - HOSTILE_POSITION.x, pad.position.z - HOSTILE_POSITION.z);
    expect(d).toBeGreaterThan(4);
  });

  it('the completion trigger covers the pad and rises from the floor to head height', () => {
    const { centre, halfExtents } = OBJECTIVE_TRIGGER;
    expect(centre.x).toBe(M0_OBJECTIVE_PAD.position.x);
    expect(centre.z).toBe(M0_OBJECTIVE_PAD.position.z);
    expect(centre.y - halfExtents.y).toBe(0); // from the floor
    expect(centre.y + halfExtents.y).toBeGreaterThanOrEqual(1.8); // at least a standing hull's height
    expect(halfExtents.x).toBeGreaterThanOrEqual(M0_OBJECTIVE_PAD.size.x / 2);
    expect(halfExtents.z).toBeGreaterThanOrEqual(M0_OBJECTIVE_PAD.size.z / 2);
  });

  it('is reachable on foot from the start, around the barrier', () => {
    const start = M0_SESSION_LEVEL.spawns[0]!.position;
    const goal = vec3(pad.position.x, 0, pad.position.z);
    expect(nav().findPath(start, goal)).not.toBeNull();
    // The straight line crosses the centre barrier (z 1.4..2.6), so the route must bend around it.
    expect(nav().isLineWalkable(start, goal)).toBe(false);
  });
});

describe('completion trigger on the Havok backend (the engine occupancy path the player uses)', () => {
  it('the hull overlaps the trigger on the pad only, and the enter event carries the trigger body and player entity', async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const backend = await HavokBackend.create(scene, { gravity: { x: 0, y: 0, z: 0 } });
    const world = new PhysicsWorld(backend, new BrushCollisionWorld(), new EntityManager());
    try {
      const { centre, halfExtents } = OBJECTIVE_TRIGGER;
      const body = world.createBody({
        name: 'pad trigger',
        motion: 'static',
        pose: { position: centre, rotation: { x: 0, y: 0, z: 0, w: 1 } },
        shapes: [{ kind: 'box', halfExtents }],
        trigger: true,
      });
      // PlayerPhysicsInteraction.updateOccupancy: the player's hull centre is feet + half its height.
      const hull = vec3(0.4, 0.9, 0.4);
      const hullAt = (x: number, z: number) => vec3(x, 0.9, z);
      expect(world.overlappingTriggers(hullAt(centre.x, centre.z), hull)).toContain(body);
      expect(world.overlappingTriggers(hullAt(centre.x, centre.z + 10), hull)).not.toContain(body);
      // Just outside the pad's north edge, the hull does not overlap.
      expect(world.overlappingTriggers(hullAt(centre.x, centre.z + halfExtents.z + hull.z + 0.05), hull)).not.toContain(body);

      const events: PhysicsEvent[] = [];
      world.onEvent.subscribe((event) => events.push(event));
      world.reportOccupancy(body, 42, true);
      world.reportOccupancy(body, 42, false);
      const enter = events.find((e) => e.kind === 'trigger-enter');
      expect(enter).toMatchObject({ bodyA: body, entityB: 42 });
      expect(events.some((e) => e.kind === 'trigger-exit' && e.entityB === 42)).toBe(true);
    } finally {
      backend.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
});
