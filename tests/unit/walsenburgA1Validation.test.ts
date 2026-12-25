/**
 * Walsenburg A1.1 graybox, checked against the engine's real collision, navigation and controller code.
 * No renderer, no DOM. Level data comes from the generator output (src/game/levels/walsenburgA1Level.ts).
 *
 * These are headless checks of the engine code path. They are not a substitute for a browser run.
 * Trigger checks are in walsenburgA1Trigger.test.ts (Havok).
 */
import { describe, expect, it } from 'vitest';
import {
  BrushCollisionWorld,
  FirstPersonController,
  NavGrid,
  buildLevel,
  vec3,
  type ReadonlyVec3,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import { WALSENBURG_A1_LEVEL, WALSENBURG_A1_NAV_OPTIONS } from '../../src/game/levels/walsenburgA1Level';

// Game movement (src/game/app.ts DEFAULT_M0_MOVEMENT): walk 7 / sprint 10 m/s, as chosen for A1.1.
const PLAYER_MOVEMENT = { maxSpeed: 7, sprintSpeed: 10, jumpHeight: 1.25, gravity: 18 };
const DT = 1 / 60;
const AGENT_HALF = WALSENBURG_A1_NAV_OPTIONS.agentWidth / 2;

const built = buildLevel(WALSENBURG_A1_LEVEL);
const spawn = (id: string) => {
  const s = WALSENBURG_A1_LEVEL.spawns.find((candidate) => candidate.id === id);
  if (!s) throw new Error(`no spawn ${id}`);
  return { position: s.position, yaw: s.yaw ?? 0 };
};
const objective = (WALSENBURG_A1_LEVEL.props ?? []).find((p) => p.tags?.includes('objective'));
if (!objective) throw new Error('no objective prop');

function world(): BrushCollisionWorld {
  const collision = new BrushCollisionWorld();
  for (const solid of built.solids) collision.add(solid.shape, { name: solid.name });
  return collision;
}

/** Solids that a walking agent must stay clear of, as plain AABBs (from the level definition). */
interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; name: string }
const solidBoxes: Box[] = WALSENBURG_A1_LEVEL.pieces
  .filter((p) => p.kind === 'box')
  .map((p) => {
    const b = p as { position: ReadonlyVec3; size: ReadonlyVec3; name: string };
    return {
      x0: b.position.x - b.size.x / 2, x1: b.position.x + b.size.x / 2,
      y0: b.position.y, y1: b.position.y + b.size.y,
      z0: b.position.z - b.size.z / 2, z1: b.position.z + b.size.z / 2,
      name: b.name,
    };
  });

/** Solids a walker can't stand on: anything at least as tall as a step (0.45 m), excluding the ground slab. */
const walls = solidBoxes.filter((b) => b.y1 > 0.45 && b.name !== 'G00 Ground slab. Top at y=0 is carriageway level');

function insideExpanded(x: number, z: number, b: Box, margin: number): boolean {
  return x > b.x0 - margin && x < b.x1 + margin && z > b.z0 - margin && z < b.z1 + margin;
}

const forwardOf = (yawDeg: number) => {
  const r = (yawDeg * Math.PI) / 180;
  return { x: Math.sin(r), z: Math.cos(r) };
};

describe('Walsenburg A1.1 level data', () => {
  it('validates with the engine level validator', async () => {
    const { validateLevel } = await import('../../vendor/ethics-i-engine/engine/index.ts');
    expect(validateLevel(WALSENBURG_A1_LEVEL)).toEqual([]);
  });
});

