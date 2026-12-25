/**
 * Pure geometry for lofted solids: a superellipse cross-section swept along a smooth centre path.
 * No Babylon imports, so the maths is unit-tested directly. `loftMesh.ts` turns this into a mesh.
 *
 * Conventions match the rest of the game's geometry: the output is wound so that a triangle's
 * geometric normal, cross(b - a, c - a), points the same way as its outward vertex normal.
 */

export type V3 = readonly [number, number, number];

/** Half-sizes of the cross-section at one path point: `a` along the side axis, `b` along the up axis. */
export interface LoftSection {
  readonly a: number;
  readonly b: number;
  /** Superellipse exponent. 2 is an ellipse; 4 to 6 gives the squarer, machined look. Default 3. */
  readonly power?: number;
}

export interface LoftInput {
  /** Centre line, at least two points. Sections are interpolated smoothly between them. */
  readonly path: readonly V3[];
  /** One section per path point. */
  readonly sections: readonly LoftSection[];
  /** Reference direction for the section's side axis. Projected onto the plane across the path. */
  readonly side: V3;
  /** Vertices around each ring. Default 32. */
  readonly segments?: number;
  /** Interpolated rings per path segment. Default 6. */
  readonly steps?: number;
  /** Close the two ends with flat caps. Default true. */
  readonly caps?: boolean;
}

export interface LoftData {
  readonly positions: number[];
  readonly normals: number[];
  readonly uvs: number[];
  readonly indices: number[];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export function normalize(a: V3): V3 {
  const l = len(a);
  return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l);
}

/** Catmull-Rom through p1..p2, using p0 and p3 for tangents. */
function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function catmullV(p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 {
  return [catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t), catmull(p0[2], p1[2], p2[2], p3[2], t)];
}

/** Superellipse point at angle `theta`: |x/a|^n + |y/b|^n = 1. */
function superellipse(theta: number, a: number, b: number, n: number): [number, number] {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const e = 2 / n;
  return [a * Math.sign(c) * Math.abs(c) ** e, b * Math.sign(s) * Math.abs(s) ** e];
}

