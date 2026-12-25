/**
 * First Contact: one hostile, one objective, and explicit success, failure, and retry.
 *
 * Objective (hybrid, chosen for A1.1): reach the gold pad (the level's `objective` trigger prop). The
 * Townie guards the approach but does not decide the outcome. Its death is not a win. The player's
 * death is a failure.
 *
 * Game-owned. It uses the engine's combat framework (enemies, damage, signals), the physics trigger
 * events, and public HUD and input APIs. It adds no engine rules. Its state lives in `EncounterState`.
 *
 * Retry is a full teardown and rebuild, performed by the app (the app is disposed and created again).
 * This is the "full teardown" option in docs/M1_LIFECYCLE.md. Nothing carries over between attempts.
 */
import {
  Health,
  Visual,
  health,
  vec3,
  type CombatFramework,
  type DamageEvent,
  type FirstPersonParts,
  type HudWidget,
} from '../../../vendor/ethics-i-engine/engine/index.ts';
import { HUERFANO_45_NAME } from '../weapons/huerfano45.ts';
import { TOWNIE } from '../townie/townieDefinition.ts';
import { townieStates } from '../townie/townieStates.ts';
import type { TownieVisual } from '../townie/townieVisual.ts';
import { EncounterState, type EncounterStatus } from './firstContactState';
import { M0_OBJECTIVE_PAD } from '../sessionLevel';

export type { EncounterStatus };

export const PLAYER_HEALTH = 100;
/** The Townie's health and its reactions are defined in townieDefinition.ts. */
/** Straight ahead of the start point (0,0,-7.5), 6.5 m away, with clear sight over the floor and no cover in between. */
export const HOSTILE_POSITION = vec3(0, 0, -1);
/** Facing back toward the player's start point, 180 degrees. */
export const HOSTILE_YAW_DEGREES = 180;

export interface EncounterInfo {
  readonly status: EncounterStatus;
  readonly hostileAlive: boolean;
  readonly playerHealth: number | null;
  readonly weapon: { readonly name: string; readonly magazine: number; readonly reserve: number } | null;
}

/**
 * The completion trigger: a box over the pad, from the floor to 1.8 m (a standing hull's height), so the hull
 * overlaps it. The pad's own slab is too thin for that, which is why the trigger is made here, not in the level.
 */
export const OBJECTIVE_TRIGGER = {
  centre: vec3(M0_OBJECTIVE_PAD.position.x, 0.9, M0_OBJECTIVE_PAD.position.z),
  halfExtents: vec3(M0_OBJECTIVE_PAD.size.x / 2, 0.9, M0_OBJECTIVE_PAD.size.z / 2),
};

export const OBJECTIVE_TEXT = 'Reach the gold pad. The Hollowed Townie is in the way.';
const HUD_ID = 'first-contact';
const RESULT_CLASS = 'fc-result';
const RETRY_KEY = 'KeyR';

export interface FirstContactOptions {
  readonly parts: FirstPersonParts;
  readonly combat: CombatFramework;
  readonly container: HTMLElement;
  /** Shows the Townie and keeps its body in step with its AI. Owned by the app, not disposed here. */
  readonly visual: TownieVisual;
  /** Called to rebuild the encounter from a clean state. */
  readonly onRetry: () => void;
}

export class FirstContactEncounter {
  readonly state = new EncounterState();
  private readonly hostileId: number;
  private readonly playerId: number;
  private readonly unsubscribeDamage: () => void;
  private readonly unsubscribeState: () => void;
  private padBody: number | null = null;
  private unsubscribePad: (() => void) | null = null;
  private readonly abort = new AbortController();
  private readonly result: HTMLElement;
  private readonly hud: HudWidget;
  private readonly refreshHud: () => void;
  private disposed = false;

