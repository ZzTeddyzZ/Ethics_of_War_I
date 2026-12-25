"""Hollowed Townie — fictional, human-derived figure (M1.2 Stage B prototype).

Builds the body from lofted limb and torso sections, sculpts the head, adds clothing shells and
scar/pit geometry, binds a 20-bone rig with computed skin weights, keys six clips plus a joint test,
then saves the .blend and exports the GLB.

Conventions: metres; Blender Z-up; the figure faces -Y (Blender front). Left = +X, right = -X.
Run: BLENDER_BIN=... assets/tools/blender/run_blender.sh <this file>   (see README)
"""
import bpy
import math
import os
import sys

import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ASSET = os.path.abspath(os.path.join(HERE, ".."))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", "..", "..", "tools", "blender")))
import common as C  # noqa: E402

TEX = os.path.join(ASSET, "textures")
C.reset_scene()
C.ensure_dir(TEX)
RNG = np.random.default_rng(1930)

# ---------------- textures for clothing (generated) ----------------
def weave_normal(path, size, seed, pitch):
    y, x = np.mgrid[0:size, 0:size] / size
    h = 0.5 * (np.sin(2 * np.pi * x * pitch) + np.sin(2 * np.pi * y * pitch))
    h += 0.25 * C._noise(size, seed, 1.5)
    return C.write_png(path, C.normal_map_from_height(h, 0.9))

def cloth_colour(path, size, seed, base, var):
    n = 0.6 * C._noise(size, seed, 10.0) + 0.4 * C._noise(size, seed + 3, 1.2)
    r = np.clip(base[0] + var * n, 0, 1)
    g = np.clip(base[1] + var * n, 0, 1)
    b = np.clip(base[2] + var * n, 0, 1)
    return C.write_png(path, np.dstack([r, g, b, np.ones_like(r)]))

weave_normal(os.path.join(TEX, "canvas_normal.png"), 512, 5, 96)
cloth_colour(os.path.join(TEX, "canvas_colour.png"), 512, 6, (0.36, 0.30, 0.20), 0.05)
weave_normal(os.path.join(TEX, "denim_normal.png"), 512, 7, 128)
cloth_colour(os.path.join(TEX, "denim_colour.png"), 512, 8, (0.13, 0.16, 0.21), 0.03)

# ---------------- materials ----------------
M = {}
M["skin"] = C.pbr_material("Skin (weathered)", (1, 1, 1), roughness=0.62, vertex_color=True)
M["sclera"] = C.pbr_material("Eye (dull)", (0.52, 0.5, 0.46), roughness=0.25)
M["iris"] = C.pbr_material("Iris (clouded)", (0.06, 0.07, 0.07), roughness=0.3)
M["mouth"] = C.pbr_material("Mouth cavity", (0.05, 0.02, 0.02), roughness=0.8)
M["hair"] = C.pbr_material("Hair (thin)", (0.14, 0.12, 0.10), roughness=0.7)
M["shirt"] = C.pbr_material("Shirt (worn)", (0.42, 0.41, 0.37), roughness=0.85)
M["canvas"] = C.pbr_material("Work jacket canvas", (0.36, 0.30, 0.20), roughness=0.82,
                             base_color_tex=os.path.join(TEX, "canvas_colour.png"),
                             normal_tex=os.path.join(TEX, "canvas_normal.png"), normal_strength=0.5)
M["denim"] = C.pbr_material("Trousers (dark denim)", (0.13, 0.16, 0.21), roughness=0.8,
                            base_color_tex=os.path.join(TEX, "denim_colour.png"),
                            normal_tex=os.path.join(TEX, "denim_normal.png"), normal_strength=0.4)
M["boot"] = C.pbr_material("Work boot leather", (0.07, 0.055, 0.045), roughness=0.55)
M["sole"] = C.pbr_material("Boot sole", (0.04, 0.04, 0.04), roughness=0.9)

# ---------------- rig (rest pose is already hunched) ----------------
BONES = {
    # name: (head, tail, parent)
    "Root": ((0, 0, 0.0), (0, 0, 0.06), None),
    "Pelvis": ((0, 0, 0.92), (0, 0, 1.00), "Root"),
    "Spine": ((0, 0.00, 1.00), (0, -0.02, 1.14), "Pelvis"),
    "Chest": ((0, -0.02, 1.14), (0, -0.05, 1.30), "Spine"),
    "Neck": ((0, -0.05, 1.30), (0, -0.07, 1.42), "Chest"),
    "Head": ((0, -0.07, 1.42), (0, -0.08, 1.66), "Neck"),
    "Shoulder.L": ((0.08, -0.05, 1.37), (0.17, -0.06, 1.33), "Chest"),
    "UpperArm.L": ((0.17, -0.06, 1.33), (0.21, -0.04, 1.05), "Shoulder.L"),
    "Forearm.L": ((0.21, -0.04, 1.05), (0.23, -0.03, 0.80), "UpperArm.L"),
    "Hand.L": ((0.23, -0.03, 0.80), (0.24, -0.02, 0.70), "Forearm.L"),
    "Thigh.L": ((0.10, 0.0, 0.94), (0.11, 0.0, 0.50), "Pelvis"),
    "Shin.L": ((0.11, 0.0, 0.50), (0.11, 0.0, 0.08), "Thigh.L"),
    "Foot.L": ((0.11, 0.0, 0.08), (0.11, -0.15, 0.04), "Shin.L"),
}
def mirror(name, head, tail, parent):
    return (name.replace(".L", ".R"), (-head[0], head[1], head[2]), (-tail[0], tail[1], tail[2]),
            parent.replace(".L", ".R") if parent else None)
