/**
 * The procedural Huerfano .45 model, built in weapon space (metres; +z toward the muzzle, +y up, +x right).
 *
 * Proportions are a compact, slightly heavy service pistol: a 0.19 m slide, a 0.146 m barrel
 * that protrudes 0.02 m past the slide, a 0.024 m-wide polymer grip at a rearward rake, and a
 * 0.129 m overall height. No original reference was available, so these numbers are our own design
 * (see docs/weapons/HUERFANO_45.md, "Established vs. new").
 *
 * The model is built once per encounter and disposed with it. Nothing is loaded from disk.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { barrelPart, boxPart, markViewmodelLayer, profileSolid, wirePart, type ProfilePoint } from './geometry';
import { createSidearmMaterials, type SidearmMaterials } from './materials';

/** Half-width of the slide, the widest part of the weapon. */
const SLIDE_HALF = 0.0165;
const FRAME_HALF = 0.0145;
const GRIP_HALF = 0.0135;

/** Slide: a chamfered rectangle in side profile, from rear (z -0.098) to front (z 0.094). */
const SLIDE_PROFILE: readonly ProfilePoint[] = [
  [-0.098, 0.014],
  [-0.098, 0.034],
  [-0.082, 0.04],
  [0.086, 0.04],
  [0.094, 0.034],
  [0.094, 0.014],
  [0.086, 0.01],
  [-0.09, 0.01],
];

/** Frame (lower receiver), tucked under the slide. */
const FRAME_PROFILE: readonly ProfilePoint[] = [
  [-0.09, 0.01],
  [0.086, 0.01],
  [0.08, -0.004],
  [0.05, -0.012],
  [-0.09, -0.012],
];

/** Grip: a parallelogram that rakes backward, so the heel sits behind the frame. */
const GRIP_PROFILE: readonly ProfilePoint[] = [
  [-0.09, -0.004],
  [0.03, -0.004],
  [-0.035, -0.128],
  [-0.1, -0.128],
];

const BARREL_RADIUS = 0.0072;
const BARREL_Y = 0.026;
const BARREL_FRONT = 0.116;
const MUZZLE_Z = BARREL_FRONT + 0.004;

export interface Huerfano45Model {
  /** Root of the weapon, to be parented to the camera. Its origin is the slide axis at the rear of the frame. */
  readonly root: TransformNode;
  /** Muzzle flash billboard, hidden until a shot. */
  readonly flash: Mesh;
  /** Weapon-space point where the flash originates, for the caller's reference. */
  readonly muzzle: Vector3;
  dispose(): void;
}

/** Builds the sidearm. `layer` is the rendering group the weapon draws in (after the world, depth-cleared). */
export function buildHuerfano45Model(scene: Scene, layer: number): Huerfano45Model {
  const materials: SidearmMaterials = createSidearmMaterials(scene);
  const root = new TransformNode('huerfano-45', scene);
  const parts: Mesh[] = [];
  const add = (mesh: Mesh): Mesh => {
    mesh.parent = root;
    markViewmodelLayer(mesh, layer);
    parts.push(mesh);
    return mesh;
  };

  // Main bodies.
  add(profileSolid('slide', scene, SLIDE_PROFILE, SLIDE_HALF, materials.steel));
  add(profileSolid('frame', scene, FRAME_PROFILE, FRAME_HALF, materials.polymer));
  add(profileSolid('grip', scene, GRIP_PROFILE, GRIP_HALF, materials.polymerGrip, { uvScale: 1 }));
  add(barrelPart('barrel', scene, BARREL_RADIUS, 0.146, [0, BARREL_Y, 0.043], materials.steelDark));
  add(barrelPart('muzzle-bore', scene, 0.0052, 0.002, [0, BARREL_Y, BARREL_FRONT + 0.001], materials.bore));

  // Trigger guard, trigger, and the hammer at the rear of the slide.
  add(
    wirePart(
      'trigger-guard',
      scene,
      [
        [0, -0.011, 0.034],
        [0, -0.036, 0.038],
        [0, -0.04, 0.024],
        [0, -0.036, 0.004],
        [0, -0.011, 0],
      ],
      0.0026,
      materials.steelDark,
    ),
  );
  add(boxPart('trigger', scene, [0.0045, 0.012, 0.007], [0, -0.022, 0.016], materials.steelDark));
  add(boxPart('hammer', scene, [0.0075, 0.009, 0.007], [0, 0.03, -0.099], materials.steelDark));

  // Sights: a rear notch on a base plate, and a front post with a small brass dot.
  add(boxPart('rear-sight-base', scene, [0.016, 0.0025, 0.012], [0, 0.0412, -0.078], materials.steelDark));
  add(boxPart('rear-sight-left', scene, [0.003, 0.0075, 0.009], [-0.0065, 0.0448, -0.078], materials.steelDark));
  add(boxPart('rear-sight-right', scene, [0.003, 0.0075, 0.009], [0.0065, 0.0448, -0.078], materials.steelDark));
  add(boxPart('front-sight', scene, [0.0055, 0.0085, 0.0075], [0, 0.0445, 0.078], materials.steelDark));
  add(boxPart('front-sight-dot', scene, [0.0016, 0.0018, 0.0022], [0, 0.0493, 0.078], materials.brass));

  // Machining: an ejection port, serrations on the slide rear, and a fine groove along the slide side.
  for (const side of [-1, 1]) {
    const x = side * (SLIDE_HALF + 0.0003);
    add(boxPart(`ejection-port-${side}`, scene, [0.0012, 0.0115, 0.03], [x, 0.0255, 0.03], materials.bore));
    add(boxPart(`groove-${side}`, scene, [0.0012, 0.0016, 0.1], [x, 0.0375, -0.003], materials.bore));
    for (const z of [-0.086, -0.078, -0.07, -0.062]) {
      add(boxPart(`serration-${side}-${z}`, scene, [0.0012, 0.012, 0.0018], [x, 0.026, z], materials.bore));
    }
    // Recessed fasteners on the frame, shown as small dark dots.
    add(boxPart(`fastener-${side}`, scene, [0.0008, 0.003, 0.003], [side * (FRAME_HALF + 0.0004), -0.001, 0.05], materials.bore));
  }

  // Slide lettering on both sides. Flipped horizontally so it reads correctly from either side.
  for (const side of [-1, 1]) {
    const plane = MeshBuilder.CreatePlane(`lettering-${side}`, { width: 0.062, height: 0.0155 }, scene);
    plane.material = materials.markings;
    plane.position.set(side * (SLIDE_HALF + 0.0004), 0.026, -0.03);
    plane.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    plane.scaling.x = -1;
    materials.markings.backFaceCulling = false;
    add(plane as unknown as Mesh);
  }

  // Muzzle flash: additive, unlit, hidden until a shot.
  const flash = MeshBuilder.CreatePlane('muzzle-flash', { size: 0.12 }, scene);
  flash.material = materials.flash;
  flash.position.set(0, BARREL_Y, MUZZLE_Z + 0.01);
  flash.parent = root;
  flash.isVisible = false;
  markViewmodelLayer(flash, layer);
  flash.isPickable = false;

  return {
    root,
    flash: flash as unknown as Mesh,
    muzzle: new Vector3(0, BARREL_Y, MUZZLE_Z),
    dispose() {
      flash.dispose();
      for (const mesh of parts) mesh.dispose(false, false);
      root.dispose(false, false);
      materials.dispose();
    },
  };
}
