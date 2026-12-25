/**
 * The Hollowed Townie's figure: separate body parts on a joint hierarchy, in metres, feet at y = 0,
 * facing +z. Built from lofted solids (see src/game/geometry/loftMesh.ts) and generated textures.
 *
 * Clothing: a worn canvas work jacket, a grey shirt collar, denim trousers, and leather boots.
 * Deterioration is kept to surface detail: greyed skin, sunken cheeks and eyes drawn on the face,
 * a dirtied jacket. No extra limbs and no monstrous anatomy. Everything is generated from code with
 * a fixed seed, so the figure is identical in the browser and the packaged app.
 *
 * The rig is a set of TransformNodes. `townieJoints` (townieMotion.ts) drives them.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { latheMesh, loftMesh } from '../geometry/loftMesh';
import { seededRandom } from '../random';
import type { Joints } from './townieMotion';

const SEED = 1930;
const HIP_X = 0.105;
const SHOULDER_X = 0.2;
const SHOULDER_Y = 0.5;
const THIGH = 0.42;
const SHIN = 0.4;
const UPPER_ARM = 0.3;
const FOREARM = 0.27;
const NECK_Y = 0.6;

/** The rig: joint nodes the pose drives. Limb angles are negated when applied (see `applyJoints`). */
export interface TownieRig {
  /** Yaw and position, set from the entity each frame. */
  readonly root: TransformNode;
  /** Forward fall on death, kept separate from yaw so the fall is always toward the facing. */
  readonly tilt: TransformNode;
  readonly pelvis: TransformNode;
  readonly torso: TransformNode;
  readonly head: TransformNode;
  readonly shoulderL: TransformNode;
  readonly elbowL: TransformNode;
  readonly shoulderR: TransformNode;
  readonly elbowR: TransformNode;
  readonly hipL: TransformNode;
  readonly kneeL: TransformNode;
  readonly hipR: TransformNode;
  readonly kneeR: TransformNode;
}

export interface TownieFigure {
  readonly rig: TownieRig;
  /** Every mesh and node the figure owns. Disposal releases all of it. */
  dispose(): void;
}

interface Materials {
  readonly jacket: PBRMaterial;
  readonly shirt: PBRMaterial;
  readonly trousers: PBRMaterial;
  readonly boots: PBRMaterial;
  readonly skin: PBRMaterial;
  readonly hair: PBRMaterial;
  readonly face: PBRMaterial;
  readonly belt: PBRMaterial;
  readonly dispose: () => void;
}

/** Canvas context from a Babylon dynamic texture (Babylon's type is narrower than the DOM's). */
const ctx2d = (t: DynamicTexture): CanvasRenderingContext2D => t.getContext() as unknown as CanvasRenderingContext2D;

