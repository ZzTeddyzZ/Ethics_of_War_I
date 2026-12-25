// Preview harness: loads an exported GLB with Babylon's glTF loader (the same SceneLoader path the game
// would use) and exposes window.preview for the screenshot driver. It shows the actual authored asset;
// it is not part of the game and is not imported by src/.
import {
  Engine, Scene, ArcRotateCamera, FreeCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4,
  SceneLoader, Texture, DynamicTexture, SkeletonViewer, TransformNode, Matrix, Quaternion, Animation,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF/index.js";

const canvas = document.getElementById("c");
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, antialias: true, stencil: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.13, 0.14, 0.16, 1);
let camera = null;
let root = null;
let groups = {};
let skeletonViewer = null;

function envTexture() {
  // Neutral studio environment, generated in code (no external file or CDN).
  const w = 512, h = 256;
  const dt = new DynamicTexture("env", { width: w, height: h }, scene, false);
  const ctx = dt.getContext();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, "#c9d0d8");
  g.addColorStop(0.45, "#7b818a");
  g.addColorStop(0.55, "#3a3d42");
  g.addColorStop(1.0, "#101113");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(w * 0.18, h * 0.12, w * 0.12, h * 0.22); // soft key panel
  ctx.fillRect(w * 0.62, h * 0.18, w * 0.06, h * 0.3);  // strip light
  dt.update();
  return dt;
}

scene.environmentTexture = envTexture();
scene.environmentIntensity = 0.8;
const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
hemi.intensity = 0.35;
const key = new DirectionalLight("key", new Vector3(-0.6, -1, -0.5), scene);
key.intensity = 1.2;
const fill = new DirectionalLight("fill", new Vector3(0.8, -0.3, 0.6), scene);
fill.intensity = 0.35;

function bounds(meshes) {
  let min = null, max = null;
  for (const m of meshes) {
    if (!m.getTotalVertices || !m.getTotalVertices()) continue;
    const bb = m.getBoundingInfo().boundingBox;
    min = min ? Vector3.Minimize(min, bb.minimumWorld) : bb.minimumWorld.clone();
    max = max ? Vector3.Maximize(max, bb.maximumWorld) : bb.maximumWorld.clone();
  }
  return { min, max, size: max.subtract(min), centre: min.add(max).scale(0.5) };
}

function setOrtho(cam, b, horiz, vert, pad = 1.18) {
  const aspect = engine.getRenderWidth() / engine.getRenderHeight();
  let halfH = Math.max((vert / 2) * pad, (horiz / 2) * pad / aspect);
  const halfW = halfH * aspect;
  cam.mode = FreeCamera.ORTHOGRAPHIC_CAMERA;
  cam.orthoLeft = -halfW; cam.orthoRight = halfW; cam.orthoTop = halfH; cam.orthoBottom = -halfH;
}

async function load(glbPath) {
  if (root) { root.dispose(); }
  if (skeletonViewer) { skeletonViewer.dispose(); skeletonViewer = null; }
  const slash = glbPath.lastIndexOf("/");
  const rootUrl = glbPath.slice(0, slash + 1);
  const file = glbPath.slice(slash + 1);
  const result = await SceneLoader.ImportMeshAsync("", rootUrl, file, scene, undefined, ".glb");
  root = result.meshes[0];
  groups = {};
  for (const g of result.animationGroups) { g.stop(); groups[g.name] = g; }
  scene.createDefaultCameraOrLight = false;
  const b = bounds(result.meshes);
  if (!camera) { camera = new FreeCamera("cam", new Vector3(0, 1, -3), scene); }
  camera.minZ = 0.01;
  camera.maxZ = 100;
  scene.activeCamera = camera;
  return {
    meshes: result.meshes.length,
    materials: new Set(result.meshes.map((m) => m.material).filter(Boolean)).size,
    skeletons: result.skeletons.map((s) => ({ name: s.name, bones: s.bones.length })),
    clips: result.animationGroups.map((g) => ({ name: g.name, from: g.from, to: g.to })),
    size: [b.size.x, b.size.y, b.size.z],
    centre: [b.centre.x, b.centre.y, b.centre.z],
    min: [b.min.x, b.min.y, b.min.z],
    max: [b.max.x, b.max.y, b.max.z],
    triangles: result.meshes.reduce((n, m) => n + (m.getTotalIndices ? m.getTotalIndices() / 3 : 0), 0),
    sceneMaterials: scene.materials.length,
    textures: scene.textures.map((t) => (t.getSize ? [t.name, t.getSize().width, t.getSize().height] : [t.name])),
  };
}

