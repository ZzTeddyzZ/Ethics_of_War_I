/**
 * Babylon meshes for the pure loft and lathe data in `loftData.ts`. Game-owned; shared by the
 * weapon model and the Townie. Every mesh created here must be disposed by its owner.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { latheProfile, loftData, type LoftData, type LoftInput, type V3 } from './loftData';

/** Converts pure geometry to a Babylon mesh. Normals and UVs come from the data, not from Babylon. */
export function meshFromData(name: string, scene: Scene, data: LoftData, material: Material): Mesh {
  const mesh = new Mesh(name, scene);
  const vertexData = new VertexData();
  vertexData.positions = data.positions;
  vertexData.normals = data.normals;
  vertexData.uvs = data.uvs;
  vertexData.indices = data.indices;
  vertexData.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  return mesh;
}

/** A solid swept along a smooth path, such as a slide, a grip, or a limb. */
export function loftMesh(name: string, scene: Scene, input: LoftInput, material: Material): Mesh {
  return meshFromData(name, scene, loftData(input), material);
}

/** A turned part, such as a barrel or a bushing. Profile is (radius, height) pairs along its axis (+y). */
export function latheMesh(
  name: string,
  scene: Scene,
  profile: readonly (readonly [number, number])[],
  material: Material,
  segments?: number,
): Mesh {
  return meshFromData(name, scene, latheProfile(profile, segments), material);
}

/**
 * A tube of constant radius along a polyline, for wire parts such as a trigger guard or a limb.
 * Built as a loft whose section is a small circle-ish superellipse.
 */
export function tubeMesh(name: string, scene: Scene, path: readonly V3[], radius: number, material: Material, segments = 12): Mesh {
  return loftMesh(
    name,
    scene,
    {
      path,
      sections: path.map(() => ({ a: radius, b: radius, power: 2 })),
      side: [1, 0, 0],
      segments: Math.max(8, segments),
      steps: 4,
    },
    material,
  );
}