describe('(1) spawn orientation and yaw', () => {
  it('engine yaw 0 faces +Z; yaw 90 faces +X (math.ts forward = sin, cos)', () => {
    const f0 = forwardOf(0);
    expect(f0.z).toBeCloseTo(1);
    const f90 = forwardOf(90);
    expect(f90.x).toBeCloseTo(1);
  });

  it('the controller moves along the yaw it was given (command.forward = +1)', () => {
    const collision = world();
    const controller = new FirstPersonController(collision, PLAYER_MOVEMENT);
    const p0 = spawn('start');
    controller.teleport(vec3(p0.position.x, p0.position.y, p0.position.z));
    for (let i = 0; i < 30; i++) controller.tick({ forward: 1, right: 0, up: 0, jumpPressed: false, jumpHeld: false, yaw: (p0.yaw * Math.PI) / 180, pitch: 0 }, DT);
    const moved = controller.motion.position;
    // yaw 270 -> forward is -X. The player must move west, toward the alley.
    expect(moved.x).toBeLessThan(p0.position.x - 0.5);
    expect(Math.abs(moved.z - p0.position.z)).toBeLessThan(0.05);
  });

  it('P0 faces the objective; E1 faces the approach (dot product > 0.9 for both)', () => {
    const p0 = spawn('start');
    const e1 = spawn('enemy-e1');
    const toObj = { x: objective.position.x - p0.position.x, z: objective.position.z - p0.position.z };
    const n = Math.hypot(toObj.x, toObj.z);
    const fp = forwardOf(p0.yaw);
    expect((fp.x * toObj.x + fp.z * toObj.z) / n).toBeGreaterThan(0.9);
    const toP0 = { x: p0.position.x - e1.position.x, z: p0.position.z - e1.position.z };
    const m = Math.hypot(toP0.x, toP0.z);
    const fe = forwardOf(e1.yaw);
    expect((fe.x * toP0.x + fe.z * toP0.z) / m).toBeGreaterThan(0.9);
  });
});

describe('(4) navigation over sidewalk lips', () => {
  const nav = NavGrid.build(world(), WALSENBURG_A1_NAV_OPTIONS);

  it('the sidewalk lip (0.15 m) is walkable in both directions', () => {
    const road = vec3(0, 0, -6);
    const sidewalk = vec3(0, 0, -9.5);
    expect(nav.isWalkable(road)).toBe(true);
    expect(nav.isWalkable(sidewalk)).toBe(true);
    expect(nav.findPath(road, sidewalk)).not.toBeNull();
    expect(nav.findPath(sidewalk, road)).not.toBeNull();
  });

  it('the south sidewalk runs from P0 to the alley mouth on foot', () => {
    const p0 = spawn('start').position;
    const alley = vec3(-10.5, 0, -11.5);
    const path = nav.findPath(p0, alley);
    expect(path).not.toBeNull();
  });
});

describe('(5) navigation through the narrowest passages', () => {
  const nav = NavGrid.build(world(), WALSENBURG_A1_NAV_OPTIONS);

  it('the 1.5 m shop door admits the agent (0.6 m wide)', () => {
    expect(nav.findPath(vec3(5.75, 0, 9.5), vec3(5.75, 0, 14))).not.toBeNull();
  });

  it('the 3 m dead-end alley reaches the objective floor', () => {
    const path = nav.findPath(vec3(-10.5, 0, -9.0), vec3(objective.position.x, 0, objective.position.z));
    expect(path).not.toBeNull();
  });

  it('the agent route passes the planter C3 on the carriageway side (no path through it)', () => {
    const path = nav.findPath(vec3(8, 0, -9.5), vec3(0, 0, -9.5));
    expect(path).not.toBeNull();
    const c3 = solidBoxes.find((b) => b.name.startsWith('C3'))!;
    for (const pt of path!) expect(insideExpanded(pt.x, pt.z, c3, AGENT_HALF - 0.01)).toBe(false);
  });
});

