import {
  DEFAULT_FIRST_PERSON_BINDINGS,
  DEFAULT_WEAPON_BINDINGS,
  type BindingMap,
  type InputCode,
} from '../../vendor/ethics-i-engine/engine/index.ts';

/**
 * Physical controls that the engine reports through its input sources but that
 * are not keyboard keys: mouse buttons and wheel notches (see the `InputCode`
 * documentation in the engine's input source module).
 */
const NON_KEYBOARD_CODE = /^(Mouse\d+|WheelUp|WheelDown)$/;

/** True for `KeyboardEvent.code` values, false for mouse buttons and wheel notches. */
export function isKeyboardCode(code: InputCode): boolean {
  return !NON_KEYBOARD_CODE.test(code);
}

/**
 * Collects every keyboard code bound in the supplied action maps. The set is
 * derived from the bindings themselves rather than from key-name patterns, so
 * every configured control is protected, including Shift, number-row weapon
 * slots, developer function keys, and any keys added by the engine later.
 */
export function collectKeyboardCodes(bindingMaps: readonly BindingMap[]): ReadonlySet<InputCode> {
  const codes = new Set<InputCode>();
  for (const map of bindingMaps) {
    for (const bound of Object.values(map)) {
      if (!bound) continue;
      for (const code of bound) {
        if (isKeyboardCode(code)) codes.add(code);
      }
    }
  }
  return codes;
}

export const DEFAULT_GAMEPLAY_KEYBOARD_CODES: ReadonlySet<InputCode> = collectKeyboardCodes([
  DEFAULT_FIRST_PERSON_BINDINGS,
  DEFAULT_WEAPON_BINDINGS,
]);

export function resolveGuardedKeyboardCodes(customBindings?: BindingMap): ReadonlySet<InputCode> {
  return collectKeyboardCodes([customBindings ?? DEFAULT_FIRST_PERSON_BINDINGS, DEFAULT_WEAPON_BINDINGS]);
}

export interface RepeatKeyEventLike {
  readonly code: string;
  readonly repeat: boolean;
  stopImmediatePropagation(): void;
}

export interface RepeatKeyTarget {
  addEventListener(
    type: 'keydown',
    listener: (event: RepeatKeyEventLike) => void,
    options: { capture: true; signal: AbortSignal },
  ): void;
}

/**
 * Prevents OS key-repeat events (`event.repeat === true`) from re-arming cleared
 * held keys after pointer-capture loss and resume.
 *
 * Upstream `InputSystem.setEnabled(false)` clears held keys, but
 * `BrowserInputSource.handleKeyDown` forwards repeated keydown events without
 * checking `event.repeat`. Filtering repeated keydowns in the capture phase
 * means a key physically held across pause/resume cannot keep driving the
 * player, or re-select weapons, until it is released and freshly pressed.
 *
 * This is a game-level workaround. Remove it only after the upstream correction
 * is merged into Ethics I Engine and verified against the reproduction in
 * `docs/upstream/`.
 */
export function installRepeatKeyGuard(
  target: RepeatKeyTarget,
  options: {
    isActive: () => boolean;
    guardedCodes?: ReadonlySet<string>;
  },
): () => void {
  const guarded = options.guardedCodes ?? DEFAULT_GAMEPLAY_KEYBOARD_CODES;
  const controller = new AbortController();

  target.addEventListener(
    'keydown',
    (event) => {
      if (!event.repeat) return;
      if (!guarded.has(event.code)) return;
      if (!options.isActive()) return;
      event.stopImmediatePropagation();
    },
    { capture: true, signal: controller.signal },
  );

  return () => controller.abort();
}
