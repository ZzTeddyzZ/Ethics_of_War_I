/**
 * The Hollowed Townie: the one hostile in First Contact. Game-owned data.
 *
 * Behaviour is built on the engine's enemy plumbing (perception, navigation, collision-safe movement,
 * melee resolution, damage). Its states are game-owned (townieStates.ts). The original Townie's
 * behaviour could not be inspected, so these numbers are our own design. See docs/enemies/HOLLOWED_TOWNIE.md.
 */
import type { EnemyDefinition, WeaponDefinition, MeleeSpec } from '../../../vendor/ethics-i-engine/engine/index.ts';
import { WINDUP_SECONDS } from './townieMotion';

/** Health, in the same units as the player's. Three sidearm hits (40 each) defeat it. */
export const TOWNIE_HEALTH = 100;

/** Seconds from the start of a swing to its strike. The engine resolves the strike when the windup ends. */
export const SWING_WINDUP = WINDUP_SECONDS;
/** Seconds from the start of a swing until the Townie may swing again. */
export const SWING_RECOVERY = 1.5;
/** Melee reach from the Townie's eye, in metres. */
export const SWING_RANGE = 2.1;
/** Full arc of the swing, in degrees. */
export const SWING_ARC = 80;
export const SWING_DAMAGE = 18;

const SWING: MeleeSpec = { behaviour: 'melee', damage: SWING_DAMAGE, range: SWING_RANGE, arc: SWING_ARC };
export const TOWNIE_WEAPON: WeaponDefinition = {
  id: 'townie-swing',
  name: 'Townie swing',
  primary: {
    fire: SWING,
    trigger: 'single',
    // The engine adds 60 / rate seconds of cooldown per swing, so this gives exactly SWING_RECOVERY.
    rate: 60 / SWING_RECOVERY,
    windup: SWING_WINDUP,
  },
};

/** Movement speeds, in metres per second, by state. */
export const SPEED = { wander: 1.0, investigate: 1.7, pursue: 2.7 } as const;

export const TOWNIE_PERCEPTION = { range: 26, fov: 110, reaction: 0.9, memory: 5 };

export const TOWNIE: EnemyDefinition = {
  id: 'hollowed-townie',
  name: 'Hollowed Townie',
  health: TOWNIE_HEALTH,
  movement: { maxSpeed: SPEED.pursue },
  perception: TOWNIE_PERCEPTION,
  attack: { weapon: TOWNIE_WEAPON, range: SWING_RANGE, aimError: 4 },
  holdsPosition: false,
  searchTime: 3,
  appearance: { body: 'enemyBody', visor: 'enemyVisor', dissolve: 'enemyDissolve' },
};
