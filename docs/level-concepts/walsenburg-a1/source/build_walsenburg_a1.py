#!/usr/bin/env python3
"""Walsenburg Concept A1.1 - graybox generator (single source for the level data).

Writes, from one layout definition:
  ../../../src/game/levels/walsenburgA1Level.ts   LevelDefinition for the game (generated, do not hand-edit)
  ../data/graybox_primitives.csv                  primitive list (metres)
  ../diagrams/walsenburg_a1_topdown.svg           editable top-down diagram

The v1 layout (Concept A1, 100 x 70 m) is kept as data in ../data/archive/v1_graybox_primitives.csv.
Run with --legacy-v1 to emit the archived v1 layout as a TypeScript fixture (not used by any test;
the output path is tests/validation/walsenburg/levels/walsenburgA1V1Level.ts and is not committed).

Conventions match the Ethics I Engine (docs/LEVEL_CREATION.md): metres, Y up, +Z north (yaw 0),
box position = footprint centre at the base. Yaw is degrees; the engine's yaw sign is verified by
tests/unit/walsenburgA1Validation.test.ts (not assumed here).

Geometry is a design layout, not survey data. Street widths, lot sizes and the street pattern are
assumptions to be checked against county GIS or a survey before the names or proportions are relied on.

Stdlib only:  python3 build_walsenburg_a1.py            (v2, checks run first; non-zero exit on failure)
              python3 build_walsenburg_a1.py --legacy-v1 (emit the v1 test fixture)
"""
import csv
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
DOC = HERE.parent                      # docs/level-concepts/walsenburg-a1
REPO = DOC.parents[2]                  # repository root
OUT_TS = REPO / "src/game/levels/walsenburgA1Level.ts"
OUT_V1_TS = REPO / "tests/validation/walsenburg/levels/walsenburgA1V1Level.ts"
OUT_CSV = DOC / "data/graybox_primitives.csv"
OUT_V1_CSV = DOC / "data/archive/v1_graybox_primitives.csv"
OUT_SVG = DOC / "diagrams/walsenburg_a1_topdown.svg"

# ---- Constants shared with the engine (see docs/GAMEPLAY_SPEC.md, src/game/townie, app.ts) ----
NAV_MAX_Y = 1.1          # NavGrid floor probes start here. Must stay below the lowest cover top (1.2 m).
NAV_CELL = 0.5
AGENT_WIDTH = 0.6        # Townie body width for NavGrid clearance
AGENT_HEIGHT = 1.7       # Townie height
STEP_HEIGHT = 0.45       # engine default and player step height
MAX_SLOPE = 46
PERCEPTION_RANGE = 26.0  # TOWNIE_PERCEPTION.range
PERCEPTION_FOV = 110.0   # TOWNIE_PERCEPTION.fov
PLAYER_HULL_HALF = 0.4   # player hull half width, for trigger overlap

# ---- Layout v2: "Dead-end alley guard" ----------------------------------------
X_MIN, X_MAX = -24.0, 24.0
Z_MIN, Z_MAX = -22.0, 22.0
SIDEWALK_H = 0.15
TALL = 8.5               # two-storey frontage
LOW = 5.0                # single-storey frontage
INTERIOR_CEILING = 3.0   # clear height inside the shop
DOOR_W = 1.5
DOOR_H = 2.2
WALL_T = 0.3
COVER_CAR = 1.5          # parked or stalled vehicle block
COVER_WALL = 1.2         # planter. Must stay above NAV_MAX_Y (1.1 m)

ALLEY_X = (-12.0, -9.0)  # south dead-end alley (objective inside)
ALLEY_Z = (-22.0, -11.0)
OBJ_CENTRE = (-10.5, -17.5)
OBJ_SIZE = (2.4, 3.0, 2.4)
E1_SPAWN = (-7.0, -9.5)  # sidewalk, east of the alley mouth. Leaves the 3 m alley open (enemy hull 0.8 m)
E1_YAW = 90.0            # faces east, toward the approach
P0_SPAWN = (18.0, -9.5)
P0_YAW = 270.0           # faces west, toward the alley


@dataclass
class Prim:
    id: str
    group: str
    kind: str                       # box | prism | trigger | spawn | nav | bounds
    x: float
    y: float
    z: float
    sx: float = 0.0
    sy: float = 0.0
    sz: float = 0.0
    yaw: float = 0.0
    material: str = ""
    cover_h: float = 0.0
    notes: str = ""
    extra: dict = field(default_factory=dict)


