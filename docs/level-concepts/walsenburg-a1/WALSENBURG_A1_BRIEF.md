# Comrade Game Map Concept A1: Walsenburg, Colorado

**Status:** Proposal only. Design and planning. No level is implemented.
**Purpose:** First playable location candidate for First Contact, if the owner chooses Earth and Walsenburg.
**Scope:** Sections A–H of the brief, plus the editable source files listed in [README.md](README.md).

Charter context: the game is a Solar System FPS, and Earth is one candidate location. The opening location is still undecided (GAME_CHARTER §8). Nothing here fixes story canon, factions, player identity, or the conflict cause.

Geometry is **schematic**. Street widths, lot sizes, and the street layout are design assumptions to be checked against a survey or county GIS data before anything is treated as accurate. Engine figures come from `vendor/ethics-i-engine` (read only, commit `d11c432`).

---

## A. Geographical assessment

### A.1 What the sources say

| Topic | Finding | Source |
|---|---|---|
| Setting | County seat of Huerfano County, at the junction of I-25, US 160, and Hwy 10. Lathrop State Park is adjacent. | [Spanish Peaks Country](https://spanishpeakscountry.com/walsenburg/) |
| Size | City covers about 4 sq mi, in the foothills of the Sangre de Cristo range. | [City 2015 Comprehensive Plan](https://www.walsenburg.org/media/5301) |
| Relief | Cucharas River bottomland about 6,160 ft (1,878 m). Hogback near the water tank about 6,413 ft (1,955 m). About 77 m of relief across the city. | [City 2015 Strategic Plan, geology section](https://www.walsenburg.org/media/5256) |
| Drainage | Cucharas River is in the south of the city, with flat bottomlands and a riparian corridor. It flooded in 1923 and killed several people. | Comp plan; [City history](https://www.walsenburg.org/our-history/page/steeped-history) |
| Ridges | Steep slopes over 15% lie mainly on the hogback that crosses the north of the city. The plan also mentions hogbacks on the south side. | Comp plan |
| Geology | Pierre Shale underlies most of the city, and Vermejo Formation rock forms the surrounding hills. The 1958 USGS bulletin describes coal in the Vermejo and Raton formations (Late Cretaceous to Paleocene). South of the Cucharas the hills have flat tops (old pediment surfaces); north of it they are low and rolling. | Comp plan; [USGS Bulletin 1042-O](https://pubs.usgs.gov/bul/1042o/report.pdf) (text read from search results; the direct PDF fetch failed) |
| Mine subsidence | About 157 miles of mine tunnels underlie the western edge of the city. The plan flags subsidence as a concern there. | Comp plan |
| Coal history | First mine (Walsen Mine) opened in 1876, just west of town. Rail arrived in 1876 (D&RG), with C&S following. At peak there were about fifty mines in the county. | City history; Spanish Peaks |
| Labour history | Strikes in 1893, 1903–04, and 1913–14. Tent colonies, and several deaths in town skirmishes in 1913. The 1927 IWW effort was poorly attended. | City history |
| Population | 1930: 5,503. 1940: 5,855. 1950: 5,596. 2010: 3,068. 2013: 2,965. | Comp plan census table |
| Modern transport | BNSF and Union Pacific share a north–south line through town. UP runs freight over La Veta Pass. I-25 bridges over Hwy 10 and the BNSF/UP lines were scheduled for rebuild, with completion expected in 2024. | [Huerfano County transportation memo](https://mccmeetingspublic.blob.core.usgovcloudapi.net/huerfanoco-meet-632e921310814651a0b63616d05624df/ITEM-Attachment-001-630d456715df44ac89769c0b9abcd8ec.pdf) |
| Landmarks | Spanish Peaks to the SW. Blanca Peak to the W. Greenhorn Mountain to the N. Huerfano Butte to the NE (volcanic plug, about 14 km away, not in town). Walsen Crag, a dike ridge on the north side with broadcast transmitters (per a 2018 local blog), is visible on the approach from US 160. | Comp plan; [PeakVisor](https://peakvisor.com/peak/huerfano-butte.html); [geohuerfano](https://geohuerfano.blogspot.com/2018/04/walsen-crag.html) |

### A.2 Challenges to brief assumptions

1. **"Hogback ridges" is a city usage, not a clean geological term.** A 2018 local blog says Walsen Crag is a magmatic dike, not a true hogback. The brief should say "hogback/dike ridge (city usage)".
2. **Huerfano Butte is not a town landmark.** It is about 14 km away. It belongs in the skyline and context layer, not on the playable map. Sources disagree on its bearing (NE in the plan, N in PeakVisor).
3. **Dates conflict.** Settlement is given as 1852 (Spanish Peaks) and 1859 (city). Incorporation is 1873 (city history) and 1874 (comp plan). Design docs should say "1870s" until resolved.
4. **Geology sources disagree.** The comp plan says Pierre Shale underlies most of the city. The USGS report discusses Vermejo and Raton coal formations. Both may be partly true, but the design does not depend on the choice.
5. **Population history conflicts.** The city says about 6,000 after WWII. Census-style figures show about 5,600–5,900 for 1940–1950. Not needed for the map.
6. **Walsen Mine is outside the core.** It is west of town. Historic mining does not belong in the first playable core.
7. **Mine subsidence rules out underground detail.** Any future design near the western edge needs a subsidence constraint. No underground or sinkhole gameplay is proposed here.
8. **The name "Walsen" is already used for real places** (Walsen Mine, Walsen Crag, Walsenburg). See section C.4.

---

## B. Top-down map

Editable source: `diagrams/walsenburg_a1_topdown.svg`. Rendered PNG: `diagrams/walsenburg_a1_topdown.png`. Generated by `source/build_walsenburg_a1.py`.

- Map north is up. Engine +Z is north. Yaw 0 faces north.
- Encounter bounds: x −50…+50 m, z −35…+35 m (100 × 70 m).
- Main Street runs east–west through the middle. The cross street runs north–south at x 12…24 m.
- Context elements (I-25, the rail line, the river, the hogback, and the peaks) sit off the map in the margin panel. They are not drawn to scale.

---

## C. District descriptions

Map areas are schematic. Use the names only where a source supports them.

| District | Bounds (m) | Character | Role in First Contact |
|---|---|---|---|
| C1 Main Street spine | z −8…+8, full width | Two-lane carriageway, 16 m, with parking. | Main route and sightline. |
| C2 North frontage (NW block) | z +11…+31, x −50…+9 | Seven historic-scale lots, 5.0–8.5 m tall. Alley gap at x −17…−14. | Enemy spawn E1 at alley mouth. Cover C4, C5. |
| C3 South frontage (SW block) | z −31…−11, x −50…+9 | Seven lots, mixed heights. Mirrors C2 with a 3 m alley gap. | Destination OBJ at the west end. Cover C3. |
| C4 East blocks | x +27…+50 | Two lots and a placeholder landmark (12 m). Not a real building. | Visual anchor and spawn P0. |
| C5 Cross street junction | x +12…+24, full length | 12 m carriageway. Sidewalks 3 m. | Sightline break and open cross traffic. |
| C6 Edges (off-bounds) | Outside | West: rail corridor. South: Cucharas bottomland. North: hogback. East: I-25 corridor. | Boundary walls only. |

### C.1 Modern versus historic

| Feature | Era | Notes |
|---|---|---|
| Main Street, US 160, Hwy 10, I-25 | Modern | Routes verified. Street names not verified at block level. |
| BNSF / Union Pacific line | Active rail (historic alignment, verify) | Freight. Shared line. |
| Huerfano County courthouse | Built 1904 (city history); current condition not checked | Main Street. Not drawn. Do not replicate. |
| Former jail behind the courthouse | Historic, reused | Now the mining museum, per the city history. |
| Sporleder Hotel (NE corner of 8th and Main) | Historic, status unknown | Demolition status not checked. Do not place. |
| Walsen Mine (west of town) | Historic | Not in bounds. |
| Coal camps and small miner homes | Historic | Some remain in neighbourhoods. Use as style reference only. |
| 1913–14 tent colonies | Historic | Not placed. |
| Walsen Crag repeater towers | Modern | Skyline only. |
| Lathrop State Park | Modern | Context only. |

### C.2 Lot and massing rules (generic)

- Frontage lots 8.4–11.5 m wide, depth 20 m, height 5.0 m (single storey) or 8.5 m (two storey).
- One landmark placeholder at 12.0 m (NE2). It is for navigation only.
- Alleys: 3 m passage (Alley A and B), 4 m rear service alleys.

### C.3 Walsen Arms Co.

The Walsen Arms Co. workshop is **fictional** and is **not placed** in this proposal. It must not appear as a real Walsenburg building. If a fictional workshop is added later, label it fictional in the design doc and in any in-game text. Avoid placing it on a historic lot.

### C.4 Name risk

"Walsen" is the name of a real mine, a real crag, and the town's namesake. A fictional "Walsen Arms Co." will read as historical unless it is clearly fictional. Recommend a different name, or an explicit fictional label.

---

## D. First Contact encounter proposal

This section follows GAMEPLAY_SPEC §§6–9. It uses only engine capabilities that exist today.

### D.1 Summary (one sentence, shown to the player)

> "Reach the marked spot at the west end of the south sidewalk."

### D.2 Elements

| Element | Value | Source or basis |
|---|---|---|
| Player spawn P0 | (+38.0, 0, −9.5), south sidewalk east of cross street. Yaw 270 (faces west). | CSV `P0`. Yaw sign to verify in engine. |
| Objective OBJ | Trigger volume 4.0 × 3.0 × 3.0 m at (−40.0, 0, −9.5). Prop with `physics: { motion: 'static', trigger: true }`. | `LevelDefinition` props. No interaction API needed. |
| Enemy E1 | One enemy archetype, idle at (−10.0, 0, +9.5) on the north sidewalk, facing south. | CSV `E1`. Identity is a placeholder, per GAMEPLAY_SPEC §6. |
| Route | Route A: south sidewalk, cover to cover, about 78 m. | Diagram. |
| Cover | C1 (x +30) and C2 (x +6): parked-vehicle blocks, 1.5 m. C3 (x −24): planter, 1.2 m. C4 (x −2) and C5 (x −33): north kerb, 1.5 m. | CSV. |
| Win | Enter OBJ (exactly once). | GAMEPLAY_SPEC §9 "exactly once". |
| Lose | Player health reaches 0. | Player health 100 (`PLAYER_HEALTH`). |
| Enemy defeat | Not required for success. The enemy can be damaged and defeated, and the spec allows a non-kill objective. | GAMEPLAY_SPEC §9. |

### D.3 Cover and sightline decision

- **Decision point.** From P0 the player sees the destination, but cannot see E1 (48 m away, outside the 26 m perception range).
- **Pre-contact cover.** C1 is about 30 m from P0 and outside the enemy's detection cone. It is a safe stop before contact.
- **First contact.** Nominal detection starts at about x ≈ +8 on the south sidewalk (26 m range, 110° cone, facing south). C2 at x +6 is the first cover inside the cone.
- **Three options:**
  1. Walk the south sidewalk, cover to cover (Route A).
  2. Cross to the north kerb and use C4 and C5 to break line of sight.
  3. Sprint along the carriageway (10 m/s) and accept the melee risk.

### D.4 Enemy behaviour (current archetype)

From `src/game/townie/townieDefinition.ts` and the game constants:

- Perception: range 26 m, field of view 110°, reaction 0.9 s, memory 5 s.
- Speeds: wander 1.0 m/s, investigate 1.7 m/s, pursue 2.7 m/s.
- Melee only: windup 0.6 s, recovery 1.5 s, reach 2.1 m, arc 80°, damage 18.
- Player (100 HP) dies after 6 hits. Enemy (100 HP) dies after 3 hits from the weapon (40 damage each).

**Calibration risk.** Pursue speed (2.7 m/s) is well below player walk speed (7 m/s). E1 cannot catch a walking player, so the threat comes from the route geometry, not from pursuit speed. Playtest must check that E1 can reach the route before the player passes. The current spawn places E1 about 19 m north of the route, so the threat is brief. **Do not change values until playtest data exists.**

### D.5 Retry and state

Encounter state (game layer): `ready → active → success | failure`.

Retry must restore:

- Player transform to P0, health 100, weapon ammo 7 magazine and 49 reserve.
- E1 to its spawn, idle, full health.
- OBJ re-armed. The exactly-once guard resets.
- The HUD objective line.

Check `docs/M1_LIFECYCLE.md` before implementing restart. This document has not been reviewed for that.

### D.6 Timing estimate (to verify in playtest)

| Segment | Length | Time |
|---|---|---|
| P0 to C1 | 30 m | ~4 s walk |
| Full Route A to OBJ | ~78 m | ~11 s walk, ~8 s sprint |
| Nominal detection to OBJ | ~50 m | ~7 s walk |

---

## E. Graybox specification

All dimensions in metres. Position is the centre of the footprint at the base (engine convention). Yaw 0 is +Z. The full primitive list is in `data/graybox_primitives.csv` (generated, 41 rows).

### E.1 Bounds and ground

| Item | Value |
|---|---|
| Encounter bounds | x −50…+50, z −35…+35 (100 × 70 m) |
| Ground slab | Box 100 × 1 × 70, base at y = −1, top at y = 0 |
| Boundary walls | 0.5 m thick, 3.0 m high, on all four edges |
| Gradient | 0%. The play space is flat. |

### E.2 Streets and sidewalks

| Item | Width | Height | Notes |
|---|---|---|---|
| Main Street carriageway | 16 m (z −8…+8) | 0 | Parking lanes inside the carriageway |
| Cross street carriageway | 12 m (x +12…+24) | 0 | Full bounds length |
| Main sidewalks | 3 m each side | 0.15 m | Broken at the cross street |
| Cross-street sidewalks | 3 m each side | 0.15 m | Lips are walkable (below 0.45 m step height) |

### E.3 Buildings

| Block | Lots | Heights | Depth |
|---|---|---|---|
| NW (north, west of cross street) | 7 lots, x −50…+9, alley gap at −17…−14 | 8.5 m, with 5.0 m at N2 and N5 | 20 m (z +11…+31) |
| SW (south, west of cross street) | 7 lots, mirror of NW, alley gap at −17…−14 | 8.5 m, with 5.0 m at S3 and S6 | 20 m (z −31…−11) |
| NE (north, east of cross street) | 2 lots, x +27…+50 | 8.5 m (NE1), 12.0 m placeholder (NE2) | 20 m |
| SE (south, east of cross street) | 2 lots | 8.5 m (SE1), 5.0 m (SE2) | 20 m |

Rear service alleys: 4 m (z +31…+35 and z −35…−31), open.

### E.4 Cover

| ID | Position (x, z) | Size (x × y × z) | Cover height |
|---|---|---|---|
| C1 | (+30.0, −7.2) | 4.5 × 1.5 × 1.5 | 1.5 m (parked vehicle, south kerb) |
| C2 | (+6.0, −7.2) | 4.5 × 1.5 × 1.5 | 1.5 m (parked vehicle, south kerb) |
| C3 | (−24.0, −9.5) | 3.0 × 1.2 × 0.6 | 1.2 m (planter, south sidewalk) |
| C4 | (−2.0, +7.2) | 4.5 × 1.5 × 1.5 | 1.5 m (parked vehicle, north kerb) |
| C5 | (−33.0, +7.2) | 4.5 × 1.5 × 1.5 | 1.5 m (parked vehicle, north kerb) |

Cover heights are chosen against the player's eye height (1.65 m standing, 0.95 m crouched). Cover at 1.2 m blocks a crouched view. Cover at 1.5 m also blocks a crouched view, with margin.

### E.5 Encounter markers

| ID | Kind | Position | Size | Yaw |
|---|---|---|---|---|
| P0 | Player spawn | (+38.0, 0, −9.5) | — | 270 (verify sign) |
| OBJ | Trigger | (−40.0, 0, −9.5) | 4.0 × 3.0 × 3.0 | — |
| E1 | Enemy spawn | (−10.0, 0, +9.5) | — | 180 (faces south) |

### E.6 Navigation

Engine `NavGrid` (`engine/enemies/NavGrid.ts`):

- `min` (−50, 0, −35), `max` (+50, **1.1**, +35).
- `cellSize` 0.5 m → 200 × 140 = 28,000 cells.
- `agentWidth` 0.6 m, `agentHeight` 1.7 m (Townie height), `stepHeight` 0.45 m, `maxSlope` 46°.

**Why max.y is 1.1 m.** The grid probes for floors downward from `max.y`. Any surface below `max.y` is read as ground. Cover tops at 1.2 m and 1.5 m would be read as walkable ground if `max.y` were higher. The value must stay below the lowest cover top (1.2 m). The generator checks this.

### E.7 Engine limits that shape this design

- Primitives only: `box`, `ramp`, `stairs`, `prism`. Brush collision is convex.
- **No heightmap terrain.** The docs show none.
- Trigger props with `physics.trigger` are the only objective mechanism. No interaction API exists.
- Enemy states: idle, patrol, investigate, pursue, engage, return.
- Player controller: hull 0.8 m wide, 1.8 m tall, step 0.45 m, jump 1.1 m, crouch 1.1 m, slope 46°.
- Level validation: `validateLevel(definition)` before loading. Test without noclip.

### E.8 Open verifications for graybox

1. Engine yaw sign: confirm that yaw 270 faces −X.
2. Confirm that a `static` prop with `trigger: true` fires once per overlap, and that re-arming on retry is handled in the game layer.
3. Confirm that `NavGrid` treats 0.15 m sidewalk lips as walkable.
4. Confirm that the 1.2 m gaps beside C3 pass the NavGrid body test for an agent 0.6 m wide.

---

## F. Environmental asset requirements (for Comrade Art)

**Constraint.** The engine has no glTF or model import pipeline (`TECHNICAL_SPECIFICATION.md`, lines 180 and 253). The game's `package.json` lists `@babylonjs/loaders`, but no `src/` file imports it. So final models cannot be used in-game yet. Art work for Concept A1 must be **materials, textures, decals, lighting, and sky**, plus a decision on the import path. Art does not model props for this graybox.

| Category | What | Where it belongs | Notes |
|---|---|---|---|
| Facade materials | Two brick tones, painted wood, stucco, with window and door decals | Engine `MaterialDefinition` (procedural patterns, PBR) in the game's level file | Use procedural or cached URL textures via `TextureLibrary` |
| Road and kerb | Asphalt, concrete sidewalk, kerb edge, parking-lane paint | Engine materials | Keep the 0.15 m lip visible |
| Rail embankment | Ballast gravel and steel rail (outside bounds) | Engine materials on the boundary wall | Boundary only, not walkable |
| Vehicle cover | Painted metal, muted colours (no real brands) | Engine materials on the cover boxes | Final models are blocked until an import path is chosen |
| Planter and low wall | Concrete or painted brick | Engine materials | — |
| Decals | Street markings, kerb paint, stencils, fictional shopfront signs (no real business names) | `LevelDefinition.decals` | Keep fictional text clearly fictional |
| Sky and skyline | Painted horizon for the hogback and Spanish Peaks, optional | `PanoramaDefinition` | Avoid implying a real landmark is exact |
| Lighting and fog | Sun, ambient, distance fog | `EnvironmentDefinition` (`fog`, `ambient`, `sun`) | Fog start and end set the sightline feel |
| Props (final) | Vehicles, dumpsters, street furniture | Blocked until a model import path is chosen | Keep primitives for A1 |

Art must not present any real building as historic fact. The NE2 landmark is a placeholder.

---

## G. VR considerations

The engine supports WebGL 2 on desktop. It has **no WebXR or VR support** (checked for `webxr`, `xrSession`, and `immersive-vr`). VR is therefore a future design constraint, not a current deliverable. Dimensions below are chosen so that a VR port would not need to rebuild the layout.

| Item | Value | Basis |
|---|---|---|
| Standing eye height | 1.65 m | Engine default |
| Crouched eye height | 0.95 m | Engine default |
| Player hull | 0.8 m wide, 1.8 m tall | Engine default |
| Step height | 0.45 m | Engine default. Sidewalk lips (0.15 m) are safe |
| Jump | 1.1 m | Engine default. Not used for routes |
| Minimum passage | 1.2 m | Hull plus 0.2 m margin |
| Recommended VR passage | 1.5 m | Gives head and arm room |
| Turning space at spawn | ≥ 2.0 m diameter | P0 has the carriageway to its north |
| Cover height | 1.2 m and 1.5 m | Both block a crouched view |
| Sightline length | Up to 78 m | Long sightlines are comfortable in VR at this scale |

**Specific issues:**

- The 1.2 m gaps beside C3 are the tightest passage. For a VR build, move C3 to the carriageway kerb or widen the gap.
- Detail that depends on fine text (street signs) should be large enough to read at arm's length.
- Do not rely on flat sidewalk lips for fine balance cues in VR. They are 0.15 m and low.

---

## H. Recommendations

1. **Confirm Walsenburg as a candidate only.** The charter leaves the opening location open. This proposal does not decide it.
2. **Verify the geometry.** Check street widths, block depths, and the street layout against county GIS or a survey before naming real streets in the level. The cross-street and block names are not verified.
3. **Rename Walsen Arms Co. or label it fictional.** Do not place it on a historic lot. See C.4.
4. **Keep the enemy identity as a placeholder.** GAMEPLAY_SPEC §6 says the identity is undecided. "Hollowed Townie" is the current prototype name, and should not be treated as final.
5. **Playtest the threat.** E1 pursuit speed (2.7 m/s) is well below player speed (7 m/s). Measure whether the route passes close enough to E1 to matter before changing any values.
6. **Decide the model import path.** The game lists `@babylonjs/loaders` but does not use it. Stage B GLB assets cannot appear in-game until an import path is chosen. This affects Comrade Art's props.
7. **Keep navigation max.y below the lowest cover top.** The rule is set at 1.1 m. Any cover change must update this value.
8. **Handle the labour history carefully.** The 1913–14 strikes and the Ludlow massacre are real and painful. Do not map strikers, companies, or other real groups onto the enemy or any faction. Keep the encounter's fiction neutral, as the charter requires.
9. **Plan VR as a constraint, not a feature.** Keep passages at 1.5 m where possible, and leave room at spawn.
10. **Record what is unverified.** The Huerfano Butte bearing, the Sporleder Hotel status, the rail alignment, and the I-25 rebuild status are all unverified.

---

## Sources

- City of Walsenburg, "Steeped in History": https://www.walsenburg.org/our-history/page/steeped-history
- Spanish Peaks Country, "Walsenburg": https://spanishpeakscountry.com/walsenburg/
- USGS Bulletin 1042-O (Johnson, 1958): https://pubs.usgs.gov/bul/1042o/report.pdf (text from search results; the direct PDF fetch failed)
- City of Walsenburg Comprehensive Plan (2015) and Strategic Plan (2015): https://www.walsenburg.org/media/5301 and https://www.walsenburg.org/media/5256
- Huerfano County transportation memo: https://mccmeetingspublic.blob.core.usgovcloudapi.net/huerfanoco-meet-632e921310814651a0b63616d05624df/ITEM-Attachment-001-630d456715df44ac89769c0b9abcd8ec.pdf
- PeakVisor, Huerfano Butte: https://peakvisor.com/peak/huerfano-butte.html
- geohuerfano blog, Walsen Crag (2018): https://geohuerfano.blogspot.com/2018/04/walsen-crag.html
- Engine docs (read only, `vendor/ethics-i-engine` @ `d11c432`): `docs/LEVEL_CREATION.md`, `docs/ENEMY_CREATION.md`, `TECHNICAL_SPECIFICATION.md`, `engine/enemies/NavGrid.ts`, `engine/player/MovementConfig.ts`, `engine/world/LevelDefinition.ts`
- Project docs: `docs/GAMEPLAY_SPEC.md` (§§6–9), `docs/GAME_CHARTER.md` (§§5, 8)