/** Fabric-like noise with worn, darker patches. `base` and `wear` are CSS colours. */
function fabric(name: string, scene: Scene, base: string, wear: string, seed: number): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture(name, { width: size, height: size }, scene, false);
  const c = ctx2d(tex);
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  const r = seededRandom(seed);
  c.fillStyle = wear;
  for (let i = 0; i < 26; i++) {
    c.globalAlpha = 0.08 + 0.14 * r();
    c.beginPath();
    c.ellipse(r() * size, r() * size, 6 + 26 * r(), 4 + 16 * r(), r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 0.09;
  for (let y = 0; y < size; y += 3) {
    c.fillStyle = r() > 0.5 ? '#000' : '#fff';
    c.fillRect(0, y, size, 1);
  }
  c.globalAlpha = 1;
  tex.update();
  return tex;
}

/** The face: pale, greyed skin, with sunken eye sockets, hollow cheeks, and a slack mouth. Alpha-tested over the head. */
function faceTexture(scene: Scene): DynamicTexture {
  const w = 256;
  const h = 320;
  const tex = new DynamicTexture('townie-face', { width: w, height: h }, scene, false, DynamicTexture.TRILINEAR_SAMPLINGMODE);
  const c = ctx2d(tex);
  c.clearRect(0, 0, w, h);
  // Eye sockets: deep shadows, with dull, pale eyes set back in them.
  for (const x of [88, 168]) {
    c.fillStyle = 'rgba(28,26,30,0.85)';
    c.beginPath();
    c.ellipse(x, 140, 30, 20, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(190,190,176,0.9)';
    c.beginPath();
    c.ellipse(x, 141, 14, 9, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(15,15,18,1)';
    c.beginPath();
    c.arc(x + (x < 128 ? 2 : -2), 141, 5, 0, Math.PI * 2);
    c.fill();
  }
  // Hollow cheeks and temples.
  const cheek = c.createRadialGradient(128, 215, 10, 128, 215, 110);
  cheek.addColorStop(0, 'rgba(40,36,38,0.0)');
  cheek.addColorStop(1, 'rgba(40,36,38,0.45)');
  c.fillStyle = cheek;
  c.fillRect(0, 0, w, h);
  // Slack mouth, slightly open.
  c.fillStyle = 'rgba(40,20,22,0.9)';
  c.beginPath();
  c.ellipse(128, 262, 26, 6, 0, 0, Math.PI * 2);
  c.fill();
  // Faint discolouration and a cracked lip line.
  c.strokeStyle = 'rgba(70,58,60,0.55)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(100, 248);
  c.lineTo(112, 252);
  c.moveTo(146, 252);
  c.lineTo(158, 248);
  c.stroke();
  // Brow ridges, a little heavier than they should be.
  c.fillStyle = 'rgba(70,64,66,0.35)';
  c.fillRect(70, 118, 46, 8);
  c.fillRect(144, 118, 46, 8);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

function createMaterials(scene: Scene): Materials {
  const jacketTex = fabric('townie-jacket', scene, '#5d4b36', '#2b2116', SEED + 1);
  const shirtTex = fabric('townie-shirt', scene, '#8b8982', '#4f4d49', SEED + 2);
  const trouserTex = fabric('townie-trousers', scene, '#3c4048', '#1b1d22', SEED + 3);
  const faceTex = faceTexture(scene);

  const mat = (name: string, color: Color3, roughness: number, metallic = 0): PBRMaterial => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = color;
    m.roughness = roughness;
    m.metallic = metallic;
    return m;
  };
  const jacket = mat('townie-jacket-mat', new Color3(1, 1, 1), 0.92);
  jacket.albedoTexture = jacketTex;
  const shirt = mat('townie-shirt-mat', new Color3(1, 1, 1), 0.9);
  shirt.albedoTexture = shirtTex;
  const trousers = mat('townie-trousers-mat', new Color3(1, 1, 1), 0.88);
  trousers.albedoTexture = trouserTex;
  const boots = mat('townie-boots-mat', new Color3(0.13, 0.09, 0.06), 0.55);
  const skin = mat('townie-skin-mat', new Color3(0.5, 0.47, 0.43), 0.7);
  const hair = mat('townie-hair-mat', new Color3(0.2, 0.16, 0.13), 0.85);
  const belt = mat('townie-belt-mat', new Color3(0.1, 0.08, 0.06), 0.6);
  const face = mat('townie-face-mat', new Color3(1, 1, 1), 0.72);
  face.albedoTexture = faceTex;
  face.useAlphaFromAlbedoTexture = true;
  face.backFaceCulling = false;

  return {
    jacket,
    shirt,
    trousers,
    boots,
    skin,
    hair,
    face,
    belt,
    dispose() {
      for (const m of [jacket, shirt, trousers, boots, skin, hair, face, belt]) m.dispose();
      for (const t of [jacketTex, shirtTex, trouserTex, faceTex]) t.dispose();
    },
  };
}

/** Builds the figure at the scene origin. The caller positions `rig.root` each frame. */
export function buildTownieFigure(scene: Scene): TownieFigure {
  const m = createMaterials(scene);
  const created: Mesh[] = [];
  const nodes: TransformNode[] = [];
  const node = (name: string, parent: TransformNode, x: number, y: number, z = 0): TransformNode => {
    const n = new TransformNode(name, scene);
    n.parent = parent;
    n.position.set(x, y, z);
    nodes.push(n);
    return n;
  };
  const part = (mesh: Mesh, parent: TransformNode): void => {
    mesh.parent = parent;
    created.push(mesh);
  };

  const root = new TransformNode('townie', scene);
  nodes.push(root);
  const tilt = node('tilt', root, 0, 0);
  const pelvis = node('pelvis', tilt, 0, 0.92);
  const torso = node('torso', pelvis, 0, 0);
  const neck = node('neck', torso, 0, NECK_Y);
  const head = node('head', neck, 0, 0.02);

  // Legs: hip, thigh, knee, shin, ankle, boot.
  const legs = (side: -1 | 1) => {
    const tag = side < 0 ? 'L' : 'R';
    const hip = node(`hip${tag}`, pelvis, side * HIP_X, -0.03);
    part(
      loftMesh(
        `thigh${tag}`,
        scene,
        {
          path: [
            [0, -0.02, 0],
            [0, -THIGH * 0.5, 0.005],
            [0, -THIGH, 0],
          ],
          sections: [
            { a: 0.09, b: 0.095, power: 2.6 },
            { a: 0.085, b: 0.09, power: 2.6 },
            { a: 0.07, b: 0.075, power: 2.6 },
          ],
          side: [1, 0, 0],
          segments: 24,
          steps: 4,
        },
        m.trousers,
      ),
      hip,
    );
    const knee = node(`knee${tag}`, hip, 0, -THIGH);
    part(
      loftMesh(
        `shin${tag}`,
        scene,
        {
          path: [
            [0, -0.01, 0],
            [0, -SHIN * 0.5, 0],
            [0, -SHIN, 0],
          ],
          sections: [
            { a: 0.07, b: 0.072, power: 2.6 },
            { a: 0.06, b: 0.06, power: 2.6 },
            { a: 0.05, b: 0.05, power: 2.6 },
          ],
          side: [1, 0, 0],
          segments: 24,
          steps: 4,
        },
        m.trousers,
      ),
      knee,
    );
    const ankle = node(`ankle${tag}`, knee, 0, -SHIN);
    part(
      loftMesh(
        `boot${tag}`,
        scene,
        {
          path: [
            [0, -0.035, -0.05],
            [0, -0.045, 0.02],
            [0, -0.05, 0.13],
          ],
          sections: [
            { a: 0.05, b: 0.065, power: 2.4 },
            { a: 0.05, b: 0.062, power: 2.4 },
            { a: 0.045, b: 0.04, power: 2.4 },
          ],
          side: [1, 0, 0],
          segments: 24,
          steps: 4,
        },
        m.boots,
      ),
      ankle,
    );
  };
  legs(-1);
  legs(1);

  // Torso: a worn canvas jacket over a grey shirt, with a belt and a stained front.
  part(
    loftMesh(
      'jacket',
      scene,
      {
        path: [
          [0, 0.0, 0],
          [0, 0.3, 0.005],
          [0, 0.58, 0],
        ],
        sections: [
          { a: 0.15, b: 0.1, power: 2.9 },
          { a: 0.19, b: 0.13, power: 2.9 },
          { a: 0.17, b: 0.115, power: 2.9 },
        ],
        side: [1, 0, 0],
        segments: 36,
        steps: 6,
      },
      m.jacket,
    ),
    torso,
  );
  part(
    loftMesh(
      'shirt',
      scene,
      {
        path: [
          [0, 0.46, 0.01],
          [0, 0.56, 0.02],
        ],
        sections: [
          { a: 0.11, b: 0.07, power: 2.6 },
          { a: 0.1, b: 0.065, power: 2.6 },
        ],
        side: [1, 0, 0],
        segments: 24,
        steps: 2,
      },
      m.shirt,
    ),
    torso,
  );
  part(
    loftMesh(
      'belt',
      scene,
      {
        path: [
          [0, 0.02, 0],
          [0, 0.05, 0],
        ],
        sections: [
          { a: 0.178, b: 0.118, power: 2.6 },
          { a: 0.178, b: 0.118, power: 2.6 },
        ],
        side: [1, 0, 0],
        segments: 36,
        steps: 2,
      },
      m.belt,
    ),
    torso,
  );

  // Neck and head. The face is a decal on the front of the head.
  part(latheMesh('neck-skin', scene, [[0.052, 0.0], [0.05, 0.06]], m.skin, 18), neck);
  part(
    loftMesh(
      'head',
      scene,
      {
        path: [
          [0, 0.04, 0],
          [0, 0.14, 0.004],
          [0, 0.24, 0],
        ],
        sections: [
          { a: 0.06, b: 0.078, power: 2.0 },
          { a: 0.072, b: 0.092, power: 2.0 },
          { a: 0.062, b: 0.08, power: 2.2 },
        ],
        side: [1, 0, 0],
        segments: 28,
        steps: 4,
      },
      m.skin,
    ),
    head,
  );
  part(
    loftMesh(
      'hair',
      scene,
      {
        path: [
          [0, 0.15, -0.005],
          [0, 0.25, -0.01],
          [0, 0.3, -0.02],
        ],
        sections: [
          { a: 0.078, b: 0.1, power: 2.4 },
          { a: 0.079, b: 0.102, power: 2.4 },
          { a: 0.05, b: 0.07, power: 2.4 },
        ],
        side: [1, 0, 0],
        segments: 28,
        steps: 3,
      },
      m.hair,
    ),
    head,
  );
  const face = MeshBuilder.CreatePlane('face', { width: 0.15, height: 0.19 }, scene);
  face.material = m.face;
  face.position.set(0, 0.13, 0.092);
  face.parent = head;
  created.push(face as unknown as Mesh);

  // Arms: shoulder, upper arm, elbow, forearm, wrist, hand. Sleeves match the jacket.
  const arms = (side: -1 | 1) => {
    const tag = side < 0 ? 'L' : 'R';
    const shoulder = node(`shoulder${tag}`, torso, side * SHOULDER_X, SHOULDER_Y);
    part(
      loftMesh(
        `upperArm${tag}`,
        scene,
        {
          path: [
            [0, -0.02, 0],
            [0, -UPPER_ARM * 0.5, 0],
            [0, -UPPER_ARM, 0],
          ],
          sections: [
            { a: 0.06, b: 0.06, power: 2.4 },
            { a: 0.054, b: 0.056, power: 2.4 },
            { a: 0.05, b: 0.05, power: 2.4 },
          ],
          side: [1, 0, 0],
          segments: 20,
          steps: 3,
        },
        m.jacket,
      ),
      shoulder,
    );
    const elbow = node(`elbow${tag}`, shoulder, 0, -UPPER_ARM);
    part(
      loftMesh(
        `forearm${tag}`,
        scene,
        {
          path: [
            [0, -0.01, 0],
            [0, -FOREARM * 0.5, 0],
            [0, -FOREARM, 0],
          ],
          sections: [
            { a: 0.05, b: 0.05, power: 2.4 },
            { a: 0.045, b: 0.046, power: 2.4 },
            { a: 0.04, b: 0.04, power: 2.4 },
          ],
          side: [1, 0, 0],
          segments: 20,
          steps: 3,
        },
        m.jacket,
      ),
      elbow,
    );
    const wrist = node(`wrist${tag}`, elbow, 0, -FOREARM);
    part(
      loftMesh(
        `hand${tag}`,
        scene,
        {
          path: [
            [0, -0.01, 0],
            [0, -0.06, 0.012],
            [0, -0.11, 0.022],
          ],
          sections: [
            { a: 0.036, b: 0.02, power: 2.2 },
            { a: 0.04, b: 0.018, power: 2.2 },
            { a: 0.03, b: 0.014, power: 2.2 },
          ],
          side: [1, 0, 0],
          segments: 18,
          steps: 3,
        },
        m.skin,
      ),
      wrist,
    );
    return { shoulder, elbow };
  };
  const armL = arms(-1);
  const armR = arms(1);

  const rig: TownieRig = {
    root,
    tilt,
    pelvis,
    torso,
    head,
    shoulderL: armL.shoulder,
    elbowL: armL.elbow,
    shoulderR: armR.shoulder,
    elbowR: armR.elbow,
    hipL: nodeNamed(nodes, 'hipL'),
    kneeL: nodeNamed(nodes, 'kneeL'),
    hipR: nodeNamed(nodes, 'hipR'),
    kneeR: nodeNamed(nodes, 'kneeR'),
  };

  return {
    rig,
    dispose() {
      for (const mesh of created) mesh.dispose(false, false);
      for (const n of nodes) n.dispose(false, false);
      m.dispose();
    },
  };
}

function nodeNamed(nodes: readonly TransformNode[], name: string): TransformNode {
  const found = nodes.find((n) => n.name === name);
  if (!found) throw new Error(`townie rig is missing ${name}`);
  return found;
}

/**
 * Applies joint angles to the rig. Limb angles are negated so that positive means forward, matching
 * townieMotion.ts. Torso and head lean forward on positive rotation.x.
 */
export function applyJoints(rig: TownieRig, j: Joints): void {
  rig.pelvis.position.y = 0.92 + j.bob;
  rig.torso.rotation.set(j.lean, 0, j.torsoRoll);
  rig.head.rotation.set(j.headPitch, j.headYaw, j.headRoll);
  rig.shoulderL.rotation.set(-j.shoulderL, 0, j.shoulderLRoll);
  rig.elbowL.rotation.set(-j.elbowL, 0, 0);
  rig.shoulderR.rotation.set(-j.shoulderR, 0, j.shoulderRRoll);
  rig.elbowR.rotation.set(-j.elbowR, 0, 0);
  rig.hipL.rotation.set(-j.hipL, 0, 0);
  rig.kneeL.rotation.set(j.kneeL, 0, 0);
  rig.hipR.rotation.set(-j.hipR, 0, 0);
  rig.kneeR.rotation.set(j.kneeR, 0, 0);
}