for name, (h, t, p) in list(BONES.items()):
    if name.endswith(".L"):
        mn, mh, mt, mp = mirror(name, h, t, p)
        BONES[mn] = (mh, mt, mp)
BONE_ORDER = list(BONES.keys())

def mirror_side(x, side):
    return x if side > 0 else -x

# ---------------- loft helpers ----------------
def lerp(a, b, t):
    return a + (b - a) * t

def resample(stations, n):
    """stations: list of (z, cy, rx, ry) or (center, rx, ry, dir). Returns n evenly spaced by index with ease."""
    out = []
    m = len(stations) - 1
    for i in range(n):
        f = i / (n - 1) * m
        k = min(int(f), m - 1) if m > 0 else 0
        t = f - k
        t = t * t * (3 - 2 * t)
        a, b = stations[k], stations[min(k + 1, m)]
        out.append(tuple(lerp(np.array(a[j], float), np.array(b[j], float), t) for j in range(len(a))))
    return out

def loft_rings(rings, sides=40, cap=True):
    """rings: list of (center(3), ax(3), ay(3)) as numpy arrays, ring radius already in ax/ay length."""
    verts, faces = [], []
    for c, ax, ay in rings:
        for k in range(sides):
            th = 2 * math.pi * k / sides
            verts.append(tuple(c + math.cos(th) * ax + math.sin(th) * ay))
    n = len(rings)
    for r in range(n - 1):
        for k in range(sides):
            a = r * sides + k
            b = r * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    if cap:
        for r, sign in ((0, -1), (n - 1, 1)):
            c = rings[r][0]
            verts.append(tuple(c))
            ci = len(verts) - 1
            for k in range(sides):
                a = r * sides + k
                b = r * sides + (k + 1) % sides
                faces.append((ci, b, a) if sign < 0 else (ci, a, b))
    return verts, faces

def build_loft(name, rings, sides=40, mat=None):
    verts, faces = loft_rings(rings, sides)
    obj = C.mesh_from_arrays(name, verts, faces)
    for p in obj.data.polygons:
        p.use_smooth = True
    if mat:
        C.assign_material(obj, M[mat])
    return obj

def limb_rings(head, tail, profile, sides_dir_hint=None, offset=0.0, scale=1.0, n=14, t0=0.0):
    """Loft along the segment head->tail. profile: list of (t, radius) with t in 0..1."""
    h = np.array(head, float)
    t_ = np.array(tail, float)
    d = t_ - h
    L = np.linalg.norm(d)
    d = d / L
    hint = np.array([1.0, 0, 0]) if abs(d[0]) < 0.9 else np.array([0, 1.0, 0])
    ax = np.cross(d, hint)
    ax = ax / np.linalg.norm(ax)
    ay = np.cross(ax, d)
    ay = ay / np.linalg.norm(ay)
    rings = []
    ts = np.linspace(0, 1, n)
    for tt in ts:
        tt = t0 + (1.0 - t0) * tt
        r = np.interp(tt, [p[0] for p in profile], [p[1] for p in profile]) * scale + offset
        rings.append((h + d * L * tt, ax * r, ay * r))
    return rings

def ellipse_station(z, cy, rx, ry):
    return (np.array([0.0, cy, z]), np.array([rx, 0, 0]), np.array([0, ry, 0]))

# ---------------- body parts ----------------
TORSO_KEYS = [  # (z, cy, rx, ry): hunched — chest and shoulders carried forward
    (0.90, 0.00, 0.150, 0.095),
    (0.98, 0.00, 0.160, 0.100),
    (1.06, -0.005, 0.140, 0.088),
    (1.14, -0.02, 0.150, 0.098),
    (1.24, -0.04, 0.165, 0.110),
    (1.32, -0.06, 0.175, 0.112),
    (1.38, -0.07, 0.120, 0.090),
    (1.43, -0.075, 0.060, 0.058),
]
torso_st = resample([(z, cy, rx, ry) for z, cy, rx, ry in TORSO_KEYS], 18)
torso_rings = [ellipse_station(*s) for s in torso_st]
torso = build_loft("Torso", torso_rings, sides=44, mat="skin")

ARM_PROFILE_UP = [(0.0, 0.050), (0.5, 0.043), (1.0, 0.034)]
ARM_PROFILE_LO = [(0.0, 0.035), (0.5, 0.031), (1.0, 0.024)]
HAND_PROFILE = [(0.0, 0.030), (0.4, 0.034), (1.0, 0.020)]
LEG_PROFILE_UP = [(0.0, 0.078), (0.5, 0.062), (1.0, 0.050)]
LEG_PROFILE_LO = [(0.0, 0.050), (0.45, 0.047), (1.0, 0.032)]

def arm_parts(side):
    s = side
    parts = {}
    for bn, prof, key in (("UpperArm", ARM_PROFILE_UP, "UpperArm"), ("Forearm", ARM_PROFILE_LO, "Forearm")):
        name = f"{bn}.{'L' if s > 0 else 'R'}"
        h, t, _ = BONES[name]
        parts[key] = build_loft(name + "_skin", limb_rings(h, t, prof, n=16), sides=36, mat="skin")
    hname = f"Hand.{'L' if s > 0 else 'R'}"
    h, t, _ = BONES[hname]
    parts["Hand"] = build_loft(hname + "_skin", limb_rings(h, t, HAND_PROFILE, n=8, scale=1.0), sides=24, mat="skin")
    return parts

