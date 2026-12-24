import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIRST_PERSON_BINDINGS,
  DEFAULT_WEAPON_BINDINGS,
  DeveloperAction,
  InputBindings,
  InputSystem,
  PlayerAction,
  SLOT_ACTIONS,
  Signal,
  WeaponAction,
  type ActionId,
  type CaptureMode,
  type InputCode,
  type InputSink,
  type InputSource,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import {
  DEFAULT_GAMEPLAY_KEYBOARD_CODES,
  collectKeyboardCodes,
  installRepeatKeyGuard,
  isKeyboardCode,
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

/** Input system wired with the same first-person and weapon bindings the game uses. */
function createGameInput(): { source: FakeInputSource; input: InputSystem } {
  const source = new FakeInputSource();
  const bindings = new InputBindings({ ...DEFAULT_FIRST_PERSON_BINDINGS, ...DEFAULT_WEAPON_BINDINGS });
  const input = new InputSystem(source, bindings);
  input.initialize();
  input.setEnabled(true);
  return { source, input };
}

/**
 * Presses `code`, loses pointer capture while it is still held, resumes, and then
 * delivers an OS auto-repeat keydown. Returns the action state at each step.
 */
function holdAcrossPauseAndResume(code: InputCode, action: ActionId): {
  pressedBeforePause: boolean;
  heldAfterResumeRepeat: boolean;
  repeatStopped: boolean;
  freshPressDown: boolean;
} {
  const { source, input } = createGameInput();
  let active = true;
  const target = new FakeKeyTarget();
  const removeGuard = installRepeatKeyGuard(target, {
    isActive: () => active,
    guardedCodes: DEFAULT_GAMEPLAY_KEYBOARD_CODES,
  });

  try {
    target.dispatch(code, false, () => source.emitCodeDown(code));
    const pressedBeforePause = input.isDown(action);

    // Losing pointer capture pauses the game and clears held controls.
    active = false;
    source.releaseCapture();
    input.setEnabled(false);

    // Resume while the key is still physically down: the OS repeats it.
    active = true;
    input.setEnabled(true);
    const repeat = target.dispatch(code, true, () => source.emitCodeDown(code));
    const heldAfterResumeRepeat = input.isDown(action);

    // Release, then press freshly.
    source.emitCodeUp(code);
    target.dispatch(code, false, () => source.emitCodeDown(code));
    const freshPressDown = input.isDown(action);

    return {
      pressedBeforePause,
      heldAfterResumeRepeat,
      repeatStopped: repeat.stopped,
      freshPressDown,
    };
  } finally {
    removeGuard();
    input.dispose();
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

  describe('covers the actual configured keyboard controls', () => {
    // Expected keyboard codes, written out explicitly. If the engine's default
    // bindings change, this list fails and forces a deliberate review of the guard.
    const EXPECTED_DEFAULT_KEYBOARD_CODES = [
      'KeyW', 'KeyA', 'KeyS', 'KeyD',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyV',
      'F2', 'F3', 'F4', 'Backspace',
      'Enter', 'KeyR', 'KeyF', 'KeyQ',
      'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
    ];

    it('guards exactly the keyboard codes bound by default', () => {
      expect([...DEFAULT_GAMEPLAY_KEYBOARD_CODES].sort()).toEqual([...EXPECTED_DEFAULT_KEYBOARD_CODES].sort());
    });

    it('guards Shift, number-row weapon slots, and developer function keys', () => {
      for (const code of ['ShiftLeft', 'ShiftRight', 'Digit1', 'Digit5', 'F2', 'F3', 'F4', 'Backspace']) {
        expect(DEFAULT_GAMEPLAY_KEYBOARD_CODES.has(code), code).toBe(true);
      }
    });

    it('derives weapon-slot coverage from the engine slot actions', () => {
      SLOT_ACTIONS.forEach((action, index) => {
        const bound = DEFAULT_WEAPON_BINDINGS[action] ?? [];
        expect(bound).toEqual([`Digit${index + 1}`]);
        expect(DEFAULT_GAMEPLAY_KEYBOARD_CODES.has(`Digit${index + 1}`)).toBe(true);
      });
      expect(DEFAULT_WEAPON_BINDINGS[WeaponAction.Fire]).toContain('Enter');
    });

    it('excludes mouse buttons and wheel notches', () => {
      for (const code of ['Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'Mouse4', 'WheelUp', 'WheelDown']) {
        expect(isKeyboardCode(code), code).toBe(false);
        expect(DEFAULT_GAMEPLAY_KEYBOARD_CODES.has(code), code).toBe(false);
      }
    });

    it('recognises keyboard codes by their binding, not by key-name prefix', () => {
      expect(isKeyboardCode('Digit3')).toBe(true);
      expect(isKeyboardCode('F4')).toBe(true);
      expect(isKeyboardCode('Backspace')).toBe(true);
      expect(isKeyboardCode('IntlBackslash')).toBe(true);

      const codes = collectKeyboardCodes([{ [DeveloperAction.Respawn]: ['Backspace'], [WeaponAction.Fire]: ['Mouse0'] }]);
      expect([...codes]).toEqual(['Backspace']);
    });
  });

  describe('a fresh press after releasing a previously held key always works', () => {
    it.each([
      ['KeyW', PlayerAction.Forward],
      ['ShiftLeft', PlayerAction.Sprint],
      ['Space', PlayerAction.Jump],
      ['Digit2', SLOT_ACTIONS[1]],
      ['KeyR', WeaponAction.Reload],
      ['Enter', WeaponAction.Fire],
    ] as const)('%s', (code, action) => {
      const result = holdAcrossPauseAndResume(code, action);
      expect(result.pressedBeforePause).toBe(true);
      expect(result.repeatStopped).toBe(true);
      expect(result.heldAfterResumeRepeat).toBe(false);
      expect(result.freshPressDown).toBe(true);
    });
  });

  it('lets repeats through while inactive, so menus keep normal key behaviour', () => {
    const target = new FakeKeyTarget();
    let active = false;
    installRepeatKeyGuard(target, { isActive: () => active, guardedCodes: DEFAULT_GAMEPLAY_KEYBOARD_CODES });

    const result = target.dispatch('Enter', true, () => undefined);
    expect(result.stopped).toBe(false);

    active = true;
    expect(target.dispatch('Enter', true, () => undefined).stopped).toBe(true);
  });
});
