/**
 * Procedural geometry helpers for the held weapon. Game-owned: built on Babylon's public mesh API.
 *
 * Convention: parts are built in weapon space, where +z is forward (toward the muzzle), +y is up,
 * and +x is the weapon's right side. Babylon is left-handed, so a triangle is front-facing when
 * cross(b - a, c - a) points toward the viewer, which is the outward normal for a closed part.
 */
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** A point of a profile in the weapon's side view: z forward, y up. */
export type ProfilePoint = readonly [z: number, y: number];

interface Buffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

function pushVertex(b: Buffers, p: readonly number[], n: readonly number[], uv: readonly number[]): number {
  b.positions.push(p[0], p[1], p[2]);
  b.normals.push(n[0], n[1], n[2]);
  b.uvs.push(uv[0], uv[1]);
  return b.positions.length / 3 - 1;
}

const sub = (a: readonly number[], b: readonly number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: readonly number[], b: readonly number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Adds one triangle, wound so that it faces `normal` (the outward direction of its face). */
function pushTriangle(b: Buffers, a: number, c1: number, c2: number, normal: readonly number[]): void {
  const pa = b.positions.slice(a * 3, a * 3 + 3);
  const pb = b.positions.slice(c1 * 3, c1 * 3 + 3);
  const pc = b.positions.slice(c2 * 3, c2 * 3 + 3);
  const facing = dot(cross(sub(pb, pa), sub(pc, pa)), normal);
  if (facing >= 0) b.indices.push(a, c1, c2);
  else b.indices.push(a, c2, c1);
}

/**
 * Extrudes a convex side profile across the weapon's width, giving a solid with flat faces,
 * sharp edges, and planar UVs. The profile is in (z, y) and is extruded symmetrically in x.
 * `halfWidth` is half the part's width. Convexity is required; non-convex shapes are built from parts.
 */
export function profileSolid(
  name: string,
  scene: Scene,
  profile: readonly ProfilePoint[],
  halfWidth: number,
  material: Material,
  options: { uvScale?: number } = {},
): Mesh {
  if (profile.length < 3) throw new Error(`profileSolid "${name}" needs at least three points`);
  const scale = options.uvScale ?? 1;
  const b: Buffers = { positions: [], normals: [], uvs: [], indices: [] };

  // Centroid, used to decide which way each side edge faces.
  let cz = 0;
  let cy = 0;
  for (const [z, y] of profile) {
    cz += z;
    cy += y;
  }
  cz /= profile.length;
  cy /= profile.length;

  // Two caps, one per side of the weapon.
  for (const sign of [-1, 1]) {
    const normal = [sign, 0, 0];
    const start = b.positions.length / 3;
    for (const [z, y] of profile) pushVertex(b, [sign * halfWidth, y, z], normal, [z * scale, y * scale]);
    for (let i = 1; i < profile.length - 1; i++) {
      pushTriangle(b, start, start + i, start + i + 1, normal);
    }
  }

  // Side faces, one quad per profile edge, each with its own normal so edges stay crisp.
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i];
    const [z1, y1] = profile[(i + 1) % profile.length];
    const ez = z1 - z0;
    const ey = y1 - y0;
    const length = Math.hypot(ez, ey);
    if (length === 0) continue;
    // Outward 2D normal: perpendicular to the edge, pointing away from the centroid.
    let nz = ey / length;
    let ny = -ez / length;
    if ((z0 - cz) * nz + (y0 - cy) * ny < 0) {
      nz = -nz;
      ny = -ny;
    }
    const normal = [0, ny, nz];
    const u0 = 0;
    const u1 = length * scale;
    const quad = [
      [-halfWidth, y0, z0, u0, 0],
      [halfWidth, y0, z0, u0, 2 * halfWidth * scale],
      [halfWidth, y1, z1, u1, 2 * halfWidth * scale],
      [-halfWidth, y1, z1, u1, 0],
    ];
    const v = quad.map(([x, y, z, u, w]) => pushVertex(b, [x, y, z], normal, [u, w]));
    pushTriangle(b, v[0], v[1], v[2], normal);
    pushTriangle(b, v[0], v[2], v[3], normal);
  }

  const data = new VertexData();
  data.positions = b.positions;
  data.normals = b.normals;
  data.uvs = b.uvs;
  data.indices = b.indices;
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.material = material;
  return mesh;
}

/** An axis-aligned box centred on `center`, in weapon space. */
export function boxPart(
  name: string,
  scene: Scene,
  size: readonly [number, number, number],
  center: readonly [number, number, number],
  material: Material,
): Mesh {
  const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
  mesh.position.set(center[0], center[1], center[2]);
  mesh.material = material;
  return mesh;
}

/** A cylinder whose axis runs along weapon z, centred on `center`. */
export function barrelPart(
  name: string,
  scene: Scene,
  radius: number,
  length: number,
  center: readonly [number, number, number],
  material: Material,
  tessellation = 28,
): Mesh {
  const mesh = MeshBuilder.CreateCylinder(name, { diameter: radius * 2, height: length, tessellation }, scene);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(center[0], center[1], center[2]);
  mesh.material = material;
  return mesh;
}

/** A thin rod swept along a 3D path, for trigger guards and similar wire-like parts. */
export function wirePart(
  name: string,
  scene: Scene,
  path: readonly (readonly [number, number, number])[],
  radius: number,
  material: Material,
): Mesh {
  const mesh = MeshBuilder.CreateTube(
    name,
    { path: path.map(([x, y, z]) => new Vector3(x, y, z)), radius, tessellation: 12 },
    scene,
  );
  mesh.material = material;
  return mesh;
}

/** Marks a mesh as part of the held-weapon layer, drawn after the world so it cannot clip into it. */
export function markViewmodelLayer(mesh: AbstractMesh, layer: number): void {
  mesh.renderingGroupId = layer;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.alwaysSelectAsActiveMesh = true;
}