def leg_parts(side):
    parts = {}
    for bn, prof in (("Thigh", LEG_PROFILE_UP), ("Shin", LEG_PROFILE_LO)):
        name = f"{bn}.{'L' if side > 0 else 'R'}"
        h, t, _ = BONES[name]
        parts[bn] = build_loft(name + "_skin", limb_rings(h, t, prof, n=16), sides=36, mat="skin")
    return parts

def foot_mesh(side):
    name = f"Foot.{'L' if side > 0 else 'R'}"
    h, t, _ = BONES[name]
    prof = [(0.0, 0.045), (0.45, 0.046), (1.0, 0.030)]
    return build_loft(name + "_boot", limb_rings(h, t, prof, n=10), sides=28, mat="boot")

ARMS = {}
LEGS = {}
for s in (1, -1):
    tag = "L" if s > 0 else "R"
    ARMS[tag] = arm_parts(s)
    LEGS[tag] = leg_parts(s)

NECK = build_loft("Neck_skin", [ellipse_station(1.36, -0.065, 0.058, 0.055), ellipse_station(1.46, -0.08, 0.054, 0.052)], sides=32, mat="skin")

# ---------------- head ----------------
HEAD_C = np.array([0.0, -0.085, 1.555])
HEAD_AX = np.array([0.087, 0.102, 0.120])  # half width, half depth, half height
head = C.sphere("Head_skin", (0.0, 0.0, 0.0), 1.0, segments=56, rings=36)

def gauss(v, c, s):
    return math.exp(-((v - c) / s) ** 2)

def head_displace(x, y, z):
    """x, y, z relative to head centre (metres). Returns displaced (x, y, z)."""
    front = max(0.0, min(1.0, -y / HEAD_AX[1]))          # 1 at the front of the face
    lower = max(0.0, min(1.0, (-0.015 - z) / 0.06))      # 1 deep in the lower face
    for s in (1, -1):                                     # eye sockets; left (+x) sits a touch higher
        ex = s * 0.034
        ez = 0.012 + (0.003 if s > 0 else 0.0)
        d2 = math.hypot(x - ex, z - ez)
        y += 0.017 * math.exp(-(d2 / 0.022) ** 2) * front   # push inward (+y is back of head)
    for s in (1, -1):                                     # brow ridge
        y -= 0.004 * gauss(z, 0.035, 0.012) * gauss(x, s * 0.034, 0.030) * front
    for s in (1, -1):                                     # hollow cheeks (left slightly deeper)
        depth = 0.010 if s < 0 else 0.013
        y += depth * gauss(abs(x), 0.050, 0.020) * gauss(z, -0.028, 0.030) * front
    y -= 0.016 * gauss(x, 0.0, 0.011) * gauss(z, -0.002, 0.030) * front   # nose ridge
    # slack jaw and open mouth
    mouth_open = gauss(x, 0.0, 0.030) * max(0.0, min(1.0, (-0.040 - z) / 0.02))
    if z < -0.058:
        z -= 0.012 * mouth_open
    elif z > -0.058:
        z += 0.005 * mouth_open
    z -= 0.009 * lower
    y += 0.006 * lower
    if x > 0:
        z -= 0.003 * lower                               # uneven: left jaw hangs slightly lower
    return x, y, z

def skin_colour(x, y, z):
    base = np.array([0.50, 0.44, 0.36])
    mottle = 0.03 * math.sin(7.1 * x + 2.3 * y + 3.7 * z) * math.sin(5.3 * y - 2.1 * z)
    c = base + mottle
    # sunken sockets and under-eye darkening
    for s in (1, -1):
        d = math.hypot(x - s * 0.034, z - 0.012)
        c = c * (1 - 0.35 * gauss(d, 0.0, 0.026))
    c = c * (1 - 0.15 * gauss(z, -0.035, 0.03))  # lips and jaw greyer
    return np.clip(c, 0, 1)

# ---------------- scars and puncture marks (geometry + colour) ----------------
SCARS = []   # polylines in world coordinates (x, y, z)
PITS = []    # points
def add_scar(points, depth=0.0016, width=0.0045):
    SCARS.append((np.array(points, float), depth, width))
def add_pit(p, depth=0.0025, radius=0.0035):
    PITS.append((np.array(p, float), depth, radius))

# Forearm track marks: short linear lesions along the inner-front of each forearm
for s in (1, -1):
    for i in range(4):
        z0 = 0.94 - 0.035 * i
        x_mid = s * 0.225
        add_scar([(x_mid - 0.01 * s, -0.035, z0), (x_mid + 0.012 * s, -0.035, z0 - 0.018)], 0.0016, 0.004)
        add_pit((x_mid, -0.036, z0 - 0.028), 0.0025, 0.0035)
    add_pit((s * 0.22, -0.035, 0.76), 0.0022, 0.003)
# Upper arm puncture marks
for s in (1, -1):
    for z in (1.16, 1.12, 1.19):
        add_pit((s * 0.215, -0.015, z), 0.002, 0.0032)
