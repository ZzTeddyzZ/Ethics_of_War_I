/**
 * Walsenburg A1.1 objective trigger on the real Havok backend (NullEngine, no renderer).
 * Checks what the ENGINE reports: one trigger-enter per entry, one trigger-exit per exit.
 * Exactly-once completion and retry reset are GAME-layer behaviour; they are not wired for this level yet
 * and are not claimed here.
 */
import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { HavokBackend, buildProp, vec3, type BackendEvent } from '../../vendor/ethics-i-engine/engine/index.ts';
import { WALSENBURG_A1_LEVEL } from '../../src/game/levels/walsenburgA1Level';

const TICK = 1 / 120;
const SURFACE = { friction: 0.6, staticFriction: 0.6, restitution: 0.1, frictionCombine: 'average', restitutionCombine: 'average', density: 1000 } as const;
const ALL = { layer: 1, mask: 0xffff };

const objective = (WALSENBURG_A1_LEVEL.props ?? []).find((p) => p.tags?.includes('objective'));
if (!objective || objective.kind !== 'box') throw new Error('objective prop missing or not a box');
const built = buildProp(objective);

async function world() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const backend = await HavokBackend.create(scene, { gravity: { x: 0, y: 0, z: 0 } });
  const events: BackendEvent[] = [];
  backend.onEvent((event) => events.push(event));
  return {
    backend,
    events,
    run(seconds: number) {
      for (let i = 0; i < Math.round(seconds / TICK); i++) backend.step(TICK);
    },
    dispose() {
      backend.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}

describe('(2) objective trigger activation (engine trigger events on Havok)', () => {
  it('reports one enter per entry and one exit per exit (the game layer must latch completion)', async () => {
    const w = await world();
    try {
      const { position } = built;
      if (objective.kind !== 'box') throw new Error('objective must be a box');
      const half = vec3(objective.size.x / 2, objective.size.y / 2, objective.size.z / 2);
      const trigger = 1;
      w.backend.createBody(trigger, {
        motion: 'static',
        pose: { position: vec3(position.x, position.y + half.y, position.z), rotation: { x: 0, y: 0, z: 0, w: 1 } },
        reportEvents: true,
      });
      w.backend.setShapes(trigger, [{ spec: { kind: 'box', halfExtents: half }, options: { surface: { ...SURFACE }, filter: ALL, trigger: true } }]);

      const probe = 2;
      const outside = { position: vec3(-10.5, 1, -5), rotation: { x: 0, y: 0, z: 0, w: 1 } };
      const inside = { position: vec3(-10.5, 1, -17.5), rotation: { x: 0, y: 0, z: 0, w: 1 } };
      w.backend.createBody(probe, { motion: 'dynamic', pose: outside, mass: 1, reportEvents: true });
      w.backend.setShapes(probe, [{ spec: { kind: 'sphere', radius: 0.3 }, options: { surface: { ...SURFACE }, filter: ALL } }]);
      w.backend.setMass(probe, 1);

      const count = (kind: string) => w.events.filter((e) => e.kind === kind && (e.bodyA === trigger || e.bodyB === trigger)).length;

      w.run(0.5);
      expect(count('trigger-enter')).toBe(0);

      w.backend.setPose(probe, inside);
      w.run(1.5); // stays inside for 1.5 s
      expect(count('trigger-enter')).toBe(1);
      expect(count('trigger-exit')).toBe(0);

      w.backend.setPose(probe, outside);
      w.run(0.5);
      expect(count('trigger-exit')).toBe(1);

      w.backend.setPose(probe, inside);
      w.run(0.5);
      expect(count('trigger-enter')).toBe(2);
    } finally {
      w.dispose();
    }
  });
});
