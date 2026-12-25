#!/usr/bin/env python3
"""Comrade Game Map Concept A1 (Walsenburg, CO) - graybox generator.

Single source for the design data. Running this script writes:
  ../data/graybox_primitives.csv   (the LevelDefinition-style primitive list)
  ../diagrams/walsenburg_a1_topdown.svg (editable top-down diagram)

Conventions (match the Ethics I Engine docs, docs/LEVEL_CREATION.md):
  metres; Y up; +Z is north on the map (yaw 0 = +Z); x east.
  Box position = centre of the footprint at the BASE (y_base), size = (x, y, z).
Stdlib only. Run:  python3 build_walsenburg_a1.py
Geometry is SCHEMATIC. Street widths and lot sizes are design assumptions to be
checked against a survey or the county GIS before any map is treated as accurate.
"""
import csv
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT_CSV = HERE.parent / "data" / "graybox_primitives.csv"
OUT_SVG = HERE.parent / "diagrams" / "walsenburg_a1_topdown.svg"

# ---- Encounter bounds (metres) -------------------------------------------
X_MIN, X_MAX = -50.0, 50.0
Z_MIN, Z_MAX = -35.0, 35.0

SIDEWALK_H = 0.15      # kerb / sidewalk lip, walkable (< 0.45 step height)
BUILD_TALL = 8.5       # two-storey historic-scale frontage
BUILD_LOW = 5.0        # single-storey frontage
COVER_VEHICLE = 1.5    # parked-vehicle sized block
COVER_WALL = 1.2       # planter / low wall; top must be > nav max.y
NAV_MAX_Y = 1.1        # below lowest cover top (1.2) - see README

rows = []   # dicts for the CSV
boxes = []  # (id, group, cx, y0, cz, sx, sy, sz, label, cover_h, fill)


def box(pid, group, cx, cz, sx, sy, sz, y0=0.0, label="", cover_h="", notes="", kind="box"):
    rows.append(dict(
        id=pid, group=group, kind=kind, x=cx, y=y0, z=cz,
        size_x=sx, size_y=sy, size_z=sz, yaw_deg=0,
        cover_height_m=cover_h, notes=notes,
    ))
    boxes.append((pid, group, cx, y0, cz, sx, sy, sz, label, cover_h))


def marker(pid, group, kind, x, z, yaw=0, notes="", sx=0.0, sy=0.0, sz=0.0):
    rows.append(dict(
        id=pid, group=group, kind=kind, x=x, y=0.0, z=z,
        size_x=sx, size_y=sy, size_z=sz, yaw_deg=yaw,
        cover_height_m="", notes=notes,
    ))


# ---- Ground and boundary --------------------------------------------------
box("G00", "ground", 0.0, 0.0, X_MAX - X_MIN, 1.0, Z_MAX - Z_MIN, y0=-1.0,
    label="", notes="Ground slab, top at y=0 (carriageway level)")
box("B-W", "boundary", X_MIN - 0.25, 0.0, 0.5, 3.0, Z_MAX - Z_MIN,
    notes="West boundary (rail embankment stand-in). Invisible-wall or placeholder")
box("B-E", "boundary", X_MAX + 0.25, 0.0, 0.5, 3.0, Z_MAX - Z_MIN,
    notes="East boundary (I-25 side stand-in)")
box("B-N", "boundary", 0.0, Z_MAX + 0.25, X_MAX - X_MIN + 1.0, 3.0, 0.5,
    notes="North boundary (hogback stand-in)")
box("B-S", "boundary", 0.0, Z_MIN - 0.25, X_MAX - X_MIN + 1.0, 3.0, 0.5,
    notes="South boundary (Cucharas bottomland stand-in)")

# ---- Sidewalks ------------------------------------------------------------
# Main Street sidewalks: broken where the cross street crosses (x 9..27).
for pid, zc in (("SW-N-W", 9.5), ("SW-S-W", -9.5)):
    box(pid, "sidewalk", -20.5, zc, 59.0, SIDEWALK_H, 3.0, notes="Main St sidewalk, west of cross street")
