"""Feasibility check for the Blender pipeline. Exercises every capability the pipeline depends on:
mesh construction, modifiers, UV unwrapping, PBR materials, an armature with a keyframed clip,
saving a .blend, and exporting a GLB. Run with: blender --background --python this_file.py
(or the bpy module: python this_file.py). Writes into assets/tools/_out/ (not committed)."""
import bpy, os, json
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_out")
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
report = {}

# Mesh + modifier + UV
bpy.ops.mesh.primitive_cube_add(size=1.0)
cube = bpy.context.active_object
cube.name = "Probe"
mod = cube.modifiers.new("Bevel", "BEVEL")
mod.width, mod.segments = 0.03, 3
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.15)
bpy.ops.object.mode_set(mode="OBJECT")
report["verts_after_bevel"] = len(cube.data.vertices)
report["uv_layers"] = len(cube.data.uv_layers)

# PBR material
mat = bpy.data.materials.new("Gunmetal")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (0.09, 0.1, 0.11, 1)
bsdf.inputs["Metallic"].default_value = 0.85
bsdf.inputs["Roughness"].default_value = 0.38
cube.data.materials.append(mat)

# Armature with two bones and a keyframed clip
bpy.ops.object.armature_add(location=(2, 0, 0))
arm = bpy.context.active_object
arm.name = "ProbeRig"
bpy.ops.object.mode_set(mode="EDIT")
eb = arm.data.edit_bones
eb[0].name = "Root"
eb[0].head, eb[0].tail = Vector((0, 0, 0)), Vector((0, 0, 1))
up = eb.new("Arm")
up.head, up.tail = Vector((0, 0, 1)), Vector((0, 0, 2))
up.parent = eb["Root"]
bpy.ops.object.mode_set(mode="OBJECT")
arm.animation_data_create()
action = bpy.data.actions.new("Probe_Idle")
arm.animation_data.action = action
pb = arm.pose.bones["Arm"]
pb.rotation_mode = "XYZ"
for frame, angle in [(1, 0.0), (12, 0.4), (24, 0.0)]:
    pb.rotation_euler = (angle, 0, 0)
    pb.keyframe_insert("rotation_euler", frame=frame)
bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, 24
report["bones"] = len(arm.data.bones)
report["clip_frames"] = int(action.frame_range[1] - action.frame_range[0])
report["clips"] = len(bpy.data.actions)

# Skin the cube to the arm (weights), to check skinning survives export
cube.parent = arm
mod_arm = cube.modifiers.new("Armature", "ARMATURE")
mod_arm.object = arm
for name in ("Root", "Arm"):
    cube.vertex_groups.new(name=name)
cube.vertex_groups["Arm"].add(list(range(len(cube.data.vertices))), 1.0, "REPLACE")
report["vertex_groups"] = [g.name for g in cube.vertex_groups]

blend_path = os.path.join(OUT, "probe.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
report["blend_bytes"] = os.path.getsize(blend_path)

glb_path = os.path.join(OUT, "probe.glb")
bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_animations=True, export_skins=True)
report["glb_bytes"] = os.path.getsize(glb_path)
print("FEASIBILITY_REPORT", json.dumps(report, sort_keys=True))
