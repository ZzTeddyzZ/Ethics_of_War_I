/**
 * Pure pose maths for the Hollowed Townie. No Babylon imports, so it is unit-tested directly.
 *
 * Conventions: angles are radians. Shoulder and hip pitch are positive when the limb swings forward
 * (toward +z, the Townie's facing). Lean is positive when the torso bends forward. Each Townie has an
 * individual profile from its seed, so two Townies never move identically.
 */
import { seededRandom } from '../random';

/** What the body is doing. The visual layer maps AI states and swing timing onto these. */
export type Anim = 'idle' | 'wander' | 'detect' | 'investigate' | 'pursue' | 'windup' | 'strike' | 'recover' | 'hurt' | 'dead';

export interface Individual {
  /** Stride and arm-swing tempo, around 1. */
  readonly cadence: number;
  /** Resting stoop, in radians. */
  readonly slouch: number;
  /** Resting head tilt, in radians. */
  readonly headTilt: number;
  /** How much the left leg drags, 0 to 1. */
  readonly limp: number;
  /** Offset for idle movement, so idles do not synchronise. */
  readonly restless: number;
}

export function individualFrom(seed: number): Individual {
  const r = seededRandom(seed * 7919 + 13);
  return {
    cadence: 0.88 + 0.24 * r(),
    slouch: 0.04 + 0.1 * r(),
    headTilt: -0.12 + 0.24 * r(),
    limp: 0.2 + 0.5 * r(),
    restless: r() * 10,
  };
}

export interface MotionInput {
  readonly anim: Anim;
  /** Seconds since the current animation began. */
  readonly time: number;
  /** Horizontal speed, metres per second. */
  readonly speed: number;
  /** Accumulated gait phase in radians. Advances with distance walked, so feet never slide. */
  readonly gait: number;
  /** Seconds since the Townie was last hit, or null. */
  readonly sinceHit: number | null;
  /** Death progress, 0 to 1. Used only for the dead animation. */
  readonly collapse: number;
  readonly individual: Individual;
}