for pid, zc in (("SW-N-E", 9.5), ("SW-S-E", -9.5)):
    box(pid, "sidewalk", 38.5, zc, 23.0, SIDEWALK_H, 3.0, notes="Main St sidewalk, east of cross street")
# Cross street sidewalks (x 9..12 and 24..27), both blocks.
for pid, zc in (("SW-X-NW", 23.0), ("SW-X-SW", -23.0)):
    box(pid, "sidewalk", 10.5, zc, 3.0, SIDEWALK_H, 24.0, notes="Cross street sidewalk, west side")
for pid, zc in (("SW-X-NE", 23.0), ("SW-X-SE", -23.0)):
    box(pid, "sidewalk", 25.5, zc, 3.0, SIDEWALK_H, 24.0, notes="Cross street sidewalk, east side")

# ---- Buildings (lot fronts on z 11..31 north, z -31..-11 south) -----------
# Lot list: (id, x0, x1, height, label). Gap at x -17..-14 is Alley A/B (3 m passage).
NW = [("N1", -50, -42, BUILD_TALL), ("N2", -42, -34, BUILD_LOW), ("N3", -34, -26, BUILD_TALL),
      ("N4", -26, -17, BUILD_TALL), ("N5", -14, -7, BUILD_LOW), ("N6", -7, 0, BUILD_TALL),
      ("N7", 0, 9, BUILD_TALL)]
SW = [("S1", -50, -42, BUILD_TALL), ("S2", -42, -34, BUILD_TALL), ("S3", -34, -26, BUILD_LOW),
      ("S4", -26, -17, BUILD_TALL), ("S5", -14, -7, BUILD_TALL), ("S6", -7, 0, BUILD_LOW),
      ("S7", 0, 9, BUILD_TALL)]
for pid, x0, x1, h in NW:
    box("BLD-" + pid, "building", (x0 + x1) / 2, 21.0, x1 - x0, h, 20.0,
        label=f"{pid} {h:g}m", notes="Historic-scale lot, generic massing (not a specific building)")
for pid, x0, x1, h in SW:
    box("BLD-" + pid, "building", (x0 + x1) / 2, -21.0, x1 - x0, h, 20.0,
        label=f"{pid} {h:g}m", notes="Historic-scale lot, generic massing (not a specific building)")
# East blocks: 'civic' placeholder is generic, not a real courthouse footprint.
box("BLD-NE1", "building", 32.75, 21.0, 11.5, BUILD_TALL, 20.0, label="NE1 8.5m",
    notes="Generic frontage")
box("BLD-NE2", "building", 44.25, 21.0, 11.5, 12.0, 20.0, label="NE2 12m landmark",
    notes="Placeholder landmark massing for navigation. Not a real building")
box("BLD-SE1", "building", 32.75, -21.0, 11.5, BUILD_TALL, 20.0, label="SE1 8.5m",
    notes="Generic frontage")
box("BLD-SE2", "building", 44.25, -21.0, 11.5, BUILD_LOW, 20.0, label="SE2 5m",
    notes="Generic frontage")

# ---- Cover ----------------------------------------------------------------
box("C1", "cover", 30.0, -7.2, 4.5, COVER_VEHICLE, 1.5, label="C1", cover_h=COVER_VEHICLE,
    notes="Parked-vehicle block, south kerb. Pre-contact cover")
box("C2", "cover", 6.0, -7.2, 4.5, COVER_VEHICLE, 1.5, label="C2", cover_h=COVER_VEHICLE,
    notes="Parked-vehicle block, south kerb. First cover inside enemy detection")
box("C3", "cover", -24.0, -9.5, 3.0, COVER_WALL, 0.6, label="C3", cover_h=COVER_WALL,
    notes="Planter / low wall on south sidewalk. Leaves 1.2 m gaps each side")
