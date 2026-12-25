// Loads a GLB with Babylon's glTF loader on a NullEngine (no GPU) and reports what Babylon sees.
// Usage: node assets/tools/glb_load_check.mjs <file.glb>
import { readFileSync } from "node:fs";
import { NullEngine, Scene, SceneLoader } from "@babylonjs/core";
import "@babylonjs/loaders/glTF/index.js";

const file = process.argv[2];
const engine = new NullEngine();
const scene = new Scene(engine);
const data = readFileSync(file);
const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
const result = await SceneLoader.ImportMeshAsync("", "", new Uint8Array(buffer), scene, undefined, ".glb");
const tris = result.meshes.reduce((n, m) => n + (m.getTotalIndices() || 0) / 3, 0);
const mats = new Set(result.meshes.map((m) => m.material).filter(Boolean));
console.log(JSON.stringify({
  meshes: result.meshes.length,
  triangles: Math.round(tris),
  materials: mats.size,
  skeletons: result.skeletons.length,
  bones: result.skeletons.reduce((n, s) => n + s.bones.length, 0),
  animationGroups: result.animationGroups.map((g) => g.name),
  clipFrames: result.animationGroups.map((g) => [g.from, g.to]),
}));
scene.dispose();
engine.dispose();