export interface Joints {
  readonly bob: number;
  readonly lean: number;
  readonly torsoRoll: number;
  readonly headPitch: number;
  readonly headYaw: number;
  readonly headRoll: number;
  readonly shoulderL: number;
  readonly shoulderLRoll: number;
  readonly elbowL: number;
  readonly shoulderR: number;
  readonly shoulderRRoll: number;
  readonly elbowR: number;
  readonly hipL: number;
  readonly kneeL: number;
  readonly hipR: number;
  readonly kneeR: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const easeOut = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
const easeIn = (t: number): number => clamp(t, 0, 1) ** 2;
const mix = (a: number, b: number, t: number): number => a + (b - a) * clamp(t, 0, 1);

/** Irregular, human-feeling idle motion: several slow sines at uneven rates. Output is about -1..1. */
function restlessness(time: number, offset: number): number {
  return 0.5 * Math.sin(time * 0.73 + offset) + 0.3 * Math.sin(time * 1.31 + offset * 2) + 0.2 * Math.sin(time * 2.9 + offset * 3);
}

/** Joint angles for the given input. Pure and deterministic. */
export function townieJoints(input: MotionInput): Joints {
  const { anim, time, speed, gait, individual: who } = input;
  const walkBlend = clamp(speed / 1.2, 0, 1);

  // Base: a loose, slightly stooped stance, with breathing and small irregular movement.
  const breath = 0.012 * Math.sin(time * 1.7 + who.restless);
  const fidget = restlessness(time, who.restless);
  const base: Joints = {
    bob: breath,
    lean: who.slouch + 0.02 * fidget,
    torsoRoll: 0.03 * fidget,
    headPitch: 0.12 + 0.05 * fidget,
    headYaw: 0.25 * Math.sin(time * 0.41 + who.restless),
    headRoll: who.headTilt + 0.04 * fidget,
    shoulderL: 0.1 + 0.05 * fidget,
    shoulderLRoll: 0.08,
    elbowL: 0.22 + 0.06 * Math.sin(time * 0.9 + who.restless),
    shoulderR: 0.1 - 0.05 * fidget,
    shoulderRRoll: -0.08,
    elbowR: 0.22,
    hipL: 0,
    kneeL: 0.04,
    hipR: 0,
    kneeR: 0.04,
  };

  // Gait, blended in with walking speed. The left leg drags a little, which is the limp.
  const swingL = Math.sin(gait);
  const swingR = Math.sin(gait + Math.PI);
  const gaitJoints: Joints = {
    ...base,
    bob: base.bob + walkBlend * 0.035 * Math.abs(Math.cos(gait)),
    torsoRoll: base.torsoRoll + walkBlend * 0.06 * swingL,
    shoulderL: base.shoulderL - walkBlend * 0.32 * swingL,
    shoulderR: base.shoulderR - walkBlend * 0.32 * swingR,
    hipL: walkBlend * 0.36 * swingL * (1 - 0.35 * who.limp),
    hipR: walkBlend * 0.36 * swingR,
    kneeL: base.kneeL + walkBlend * 0.42 * Math.max(0, -swingL) * (1 - 0.3 * who.limp),
    kneeR: base.kneeR + walkBlend * 0.42 * Math.max(0, -swingR),
  };

  switch (anim) {
    case 'idle':
      return base;

    case 'wander':
      // Slow and a little off: head down, weight favouring one side, a hesitant head turn.
      return {
        ...gaitJoints,
        lean: gaitJoints.lean + 0.1,
        headPitch: 0.42 + 0.06 * fidget,
        headYaw: 0.35 * Math.sin(time * 0.6 + who.restless) * (1 - walkBlend * 0.5),
        torsoRoll: gaitJoints.torsoRoll - 0.06,
      };

    case 'detect': {
      // A recognisable snap: head up and toward the threat, the body stops, arms rise a little.
      const t = easeOut(time / 0.35);
      return {
        ...base,
        bob: base.bob - 0.02 * t,
        lean: mix(base.lean, 0.02, t),
        headPitch: mix(base.headPitch, -0.04, t),
        headYaw: mix(base.headYaw, 0, t),
        headRoll: mix(base.headRoll, 0, t),
        shoulderL: mix(base.shoulderL, -0.55, t),
        shoulderR: mix(base.shoulderR, -0.45, t),
        elbowL: mix(base.elbowL, 0.7, t),
        elbowR: mix(base.elbowR, 0.6, t),
      };
    }

    case 'investigate': {
      // Looking around, leaning in, hands loose. The head sweeps; the stance shifts.
      const sweep = Math.sin(time * 1.25 + who.restless) * 0.9;
      return {
        ...gaitJoints,
        lean: gaitJoints.lean + 0.2 + 0.05 * fidget,
        headPitch: 0.22,
        headYaw: sweep,
        headRoll: who.headTilt * 0.5,
        shoulderL: gaitJoints.shoulderL - 0.1,
        shoulderR: gaitJoints.shoulderR - 0.15,
        elbowL: 0.5,
        elbowR: 0.5,
      };
    }

    case 'pursue': {
      // Urgent: fast, forward, arms bent and working, head forward and fixed on the target.
      const fast = { ...gaitJoints };
      const pumpL = Math.sin(gait * 1.0);
      return {
        ...fast,
        lean: 0.3 + 0.04 * fidget,
        headPitch: 0.12,
        headYaw: 0,
        shoulderL: -0.55 * pumpL,
        shoulderR: 0.55 * pumpL,
        elbowL: 1.15,
        elbowR: 1.15,
        hipL: fast.hipL * 1.2,
        hipR: fast.hipR * 1.2,
        kneeL: fast.kneeL * 1.2,
        kneeR: fast.kneeR * 1.2,
      };
    }

    case 'windup': {
      // Anticipation: the right arm draws back and up over the shoulder. The body loads its weight.
      const t = easeOut(time / Math.max(0.01, WINDUP_SECONDS));
      return {
        ...base,
        lean: mix(base.lean, -0.12, t),
        torsoRoll: mix(base.torsoRoll, -0.2, t),
        headYaw: mix(base.headYaw, -0.25, t),
        shoulderR: mix(base.shoulderR, -2.3, t),
        shoulderRRoll: mix(base.shoulderRRoll, -0.5, t),
        elbowR: mix(base.elbowR, 1.5, t),
        shoulderL: mix(base.shoulderL, 0.7, t),
        elbowL: mix(base.elbowL, 1.0, t),
        kneeL: base.kneeL + 0.1 * t,
        kneeR: base.kneeR + 0.1 * t,
      };
    }

    case 'strike': {
      // Commitment: the arm comes through fast. Weight follows it, then the body holds briefly.
      const t = easeIn(time / STRIKE_SECONDS);
      return {
        ...base,
        lean: mix(-0.12, 0.28, t),
        torsoRoll: mix(-0.2, 0.25, t),
        headYaw: mix(-0.25, 0.1, t),
        shoulderR: mix(-2.3, 0.95, t),
        shoulderRRoll: mix(-0.5, -0.1, t),
        elbowR: mix(1.5, 0.05, t),
        shoulderL: mix(0.7, 0.3, t),
        elbowL: mix(1.0, 0.8, t),
      };
    }

    case 'recover': {
      // Follow-through settles back to the stance over the rest of the cooldown.
      const t = easeOut(time / RECOVER_SECONDS);
      return {
        ...base,
        lean: mix(0.28, base.lean, t),
        torsoRoll: mix(0.25, base.torsoRoll, t),
        headYaw: mix(0.1, base.headYaw, t),
        shoulderR: mix(0.95, base.shoulderR, t),
        shoulderRRoll: mix(-0.1, base.shoulderRRoll, t),
        elbowR: mix(0.05, base.elbowR, t),
        shoulderL: mix(0.3, base.shoulderL, t),
        elbowL: mix(0.8, base.elbowL, t),
      };
    }

    case 'hurt': {
      // A flinch: the torso jerks back, the head snaps, and the arms come up loosely.
      const since = input.sinceHit ?? time;
      const t = clamp(since / HURT_SECONDS, 0, 1);
      const jolt = 1 - easeOut(t);
      return {
        ...base,
        lean: base.lean - 0.2 * jolt,
        headPitch: base.headPitch - 0.35 * jolt,
        headYaw: base.headYaw + 0.4 * jolt,
        headRoll: base.headRoll + 0.25 * jolt,
        shoulderL: base.shoulderL - 0.5 * jolt,
        shoulderR: base.shoulderR - 0.5 * jolt,
        elbowL: base.elbowL + 0.5 * jolt,
        elbowR: base.elbowR + 0.5 * jolt,
      };
    }

    case 'dead': {
      // A convincing collapse: the knees give, the torso folds forward and down, the arms go slack.
      const p = easeIn(input.collapse);
      return {
        bob: -0.45 * p,
        lean: 0.4 * p,
        torsoRoll: 0.2 * p,
        headPitch: 0.35 * p,
        headYaw: 0.3 * p,
        headRoll: 0.4 * p,
        shoulderL: 0.25 + 0.6 * p,
        shoulderLRoll: 0.08 + 0.3 * p,
        elbowL: 0.22 + 0.9 * p,
        shoulderR: 0.25 + 0.5 * p,
        shoulderRRoll: -0.08 - 0.3 * p,
        elbowR: 0.22 + 0.7 * p,
        hipL: 0.5 * p,
        kneeL: 0.9 * p,
        hipR: 0.2 * p,
        kneeR: 0.6 * p,
      };
    }
  }
}

/** Timings the pose depends on, shared with the state machine so animation and strike agree. */
export const WINDUP_SECONDS = 0.6;
export const STRIKE_SECONDS = 0.14;
export const RECOVER_SECONDS = 1.2;
export const HURT_SECONDS = 0.35;
export const COLLAPSE_SECONDS = 1.0;