box("C4", "cover", -2.0, 7.2, 4.5, COVER_VEHICLE, 1.5, label="C4", cover_h=COVER_VEHICLE,
    notes="Parked-vehicle block, north kerb")
box("C5", "cover", -33.0, 7.2, 4.5, COVER_VEHICLE, 1.5, label="C5", cover_h=COVER_VEHICLE,
    notes="Parked-vehicle block, north kerb")

# ---- Encounter markers ----------------------------------------------------
marker("P0", "encounter", "spawn", 38.0, -9.5, yaw=270,
       notes="Player spawn, south sidewalk east of cross street. Yaw sign to verify in engine")
marker("OBJ", "encounter", "trigger", -40.0, -9.5, sx=4.0, sy=3.0, sz=3.0,
       notes="Marked destination trigger (physics.trigger). Exactly-once completion in game layer")
marker("E1", "encounter", "spawn", -10.0, 9.5, yaw=180,
       notes="Enemy archetype E1 spawn (placeholder identity). Idle, faces south")
marker("NAV", "navigation", "nav_bounds", 0.0, 0.0,
       sx=X_MAX - X_MIN, sy=NAV_MAX_Y, sz=Z_MAX - Z_MIN,
       notes=f"NavOptions min=({X_MIN},0,{Z_MIN}) max=({X_MAX},{NAV_MAX_Y},{Z_MAX}) "
             f"cellSize=0.5 agentWidth=0.6 agentHeight=1.7 stepHeight=0.45 maxSlope=46")
marker("ENC", "encounter", "level_bounds", 0.0, 0.0,
       sx=X_MAX - X_MIN, sy=3.0, sz=Z_MAX - Z_MIN, notes="Encounter bounds, 100 m x 70 m")


# ---- Checks ---------------------------------------------------------------
def footprint(b):
    _, _, cx, _, cz, sx, _, sz, _, _ = b
    return (cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2)


def overlap(a, b, eps=1e-6):
    ax0, ax1, az0, az1 = footprint(a)
    bx0, bx1, bz0, bz1 = footprint(b)
    return ax0 < bx1 - eps and bx0 < ax1 - eps and az0 < bz1 - eps and bz0 < az1 - eps


def check():
    errors = []
    solids = [b for b in boxes if b[1] in ("building", "cover")]
    for i, a in enumerate(solids):
        for b in solids[i + 1:]:
            if overlap(a, b):
                errors.append(f"overlap {a[0]} / {b[0]}")
    # Cover and buildings must stay inside the bounds.
    for b in boxes:
        x0, x1, z0, z1 = footprint(b)
        if b[1] in ("building", "cover", "sidewalk") and (x0 < X_MIN - 1e-6 or x1 > X_MAX + 1e-6
                                                         or z0 < Z_MIN - 1e-6 or z1 > Z_MAX + 1e-6):
            errors.append(f"outside bounds {b[0]}")
    # Spawns and the trigger must not sit inside a solid.
    points = {r["id"]: (r["x"], r["z"]) for r in rows if r["kind"] in ("spawn", "trigger")}
    for pid, (px, pz) in points.items():
        for b in solids:
            x0, x1, z0, z1 = footprint(b)
            if x0 <= px <= x1 and z0 <= pz <= z1:
                errors.append(f"{pid} inside {b[0]}")
    # Trigger volume footprint must stay on the sidewalk strip (no building overlap).
    trig = [r for r in rows if r["id"] == "OBJ"][0]
    for b in solids:
        x0, x1, z0, z1 = footprint(b)
        tx0, tx1 = trig["x"] - trig["size_x"] / 2, trig["x"] + trig["size_x"] / 2
        tz0, tz1 = trig["z"] - trig["size_z"] / 2, trig["z"] + trig["size_z"] / 2
        if tx0 < x1 and x0 < tx1 and tz0 < z1 and z0 < tz1:
            errors.append(f"OBJ trigger overlaps {b[0]}")
    # Walkable gaps around C3 must be >= 1.2 m (hull 0.8 m plus margin).
    c3 = [b for b in boxes if b[0] == "C3"][0]
    _, _, _, _, cz, _, _, sz, _, _ = c3
    south_gap = (cz - sz / 2) - (-11.0)
    north_gap = (-8.0) - (cz + sz / 2)
    for name, g in (("south", south_gap), ("north", north_gap)):
        if g < 1.2 - 1e-6:
            errors.append(f"C3 {name} gap {g:.2f} m < 1.2 m")
    # Cover tops must sit above the nav ceiling so floor probes never read them as ground.
    for b in boxes:
        if b[9] != "" and b[9] is not None:
            if float(b[9]) <= NAV_MAX_Y:
                errors.append(f"cover {b[0]} top {b[9]} at or below nav max.y {NAV_MAX_Y}")
    return errors


