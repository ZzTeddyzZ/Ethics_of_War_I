/**
 * Pure pose maths for a first-person held weapon. No Babylon or DOM imports, so it is unit-tested.
 *
 * Units: metres and radians. Positions are in camera space: +x right, +y up, +z forward.
 * Rotations use Babylon's left-handed convention: a positive `pitch` (rotation about x) tips the muzzle DOWN,
 * a positive `yaw` turns the muzzle to the RIGHT, and a positive `roll` (rotation about z) tips the top of the
 * weapon toward the LEFT, that is, toward the centre of the view.
 */

export interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where the weapon rests when the player is standing still with nothing happening. */
export const REST = {
  x: 0.2,
  y: -0.17,
  z: 0.34,
  /** Turned slightly left so the sights converge toward the centre of the view. */
  yaw: -0.07,
  pitch: 0,
  /** A small inward cant (top toward the view centre), as a held pistol usually sits. */
  roll: 0.035,
} as const;

/** Nearest the weapon may come to the eye. Keeps the model clear of the camera's near plane. */
export const MIN_FORWARD = 0.16;

/** What the presentation needs each frame from the rest of the game. */
export interface PoseSample {
  readonly delta: number;
  /** Horizontal speed in metres per second. */
  readonly speed: number;
  readonly grounded: boolean;
  /** Change in view yaw and pitch this frame, in radians. */
  readonly lookYawDelta: number;
  readonly lookPitchDelta: number;
  /** 0 to 1 while reloading, null otherwise. */
  readonly reloadProgress: number | null;
  /** 0 to 1 while the weapon is being drawn. */
  readonly drawProgress: number;
  /** How far the weapon must be pulled back toward the eye to stay clear of geometry, in metres. */
  readonly pullback: number;
}

export interface PoseResult {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  /** How far the slide has travelled back, 0 at rest, 1 at full cycle. */
  readonly slideBack: number;
}

/** Frame-rate independent approach of `current` toward `target`. */
export function approach(current: number, target: number, rate: number, delta: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * delta));
}

/** Decays `value` toward zero at `rate` per second. */
export function decay(value: number, rate: number, delta: number): number {
  return value * Math.exp(-rate * delta);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Distance the weapon must pull back so its nose stays short of the nearest obstruction.
 * `hitDistance` is the distance along the view to the first solid surface, or null when clear.
 */
export function wallPullback(hitDistance: number | null, restForward: number = REST.z): number {
  if (hitDistance === null) return 0;
  // The barrel reaches about 0.13 m past the weapon's origin, so keep that much room in front.
  const room = Math.max(MIN_FORWARD, hitDistance - 0.13);
  return clamp(restForward - room, 0, restForward - MIN_FORWARD);
}

/** Easing for the draw: fast at the start, settling at rest. */
export function easeOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return 1 - (1 - u) ** 3;
}

/**
 * Stateful pose: recoil, slide cycling, look sway, walk bob, and pull-back.
 * Call `fire()` on each shot, and `step()` once per rendered frame.
 */
export class ViewmodelPose {
  /** Recoil energy: 1 at the shot, decaying to 0. */
  private kick = 0;
  private slide = 0;
  private swayX = 0;
  private swayY = 0;
  private pull = 0;
  private bobPhase = 0;
  private bobAmount = 0;
  private time = 0;

  fire(): void {
    this.kick = 1;
    this.slide = 1;
  }

  /** Clears transient motion, for example after a restart or a weapon switch. */
  reset(): void {
    this.kick = 0;
    this.slide = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.pull = 0;
    this.bobPhase = 0;
    this.bobAmount = 0;
  }

  step(sample: PoseSample): PoseResult {
    const dt = Math.max(0, sample.delta);
    this.time += dt;

    this.kick = decay(this.kick, 9, dt);
    this.slide = decay(this.slide, 13, dt);

    // Look sway: the weapon lags behind quick turns, then settles.
    const yawRate = dt > 0 ? sample.lookYawDelta / dt : 0;
    const pitchRate = dt > 0 ? sample.lookPitchDelta / dt : 0;
    this.swayX = approach(this.swayX, clamp(-yawRate * 0.006, -0.015, 0.015), 10, dt);
    this.swayY = approach(this.swayY, clamp(-pitchRate * 0.006, -0.012, 0.012), 10, dt);

    // Walk bob: a small figure-eight, faded out in the air and when still.
    // Normalised to walk speed (DEFAULT_M0_MOVEMENT.maxSpeed, 7 m/s).
    const speedFactor = clamp(sample.speed / 7, 0, 1);
    const moving = sample.grounded && speedFactor > 0.05;
    this.bobAmount = approach(this.bobAmount, moving ? speedFactor : 0, 6, dt);
    if (moving) this.bobPhase += dt * Math.PI * 2 * (1.6 + 0.6 * speedFactor);
    const bobX = Math.sin(this.bobPhase) * 0.0045 * this.bobAmount;
    const bobY = Math.cos(this.bobPhase * 2) * 0.0028 * this.bobAmount;

    // Breathing: nearly invisible, so the weapon never looks frozen.
    const breathX = Math.sin(this.time * 0.9) * 0.0006;
    const breathY = Math.sin(this.time * 1.3) * 0.0009;

    const draw = 1 - easeOutCubic(sample.drawProgress);
    const reload = sample.reloadProgress === null ? 0 : Math.sin(Math.PI * clamp(sample.reloadProgress, 0, 1));

    this.pull = approach(this.pull, sample.pullback, 14, dt);

    return {
      x: REST.x + bobX + this.swayX + breathX,
      y: REST.y + bobY + this.swayY + breathY - draw * 0.14 - reload * 0.09,
      z: REST.z - this.kick * 0.012 - reload * 0.02 - this.pull,
      yaw: REST.yaw,
      // Muzzle down (+) for the draw and reload, up (-) for recoil.
      pitch: REST.pitch + draw * 0.3 + reload * 0.2 - this.kick * 0.06,
      roll: REST.roll + reload * 0.12,
      slideBack: this.slide,
    };
  }
}
