/**
 * Shows each Hollowed Townie in the world and keeps its body in step with its AI.
 *
 * Game-owned. It reads the engine's agent and entity data, and it drives only the game's own figure.
 * It owns no simulation state: the AI decides, the physics moves the body, and this layer animates.
 *
 * Lifecycle: `attach` is called once per spawned Townie. The figure is built on the next frame, once
 * the renderer is ready. It is disposed when the entity is destroyed (after death and the engine's
 * corpse delay), or when the whole system is disposed at encounter teardown.
 */
import type { Scene } from '@babylonjs/core/scene';
import {
  Transform,
  Visual,
  type Agent,
  type DamageEvent,
  type DamageSystem,
  type Entity,
  type EntityManager,
  type FrameInfo,
  type System,
} from '../../../vendor/ethics-i-engine/engine/index.ts';
import { reactToHit, swingPhase, swingClock } from './townieStates';
import { COLLAPSE_SECONDS, HURT_SECONDS, individualFrom, townieJoints, type Anim, type Individual } from './townieMotion';
import { applyJoints, buildTownieFigure, type TownieFigure } from './townieModel';

/** Metres walked per gait cycle. Keeps foot speed matched to ground speed, so feet do not slide. */
const STRIDE = 1.1;
/** Forward fall at the end of the collapse, in radians. */
const FALL = 1.35;

interface Tracked {
  readonly agent: Agent;
  readonly entityId: number;
  readonly individual: Individual;
  figure: TownieFigure | null;
  gait: number;
  time: number;
  sinceHit: number | null;
  dead: boolean;
  collapse: number;
  groundY: number;
}

export interface TownieVisualOptions {
  readonly getScene: () => Scene;
  readonly entities: EntityManager;
  readonly damage: DamageSystem;
}

export class TownieVisual implements System {
  readonly id = 'hollowed-townie-visual';
  private readonly tracked = new Map<number, Tracked>();
  private readonly unsubscribers: (() => void)[] = [];
  private disposed = false;

  constructor(private readonly options: TownieVisualOptions) {
    this.unsubscribers.push(
      options.damage.onDamaged.subscribe((event: DamageEvent) => this.onDamaged(event)),
      options.damage.onDeath.subscribe((event: DamageEvent) => this.onDeath(event)),
      options.entities.onDestroying.subscribe((entity: Entity) => this.release(entity.id)),
    );
  }

  /** Start showing a spawned Townie. Its built-in mesh is removed so only the figure draws. */
  attach(agent: Agent): void {
    if (this.disposed) return;
    agent.entity.remove(Visual);
    const transform = agent.entity.get(Transform);
    this.tracked.set(agent.entity.id, {
      agent,
      entityId: agent.entity.id,
      individual: individualFrom(agent.entity.id),
      figure: null,
      gait: 0,
      time: 0,
      sinceHit: null,
      dead: false,
      collapse: 0,
      groundY: transform?.position.y ?? 0,
    });
  }

  /** Number of figures alive in the scene. Used by tests and the inspection snapshot. */
  get figureCount(): number {
    let n = 0;
    for (const t of this.tracked.values()) if (t.figure) n++;
    return n;
  }

  /** Number of Townies this system is following, whether or not a figure exists yet. */
  get trackedCount(): number {
    return this.tracked.size;
  }

  update(frame: FrameInfo): void {
    if (this.disposed) return;
    const scene = this.options.getScene();
    for (const t of this.tracked.values()) {
      if (!t.figure) {
        t.figure = buildTownieFigure(scene);
      }
      this.animate(t, frame.delta);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsubscribe of this.unsubscribers) unsubscribe();
    this.unsubscribers.length = 0;
    for (const id of [...this.tracked.keys()]) this.release(id);
  }

  private animate(t: Tracked, delta: number): void {
    const figure = t.figure;
    if (!figure) return;
    const { agent } = t;
    const transform = agent.entity.get(Transform);
    const { rig } = figure;
    t.time += delta;
    if (t.sinceHit !== null) t.sinceHit += delta;

    const velocity = agent.body.motion.velocity;
    const speed = Math.hypot(velocity.x, velocity.z);
    if (!t.dead) {
      t.gait += (speed * delta) / STRIDE * Math.PI * 2;
    } else {
      t.collapse = Math.min(1, t.collapse + delta / COLLAPSE_SECONDS);
    }

    const anim = t.dead ? 'dead' : this.animFor(agent, t);
    const joints = townieJoints({
      anim,
      time: anim === 'strike' || anim === 'windup' || anim === 'recover' ? swingClock(agent) : t.time,
      speed,
      gait: t.gait,
      sinceHit: t.sinceHit,
      collapse: t.collapse,
      individual: t.individual,
    });
    applyJoints(rig, joints);

    if (transform) {
      const { position, yaw } = transform;
      rig.root.position.set(position.x, t.dead ? t.groundY : position.y, position.z);
      rig.root.rotation.set(0, yaw, 0);
    }
    rig.tilt.rotation.set(t.dead ? FALL * easeIn(t.collapse) : 0, 0, 0);
  }

  /** Maps the AI state and swing timing onto a body animation. */
  private animFor(agent: Agent, t: Tracked): Anim {
    if (t.sinceHit !== null && t.sinceHit < HURT_SECONDS && agent.machine.current === 'hurt') return 'hurt';
    switch (agent.machine.current) {
      case 'wander':
        return 'wander';
      case 'detect':
        return 'detect';
      case 'investigate':
        return 'investigate';
      case 'pursue':
        return 'pursue';
      case 'attack':
        return swingPhase(swingClock(agent)) ?? 'idle';
      case 'hurt':
        return 'hurt';
      default:
        return 'idle';
    }
  }

  private onDamaged(event: DamageEvent): void {
    const t = this.tracked.get(event.targetId);
    if (!t || t.dead) return;
    t.sinceHit = 0;
    reactToHit(t.agent);
  }

  private onDeath(event: DamageEvent): void {
    const t = this.tracked.get(event.targetId);
    if (!t) return;
    t.dead = true;
    t.collapse = 0;
    const transform = t.agent.entity.get(Transform);
    t.groundY = transform?.position.y ?? t.groundY;
  }

  private release(entityId: number): void {
    const t = this.tracked.get(entityId);
    if (!t) return;
    t.figure?.dispose();
    this.tracked.delete(entityId);
  }
}

function easeIn(t: number): number {
  return Math.min(1, Math.max(0, t)) ** 2;
}