def write_csv():
    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    fields = ["id", "group", "kind", "x", "y", "z", "size_x", "size_y", "size_z",
              "yaw_deg", "cover_height_m", "notes"]
    with open(OUT_CSV, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        w.writeheader()
        for r in rows:
            out = dict(r)
            for k in ("x", "y", "z", "size_x", "size_y", "size_z"):
                out[k] = f"{float(out[k]):.2f}"
            w.writerow(out)


# ---- SVG ------------------------------------------------------------------
PX = 10.0          # pixels per metre
ML, MT = 150, 130  # left / top margin in px


def tx(x):
    return ML + (x - X_MIN) * PX


def ty(z):
    return MT + (Z_MAX - z) * PX


def rect(x0, x1, z0, z1, **attr):
    a = " ".join(f'{k.replace("_", "-")}="{v}"' for k, v in attr.items())
    return (f'<rect x="{tx(x0):.1f}" y="{ty(z1):.1f}" width="{(x1 - x0) * PX:.1f}" '
            f'height="{(z1 - z0) * PX:.1f}" {a}/>')


def text(x, y, s, size=14, anchor="start", weight="normal", fill="#222"):
    s = s.replace("&", "&amp;").replace("<", "&lt;")
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="Helvetica, Arial, sans-serif" '
            f'font-size="{size}" text-anchor="{anchor}" font-weight="{weight}" fill="{fill}">{s}</text>')