describe('(6) enemy navigation around cover and buildings', () => {
  const nav = NavGrid.build(world(), WALSENBURG_A1_NAV_OPTIONS);

  it('E1 finds a route to P0 that avoids every wall and cover footprint', () => {
    const e1 = spawn('enemy-e1').position;
    const p0 = spawn('start').position;
    const path = nav.findPath(e1, p0);
    expect(path).not.toBeNull();
    for (const pt of path!) {
      for (const b of walls) {
        expect(insideExpanded(pt.x, pt.z, b, AGENT_HALF - 0.01), `${b.name} @ ${pt.x.toFixed(2)},${pt.z.toFixed(2)}`).toBe(false);
      }
    }
  });

  it('the straight line E1 -> P0 is blocked by the planter, so the route bends', () => {
    const e1 = spawn('enemy-e1').position;
    const p0 = spawn('start').position;
    expect(nav.isLineWalkable(e1, p0)).toBe(false);
  });
});

describe('(7) player collision against the graybox', () => {
  it('walking west along the south sidewalk stops at the planter C3 (1.2 m, above the 0.45 m step)', () => {
    const collision = world();
    const controller = new FirstPersonController(collision, PLAYER_MOVEMENT);
    const p0 = spawn('start');
    controller.teleport(vec3(p0.position.x, p0.position.y, p0.position.z));
    const cmd = { forward: 1, right: 0, up: 0, jumpPressed: false, jumpHeld: false, yaw: (270 * Math.PI) / 180, pitch: 0 };
    for (let i = 0; i < 600; i++) controller.tick(cmd, DT);
    const c3 = solidBoxes.find((b) => b.name.startsWith('C3'))!;
    // The hull's half width is 0.4 m, so the player stops just east of the planter's east face.
    expect(controller.motion.position.x).toBeGreaterThan(c3.x1);
    expect(controller.motion.position.x).toBeLessThan(c3.x1 + 0.6);
  });

  it('steps up the 0.15 m sidewalk lip from the road without jumping', () => {
    const collision = world();
    const controller = new FirstPersonController(collision, PLAYER_MOVEMENT);
    controller.teleport(vec3(0, 0, -5.5));
    const cmd = { forward: 1, right: 0, up: 0, jumpPressed: false, jumpHeld: false, yaw: 180 * Math.PI / 180, pitch: 0 };
    for (let i = 0; i < 120; i++) controller.tick(cmd, DT);
    expect(controller.motion.position.z).toBeLessThan(-8.5);
    expect(controller.motion.position.y).toBeCloseTo(0.15, 1);
  });
});

describe('(6b) sightline through cover (EnemySystem.look points at 0.3 / 0.65 / 0.9 of height)', () => {
  // FINDING, measured here and not assumed: from E1's eye (1.55 m) to P0 (25 m away), the sightline crosses
  // the 1.2 m planter at about 1.36-1.40 m. A standing player's knees (0.54 m) are hidden, but the chest
  // (1.17 m) and head (1.62 m) are visible. Partial cover at range hides only the lower body. The brief's
  // "partial cover only partly hides" must be read with this in mind. See the walsenburg-a1 brief, section C.
  it('the planter hides the knees of a standing player at P0; chest and head stay visible at 25 m', () => {
    const collision = world();
    const e1 = spawn('enemy-e1').position;
    const p0 = spawn('start').position;
    const eye = vec3(e1.x, 1.55, e1.z); // EnemySystem EYE
    const height = 1.8; // assumed standing player height
    const target = (frac: number) => vec3(p0.x, p0.y + frac * height, p0.z);
    const clear = (t: ReadonlyVec3) => {
      const dx = t.x - eye.x, dy = t.y - eye.y, dz = t.z - eye.z;
      const d = Math.hypot(dx, dy, dz);
      return collision.raycast(eye, vec3(dx / d, dy / d, dz / d), d).fraction >= 0.999;
    };
    expect(clear(target(0.3))).toBe(false); // knees, 0.54 m: behind the planter
    expect(clear(target(0.65))).toBe(true); // chest, 1.17 m: over the planter
    expect(clear(target(0.9))).toBe(true); // head, 1.62 m: over the planter
  });
});