# Neck linear scar (left side)
add_scar([(0.040, -0.090, 1.37), (0.052, -0.078, 1.41)], 0.0014, 0.0035)
# Cheek lesion (right side of face)
add_scar([(-0.056, -0.080, 0.004), (-0.046, -0.092, -0.024)], 0.0010, 0.0028)
# Hand pits on the backs of the hands
for s in (1, -1):
    for dz in (0.0, -0.02):
        add_pit((s * 0.238, -0.012, 0.745 + dz), 0.0018, 0.003)

def apply_marks(obj, colour_fn):
    me = obj.data
    if len(me.vertices) == 0:
        return
    co = np.array([v.co[:] for v in me.vertices])
    nrm = np.array([v.normal[:] for v in me.vertices])
    disp = np.zeros(len(co))
    dark = np.zeros(len(co))
    for pts, depth, width in SCARS:
        for a, b in zip(pts[:-1], pts[1:]):
            ab = b - a
            t = np.clip(((co - a) @ ab) / (ab @ ab), 0, 1)
            proj = a + t[:, None] * ab
            d = np.linalg.norm(co - proj, axis=1)
            w = np.exp(-(d / width) ** 2)
            disp = np.maximum(disp, depth * w)
            dark = np.maximum(dark, w)
    for p, depth, rad in PITS:
        d = np.linalg.norm(co - p, axis=1)
        w = np.exp(-(d / rad) ** 2)
        disp = np.maximum(disp, depth * w)
        dark = np.maximum(dark, 0.8 * w)
    co = co - nrm * disp[:, None]
    for v, c in zip(me.vertices, co):
        v.co = Vector(c)
    cols = np.zeros((len(co), 4))
    for i, p in enumerate(co):
        base = colour_fn(p[0], p[1], p[2]) if colour_fn else np.array([0.5, 0.45, 0.4])
        dk = dark[i]
        cols[i, :3] = base * (1 - 0.55 * dk) + np.array([0.12, 0.05, 0.05]) * dk
        cols[i, 3] = 1.0
    attr = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    attr.data.foreach_set("color", cols.reshape(-1).tolist())
    me.update()

# Apply head displacement and colour
hm = head.data
co = np.array([v.co[:] for v in hm.vertices])
for i, (ux, uy, uz) in enumerate(co):
    # unit sphere -> metres (relative to head centre), sculpt, then place in the body frame
    x, y, z = head_displace(ux * HEAD_AX[0], uy * HEAD_AX[1], uz * HEAD_AX[2])
    hm.vertices[i].co = Vector((HEAD_C[0] + x, HEAD_C[1] + y, HEAD_C[2] + z))
for p in hm.polygons:
    p.use_smooth = True
C.assign_material(head, M["skin"])

# Eyeballs, iris and mouth cavity (rigid to the head)
def front_surface_y(x_abs, z_abs, radius=0.010):
    """Front-most displaced head surface (smallest y) near a point, measured from the mesh itself."""
    ys = [v.co.y for v in hm.vertices if abs(v.co.x - x_abs) < radius and abs(v.co.z - z_abs) < radius]
    return min(ys) if ys else HEAD_C[1] - HEAD_AX[1]

def eyeball(s):
    ex = s * 0.034
    ez = 0.012 + (0.003 if s > 0 else 0.0)
    surf = front_surface_y(ex, HEAD_C[2] + ez)
    c = np.array([HEAD_C[0] + ex, surf + 0.0045, HEAD_C[2] + ez])
    ball = C.sphere(f"Eye_{'L' if s > 0 else 'R'}", tuple(c), 0.0135, 24, 14)
    C.assign_material(ball, M["sclera"])
    iris = C.sphere(f"Iris_{'L' if s > 0 else 'R'}", tuple(c + np.array([0, -0.0120, 0.0])), 0.0062, 16, 10)
    C.assign_material(iris, M["iris"])
    return [ball, iris]
EYES = eyeball(1) + eyeball(-1)
mouth_y = front_surface_y(0.0, HEAD_C[2] - 0.058, radius=0.012)
mouth = C.sphere("MouthCavity", (0.0, mouth_y + 0.002, HEAD_C[2] - 0.058), 1.0, 20, 10, scale=(0.026, 0.010, 0.008))
C.assign_material(mouth, M["mouth"])
HAIR = C.sphere("HairCap", tuple(HEAD_C + np.array([0, 0.018, 0.068])), 1.0, 28, 16, scale=(0.090, 0.100, 0.064))
C.assign_material(HAIR, M["hair"])

# ---------------- clothing shells (follow the body, with offsets) ----------------
def jacket_torso():
    keys = []
    for z, cy, rx, ry in TORSO_KEYS[1:7]:
        keys.append((z, cy - 0.004, rx + 0.024, ry + 0.022))
    st = resample(keys, 14)
    rings = [ellipse_station(*s) for s in st]
    return build_loft("Jacket_Torso", rings, sides=44, mat="canvas")

def jacket_arm(side):
    s = "L" if side > 0 else "R"
    out = []
    for bn, prof in (("UpperArm", ARM_PROFILE_UP), ("Forearm", ARM_PROFILE_LO)):
        h, t, _ = BONES[f"{bn}.{s}"]
        out.append(build_loft(f"Jacket_{bn}.{s}", limb_rings(h, t, prof, n=14, offset=0.020, t0=0.14), sides=36, mat="canvas"))
    return out