def build_svg():
    W = ML + (X_MAX - X_MIN) * PX + 540
    H = MT + (Z_MAX - Z_MIN) * PX + 170
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" '
         f'viewBox="0 0 {W:.0f} {H:.0f}">',
         '<title>Walsenburg Concept A1 - graybox top-down (schematic)</title>',
         '<rect width="100%" height="100%" fill="#fbfaf6"/>']
    # Title block
    o.append(text(ML, 40, "Comrade Game Map Concept A1: Walsenburg, CO (first playable proposal)", 22, weight="bold"))
    o.append(text(ML, 66, "Graybox top-down, 1 px = 0.1 m. SCHEMATIC: street and lot geometry are design "
                          "assumptions, not survey data.", 14, fill="#555"))
    o.append(text(ML, 86, "Encounter bounds 100 m x 70 m. Map north is up. Engine +Z = north, yaw 0 faces north.", 14, fill="#555"))
    # Ground
    o.append(rect(X_MIN, X_MAX, Z_MIN, Z_MAX, fill="#e7e4da", stroke="#333", stroke_width="2"))
    # Carriageways
    o.append(rect(X_MIN, X_MAX, -8, 8, fill="#8d9096"))               # Main St
    o.append(rect(12, 24, Z_MIN, Z_MAX, fill="#8d9096"))              # cross street
    # Sidewalks
    for b in boxes:
        if b[1] == "sidewalk":
            x0, x1, z0, z1 = footprint(b)
            o.append(rect(x0, x1, z0, z1, fill="#cfccc2", stroke="#9b978b", stroke_width="0.6"))
    # Lane markings (dashed centre line)
    o.append(f'<line x1="{tx(X_MIN)+8:.1f}" y1="{ty(0):.1f}" x2="{tx(X_MAX)-8:.1f}" y2="{ty(0):.1f}" '
             f'stroke="#f2e5a0" stroke-width="2" stroke-dasharray="14 10"/>')
    # Buildings
    for b in boxes:
        if b[1] == "building":
            x0, x1, z0, z1 = footprint(b)
            tall = b[6] >= 12.0
            fill = "#b8806a" if b[6] >= 8.5 else "#c9a48f"
            if tall:
                fill = "#9a7a6e"
            o.append(rect(x0, x1, z0, z1, fill=fill, stroke="#5a4036", stroke_width="0.8"))
            cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
            o.append(text(tx(cx), ty(cz) + 5, b[8], 11, anchor="middle", fill="#2b1d17"))
    # Boundary (dashed outline)
    o.append(rect(X_MIN, X_MAX, Z_MIN, Z_MAX, fill="none", stroke="#222", stroke_width="2.5",
                  stroke_dasharray="8 4"))
    # Route A (dashed)
    route = [(38.0, -9.5), (30.0, -9.5), (6.0, -9.5), (-24.0, -9.5), (-40.0, -9.5)]
    pts = " ".join(f"{tx(x):.1f},{ty(z):.1f}" for x, z in route)
    o.append(f'<polyline points="{pts}" fill="none" stroke="#1f7a3a" stroke-width="3" '
             f'stroke-dasharray="10 6"/>')
    o.append(text(tx(20), ty(-3), "Route A (green dashed)", 12, anchor="middle", fill="#1f7a3a", weight="bold"))
    # Cover
    for b in boxes:
        if b[1] == "cover":
            x0, x1, z0, z1 = footprint(b)
            fill = "#5b7086" if b[9] == COVER_VEHICLE else "#a3876a"
            o.append(rect(x0, x1, z0, z1, fill=fill, stroke="#111", stroke_width="1"))
            o.append(text(tx((x0 + x1) / 2), ty((z0 + z1) / 2) + 5, f"{b[0]} {float(b[9]):.1f}m",
                          11, anchor="middle", fill="#fff", weight="bold"))
    # Detection zone of E1 (26 m radius, 110 deg, facing south)
    import math
    ex, ez = -10.0, 9.5
    r = 26.0
    pts_c = [(ex, ez)] + [(ex + r * math.sin(math.radians(a)), ez + r * math.cos(math.radians(a)))
                          for a in range(125, 236, 2)]
    poly = " ".join(f"{tx(x):.1f},{ty(z):.1f}" for x, z in pts_c)
    o.append(f'<polygon points="{poly}" fill="#d9534f" fill-opacity="0.12" stroke="#d9534f" '
             f'stroke-width="1.2" stroke-dasharray="5 4"/>')
    o.append(text(tx(-46), ty(2.5), "E1 cone: 26 m, 110 deg", 12, fill="#a23b36"))
    # Markers
    o.append(f'<circle cx="{tx(38):.1f}" cy="{ty(-9.5):.1f}" r="8" fill="#1f7a3a" stroke="#fff" stroke-width="2"/>')
    o.append(text(tx(38), ty(-9.5) - 14, "P0 spawn", 13, anchor="middle", weight="bold", fill="#1f7a3a"))
    o.append(rect(-42, -38, -11, -8, fill="#f2c94c", stroke="#7a5c00", stroke_width="2", fill_opacity="0.85"))
    o.append(text(tx(-40), ty(-9.5) - 14, "OBJ", 13, anchor="middle", weight="bold", fill="#7a5c00"))
    o.append(f'<polygon points="{tx(-10):.1f},{ty(9.5)-9:.1f} {tx(-10)-8:.1f},{ty(9.5)+6:.1f} '
             f'{tx(-10)+8:.1f},{ty(9.5)+6:.1f}" fill="#d9534f" stroke="#fff" stroke-width="1.5"/>')
    o.append(text(tx(-10), ty(9.5) - 14, "E1 spawn", 13, anchor="middle", weight="bold", fill="#a23b36"))
    # Dimension call-outs
    o.append(text(tx(34), ty(0) - 3, "Main St carriageway 16 m", 12, anchor="middle", fill="#fff", weight="bold"))
    o.append(text(tx(18), ty(-30), "Cross street 12 m", 12, anchor="middle", fill="#fff", weight="bold"))
    o.append(text(tx(-50), ty(35) - 8, "Bounds: x -50..50, z -35..35 (100 x 70 m)", 12, fill="#222"))
    # Scale bar (10 m)
    sbx, sby = tx(-50), ty(-38.5)
    o.append(f'<rect x="{sbx:.1f}" y="{sby:.1f}" width="{10*PX:.1f}" height="6" fill="#222"/>')
    o.append(text(sbx + 10 * PX + 6, sby + 6, "10 m", 12))
    # North arrow
    nx, ny = tx(X_MIN) + 300, ty(Z_MIN) + 6
    o.append(f'<polygon points="{nx:.1f},{ny:.1f} {nx-8:.1f},{ny+30:.1f} {nx+8:.1f},{ny+30:.1f}" fill="#222"/>')
    o.append(text(nx, ny - 6, "N", 16, anchor="middle", weight="bold"))
    # Context panel (not to scale)
    px0 = ML + (X_MAX - X_MIN) * PX + 40
    py0 = MT
    lines = [
        ("Context (off-map, not to scale)", True),
        ("East: I-25 corridor; US 160 and Hwy 10 downtown", False),
        ("West: BNSF / Union Pacific N-S line (alignment verify)", False),
        ("South: Cucharas River bottomland", False),
        ("North: hogback / Walsen Crag dike ridge (steep)", False),
        ("Plan also cites hogbacks south of town (verify)", False),
        ("SW: Spanish Peaks (bearing approx.)", False),
        ("Huerfano Butte ~14 km NE (not in town; sources vary)", False),
        ("", False),
        ("Legend", True),
        ("Green: player spawn (P0)", False),
        ("Yellow: marked destination trigger (OBJ)", False),
        ("Red: enemy archetype E1 spawn (placeholder)", False),
        ("Blue-grey: parked-vehicle cover (1.5 m)", False),
        ("Tan: planter / low wall cover (1.2 m)", False),
        ("Grey: sidewalk lip 0.15 m (walkable)", False),
        ("Dashed black: encounter bounds", False),
        ("", False),
        ("Nav: min (-50,0,-35), max (50,1.1,35), cell 0.5 m", False),
        ("Enemy: agent width 0.6 m, height 1.7 m, step 0.45 m", False),
    ]
    yy = py0
    for s, bold in lines:
        if s:
            o.append(text(px0, yy, s, 13 if bold else 12, weight="bold" if bold else "normal"))
        yy += 19
    o.append("</svg>")
    return "\n".join(o)


def main():
    errors = check()
    if errors:
        print("CHECK FAILED:")
        for e in errors:
            print("  -", e)
        return 1
    write_csv()
    OUT_SVG.parent.mkdir(parents=True, exist_ok=True)
    OUT_SVG.write_text(build_svg(), encoding="utf-8")
    print(f"ok: {len(rows)} rows -> {OUT_CSV.name}; {OUT_SVG.name}")
    print(f"solids: {sum(1 for b in boxes if b[1] in ('building','cover'))} "
          f"(buildings {sum(1 for b in boxes if b[1]=='building')}, cover {sum(1 for b in boxes if b[1]=='cover')})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