def r3(v):
    return round(float(v), 3)


def box(pid, group, cx, cz, sx, sy, sz, y0=0.0, material="", notes="", cover_h=0.0):
    return Prim(pid, group, "box", cx, y0, cz, sx, sy, sz, 0.0, material, cover_h, notes)


def layout_v2():
    p = []
    # Ground and boundary. The slab top (y=0) is carriageway level.
    p.append(box("G00", "ground", 0, 0, X_MAX - X_MIN, 1.0, Z_MAX - Z_MIN, y0=-1.0, material="asphalt",
                 notes="Ground slab. Top at y=0 is carriageway level"))
    bh = 3.0
    p.append(box("B-W", "boundary", X_MIN - 0.25, 0, 0.5, bh, Z_MAX - Z_MIN + 0.5, material="boundary",
                 notes="West edge. Rail-side stand-in, not walkable"))
    p.append(box("B-E", "boundary", X_MAX + 0.25, 0, 0.5, bh, Z_MAX - Z_MIN + 0.5, material="boundary",
                 notes="East edge. I-25-side stand-in"))
    p.append(box("B-N", "boundary", 0, Z_MAX + 0.25, X_MAX - X_MIN + 1.0, bh, 0.5, material="boundary",
                 notes="North edge"))
    p.append(box("B-S", "boundary", 0, Z_MIN - 0.25, X_MAX - X_MIN + 1.0, bh, 0.5, material="boundary",
                 notes="South edge"))

    # Sidewalks, full width. Raised 0.15 m, walkable (below the 0.45 m step height).
    p.append(box("SW-N", "sidewalk", 0, 9.5, X_MAX - X_MIN, SIDEWALK_H, 3.0, material="sidewalk",
                 notes="North Main St sidewalk"))
    p.append(box("SW-S", "sidewalk", 0, -9.5, X_MAX - X_MIN, SIDEWALK_H, 3.0, material="sidewalk",
                 notes="South Main St sidewalk"))

    # North frontage, z 11..22. Alcoves at x -14..-11 and -2..+1 are dead ends.
    p.append(box("N1", "building", -19.0, 16.5, 10.0, TALL, 11.0, material="brick-a", notes="Two-storey frontage"))
    p.append(box("N2", "building", -6.5, 16.5, 9.0, LOW, 11.0, material="stucco", notes="Single-storey frontage"))
    # N3: a small shop with one door and a 3.0 m ceiling. Built as a solid mass over a hollow shell.
    p.append(box("N3-ROOF", "building", 6.5, 16.5, 11.0, TALL - INTERIOR_CEILING, 11.0, y0=INTERIOR_CEILING,
                 material="brick-b", notes="Shop roof and upper mass"))
    p.append(box("N3-WL", "interior", 1.0 + WALL_T / 2, 16.5, WALL_T, INTERIOR_CEILING, 10.4, material="interior",
                 notes="Shop west wall"))
    p.append(box("N3-WR", "interior", 12.0 - WALL_T / 2, 16.5, WALL_T, INTERIOR_CEILING, 10.4, material="interior",
                 notes="Shop east wall"))
    p.append(box("N3-WB", "interior", 6.5, 22.0 - WALL_T / 2, 11.0, INTERIOR_CEILING, WALL_T, material="interior",
                 notes="Shop back wall (no door)"))
    p.append(box("N3-WF1", "interior", 3.0 + 0.0, 11.0 + WALL_T / 2, 4.0, INTERIOR_CEILING, WALL_T, material="interior",
                 notes="Shop front wall, west of door"))
    p.append(box("N3-WF2", "interior", 9.25, 11.0 + WALL_T / 2, 5.5, INTERIOR_CEILING, WALL_T, material="interior",
                 notes="Shop front wall, east of door"))
    p.append(box("N3-LINTEL", "interior", 5.75, 11.0 + WALL_T / 2, DOOR_W, INTERIOR_CEILING - DOOR_H, WALL_T,
                 y0=DOOR_H, material="interior", notes="Lintel over door"))
    p.append(box("N4", "building", 18.0, 16.5, 12.0, TALL, 11.0, material="brick-a", notes="Two-storey frontage"))

    # South frontage, z -22..-11. The alley at x -12..-9 is the dead end that holds the objective.
    p.append(box("S1", "building", -18.0, -16.5, 12.0, LOW, 11.0, material="brick-b", notes="Single-storey frontage"))
    p.append(box("S2", "building", -4.5, -16.5, 9.0, TALL, 11.0, material="brick-a", notes="Two-storey frontage"))
    p.append(box("S3", "building", 4.0, -16.5, 8.0, LOW, 11.0, material="stucco", notes="Single-storey frontage"))
    p.append(box("S4", "building", 17.5, -16.5, 13.0, TALL, 11.0, material="brick-a", notes="Two-storey frontage"))

    # Cover. Stalled vehicles sit in the carriageway, planters on the sidewalk, parked car on north kerb.
    p.append(box("C1", "cover", 12.0, -3.0, 4.5, COVER_CAR, 1.5, material="cover-vehicle", cover_h=COVER_CAR,
                 notes="Stalled vehicle, carriageway"))
    p.append(box("C2", "cover", -2.5, -3.0, 4.5, COVER_CAR, 1.5, material="cover-vehicle", cover_h=COVER_CAR,
                 notes="Stalled vehicle, carriageway"))
    p.append(box("C3", "cover", 4.0, -9.5, 3.0, COVER_WALL, 0.6, material="cover-wall", cover_h=COVER_WALL,
                 notes="Planter, south sidewalk. 1.2 m gaps each side"))
    p.append(box("C4", "cover", 4.5, 7.2, 4.5, COVER_CAR, 1.5, material="cover-vehicle", cover_h=COVER_CAR,
                 notes="Parked vehicle, north kerb"))

    # Objective marker pillar, in the back corner of the dead-end alley. Collidable.
    p.append(Prim("MARK", "marker", "prism", -11.5, 0.0, -21.0, sx=0.3, sy=12.0, sz=0.3, material="marker",
                  notes="Tall marker, visible above roof line", extra={"sides": 8, "height": 12.0, "radius": 0.15}))

    # Encounter markers.
    p.append(Prim("P0", "encounter", "spawn", P0_SPAWN[0], 0.0, P0_SPAWN[1], yaw=P0_YAW,
                  notes="Player spawn, south sidewalk, faces the alley", extra={"spawn_id": "start"}))
    p.append(Prim("E1", "encounter", "spawn", E1_SPAWN[0], 0.0, E1_SPAWN[1], yaw=E1_YAW,
                  notes="Enemy archetype E1 spawn. Placeholder identity. Guards the alley mouth",
                  extra={"spawn_id": "enemy-e1"}))
    p.append(Prim("OBJ", "encounter", "trigger", OBJ_CENTRE[0], 0.0, OBJ_CENTRE[1],
                  sx=OBJ_SIZE[0], sy=OBJ_SIZE[1], sz=OBJ_SIZE[2], material="objective",
                  notes="Objective trigger, back of dead-end alley. Exactly-once in game layer",
                  extra={"tags": ["objective"]}))
    p.append(Prim("NAV", "navigation", "nav", 0.0, 0.0, 0.0,
                  sx=X_MAX - X_MIN, sy=NAV_MAX_Y, sz=Z_MAX - Z_MIN,
                  notes="NavGrid bounds, see NAV_OPTIONS",
                  extra={"min": (X_MIN, 0.0, Z_MIN), "max": (X_MAX, NAV_MAX_Y, Z_MAX)}))
    return p


