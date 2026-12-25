"""Huerfano .45 — original .45-calibre semi-automatic sidearm (prototype, M1.2 Stage B).

Builds the hard-surface model in Blender, bakes procedural textures, saves the editable .blend,
and exports the GLB. Units: metres. Axes: +Y is forward (muzzle), +Z up, +X right side of the gun.

Run (desktop Blender 5.0.x):   blender -b --factory-startup -P build_huerfano45.py
Run (bpy wheel, see docs):     BLENDER_BIN=python assets/tools/blender/run_blender.sh <this file>
"""
import bpy
import bmesh
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ASSET = os.path.abspath(os.path.join(HERE, ".."))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", "..", "..", "tools", "blender")))
import common as C  # noqa: E402

TEX = os.path.join(ASSET, "textures")
C.reset_scene()
C.ensure_dir(TEX)

# ---------- procedural textures (generated, committed as sources of the materials) ----------
C.stipple_normal_texture(os.path.join(TEX, "polymer_stipple_normal.png"), 1024, seed=11, strength=1.0, density=0.30)
C.grain_roughness_texture(os.path.join(TEX, "gunmetal_roughness.png"), 1024, seed=21, base=0.34, amp=0.07)
C.grain_roughness_texture(os.path.join(TEX, "graphite_roughness.png"), 512, seed=31, base=0.52, amp=0.08)
C.grain_roughness_texture(os.path.join(TEX, "polymer_roughness.png"), 1024, seed=41, base=0.62, amp=0.06)

# ---------- materials ----------
M = {}
M["gunmetal"] = C.pbr_material("Gunmetal", (0.11, 0.12, 0.13), metallic=0.92, roughness=0.34,
                               roughness_tex=os.path.join(TEX, "gunmetal_roughness.png"))
M["graphite"] = C.pbr_material("Graphite", (0.20, 0.205, 0.21), metallic=0.85, roughness=0.5,
                               roughness_tex=os.path.join(TEX, "graphite_roughness.png"))
M["polymer"] = C.pbr_material("Polymer", (0.075, 0.08, 0.072), metallic=0.0, roughness=0.62,
                              roughness_tex=os.path.join(TEX, "polymer_roughness.png"),
                              normal_tex=os.path.join(TEX, "polymer_stipple_normal.png"), normal_strength=0.35)
M["brass"] = C.pbr_material("Muted brass", (0.66, 0.53, 0.30), metallic=1.0, roughness=0.26)

parts = {}


def add(key, obj, mat, uv=False):
    C.assign_material(obj, M[mat])
    if uv:
        C.smart_uv(obj)
    parts[key] = obj
    return obj


# ---------- slide ----------
SLIDE_HW = 0.0150
SLIDE_PROFILE = [(-0.098, 0.066), (0.060, 0.068), (0.090, 0.064), (0.097, 0.054), (0.097, 0.040),
                 (0.072, 0.030), (-0.086, 0.028), (-0.098, 0.036)]
slide = C.extrude_profile("Slide", SLIDE_PROFILE, SLIDE_HW, cuts=2)
C.bevel_hard_edges(slide, 35.0, 0.0011, 2)
# Ejection port on the right side, above the barrel line
C.boolean(slide, C.box("cut_ejection", (0.0175, 0.004, 0.052), (0.012, 0.030, 0.018)))
# Rear serrations: vertical grooves on both sides of the slide rear
for side in (-1, 1):
    for i in range(9):
        y = -0.091 + i * 0.0034
        C.boolean(slide, C.box(f"cut_serr_{side}_{i}", (side * SLIDE_HW, y, 0.052), (0.006, 0.0014, 0.024)))
add("slide", slide, "gunmetal", uv=True)

# Front sight post, rear sight block with a notch
front_sight = add("front_sight", C.box("FrontSightPost", (0.0, 0.086, 0.0715), (0.0045, 0.006, 0.0065)), "gunmetal")
bead = add("front_sight_bead", C.sphere("FrontSightBead", (0.0, 0.0865, 0.0755), 0.0016, 16, 8), "brass")
rear = C.box("RearSightBlock", (0.0, -0.088, 0.0730), (0.0200, 0.0110, 0.0100))
C.boolean(rear, C.box("cut_rear_notch", (0.0, -0.088, 0.0790), (0.0070, 0.0070, 0.0060)))
add("rear_sight", rear, "gunmetal")

# ---------- barrel and shroud ----------
BARREL_Z = 0.048
barrel = C.cylinder("Barrel", (0.0, 0.040, BARREL_Z), 0.0072, 0.190, axis="Y", verts=40)
add("barrel", barrel, "gunmetal")
shroud = C.cylinder("Shroud", (0.0, 0.080, BARREL_Z), 0.0112, 0.090, axis="Y", verts=40)
for y in (0.070, 0.085, 0.100, 0.115):
    for side in (-1, 1):
        C.boolean(shroud, C.box(f"cut_vent_s{side}_{y}", (side * 0.0100, y, BARREL_Z), (0.010, 0.0042, 0.0042)))
    C.boolean(shroud, C.box(f"cut_vent_t_{y}", (0.0, y, BARREL_Z + 0.0100), (0.0042, 0.0042, 0.010)))
