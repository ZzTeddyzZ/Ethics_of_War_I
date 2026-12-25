/**
 * Window-focus policy for the game.
 *
 * When the browser or desktop window loses focus while the game is running, the game stops
 * taking input and pauses, so the simulation does not run unattended. The pause menu then
 * appears, and the player resumes deliberately with the Resume button. Pointer-capture loss
 * already pauses inside the engine (createFirstPersonEngine); this covers the case where the
 * window loses focus without a pointer capture to release.
 */
export interface FocusPausableEngine {
  readonly runtime: {
    readonly state: string;
    pause(): void;
  };
  readonly input: {
    setEnabled(enabled: boolean): void;
  };
}

/** Returns true when the game was running and has now been paused. Other states are unchanged. */
export function pauseForWindowBlur(engine: FocusPausableEngine): boolean {
  if (engine.runtime.state !== 'running') return false;
  engine.input.setEnabled(false);
  engine.runtime.pause();
  return true;
}
