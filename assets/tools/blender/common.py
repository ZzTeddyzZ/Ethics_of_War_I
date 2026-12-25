"""Shared helpers for the Ethics of War Blender asset scripts (Blender 5.0.x, Python 3.11).

Units: metres. Blender is Z-up; glTF export converts to Y-up. Scripts use bpy/bmesh/numpy only.
Textures are generated procedurally with numpy and written as PNG, so no external images are needed.
"""
import json
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector

BLENDER_VERSION_EXPECTED = "5.0.1"
TEXTURE_SEED_BASE = 1000


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_dir(path):
    os.makedirs(path, exist_ok=True)
    return path


def link(obj, collection=None):
    target = collection or bpy.context.scene.collection
    target.objects.link(obj)
    return obj


def mesh_from_arrays(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [list(f) for f in faces])
    me.validate(clean_customdata=False)
    me.update()
    obj = bpy.data.objects.new(name, me)
    link(obj)
    return obj


def recalc_normals(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def extrude_profile(name, profile_yz, half_width, cuts=0):
    """Extrude a closed 2D profile given as (y, z) points symmetrically along X.

    cuts > 0 subdivides every edge so later per-vertex shaping (grip swell) has resolution.
    """
    n = len(profile_yz)
    verts = [(-half_width, y, z) for y, z in profile_yz] + [(half_width, y, z) for y, z in profile_yz]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    faces.append(tuple(range(n)))
    faces.append(tuple(range(2 * n - 1, n - 1, -1)))
    obj = mesh_from_arrays(name, verts, faces)
    recalc_normals(obj)
    if cuts > 0:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
    return obj


def deform_vertices(obj, fn):
    """Apply fn(x, y, z) -> (x, y, z) to every vertex of obj."""
    me = obj.data
    for v in me.vertices:
        v.co = Vector(fn(v.co.x, v.co.y, v.co.z))
    me.update()


def bevel_hard_edges(obj, angle_deg, width, segments):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.edges.ensure_lookup_table()
    limit = math.radians(angle_deg)
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0.0) > limit]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=width, segments=segments, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(edges)


def box(name, center, size):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return obj


def cylinder(name, center, radius, length, axis="Z", verts=32):
    rot = {"X": (0, math.radians(90), 0), "Y": (math.radians(90), 0, 0), "Z": (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=length, location=center, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return obj


def sphere(name, center, radius, segments=24, rings=16, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=center)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return obj


def boolean(target, cutter, operation="DIFFERENCE"):
    mod = target.modifiers.new("Bool", "BOOLEAN")
    mod.object = cutter
    mod.operation = operation
    mod.solver = "EXACT"
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    return target


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    return obj


def smart_uv(obj, angle=66.0, margin=0.01):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")


def shade_smooth(obj, auto_angle_deg=None):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()
    if auto_angle_deg is not None:
        if hasattr(obj.data, "shade_auto_smooth"):
            obj.data.shade_auto_smooth(angle=math.radians(auto_angle_deg))


# ---------- procedural textures (numpy -> PNG) ----------

def _blur(a, sigma):
    """Gaussian blur via FFT on a square array (periodic, so it tiles)."""
    n = a.shape[0]
    f = np.fft.fft2(a)
    fy = np.fft.fftfreq(n)[:, None]
    fx = np.fft.fftfreq(a.shape[1])[None, :]
    g = np.exp(-2 * (np.pi ** 2) * (sigma ** 2) * (fx ** 2 + fy ** 2))
    return np.real(np.fft.ifft2(f * g))


def _noise(size, seed, sigma):
    rng = np.random.default_rng(seed)
    a = rng.standard_normal((size, size))
    a = _blur(a, sigma)
    return (a - a.mean()) / (a.std() + 1e-9)


def write_png(path, rgba):
    """rgba: float array (h, w, 4) in 0..1. Writes an 8-bit PNG with Blender's image API."""
    ensure_dir(os.path.dirname(path))
    h, w = rgba.shape[0], rgba.shape[1]
    name = "tex_" + os.path.basename(path)
    if name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[name])
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(rgba[::-1].reshape(-1)).astype(np.float32))
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    return path