add("shroud", shroud, "graphite")
crown = add("muzzle_crown", C.cylinder("MuzzleCrown", (0.0, 0.1335, BARREL_Z), 0.0084, 0.008, axis="Y", verts=40), "brass")

# ---------- frame and grip ----------
FRAME_PROFILE = [(-0.092, 0.024), (-0.092, 0.000), (-0.102, -0.072), (-0.096, -0.076),
                 (-0.032, -0.076), (-0.030, -0.066), (-0.035, -0.030), (-0.037, -0.006),
                 (0.000, -0.002), (0.040, -0.002), (0.066, 0.005), (0.072, 0.020),
                 (0.040, 0.029), (-0.080, 0.029)]
frame = C.extrude_profile("Frame", FRAME_PROFILE, 0.0160, cuts=5)


def grip_swell(x, y, z):
    """Palm swell and a fuller rear grip: widen the lower grip towards the back-middle."""
    t = min(max((0.006 - z) / 0.030, 0.0), 1.0)
    bump = math.exp(-(((y + 0.062) / 0.030) ** 2))
    f = 1.0 + 0.17 * bump * t
    return (x * f, y, z)


C.deform_vertices(frame, grip_swell)
C.bevel_hard_edges(frame, 35.0, 0.0010, 2)
# Front-strap finger grooves across the grip front
for z in (-0.014, -0.028, -0.042):
    C.boolean(frame, C.cylinder(f"cut_finger_{z}", (0.0, -0.0335, z), 0.0026, 0.060, axis="X", verts=16))
add("frame", frame, "polymer", uv=True)

# Trigger guard: a bevelled bow, built from a Bezier curve and converted to mesh
cu = bpy.data.curves.new("TriggerGuardCurve", type="CURVE")
cu.dimensions = "3D"
cu.bevel_depth = 0.0028
cu.bevel_resolution = 4
cu.resolution_u = 16
sp = cu.splines.new("BEZIER")
guard_pts = [(-0.035, -0.002), (-0.040, -0.018), (-0.036, -0.036), (-0.022, -0.046), (-0.004, -0.043), (0.004, -0.026), (0.004, -0.002)]
sp.bezier_points.add(len(guard_pts) - 1)
for bp, (y, z) in zip(sp.bezier_points, guard_pts):
    bp.co = (0.0, y, z)
    bp.handle_left_type = "AUTO"
    bp.handle_right_type = "AUTO"
guard_obj = bpy.data.objects.new("TriggerGuard", cu)
C.link(guard_obj)
bpy.context.view_layer.objects.active = guard_obj
guard_obj.select_set(True)
bpy.ops.object.convert(target="MESH")
guard = bpy.context.active_object
add("trigger_guard", guard, "gunmetal")

# Trigger blade
trig = C.extrude_profile("Trigger", [(-0.014, 0.004), (-0.011, -0.018), (-0.006, -0.030), (0.001, -0.031),
                                      (0.003, -0.022), (-0.002, 0.001)], 0.0030)
C.bevel_hard_edges(trig, 35.0, 0.0006, 1)
add("trigger", trig, "graphite")

# Magazine release button on both sides
for side in (-1, 1):
    add(f"mag_release_{side}", C.cylinder(f"MagRelease{side}", (side * 0.0172, -0.022, -0.016), 0.0036, 0.004, axis="X", verts=20), "polymer")

# Base plate with screw heads on its underside
base = C.box("BasePlate", (0.0, -0.066, -0.0745), (0.0340, 0.0680, 0.0090))
add("base_plate", base, "polymer")
for x in (-0.009, 0.009):
    for y in (-0.050, -0.086):
        add(f"screw_{x}_{y}", C.cylinder(f"Screw_{x}_{y}", (x, y, -0.0800), 0.0025, 0.0014, axis="Z", verts=14), "gunmetal")

# Brass takedown cap on the frame side
add("takedown_cap", C.cylinder("TakedownCap", (0.0162, 0.035, 0.012), 0.0028, 0.002, axis="X", verts=18), "brass")

# ---------- collect, check, export ----------
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
for o in objs:
    C.recalc_normals(o)
for o in objs:
    if o.data.materials and len(o.data.uv_layers) == 0 and o.data.materials[0].use_nodes:
        has_tex = any(n.type == "TEX_IMAGE" for n in o.data.materials[0].node_tree.nodes)
        if has_tex:
            C.smart_uv(o)

bpy.ops.object.select_all(action="DESELECT")

stats = C.mesh_stats(objs)
stats["blender_version"] = bpy.app.version_string
print("HUERFANO_STATS", stats)

bpy.ops.file.make_paths_relative()
blend_path = os.path.join(ASSET, "huerfano-45.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)

glb_path = os.path.join(ASSET, "huerfano-45.glb")
settings = C.export_glb(glb_path, objs)
stats["export_settings"] = settings
stats["glb_bytes"] = os.path.getsize(glb_path)
stats["blend_bytes"] = os.path.getsize(blend_path)
C.write_report(os.path.join(ASSET, "stats.json"), stats)
print("HUERFANO_DONE", stats["triangles"], stats["glb_bytes"])
