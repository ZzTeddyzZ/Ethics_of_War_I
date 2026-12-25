/**
 * The Hollowed Townie's state machine, built on the engine's `State` contract.
 *
 * Perception, navigation, collision-safe movement, and melee resolution stay in the engine's
 * EnemySystem. These states decide what the Townie intends. The engine's standard states are not
 * reused, because the Townie needs a recognition beat, a melee swing with a fixed windup and recovery,
 * a hit flinch, and idle behaviour that is not a fixed patrol.
 *
 * Per-Townie memory (swing timing, idle timers, a seeded random source) lives in a WeakMap keyed by
 * the agent, so the state objects can be shared, as the engine expects.
 */
import {
  bearingTo,
  distanceTo,
  type Agent,
  type State,
  type ReadonlyVec3,
} from '../../../vendor/ethics-i-engine/engine/index.ts';
import { seededRandom } from '../random';
import { SPEED, SWING_RECOVERY } from './townieDefinition';
import { HURT_SECONDS, RECOVER_SECONDS, STRIKE_SECONDS, WINDUP_SECONDS } from './townieMotion';

/** Seconds a Townie takes to recognise a threat before it commits (after the engine's awareness delay). */
export const RECOGNISE_SECONDS = 0.6;
/** How far a Townie wanders from its post, in metres. */
export const WANDER_RADIUS = 2.2;
const ARRIVED = 0.8;
const IDLE_MIN = 2.5;
const IDLE_MAX = 5;

interface Mind {
  readonly random: () => number;
  idleLeft: number;
  wanderGoal: ReadonlyVec3 | null;
  wanderLeft: number;
  recogniseLeft: number;
  searchLeft: number;
  investigateGoal: ReadonlyVec3 | null;
  hurtLeft: number;
  /** Seconds since the last swing started, or Infinity before the first. */
  sinceSwing: number;
}

const minds = new WeakMap<Agent, Mind>();

function mindOf(agent: Agent): Mind {
  let mind = minds.get(agent);
  if (!mind) {
    const random = seededRandom(agent.entity.id * 104729 + 17);
    mind = {
      random,
      idleLeft: IDLE_MIN + (IDLE_MAX - IDLE_MIN) * random(),
      wanderGoal: null,
      wanderLeft: 0,
      recogniseLeft: 0,
      searchLeft: 0,
      investigateGoal: null,
      hurtLeft: 0,
      sinceSwing: Infinity,
    };
    minds.set(agent, mind);
  }
  return mind;
}

/** Test and debug access to a Townie's swing timing. Read-only in practice. */
export function swingClock(agent: Agent): number {
  return mindOf(agent).sinceSwing;
}

/** Enters the hit reaction. The one place a hit changes the AI, shared by the visual layer and the tests. */
export function reactToHit(agent: Agent): void {
  if (agent.machine.current !== 'hurt') agent.machine.change('hurt');
}

const canSee = (agent: Agent): boolean => agent.aware && agent.sighting?.result === 'visible';
const inRange = (agent: Agent): boolean => (agent.sighting?.distance ?? Infinity) <= agent.definition.attack.range;

/** Where the Townie believes the player is, when it is aware of them. */
const targetPoint = (agent: Agent): ReadonlyVec3 | null => agent.lastKnown ?? null;

function face(agent: Agent, point: ReadonlyVec3): void {
  agent.facing = bearingTo(agent, point);
}

/** The state to move to once a threat is recognised or lost. */
function engagementState(agent: Agent): string {
  if (canSee(agent)) return inRange(agent) ? 'attack' : 'pursue';
  return agent.alert || agent.lastKnown ? 'investigate' : 'idle';
}

/** Clocks run in every state, so the swing animation stays right when the state changes. */
function advance(mind: Mind, dt: number): void {
  mind.sinceSwing += dt;
}

