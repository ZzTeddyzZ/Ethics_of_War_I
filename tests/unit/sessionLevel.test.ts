import { describe, expect, it } from 'vitest';
import {
  ENGINE_API_VERSION,
  ENGINE_VERSION,
  buildLevel,
  validateLevel,
} from '../../vendor/ethics-i-engine/engine/index.ts';
import { M0_SESSION_LEVEL } from '../../src/game/sessionLevel.ts';

describe('M0 session level and engine baseline', () => {
  it('pins against the expected Ethics I Engine public API baseline', () => {
    expect(ENGINE_VERSION).toBe('0.2.0');
    expect(ENGINE_API_VERSION).toBe(2);
  });

  it('passes engine LevelDefinition validation with zero errors', () => {
    expect(validateLevel(M0_SESSION_LEVEL)).toEqual([]);
  });

  it('builds solids and exposes the start spawn point', () => {
    const built = buildLevel(M0_SESSION_LEVEL);
    expect(built.definition.id).toBe('m0-integration-chamber');
    expect(built.solids.length).toBe(12);
    // One prop: the First Contact objective pad (a trigger). See firstContactObjective.test.ts.
    expect(built.props).toHaveLength(1);
    expect(built.definition.spawns[0]?.id).toBe('start');
  });
});
