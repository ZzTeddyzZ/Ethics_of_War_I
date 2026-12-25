/**
 * Model-review page for the sidearm and the Townie. Not part of the game: it is served by the Vite
 * dev server only, never included in the production build, and has no inspection hooks.
 *
 * Query parameters: `model` (weapon | townie), `view` (side | threeQuarter | top | front | fp-like).
 */
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { buildHuerfano45Model } from '../../src/game/viewmodel/huerfano45Model';
import { buildTownieFigure, applyJoints } from '../../src/game/townie/townieModel';
import { individualFrom, townieJoints, type Anim } from '../../src/game/townie/townieMotion';

const params = new URLSearchParams(window.location.search);
const model = params.get('model') ?? 'weapon';
const view = params.get('view') ?? 'threeQuarter';
const anim = (params.get('anim') ?? 'idle') as Anim;

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.047, 0.067, 0.09, 1);

const camera = new FreeCamera('review', new Vector3(0, 0, 1), scene);
const key = new DirectionalLight('key', new Vector3(-0.6, -1, 0.4), scene);
key.intensity = 2.2;
const fill = new HemisphericLight('fill', new Vector3(0.3, 1, -0.2), scene);
fill.intensity = 0.7;
fill.groundColor = new Color3(0.12, 0.14, 0.17);

const TARGET = new Vector3(0, -0.01, 0.0);
const VIEWS: Record<string, { at: Vector3; up?: Vector3; fov?: number }> = {
  side: { at: new Vector3(0.42, 0.01, 0) },
  threeQuarter: { at: new Vector3(0.22, 0.2, 0.3) },
  top: { at: new Vector3(0, 0.42, 0.0001), up: new Vector3(0, 0, 1) },
  front: { at: new Vector3(0, 0.02, 0.42) },
};

if (model === 'weapon') {
  buildHuerfano45Model(scene, 0);
  const pick = VIEWS[view] ?? VIEWS.threeQuarter;
  camera.position = pick.at;
  camera.setTarget(view === 'top' ? new Vector3(0, 0, 0.0) : TARGET.add(new Vector3(0, 0.0, 0.0)));
  if (pick.up) camera.upVector = pick.up;
  camera.fov = pick.fov ?? 0.5;
  camera.minZ = 0.01;
}

if (model === 'townie') {
  const figure = buildTownieFigure(scene);
  // A fixed sample time and phase, so each review image is the same pose every run.
  const joints = townieJoints({
    anim,
    time: 0.3,
    speed: anim === 'pursue' ? 2.7 : anim === 'wander' ? 1 : 0,
    gait: 1.2,
    sinceHit: anim === 'hurt' ? 0.05 : null,
    collapse: anim === 'dead' ? 1 : 0,
    individual: individualFrom(7),
  });
  applyJoints(figure.rig, joints);
  figure.rig.root.rotation.y = 0.5;
  if (anim === 'dead') figure.rig.tilt.rotation.x = 1.35;
  const pick = view === 'front' ? new Vector3(0, 1.0, 4.2) : new Vector3(2.4, 1.3, 3.6);
  camera.position = pick;
  camera.setTarget(new Vector3(0, 0.95, 0));
  camera.fov = 0.6;
  camera.minZ = 0.05;
}

scene.render();
engine.runRenderLoop(() => scene.render());
window.addEventListener('resize', () => engine.resize());
(window as unknown as { __REVIEW_READY__: boolean }).__REVIEW_READY__ = true;