export function townieStates(): State<Agent>[] {
  const idle: State<Agent> = {
    id: 'idle',
    enter(agent) {
      mindOf(agent).idleLeft = IDLE_MIN + (IDLE_MAX - IDLE_MIN) * mindOf(agent).random();
      agent.body.configure({ maxSpeed: SPEED.wander });
    },
    tick(agent, dt) {
      const mind = mindOf(agent);
      advance(mind, dt);
      if (distanceTo(agent, agent.home.position) > ARRIVED) agent.destination = agent.home.position;
      else agent.facing = agent.home.yaw;
      if (canSee(agent)) return 'detect';
      if (agent.alert) return 'investigate';
      mind.idleLeft -= dt;
      if (mind.idleLeft <= 0) return 'wander';
    },
  };

  const wander: State<Agent> = {
    id: 'wander',
    enter(agent) {
      const mind = mindOf(agent);
      const angle = mind.random() * Math.PI * 2;
      const reach = WANDER_RADIUS * Math.sqrt(mind.random());
      const home = agent.home.position;
      mind.wanderGoal = { x: home.x + Math.sin(angle) * reach, y: home.y, z: home.z + Math.cos(angle) * reach };
      mind.wanderLeft = 7;
      agent.body.configure({ maxSpeed: SPEED.wander });
    },
    tick(agent, dt) {
      const mind = mindOf(agent);
      advance(mind, dt);
      if (canSee(agent)) return 'detect';
      if (agent.alert) return 'investigate';
      mind.wanderLeft -= dt;
      if (!mind.wanderGoal || mind.wanderLeft <= 0 || distanceTo(agent, mind.wanderGoal) <= ARRIVED) return 'idle';
      agent.destination = mind.wanderGoal;
    },
  };

  const detect: State<Agent> = {
    id: 'detect',
    enter(agent) {
      mindOf(agent).recogniseLeft = RECOGNISE_SECONDS;
    },
    tick(agent, dt) {
      const mind = mindOf(agent);
      advance(mind, dt);
      const point = targetPoint(agent);
      if (point) face(agent, point);
      if (!canSee(agent)) return engagementState(agent);
      mind.recogniseLeft -= dt;
      if (mind.recogniseLeft <= 0) return inRange(agent) ? 'attack' : 'pursue';
    },
  };

  const investigate: State<Agent> = {
    id: 'investigate',
    enter(agent) {
      const mind = mindOf(agent);
      mind.searchLeft = agent.definition.searchTime;
      mind.investigateGoal = null;
      agent.body.configure({ maxSpeed: SPEED.investigate });
    },
    tick(agent, dt) {
      const mind = mindOf(agent);
      advance(mind, dt);
      if (canSee(agent)) return 'detect';
      if (agent.alert) {
        // A new sound restarts the search at the new place.
        mind.investigateGoal = agent.alert;
        agent.lastKnown = agent.alert;
        agent.alert = null;
        mind.searchLeft = agent.definition.searchTime;
      }
      const goal = mind.investigateGoal ?? agent.lastKnown;
      if (!goal) return 'idle';
      mind.investigateGoal = goal;
      if (distanceTo(agent, goal) > ARRIVED) {
        agent.destination = goal;
        return;
      }
      // At the place: look around, then go home.
      mind.searchLeft -= dt;
      agent.facing = bearingTo(agent, goal) + Math.sin(mind.searchLeft * 1.3) * 0.9;
      if (mind.searchLeft <= 0) {
        agent.lastKnown = null;
        return 'idle';
      }
    },
  };

  const pursue: State<Agent> = {
    id: 'pursue',
    enter(agent) {
      agent.body.configure({ maxSpeed: SPEED.pursue });
    },
    tick(agent, dt) {
      const mind = mindOf(agent);
      advance(mind, dt);
      if (!canSee(agent)) return engagementState(agent);
      if (inRange(agent)) return 'attack';
      const point = targetPoint(agent);
      if (point) agent.destination = point;
    },
  };

  const attack: State<Agent> = {
    id: 'attack',
    enter(agent) {
      agent.body.configure({ maxSpeed: SPEED.investigate });
    },
    tick(agent, dt) {
      const mind = mindOf(agent);
      advance(mind, dt);
      const point = targetPoint(agent);
      if (point) face(agent, point);
      // Once committed, the Townie holds its ground through the swing.
      if (mind.sinceSwing < SWING_RECOVERY) {
        agent.destination = null;
        return;
      }
      if (!canSee(agent)) return engagementState(agent);
      if (!inRange(agent)) return 'pursue';
      agent.destination = null;
      // One swing per cooldown. Setting `attacking` for exactly one frame starts the engine's windup.
      agent.attacking = true;
      mind.sinceSwing = 0;
    },
  };

  const hurt: State<Agent> = {
    id: 'hurt',
    enter(agent) {
      mindOf(agent).hurtLeft = HURT_SECONDS;
      agent.destination = null;
    },
    tick(agent, dt) {
      const mind = mindOf(agent);
      advance(mind, dt);
      mind.hurtLeft -= dt;
      if (mind.hurtLeft > 0) return;
      return engagementState(agent);
    },
  };

  return [idle, wander, detect, investigate, pursue, attack, hurt];
}

/** The animation window for a swing, given seconds since it started. Shared with the visual layer. */
export function swingPhase(sinceSwing: number): 'windup' | 'strike' | 'recover' | null {
  if (sinceSwing < WINDUP_SECONDS) return 'windup';
  if (sinceSwing < WINDUP_SECONDS + STRIKE_SECONDS) return 'strike';
  if (sinceSwing < WINDUP_SECONDS + STRIKE_SECONDS + RECOVER_SECONDS && sinceSwing < SWING_RECOVERY) return 'recover';
  return null;
}