  constructor(private readonly options: FirstContactOptions) {
    const { parts, combat, container } = options;
    const { player } = parts;

    // The player must be able to take damage to lose the encounter.
    player.entity.set(Health, health(PLAYER_HEALTH));
    this.playerId = player.entity.id;

    // The Townie's states replace the engine's standard set for this encounter only.
    combat.enemies.states = townieStates;
    const agent = combat.enemies.spawn({ enemy: TOWNIE, position: HOSTILE_POSITION, yaw: HOSTILE_YAW_DEGREES });
    // The figure replaces the engine's placeholder body, so the placeholder is removed.
    agent.entity.remove(Visual);
    options.visual.attach(agent);
    this.hostileId = agent.entity.id;

    // Only the player's death decides the outcome. The Townie's death does not, so the pad stays the objective.
    this.unsubscribeDamage = combat.damage.onDeath.subscribe((event: DamageEvent) => {
      if (event.targetId === this.playerId) this.conclude('fail');
    });

    const hostileEntity = agent.entity;
    const objective = createObjectiveWidget({
      describe: () => this.describe(),
      rounds: () => combat.weapons.controller.ammo,
      playerHealth: () => player.entity.get(Health),
      hostileHealth: () => hostileEntity.get(Health),
    });
    this.hud = objective.widget;
    this.refreshHud = objective.refresh;
    this.unsubscribeState = this.state.subscribe(() => this.refreshHud());
    parts.hud.add(HUD_ID, this.hud);

    this.result = document.createElement('div');
    this.result.className = RESULT_CLASS;
    this.result.hidden = true;
    container.append(this.result);

    window.addEventListener(
      'keydown',
      (event) => {
        if (event.code === RETRY_KEY && this.state.over) this.options.onRetry();
      },
      { signal: this.abort.signal },
    );
  }

  get status(): EncounterStatus {
    return this.state.status;
  }

  /** Facts for the inspection snapshot and tests. Read-only. */
  info(): EncounterInfo {
    const { parts, combat } = this.options;
    const playerHealth = parts.player.entity.get(Health);
    const rounds = combat.weapons.controller.ammo;
    return {
      status: this.state.status,
      hostileAlive: combat.damage.isAlive(this.hostileId),
      playerHealth: playerHealth ? playerHealth.current : null,
      weapon: rounds
        ? { name: HUERFANO_45_NAME, magazine: rounds.magazine, reserve: rounds.reserve }
        : null,
    };
  }

  get hostileEntityId(): number {
    return this.hostileId;
  }

  get playerEntityId(): number {
    return this.playerId;
  }

  /**
   * Begins the encounter once the player has entered play. Idempotent. Physics is initialised before the
   * engine is ready, so the pad's trigger events can be subscribed here.
   */
  start(): void {
    if (this.padBody === null) this.createPadTrigger();
    if (this.state.start()) this.syncHud();
  }

  /**
   * Creates the completion trigger and listens for the player entering it. The engine reports every entry,
   * so a second entry, or one after the outcome, is refused by `EncounterState` (success only from `active`).
   */
  private createPadTrigger(): void {
    const { parts } = this.options;
    const physics = parts.physics;
    if (!physics) throw new Error('First Contact needs physics for its objective pad.');
    const world = physics.world;
    const padBody = world.createBody({
      name: 'First Contact objective trigger',
      motion: 'static',
      pose: { position: OBJECTIVE_TRIGGER.centre, rotation: { x: 0, y: 0, z: 0, w: 1 } },
      shapes: [{ kind: 'box', halfExtents: OBJECTIVE_TRIGGER.halfExtents }],
      trigger: true,
    });
    this.padBody = padBody;
    this.unsubscribePad = world.onEvent.subscribe((event) => {
      if (event.kind !== 'trigger-enter' || event.bodyA !== padBody || event.entityB !== this.playerId) return;
      this.conclude('succeed');
    });
  }