def trouser_parts(side):
    s = "L" if side > 0 else "R"
    out = []
    keys = [(z, cy, rx + 0.018, ry + 0.018) for z, cy, rx, ry in TORSO_KEYS[:3]]
    st = resample(keys, 6)
    out.append(build_loft("Trousers_Hips", [ellipse_station(*x) for x in st], sides=44, mat="denim"))
    for bn, prof in (("Thigh", LEG_PROFILE_UP), ("Shin", LEG_PROFILE_LO)):
        h, t, _ = BONES[f"{bn}.{s}"]
        out.append(build_loft(f"Trousers_{bn}.{s}", limb_rings(h, t, prof, n=14, offset=0.018), sides=36, mat="denim"))
    return out

JACKET_T = jacket_torso()
JACKET_A = jacket_arm(1) + jacket_arm(-1)
TROUSERS = trouser_parts(1) + trouser_parts(-1)
COLLAR = build_loft("Shirt_Collar", [ellipse_station(1.40, -0.070, 0.066, 0.062), ellipse_station(1.46, -0.080, 0.063, 0.060)], sides=36, mat="shirt")
CUFFS = []
for s in (1, -1):
    tag = "L" if s > 0 else "R"
    h, t, _ = BONES[f"Forearm.{tag}"]
    CUFFS.append(build_loft(f"Cuff.{tag}", limb_rings(np.array(t) + (np.array(t) - np.array(h)) * 0.03, np.array(t) + (np.array(t) - np.array(h)) * 0.10, [(0, 0.038), (1, 0.036)], n=4, offset=0.016), sides=36, mat="shirt"))

SHOES = [foot_mesh(1), foot_mesh(-1)]

# Skin marks on body parts (before join)
skin_parts = [torso] + [ARMS[k][n] for k in ("L", "R") for n in ("UpperArm", "Forearm", "Hand")] + \
             [LEGS[k][n] for k in ("L", "R") for n in ("Thigh", "Shin")] + [NECK]
for p in skin_parts:
    C.assign_material(p, M["skin"])
    apply_marks(p, skin_colour)

# ---------------- join clothing and body; separate rigid parts ----------------
def join_named(objs, name, mat=None, uv=False):
    obj = C.join(objs, name)
    if uv:
        C.smart_uv(obj)
    return obj

BODY = join_named([torso, NECK] + [ARMS[k][n] for k in ("L", "R") for n in ("UpperArm", "Forearm", "Hand")]
                  + [LEGS[k][n] for k in ("L", "R") for n in ("Thigh", "Shin")], "Body")
JACKET = join_named([JACKET_T] + JACKET_A, "Jacket", uv=True)
TROUSER = join_named(TROUSERS, "Trousers", uv=True)
SHIRT = join_named([COLLAR] + CUFFS, "Shirt")
BOOTS = join_named(SHOES, "Boots")
HEADOBJ = head

# ---------------- rig ----------------
bpy.ops.object.armature_add(location=(0, 0, 0))
ARM = bpy.context.active_object
ARM.name = "Townie_Rig"
ARM.data.name = "TownieArmature"
bpy.ops.object.mode_set(mode="EDIT")
ebs = ARM.data.edit_bones
ebs.remove(ebs[0])
for name in BONE_ORDER:
    h, t, _ = BONES[name]
    eb = ebs.new(name)
    eb.head = Vector(h)
    eb.tail = Vector(t)
    eb.roll = 0.0
    eb.use_deform = True
for name in BONE_ORDER:
    _, _, parent = BONES[name]
    if parent:
        ebs[name].parent = ebs[parent]
for name in BONE_ORDER:
    eb = ebs[name]
    direction = (eb.tail - eb.head).normalized()
    if abs(direction.z) > 0.7:
        eb.align_roll(Vector((0, 1, 0)))   # vertical bones: local X = world X (flexion axis)
    else:
        eb.align_roll(Vector((0, 0, 1)))
bpy.ops.object.mode_set(mode="OBJECT")
ARM.show_in_front = False

def bind(obj, weights):
    """weights: (n, 4) bone names and weights per vertex; skinning via Armature modifier."""
    for n in BONE_ORDER:
        obj.vertex_groups.new(name=n)
    names_idx = {n: i for i, n in enumerate(BONE_ORDER)}
    groups = {}
    for vi, lst in enumerate(weights):
        for bname, w in lst:
            groups.setdefault(bname, ([], []))
            groups[bname][0].append(vi)
            groups[bname][1].append(w)
    for bname, (idxs, ws) in groups.items():
        g = obj.vertex_groups[bname]
        for vi, w in zip(idxs, ws):
            g.add([vi], w, "REPLACE")
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = ARM
    obj.parent = ARM

SEGS = {n: (np.array(BONES[n][0], float), np.array(BONES[n][1], float)) for n in BONE_ORDER}
def seg_dist(points, a, b):
    ab = b - a
    t = np.clip(((points - a) @ ab) / (ab @ ab), 0, 1)
    proj = a + t[:, None] * ab
    return np.linalg.norm(points - proj, axis=1)

