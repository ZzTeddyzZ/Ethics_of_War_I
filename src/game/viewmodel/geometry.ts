/**
 * Small geometry helpers for the held weapon. Game-owned: built on Babylon's public mesh API.
 *
 * Convention: parts are built in weapon space, where +z is forward (toward the muzzle), +y is up,
 * and +x is the weapon's right side. Large forms (slide, frame, grip, barrel) are lofted; see
 * `src/game/geometry/loftMesh.ts`. Boxes are kept for very small details only.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';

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

/** Marks a mesh as part of the held-weapon layer, drawn after the world so it cannot clip into it. */
export function markViewmodelLayer(mesh: AbstractMesh, layer: number): void {
  mesh.renderingGroupId = layer;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.alwaysSelectAsActiveMesh = true;
}
