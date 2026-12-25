/**
 * First Contact: one stationary hostile, one objective, and explicit success, failure, and retry.
 *
 * Game-owned. It uses the engine's combat framework (enemies, damage, signals) and public
 * HUD and input APIs. It adds no engine rules. Its state lives in `EncounterState`.
 *
 * Retry is a full teardown and rebuild, performed by the app (the app is disposed and created again).
 * This is the "full teardown" option in docs/M1_LIFECYCLE.md. Nothing carries over between attempts.
 */
import {
  Health,
  health,
  vec3,
  type CombatFramework,
  type DamageEvent,
  type EnemyDefinition,
  type FirstPersonParts,
  type HitscanSpec,
  type HudWidget,
  type WeaponDefinition,
} from '../../../vendor/ethics-i-engine/engine/index.ts';
import { HUERFANO_45_NAME } from '../weapons/huerfano45.ts';
import { EncounterState, type EncounterStatus } from './firstContactState';

export type { EncounterStatus };

export const PLAYER_HEALTH = 100;
/** The hostile takes three sidearm hits (40 damage each) to defeat. */
export const HOSTILE_HEALTH = 100;
/** Straight ahead of the start point (0,0,-7.5), 6.5 m away, with clear sight over the floor and no cover in between. */
export const HOSTILE_POSITION = vec3(0, 0, -1);
/** Facing back toward the player's start point, 180 degrees. */
export const HOSTILE_YAW_DEGREES = 180;

const HOSTILE_SHOT: HitscanSpec = { behaviour: 'hitscan', damage: 7, range: 60 };
const HOSTILE_WEAPON: WeaponDefinition = {
  id: 'hostile-sidearm',
  name: 'Hostile sidearm',
  primary: {
    fire: HOSTILE_SHOT,
    trigger: 'single',
    rate: 100,
    spread: { degrees: 1.2 },
  },
};

/** The one enemy archetype: a stationary sentry that watches, then shoots. */
export const HOSTILE_SENTRY: EnemyDefinition = {
  id: 'hostile-sentry',
  name: 'Hostile sentry',
  health: HOSTILE_HEALTH,
  movement: {},
  perception: { range: 26, fov: 110, reaction: 0.35, memory: 4 },
  attack: { weapon: HOSTILE_WEAPON, range: 30, aimError: 3 },
  holdsPosition: true,
  searchTime: 3,
  appearance: { body: 'enemyBody', visor: 'enemyVisor', dissolve: 'enemyDissolve' },
};

export interface EncounterInfo {
  readonly status: EncounterStatus;
  readonly hostileAlive: boolean;
  readonly playerHealth: number | null;
  readonly weapon: { readonly name: string; readonly magazine: number; readonly reserve: number } | null;
}

export const OBJECTIVE_TEXT = 'Eliminate the hostile sentry.';
const HUD_ID = 'first-contact';
const RESULT_CLASS = 'fc-result';
const RETRY_KEY = 'KeyR';

export interface FirstContactOptions {
  readonly parts: FirstPersonParts;
  readonly combat: CombatFramework;
  readonly container: HTMLElement;
  /** Called to rebuild the encounter from a clean state. */
  readonly onRetry: () => void;
}

export class FirstContactEncounter {
  readonly state = new EncounterState();
  private readonly hostileId: number;
  private readonly playerId: number;
  private readonly unsubscribeDamage: () => void;
  private readonly unsubscribeState: () => void;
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

    const agent = combat.enemies.spawn({ enemy: HOSTILE_SENTRY, position: HOSTILE_POSITION, yaw: HOSTILE_YAW_DEGREES });
    this.hostileId = agent.entity.id;

    this.unsubscribeDamage = combat.damage.onDeath.subscribe((event: DamageEvent) => {
      if (event.targetId === this.hostileId) this.conclude('succeed');
      else if (event.targetId === this.playerId) this.conclude('fail');
    });

    const objective = createObjectiveWidget({
      describe: () => this.describe(),
      rounds: () => combat.weapons.controller.ammo,
      playerHealth: () => player.entity.get(Health),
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

  /** Begins the encounter once the player has entered play. Idempotent. */
  start(): void {
    if (this.state.start()) this.syncHud();
  }

  /** Removes everything this encounter added, leaving the engine to clean up its own systems. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    this.unsubscribeDamage();
    this.unsubscribeState();
    this.options.parts.hud.remove(HUD_ID);
    this.result.remove();
  }

  /** Current text for the HUD. Pure, so it is easy to test. */
  describe(): { objective: string; detail: string; status: EncounterStatus } {
    const status = this.state.status;
    const detail =
      status === 'success'
        ? 'Hostile sentry eliminated. Press R to retry.'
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
    // Stop the sentry and freeze the player; the result panel explains what happened.
    this.options.combat.enemies.clear();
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
  element.append(objective, detail, ammo, vitals);

  const refresh = (): void => {
    const { objective: text, detail: note, status } = sources.describe();
    objective.textContent = text;
    detail.textContent = note;
    element.dataset.status = status;
    const rounds = sources.rounds();
    ammo.textContent = rounds ? `${HUERFANO_45_NAME}  ${rounds.magazine} / ${rounds.reserve}` : HUERFANO_45_NAME;
    const current = sources.playerHealth();
    vitals.textContent = current ? `Health ${Math.max(0, current.current)} / ${current.max}` : '';
  };

  return { widget: { element, update: refresh }, refresh };
}
