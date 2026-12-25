# Walsenburg Concept A1: handoff package

Comrade Game Map Concept A1 (Walsenburg, Colorado). Design and planning only. No level is implemented. See [WALSENBURG_A1_BRIEF.md](WALSENBURG_A1_BRIEF.md) for sections A–H.

## Contents

| Path | What | Editable |
|---|---|---|
| `WALSENBURG_A1_BRIEF.md` | Sections A–H: geography, map, districts, First Contact proposal, graybox spec, Art asset requirements, VR notes, recommendations, sources | Yes (Markdown) |
| `source/build_walsenburg_a1.py` | Generator. Single source for the graybox data. Runs layout checks, then writes the CSV and SVG | Yes (Python 3, stdlib only) |
| `data/graybox_primitives.csv` | Generated primitive list (41 rows): ground, boundary, sidewalks, buildings, cover, spawns, trigger, nav bounds. Metres. | Generated. Edit the script, not the CSV |
| `diagrams/walsenburg_a1_topdown.svg` | Top-down diagram, editable in any vector editor | Yes (SVG) |
| `diagrams/walsenburg_a1_topdown.png` | Raster preview of the SVG, 2000 px wide | Generated |
| `walsenburg-a1-handoff.zip` | Everything above in one archive | Generated |

## Regenerate

```bash
cd docs/level-concepts/walsenburg-a1/source
python3 build_walsenburg_a1.py
```

The script exits non-zero and prints the failures if any check fails. It checks:

- No overlaps between buildings and cover.
- Buildings and cover lie inside the encounter bounds.
- Spawns and the objective trigger are not inside solids.
- The objective trigger does not overlap a building.
- Walkable gaps beside cover C3 are at least 1.2 m.
- Every cover top is above the navigation ceiling (`NAV_MAX_Y` = 1.1 m).

Edit the constants at the top of the script (bounds, heights, cover sizes) and rerun.

The PNG was rendered from the SVG with `@resvg/resvg-js` (npm). Any SVG renderer can regenerate it.

## Conventions

- Units are metres. Y is up. +Z is north on the map, and engine +Z is forward (yaw 0).
- Box position is the centre of the footprint at its base, matching `docs/LEVEL_CREATION.md` in the engine.
- Yaw is in degrees. The sign for yaw 270 (faces west) is **unverified** and must be checked in the engine.
- Geometry is **schematic**. Street widths, lot sizes, and layout are design assumptions, not survey data.

## Limits of this package

- No engine code, no game code, and no level file has been written.
- The engine repository and the Asset Library were not modified.
- The VR notes are design constraints only. The engine has no WebXR support.
- The First Contact encounter is a proposal. Its enemy identity is a placeholder, and no story, faction, or conflict cause is set.
- Items listed as open in the brief (section E.8 and section H) need checking before implementation.
