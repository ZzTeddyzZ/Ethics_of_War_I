import { describe, expect, it } from 'vitest';
import { pauseForWindowBlur, type FocusPausableEngine } from '../../src/game/focusPolicy';

function fakeEngine(state: string) {
  const calls: string[] = [];
  const engine: FocusPausableEngine = {
    runtime: {
      state,
      pause() {
        calls.push('pause');
        if (state === 'running') {
          (engine.runtime as { state: string }).state = 'paused';
        }
      },
    },
    input: {
      setEnabled(enabled: boolean) {
        calls.push(`input:${enabled}`);
      },
    },
  };
  return { engine, calls };
}

describe('pauseForWindowBlur', () => {
  it('pauses a running game and disables input, so it does not run unattended', () => {
    const { engine, calls } = fakeEngine('running');
    expect(pauseForWindowBlur(engine)).toBe(true);
    expect(engine.runtime.state).toBe('paused');
    expect(calls).toEqual(['input:false', 'pause']);
  });

  it('does nothing when the game is already paused', () => {
    const { engine, calls } = fakeEngine('paused');
    expect(pauseForWindowBlur(engine)).toBe(false);
    expect(calls).toEqual([]);
  });

  it('does nothing before start or after disposal', () => {
    for (const state of ['uninitialized', 'ready', 'disposed', 'failed']) {
      const { engine, calls } = fakeEngine(state);
      expect(pauseForWindowBlur(engine)).toBe(false);
      expect(calls).toEqual([]);
    }
  });
});
