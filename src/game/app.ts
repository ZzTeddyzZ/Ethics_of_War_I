import {
  DEFAULT_FIRST_PERSON_BINDINGS,
  DEFAULT_WEAPON_BINDINGS,
  ENGINE_API_VERSION,
  ENGINE_NAME,
  ENGINE_VERSION,
  PlayerAction,
  createCombatFramework,
  createFirstPersonEngine,
  type BindingMap,
  type CaptureMode,
  type CombatFramework,
  type DeveloperOptions,
  type FirstPersonEngine,
  type LevelDefinition,
  type MovementConfig,
  type RuntimeState,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import { pauseForWindowBlur } from './focusPolicy';
import { M0_SESSION_LEVEL } from './sessionLevel.ts';
import { FIRST_CONTACT_LOADOUT, HUERFANO_45 } from './weapons/huerfano45.ts';
import { Huerfano45Viewmodel } from './viewmodel/Huerfano45Viewmodel.ts';
import { FirstContactEncounter, type EncounterInfo } from './encounter/firstContact.ts';
import { TownieVisual } from './townie/townieVisual.ts';
import {
  installRepeatKeyGuard,
  resolveGuardedKeyboardCodes,
  type RepeatKeyTarget,
} from './staleKeyGuard.ts';
import { createGameOverlay, type GameOverlay, type OverlayMode } from '../ui/overlay.ts';

export interface GameAppOptions {
  readonly container: HTMLElement;
  readonly level?: LevelDefinition;
  readonly movement?: Partial<MovementConfig>;
  readonly bindings?: BindingMap;
  readonly developer?: DeveloperOptions | false;
  readonly onRestartRequested?: () => void;
}

export interface GameAppSnapshot {
  readonly runtimeState: RuntimeState | 'uninitialized';
  readonly captureMode: CaptureMode;
  readonly levelId: string;
  readonly levelName: string;
  readonly physicsReady: boolean;
  readonly inputEnabled: boolean;
  readonly playerPosition: { readonly x: number; readonly y: number; readonly z: number } | null;
  readonly playerAngles: { readonly yaw: number; readonly pitch: number } | null;
  readonly playerVelocity: { readonly x: number; readonly y: number; readonly z: number } | null;
  readonly forwardHeld: boolean;
  /** First Contact facts, or null before the engine exists. */
  readonly encounter: EncounterInfo | null;
  /** Whether the held sidearm model has been built for this engine. */
  readonly viewmodelBuilt: boolean;
  /** Hollowed Townie figures built and drawn for this engine. */
  readonly townieFigures: number;
  readonly engineVersion: string;
  readonly engineApiVersion: number;
}

export interface GameApp {
  readonly engine: FirstPersonEngine | null;
  enterPlay(): Promise<CaptureMode>;
  leavePlay(): void;
  dispose(): void;
  getSnapshot(): GameAppSnapshot;
}

/** Walk 7 / sprint 10 m/s, as chosen for A1.1 (the engine defaults). Was 5.5 / 8.5. */
export const DEFAULT_M0_MOVEMENT: Partial<MovementConfig> = {
  maxSpeed: 7,
  sprintSpeed: 10,
  jumpHeight: 1.25,
  gravity: 18,
};

/**
 * Initializes and manages the independent Ethics of War I application lifecycle
 * around Ethics I Engine's public `createFirstPersonEngine` factory.
 */
export async function createGameApp(options: GameAppOptions): Promise<GameApp> {
  const {
    container,
    level = M0_SESSION_LEVEL,
    movement = DEFAULT_M0_MOVEMENT,
    bindings,
    developer = false,
    onRestartRequested,
  } = options;

  const engineLabel = `${ENGINE_NAME} ${ENGINE_VERSION} (API v${ENGINE_API_VERSION})`;
  let engine: FirstPersonEngine | null = null;
  let overlay: GameOverlay | null = null;
  let disposed = false;
  let busy = false;
  let hasEnteredPlay = false;
  let lastCaptureMode: CaptureMode = 'none';
  let errorMessage: string | undefined;
  let cleanups: (() => void)[] = [];
  let encounter: FirstContactEncounter | null = null;
  let viewmodel: Huerfano45Viewmodel | null = null;
  let townie: TownieVisual | null = null;
  // Weapon bindings are merged in: the engine's first-person defaults do not include them.
  const effectiveBindings: BindingMap = { ...DEFAULT_FIRST_PERSON_BINDINGS, ...DEFAULT_WEAPON_BINDINGS, ...bindings };

  const currentMode = (): OverlayMode => {
    if (errorMessage) return 'error';
    if (disposed) return 'disposed';
    if (!engine) return 'loading';
    const state = engine.runtime.state;
    if (state === 'running') return 'running';
    if (state === 'disposed' || state === 'failed') return 'disposed';
    return hasEnteredPlay ? 'paused' : 'ready';
  };

  const syncOverlay = (): void => {
    if (!overlay) return;
    const state = engine ? engine.runtime.state : disposed ? 'disposed' : 'initializing';
    const capture = engine ? engine.input.source.captureMode : lastCaptureMode;
    if (engine && capture !== 'none') {
      lastCaptureMode = capture;
    }
    overlay.update({
      mode: currentMode(),
      engineLabel,
      levelName: level.name,
      runtimeState: errorMessage ? 'failed' : state,
      captureMode: capture !== 'none' ? capture : lastCaptureMode,
      hasEnteredPlay,
      busy,
      errorMessage,
    });
  };

  const dispose = (): void => {
    if (disposed && !engine) return;
    disposed = true;
    busy = false;
    const activeEngine = engine;
    if (activeEngine && activeEngine.runtime.state !== 'disposed') {
      activeEngine.leavePlay();
    }
    for (const cleanup of cleanups.splice(0).reverse()) {
      try {
        cleanup();
      } catch {
        // Continue releasing remaining resources cleanly.
      }
    }
    if (activeEngine) {
      try {
        activeEngine.dispose();
      } finally {
        engine = null;
      }
    }
    // Ensure no stray engine canvas or HUD remains in the container after disposal.
    for (const stale of container.querySelectorAll('.ethics-canvas, .ethics-hud')) {
      stale.remove();
    }
    syncOverlay();
  };

  const enterPlay = async (): Promise<CaptureMode> => {
    if (!engine || disposed || busy) return 'none';
    if (engine.runtime.state !== 'paused') return engine.input.source.captureMode;
    busy = true;
    errorMessage = undefined;
    syncOverlay();
    try {
      const mode = await engine.enterPlay();
      if (mode !== 'none') {
        hasEnteredPlay = true;
        lastCaptureMode = mode;
        encounter?.start();
      }
      return mode;
    } catch (cause) {
      errorMessage = cause instanceof Error ? cause.message : 'Failed to enter play mode.';
      return 'none';
    } finally {
      busy = false;
      syncOverlay();
    }
  };

  const leavePlay = (): void => {
    if (!engine || disposed) return;
    engine.leavePlay();
    syncOverlay();
  };

  const handleRestart = (): void => {
    if (onRestartRequested) {
      onRestartRequested();
    } else {
      window.location.reload();
    }
  };

  overlay = createGameOverlay(container, {
    onEnterPlay: () => {
      void enterPlay();
    },
    onDispose: () => {
      dispose();
    },
    onRestart: handleRestart,
  });
  syncOverlay();

  try {
    // Register the OS key-repeat guard BEFORE createFirstPersonEngine attaches
    // BrowserInputSource's window listeners so it intercepts repeated keydowns first.
    const removeRepeatGuard = installRepeatKeyGuard(window as unknown as RepeatKeyTarget, {
      isActive: () => !disposed && engine !== null && engine.runtime.state === 'running' && engine.input.enabled,
      guardedCodes: resolveGuardedKeyboardCodes(effectiveBindings),
    });
    cleanups.push(removeRepeatGuard);

    engine = await createFirstPersonEngine({
      container,
      level,
      movement,
      bindings: effectiveBindings,
      developer,
      // Combat, the held sidearm, and the First Contact encounter are game-owned and built on the
      // engine's public framework. Their listeners are released by `cleanups` before the engine is disposed.
      systems: (parts) => {
        const combat: CombatFramework = createCombatFramework(parts, { loadout: FIRST_CONTACT_LOADOUT });
        viewmodel = new Huerfano45Viewmodel({
          getScene: () => parts.renderer.scene,
          collision: parts.collision,
          player: parts.player,
          weapon: combat.weapons.controller,
          drawSeconds: HUERFANO_45.drawSeconds ?? 0,
        });
        townie = new TownieVisual({
          getScene: () => parts.renderer.scene,
          entities: parts.entities,
          damage: combat.damage,
        });
        encounter = new FirstContactEncounter({
          parts,
          combat,
          container,
          visual: townie,
          onRetry: handleRestart,
        });
        cleanups.push(() => {
          encounter?.dispose();
          encounter = null;
          townie?.dispose();
          townie = null;
          viewmodel?.dispose();
          viewmodel = null;
        });
        return [...combat.systems, viewmodel, townie];
      },
    });

    const activeEngine = engine;
    let previousRuntimeState: RuntimeState = activeEngine.runtime.state;

    const unsubState = activeEngine.runtime.onStateChanged.subscribe((nextState) => {
      if (previousRuntimeState === 'running' && nextState === 'paused') {
        // Bring the player cleanly to rest on pause so resuming without input
        // does not carry pre-pause momentum forward.
        const { yaw, pitch } = activeEngine.player.angles;
        activeEngine.player.teleport(activeEngine.player.position, yaw, pitch);
      }
      previousRuntimeState = nextState;
      syncOverlay();
    });
    const unsubError = activeEngine.runtime.onError.subscribe((err) => {
      errorMessage = err.message;
      syncOverlay();
    });
    const unsubCapture = activeEngine.input.source.onCaptureChanged.subscribe((mode) => {
      if (mode !== 'none') {
        lastCaptureMode = mode;
      }
      syncOverlay();
    });

    // Keep held inputs cleared if the window loses focus or Escape is pressed while running.
    const windowController = new AbortController();
    window.addEventListener(
      'blur',
      () => {
        // Pause, not just disable input: the pause menu then shows and the simulation stops.
        pauseForWindowBlur(activeEngine);
      },
      { signal: windowController.signal },
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.code === 'Escape' && activeEngine.runtime.state === 'running') {
          activeEngine.leavePlay();
        }
      },
      { signal: windowController.signal },
    );

    cleanups.push(
      unsubState,
      unsubError,
      unsubCapture,
      () => windowController.abort(),
    );

    syncOverlay();
  } catch (cause) {
    for (const cleanup of cleanups.splice(0).reverse()) {
      try {
        cleanup();
      } catch {
        // Release any already-attached listeners on startup failure.
      }
    }
    errorMessage = cause instanceof Error ? cause.message : String(cause);
    disposed = true;
    syncOverlay();
  }

  const getSnapshot = (): GameAppSnapshot => {
    if (!engine || disposed) {
      return {
        runtimeState: disposed ? 'disposed' : 'uninitialized',
        captureMode: 'none',
        levelId: level.id,
        levelName: level.name,
        physicsReady: false,
        inputEnabled: false,
        playerPosition: null,
        playerAngles: null,
        playerVelocity: null,
        forwardHeld: false,
        encounter: null,
        viewmodelBuilt: false,
        townieFigures: 0,
        engineVersion: ENGINE_VERSION,
        engineApiVersion: ENGINE_API_VERSION,
      };
    }

    const { x, y, z } = engine.player.position;
    const { yaw, pitch } = engine.player.angles;
    const vel = engine.player.controller.motion.velocity;
    return {
      runtimeState: engine.runtime.state,
      captureMode: engine.input.source.captureMode,
      levelId: level.id,
      levelName: level.name,
      physicsReady: engine.physics?.ready ?? false,
      inputEnabled: engine.input.enabled,
      playerPosition: { x, y, z },
      playerAngles: { yaw, pitch },
      playerVelocity: { x: vel.x, y: vel.y, z: vel.z },
      forwardHeld: engine.input.isDown(PlayerAction.Forward),
      encounter: encounter?.info() ?? null,
      viewmodelBuilt: viewmodel?.built ?? false,
      townieFigures: townie?.figureCount ?? 0,
      engineVersion: ENGINE_VERSION,
      engineApiVersion: ENGINE_API_VERSION,
    };
  };

  return {
    get engine() {
      return engine;
    },
    enterPlay,
    leavePlay,
    dispose,
    getSnapshot,
  };
}
