import { describe, expect, it } from 'vitest';
import { latheProfile, loftData, orientTriangles, type LoftData } from '../../src/game/geometry/loftData';

const tube = (): LoftData =>
  loftData({
    path: [
      [0, 0, 0],
      [0, 0, 0.5],
      [0, 0, 1],
    ],
    sections: [
      { a: 0.2, b: 0.1 },
      { a: 0.2, b: 0.1 },
      { a: 0.2, b: 0.1 },
    ],
    side: [1, 0, 0],
    segments: 16,
    steps: 2,
  });

/** Signed volume of a closed mesh. Positive means the triangles face outward. */
function signedVolume(d: LoftData): number {
  let v = 0;
  for (let t = 0; t < d.indices.length; t += 3) {
    const p = (i: number) => [d.positions[i * 3], d.positions[i * 3 + 1], d.positions[i * 3 + 2]];
    const [a, b, c] = [p(d.indices[t]), p(d.indices[t + 1]), p(d.indices[t + 2])];
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}

describe('loftData', () => {
  it('produces a closed solid with outward-facing triangles', () => {
    const d = tube();
    expect(signedVolume(d)).toBeGreaterThan(0);
  });

  it('keeps every index in range and every triangle non-degenerate', () => {
    const d = tube();
    const count = d.positions.length / 3;
    expect(d.indices.length % 3).toBe(0);
    for (const i of d.indices) expect(i).toBeLessThan(count);
    for (let t = 0; t < d.indices.length; t += 3) {
      const a = d.indices[t];
      const b = d.indices[t + 1];
      const c = d.indices[t + 2];
      expect(new Set([a, b, c]).size).toBe(3);
    }
  });

  it('emits unit normals for every vertex', () => {
    const d = tube();
    for (let i = 0; i < d.normals.length; i += 3) {
      const l = Math.hypot(d.normals[i], d.normals[i + 1], d.normals[i + 2]);
      expect(l).toBeCloseTo(1, 4);
    }
  });

  it('keeps the section within its declared bounds', () => {
    const d = tube();
    for (let i = 0; i < d.positions.length; i += 3) {
      expect(Math.abs(d.positions[i])).toBeLessThanOrEqual(0.2 + 1e-9);
      expect(Math.abs(d.positions[i + 1])).toBeLessThanOrEqual(0.1 + 1e-9);
    }
  });

  it('is deterministic for identical input', () => {
    expect(tube()).toEqual(tube());
  });

  it('rejects malformed input instead of emitting bad geometry', () => {
    const base = { path: [[0, 0, 0], [0, 0, 1]] as [number, number, number][], sections: [{ a: 1, b: 1 }, { a: 1, b: 1 }], side: [1, 0, 0] as [number, number, number] };
    expect(() => loftData({ ...base, path: [[0, 0, 0]] })).toThrow(/two path points/);
    expect(() => loftData({ ...base, sections: [{ a: 1, b: 1 }] })).toThrow(/one section per/);
    expect(() => loftData({ ...base, sections: [{ a: 0, b: 1 }, { a: 1, b: 1 }] })).toThrow(/positive/);
    expect(() => loftData({ ...base, segments: 3 })).toThrow(/six segments/);
  });

  it('orientTriangles flips a face that points inward', () => {
    const positions = [0, 0, 0, 1, 0, 0, 0, 1, 0];
    const normals = [0, 0, -1, 0, 0, -1, 0, 0, -1];
    const indices = [0, 1, 2];
    orientTriangles(positions, normals, indices);
    expect(indices).toEqual([0, 2, 1]);
  });
});

describe('latheProfile', () => {
  it('builds a closed-ish turned body with outward normals', () => {
    const d = latheProfile([
      [0.5, 0],
      [0.5, 1],
    ], 12);
    expect(d.positions.length / 3).toBe(24);
    expect(signedVolume(d)).toBeGreaterThan(0);
  });

  it('rejects a profile with fewer than two points', () => {
    expect(() => latheProfile([[1, 0]])).toThrow(/two profile points/);
  });
});
