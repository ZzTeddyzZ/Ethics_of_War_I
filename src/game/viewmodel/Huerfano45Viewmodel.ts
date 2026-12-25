/**
 * Shows the Huerfano .45 in first person and drives its recoil, muzzle flash, and reload pose.
 *
 * Game-owned. It uses only the engine's public API (the scene, the first-person camera by name,
 * the player's angles and motion, the weapon controller's signals, and collision raycasts), so the
 * engine is not modified. The engine has no viewmodel system; see docs/weapons/HUERFANO_45.md.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import {
  directionFromAngles,
  horizontalLength,
  type CollisionWorld,
  type FrameInfo,
  type PlayerSystem,
  type System,
  type WeaponController,
} from '../../../vendor/ethics-i-engine/engine/index.ts';
import { buildHuerfano45Model, type Huerfano45Model } from './huerfano45Model';
import { REST, ViewmodelPose, wallPullback } from './pose';
import { magazineDrop, slideCycleOffset, CYCLE_SECONDS } from './mechanics';

/** Rendering group the weapon draws in. The engine uses group 0 only, so this group is free. */
export const VIEWMODEL_LAYER = 1;
/** How long the muzzle flash stays visible, in seconds. */
const FLASH_SECONDS = 0.045;
/** Name of the engine's first-person camera, created in the renderer. */
const FIRST_PERSON_CAMERA = 'first-person';

export interface Huerfano45ViewmodelOptions {
  readonly getScene: () => Scene;
  readonly collision: CollisionWorld;
  readonly player: PlayerSystem;
  readonly weapon: WeaponController;
  /** Seconds the weapon takes to come up from the low draw position. */
  readonly drawSeconds: number;
}

export class Huerfano45Viewmodel implements System {
  readonly id = 'huerfano-45-viewmodel';
  readonly requires = ['player'];

  private model: Huerfano45Model | null = null;
  private camera: Camera | null = null;
  private readonly pose = new ViewmodelPose();
  private readonly unsubscribe: () => void;
  private previousYaw: number | null = null;
  private previousPitch: number | null = null;
  private drawElapsed = 0;
  private flashLeft = 0;
  private cycleElapsed = CYCLE_SECONDS;
  private disposed = false;

  constructor(private readonly options: Huerfano45ViewmodelOptions) {
    this.unsubscribe = options.weapon.onFired.subscribe(() => {
      this.pose.fire();
      this.flashLeft = FLASH_SECONDS;
      this.cycleElapsed = 0;
    });
  }

  /** Whether the model exists yet. It is built on the first frame, once the renderer is ready. */
  get built(): boolean {
    return this.model !== null;
  }

  update(frame: FrameInfo): void {
    if (this.disposed) return;
    const scene = this.options.getScene();
    if (!this.model) {
      this.model = buildHuerfano45Model(scene, VIEWMODEL_LAYER);
      scene.setRenderingAutoClearDepthStencil(VIEWMODEL_LAYER, true);
    }
    const camera = this.camera ?? scene.getCameraByName(FIRST_PERSON_CAMERA);
    if (!camera) return;
    this.camera = camera;
    if (this.model.root.parent !== camera) this.model.root.parent = camera;

    const { player, weapon, collision } = this.options;
    const { yaw, pitch } = player.angles;
    const lookYawDelta = this.previousYaw === null ? 0 : wrapAngle(yaw - this.previousYaw);
    const lookPitchDelta = this.previousPitch === null ? 0 : pitch - this.previousPitch;
    this.previousYaw = yaw;
    this.previousPitch = pitch;

    const motion = player.controller.motion;
    this.drawElapsed += frame.delta;
    const drawProgress = this.options.drawSeconds > 0 ? Math.min(1, this.drawElapsed / this.options.drawSeconds) : 1;

    // Pull the weapon in when a wall is close, so the barrel never passes through geometry.
    const aim = player.aim();
    const direction = directionFromAngles(aim.yaw, aim.pitch);
    const trace = collision.raycast(aim.origin, direction, REST.z + 0.3, { ignore: new Set([player.colliderId]) });
    const hitDistance = trace.collider ? trace.distance : null;

    const result = this.pose.step({
      delta: frame.delta,
      speed: horizontalLength(motion.velocity),
      grounded: motion.ground !== null,
      lookYawDelta,
      lookPitchDelta,
      reloadProgress: weapon.reloadProgress,
      drawProgress,
      pullback: wallPullback(hitDistance),
    });

    const { root, flash, slide, magazine } = this.model;
    root.position.set(result.x, result.y, result.z);
    root.rotation.set(result.pitch, result.yaw, result.roll);
    this.cycleElapsed = Math.min(CYCLE_SECONDS, this.cycleElapsed + frame.delta);
    slide.position.z = slideCycleOffset(this.cycleElapsed);
    magazine.position.y = -magazineDrop(weapon.reloadProgress);

    this.flashLeft = Math.max(0, this.flashLeft - frame.delta);
    flash.isVisible = this.flashLeft > 0;
    if (flash.isVisible) {
      const t = this.flashLeft / FLASH_SECONDS;
      const scale = 0.7 + 0.5 * t;
      flash.scaling.set(scale, scale, 1);
      flash.rotation.z = (this.flashLeft * 1000) % (Math.PI * 2);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.model?.dispose();
    this.model = null;
    this.camera = null;
  }
}

/** Shortest signed difference between two yaw angles, in radians. */
function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
