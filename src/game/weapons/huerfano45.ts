/**
 * Huerfano .45: the provisional first sidearm (Milestone 1, First Contact).
 *
 * This is game data for the engine's data-driven hitscan weapons. It contains no engine code.
 *
 * Provenance of the numbers: no original Ethics of War reference was available, so none of
 * these values is taken from the original weapon. The starting point is the engine's example
 * pistol (game/weapons/index.ts in the engine), adjusted toward a heavier, slower-firing
 * sidearm with fewer rounds. Every value is for playtesting; see docs/weapons/HUERFANO_45.md.
 */
import type { HitscanSpec, SoundDefinition, WeaponDefinition } from '../../../vendor/ethics-i-engine/engine/index.ts';

export const HUERFANO_45_ID = 'huerfano-45';
export const HUERFANO_45_NAME = 'Huerfano .45';
export const HUERFANO_45_DAMAGE = 40;

const shotSound: SoundDefinition = { wave: 'noise', frequency: 1400, endFrequency: 240, seconds: 0.24, volume: 0.7 };
const impactSound: SoundDefinition = { wave: 'noise', frequency: 700, endFrequency: 110, seconds: 0.09, volume: 0.25 };
const reloadSound: SoundDefinition = { wave: 'triangle', frequency: 300, endFrequency: 700, seconds: 0.18, volume: 0.25 };
const emptySound: SoundDefinition = { wave: 'square', frequency: 900, endFrequency: 700, seconds: 0.04, volume: 0.15 };

// Hitscan spec typed explicitly: the fire mode's `fire` field is the general FireSpec.
const HUERFANO_SHOT: HitscanSpec = {
  behaviour: 'hitscan',
  damage: HUERFANO_45_DAMAGE,
  range: 120,
  // Heavy rounds keep most of their energy at range.
  falloff: { start: 30, end: 90, minimum: 0.6 },
};

export const HUERFANO_45: WeaponDefinition = {
  id: HUERFANO_45_ID,
  name: HUERFANO_45_NAME,
  // Seven rounds in the magazine, a heavier round, and a slower cadence than the example pistol.
  ammo: { magazine: 7, reserve: 49, reloadSeconds: 1.6 },
  drawSeconds: 0.35,
  primary: {
    fire: HUERFANO_SHOT,
    // Semi-automatic: one shot per trigger press.
    trigger: 'single',
    rate: 300,
    spread: { degrees: 0.35, perShot: 0.8, max: 3.5, recovery: 7, moving: 1.2, crouched: 0.6 },
    recoil: { pitch: 2.4, yaw: 0.7, recovery: 8 },
    effects: {
      color: '#ffd58a',
      impactColor: '#ffe6b0',
      sounds: { fire: shotSound, impact: impactSound, reload: reloadSound, empty: emptySound },
    },
  },
};

/** The weapon loadout for First Contact. The .45 is the only weapon in this slice. */
export const FIRST_CONTACT_LOADOUT: readonly WeaponDefinition[] = [HUERFANO_45];
