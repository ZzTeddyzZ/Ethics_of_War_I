import { describe, expect, it } from 'vitest';
import { EncounterState, type EncounterTransition } from '../../src/game/encounter/firstContactState.ts';

describe('EncounterState', () => {
  it('starts ready and moves ready -> active -> success', () => {
    const state = new EncounterState();
    expect(state.status).toBe('ready');
    expect(state.over).toBe(false);
    expect(state.start()).toBe(true);
    expect(state.status).toBe('active');
    expect(state.succeed()).toBe(true);
    expect(state.status).toBe('success');
    expect(state.over).toBe(true);
  });

  it('moves active -> failure and records it as the outcome', () => {
    const state = new EncounterState();
    state.start();
    expect(state.fail()).toBe(true);
    expect(state.status).toBe('failure');
    expect(state.over).toBe(true);
  });

  it('refuses a second outcome, so completion cannot happen twice', () => {
    const state = new EncounterState();
    state.start();
    expect(state.succeed()).toBe(true);
    expect(state.succeed()).toBe(false);
    expect(state.fail()).toBe(false);
    expect(state.status).toBe('success');
  });

  it('refuses start when already active or over', () => {
    const state = new EncounterState();
    expect(state.succeed()).toBe(false);
    expect(state.fail()).toBe(false);
    state.start();
    expect(state.start()).toBe(false);
  });

  it('reset returns to ready from any state, and is a no-op when already ready', () => {
    const state = new EncounterState();
    const seen: EncounterTransition[] = [];
    state.subscribe((transition) => seen.push(transition));
    state.reset();
    expect(seen).toHaveLength(0);
    state.start();
    state.fail();
    state.reset();
    expect(state.status).toBe('ready');
    expect(seen).toEqual([
      { from: 'ready', to: 'active' },
      { from: 'active', to: 'failure' },
      { from: 'failure', to: 'ready' },
    ]);
  });

  it('only emits real transitions, so refused moves do not notify listeners', () => {
    const state = new EncounterState();
    let count = 0;
    state.subscribe(() => count++);
    state.succeed();
    state.fail();
    expect(count).toBe(0);
    state.start();
    expect(count).toBe(1);
  });

  it('unsubscribe stops notifications', () => {
    const state = new EncounterState();
    let count = 0;
    const stop = state.subscribe(() => count++);
    stop();
    state.start();
    expect(count).toBe(0);
  });
});
