import { describe, expect, it } from 'vitest';
import {
  MIN_FORWARD,
  REST,
  ViewmodelPose,
  approach,
  easeOutCubic,
  wallPullback,
  type PoseSample,
} from '../../src/game/viewmodel/pose.ts';

const still: PoseSample = {
  delta: 1 / 60,
  speed: 0,
  grounded: true,
  lookYawDelta: 0,
  lookPitchDelta: 0,
  reloadProgress: null,
  drawProgress: 1,
  pullback: 0,
};

function run(pose: ViewmodelPose, overrides: Partial<PoseSample>, seconds: number) {
  let last = pose.step({ ...still, ...overrides });
  const frames = Math.round(seconds * 60);
  for (let i = 1; i < frames; i++) last = pose.step({ ...still, ...overrides, delta: 1 / 60 });
  return last;
}

describe('approach and decay', () => {
  it('is frame-rate independent: two half steps equal one full step', () => {
    const once = approach(0, 1, 5, 0.2);
    const twice = approach(approach(0, 1, 5, 0.1), 1, 5, 0.1);
    expect(twice).toBeCloseTo(once, 12);
  });

  it('never overshoots the target', () => {
    expect(approach(0, 1, 50, 1)).toBeLessThanOrEqual(1);
  });
});

describe('wallPullback', () => {
  it('is zero when nothing is in front', () => {
    expect(wallPullback(null)).toBe(0);
  });

  it('is zero when the nearest surface is beyond the rest distance', () => {
    expect(wallPullback(REST.z + 1)).toBe(0);
  });

  it('pulls the weapon back by the amount a close wall would otherwise clip it', () => {
    const pulled = wallPullback(0.4);
    expect(pulled).toBeGreaterThan(0);
    expect(REST.z - pulled).toBeCloseTo(0.4 - 0.13, 6);
  });

  it('never pulls the weapon closer to the eye than the minimum distance', () => {
    expect(REST.z - wallPullback(0)).toBeCloseTo(MIN_FORWARD, 6);
    expect(REST.z - wallPullback(-1)).toBeCloseTo(MIN_FORWARD, 6);
  });
});

describe('ViewmodelPose', () => {
  it('rests at the rest pose when nothing is happening', () => {
    const pose = new ViewmodelPose();
    const rest = run(pose, {}, 3);
    expect(rest.x).toBeCloseTo(REST.x, 2);
    expect(rest.y).toBeCloseTo(REST.y, 2);
    expect(rest.z).toBeCloseTo(REST.z, 2);
    expect(rest.pitch).toBeCloseTo(REST.pitch, 2);
    expect(rest.slideBack).toBeCloseTo(0, 3);
  });

  it('recoils muzzle-up and back toward the eye on a shot, then recovers', () => {
    const pose = new ViewmodelPose();
    run(pose, {}, 0.5);
    pose.fire();
    const kicked = pose.step({ ...still });
    expect(kicked.pitch).toBeLessThan(REST.pitch);
    expect(kicked.z).toBeLessThan(REST.z);
    expect(kicked.slideBack).toBeGreaterThan(0.5);

    const recovered = run(pose, {}, 1.5);
    expect(recovered.pitch).toBeCloseTo(REST.pitch, 2);
    expect(recovered.z).toBeCloseTo(REST.z, 2);
    expect(recovered.slideBack).toBeLessThan(0.01);
  });

  it('starts the draw low and muzzle-down, then rises to rest', () => {
    const pose = new ViewmodelPose();
    const start = pose.step({ ...still, drawProgress: 0 });
    expect(start.y).toBeLessThan(REST.y - 0.1);
    expect(start.pitch).toBeGreaterThan(REST.pitch + 0.2);
    const done = pose.step({ ...still, drawProgress: 1 });
    expect(done.y).toBeCloseTo(REST.y, 3);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
  });

  it('lowers the weapon during a reload, most at the midpoint', () => {
    const pose = new ViewmodelPose();
    const mid = run(pose, { reloadProgress: 0.5 }, 0.3);
    expect(mid.y).toBeLessThan(REST.y - 0.05);
    expect(mid.pitch).toBeGreaterThan(REST.pitch + 0.1);
    const end = run(pose, { reloadProgress: null }, 2);
    expect(end.y).toBeCloseTo(REST.y, 2);
  });

  it('bobs only while grounded and moving', () => {
    const moving = new ViewmodelPose();
    const bobs = Array.from({ length: 60 }, () => moving.step({ ...still, speed: 5 }).x);
    expect(Math.max(...bobs) - Math.min(...bobs)).toBeGreaterThan(0.001);

    const airborne = new ViewmodelPose();
    const flat = run(airborne, { speed: 5, grounded: false }, 1);
    expect(Math.abs(flat.x - REST.x)).toBeLessThan(0.002);
  });

  it('reset clears recoil and slide immediately', () => {
    const pose = new ViewmodelPose();
    pose.fire();
    pose.step({ ...still });
    pose.reset();
    const after = pose.step({ ...still, delta: 0 });
    expect(after.slideBack).toBe(0);
    expect(after.pitch).toBeCloseTo(REST.pitch, 6);
  });

  it('keeps look sway small even on a fast turn', () => {
    const pose = new ViewmodelPose();
    const turned = run(pose, { lookYawDelta: 0.3 / 60 }, 0.2);
    expect(Math.abs(turned.x - REST.x)).toBeLessThanOrEqual(0.02);
  });
});
