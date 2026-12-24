import {
  DEFAULT_FIRST_PERSON_BINDINGS,
  DEFAULT_WEAPON_BINDINGS,
  type BindingMap,
  type InputCode,
} from '../../vendor/ethics-i-engine/engine/index.ts';

/**
 * Collects every keyboard code bound by default in the first-person and weapon
 * action maps. Non-keyboard codes (Mouse*, Wheel*) are excluded.
 */
export function collectKeyboardCodes(bindingMaps: readonly BindingMap[]): ReadonlySet<InputCode> {
  const codes = new Set<InputCode>();
  for (const map of bindingMaps) {
    for (const bound of Object.values(map)) {
      if (!bound) continue;
      for (const code of bound) {
        if (code.startsWith('Key') || code.startsWith('Arrow') || code === 'Space' || code === 'Enter') {
          codes.add(code);
        }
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
 * Upstream `InputSystem.setEnabled(true)` clears held keys on resume, but
 * `BrowserInputSource.handleKeyDown` currently forwards repeated keydown events
 * without checking `event.repeat`. Filtering repeated keydowns in the capture
 * phase guarantees that a key physically held across pause/resume cannot keep
 * moving the player until released and freshly pressed.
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