def skin_weights(obj, allowed=None, sigma=0.045, keep=4):
    """Distance-based weights to rest-pose bone segments: nearest `keep` bones, smooth falloff."""
    co = np.array([v.co[:] for v in obj.data.vertices])
    names = allowed or BONE_ORDER
    D = np.stack([seg_dist(co, *SEGS[n]) for n in names], axis=1)
    out = []
    order = np.argsort(D, axis=1)[:, :keep]
    for i in range(len(co)):
        lst = []
        ws = []
        for j in order[i]:
            d = D[i, j]
            ws.append(math.exp(-((d / sigma) ** 2)) + 1e-6)
        s = sum(ws)
        for j, w in zip(order[i], ws):
            lst.append((names[j], w / s))
        out.append(lst)
    return out

def rigid(obj, bone):
    bind(obj, [[(bone, 1.0)] for _ in obj.data.vertices])

bind(BODY, skin_weights(BODY))
bind(JACKET, skin_weights(JACKET, sigma=0.05))
bind(TROUSER, skin_weights(TROUSER, sigma=0.05))
bind(SHIRT, skin_weights(SHIRT, sigma=0.05))
bind(BOOTS, skin_weights(BOOTS, sigma=0.04))
bind(HEADOBJ, skin_weights(HEADOBJ, allowed=["Neck", "Head"], sigma=0.04))
for o in EYES + [mouth, HAIR]:
    rigid(o, "Head")
for o in (BODY, JACKET, TROUSER, SHIRT, BOOTS, HEADOBJ):
    o.parent = ARM
for o in EYES + [mouth, HAIR]:
    o.parent = ARM

# ---------------- clips ----------------
PI = math.pi
FPS = 24
BASE = {
    ("Pelvis", "x"): 0.12, ("Spine", "x"): 0.22, ("Chest", "x"): 0.10, ("Neck", "x"): 0.06,
    ("Head", "x"): 0.16, ("UpperArm.L", "x"): 0.14, ("UpperArm.R", "x"): 0.14,
    ("Forearm.L", "x"): 0.42, ("Forearm.R", "x"): 0.42, ("Hand.L", "x"): 0.25, ("Hand.R", "x"): 0.25,
    ("Shin.L", "x"): 0.10, ("Shin.R", "x"): 0.10,
}

def sm(t, a, b):
    x = min(max((t - a) / (b - a), 0.0), 1.0)
    return x * x * (3 - 2 * x)

