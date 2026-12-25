import { describe, expect, it } from 'vitest';
import {
  HURT_SECONDS,
  RECOVER_SECONDS,
  STRIKE_SECONDS,
  WINDUP_SECONDS,
  individualFrom,
  townieJoints,
  type Anim,
  type Joints,
  type MotionInput,
} from '../../src/game/townie/townieMotion';
import { SWING_RECOVERY, SWING_WINDUP, TOWNIE, TOWNIE_WEAPON } from '../../src/game/townie/townieDefinition';

const who = individualFrom(4);
const base = (overrides: Partial<MotionInput> = {}): MotionInput => ({
  anim: 'idle',
  time: 0,
  speed: 0,
  gait: 0,
  sinceHit: null,
  collapse: 0,
  individual: who,
  ...overrides,
});
const ALL: Anim[] = ['idle', 'wander', 'detect', 'investigate', 'pursue', 'windup', 'strike', 'recover', 'hurt', 'dead'];
const finite = (j: Joints): boolean => Object.values(j).every((v) => Number.isFinite(v) && Math.abs(v) < 3);

describe('townieMotion', () => {
  it('is deterministic for the same input', () => {
    expect(townieJoints(base({ anim: 'pursue', speed: 2.5, gait: 1.1, time: 0.4 }))).toEqual(
      townieJoints(base({ anim: 'pursue', speed: 2.5, gait: 1.1, time: 0.4 })),
    );
  });

  it('keeps every joint finite and within a sane range in every state', () => {
    for (const anim of ALL) {
      for (const t of [0, 0.1, 0.5, 1.5, 3]) {
        const j = townieJoints(base({ anim, time: t, speed: 1.4, gait: t * 4, sinceHit: 0.1, collapse: Math.min(1, t) }));
        expect(finite(j), `${anim} at ${t}`).toBe(true);
      }
    }
  });

  it('gives different individuals different idle poses, so they do not move in step', () => {
    const a = townieJoints(base({ anim: 'idle', time: 1.3, individual: individualFrom(1) }));
    const b = townieJoints(base({ anim: 'idle', time: 1.3, individual: individualFrom(2) }));
    expect(a.headYaw).not.toBeCloseTo(b.headYaw, 3);
    expect(a.lean).not.toBeCloseTo(b.lean, 3);
  });

  it('swings the legs faster when pursuing than when wandering, at the same gait phase', () => {
    // Pursuit uses larger hip swings than the wander gait.
    const wander = townieJoints(base({ anim: 'wander', speed: 1, gait: 1.0 }));
    const pursue = townieJoints(base({ anim: 'pursue', speed: 2.7, gait: 1.0 }));
    expect(Math.abs(pursue.hipL)).toBeGreaterThan(Math.abs(wander.hipL));
  });

  it('draws the arm back during windup and drives it forward on the strike', () => {
    const windup = townieJoints(base({ anim: 'windup', time: WINDUP_SECONDS }));
    const strike = townieJoints(base({ anim: 'strike', time: STRIKE_SECONDS }));
    expect(windup.shoulderR).toBeLessThan(-1.5);
    expect(strike.shoulderR).toBeGreaterThan(0.5);
    expect(strike.shoulderR).toBeGreaterThan(windup.shoulderR);
  });

  it('settles from follow-through back to the stance by the end of recovery', () => {
    const start = townieJoints(base({ anim: 'recover', time: 0 }));
    const end = townieJoints(base({ anim: 'recover', time: RECOVER_SECONDS }));
    const idle = townieJoints(base({ anim: 'idle', time: RECOVER_SECONDS }));
    expect(start.shoulderR).toBeGreaterThan(end.shoulderR);
    expect(end.shoulderR).toBeCloseTo(idle.shoulderR, 5);
  });

  it('flinches the head and torso back on a hit, then returns within the hurt window', () => {
    const hit = townieJoints(base({ anim: 'hurt', time: 0, sinceHit: 0 }));
    const later = townieJoints(base({ anim: 'hurt', time: HURT_SECONDS, sinceHit: HURT_SECONDS }));
    const rest = townieJoints(base({ anim: 'idle', time: HURT_SECONDS }));
    expect(hit.headPitch).toBeLessThan(rest.headPitch);
    expect(later.headPitch).toBeCloseTo(rest.headPitch, 5);
  });

  it('collapses progressively toward the ground on death', () => {
    const steps = [0, 0.25, 0.5, 0.75, 1].map((collapse) => townieJoints(base({ anim: 'dead', collapse })));
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i].lean).toBeGreaterThanOrEqual(steps[i - 1].lean);
      expect(steps[i].bob).toBeLessThanOrEqual(steps[i - 1].bob);
    }
    expect(steps[4].bob).toBeLessThan(-0.4);
  });
});

describe('townie timing contract', () => {
  it('uses the same windup in the weapon and the animation', () => {
    expect(SWING_WINDUP).toBe(WINDUP_SECONDS);
    expect(TOWNIE_WEAPON.primary.windup).toBe(WINDUP_SECONDS);
  });

  it('has a cooldown equal to the recovery window', () => {
    expect(60 / TOWNIE_WEAPON.primary.rate).toBeCloseTo(SWING_RECOVERY, 6);
  });

  it('is a melee attacker that can reach the player from its attack range', () => {
    expect(TOWNIE.attack.weapon.primary.fire).toMatchObject({ behaviour: 'melee' });
    expect(TOWNIE.holdsPosition).toBeFalsy();
  });
});
