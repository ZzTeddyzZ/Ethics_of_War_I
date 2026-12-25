/**
 * The First Contact encounter state, kept free of engine and DOM code so its rules can be unit-tested.
 *
 *   ready --start--> active --succeed--> success
 *                       \--fail-------> failure
 *   any --reset--> ready
 *
 * Transitions are one-way and idempotent: a second completion, or a failure after success, is refused.
 * That prevents duplicate outcomes and stale combat state after a retry.
 */
export type EncounterStatus = 'ready' | 'active' | 'success' | 'failure';

export interface EncounterTransition {
  readonly from: EncounterStatus;
  readonly to: EncounterStatus;
}

export class EncounterState {
  private value: EncounterStatus = 'ready';
  private listeners: ((transition: EncounterTransition) => void)[] = [];

  get status(): EncounterStatus {
    return this.value;
  }

  /** True once an outcome is decided, until the next reset. */
  get over(): boolean {
    return this.value === 'success' || this.value === 'failure';
  }

  start(): boolean {
    return this.move('ready', 'active');
  }

  succeed(): boolean {
    return this.move('active', 'success');
  }

  fail(): boolean {
    return this.move('active', 'failure');
  }

  /** Returns to `ready` from any state. The caller re-creates combat state for the new attempt. */
  reset(): void {
    if (this.value === 'ready') return;
    this.transition('ready');
  }

  /** Subscribes to every transition. Returns an unsubscribe function. */
  subscribe(listener: (transition: EncounterTransition) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((candidate) => candidate !== listener);
    };
  }

  private move(from: EncounterStatus, to: EncounterStatus): boolean {
    if (this.value !== from) return false;
    this.transition(to);
    return true;
  }

  private transition(to: EncounterStatus): void {
    const from = this.value;
    this.value = to;
    for (const listener of [...this.listeners]) listener({ from, to });
  }
}
