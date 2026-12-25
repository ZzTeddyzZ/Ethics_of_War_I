# Blender → GLB → Babylon.js pipeline (M1.2, Stage A feasibility)

Status: **feasibility only.** No game assets were integrated. Nothing here changes the shipped game.

## Versions and dependencies

| Item | Version | Notes |
| --- | --- | --- |
| Blender (Python module `bpy`) | 5.0.1 (`pip install bpy==5.0.1`, Python 3.11) | Not the Blender desktop app. Ran headless as a module. |
| Babylon core | 9.40.0 | Already in the project. |
| `@babylonjs/loaders` | 9.40.0 (exact pin) | **New dependency**, required to load GLB at all. It is not in core. Imported only by the probes so far. |
| Chromium (browser probe) | 158.0.8127.0 | Headless, SwiftShader WebGL2. Not a project dependency. |

## Sandbox workaround (not needed on a normal machine)

The sandbox lacks several X11/GL shared libraries that `bpy` links at load time (`libGL`, `libXrender`, `libXfixes`, `libXi`, `libICE`, `libSM`, `libxkbcommon`). Without root, `apt` is unavailable. Stub libraries that export only the missing X/GL/xkb symbols as no-ops were built with gcc into `/home/user/.venvs/bpy-stubs` (outside the repo) and put on `LD_LIBRARY_PATH`. The probes never open a display, so the stubs are never called in practice. A normal machine should install the real libraries instead.

## Scripts

- `feasibility_check.py`: builds a beveled cube (modifier), UV unwraps it, adds a PBR material, creates a two-bone armature with a keyed clip, skins the mesh, saves a `.blend`, and exports a GLB. It writes its output to `assets/tools/_out/`, which is git-ignored.
- `glb_load_check.mjs`: loads a GLB through Babylon's glTF loader on a `NullEngine` (Node, no GPU) and reports meshes, triangles, materials, skeletons, bones, and animation groups.
- `browser/`: bundles a page that loads the GLB, plays its clip, renders 30 frames, disposes the scene and engine, and reports the result. `build_probe.sh` bundles it, and `run_probe.mjs` drives Chromium through Playwright.

## Feasibility results (executed)

| Capability | Status | Evidence |
| --- | --- | --- |
| Blender runs Python and imports `bpy` | Tested | `bpy 5.0.1` imports (after the stub workaround) |
| Mesh + bevel modifier | Tested | `verts_after_bevel` 96 |
| UV unwrap | Tested | 1 UV layer. Not visually checked. |
| PBR material | Tested | Exported as one glTF material with the expected factors |
| Armature with 2 bones | Tested | 2 bones in the `.blend`, 2 joints in the glTF skin |
| Keyframed clip | Tested | 1 action, 23 frames, 6 channels in the glTF animation |
| Skinning weights | Tested (export) | Skin present in the GLB. Deformation not visually verified. |
| Save `.blend` | Tested | `probe.blend`, 90,321 bytes |
| Export GLB | Tested | `probe.glb`, 25,096 bytes, valid glTF 2 header |
| Babylon parses the GLB (Node NullEngine) | Tested | 2 meshes, 188 triangles, 1 material, 1 skeleton (2 bones), 1 animation group |
| Babylon loads and renders the GLB in Chromium | Tested | WebGL2 (SwiftShader), 30 frames, 0 page errors, clip playing, scene and engine disposed. Screenshot `feasibility/glb_probe_browser.png` |
| Headless Blender render (Cycles/EEVEE) | Untested | Not attempted in this stage |
| Tauri (desktop webview) load | Untested | Not attempted in this stage |
| Real GPU rendering quality | Untested | SwiftShader only |

## Files

- `feasibility/probe.blend`, `feasibility/probe.glb`: the probe source and export.
- `feasibility/glb_probe_browser.png`: Chromium render of the probe.

## Stage B tooling (added)

- `blender/common.py`: shared helpers used by both asset scripts (solid-geometry builders, procedural textures written as PNG, GLB export settings, stats).
- `blender/run_blender.sh`: runs a script in desktop Blender (`blender -b --factory-startup -P`) or with a `bpy` Python (`BLENDER_BIN=...`).
- `preview/`: Babylon preview harness. Loads the **actual exported GLB** through Babylon's glTF loader, renders requested views, and writes PNGs and a load log. It is a review tool, not part of the game, and it is not imported by `src/`.
- Sandbox-only: the X11/GL stub libraries and the `/tmp` Chromium paths are environment workarounds for this sandbox. They are not part of any documented procedure.
