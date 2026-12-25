/**
 * The procedural Huerfano .45 model, built in weapon space (metres; +z toward the muzzle, +y up, +x right).
 *
 * Proportions: a compact service pistol. Slide 0.19 m long and 0.031 m wide. Barrel protrudes
 * 0.02 m past the slide. Grip 0.13 m tall, raked back about 14 degrees. Overall height 0.1 m.
 * No original reference was available, so these are our own design (docs/weapons/HUERFANO_45.md).
 *
 * Structure: the slide group (slide, barrel, sights, hammer, serrations, ejection port, markings,
 * muzzle flash) moves back on each shot to show slide cycling. The magazine group drops out of the
 * grip during a reload. Frame, grip, and trigger guard are fixed.
 *
 * Built once per encounter and disposed with it. Nothing is loaded from disk.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { loftMesh, latheMesh, tubeMesh } from '../geometry/loftMesh';
import { boxPart, markViewmodelLayer } from './geometry';
import { createSidearmMaterials, type SidearmMaterials } from './materials';

/** Slide centre height, and the slide's half-height and half-width. */
const SLIDE_Y = 0.027;
const SLIDE_HALF_H = 0.0155;
const SLIDE_HALF_W = 0.0168;
const SLIDE_REAR = -0.098;
const SLIDE_FRONT = 0.094;
const BARREL_FRONT = 0.116;
const MUZZLE_Z = BARREL_FRONT + 0.003;

export interface Huerfano45Model {
  /** Root of the weapon, to be parented to the camera. Its origin is the slide axis at the rear of the frame. */
  readonly root: TransformNode;
  /** Slide group: moves rearward on each shot. Position z is the cycling offset. */
  readonly slide: TransformNode;
  /** Magazine group: drops out of the grip on reload. Position y is the drop. */
  readonly magazine: TransformNode;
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
  const slide = new TransformNode('huerfano-45-slide', scene);
  slide.parent = root;
  const magazine = new TransformNode('huerfano-45-magazine', scene);
  magazine.parent = root;
  const parts: Mesh[] = [];
  const add = (mesh: Mesh, parent: TransformNode = root): Mesh => {
    mesh.parent = parent;
    markViewmodelLayer(mesh, layer);
    parts.push(mesh);
    return mesh;
  };

  // Slide: a superellipse loft, slightly narrower toward the muzzle, with rounded machined edges.
  add(
    loftMesh(
      'slide',
      scene,
      {
        path: [
          [0, SLIDE_Y, SLIDE_REAR],
          [0, SLIDE_Y, -0.02],
          [0, SLIDE_Y, 0.05],
          [0, SLIDE_Y, SLIDE_FRONT],
        ],
        sections: [
          { a: SLIDE_HALF_W, b: SLIDE_HALF_H, power: 4.2 },
          { a: SLIDE_HALF_W, b: SLIDE_HALF_H, power: 4.2 },
          { a: 0.0161, b: 0.0152, power: 4.2 },
          { a: 0.0154, b: 0.0148, power: 4.4 },
        ],
        side: [1, 0, 0],
        segments: 40,
        steps: 8,
      },
      materials.steel,
    ),
    slide,
  );

  // Barrel and muzzle: a turned part along the slide axis, then a dark bore disc at the crown.
  const barrel = latheMesh(
    'barrel',
    scene,
    [
      [0.0072, -0.012],
      [0.0072, 0.1],
      [0.0068, 0.114],
      [0.0056, BARREL_FRONT],
    ],
    materials.steelDark,
    32,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, SLIDE_Y, 0);
  add(barrel, slide);
  const bore = latheMesh('bore', scene, [
    [0.0042, BARREL_FRONT + 0.0005],
    [0, BARREL_FRONT + 0.0006],
  ], materials.bore, 24);
  bore.rotation.x = Math.PI / 2;
  bore.position.set(0, SLIDE_Y, 0);
  add(bore, slide);
  // Recessed ring of the front plate around the barrel.
  const bushing = latheMesh('bushing', scene, [
    [0.0112, SLIDE_FRONT - 0.001],
    [0.0112, SLIDE_FRONT + 0.0006],
    [0.0076, SLIDE_FRONT + 0.0006],
  ], materials.steelDark, 32);
  bushing.rotation.x = Math.PI / 2;
  bushing.position.set(0, SLIDE_Y, 0);
  add(bushing, slide);

  // Hammer, at the rear of the slide: a rounded spur.
  add(
    loftMesh(
      'hammer',
      scene,
      {
        path: [
          [0, 0.034, -0.096],
          [0, 0.031, -0.104],
        ],
        sections: [
          { a: 0.0036, b: 0.0055, power: 2.6 },
          { a: 0.0032, b: 0.0048, power: 2.6 },
        ],
        side: [1, 0, 0],
        segments: 16,
        steps: 4,
      },
      materials.steelDark,
    ),
    slide,
  );

  // Sights: a rear notch on a base plate, and a front post with a small brass dot.
  const topY = SLIDE_Y + SLIDE_HALF_H;
  add(boxPart('rear-sight-base', scene, [0.018, 0.0024, 0.015], [0, topY + 0.0012, -0.078], materials.steelDark), slide);
  add(boxPart('rear-sight-left', scene, [0.0028, 0.0078, 0.0095], [-0.0069, topY + 0.0039 + 0.0024, -0.078], materials.steelDark), slide);
  add(boxPart('rear-sight-right', scene, [0.0028, 0.0078, 0.0095], [0.0069, topY + 0.0039 + 0.0024, -0.078], materials.steelDark), slide);
  add(boxPart('front-sight', scene, [0.0054, 0.0086, 0.0072], [0, topY + 0.0043 + 0.0014, 0.078], materials.steelDark), slide);
  add(boxPart('front-sight-dot', scene, [0.0018, 0.0016, 0.0024], [0, topY + 0.0086 + 0.0016, 0.078], materials.brass), slide);

