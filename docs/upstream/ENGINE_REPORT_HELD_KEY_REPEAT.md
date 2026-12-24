# Engine report: OS key-repeat re-arms a held key after pause and resume

| | |
| --- | --- |
| **Engine** | Ethics I Engine `0.2.0` (public API `2`) |
| **Revision tested** | `d11c432efb28a7e9157776fdf561bc7cf1062111` (pinned submodule in this repository) |
| **Reported by** | Ethics of War I game team, from M0 integration work |
| **Severity** | Medium. Players hold movement keys across pauses all the time. Pausing while holding `W` and resuming without releasing it moves the player with no new press. |
| **Status** | Reproduced in Chromium. Game-level workaround in place (`src/game/staleKeyGuard.ts`). Not yet filed upstream. |

## Summary

`InputSystem.setEnabled(false)` clears all held controls, as intended. But the browser keeps auto-repeating a key that is still physically held, and `BrowserInputSource` forwards those repeated `keydown` events to the sink without checking `event.repeat`. `InputSystem.codeDown` then adds the code back to `held` because it is "active" again. The player keeps moving until the key is released and pressed again, even though the player never pressed it after resuming.

## Reproduction

Environment: Chromium 158 (software WebGL, SwiftShader), game build of `ethics-of-war-i` on this branch, engine at `d11c432`.

1. Start the game, click **Start**, and hold `KeyW` (`keydown`, `repeat: false`). The player moves forward.
2. Lose pointer capture while `KeyW` is still held (the engine pauses on `pointerlockchange`, which calls `setEnabled(false)`).
3. Click **Resume** (`setEnabled(true)`). `KeyW` is still physically down.
4. The OS sends an auto-repeat `keydown` for `KeyW` (`event.repeat === true`).
5. **Expected:** the player stays still. Nothing has been pressed since resume.
   **Actual:** `InputSystem.isDown(PlayerAction.Forward)` returns `true`, and the player accelerates forward until `KeyW` is released.

Measured with a scratch Playwright script (not committed; the same sequence is in the game's browser suite):

| Build | `forwardHeld` after resume + repeat | Distance moved after resume | Velocity Z |
| --- | --- | --- | --- |
| Game build with the repeat guard (shipped) | `false` | 0.00 m | 0.00 |
| Same build with the game's repeat guard removed | `true` | 4.21 m | 5.50 m/s |

Playwright sends `autoRepeat: true` (and therefore `event.repeat === true`) when `keyboard.down(key)` is called for a key that is already down. This matches the OS behaviour for a held key.

## Affected source (engine revision `d11c432`)

- `engine/input/BrowserInputSource.ts`
  - Line 33: `window.addEventListener('keydown', (event) => this.handleKeyDown(event), { signal });`
  - Line 123, `handleKeyDown`: forwards every `keydown`, including repeats, to `sink.codeDown(event.code)`. It never reads `event.repeat`.
- `engine/input/InputSystem.ts`
  - Line 74, `setEnabled(enabled)`: sets `active` and calls `reset()`, which clears `held`. Correct on its own.
  - Lines 131–147, `createSink().codeDown`: when `active` is `true`, it does `held.add(code)` regardless of whether the code is already present. `alreadyHeld` only suppresses the *press edge*, not the re-arming of `held`. After a `reset()` there is no held entry, so a repeat re-arms the key.
  - Line 159, `reset()`: clears `held`, `pendingPresses`, `tickPresses`, and look deltas.

The sink contract never carries the `repeat` flag, so `InputSystem` cannot tell a repeat from a press even if it wanted to.

## Why the existing tests did not catch it

- `tests/integration/browser/run.mjs`, lines ~189–215 (*"pauses on Escape or lost capture, forgetting held keys, and resumes"*): the test resumes with `KeyW` still down, but it sends no second keydown. Without a repeat event, the bug cannot appear. The test verifies that cleared input stays cleared, which is correct, but not that a repeat cannot re-arm it.
- `tests/core/input.test.ts`, line 49 (*"ignores key repeat"*): calls `source.sink.codeDown('Space')` twice on the **sink**. It checks the press-edge logic only. It never goes through `BrowserInputSource`, never sets `event.repeat`, and never resumes after `setEnabled(false)`.

So the scenario "repeat delivered after `setEnabled(false)` then `setEnabled(true)`" is not covered at either level.

## Proposed correction

Filter repeats in the source, which is the only layer that knows whether an event is a repeat:

```ts
private handleKeyDown(event: KeyboardEvent): void {
  if (event.code === 'Escape' && this.mode === 'drag') {
    this.releaseCapture();
    return;
  }
  if (event.metaKey || (event.ctrlKey && !event.code.startsWith('Control'))) return;
  // OS auto-repeat is not a new press. Never forward it: InputSystem treats codeDown
  // as a press edge plus a held state, and a repeat must not re-arm a key that was
  // released by setEnabled(false) or by a rebinding flow.
  if (event.repeat) return;
  if (this.sink?.codeDown(event.code)) event.preventDefault();
}
```

Notes on the proposal:

- Filtering repeats also fixes a related path: the rebinding flow (`nextCode`) can otherwise capture an auto-repeated key as the new binding.
- Repeats that matter for UI (for example holding arrow keys to scroll a menu) can be handled by a separate, explicit path rather than `codeDown`. We do not need that yet.
- Optionally, document on `InputSink.codeDown` that it must be called only for physical press edges.

## Proposed regression tests

1. **Unit (engine `tests/core/`)**: construct `BrowserInputSource` with a fake element and window, connect a real `InputSystem`, dispatch `keydown` with `repeat: true` after `setEnabled(false)` then `setEnabled(true)`, and assert `isDown(forward)` is `false`. Also assert a fresh `repeat: false` press still arms it.
2. **Browser (engine `tests/integration/browser/run.mjs`)**: in the existing lost-capture check, add `await page.keyboard.down('KeyW')` a second time before the assertion. Playwright sends a true auto-repeat, so this exercises the real path. Assert that the player does not accelerate. Then release and press again to confirm normal input.
3. **Browser, negative control**: a second check that presses `Digit2` or `ShiftLeft` (not only movement keys) through the same sequence, so the fix is not tested only on one key.

## Game-side workaround and removal criteria

The game (`ZzTeddyzZ/Ethics_of_War_I`) installs a capture-phase `keydown` listener on `window` before the engine attaches its own listeners (`src/game/staleKeyGuard.ts`, `src/game/app.ts`). It drops repeated keydowns for every keyboard code bound by default, and only while input is active. The game does not modify the engine.

The workaround stays until **all** of the following are true:

1. The correction is merged into Ethics I Engine.
2. The engine version containing it is pinned in this repository.
3. The browser check in this report (the second `keyboard.down` on a held key) passes against that engine revision **without** the game guard. The check should be run once with the guard disabled, as shown above.
