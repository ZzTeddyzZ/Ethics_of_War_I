import { formatBuildLabel } from '../buildInfo.ts';

export type OverlayMode = 'loading' | 'ready' | 'paused' | 'running' | 'disposed' | 'error';

export interface OverlaySnapshot {
  readonly mode: OverlayMode;
  readonly engineLabel: string;
  readonly levelName: string;
  readonly runtimeState: string;
  readonly captureMode: string;
  readonly hasEnteredPlay: boolean;
  readonly busy: boolean;
  readonly errorMessage?: string;
}

export interface OverlayCallbacks {
  readonly onEnterPlay: () => void;
  readonly onDispose: () => void;
  readonly onRestart: () => void;
}

export interface GameOverlay {
  readonly root: HTMLElement;
  update(snapshot: OverlaySnapshot): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

function createStatusRow(label: string): { dt: HTMLElement; dd: HTMLElement } {
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  return { dt, dd };
}

/**
 * Minimal game-owned DOM overlay for M0 engine integration.
 *
 * Deliberately avoids React and defers full HUD/menus until gameplay systems
 * exist in M1.
 */
export function createGameOverlay(container: HTMLElement, callbacks: OverlayCallbacks): GameOverlay {
  const root = document.createElement('section');
  root.className = 'eow-overlay';
  root.setAttribute('aria-label', 'Session menu');

  const panel = document.createElement('div');
  panel.className = 'eow-panel';

  const kicker = document.createElement('p');
  kicker.className = 'eow-kicker';

  const heading = document.createElement('h1');
  heading.className = 'eow-title';

  const subtitle = document.createElement('p');
  subtitle.className = 'eow-subtitle';

  const statusList = document.createElement('dl');
  statusList.className = 'eow-status';
  const engineRow = createStatusRow('Engine');
  const levelRow = createStatusRow('Level');
  const stateRow = createStatusRow('Runtime');
  const captureRow = createStatusRow('Capture');
  const buildRow = createStatusRow('Build');
  buildRow.dd.textContent = formatBuildLabel();
  statusList.append(
    engineRow.dt, engineRow.dd,
    levelRow.dt, levelRow.dd,
    stateRow.dt, stateRow.dd,
    captureRow.dt, captureRow.dd,
    buildRow.dt, buildRow.dd,
  );

  const controlsBox = document.createElement('p');
  controlsBox.className = 'eow-controls';

  const errorBox = document.createElement('p');
  errorBox.className = 'eow-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;

  const actions = document.createElement('div');
  actions.className = 'eow-actions';

  const primaryButton = document.createElement('button');
  primaryButton.type = 'button';
  primaryButton.className = 'eow-button eow-button-primary';
  primaryButton.addEventListener('click', callbacks.onEnterPlay);

  const disposeButton = document.createElement('button');
  disposeButton.type = 'button';
  disposeButton.className = 'eow-button eow-button-secondary';
  disposeButton.textContent = 'Shut down engine';
  disposeButton.addEventListener('click', callbacks.onDispose);

  const restartButton = document.createElement('button');
  restartButton.type = 'button';
  restartButton.className = 'eow-button eow-button-primary';
  restartButton.textContent = 'Re-initialize engine';
  restartButton.addEventListener('click', callbacks.onRestart);
  restartButton.hidden = true;

  actions.append(primaryButton, disposeButton, restartButton);
  panel.append(kicker, heading, subtitle, statusList, controlsBox, errorBox, actions);
  root.append(panel);
  container.append(root);

  const update = (snapshot: OverlaySnapshot): void => {
    root.dataset.mode = snapshot.mode;
    root.dataset.runtimeState = snapshot.runtimeState;
    root.dataset.captureMode = snapshot.captureMode;

    engineRow.dd.textContent = snapshot.engineLabel;
    levelRow.dd.textContent = snapshot.levelName;
    stateRow.dd.textContent = snapshot.runtimeState;
    captureRow.dd.textContent = snapshot.captureMode;

    if (snapshot.errorMessage) {
      errorBox.textContent = snapshot.errorMessage;
      errorBox.hidden = false;
    } else {
      errorBox.textContent = '';
      errorBox.hidden = true;
    }

    switch (snapshot.mode) {
      case 'loading':
        kicker.textContent = 'Ethics of War I · M0';
        heading.textContent = 'Initializing engine';
        subtitle.textContent = 'Loading Ethics I Engine, Babylon.js WebGL 2 renderer, and Havok physics.';
        controlsBox.hidden = true;
        primaryButton.hidden = false;
        primaryButton.disabled = true;
        primaryButton.textContent = 'Loading...';
        disposeButton.hidden = true;
        restartButton.hidden = true;
        break;

      case 'ready':
        kicker.textContent = 'Ethics of War I · M0 Integration Baseline';
        heading.textContent = 'Engine ready';
        subtitle.textContent =
          'Minimal integration chamber verifying submodule consumption, rendering, physics, movement, and clean teardown. First Contact gameplay is not implemented yet.';
        controlsBox.hidden = false;
        controlsBox.textContent =
          'Controls: W A S D move · Mouse look · Space jump · Shift sprint · C crouch · Esc pause. Clicking Start requests pointer lock and unlocks Web Audio.';
        primaryButton.hidden = false;
        primaryButton.disabled = snapshot.busy;
        primaryButton.textContent = snapshot.busy ? 'Entering play...' : 'Start';
        disposeButton.hidden = false;
        disposeButton.disabled = snapshot.busy;
        restartButton.hidden = true;
        break;

      case 'paused': {
        const dragFallback = snapshot.captureMode === 'drag';
        kicker.textContent = 'Ethics of War I · M0 Integration Baseline';
        heading.textContent = snapshot.hasEnteredPlay ? 'Paused' : 'Engine ready';
        subtitle.textContent = snapshot.hasEnteredPlay
          ? 'Pointer capture released and simulation paused. Held inputs were cleared.'
          : 'Minimal integration chamber verifying Ethics I Engine initialization.';
        controlsBox.hidden = false;
        controlsBox.textContent = dragFallback
          ? 'Drag mouse to look · Esc to pause. Pointer lock was unavailable in this context, so drag-to-look fallback is active.'
          : 'Controls: W A S D move · Mouse look · Space jump · Shift sprint · C crouch · Esc pause.';
        primaryButton.hidden = false;
        primaryButton.disabled = snapshot.busy;
        primaryButton.textContent = snapshot.busy ? 'Resuming...' : 'Resume';
        disposeButton.hidden = false;
        disposeButton.disabled = snapshot.busy;
        restartButton.hidden = true;
        break;
      }

      case 'running':
        root.hidden = true;
        return;

      case 'disposed':
        kicker.textContent = 'Ethics of War I · M0 Integration Baseline';
        heading.textContent = 'Engine disposed';
        subtitle.textContent =
          'Runtime, Babylon.js scene, Havok physics, Web Audio, and DOM listeners were cleanly torn down.';
        controlsBox.hidden = true;
        primaryButton.hidden = true;
        disposeButton.hidden = true;
        restartButton.hidden = false;
        restartButton.disabled = false;
        break;

      case 'error':
        kicker.textContent = 'Ethics of War I · Startup Error';
        heading.textContent = 'Unable to start 3D engine';
        subtitle.textContent =
          'The game could not initialize Ethics I Engine. Verify that your browser supports WebGL 2 and WebAssembly.';
        controlsBox.hidden = true;
        primaryButton.hidden = true;
        disposeButton.hidden = true;
        restartButton.hidden = false;
        restartButton.disabled = false;
        break;
    }

    root.hidden = false;
  };

  return {
    root,
    update,
    setVisible(visible: boolean): void {
      root.hidden = !visible;
    },
    dispose(): void {
      primaryButton.removeEventListener('click', callbacks.onEnterPlay);
      disposeButton.removeEventListener('click', callbacks.onDispose);
      restartButton.removeEventListener('click', callbacks.onRestart);
      root.remove();
    },
  };
}
