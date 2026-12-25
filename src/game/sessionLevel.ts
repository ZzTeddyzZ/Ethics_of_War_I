import { vec3, type LevelDefinition } from '../../vendor/ethics-i-engine/engine/index.ts';

/** The First Contact objective pad: the visible marker on the floor (base position, metres). */
export const M0_OBJECTIVE_PAD = {
  position: vec3(0, 0, 6),
  size: vec3(3, 0.1, 3),
} as const;

/**
 * Minimal graybox test chamber for Milestone 0 (engine integration proof).
 *
 * This level is intentionally neutral and provisional: it establishes bounded
 * collision, ground/jump movement, lighting, shadows, and rendered landmarks
 * without locking in First Contact canon, planet, or mission layout.
 */
export const M0_SESSION_LEVEL: LevelDefinition = {
  id: 'm0-integration-chamber',
  name: 'M0 Integration Chamber',
  killY: -15,
  environment: {
    skyZenith: '#24354b',
    skyHorizon: '#9db0c4',
    sun: {
      direction: vec3(-0.6, -0.8, 0.45),
      color: '#fff1d6',
      intensity: 2.1,
    },
    ambient: {
      sky: '#a2b8ce',
      ground: '#313842',
      intensity: 0.85,
    },
  },
  materials: {
    // First Contact hostile (see src/game/encounter/firstContact.ts). Gunmetal body, gold visor used as an accent,
    // and a danger-red dissolve edge, all from the project palette.
    enemyBody: { color: '#3a424c', accent: '#2a3138', pattern: 'plain' },
    enemyVisor: {
      color: '#e6b949',
      shader: { id: 'pulse', parameters: { baseColor: '#4a3d18', glowColor: '#e6b949', intensity: 1.6, bands: 0, pulse: 0.3 } },
    },
    enemyDissolve: {
      color: '#3a424c',
      shader: { id: 'dissolve', parameters: { tint: '#3a424c', edgeColor: '#e06c58', noiseScale: 7 } },
    },
    floor: {
      color: '#5a636e',
      accent: '#2a3138',
      pattern: 'grid',
    },
    wall: {
      color: '#8e98a4',
      accent: '#3c4550',
      pattern: 'plain',
    },
    cover: {
      color: '#b97a49',
      accent: '#4a2e1a',
      pattern: 'hazard',
    },
    landmark: {
      color: '#44768a',
      accent: '#1f3742',
      pattern: 'plain',
    },
    // First Contact objective pad: the player must stand on it (see firstContact.ts). Gold, like the visor.
    objective: {
      color: '#e6b949',
      accent: '#7a5c00',
      pattern: 'fiducial',
    },
  },
  spawns: [
    {
      id: 'start',
      position: vec3(0, 0, -7.5),
      yaw: 0,
    },
  ],
  pieces: [
    // Floor slab (walkable surface at y = 0).
    {
      kind: 'box',
      name: 'chamber floor',
      material: 'floor',
      position: vec3(0, -1, 0),
      size: vec3(22, 1, 22),
    },
    // Perimeter walls enclosing the chamber so the player collides cleanly and cannot escape.
    {
      kind: 'box',
      name: 'north wall',
      material: 'wall',
      position: vec3(0, 0, -11.5),
      size: vec3(24, 4, 1),
    },
    {
      kind: 'box',
      name: 'south wall',
      material: 'wall',
      position: vec3(0, 0, 11.5),
      size: vec3(24, 4, 1),
    },
    {
      kind: 'box',
      name: 'west wall',
      material: 'wall',
      position: vec3(-11.5, 0, 0),
      size: vec3(1, 4, 22),
    },
    {
      kind: 'box',
      name: 'east wall',
      material: 'wall',
      position: vec3(11.5, 0, 0),
      size: vec3(1, 4, 22),
    },
    // Central test barrier directly ahead of spawn (+Z).
    {
      kind: 'box',
      name: 'center barrier',
      material: 'cover',
      position: vec3(0, 0, 2),
      size: vec3(3.2, 1.2, 1.2),
    },
    // Raised test platform and stairs on the east side (+X).
    {
      kind: 'box',
      name: 'east platform',
      material: 'cover',
      position: vec3(5.5, 0, 3.5),
      size: vec3(3.2, 1.2, 3.2),
    },
    {
      kind: 'stairs',
      name: 'platform stairs',
      material: 'cover',
      position: vec3(5.5, 0, 1.0),
      size: vec3(2.2, 1.2, 1.8),
      steps: 4,
    },
    // Distinct hexagonal prism landmark on the west side (-X) for depth/aim verification.
    {
      kind: 'prism',
      name: 'west beacon pillar',
      material: 'landmark',
      position: vec3(-4.8, 0, 4),
      sides: 6,
      height: 2.8,
      radius: 0.9,
    },
  ],
  // First Contact objective pad: a thin walkable marker, 6 m north of spawn and past the Townie. The
  // completion trigger is not a level prop: the encounter creates it (see OBJECTIVE_TRIGGER in firstContact.ts),
  // because a trigger prop is the same thickness as this slab and a standing hull would never overlap it.
  props: [
    {
      kind: 'box',
      name: 'objective pad',
      material: 'objective',
      position: M0_OBJECTIVE_PAD.position,
      size: M0_OBJECTIVE_PAD.size,
      tags: ['objective'],
    },
  ],
  decals: [
    {
      text: 'M0 INTEGRATION',
      caption: 'ETHICS I ENGINE BASELINE',
      position: vec3(0, 0.01, -4.5),
      surface: 'floor',
      height: 0.7,
      color: '#dbe6f2',
    },
  ],
};