// opts: { view, anim, t, fov, distance, target:[x,y,z], skeleton, fpp, facing }
function setView(opts) {
  const meshes = root ? root.getChildMeshes(false).concat([root]) : [];
  const b = bounds(meshes);
  const c = b.centre;
  const s = b.size;
  const facing = opts.facing === "neg" ? -1 : 1; // +1: model faces +Z (Babylon), -1: faces -Z
  const view = opts.view || "side";
  if (skeletonViewer) { skeletonViewer.dispose(); skeletonViewer = null; }
  camera.fov = (opts.fov || 70) * Math.PI / 180;
  camera.mode = FreeCamera.PERSPECTIVE_CAMERA;
  camera.upVector = new Vector3(0, 1, 0);
  const dist = opts.distance || Math.max(s.x, s.y, s.z) * 2.2;
  let target = c.clone();
  let pos;
  if (view === "side") {
    pos = c.add(new Vector3(1, 0, 0).scale(dist));
    setOrtho(camera, b, s.z, s.y);
  } else if (view === "front") {
    pos = c.add(new Vector3(0, 0, facing * dist));
    setOrtho(camera, b, s.x, s.y);
  } else if (view === "back") {
    pos = c.add(new Vector3(0, 0, -facing * dist));
    setOrtho(camera, b, s.x, s.y);
  } else if (view === "top") {
    pos = c.add(new Vector3(0, dist, 0));
    camera.upVector = new Vector3(0, 0, 1);
    setOrtho(camera, b, s.x, s.z);
  } else if (view === "threeQuarter") {
    pos = c.add(new Vector3(0.75, 0.45, facing * 0.9).normalize().scale(dist));
    camera.mode = FreeCamera.PERSPECTIVE_CAMERA;
  } else if (view === "closeup") {
    target = new Vector3(...opts.target);
    pos = target.add(new Vector3(...(opts.offset || [0.4, 0.15, facing * 0.5])).normalize().scale(opts.distance || 0.3));
  } else if (view === "fpp") {
    return setFirstPerson(opts, b);
  } else {
    pos = c.add(new Vector3(0.5, 0.3, facing * 0.9).normalize().scale(dist));
  }
  camera.position = pos;
  camera.setTarget(target);
  if (view === "closeup") { camera.minZ = 0.005; }
  if (opts.skeleton && root) {
    const sk = (root.getChildMeshes(false).find((m) => m.skeleton) || {}).skeleton;
    if (sk) {
      skeletonViewer = new SkeletonViewer(sk, root.getChildMeshes(false).find((m) => m.skeleton), scene, false, 3, { displayMode: SkeletonViewer.DISPLAY_SPHERE_AND_SPURS, pauseAnimations: true, displayOptions: { sphereBaseSize: 0.012 } });
      skeletonViewer.isEnabled = true;
    }
  }
  return { position: pos.asArray(), target: target.asArray(), fov: opts.fov || 70 };
}

