// Browser probe: load a GLB with Babylon's glTF loader, play its clip, render, and dispose.
// Bundled by assets/tools/browser/build_probe.sh and driven by assets/tools/browser/run_probe.mjs.
import { Engine, Scene, ArcRotateCamera, HemisphericLight, Vector3, SceneLoader } from "@babylonjs/core";
import "@babylonjs/loaders/glTF/index.js";

window.runGlbProbe = async (glbUrl) => {
  const canvas = document.getElementById("c");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
  const scene = new Scene(engine);
  const camera = new ArcRotateCamera("cam", -Math.PI / 2, Math.PI / 2.4, 4, new Vector3(0, 0.5, 0), scene);
  camera.attachControl(canvas, false);
  new HemisphericLight("sun", new Vector3(0, 1, 0), scene);
  const result = await SceneLoader.ImportMeshAsync("", glbUrl, "", scene, undefined, ".glb");
  // Frame the camera on the loaded geometry's world bounds, not a guessed point.
  let min = null, max = null;
  for (const m of result.meshes) {
    if (!m.getTotalVertices()) continue;
    const bb = m.getBoundingInfo().boundingBox;
    min = min ? Vector3.Minimize(min, bb.minimumWorld) : bb.minimumWorld.clone();
    max = max ? Vector3.Maximize(max, bb.maximumWorld) : bb.maximumWorld.clone();
  }
  const centre = min.add(max).scale(0.5);
  camera.setTarget(centre);
  camera.radius = Math.max(0.6, Vector3.Distance(min, max) * 1.6);
  const group = result.animationGroups[0];
  group.start(true, 1.0);
  let frames = 0;
  await new Promise((resolve) => {
    engine.runRenderLoop(() => {
      scene.render();
      frames += 1;
      if (frames >= 30) resolve();
    });
  });
  const info = {
    webgl: engine.webGLVersion,
    renderer: engine.getGlInfo().renderer,
    meshes: result.meshes.length,
    materials: new Set(result.meshes.map((m) => m.material).filter(Boolean)).size,
    bones: result.skeletons.reduce((n, s) => n + s.bones.length, 0),
    clips: result.animationGroups.map((g) => g.name),
    clipPlaying: group.isPlaying,
    frames,
    activeMeshes: scene.getActiveMeshes().length,
  };
  // Dispose path: stop render loop, dispose scene and engine, confirm nothing remains.
  engine.stopRenderLoop();
  group.dispose();
  scene.dispose();
  engine.dispose();
  info.disposed = scene.isDisposed && engine.isDisposed;
  return info;
};