# ---- Legacy v1 (archived CSV) -------------------------------------------------
V1_MATERIAL = {"ground": "asphalt", "sidewalk": "sidewalk", "building": "brick-a",
               "cover": "cover-vehicle", "boundary": "boundary", "encounter": "", "navigation": ""}


def load_v1():
    prims = []
    with open(OUT_V1_CSV, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            kind = row["kind"]
            g = row["group"]
            x, y, z = float(row["x"]), float(row["y"]), float(row["z"])
            sx, sy, sz = float(row["size_x"]), float(row["size_y"]), float(row["size_z"])
            pid = row["id"]
            if kind == "box":
                mat = V1_MATERIAL.get(g, "brick-a")
                if g == "cover" and sy < 1.3:
                    mat = "cover-wall"
                cov = float(row["cover_height_m"]) if row["cover_height_m"] else 0.0
                prims.append(Prim(pid, g, "box", x, y, z, sx, sy, sz, 0.0, mat, cov, row["notes"]))
            elif kind == "spawn":
                prims.append(Prim(pid, "encounter", "spawn", x, y, z, yaw=float(row["yaw_deg"]),
                                  notes=row["notes"],
                                  extra={"spawn_id": {"P0": "start", "E1": "enemy-e1"}[pid]}))
            elif kind == "trigger":
                prims.append(Prim(pid, "encounter", "trigger", x, y, z, sx, sy, sz, 0.0, "objective",
                                  notes=row["notes"], extra={"tags": ["objective"]}))
            elif kind == "nav_bounds":
                prims.append(Prim(pid, "navigation", "nav", x, y, z, sx, sy, sz, notes=row["notes"],
                                  extra={"min": (x - sx / 2, 0.0, z - sz / 2), "max": (x + sx / 2, sy, z + sz / 2)}))
    return prims


# ---- Checks -----------------------------------------------------------------
def aabb(p):
    if p.kind == "prism":
        r = p.extra.get("radius", 0.15)
        return (p.x - r, p.x + r, p.y, p.y + p.extra.get("height", p.sy), p.z - r, p.z + r)
    return (p.x - p.sx / 2, p.x + p.sx / 2, p.y, p.y + p.sy, p.z - p.sz / 2, p.z + p.sz / 2)


def overlap3(a, b, eps=1e-6):
    ax0, ax1, ay0, ay1, az0, az1 = aabb(a)
    bx0, bx1, by0, by1, bz0, bz1 = aabb(b)
    return (ax0 < bx1 - eps and bx0 < ax1 - eps and ay0 < by1 - eps and by0 < ay1 - eps
            and az0 < bz1 - eps and bz0 < az1 - eps)


def point_in_solid(px, pz, solids, y=0.0):
    for s in solids:
        x0, x1, y0, y1, z0, z1 = aabb(s)
        if x0 <= px <= x1 and z0 <= pz <= z1 and y0 <= y < y1 - 0.01:
            return s
    return None


def check_v2(prims):
    errors = []
    solids = [p for p in prims if p.group in ("building", "cover", "interior", "marker")]
    for i, a in enumerate(solids):
        for b in solids[i + 1:]:
            if overlap3(a, b):
                errors.append(f"overlap {a.id} / {b.id}")
    for p in prims:
        if p.group in ("building", "cover", "interior", "sidewalk"):
            x0, x1, _, _, z0, z1 = aabb(p)
            if x0 < X_MIN - 1e-6 or x1 > X_MAX + 1e-6 or z0 < Z_MIN - 1e-6 or z1 > Z_MAX + 1e-6:
                errors.append(f"outside bounds {p.id}")
    by = {p.id: p for p in prims}
    # Spawns and objective: clear of solids, on the expected surfaces.
    for sid in ("P0", "E1"):
        s = by[sid]
        if point_in_solid(s.x, s.z, solids):
            errors.append(f"{sid} spawn inside a solid")
    if not (9.5 - 1.5 <= by["P0"].z <= 9.5 + 1.5 or -11 <= by["P0"].z <= -8):
        errors.append("P0 not on a sidewalk strip")
    if not (-11 <= by["E1"].z <= -8):
        errors.append("E1 not on the south sidewalk strip")
    obj = by["OBJ"]
    if overlap3(obj, by["MARK"]):
        errors.append("OBJ overlaps marker")
    for s in solids:
        if overlap3(obj, s):
            errors.append(f"OBJ trigger overlaps {s.id}")
    ax0, ax1 = ALLEY_X
    az0, az1 = ALLEY_Z
    if not (ax0 <= obj.x - obj.sx / 2 and obj.x + obj.sx / 2 <= ax1 and az0 <= obj.z - obj.sz / 2 and obj.z + obj.sz / 2 <= az1):
        errors.append("OBJ not inside the dead-end alley")
    # Navigation: sidewalk lips walkable, cover tops above the nav ceiling.
    for c in [p for p in prims if p.group == "cover"]:
        if c.cover_h <= NAV_MAX_Y:
            errors.append(f"cover {c.id} top {c.cover_h} at or below nav max.y {NAV_MAX_Y}")
    if by["NAV"].sy != NAV_MAX_Y:
        errors.append("nav max.y mismatch")
    # Passage widths: the C3 gaps, the alley, the shop door.
    c3 = by["C3"]
    south_gap = (c3.z - c3.sz / 2) - (-11.0)
    north_gap = (-8.0) - (c3.z + c3.sz / 2)
    for name, g in (("south", south_gap), ("north", north_gap)):
        if g < 1.2 - 1e-6:
            errors.append(f"C3 {name} gap {g:.2f} m < 1.2 m")
    if ALLEY_X[1] - ALLEY_X[0] < 2.4:
        errors.append("alley narrower than 2.4 m")
    if DOOR_W < 1.2 or DOOR_H < 2.0:
        errors.append("shop door too small for the hull")
    if INTERIOR_CEILING < 2.8:
        errors.append("shop ceiling below 2.8 m")
    return errors


# ---- Output: CSV ------------------------------------------------------------
CSV_FIELDS = ["id", "group", "kind", "x", "y", "z", "size_x", "size_y", "size_z", "yaw_deg",
              "material", "cover_height_m", "notes"]


def write_csv(prims, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
        w.writeheader()
        for p in prims:
            w.writerow({
                "id": p.id, "group": p.group, "kind": p.kind,
                "x": f"{p.x:.3f}", "y": f"{p.y:.3f}", "z": f"{p.z:.3f}",
                "size_x": f"{p.sx:.3f}", "size_y": f"{p.sy:.3f}", "size_z": f"{p.sz:.3f}",
                "yaw_deg": f"{p.yaw:g}", "material": p.material,
                "cover_height_m": f"{p.cover_h:.2f}" if p.cover_h else "", "notes": p.notes,
            })


# ---- Output: TypeScript LevelDefinition --------------------------------------
MATERIALS = {
    "asphalt": ("#4b5057", "#2d3238", "grid"),
    "sidewalk": ("#b9b5a9", "#8a8679", "plain"),
    "brick-a": ("#8a5a48", "#4a2f25", "plain"),
    "brick-b": ("#7a4f40", "#3e2a22", "plain"),
    "stucco": ("#c9b79b", "#8d7d68", "plain"),
    "interior": ("#e7e2d6", "#a79f8d", "plain"),
    "cover-vehicle": ("#5b7086", "#2f3d4c", "plain"),
    "cover-wall": ("#a3876a", "#5e4a36", "plain"),
    "boundary": ("#2b2f35", "#15181c", "plain"),
    "marker": ("#e6b949", "#7a5c00", "solid"),
    "objective": ("#f2c94c", "#7a5c00", "solid"),
}


def ts_vec(x, y, z):
    return f"vec3({r3(x)}, {r3(y)}, {r3(z)})"


def emit_ts(prims, path, const_name, level_id, level_name, import_prefix, notes):
    spawns = [p for p in prims if p.kind == "spawn"]
    triggers = [p for p in prims if p.kind == "trigger"]
    nav = [p for p in prims if p.kind == "nav"]
    solids = [p for p in prims if p.kind in ("box", "prism") and p.group not in ("navigation",)]
    used = sorted({p.material for p in solids + triggers if p.material})
    mats = []
    for name in used:
        if name not in MATERIALS:
            raise SystemExit(f"no material definition for {name}")
        color, accent, pattern = MATERIALS[name]
        mats.append(f"    '{name}': {{ color: '{color}', accent: '{accent}', pattern: '{pattern}' }},")
    out = []
    out.append("// GENERATED by docs/level-concepts/walsenburg-a1/source/build_walsenburg_a1.py. Do not hand-edit.")
    out.append("// " + notes)
    out.append(f"import {{ vec3, type LevelDefinition }} from '{import_prefix}vendor/ethics-i-engine/engine/index.ts';")
    out.append("")
    out.append(f"export const {const_name}: LevelDefinition = {{")
    out.append(f"  id: '{level_id}',")
    out.append(f"  name: '{level_name}',")
    out.append("  killY: -10,")
    out.append("  environment: {")
    out.append("    skyZenith: '#24354b',")
    out.append("    skyHorizon: '#9db0c4',")
    out.append("    sun: { direction: vec3(-0.6, -0.8, 0.45), color: '#fff1d6', intensity: 2.1 },")
    out.append("    ambient: { sky: '#a2b8ce', ground: '#313842', intensity: 0.85 },")
    out.append("  },")
    out.append("  materials: {")
    out.extend(mats)
    out.append("  },")
    out.append("  spawns: [")
    for s in spawns:
        out.append(f"    {{ id: '{s.extra['spawn_id']}', position: {ts_vec(s.x, s.y, s.z)}, yaw: {s.yaw:g} }},")
    out.append("  ],")
    out.append("  pieces: [")
    for p in solids:
        if p.kind == "box":
            out.append(f"    {{ kind: 'box', name: '{p.id} {p.notes[:60].replace(chr(39), '')}', material: '{p.material}', "
                       f"position: {ts_vec(p.x, p.y, p.z)}, size: {ts_vec(p.sx, p.sy, p.sz)} }},")
        else:
            out.append(f"    {{ kind: 'prism', name: '{p.id}', material: '{p.material}', "
                       f"position: {ts_vec(p.x, p.y, p.z)}, sides: {p.extra['sides']}, height: {r3(p.extra['height'])}, "
                       f"radius: {r3(p.extra['radius'])} }},")
    out.append("  ],")
    out.append("  props: [")
    for t in triggers:
        out.append(f"    {{ kind: 'box', name: '{t.id} trigger', material: '{t.material}', "
                   f"position: {ts_vec(t.x, t.y, t.z)}, size: {ts_vec(t.sx, t.sy, t.sz)}, "
                   f"tags: ['objective'], physics: {{ motion: 'static', trigger: true }} }},")
    out.append("  ],")
    out.append("};")
    out.append("")
    if nav:
        n = nav[0]
        mn, mx = n.extra["min"], n.extra["max"]
        out.append(f"/** NavGrid options for the graybox. Pass to EnemySystem.buildNavigation(). */")
        out.append(f"export const {const_name.replace('_LEVEL', '_NAV_OPTIONS')} = {{")
        out.append(f"  min: {ts_vec(*mn)},")
        out.append(f"  max: {ts_vec(*mx)},")
        out.append(f"  cellSize: {NAV_CELL},")
        out.append(f"  agentWidth: {AGENT_WIDTH},")
        out.append(f"  agentHeight: {AGENT_HEIGHT},")
        out.append(f"  stepHeight: {STEP_HEIGHT},")
        out.append(f"  maxSlope: {MAX_SLOPE},")
        out.append("};")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(out) + "\n", encoding="utf-8")


# ---- Output: SVG ------------------------------------------------------------
PX = 14.0
ML, MT = 150, 150


def build_svg(prims):
    def tx(x):
        return ML + (x - X_MIN) * PX

    def ty(z):
        return MT + (Z_MAX - z) * PX

    W = ML + (X_MAX - X_MIN) * PX + 430
    H = MT + (Z_MAX - Z_MIN) * PX + 130
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" viewBox="0 0 {W:.0f} {H:.0f}">',
         "<title>Walsenburg Concept A1.1 - graybox top-down (schematic)</title>",
         '<rect width="100%" height="100%" fill="#fbfaf6"/>']

    def txt(x, y, s, size=14, anchor="start", weight="normal", fill="#222"):
        s = s.replace("&", "&amp;").replace("<", "&lt;")
        return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="Helvetica, Arial, sans-serif" font-size="{size}" '
                f'text-anchor="{anchor}" font-weight="{weight}" fill="{fill}">{s}</text>')

    def rect(x0, x1, z0, z1, **a):
        at = " ".join(f'{k.replace("_", "-")}="{v}"' for k, v in a.items())
        return (f'<rect x="{tx(x0):.1f}" y="{ty(z1):.1f}" width="{(x1 - x0) * PX:.1f}" '
                f'height="{(z1 - z0) * PX:.1f}" {at}/>')

    o.append(txt(ML, 40, "Comrade Game Map Concept A1.1: Walsenburg, CO (dead-end alley guard)", 22, weight="bold"))
    o.append(txt(ML, 66, "Graybox top-down, 1 m = 14 px. SCHEMATIC: streets and lots are design assumptions, not survey data.",
                 14, fill="#555"))
    o.append(txt(ML, 86, f"Encounter bounds {X_MAX - X_MIN:g} x {Z_MAX - Z_MIN:g} m. Map north is up. "
                         "Engine yaw 0 faces north.", 14, fill="#555"))
    o.append(rect(X_MIN, X_MAX, Z_MIN, Z_MAX, fill="#e7e4da", stroke="#333", stroke_width="2"))
    o.append(rect(X_MIN, X_MAX, -8, 8, fill="#8d9096"))
    for p in prims:
        if p.group == "sidewalk":
            x0, x1, _, _, z0, z1 = aabb(p)
            o.append(rect(x0, x1, z0, z1, fill="#cfccc2", stroke="#9b978b", stroke_width="0.6"))
    o.append(f'<line x1="{tx(X_MIN) + 8:.1f}" y1="{ty(0):.1f}" x2="{tx(X_MAX) - 8:.1f}" y2="{ty(0):.1f}" '
             f'stroke="#f2e5a0" stroke-width="2" stroke-dasharray="14 10"/>')
    # Alley and alcove floors, drawn as a lighter tone so the dead ends read.
    o.append(rect(ALLEY_X[0], ALLEY_X[1], ALLEY_Z[0], ALLEY_Z[1], fill="#dcd6c6", stroke="none"))
    for p in prims:
        if p.group == "building":
            x0, x1, _, _, z0, z1 = aabb(p)
            fill = "#b8806a" if p.material == "brick-a" else ("#c9a48f" if p.material == "stucco" else "#a86f5c")
            o.append(rect(x0, x1, z0, z1, fill=fill, stroke="#5a4036", stroke_width="0.8"))
            o.append(txt(tx((x0 + x1) / 2), ty((z0 + z1) / 2) + 5, f"{p.id} {p.sy:g}m", 11, anchor="middle",
                         fill="#2b1d17"))
    for p in prims:
        if p.group == "interior":
            x0, x1, _, _, z0, z1 = aabb(p)
            o.append(rect(x0, x1, z0, z1, fill="#3a3a3a", stroke="none"))
    o.append(rect(X_MIN, X_MAX, Z_MIN, Z_MAX, fill="none", stroke="#222", stroke_width="2.5", stroke_dasharray="8 4"))
    for p in prims:
        if p.group == "cover":
            x0, x1, _, _, z0, z1 = aabb(p)
            fill = "#5b7086" if p.cover_h >= COVER_CAR else "#a3876a"
            o.append(rect(x0, x1, z0, z1, fill=fill, stroke="#111", stroke_width="1"))
            if p.cover_h >= COVER_CAR:
                o.append(txt(tx((x0 + x1) / 2), ty((z0 + z1) / 2) + 4, f"{p.id} {p.cover_h:.1f}m", 10, anchor="middle",
                             fill="#fff", weight="bold"))
            else:  # low planter: label above it, dark text, so it does not spill off the 0.6 m block
                o.append(txt(tx((x0 + x1) / 2), ty(z1) - 5, f"{p.id} {p.cover_h:.1f}m", 10, anchor="middle",
                             fill="#2b1d17", weight="bold"))
    # Sightline cone of E1 (26 m, 110 degrees, facing its yaw)
    e1 = [p for p in prims if p.id == "E1"][0]
    pts = [(e1.x, e1.z)]
    for a in range(-55, 56, 2):
        bearing = math.radians(e1.yaw + a)            # compass: yaw 0 = +Z (north), yaw 90 = +X (east)
        pts.append((e1.x + PERCEPTION_RANGE * math.sin(bearing), e1.z + PERCEPTION_RANGE * math.cos(bearing)))
    poly = " ".join(f"{tx(x):.1f},{ty(z):.1f}" for x, z in pts)
    o.append(f'<polygon points="{poly}" fill="#d9534f" fill-opacity="0.10" stroke="#d9534f" stroke-width="1.2" '
             f'stroke-dasharray="5 4"/>')
    o.append(txt(tx(-22), ty(-1.5), "E1 sight cone 26 m, 110 deg", 12, fill="#a23b36"))
    # Markers
    p0 = [p for p in prims if p.id == "P0"][0]
    o.append(f'<circle cx="{tx(p0.x):.1f}" cy="{ty(p0.z):.1f}" r="8" fill="#1f7a3a" stroke="#fff" stroke-width="2"/>')
    o.append(txt(tx(p0.x), ty(p0.z) - 14, "P0 start", 13, anchor="middle", weight="bold", fill="#1f7a3a"))
    obj = [p for p in prims if p.id == "OBJ"][0]
    o.append(rect(obj.x - obj.sx / 2, obj.x + obj.sx / 2, obj.z - obj.sz / 2, obj.z + obj.sz / 2,
                  fill="#f2c94c", stroke="#7a5c00", stroke_width="2", fill_opacity="0.9"))
    o.append(txt(tx(obj.x), ty(obj.z) + 4, "OBJ", 12, anchor="middle", weight="bold", fill="#5a4300"))
    o.append(f'<circle cx="{tx(e1.x):.1f}" cy="{ty(e1.z):.1f}" r="8" fill="#d9534f" stroke="#fff" stroke-width="2"/>')
    o.append(txt(tx(e1.x), ty(e1.z) - 14, "E1 guard", 13, anchor="middle", weight="bold", fill="#a23b36"))
    # Route preview (the scripted walk used by the simulation)
    route = [(P0_SPAWN[0], P0_SPAWN[1]), (15.0, -6.0), (-3.0, -6.0), (-8.6, -8.0), (-9.6, -10.6), (-10.5, -13.5), (obj.x, obj.z)]
    rpts = " ".join(f"{tx(x):.1f},{ty(z):.1f}" for x, z in route)
    o.append(f'<polyline points="{rpts}" fill="none" stroke="#1f7a3a" stroke-width="3" stroke-dasharray="10 6"/>')
    o.append(txt(tx(14), ty(-5.0), "Direct route, ~36 m", 12, anchor="middle", fill="#1f7a3a", weight="bold"))
    # Scale bar and north arrow
    sbx, sby = tx(X_MIN), ty(Z_MIN) + 36
    o.append(f'<rect x="{sbx:.1f}" y="{sby:.1f}" width="{10 * PX:.1f}" height="6" fill="#222"/>')
    o.append(txt(sbx + 10 * PX + 6, sby + 6, "10 m", 12))
    nx, ny = tx(X_MIN) + 330, ty(Z_MIN) + 36
    o.append(f'<polygon points="{nx:.1f},{ny:.1f} {nx - 8:.1f},{ny + 30:.1f} {nx + 8:.1f},{ny + 30:.1f}" fill="#222"/>')
    o.append(txt(nx, ny - 6, "N", 16, anchor="middle", weight="bold"))
    # Legend and context
    px0 = ML + (X_MAX - X_MIN) * PX + 36
    lines = [
        ("Layout (schematic)", True),
        ("Dead-end alley S: objective at its back", False),
        ("Guard E1 at the alley mouth", False),
        ("Two-storey and single-storey frontages", False),
        ("Shop N3: one door, 3.0 m ceiling", False),
        ("Alcoves N and S: dead ends", False),
        ("", False),
        ("Legend", True),
        ("Green: player start (P0)", False),
        ("Yellow: objective trigger (OBJ)", False),
        ("Red: enemy E1 spawn (placeholder)", False),
        ("Red dashed: E1 sight cone (26 m, 110 deg)", False),
        ("Blue-grey: vehicle cover 1.5 m", False),
        ("Tan: planter cover 1.2 m", False),
        ("Dark: shop interior walls", False),
        ("", False),
        ("Context (off-map, not to scale)", True),
        ("East: I-25 corridor (outside)", False),
        ("West: BNSF / UP line (verify)", False),
        ("South and north: hogback / river (verify)", False),
    ]
    yy = MT
    for s, bold in lines:
        if s:
            o.append(txt(px0, yy, s, 13 if bold else 12, weight="bold" if bold else "normal"))
        yy += 19
    o.append("</svg>")
    return "\n".join(o)