  // Slide machining on both sides: an ejection port (right side only), serrations at the rear, and a groove.
  for (const side of [-1, 1]) {
    const x = side * (SLIDE_HALF_W + 0.0002);
    if (side > 0) {
      add(boxPart('ejection-port', scene, [0.0014, 0.0112, 0.03], [x, SLIDE_Y + 0.0015, 0.034], materials.bore), slide);
    }
    add(boxPart(`groove-${side}`, scene, [0.0014, 0.0013, 0.11], [x, SLIDE_Y + 0.0105, -0.004], materials.bore), slide);
    for (const z of [-0.088, -0.08, -0.072, -0.064]) {
      add(boxPart(`serration-${side}-${z}`, scene, [0.0014, 0.0112, 0.0014], [x, SLIDE_Y, z], materials.bore), slide);
    }
  }

  // Lettering on both sides. The decals sit just off the slide surface, flipped so they read correctly.
  for (const side of [-1, 1]) {
    const plane = MeshBuilder.CreatePlane(`lettering-${side}`, { width: 0.058, height: 0.0109 }, scene);
    plane.material = side > 0 ? materials.markingsRight : materials.markingsLeft;
    plane.position.set(side * (SLIDE_HALF_W + 0.0004), SLIDE_Y + 0.0005, -0.014);
    plane.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    // Left and right decals face opposite ways; only the left one needs the mirror to read correctly.
    plane.scaling.x = side > 0 ? 1 : -1;
    add(plane as unknown as Mesh, slide);
  }

  // Frame: the lower receiver under the slide, with a small gap that shows the rails.
  add(
    loftMesh(
      'frame',
      scene,
      {
        path: [
          [0, -0.001, -0.09],
          [0, -0.001, 0.0],
          [0, -0.001, 0.078],
        ],
        sections: [
          { a: 0.0145, b: 0.0104, power: 4 },
          { a: 0.0145, b: 0.0104, power: 4 },
          { a: 0.0138, b: 0.0096, power: 4 },
        ],
        side: [1, 0, 0],
        segments: 36,
        steps: 6,
      },
      materials.polymer,
    ),
  );
  // Recessed fasteners on the frame sides: small dark dots.
  for (const side of [-1, 1]) {
    for (const z of [0.046, 0.066]) {
      add(boxPart(`fastener-${side}-${z}`, scene, [0.0008, 0.0028, 0.0028], [side * (0.0145 + 0.0003), -0.001, z], materials.bore));
    }
  }

  // Grip: a raked, rounded loft with checkering, sitting under the frame.
  add(
    loftMesh(
      'grip',
      scene,
      {
        path: [
          [0, -0.008, -0.022],
          [0, -0.066, -0.05],
          [0, -0.12, -0.072],
        ],
        sections: [
          { a: 0.0136, b: 0.0175, power: 3.2 },
          { a: 0.0134, b: 0.0172, power: 3.2 },
          { a: 0.0128, b: 0.0168, power: 3.4 },
        ],
        side: [1, 0, 0],
        segments: 32,
        steps: 6,
      },
      materials.polymerGrip,
    ),
  );

  // Trigger guard: a tube around the trigger, from the frame's underside.
  add(
    tubeMesh(
      'trigger-guard',
      scene,
      [
        [0, -0.008, 0.036],
        [0, -0.034, 0.04],
        [0, -0.041, 0.03],
        [0, -0.037, 0.012],
        [0, -0.008, 0.006],
      ],
      0.0025,
      materials.steelDark,
    ),
  );
  add(
    loftMesh(
      'trigger',
      scene,
      {
        path: [
          [0, -0.011, 0.018],
          [0, -0.029, 0.015],
        ],
        sections: [
          { a: 0.0024, b: 0.0042, power: 2.4 },
          { a: 0.0022, b: 0.0036, power: 2.4 },
        ],
        side: [1, 0, 0],
        segments: 14,
        steps: 4,
      },
      materials.steelDark,
    ),
  );

  // Magazine: a loft inside the grip, with a base plate that shows below it. It drops on reload.
  add(
    loftMesh(
      'magazine',
      scene,
      {
        path: [
          [0, -0.035, -0.04],
          [0, -0.084, -0.06],
          [0, -0.128, -0.074],
        ],
        sections: [
          { a: 0.0118, b: 0.0132, power: 3 },
          { a: 0.0118, b: 0.013, power: 3 },
          { a: 0.0118, b: 0.0126, power: 3 },
        ],
        side: [1, 0, 0],
        segments: 24,
        steps: 4,
      },
      materials.steelDark,
    ),
    magazine,
  );
  add(boxPart('base-plate', scene, [0.0262, 0.0045, 0.0356], [0, -0.1272, -0.0755], materials.polymer), magazine);

  // Muzzle flash: additive, unlit, hidden until a shot. Moves with the slide, since the muzzle does.
  const flash = MeshBuilder.CreatePlane('muzzle-flash', { size: 0.12 }, scene);
  flash.material = materials.flash;
  flash.position.set(0, SLIDE_Y, MUZZLE_Z + 0.01);
  flash.parent = slide;
  flash.isVisible = false;
  markViewmodelLayer(flash, layer);
  flash.isPickable = false;

  return {
    root,
    slide,
    magazine,
    flash: flash as unknown as Mesh,
    muzzle: new Vector3(0, SLIDE_Y, MUZZLE_Z),
    dispose() {
      flash.dispose();
      for (const mesh of parts) mesh.dispose(false, false);
      slide.dispose(false, false);
      magazine.dispose(false, false);
      root.dispose(false, false);
      materials.dispose();
    },
  };
}