function setFirstPerson(opts, b) {
  // Eye-level camera with the weapon held in view. Weapon pose from opts.hold.
  camera.fov = (opts.fov || 70) * Math.PI / 180;
  camera.position = new Vector3(0, 0, 0);
  camera.setTarget(new Vector3(0, 0, 1));
  const holder = new TransformNode("holder", scene);
  holder.parent = camera;
  const hold = opts.hold || [0.20, -0.20, 0.42];
  holder.position = new Vector3(hold[0], hold[1], hold[2]);
  holder.rotation = new Vector3(opts.pitch || 0.0, opts.yaw || 0.0, opts.roll || 0.0);
  holder.scaling = new Vector3(opts.scale || 1, opts.scale || 1, opts.scale || 1);
  root.parent = holder;
  root.position = new Vector3(0, 0, 0);
  root.rotation = new Vector3(0, 0, 0);
  root.scaling = new Vector3(1, 1, 1);
  return { fov: opts.fov || 70, hold };
}

function playAnim(name, t) {
  for (const g of Object.values(groups)) g.stop();
  if (!name) return null;
  const g = groups[name];
  if (!g) return { error: "no clip " + name };
  g.start(true, 1.0, g.from, g.to, false);
  g.goToFrame(g.from + t * (g.to - g.from) / (g.to - g.from + 1e-9) * 0 + (t));
  g.pause();
  return { name, frame: g.from + t };
}

window.preview = {
  dump: () => scene.meshes.filter((m) => /Eye|Iris|Mouth|Head|Hair/.test(m.name)).map((m) => { m.computeWorldMatrix(true); const bi = m.getBoundingInfo(); return [m.name, m.isEnabled(), m.isVisible, m.getTotalVertices(), bi.boundingBox.centerWorld.asArray().map((x) => +x.toFixed(4)), m.parent ? m.parent.name : null, m.material ? m.material.name : null, m.skeleton ? 'skel' : '']; }),
  debug: () => {
    const vm = camera.getViewMatrix().toArray();
    const pm = camera.getProjectionMatrix(true).toArray();
    const bb = scene.meshes[1].getBoundingInfo().boundingBox;
    return { view: vm.map((x) => +x.toFixed(3)), proj: pm.map((x) => +x.toFixed(3)), slideMin: bb.minimumWorld.asArray(), slideMax: bb.maximumWorld.asArray(), meshCount: scene.meshes.length, minZ: camera.minZ, maxZ: camera.maxZ, orthoL: camera.orthoLeft, orthoR: camera.orthoRight, orthoT: camera.orthoTop, orthoB: camera.orthoBottom };
  },
  debug_old: () => {
    const meshes = scene.meshes.map((m) => [m.name, m.isEnabled(), m.isVisible, m.getTotalVertices(), m.material ? m.material.name : null]);
    return { active: scene.activeCamera ? scene.activeCamera.name : null, camPos: camera.position.asArray(), camTarget: camera.getTarget().asArray(), fov: camera.fov, mode: camera.mode, nMeshes: scene.meshes.length, meshes: meshes.slice(0, 6), rootEnabled: root ? root.isEnabled() : null, rootScale: root ? root.scaling.asArray() : null, rootPos: root ? root.position.asArray() : null, activeMeshes: scene.getActiveMeshes().length, cameras: scene.cameras.map((c) => c.name) };
  },
  load: async (glb) => { window.__ready = false; const info = await load(glb); window.__ready = true; return info; },
  setView: (opts) => {
    if (opts.anim !== undefined) { playAnim(opts.anim, opts.t || 0); }
    const v = setView(opts);
    return v;
  },
  frameAt: (name, frame) => {
    const g = groups[name]; if (!g) return { error: "no clip " + name };
    g.goToFrame(frame);
    g.pause();
    return { frame };
  },
  holdFrame: () => {
    scene.render();
    return true;
  },
  disposeAll: () => {
    if (skeletonViewer) skeletonViewer.dispose();
    scene.dispose();
    engine.dispose();
    return { sceneDisposed: scene.isDisposed, engineDisposed: engine.isDisposed };
  },
  renderLoop: () => {
    engine.runRenderLoop(() => scene.render());
  },
};
// A camera must exist before the first frame: Babylon stops the whole render loop if a frame throws.
camera = new FreeCamera("cam", new Vector3(0, 1, -3), scene);
scene.activeCamera = camera;
window.preview.renderLoop();
window.__previewBoot = true;