def curve(keys, t):
    """keys: [(time, value), ...]; smoothstep between keys; holds the ends."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, v0), (t1, v1) in zip(keys[:-1], keys[1:]):
        if t0 <= t <= t1:
            return v0 + (v1 - v0) * sm(t, t0, t1)
    return keys[-1][1]

def pose_from_keys(clip_keys, t):
    pose = {}
    for (bone, axis), keys in clip_keys.items():
        pose.setdefault(bone, [0.0, 0.0, 0.0])
        idx = {"x": 0, "y": 1, "z": 2}[axis]
        pose[bone][idx] = curve(keys, t)
    return pose

def base_keys(overrides):
    keys = {}
    for (bone, axis), v in BASE.items():
        keys[(bone, axis)] = [(0.0, v), (99.0, v)]
    for k, v in overrides.items():
        keys[k] = v
    return keys

def pose_idle(t):
    w = 2 * PI * t / 6.0
    p = {}
    breath = math.sin(2 * w + 0.3)
    p["Chest"] = [0.04 + 0.03 * breath, 0.0, 0.0]
    p["Spine"] = [0.20 + 0.012 * breath, 0.0, 0.0]
    p["Neck"] = [0.05 + 0.04 * math.sin(w + 0.5), 0.0, 0.0]
    p["Head"] = [0.16 + 0.05 * math.sin(w) + 0.02 * math.sin(3 * w + 1), 0.05 * math.sin(2 * w + 2), 0.07 * math.sin(2 * w + 0.8)]
    p["Shoulder.L"] = [0.0, 0.0, 0.035 + 0.02 * math.sin(2 * w)]
    p["Shoulder.R"] = [0.0, 0.0, -0.03 + 0.02 * math.sin(2 * w + 1)]
    p["UpperArm.L"] = [0.12 + 0.03 * math.sin(w + 0.5), 0.0, 0.0]
    p["UpperArm.R"] = [0.10 + 0.03 * math.sin(w + 2), 0.0, 0.0]
    p["Forearm.L"] = [0.42 + 0.03 * math.sin(w), 0.0, 0.0]
    p["Forearm.R"] = [0.36 + 0.03 * math.sin(w + 1), 0.0, 0.0]
    p["Hand.L"] = [0.22, 0.0, 0.0]
    p["Hand.R"] = [0.28 + 0.05 * math.sin(3 * w) + 0.35 * math.exp(-((t - 2.7) / 0.05) ** 2) + 0.25 * math.exp(-((t - 4.9) / 0.04) ** 2), 0.0, 0.0]
    p["Pelvis"] = [0.05 + 0.02 * math.sin(2 * w), 0.0, 0.035 + 0.03 * math.sin(w)]
    p["Thigh.L"] = [0.03 * math.sin(w), 0.0, 0.0]
    p["Thigh.R"] = [0.04 * math.sin(w + 2), 0.0, 0.0]
    p["Shin.L"] = [0.08 + 0.03 * math.sin(2 * w + 0.3), 0.0, 0.0]
    p["Shin.R"] = [0.12, 0.0, 0.0]
    return p

def pose_shamble(t):
    T = 1.2
    f = 2 * PI * t / T
    p = {}
    for side, ph, tag in ((1, 0.0, "L"), (-1, PI, "R")):
        fp = f + ph
        p[f"Thigh.{tag}"] = [-0.36 * math.sin(fp) + 0.03 * math.sin(2 * fp + 0.5), 0.0, 0.0]
        p[f"Shin.{tag}"] = [0.10 + 0.45 * max(0.0, math.cos(fp - PI / 2 - 0.3)), 0.0, 0.0]
        p[f"UpperArm.{tag}"] = [0.14 + 0.12 * math.sin(fp + PI), 0.0, 0.0]
        p[f"Forearm.{tag}"] = [0.44 + 0.06 * math.sin(2 * fp + 0.6), 0.0, 0.0]
        p[f"Hand.{tag}"] = [0.25 + 0.10 * math.sin(fp + 1), 0.0, 0.0]
    p["Pelvis"] = [0.12 + 0.03 * math.sin(2 * f), 0.0, 0.07 * math.sin(f)]
    p["Spine"] = [0.22 + 0.03 * math.sin(2 * f), 0.0, 0.0]
    p["Chest"] = [0.10 + 0.02 * math.sin(2 * f + 1), 0.0, 0.05 * math.sin(f)]
    p["Head"] = [0.16 + 0.04 * math.sin(2 * f + 1), 0.05 * math.sin(f), 0.07 * math.sin(f + 0.8)]
    p["Shoulder.L"] = [0.0, 0.0, 0.05 * math.sin(f)]
    p["Shoulder.R"] = [0.0, 0.0, -0.04 * math.sin(f + 1)]
    return p

def pose_detect(t):
    r = sm(t, 0.0, 0.18)
    tremor = 0.01 * math.sin(2 * PI * 9 * t) * r
    p = {}
    p["Head"] = [0.16 - 0.30 * r + tremor, 0.0, 0.22 * r]
    p["Neck"] = [0.06 - 0.12 * r, 0.0, 0.0]
    p["Spine"] = [0.22 - 0.12 * r, 0.0, 0.0]
    p["Chest"] = [0.10 - 0.10 * r + 0.03 * math.sin(2 * PI * 1.5 * t) * r, 0.0, 0.0]
    p["Shoulder.L"] = [0.0, 0.0, 0.12 * r]
    p["Shoulder.R"] = [0.0, 0.0, -0.10 * r]
    p["UpperArm.L"] = [0.14 + 0.12 * r, 0.0, 0.0]
    p["Forearm.L"] = [0.42 - 0.10 * r, 0.0, 0.0]
    p["Hand.L"] = [0.25 - 0.10 * r, 0.0, 0.0]
    return p

def pose_static_from(keys, duration):
    def f(t):
        return pose_from_keys(base_keys(keys), min(t, duration))
    return f

ATTACK_KEYS = {
    ("UpperArm.R", "x"): [(0.0, 0.14), (0.60, 1.10), (0.72, -1.35), (0.95, -1.20), (1.60, 0.14)],
    ("Forearm.R", "x"): [(0.0, 0.42), (0.60, 1.30), (0.72, 0.00), (0.95, 0.10), (1.60, 0.42)],
    ("Hand.R", "x"): [(0.0, 0.25), (0.60, 0.50), (0.72, 0.10), (1.60, 0.25)],
    ("UpperArm.L", "x"): [(0.0, 0.14), (0.60, -0.50), (0.80, -0.30), (1.60, 0.14)],
    ("Forearm.L", "x"): [(0.0, 0.42), (0.60, 0.70), (1.60, 0.42)],
    ("Spine", "x"): [(0.0, 0.22), (0.60, -0.05), (0.72, 0.40), (1.60, 0.22)],
    ("Chest", "x"): [(0.0, 0.10), (0.60, -0.05), (0.72, 0.30), (1.60, 0.10)],
    ("Head", "x"): [(0.0, 0.16), (0.60, -0.10), (0.72, 0.30), (1.60, 0.16)],
    ("Pelvis", "x"): [(0.0, 0.12), (0.60, 0.05), (0.72, 0.20), (1.60, 0.12)],
    ("Thigh.R", "x"): [(0.0, 0.0), (0.72, -0.30), (1.60, 0.0)],
    ("Thigh.L", "x"): [(0.0, 0.0), (0.72, 0.20), (1.60, 0.0)],
}
HURT_KEYS = {
    ("Spine", "x"): [(0.0, 0.22), (0.08, -0.15), (0.35, 0.10), (0.90, 0.22)],
    ("Head", "x"): [(0.0, 0.16), (0.08, -0.25), (0.35, 0.05), (0.90, 0.16)],
    ("Head", "z"): [(0.0, 0.0), (0.10, 0.20), (0.50, 0.05), (0.90, 0.0)],
    ("UpperArm.R", "x"): [(0.0, 0.14), (0.08, 0.60), (0.50, 0.25), (0.90, 0.14)],
    ("UpperArm.L", "x"): [(0.0, 0.14), (0.08, -0.10), (0.50, 0.20), (0.90, 0.14)],
    ("Forearm.R", "x"): [(0.0, 0.42), (0.10, 1.00), (0.90, 0.42)],
    ("Shoulder.L", "z"): [(0.0, 0.0), (0.08, 0.12), (0.90, 0.0)],
}
DEATH_KEYS = {
    ("Shin.L", "x"): [(0.0, 0.10), (0.25, 0.60), (0.70, 1.25), (2.2, 1.30)],
    ("Shin.R", "x"): [(0.0, 0.10), (0.30, 0.60), (0.75, 1.20), (2.2, 1.28)],
    ("Thigh.L", "x"): [(0.0, 0.0), (0.50, -0.30), (1.20, -0.50), (2.2, -0.55)],
    ("Thigh.R", "x"): [(0.0, 0.0), (0.55, -0.30), (1.25, -0.50), (2.2, -0.55)],
    ("Pelvis", "x"): [(0.0, 0.12), (0.60, 0.50), (2.2, 0.70)],
    ("Pelvis", "z"): [(0.0, 0.035), (1.00, -0.30), (2.2, -0.40)],
    ("Spine", "x"): [(0.0, 0.22), (0.35, 0.50), (1.20, 0.90), (2.2, 1.05)],
    ("Chest", "x"): [(0.0, 0.10), (0.40, 0.30), (1.30, 0.70), (2.2, 0.80)],
    ("Head", "x"): [(0.0, 0.16), (0.50, 0.40), (1.40, 0.90), (2.2, 1.10)],
    ("UpperArm.L", "x"): [(0.0, 0.14), (0.60, 0.30), (1.50, 0.55), (2.2, 0.60)],
    ("UpperArm.R", "x"): [(0.0, 0.14), (0.60, 0.25), (1.50, 0.50), (2.2, 0.55)],
    ("Forearm.L", "x"): [(0.0, 0.42), (0.60, 0.70), (2.2, 0.90)],
    ("Forearm.R", "x"): [(0.0, 0.42), (0.60, 0.65), (2.2, 0.85)],
}
JOINT_KEYS = {
    ("UpperArm.L", "x"): [(0.0, 0.14), (0.60, -1.40), (1.60, -1.40)],
    ("Forearm.L", "x"): [(0.0, 0.42), (0.60, 1.20), (1.60, 1.20)],
    ("UpperArm.R", "x"): [(0.0, 0.14), (0.60, 0.90), (1.60, 0.90)],
    ("Thigh.R", "x"): [(0.0, 0.0), (0.60, -1.00), (1.60, -1.00)],
    ("Shin.R", "x"): [(0.0, 0.10), (0.60, 1.40), (1.60, 1.40)],
    ("Shin.L", "x"): [(0.0, 0.10), (0.60, 0.20), (1.60, 0.20)],
}

CLIPS = [
    ("Idle", 6.0, True, pose_idle),
    ("Shamble", 1.2, True, pose_shamble),
    ("Detect", 1.8, False, pose_detect),
    ("Attack", 1.6, False, pose_static_from(ATTACK_KEYS, 1.6)),
    ("Hurt", 0.9, False, pose_static_from(HURT_KEYS, 0.9)),
    ("Death", 2.2, False, pose_static_from(DEATH_KEYS, 2.2)),
    ("JointTest", 1.6, False, pose_static_from(JOINT_KEYS, 1.6)),
]

def key_clip(name, duration, loop, fn):
    action = bpy.data.actions.new(f"Townie_{name}")
    if ARM.animation_data is None:
        ARM.animation_data_create()
    ARM.animation_data.action = action
    frames = int(round(duration * FPS))
    for fr in range(1, frames + 2):
        t = (fr - 1) / FPS
        if loop and fr == frames + 1:
            t = 0.0
        pose = fn(t)
        for bname in BONE_ORDER:
            pb = ARM.pose.bones[bname]
            pb.rotation_mode = "XYZ"
            e = pose.get(bname, [0.0, 0.0, 0.0])
            pb.rotation_euler = (e[0], e[1], e[2])
            pb.keyframe_insert("rotation_euler", frame=fr, group=bname)
    action.use_cyclic = loop
    ARM.animation_data.action = None
    return action

bpy.context.scene.render.fps = FPS
for name, dur, loop, fn in CLIPS:
    key_clip(name, dur, loop, fn)
for pb in ARM.pose.bones:
    pb.rotation_euler = (0, 0, 0)
ARM.animation_data_create()
ARM.animation_data.action = bpy.data.actions["Townie_Idle"]
bpy.context.scene.frame_start = 1
bpy.context.scene.frame_end = int(round(6.0 * FPS)) + 1

# ---------------- save, export, report ----------------
for o in [BODY, JACKET, TROUSER, SHIRT, BOOTS, HEADOBJ] + EYES + [mouth, HAIR]:
    pass
MESHES = [BODY, JACKET, TROUSER, SHIRT, BOOTS, HEADOBJ] + EYES + [mouth, HAIR]
stats = C.mesh_stats(MESHES)
stats["bones"] = len(BONE_ORDER)
stats["clips"] = [c[0] for c in CLIPS]
stats["blender_version"] = bpy.app.version_string
print("TOWNIE_STATS", stats)

bpy.ops.file.make_paths_relative()
blend_path = os.path.join(ASSET, "townie.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)

glb_path = os.path.join(ASSET, "townie.glb")
settings = C.export_glb(glb_path, [ARM] + MESHES)
stats["export_settings"] = settings
stats["glb_bytes"] = os.path.getsize(glb_path)
stats["blend_bytes"] = os.path.getsize(blend_path)
C.write_report(os.path.join(ASSET, "stats.json"), stats)
print("TOWNIE_DONE", stats["triangles"], stats["glb_bytes"])
