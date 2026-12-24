import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIRST_PERSON_BINDINGS,
  InputBindings,
  InputSystem,
  PlayerAction,
  Signal,
  type CaptureMode,
  type InputCode,
  type InputSink,
  type InputSource,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import {
  DEFAULT_GAMEPLAY_KEYBOARD_CODES,
  installRepeatKeyGuard,
  resolveGuardedKeyboardCodes,
  type RepeatKeyEventLike,
  type RepeatKeyTarget,
} from '../../src/game/staleKeyGuard.ts';

class FakeInputSource implements InputSource {
  readonly onCaptureChanged = new Signal<CaptureMode>();
  private sink: InputSink | null = null;
  mode: CaptureMode = 'none';

  get captureMode(): CaptureMode {
    return this.mode;
  }

  connect(sink: InputSink): void {
    this.sink = sink;
  }

  disconnect(): void {
    this.sink = null;
    this.mode = 'none';
  }

  async requestCapture(): Promise<CaptureMode> {
    this.mode = 'locked';
    this.onCaptureChanged.emit('locked');
    return this.mode;
  }

  releaseCapture(): void {
    this.mode = 'none';
    this.onCaptureChanged.emit('none');
  }

  emitCodeDown(code: InputCode): boolean {
    return this.sink?.codeDown(code) ?? false;
  }

  emitCodeUp(code: InputCode): boolean {
    return this.sink?.codeUp(code) ?? false;
  }

  emitLook(dx: number, dy: number): void {
    this.sink?.look(dx, dy);
  }
}

class FakeKeyTarget implements RepeatKeyTarget {
  private listener: ((event: RepeatKeyEventLike) => void) | null = null;

  addEventListener(
    _type: 'keydown',
    listener: (event: RepeatKeyEventLike) => void,
    options: { capture: true; signal: AbortSignal },
  ): void {
    this.listener = listener;
    options.signal.addEventListener('abort', () => {
      this.listener = null;
    });
  }

  dispatch(code: string, repeat: boolean, downstream: () => void): { stopped: boolean } {
    let stopped = false;
    this.listener?.({
      code,
      repeat,
      stopImmediatePropagation() {
        stopped = true;
      },
    });
    if (!stopped) downstream();
    return { stopped };
  }
}

describe('stale held-key repeat guard', () => {
  it('blocks OS key-repeat events from re-arming cleared input after pause/resume', () => {
    const source = new FakeInputSource();
    const input = new InputSystem(source, new InputBindings(DEFAULT_FIRST_PERSON_BINDINGS));
    input.initialize();

    let active = true;
    input.setEnabled(true);

    const target = new FakeKeyTarget();
    const removeGuard = installRepeatKeyGuard(target, {
      isActive: () => active,
      guardedCodes: DEFAULT_GAMEPLAY_KEYBOARD_CODES,
    });

    // Fresh key press arms forward movement.
    target.dispatch('KeyW', false, () => {
      source.emitCodeDown('KeyW');
    });
    expect(input.isDown(PlayerAction.Forward)).toBe(true);

    // Losing pointer capture disables input and clears held keys.
    active = false;
    source.releaseCapture();
    input.setEnabled(false);
    expect(input.isDown(PlayerAction.Forward)).toBe(false);

    // Resuming re-enables input, but OS auto-repeat from the still-held KeyW is blocked.
    active = true;
    input.setEnabled(true);
    const repeatResult = target.dispatch('KeyW', true, () => {
      source.emitCodeDown('KeyW');
    });
    expect(repeatResult.stopped).toBe(true);
    expect(input.isDown(PlayerAction.Forward)).toBe(false);

    // Releasing and freshly pressing KeyW works normally.
    source.emitCodeUp('KeyW');
    const freshResult = target.dispatch('KeyW', false, () => {
      source.emitCodeDown('KeyW');
    });
    expect(freshResult.stopped).toBe(false);
    expect(input.isDown(PlayerAction.Forward)).toBe(true);

    removeGuard();
    input.dispose();
  });

  it('includes custom keyboard bindings in the guarded set', () => {
    const custom = resolveGuardedKeyboardCodes({
      ...DEFAULT_FIRST_PERSON_BINDINGS,
      [PlayerAction.Forward]: ['KeyI'],
    });
    expect(custom.has('KeyI')).toBe(true);
    expect(custom.has('Space')).toBe(true);
  });
});
