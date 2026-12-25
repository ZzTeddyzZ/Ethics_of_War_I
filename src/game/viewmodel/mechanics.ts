/**
 * Pure timing for the sidearm's moving parts: slide cycling after a shot, and the magazine drop
 * during a reload. No Babylon imports, so these curves are unit-tested directly.
 */

/** Seconds the slide takes to run back and return after a shot. */
export const CYCLE_SECONDS = 0.12;
/** How far the slide travels rearward, in metres. */
export const CYCLE_DEPTH = 0.018;
/** How far the magazine drops out of the grip at the fullest point of a reload, in metres. */
export const MAGAZINE_DROP = 0.05;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Slide offset along the weapon axis (negative is rearward) `elapsed` seconds after a shot.
 * Zero once the cycle has finished. It rises quickly, then settles back into battery.
 */
export function slideCycleOffset(elapsed: number): number {
  if (elapsed <= 0 || elapsed >= CYCLE_SECONDS) return 0;
  const t = elapsed / CYCLE_SECONDS;
  // A fast rearward stroke that eases into battery, so the return is slower than the stroke.
  const stroke = t < 0.35 ? 1 - (1 - t / 0.35) ** 3 : 1 - (t - 0.35) / 0.65;
  return -CYCLE_DEPTH * stroke;
}

/**
 * Magazine drop (metres, positive is downward) at reload progress `p` from 0 to 1.
 * It leaves the grip early, stays out while the new magazine is fetched, and seats back at the end.
 */
export function magazineDrop(progress: number | null): number {
  if (progress === null) return 0;
  const p = clamp01(progress);
  if (p < 0.2) return MAGAZINE_DROP * (p / 0.2);
  if (p > 0.8) return MAGAZINE_DROP * ((1 - p) / 0.2);
  return MAGAZINE_DROP;
}