  /** Removes everything this encounter added, leaving the engine to clean up its own systems. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    this.unsubscribeDamage();
    this.unsubscribePad?.();
    this.unsubscribePad = null;
    if (this.padBody !== null) this.options.parts.physics?.world.destroyBody(this.padBody);
    this.padBody = null;
    this.unsubscribeState();
    this.options.parts.hud.remove(HUD_ID);
    this.result.remove();
  }

  /** Current text for the HUD. Pure, so it is easy to test. */
  describe(): { objective: string; detail: string; status: EncounterStatus } {
    const status = this.state.status;
    const detail =
      status === 'success'
        ? 'You reached the pad. Press R to retry.'
        : status === 'failure'
          ? 'You were overwhelmed. Press R to retry.'
          : status === 'active'
            ? `${HUERFANO_45_NAME} ready.`
            : 'Standby.';
    return { objective: OBJECTIVE_TEXT, detail, status };
  }

  private conclude(outcome: 'succeed' | 'fail'): void {
    const changed = outcome === 'succeed' ? this.state.succeed() : this.state.fail();
    if (!changed) return;
    // Freeze the player. The Townie is not removed here: a dead Townie collapses, then the engine
    // removes its entity, and the visual layer releases the figure.
    this.options.parts.input.setEnabled(false);
    this.showResult();
    this.syncHud();
  }

  private showResult(): void {
    const { status } = this.state;
    const won = status === 'success';
    this.result.className = `${RESULT_CLASS} ${won ? 'fc-result-success' : 'fc-result-failure'}`;
    this.result.replaceChildren();
    const title = document.createElement('p');
    title.className = 'fc-result-title';
    title.textContent = won ? 'Objective complete' : 'Encounter failed';
    const body = document.createElement('p');
    body.className = 'fc-result-body';
    body.textContent = this.describe().detail;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'eow-button eow-button-primary';
    retry.textContent = 'Retry encounter';
    retry.addEventListener('click', () => this.options.onRetry());
    this.result.append(title, body, retry);
    this.result.hidden = false;
  }

  private syncHud(): void {
    this.refreshHud();
  }
}

interface ObjectiveSources {
  describe(): { objective: string; detail: string; status: EncounterStatus };
  rounds(): { readonly magazine: number; readonly reserve: number } | null;
  playerHealth(): { readonly current: number; readonly max: number } | undefined;
  hostileHealth(): { readonly current: number; readonly max: number } | undefined;
}

/** The objective, ammunition, and health readout. `refresh` pulls the latest values into the DOM. */
function createObjectiveWidget(sources: ObjectiveSources): { widget: HudWidget; refresh: () => void } {
  const element = document.createElement('div');
  element.className = 'fc-hud';
  const objective = document.createElement('p');
  objective.className = 'fc-objective';
  const detail = document.createElement('p');
  detail.className = 'fc-detail';
  const ammo = document.createElement('p');
  ammo.className = 'fc-ammo';
  const vitals = document.createElement('p');
  vitals.className = 'fc-vitals';
  const hostile = document.createElement('div');
  hostile.className = 'fc-enemy';
  const hostileLabel = document.createElement('span');
  hostileLabel.textContent = 'Hollowed Townie';
  const bar = document.createElement('div');
  bar.className = 'fc-enemy-bar';
  const fill = document.createElement('div');
  fill.className = 'fc-enemy-fill';
  bar.append(fill);
  hostile.append(hostileLabel, bar);
  element.append(objective, detail, hostile, ammo, vitals);

  const refresh = (): void => {
    const { objective: text, detail: note, status } = sources.describe();
    objective.textContent = text;
    detail.textContent = note;
    element.dataset.status = status;
    const rounds = sources.rounds();
    ammo.textContent = rounds ? `${HUERFANO_45_NAME}  ${rounds.magazine} / ${rounds.reserve}` : HUERFANO_45_NAME;
    const current = sources.playerHealth();
    vitals.textContent = current ? `Health ${Math.max(0, current.current)} / ${current.max}` : '';
    const enemy = sources.hostileHealth();
    const share = enemy && enemy.max > 0 ? Math.max(0, enemy.current) / enemy.max : 0;
    fill.style.width = `${Math.round(share * 100)}%`;
    hostile.hidden = !enemy;
  };

  return { widget: { element, update: refresh }, refresh };
}