def normal_map_from_height(h, strength):
    gy, gx = np.gradient(h)
    nx, ny = -gx * strength, -gy * strength
    nz = np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.dstack([nx / ln * 0.5 + 0.5, ny / ln * 0.5 + 0.5, nz / ln * 0.5 + 0.5, np.ones_like(h)])


def stipple_normal_texture(path, size, seed, strength=3.0, density=0.5):
    """Fine polymer stipple: random pit/bump field, thresholded and softened."""
    rng = np.random.default_rng(seed)
    dots = rng.random((size, size))
    h = _blur((dots > density).astype(float), 0.9) + 0.3 * _noise(size, seed + 1, 3.0)
    return write_png(path, normal_map_from_height(h, strength))


def grain_roughness_texture(path, size, seed, base, amp, grain_sigma=1.2):
    """Roughness map: base value with soft large-scale variation and fine grain."""
    v = base + amp * (0.6 * _noise(size, seed, 14.0) + 0.4 * _noise(size, seed + 7, grain_sigma))
    v = np.clip(v, 0.02, 1.0)
    return write_png(path, np.dstack([v, v, v, np.ones_like(v)]))


def metal_mask_texture(path, size, seed, metal_value=1.0, base=0.0):
    """Metallic channel: near-constant with subtle variation (kept separate for clarity)."""
    m = np.clip(base + (metal_value - base) * (0.95 + 0.05 * _noise(size, seed, 8.0)), 0.0, 1.0)
    return write_png(path, np.dstack([m, m, m, np.ones_like(m)]))


# ---------- materials ----------

def pbr_material(name, base_color, metallic=0.0, roughness=0.5, roughness_tex=None, normal_tex=None,
                 metallic_tex=None, base_color_tex=None, vertex_color=False, normal_strength=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if vertex_color:
        attr = nt.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Col"
        nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    elif base_color_tex:
        img = nt.nodes.new("ShaderNodeTexImage")
        img.image = bpy.data.images.load(base_color_tex, check_existing=True)
        img.image.colorspace_settings.name = "sRGB"
        nt.links.new(img.outputs["Color"], bsdf.inputs["Base Color"])
    if roughness_tex:
        img = nt.nodes.new("ShaderNodeTexImage")
        img.image = bpy.data.images.load(roughness_tex, check_existing=True)
        img.image.colorspace_settings.name = "Non-Color"
        nt.links.new(img.outputs["Color"], bsdf.inputs["Roughness"])
    if metallic_tex:
        img = nt.nodes.new("ShaderNodeTexImage")
        img.image = bpy.data.images.load(metallic_tex, check_existing=True)
        img.image.colorspace_settings.name = "Non-Color"
        nt.links.new(img.outputs["Color"], bsdf.inputs["Metallic"])
    if normal_tex:
        img = nt.nodes.new("ShaderNodeTexImage")
        img.image = bpy.data.images.load(normal_tex, check_existing=True)
        img.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(img.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def assign_material(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


# ---------- export and reporting ----------

EXPORT_SETTINGS = dict(
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=False,
    export_materials="EXPORT",
    export_image_format="AUTO",
    export_texcoords=True,
    export_normals=True,
    export_tangents=True,
    export_vertex_color="MATERIAL",
    export_skins=True,
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_force_sampling=True,
    export_optimize_animation_size=False,
)


def export_glb(path, objects, settings_extra=None):
    ensure_dir(os.path.dirname(path))
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    settings = dict(EXPORT_SETTINGS)
    settings.update(settings_extra or {})
    bpy.ops.export_scene.gltf(filepath=path, **settings)
    return settings


def mesh_stats(objs):
    tris = 0
    verts = 0
    for o in objs:
        if o.type != "MESH":
            continue
        me = o.data
        me.calc_loop_triangles()
        tris += len(me.loop_triangles)
        verts += len(me.vertices)
    mats = {m for o in objs if o.type == "MESH" for m in o.data.materials if m}
    textures = {}
    for m in mats:
        if m.use_nodes:
            for node in m.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image:
                    textures[node.image.name] = list(node.image.size)
    return {
        "meshes": sum(1 for o in objs if o.type == "MESH"),
        "vertices": verts,
        "triangles": tris,
        "materials": len(mats),
        "texture_sizes": textures,
    }


def write_report(path, data):
    ensure_dir(os.path.dirname(path))
    with open(path, "w") as fh:
        json.dump(data, fh, indent=2, sort_keys=True)
    return path