def main(argv):
    if "--legacy-v1" in argv:
        prims = load_v1()
        emit_ts(prims, OUT_V1_TS, "WALSENBURG_A1_V1_LEVEL", "walsenburg-a1-v1", "Walsenburg A1 v1 (archived)",
                "../../../../", "Archived Concept A1 layout (100 x 70 m), kept as an engine test fixture.")
        print(f"ok: legacy v1 fixture -> {OUT_V1_TS.relative_to(REPO)}")
        return 0
    prims = layout_v2()
    errors = check_v2(prims)
    if errors:
        print("CHECK FAILED:")
        for e in errors:
            print("  -", e)
        return 1
    write_csv(prims, OUT_CSV)
    emit_ts(prims, OUT_TS, "WALSENBURG_A1_LEVEL", "walsenburg-a1", "Walsenburg A1.1 (graybox)",
            "../../../", "Graybox for the Walsenburg A1.1 validation. Geometry is schematic. See docs/level-concepts/walsenburg-a1.")
    OUT_SVG.parent.mkdir(parents=True, exist_ok=True)
    OUT_SVG.write_text(build_svg(prims), encoding="utf-8")
    print(f"ok: {len(prims)} primitives -> {OUT_CSV.relative_to(REPO)}, {OUT_TS.relative_to(REPO)}, {OUT_SVG.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
