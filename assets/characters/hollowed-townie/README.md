# Hollowed Townie — visual prototype (M1.2 Stage B)

Status: **prototype for review. Not integrated.** The game's current Townie (`src/game/townie/`) is unchanged, and its AI states and combat are untouched. Animation and visuals here do not replace the game figure until the owner approves.

## Fiction and content note

The Hollowing is a fictional condition in this game. The scars, puncture marks, and discolouration are fictional visual signs of it. They are not a depiction of real substance use, and they make no claim about people who use drugs. The character is intended as a human, not a monster or a lab specimen.

## Files

| File | What it is |
| --- | --- |
| `townie.blend` | Editable source (Blender 5.0.1), rig, actions included. |
| `townie.glb` | Export consumed by the preview (glTF 2.0, binary). |
| `scripts/build_townie.py` | Body and head construction, scars, clothing shells, rig, skin weights, clips, export. |
| `textures/*.png` | Generated: work-jacket canvas (colour, normal), denim trousers (colour, normal). |
| `stats.json` | Measured counts and export settings from the last build. |
| `renders/` | Babylon renders of the exported GLB (see below). |

## Build

Desktop Blender 5.0.1, no add-ons:

```
blender -b --factory-startup -P assets/characters/hollowed-townie/scripts/build_townie.py
```

Uses only built-in `bpy`, `bmesh`, `mathutils`, and `numpy`. Deterministic seeds.

## Conventions

Metres, Blender Z-up. The figure faces **Blender −Y**, which exports to **+Z in Babylon** (the glTF loader applies the handedness flip). Left = +X in Blender. Height is about 1.67 m.

## Export settings (glTF 2.0)

GLB, Y-up, materials exported, skins on, animations on, animation mode **ACTIONS** (one glTF animation per action), forced sampling on, vertex colours from material (skin colour is vertex colour), tangents on, texcoords and normals on. Full settings in `stats.json`.

## Rig

20 bones: Root, Pelvis, Spine, Chest, Neck, Head, Shoulder.L/R, UpperArm.L/R, Forearm.L/R, Hand.L/R, Thigh.L/R, Shin.L/R, Foot.L/R. Hands and feet are not finger- or toe-articulated.

Weights are computed in the script from distance to each rest bone segment: up to 4 bones per vertex, smooth falloff, so elbows, shoulders, hips, and knees blend across joints. This is an approximation, not an artist-painted weight map.

## Clips (glTF animation names are prefixed `Townie_`)

| Clip | Length | Loops | Purpose |
| --- | --- | --- | --- |
| Idle | 6.0 s | yes | breathing, head drift, uneven shoulders, twitches |
| Shamble | 1.2 s | yes | uneven walk, forward lean, limp arms |
| Detect | 1.8 s | no | head snap, shoulders raise, tremor |
| Attack | 1.6 s | no | windup, strike, recovery (right arm) |
| Hurt | 0.9 s | no | flinch |
| Death | 2.2 s | no | knees buckle, fold forward, head drops |
| JointTest | 1.6 s | no | elbows, hip, knee bent to check deformation |

The game's AI states (idle, wander, detect, investigate, pursue, attack windup/strike/recover, hurt) map to these clips conceptually. No state mapping is wired in the game.

## Measured (last build)

| Metric | Value |
| --- | --- |
| Meshes | 12 (body, jacket, trousers, shirt, boots, head, two eyes, two irises, mouth cavity, hair cap) |
| Vertices | 15,486 |
| Triangles | 30,832 |
| Materials | 9 |
| Texture sizes | canvas colour 512², canvas normal 512², denim colour 512², denim normal 512² |
| Texture memory (uncompressed RGBA8, estimate) | 4 × 512² × 4 B ≈ 4.2 MB |
| Skeleton bones | 20 |
| Animation clips | 7 |
| GLB size | 3,926,448 bytes (~3.9 MB) |
| `.blend` size | 918,612 bytes |

## Renders (Babylon.js, actual exported GLB)

In `renders/`: `front_ortho.png`, `side_ortho.png`, `threeQuarter.png`, `face.png` (close-up), `clothing.png` (close-up), `rigged_neutral.png` (skeleton overlay requested; check the file before relying on it), `idle_breath.png`, `shamble_a/b/c.png`, `detect.png`, `attack_windup.png`, `attack_strike.png`, `hurt.png`, `joint_bent.png`, `death_mid.png`, `death_end.png`. Lighting is a neutral studio setup, not the game's lighting.

## Known problems (verified by reviewing the renders)

- **Face**: a recognisable human face now (eyes, nose, mouth), but crude. The eyes are too large and open to read as sunken, the mouth is a dark lens without lips, and the cheekbones and orbits are only lightly sculpted. Not the "deeply sunken, slack, weathered" face in the brief.
- **Skin**: renders as a near-uniform grey. The vertex-colour weathering (complexion, discolouration) does not visibly show in the Babylon render. Not resolved.
- **Scars and puncture marks**: built as geometry grooves and pits. At this mesh density, thin lesions are approximate and barely visible in the renders.
- **Clothing**: the jacket and trousers follow the body, but the jacket reads as a sweater-like shell with boxy shoulders. The bare arm caps show above the sleeves at the shoulder.
- **Hair**: a cap, not hair.
- **Playback**: the rig, weights, and clips are present and exported, and the exported rotation keys are correct (checked in the GLB). However, in the Babylon renders the Death clip at its end frame and the JointTest clip at its end frame look close to the rest pose, not the fully collapsed or bent pose. **Clip playback in the Babylon preview has not been verified to show the authored poses.** This is an open issue in the harness (frame-time mapping), not yet proven either way.
- **Deformation**: not yet demonstrated convincingly at shoulders, elbows, hips, or knees in the renders.
- **Anatomy**: proportions are roughly human but not anatomically refined. Hands are mitts; feet are simple boots.

## Human-artist assessment

A scripted lofted body can produce a figure that reads as human at a distance, and this pipeline produces the rig, exports, and plays clips. It is **not** enough for the close-up quality this brief asks for: convincing face sculpting, anatomy, skin, and believable skinning deformation. My recommendation is to bring in a character artist for the face, body anatomy, and rig weights, keeping this pipeline for export, animation-clip scripting, and the asset layout.