/** Resamples path and sections into rings, each with a centre, a frame, and section sizes. */
function resample(input: LoftInput, steps: number) {
  const { path, sections } = input;
  const count = path.length;
  const rings: { centre: V3; tangent: V3; a: number; b: number; power: number }[] = [];
  for (let i = 0; i < count - 1; i++) {
    const p0 = path[Math.max(0, i - 1)];
    const p1 = path[i];
    const p2 = path[i + 1];
    const p3 = path[Math.min(count - 1, i + 2)];
    const s0 = sections[Math.max(0, i - 1)];
    const s1 = sections[i];
    const s2 = sections[i + 1];
    const s3 = sections[Math.min(count - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const centre = catmullV(p0, p1, p2, p3, t);
      const a = catmull(s0.a, s1.a, s2.a, s3.a, t);
      const b = catmull(s0.b, s1.b, s2.b, s3.b, t);
      const power = s1.power ?? s2.power ?? 3;
      rings.push({ centre, tangent: [0, 0, 0], a, b, power });
    }
  }
  const last = sections[count - 1];
  rings.push({ centre: path[count - 1], tangent: [0, 0, 0], a: last.a, b: last.b, power: last.power ?? 3 });
  // Tangents from neighbouring centres, so the frame follows the curve.
  rings.forEach((ring, i) => {
    const prev = rings[Math.max(0, i - 1)].centre;
    const next = rings[Math.min(rings.length - 1, i + 1)].centre;
    ring.tangent = normalize(sub(next, prev));
  });
  return rings;
}

/** Builds a closed, smooth lofted solid. Throws on invalid input rather than producing bad geometry. */
export function loftData(input: LoftInput): LoftData {
  const segments = input.segments ?? 32;
  const steps = input.steps ?? 6;
  if (input.path.length < 2) throw new Error('loft needs at least two path points');
  if (input.sections.length !== input.path.length) throw new Error('loft needs one section per path point');
  if (segments < 6) throw new Error('loft needs at least six segments around');
  for (const s of input.sections) {
    if (!(s.a > 0 && s.b > 0)) throw new Error('loft section sizes must be positive');
  }

  const rings = resample(input, steps);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Frames: `a` is the side axis made perpendicular to the tangent; `b` is tangent x a.
  const ringVertices: V3[][] = [];
  rings.forEach((ring) => {
    const sideGuess = normalize(input.side);
    let a = sub(sideGuess, scale(ring.tangent, dot(sideGuess, ring.tangent)));
    a = normalize(a);
    if (len(a) < 1e-9) a = normalize(cross(ring.tangent, [0, 1, 0]));
    const b = normalize(cross(ring.tangent, a));
    const verts: V3[] = [];
    for (let j = 0; j < segments; j++) {
      const theta = (j / segments) * Math.PI * 2;
      const [x, y] = superellipse(theta, ring.a, ring.b, ring.power);
      verts.push(add(ring.centre, add(scale(a, x), scale(b, y))));
    }
    ringVertices.push(verts);
  });

  // Per-vertex normals from the surface's own tangents, oriented outward from the centre line.
  const ringCount = ringVertices.length;
  for (let i = 0; i < ringCount; i++) {
    for (let j = 0; j < segments; j++) {
      const around = sub(ringVertices[i][(j + 1) % segments], ringVertices[i][(j - 1 + segments) % segments]);
      const along = sub(ringVertices[Math.min(ringCount - 1, i + 1)][j], ringVertices[Math.max(0, i - 1)][j]);
      let n = normalize(cross(around, along));
      const v = ringVertices[i][j];
      if (dot(n, sub(v, rings[i].centre)) < 0) n = scale(n, -1);
      positions.push(v[0], v[1], v[2]);
      normals.push(n[0], n[1], n[2]);
      uvs.push(j / segments, i / Math.max(1, ringCount - 1));
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const j1 = (j + 1) % segments;
      const a0 = i * segments + j;
      const a1 = i * segments + j1;
      const b0 = (i + 1) * segments + j;
      const b1 = (i + 1) * segments + j1;
      indices.push(a0, a1, b1, a0, b1, b0);
    }
  }

  if (input.caps !== false) {
    for (const end of [0, ringCount - 1]) {
      const outward = end === 0 ? scale(rings[0].tangent, -1) : rings[ringCount - 1].tangent;
      const centreIndex = positions.length / 3;
      const c = rings[end].centre;
      positions.push(c[0], c[1], c[2]);
      normals.push(outward[0], outward[1], outward[2]);
      uvs.push(0.5, 0.5);
      const rim = positions.length / 3;
      for (let j = 0; j < segments; j++) {
        const v = ringVertices[end][j];
        positions.push(v[0], v[1], v[2]);
        normals.push(outward[0], outward[1], outward[2]);
        uvs.push(0.5 + 0.5 * Math.cos((j / segments) * Math.PI * 2), 0.5 + 0.5 * Math.sin((j / segments) * Math.PI * 2));
      }
      for (let j = 0; j < segments; j++) {
        const p0 = rim + j;
        const p1 = rim + ((j + 1) % segments);
        indices.push(centreIndex, p0, p1);
      }
    }
  }

  orientTriangles(positions, normals, indices);
  return { positions, normals, uvs, indices };
}

/** Flips any triangle whose geometric normal points against its vertex normals. */
export function orientTriangles(positions: readonly number[], normals: readonly number[], indices: number[]): void {
  for (let t = 0; t < indices.length; t += 3) {
    const [i0, i1, i2] = [indices[t], indices[t + 1], indices[t + 2]];
    const a: V3 = [positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]];
    const b: V3 = [positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]];
    const c: V3 = [positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]];
    const geometric = cross(sub(b, a), sub(c, a));
    const vertexNormal: V3 = [
      normals[i0 * 3] + normals[i1 * 3] + normals[i2 * 3],
      normals[i0 * 3 + 1] + normals[i1 * 3 + 1] + normals[i2 * 3 + 1],
      normals[i0 * 3 + 2] + normals[i1 * 3 + 2] + normals[i2 * 3 + 2],
    ];
    if (dot(geometric, vertexNormal) < 0) {
      indices[t + 1] = i2;
      indices[t + 2] = i1;
    }
  }
}

/** Standard lathe profile for turned parts: a list of (radius, height) points along the axis. */
export function latheProfile(points: readonly (readonly [radius: number, height: number])[], segments = 28): LoftData {
  if (points.length < 2) throw new Error('lathe needs at least two profile points');
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const [r, h] = points[i];
    const [r0, h0] = points[Math.max(0, i - 1)];
    const [r1, h1] = points[Math.min(count - 1, i + 1)];
    // Profile tangent in (radius, height); its normal points outward and away from the axis.
    let nr = h1 - h0;
    let nh = -(r1 - r0);
    const l = Math.hypot(nr, nh) || 1;
    nr /= l;
    nh /= l;
    for (let j = 0; j < segments; j++) {
      const theta = (j / segments) * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      positions.push(r * c, h, r * s);
      normals.push(nr * c, nh, nr * s);
      uvs.push(j / segments, i / (count - 1));
    }
  }
  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const j1 = (j + 1) % segments;
      const a0 = i * segments + j;
      const a1 = i * segments + j1;
      const b0 = (i + 1) * segments + j;
      const b1 = (i + 1) * segments + j1;
      indices.push(a0, b1, a1, a0, b0, b1);
    }
  }
  orientTriangles(positions, normals, indices);
  return { positions, normals, uvs, indices };
}
