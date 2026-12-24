import { describe, expect, it } from 'vitest';
import {
  BrushCollisionWorld,
  DEFAULT_FIRST_PERSON_BINDINGS,
  EngineRuntime,
  EntityManager,
  InputBindings,
  InputSystem,
  ManualFrameDriver,
  PlayerAction,
  PlayerSystem,
  Signal,
  WorldSystem,
  type CaptureMode,
  type InputSink,
  type InputSource,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import { M0_SESSION_LEVEL } from '../../src/game/sessionLevel.ts';

class HeadlessInputSource implements InputSource {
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

  press(code: string): void {
    this.sink?.codeDown(code);
  }

  release(code: string): void {
    this.sink?.codeUp(code);
  }
}

describe('headless M0 world, collision, player, and runtime disposal', () => {
  it('loads the M0 chamber, simulates forward movement, respects barrier collision, and disposes cleanly', async () => {
    const driver = new ManualFrameDriver();
    const source = new HeadlessInputSource();
    const input = new InputSystem(source, new InputBindings(DEFAULT_FIRST_PERSON_BINDINGS));
    const collision = new BrushCollisionWorld();
    const entities = new EntityManager();
    const world = new WorldSystem(collision, entities);
    const player = new PlayerSystem({ input, collision, entities });

    const runtime = new EngineRuntime({
      systems: [input, world, player],
      frameDriver: driver,
    });

    await runtime.initialize();
    world.loadLevel(M0_SESSION_LEVEL);
    const spawn = world.spawn('start');
    player.teleport(spawn.position, spawn.yaw);
    runtime.start({ paused: false });
    input.setEnabled(true);

    const startZ = player.position.z;
    source.press('KeyW');
    for (let i = 0; i < 120; i++) {
      driver.step(1000 / 60);
    }
    source.release('KeyW');
    expect(input.isDown(PlayerAction.Forward)).toBe(false);
    expect(player.position.z).toBeGreaterThan(startZ + 4);
    // Center barrier starts at z = 1.4; player hull stops against it without passing through.
    expect(player.position.z).toBeLessThan(1.45);

    runtime.dispose();
    expect(runtime.state).toBe('disposed');
    player.dispose();
    world.dispose();
  });
});
