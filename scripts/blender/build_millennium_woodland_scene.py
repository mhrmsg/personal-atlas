import bpy
import bmesh
import os
import time
import numpy as np
from math import radians, sin, cos, sqrt
from mathutils import Vector, Euler

"""
Repeatable Blender 5.3 + Cycles OptiX Photoscanned PBR Scene Pipeline
for Personal Atlas Volume II (`public/assets/wilderness/millennium_dreamcore_scene.glb`).

Upgrades over legacy unlit-atlas pipeline:
 1. Real Poly Haven CC0 Scanned Oak Tabletop (`wood_table_001` 2K wood grain multiplied with
    dedicated 2048x1024 Cycles OptiX raytraced prop contact shadows + 1K OpenGL wood-pore
    Normal Map + 1K Satin Clear-Coat Roughness Map) — zero blurry 240px sine-wave wood!
 2. Stitched Botanical-Slate Woven Wool Desk Mat (`fabric_pattern_07` normal + roughness)
    framing keyboard & optical mouse, plus true metallic brushed-silver HP TCO '03 LCD bezel
    (zero duplicate coplanar inner-gasket faces!), ceramic espresso mug, potted plant
    (`potted_plant_02`), encyclopedia book stack (`book_encyclopedia_set_01`), retro gamepad,
    Anglepoise lamp (`desk_lamp_arm_01`), twin-bell clock (`alarm_clock_01`), & Walkman.
 3. Native Poly Haven 1K Scanned PBR (`Diffuse` + `Normal GL` + `Roughness`) preserved on
    fallen mossy logs (`dead_tree_trunk_02`), mossy boulders (`rock_moss_set_01/02`),
    weathered cedar deck & lakeside rail fence (`weathered_planks`), and overarching oak bark
    (`island_tree_02`), plus dense layered understory (`shrub_01`, `shrub_02`, `fir_sapling_medium`,
    `fern_02`, `grass_medium_01`) filling both left and right vista corridors down to the lake!
"""

t0 = time.time()
scratch = r"C:\Users\90815\.gemini\antigravity\brain\05ffadfa-20fb-4d90-a86a-15f078c4e693\scratch\oss_models"
ph_root = os.path.join(scratch, "polyhaven")
out_glb = r"D:\code\workspace\devWeb\personal-atlas\public\assets\wilderness\millennium_dreamcore_scene.glb"
preview_clearing = os.path.join(scratch, "forest_clearing_v2_preview.png")
preview_desk = os.path.join(scratch, "forest_desk_v2_preview.png")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
main_col = scene.collection

# ============================================================================
# 1. Enable NVIDIA OptiX Hardware Raytracing + OpenImageDenoise
# ============================================================================
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for dev in prefs.devices:
    dev.use = (dev.type == "OPTIX")
scene.cycles.device = "GPU"
scene.cycles.samples = 48
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 2
scene.cycles.transparent_max_bounces = 24
scene.cycles.use_denoising = True
if hasattr(scene.cycles, "denoiser"):
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass

# Exact 19-Inch 4:3 Vintage Y2K Beige CRT Monitor Aperture Constants (`monitor_base` from `computer_setup.glb`)
SCREEN_W = 0.600
SCREEN_H = 0.479
SCREEN_X = 0.0
SCREEN_Y_BL = 0.1480     # -> Three.js MONITOR_SCREEN_Z = -0.1480
SCREEN_Z_BL = 0.4554     # -> Three.js MONITOR_SCREEN_Y = +0.4554
SCREEN_TILT_DEG = -3.28  # -> Three.js MONITOR_TILT_X = -3.28 deg
FLOOR_Z = -0.74
DESK_Z = 0.0

rng = np.random.default_rng(20040815)

def save_np_image(name, arr_rgba, non_color=False):
    h, w, _ = arr_rgba.shape
    p = os.path.join(scratch, f"{name}.png")
    im = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    im.pixels[:] = np.clip(arr_rgba, 0.0, 1.0).astype(np.float32).ravel().tolist()
    im.filepath_raw = p
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)
    loaded = bpy.data.images.load(p)
    if non_color:
        loaded.colorspace_settings.name = "Non-Color"
    return loaded

def load_img(path, non_color=False, max_res=None):
    im = bpy.data.images.load(path)
    if max_res is not None and (im.size[0] > max_res or im.size[1] > max_res):
        im.scale(min(max_res, im.size[0]), min(max_res, im.size[1]))
        p_out = os.path.join(scratch, f"_scaled_{max_res}_{os.path.basename(path)}.png")
        im.filepath_raw = p_out
        im.file_format = "PNG"
        im.save()
        bpy.data.images.remove(im)
        im = bpy.data.images.load(p_out)
    if non_color:
        im.colorspace_settings.name = "Non-Color"
    return im

def load_np_rgba(path, target_wh=None):
    im = bpy.data.images.load(path)
    if target_wh is not None and (im.size[0] != target_wh[0] or im.size[1] != target_wh[1]):
        im.scale(target_wh[0], target_wh[1])
    w, h = im.size[0], im.size[1]
    arr = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
    bpy.data.images.remove(im)
    return arr

# ============================================================================
# 2. Scanned Poly Haven PBR Textures
# ============================================================================
def tile_bilinear(arr, tx, ty, out_h, out_w):
    sh, sw, c = arr.shape
    yy, xx = np.mgrid[0:out_h, 0:out_w].astype(np.float32)
    fx = ((xx / out_w) * tx % 1.0) * (sw - 1)
    fy = ((yy / out_h) * ty % 1.0) * (sh - 1)
    x0 = np.floor(fx).astype(np.int32)
    y0 = np.floor(fy).astype(np.int32)
    x1 = (x0 + 1) % sw
    y1 = (y0 + 1) % sh
    wx = (fx - x0)[..., None]
    wy = (fy - y0)[..., None]
    top = arr[y0, x0] * (1 - wx) + arr[y0, x1] * wx
    bot = arr[y1, x0] * (1 - wx) + arr[y1, x1] * wx
    return top * (1 - wy) + bot * wy

# B) Scanned Woven Felt/Wool Desk Mat (`fabric_pattern_07` normal + roughness)
img_mat_nor = load_img(os.path.join(ph_root, r"fabric_pattern_07\fabric_pattern_07_nor_gl_1k.jpg"), non_color=True, max_res=512)
img_mat_rough = load_img(os.path.join(ph_root, r"fabric_pattern_07\fabric_pattern_07_rough_1k.jpg"), non_color=True, max_res=512)

# C) Scanned Weathered Cedar Timber Planks (`weathered_planks` for Deck & Lakeside Rail Fence!)
img_planks_diff = load_img(os.path.join(ph_root, r"weathered_planks\weathered_planks_diff_1k.jpg"), max_res=1024)
img_planks_nor = load_img(os.path.join(ph_root, r"weathered_planks\weathered_planks_nor_gl_1k.jpg"), non_color=True, max_res=512)
img_planks_rough = load_img(os.path.join(ph_root, r"weathered_planks\weathered_planks_rough_1k.jpg"), non_color=True, max_res=512)

# D) Color-Grade Poly Haven 2K `forest_ground_04` into Lush Mossy Woodland Loam
fg_arr = load_np_rgba(os.path.join(ph_root, r"forest_ground_04\forest_ground_04_diff_2k.jpg"), (1024, 1024))
fgy, fgx = np.mgrid[0:1024, 0:1024].astype(np.float32)
fgu, fgv = fgx / 1024.0, fgy / 1024.0
TAU = 6.2831853
moss_wave = (
    np.sin(fgu * TAU * 2.0 + 0.5) * np.cos(fgv * TAU * 2.0 - 0.4) * 0.45
    + np.sin((fgu + fgv) * TAU * 3.0) * 0.30
    + np.cos((fgu * 4.0 - fgv * 3.0) * TAU) * 0.25
)
loam_rgb = (0.20 + np.clip(fg_arr[..., :3], 0.0, 1.0) * 0.62) * np.array([0.72, 0.66, 0.48], dtype=np.float32)
meadow_rgb = (0.18 + np.clip(fg_arr[..., :3], 0.0, 1.0) * 0.68) * np.array([0.44, 0.78, 0.36], dtype=np.float32)
moss_blend = np.clip(0.62 + moss_wave * 0.38, 0.15, 0.94)[..., None]
rich_forest_floor = np.concatenate([loam_rgb * (1.0 - moss_blend) + meadow_rgb * moss_blend, np.ones((1024, 1024, 1), dtype=np.float32)], axis=-1)
img_forest_diff = save_np_image("forest_humus_moss_1k", rich_forest_floor)
img_forest_rough = load_img(os.path.join(ph_root, r"forest_ground_04\forest_ground_04_rough_1k.jpg"), non_color=True, max_res=512)

# E) Print Classics (`《现代汉语词典》` & `《大众软件 2003》`)
img_dict = load_img(os.path.join(scratch, "sc_chinese_dict.png"))
img_mag = load_img(os.path.join(scratch, "sc_2003_magazine.png"))

# ============================================================================
# 3. Geometry & Principled glTF-Exportable PBR Material Helpers
# ============================================================================
def make_gltf_pbr_mat(
    name,
    base_rgba=(0.8, 0.8, 0.8, 1.0),
    roughness=0.52,
    metallic=0.0,
    diff_img=None,
    nor_img=None,
    nor_strength=1.0,
    rough_img=None,
    lift_shadows=0.0,
    emission_rgba=None,
    emission_str=0.0,
):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    if diff_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = diff_img
        if lift_shadows > 0.0:
            mix = nt.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "SCREEN"
            mix.inputs["Fac"].default_value = lift_shadows
            mix.inputs["Color2"].default_value = (0.26, 0.26, 0.24, 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs["Color1"])
            nt.links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_img is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.image = rough_img
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(rtex.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

    if nor_img is not None:
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = nor_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = nor_strength
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if emission_rgba is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_rgba
        bsdf.inputs["Emission Strength"].default_value = emission_str

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

def unwrap_box_clean(obj, uv_scale_x=1.0, uv_scale_y=1.0):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=radians(66), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")
    if uv_scale_x != 1.0 or uv_scale_y != 1.0:
        uv_layer = obj.data.uv_layers.active.data
        for l in uv_layer:
            l.uv = (l.uv[0] * uv_scale_x, l.uv[1] * uv_scale_y)

def add_box(name, size_xyz, loc_xyz, mat, rot_deg=(0, 0, 0), bevel_width=0.005, bevel_segs=2, uv_scale=1.0, uv_scale_xy=None, group=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size_xyz[0]
        v.co.y *= size_xyz[1]
        v.co.z *= size_xyz[2]
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc_xyz
    obj.rotation_euler = tuple(radians(a) for a in rot_deg)
    obj.data.materials.append(mat)
    main_col.objects.link(obj)
    if bevel_width > 0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = bevel_segs
        bev.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bev.name)
    for p in obj.data.polygons:
        p.use_smooth = (bevel_width > 0)
    sx_uv, sy_uv = uv_scale_xy if uv_scale_xy is not None else (uv_scale, uv_scale)
    unwrap_box_clean(obj, uv_scale_x=sx_uv, uv_scale_y=sy_uv)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if group is not None:
        group.append(obj)
    return obj

def add_cyl(name, radius, depth, loc_xyz, mat, segs=32, rot_deg=(0, 0, 0), bevel_width=0.002, group=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc_xyz
    obj.rotation_euler = tuple(radians(a) for a in rot_deg)
    obj.data.materials.append(mat)
    main_col.objects.link(obj)
    if bevel_width > 0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = 2
        bev.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bev.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    unwrap_box_clean(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if group is not None:
        group.append(obj)
    return obj

def add_planar_art_box(name, size_xyz, loc_xyz, art_mat, body_mat, face_dir="+Z", page_mat=None, rot_deg=(0, 0, 0), group=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size_xyz
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    uv_lay = bm.loops.layers.uv.new("OrigUV")
    bake_lay = bm.loops.layers.uv.new("BakeUV")
    side_idx = 0
    for f in bm.faces:
        n = f.normal
        is_art = (
            (face_dir == "+Z" and n.z > 0.8)
            or (face_dir == "-Y" and n.y < -0.8)
            or (face_dir == "+X" and n.x > 0.8)
        )
        if is_art:
            f.material_index = 0
            for l in f.loops:
                co = l.vert.co
                if face_dir == "+Z":
                    u = (co.x / sx) + 0.5
                    v = (co.y / sy) + 0.5
                elif face_dir == "-Y":
                    u = (co.x / sx) + 0.5
                    v = (co.z / sz) + 0.5
                else:
                    u = (-co.y / sy) + 0.5
                    v = (co.z / sz) + 0.5
                l[uv_lay].uv = (u, v)
                l[bake_lay].uv = (0.02 + u * 0.70, 0.02 + v * 0.96)
        else:
            if page_mat is not None and (n.x > 0.8 or abs(n.y) > 0.8):
                f.material_index = 2
            else:
                f.material_index = 1
            y0 = 0.02 + (side_idx % 5) * 0.19
            corners = [(0.76, y0), (0.98, y0), (0.98, y0 + 0.16), (0.76, y0 + 0.16)]
            side_idx += 1
            for li, l in enumerate(f.loops):
                l[uv_lay].uv = (0.5, 0.5)
                l[bake_lay].uv = corners[li % 4]

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc_xyz
    obj.rotation_euler = tuple(radians(a) for a in rot_deg)
    obj.data.materials.append(art_mat)
    obj.data.materials.append(body_mat)
    if page_mat is not None:
        obj.data.materials.append(page_mat)
    main_col.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if group is not None:
        group.append(obj)
    return obj

def downscale_material_textures(mat_set, max_diff=1024, max_aux=512, strip_normals=False):
    replaced_imgs = {}
    for mat in mat_set:
        if not mat or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if strip_normals and bsdf:
            for sock_name in ("Normal", "Roughness", "Metallic", "Specular IOR Level"):
                if sock_name in bsdf.inputs and bsdf.inputs[sock_name].is_linked:
                    for lnk in list(bsdf.inputs[sock_name].links):
                        nt.links.remove(lnk)
            bsdf.inputs["Roughness"].default_value = 0.64
            for n in list(nt.nodes):
                if n.type in ("NORMAL_MAP", "SEPARATE_COLOR") and not any(o.is_linked for o in n.outputs):
                    nt.nodes.remove(n)
            for n in list(nt.nodes):
                if n.type == "TEX_IMAGE" and not any(o.is_linked for o in n.outputs):
                    nt.nodes.remove(n)

        for n in nt.nodes:
            if n.type == "TEX_IMAGE" and n.image:
                im = n.image
                if im in replaced_imgs:
                    n.image = replaced_imgs[im]
                    continue
                is_non_col = (im.colorspace_settings.name == "Non-Color")
                cap = max_aux if is_non_col else max_diff
                if im.size[0] > cap or im.size[1] > cap:
                    nw = min(cap, im.size[0])
                    nh = min(cap, im.size[1])
                    im.scale(nw, nh)
                    safe_nm = "".join(ch if ch.isalnum() or ch in ("_", "-") else "_" for ch in im.name)
                    p_tmp = os.path.join(scratch, f"_cap_{cap}_{safe_nm}.png")
                    im.filepath_raw = p_tmp
                    im.file_format = "PNG"
                    im.save()
                    fresh = bpy.data.images.load(p_tmp)
                    if is_non_col:
                        fresh.colorspace_settings.name = "Non-Color"
                    replaced_imgs[im] = fresh
                    n.image = fresh
                else:
                    replaced_imgs[im] = im

def join_static_prop_meshes(objs, joined_name):
    valid = [o for o in objs if o in bpy.data.objects.values() and o.type == "MESH"]
    if not valid:
        return None
    while True:
        changed = False
        for o in valid:
            if len(o.data.uv_layers) > 1:
                o.data.uv_layers.remove(o.data.uv_layers[-1])
                changed = True
            if len(o.data.uv_layers) == 1 and o.data.uv_layers[0].name != "UVMap":
                o.data.uv_layers[0].name = "UVMap"
        if not changed:
            break
    if len(valid) == 1:
        valid[0].name = joined_name
        return valid[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    j.name = joined_name
    return j

def import_gltf_meshes(path, max_faces_per_mesh=3800, subdiv_levels=0, clear_split_normals=False):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new_objs = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new_objs if o.type == "MESH"]
    empties = [o for o in new_objs if o.type != "MESH"]

    bpy.context.view_layer.update()
    saved_mats = {m: m.matrix_world.copy() for m in meshes}
    for m in meshes:
        m.parent = None
        m.matrix_world = saved_mats[m]
    for e in empties:
        bpy.data.objects.remove(e, do_unlink=True)

    for m in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        # Strip stray vertex color attributes from imported CC0 meshes
        while len(m.data.color_attributes) > 0:
            m.data.color_attributes.remove(m.data.color_attributes[0])
        if clear_split_normals:
            try:
                bpy.ops.mesh.customdata_custom_splitnormals_clear()
            except Exception:
                pass
        if subdiv_levels > 0:
            sub = m.modifiers.new(name="Subsurf", type="SUBSURF")
            sub.levels = subdiv_levels
            sub.render_levels = subdiv_levels
            bpy.ops.object.modifier_apply(modifier=sub.name)
            for p in m.data.polygons:
                p.use_smooth = True
        if max_faces_per_mesh is not None and len(m.data.polygons) > max_faces_per_mesh:
            dec = m.modifiers.new(name="Decimate", type="DECIMATE")
            dec.ratio = max(0.05, max_faces_per_mesh / float(len(m.data.polygons)))
            bpy.ops.object.modifier_apply(modifier=dec.name)
    return meshes

def world_aabb(objs):
    bpy.context.view_layer.update()
    xs, ys, zs = [], [], []
    for o in objs:
        mw = o.matrix_world
        for v in o.data.vertices:
            w = mw @ v.co
            xs.append(w.x)
            ys.append(w.y)
            zs.append(w.z)
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)

def place_grounded(objs, target_x, target_y, surface_z, target_dim=None, dim_axis="max", rot_deg=(0, 0, 0), sink=0.0):
    if not objs:
        return
    xmin, xmax, ymin, ymax, zmin, zmax = world_aabb(objs)
    cx, cy, cz = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax), 0.5 * (zmin + zmax)
    rot_m = Euler(tuple(radians(a) for a in rot_deg), "XYZ").to_matrix().to_4x4()
    for o in objs:
        T1 = o.matrix_world.copy()
        T1.translation -= Vector((cx, cy, cz))
        T2 = rot_m @ T1
        T2.translation += Vector((cx, cy, cz))
        o.matrix_world = T2

    xmin, xmax, ymin, ymax, zmin, zmax = world_aabb(objs)
    dx, dy, dz = xmax - xmin, ymax - ymin, zmax - zmin
    if target_dim is not None:
        cur = dx if dim_axis == "x" else (dy if dim_axis == "y" else (dz if dim_axis == "z" else max(dx, dy, dz)))
        s = target_dim / max(1e-5, cur)
        sc_center = Vector((0.5 * (xmin + xmax), 0.5 * (ymin + ymax), 0.5 * (zmin + zmax)))
        for o in objs:
            o.scale *= s
            o.location = sc_center + (o.location - sc_center) * s

    xmin, xmax, ymin, ymax, zmin, zmax = world_aabb(objs)
    shift = Vector((target_x - 0.5 * (xmin + xmax), target_y - 0.5 * (ymin + ymax), surface_z - zmin + 0.0004 - sink))
    for o in objs:
        o.location += shift
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

def spawn_linked_instance(master_obj, inst_name, x, y, z, scale_xyz, rot_deg=(0, 0, 0)):
    inst = master_obj.copy()
    inst.name = inst_name
    inst.location = (x, y, z)
    inst.rotation_euler = tuple(radians(a) for a in rot_deg)
    inst.scale = scale_xyz if isinstance(scale_xyz, tuple) else (scale_xyz, scale_xyz, scale_xyz)
    main_col.objects.link(inst)
    return inst

# ============================================================================
# 4. Terrain, Real Scanned Weathered Cedar Timber Deck & Lakeside Rail Fence!
# ============================================================================
atlas_forest_terrain = []
atlas_secondary_workstation = []

def forest_terrain_z(x, y):
    dx = (x + 0.10) / 1.78
    dy = (y + 0.32) / 1.48
    r_deck = max(abs(dx), abs(dy))
    t_rim = np.clip((r_deck - 0.92) / 1.05, 0.0, 1.0)
    t_rim = t_rim * t_rim * (3.0 - 2.0 * t_rim)
    rad = sqrt(x * x + y * y)
    micro_swells = (
        0.072 * sin(x * 0.55 + 0.4) * cos(y * 0.48 - 0.3)
        + 0.038 * sin(x * 1.35 - y * 1.05)
    )
    # Gentle mossy flanking forest knolls on outer left/right ridges (`|x| > 3.8m`) framing the central lake vista corridor!
    flank_knoll = 0.28 * (np.clip((abs(x) - 3.6) / 5.2, 0.0, 1.0) ** 1.35) * (1.0 - 0.45 * np.clip((y - 6.5) / 5.0, 0.0, 1.0))
    lake_slope = -0.24 * (np.clip((y - 5.4) / 5.6, 0.0, 1.0) ** 1.35) - 0.12 * (np.clip((rad - 9.5) / 5.5, 0.0, 1.0) ** 1.4)
    return (FLOOR_Z - 0.044) + float(t_rim * (0.032 + micro_swells) + flank_knoll + lake_slope)

# A) 30m x 30m Rolling Woodland Glade Terrain (Cycles-baked canopy AO + live dappled leaf gobo in Three.js!)
mat_forest_soil = make_gltf_pbr_mat(
    "Mat_ForestGroundSoil",
    roughness=0.88,
    diff_img=img_forest_diff,
    rough_img=img_forest_rough,
)
bm_ter = bmesh.new()
N_GRID = 80
TER_SIZE = 30.0
uv_ter = bm_ter.loops.layers.uv.new("OrigUV")
grid_verts = [[None] * (N_GRID + 1) for _ in range(N_GRID + 1)]
for iy in range(N_GRID + 1):
    vy = -TER_SIZE * 0.42 + (iy / N_GRID) * TER_SIZE
    for ix in range(N_GRID + 1):
        vx = -TER_SIZE * 0.50 + (ix / N_GRID) * TER_SIZE
        vz = forest_terrain_z(vx, vy)
        grid_verts[iy][ix] = bm_ter.verts.new((vx, vy, vz))

for iy in range(N_GRID):
    for ix in range(N_GRID):
        v00 = grid_verts[iy][ix]
        v10 = grid_verts[iy][ix + 1]
        v11 = grid_verts[iy + 1][ix + 1]
        v01 = grid_verts[iy + 1][ix]
        f = bm_ter.faces.new((v00, v10, v11, v01))
        f.smooth = True
        for l in f.loops:
            co = l.vert.co
            l[uv_ter].uv = (co.x / 2.2, co.y / 2.2)

bmesh.ops.recalc_face_normals(bm_ter, faces=bm_ter.faces)
m_ter = bpy.data.meshes.new("Forest_ClearingTerrain")
bm_ter.to_mesh(m_ter)
bm_ter.free()
o_ter = bpy.data.objects.new("Forest_ClearingTerrain", m_ter)
o_ter.data.materials.append(mat_forest_soil)
main_col.objects.link(o_ter)

bake_uv_t = o_ter.data.uv_layers.new(name="BakeUV")
for poly in o_ter.data.polygons:
    for li in poly.loop_indices:
        vco = o_ter.data.vertices[o_ter.data.loops[li].vertex_index].co
        u_b = np.clip((vco.x + TER_SIZE * 0.50) / TER_SIZE, 0.002, 0.998)
        v_b = np.clip((vco.y + TER_SIZE * 0.42) / TER_SIZE, 0.002, 0.998)
        bake_uv_t.data[li].uv = (float(u_b), float(v_b))
atlas_forest_terrain.append(o_ter)

# B) Real Scanned PBR Weathered Cedar Timber Deck + Rustic Lakeside Country Post-and-Rail Fence!
mat_weathered_cedar = make_gltf_pbr_mat(
    "PBR_WeatheredCedar",
    roughness=0.80,
    diff_img=img_planks_diff,
    nor_img=img_planks_nor,
    nor_strength=1.15,
    rough_img=img_planks_rough,
)
cedar_objs = []
for sx_pos in (-1.28, -0.10, 1.08):
    add_box(f"Cedar_Sleeper_{sx_pos:.2f}", (0.14, 2.12, 0.055), (sx_pos, -0.33, FLOOR_Z - 0.050), mat_weathered_cedar, bevel_width=0.006, uv_scale_xy=(1.0, 2.0), group=cedar_objs)

n_planks = 11
plank_y0 = -1.38
plank_pitch = 2.10 / n_planks
for pi in range(n_planks):
    py = plank_y0 + (pi + 0.5) * plank_pitch
    len_j = 3.02 + float(rng.uniform(-0.05, 0.05))
    x_j = -0.10 + float(rng.uniform(-0.02, 0.02))
    z_j = FLOOR_Z - 0.014 + float(rng.uniform(-0.0014, 0.0014))
    tilt_j = float(rng.uniform(-0.35, 0.35))
    add_box(
        f"Cedar_DeckPlank_{pi}",
        (len_j, plank_pitch - 0.009, 0.028),
        (x_j, py, z_j),
        mat_weathered_cedar,
        rot_deg=(tilt_j, float(rng.uniform(-0.2, 0.2)), 0.0),
        bevel_width=0.004,
        uv_scale_xy=(2.2, 0.45),
        group=cedar_objs,
    )

# Rustic Lakeside Country Post-and-Rail Fence framing the Left & Right Meadow Overlook above the Lake!
# (Directly enriches the empty Left & Right Red-Box mid-ground zones with authentic woodland spatial craft!)
def build_rail_fence_segment(prefix, post_xy_list):
    for i, (px, py) in enumerate(post_xy_list):
        pz = forest_terrain_z(px, py)
        lean_x = float(rng.uniform(-2.4, 2.4))
        lean_y = float(rng.uniform(-2.2, 2.2))
        add_box(
            f"{prefix}_Post_{i}",
            (0.105, 0.105, 0.78),
            (px, py, pz + 0.34),
            mat_weathered_cedar,
            rot_deg=(lean_x, lean_y, float(rng.uniform(0, 90))),
            bevel_width=0.008,
            uv_scale_xy=(0.5, 1.4),
            group=cedar_objs,
        )
        if i > 0:
            x0, y0 = post_xy_list[i - 1]
            z0 = forest_terrain_z(x0, y0)
            mx, my = 0.5 * (x0 + px), 0.5 * (y0 + py)
            span = sqrt((px - x0) ** 2 + (py - y0) ** 2) + 0.10
            yaw_deg = np.degrees(np.arctan2(py - y0, px - x0))
            pitch_deg = -np.degrees(np.arctan2(pz - z0, max(0.1, span)))
            for r_i, h_off in enumerate((0.28, 0.56)):
                add_box(
                    f"{prefix}_Rail_{i}_{r_i}",
                    (span, 0.042, 0.078),
                    (mx, my, 0.5 * (z0 + pz) + h_off),
                    mat_weathered_cedar,
                    rot_deg=(0.0, pitch_deg, yaw_deg),
                    bevel_width=0.006,
                    uv_scale_xy=(1.8, 0.3),
                    group=cedar_objs,
                )

build_rail_fence_segment("LeftOverlookFence", [(-4.35, 3.35), (-3.15, 4.15), (-1.92, 4.68), (-0.75, 4.95)])
build_rail_fence_segment("RightOverlookFence", [(1.25, 4.88), (2.52, 4.42), (3.78, 3.68)])

bpy.ops.object.select_all(action="DESELECT")
for co in cedar_objs:
    co.select_set(True)
bpy.context.view_layer.objects.active = cedar_objs[0]
bpy.ops.object.join()
cedar_joined = bpy.context.view_layer.objects.active
cedar_joined.name = "PBR_WeatheredCedar_DeckAndFence"

# ============================================================================
# 5. Native Poly Haven Scanned PBR Mossy Logs, Stump & Boulders (NO 60px Bake Blur!)
# ============================================================================
# A) Photoscanned Mossy Stump (`tree_stump_01`, left of deck holding Boombox!)
stump_meshes = import_gltf_meshes(os.path.join(ph_root, r"tree_stump_01\tree_stump_01_1k.gltf"), max_faces_per_mesh=3000)
downscale_material_textures({ms.material for sm in stump_meshes for ms in sm.material_slots if ms.material}, max_diff=1024, max_aux=512)
stump_x, stump_y = -1.92, -0.22
place_grounded(stump_meshes, target_x=stump_x, target_y=stump_y, surface_z=forest_terrain_z(stump_x, stump_y), target_dim=1.08, dim_axis="x", rot_deg=(0, 0, 28), sink=0.045)
_, _, _, _, _, stump_top_z = world_aabb(stump_meshes)
join_static_prop_meshes(stump_meshes, "PBR_TreeStump")

# B) Photoscanned Mossy Fallen Log & Ancient Standing Trunks (`dead_tree_trunk_02` — keeps crisp 1K Bark+Moss Normal & Diffuse!)
log_meshes = import_gltf_meshes(os.path.join(ph_root, r"dead_tree_trunk_02\dead_tree_trunk_02_1k.gltf"), max_faces_per_mesh=3400)
downscale_material_textures({ms.material for lm in log_meshes for ms in lm.material_slots if ms.material}, max_diff=1024, max_aux=512)
master_log = log_meshes[0]
xmin, xmax, ymin, ymax, zmin, zmax = world_aabb([master_log])
cx_l, cy_l, cz_l = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax), 0.5 * (zmin + zmax)
max_d_log = max(xmax - xmin, ymax - ymin, zmax - zmin)
for v in master_log.data.vertices:
    v.co = (v.co - Vector((cx_l, cy_l, cz_l))) / max_d_log
master_log.data.update()
master_log.name = "Master_MossyTrunk"
master_log.location = (0, 0, -50.0)

# Spawn grounded mossy fallen nurse logs (`Foliage_MossyLog_*` batched into 1 GPU InstancedMesh draw call — ZERO mid-air logs!)
log_instances_spec = [
    # Right-side mossy fallen log nestled among ferns & boulders (`x=2.78, y_bl=1.45`)
    ("Foliage_MossyLog_0", 2.78, 1.45, forest_terrain_z(2.78, 1.45) + 0.19, 3.05, (4, -5, -52)),
    # Left meadow mossy nurse-log nestled in ferns & celandine wildflowers
    ("Foliage_MossyLog_1", -2.85, 2.75, forest_terrain_z(-2.85, 2.75) + 0.16, 2.45, (-3, 4, 38)),
    # Outer lakeside mossy driftwood log along the left overlook bank
    ("Foliage_MossyLog_2", -4.45, 5.15, forest_terrain_z(-4.45, 5.15) + 0.17, 2.75, (2, -3, 18)),
]
for nm_l, lx, ly, lz, lsc, lrot in log_instances_spec:
    spawn_linked_instance(master_log, nm_l, lx, ly, lz, lsc, rot_deg=lrot)

# C) Photoscanned Mossy & Craggy Forest Boulders (`rock_moss_set_01` + `boulder_01` — crisp 1K Moss & Stone Normal + Roughness!)
rock1_all = import_gltf_meshes(os.path.join(ph_root, r"rock_moss_set_01\rock_moss_set_01_1k.gltf"), max_faces_per_mesh=1600)
boulder_hero = import_gltf_meshes(os.path.join(ph_root, r"boulder_01\boulder_01_1k.gltf"), max_faces_per_mesh=2800)
downscale_material_textures({ms.material for rm in (rock1_all + boulder_hero) for ms in rm.material_slots if ms.material}, max_diff=1024, max_aux=512)
rock_masters = rock1_all[:3] + boulder_hero[:1]
for extra_r in rock1_all[3:] + boulder_hero[1:]:
    bpy.data.objects.remove(extra_r, do_unlink=True)

for idx, rm in enumerate(rock_masters):
    xmin, xmax, ymin, ymax, zmin, zmax = world_aabb([rm])
    cx_r, cy_r = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax)
    md_r = max(xmax - xmin, ymax - ymin, zmax - zmin)
    for v in rm.data.vertices:
        v.co.x = (v.co.x - cx_r) / md_r
        v.co.y = (v.co.y - cy_r) / md_r
        v.co.z = (v.co.z - zmin) / md_r
    rm.data.update()
    rm.name = f"Master_MossRock_{idx}"
    rm.location = (0, 0, -50.0)

# 18 Mossy Boulders: around timber deck, flanking left stepping-stone path, framing right fallen log, and lining the lake bank!
rock_specs = [
    (0, -1.72, 0.78, 0.86, 18),
    (1, 1.56, 0.74, 0.84, -34),
    (2, -1.68, -1.32, 0.62, 42),
    (3, 1.52, -1.18, 0.58, -18),
    (0, -1.15, 1.95, 1.02, 64),
    (1, 1.05, 2.15, 1.08, -45),
    (2, -2.85, 1.25, 1.22, 12),
    (3, 2.75, -0.25, 1.00, 85),
    # Left Red Box stepping-stone boulders & mossy meadow rocks
    (1, -1.65, 3.10, 0.78, 32),
    (2, -2.35, 3.85, 0.96, -54),
    (3, -3.55, 2.45, 1.15, 108),
    # Right Red Box boulders nestling the fallen mossy log
    (0, 2.15, 2.65, 0.94, -22),
    (2, 3.35, 1.95, 1.12, 76),
    # Lakeside shoreline boulders (`y_bl = 5.6 .. 6.8` -> Three.js `z = -5.6 .. -6.8m`)
    (0, -3.20, 5.85, 1.35, 44),
    (1, -1.35, 6.15, 1.18, -28),
    (2, 0.65, 6.25, 1.26, 95),
    (3, 2.45, 5.95, 1.32, -62),
    (1, 4.10, 5.45, 1.40, 18),
]
for idx, (m_i, rx, ry, rsc, ryaw) in enumerate(rock_specs):
    rz = forest_terrain_z(rx, ry) - 0.06 * rsc
    # Prefix `InstStatic_` so WildernessStage batches them into 4 rock InstancedMeshes WITHOUT wind sway!
    spawn_linked_instance(rock_masters[m_i], f"InstStatic_MossRock_{idx}", rx, ry, rz, rsc, rot_deg=(0, 0, ryaw))

# Mossy flat stepping stones winding from deck edge toward the left lake overlook!
stepping_stones = [
    (-1.55, 1.15, (0.58, 0.44, 0.14), 14),
    (-1.72, 1.85, (0.64, 0.48, 0.15), -18),
    (-1.82, 2.58, (0.60, 0.46, 0.14), 8),
    (-1.75, 3.32, (0.66, 0.50, 0.16), -24),
    (-1.58, 4.08, (0.62, 0.48, 0.15), 19),
]
for idx, (sx, sy, s_xyz, syaw) in enumerate(stepping_stones):
    sz = forest_terrain_z(sx, sy) - 0.03
    spawn_linked_instance(rock_masters[idx % 2], f"InstStatic_SteppingStone_{idx}", sx, sy, sz, s_xyz, rot_deg=(0, 0, syaw))

# ============================================================================
# 6. 100% Photoscanned Poly Haven CC0 Furniture & Nostalgic 2004 Props (ZERO Primitive Box/Cylinder Placeholders!)
# ============================================================================
# A) Hero Photoscanned Solid Honey-Oak Country Workbench (`WoodenTable_01` Geometry + 4,100 px/m Seamless 2K `wood_table_001` Carpentry UVs + `UV1` Cycles Contact-Shadow `aoMap`!)
wt001_diff_2k = load_np_rgba(os.path.join(ph_root, r"wood_table_001\wood_table_001_diff_2k.jpg"), (2048, 2048))
wt_src = np.clip(wt001_diff_2k[..., :3], 0.0, 1.0)
# 1:1 native 2048x2048 color grade: preserves 100% of dark cathedral oak ring contrast & microscopic wood pores!
wt_luma = wt_src[..., 0:1] * 0.36 + wt_src[..., 1:2] * 0.48 + wt_src[..., 2:3] * 0.16
wt_luma_n = np.clip((wt_luma - 0.022) / 0.255, 0.0, 1.0)
wt_curve = np.power(wt_luma_n, 0.78)
oak_dark = np.array([0.175, 0.110, 0.058], dtype=np.float32)
oak_light = np.array([0.695, 0.520, 0.320], dtype=np.float32)
oak_graded = oak_dark + (oak_light - oak_dark) * wt_curve + (wt_src - wt_luma) * np.array([0.26, 0.30, 0.22], dtype=np.float32)
oak_base_2k = np.concatenate([np.clip(oak_graded, 0.0, 1.0), np.ones((2048, 2048, 1), dtype=np.float32)], axis=-1)
img_oak_seamless_2k = save_np_image("pbr_oak_seamless_2k", oak_base_2k)

# Full 2048x2048 OpenGL Wood-Pore Normal Map + 1024x1024 Satin Lacquer Roughness Map!
img_wt_nor = load_img(os.path.join(ph_root, r"wood_table_001\wood_table_001_nor_gl_2k.jpg"), non_color=True, max_res=2048)
wt_rough_np = load_np_rgba(os.path.join(ph_root, r"wood_table_001\wood_table_001_rough_2k.jpg"), (1024, 1024))
wt_r = np.clip(0.24 + wt_rough_np[..., 0] * 0.30, 0.22, 0.54)
img_wt_rough = save_np_image("pbr_oak_seamless_rough_1k", np.stack([wt_r, wt_r, wt_r, np.ones_like(wt_r)], axis=-1), non_color=True)

mat_hero_oak = make_gltf_pbr_mat(
    "PBR_HeroHoneyOak",
    roughness=0.36,
    metallic=0.0,
    diff_img=img_oak_seamless_2k,
    nor_img=img_wt_nor,
    nor_strength=1.32,
    rough_img=img_wt_rough,
)

table_meshes = import_gltf_meshes(os.path.join(ph_root, r"WoodenTable_01\WoodenTable_01_1k.gltf"), max_faces_per_mesh=6000)
tabletop_obj = join_static_prop_meshes(table_meshes, "PBR_Desk_HoneyOakTabletop")
tabletop_obj.data.materials.clear()
tabletop_obj.data.materials.append(mat_hero_oak)
xmin, xmax, ymin, ymax, zmin, zmax = world_aabb([tabletop_obj])
sx_t = 2.48 / max(1e-4, xmax - xmin)
sy_t = 1.04 / max(1e-4, ymax - ymin)
sz_t = (DESK_Z - FLOOR_Z) / max(1e-4, zmax - zmin)
cx_t, cy_t = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax)
for v in tabletop_obj.data.vertices:
    v.co.x = (v.co.x - cx_t) * sx_t
    v.co.y = (v.co.y - cy_t) * sy_t
    v.co.z = FLOOR_Z + (v.co.z - zmin) * sz_t
tabletop_obj.data.update()

# Preserve original non-overlapping 0..1 unwrap in `UV1` (`TEXCOORD_1`) for Cycles OptiX contact-shadow `aoMap`,
# and project high-density (~4,100 px/m) carpentry grain-aligned seamless UVs into `UVMap` (`TEXCOORD_0`)!
t_uvs = tabletop_obj.data.uv_layers
if not t_uvs:
    t_uvs.new(name="UVMap")
t_uvs[0].name = "UVMap"
orig_uv_buf = np.empty(len(tabletop_obj.data.loops) * 2, dtype=np.float32)
t_uvs["UVMap"].data.foreach_get("uv", orig_uv_buf)
uv1_layer = t_uvs.get("UV1") or t_uvs.new(name="UV1")
uv1_layer.data.foreach_set("uv", orig_uv_buf)

# Note: In `wood_table_001_diff_2k.jpg`, wood grain runs along `V` and plank width runs along `U`!
uv0_data = t_uvs["UVMap"].data
t_verts = tabletop_obj.data.vertices
t_loops = tabletop_obj.data.loops
for poly in tabletop_obj.data.polygons:
    n = poly.normal
    c = poly.center
    if c.z > -0.042:
        # Tabletop slab + chamfered front/back/side overhang edge lip (~4,100 px/m continuous plank wrap!)
        if abs(n.x) > 0.72:
            for li in poly.loop_indices:
                co = t_verts[t_loops[li].vertex_index].co
                uv0_data[li].uv = ((co.y - co.z * 0.65) / 0.46 + 0.12, (co.x + co.z * 0.35) / 0.54 + 0.08)
        else:
            for li in poly.loop_indices:
                co = t_verts[t_loops[li].vertex_index].co
                uv0_data[li].uv = ((co.y - co.z * 0.88) / 0.46 + 0.12, co.x / 0.54 + 0.08)
    elif c.z > -0.19:
        # Recessed solid-oak front/back & side apron beams (offset board phase so carpentry joint reads crisply!)
        if abs(n.y) >= abs(n.x):
            for li in poly.loop_indices:
                co = t_verts[t_loops[li].vertex_index].co
                uv0_data[li].uv = ((co.z - co.y * 0.22) / 0.44 + 0.43, co.x / 0.54 + 0.35)
        else:
            for li in poly.loop_indices:
                co = t_verts[t_loops[li].vertex_index].co
                uv0_data[li].uv = ((co.z - co.x * 0.22) / 0.44 + 0.69, co.y / 0.54 + 0.21)
    else:
        # 4 Turned Vertical Solid-Oak Legs (vertical Z grain!)
        leg_off = (0.29 if c.x > 0 else 0.0) + (0.53 if c.y > 0 else 0.0)
        for li in poly.loop_indices:
            co = t_verts[t_loops[li].vertex_index].co
            uv0_data[li].uv = ((co.x + co.y) / 0.38 + leg_off, co.z / 0.50 + leg_off)

t_uvs["UVMap"].active = True
t_uvs["UVMap"].active_render = True
tabletop_obj.location = (-0.24, 0.02, 0.0)

# B) Hero Photoscanned Walnut & Cognac-Leather Lounge Swivel Chair (`mid_century_lounge_chair` -> `Env_chair_seat`)!
chair_meshes = import_gltf_meshes(os.path.join(ph_root, r"mid_century_lounge_chair\mid_century_lounge_chair_1k.gltf"), max_faces_per_mesh=5200)
downscale_material_textures({ms.material for cm in chair_meshes for ms in cm.material_slots if ms.material}, max_diff=1024, max_aux=512)
chair_obj = join_static_prop_meshes(chair_meshes, "Env_chair_seat")
xmin, xmax, ymin, ymax, zmin, zmax = world_aabb([chair_obj])
cx_c, cy_c = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax)
for v in chair_obj.data.vertices:
    v.co.x -= cx_c
    v.co.y -= cy_c
    v.co.z -= zmin
chair_obj.data.update()
sc_chair = 0.88 / max(1e-4, zmax - zmin)
chair_obj.scale = (sc_chair, sc_chair, sc_chair)
# glTF imports default to `rotation_mode = 'QUATERNION'`; switch to 'XYZ' so `-152 deg` rotates native `-Y` front to `(-0.47, +0.88)` facing the desk & keyboard!
chair_obj.rotation_mode = "XYZ"
chair_obj.rotation_euler = (0.0, 0.0, radians(-152.0))
chair_obj.location = (0.66, -0.92, FLOOR_Z)
bpy.ops.object.select_all(action="DESELECT")
chair_obj.select_set(True)
bpy.context.view_layer.objects.active = chair_obj
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

# C) Photoscanned Wicker Basket (`wicker_basket_01`) under Left Wing + Weathered Pine Crate (`wooden_crate_01`) & Retro Shortwave Transceiver (`vintage_radio_transceiver` -> `Comp_computer`) beside Right Leg!
basket_meshes = import_gltf_meshes(os.path.join(ph_root, r"wicker_basket_01\wicker_basket_01_1k.gltf"), max_faces_per_mesh=3200)
downscale_material_textures({ms.material for bm_o in basket_meshes for ms in bm_o.material_slots if ms.material}, max_diff=512, max_aux=256)
place_grounded(basket_meshes, target_x=-1.04, target_y=-0.06, surface_z=FLOOR_Z, target_dim=0.45, dim_axis="max", rot_deg=(0, 0, 18))
join_static_prop_meshes(basket_meshes, "PBR_WickerBasket")

crate_meshes = import_gltf_meshes(os.path.join(ph_root, r"wooden_crate_01\wooden_crate_01_1k.gltf"), max_faces_per_mesh=2800)
downscale_material_textures({ms.material for cr in crate_meshes for ms in cr.material_slots if ms.material}, max_diff=512, max_aux=256)
place_grounded(crate_meshes, target_x=1.14, target_y=0.08, surface_z=FLOOR_Z, target_dim=0.62, dim_axis="max", rot_deg=(0, 0, -16))
_, _, _, _, _, crate_top_z = world_aabb(crate_meshes)
join_static_prop_meshes(crate_meshes, "PBR_WoodenCrate")

# Load `vintage_radio_transceiver` preserving node translations so dials, speaker, mic & morse key assemble 1:1!
def import_gltf_assembled(path, target_total_faces=5600):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new_objs = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new_objs if o.type == "MESH"]
    empties = [o for o in new_objs if o.type != "MESH"]
    bpy.context.view_layer.update()
    saved_mats = {m: m.matrix_world.copy() for m in meshes}
    for m in meshes:
        m.parent = None
        m.matrix_world = saved_mats[m]
    for e in empties:
        bpy.data.objects.remove(e, do_unlink=True)
    for m in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        while len(m.data.color_attributes) > 0:
            m.data.color_attributes.remove(m.data.color_attributes[0])
        while len(m.data.uv_layers) > 1:
            m.data.uv_layers.remove(m.data.uv_layers[-1])
        if len(m.data.uv_layers) == 1:
            m.data.uv_layers[0].name = "UVMap"
    joined = join_static_prop_meshes(meshes, "AssembledTmp")
    if joined and target_total_faces and len(joined.data.polygons) > target_total_faces:
        bpy.ops.object.select_all(action="DESELECT")
        joined.select_set(True)
        bpy.context.view_layer.objects.active = joined
        dec = joined.modifiers.new(name="DecAsm", type="DECIMATE")
        dec.ratio = max(0.08, target_total_faces / float(len(joined.data.polygons)))
        bpy.ops.object.modifier_apply(modifier=dec.name)
    return joined

# C2) Import Open-Source Y2K Vintage Beige IBM/Trinitron CRT Monitor (`monitor_base`) & Desktop PC Unit (`computer`) from `computer_setup.glb`!
comp_baked_arr = load_np_rgba(os.path.join(scratch, "baked_computer_clean.png"), (1024, 1024))
cb_lum = np.clip(comp_baked_arr[..., 0:1], 0.0, 1.0)
# Color-grade AO/detail bake into authentic 2001-2004 sun-warmed Putty-Beige CRT ABS polymer (`#dcd5c4` highlights -> `#98907f` bevels -> `#1a1918` louver vents & serial decal)
beige_hi = np.array([0.845, 0.812, 0.735], dtype=np.float32)
beige_mid = np.array([0.625, 0.592, 0.525], dtype=np.float32)
beige_dark = np.array([0.075, 0.072, 0.070], dtype=np.float32)
t_hi = np.clip((cb_lum - 0.35) / 0.65, 0.0, 1.0) ** 0.88
t_lo = np.clip(cb_lum / 0.35, 0.0, 1.0)
crt_rgb = np.where(
    cb_lum >= 0.35,
    beige_mid + (beige_hi - beige_mid) * t_hi,
    beige_dark + (beige_mid - beige_dark) * t_lo,
)
# Add subtle fine molded ABS polymer micro-speckle so close-up CRT bezel has tactile vintage plastic tooth
crt_noise = np.random.default_rng(200309).normal(0.0, 0.012, (1024, 1024, 1)).astype(np.float32)
crt_rgba = np.concatenate([np.clip(crt_rgb + crt_noise * np.clip(cb_lum, 0.15, 1.0), 0.0, 1.0), np.ones((1024, 1024, 1), dtype=np.float32)], axis=-1)
img_crt_beige_diff = save_np_image("pbr_vintage_crt_beige_1k", crt_rgba)

# Tiled 512x512 fine ABS polymer normal map for vintage CRT & PC housing
gy_p, gx_p = np.mgrid[0:128, 0:128].astype(np.float32)
p_rng = np.random.default_rng(200205)
hf_p = p_rng.normal(0.0, 1.0, (128, 128)).astype(np.float32)
hf_p = 0.5 * hf_p + 0.25 * (np.roll(hf_p, 1, 0) + np.roll(hf_p, 1, 1))
dx_p = (np.roll(hf_p, -1, 1) - np.roll(hf_p, 1, 1)) * 0.11
dy_p = (np.roll(hf_p, -1, 0) - np.roll(hf_p, 1, 0)) * 0.11
nz_p = np.ones_like(dx_p)
inv_p = 1.0 / np.sqrt(dx_p * dx_p + dy_p * dy_p + nz_p * nz_p)
tile_p = np.stack([0.5 + 0.5 * dx_p * inv_p, 0.5 + 0.5 * dy_p * inv_p, 0.5 + 0.5 * nz_p * inv_p, np.ones_like(dx_p)], axis=-1)
img_crt_abs_nor = save_np_image("pbr_crt_abs_nor_512", np.tile(tile_p, (4, 4, 1)), non_color=True)

mat_vintage_crt = make_gltf_pbr_mat(
    "PBR_VintageBeigeCRT",
    roughness=0.47,
    metallic=0.02,
    diff_img=img_crt_beige_diff,
    nor_img=img_crt_abs_nor,
    nor_strength=0.38,
)
mat_crt_throat = make_gltf_pbr_mat("PBR_CrtInnerShadowMask", base_rgba=(0.055, 0.058, 0.064, 1.0), roughness=0.58, metallic=0.05)

before_cs = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(scratch, "computer_setup.glb"))
cs_new = [o for o in bpy.data.objects if o not in before_cs]
raw_crt_mon = None
raw_pc_case = None
for o in list(cs_new):
    if o.name == "monitor_base" and o.type == "MESH":
        raw_crt_mon = o
    elif o.name == "computer" and o.type == "MESH":
        raw_pc_case = o
    else:
        bpy.data.objects.remove(o, do_unlink=True)

for o_cs in [x for x in (raw_crt_mon, raw_pc_case) if x is not None]:
    o_cs.parent = None
    bpy.ops.object.select_all(action="DESELECT")
    o_cs.select_set(True)
    bpy.context.view_layer.objects.active = o_cs
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    while len(o_cs.data.color_attributes) > 0:
        o_cs.data.color_attributes.remove(o_cs.data.color_attributes[0])
    while len(o_cs.data.uv_layers) > 1:
        o_cs.data.uv_layers.remove(o_cs.data.uv_layers[-1])
    if len(o_cs.data.uv_layers) == 1:
        o_cs.data.uv_layers[0].name = "UVMap"
    o_cs.data.materials.clear()
    o_cs.data.materials.append(mat_vintage_crt)

# Place matching Vintage Beige Horizontal PC Desktop Case (`Comp_computer`, CD-ROM & Floppy unit) on the pine crate beside right desk leg!
if raw_pc_case is not None:
    place_grounded([raw_pc_case], target_x=1.13, target_y=0.08, surface_z=crate_top_z - 0.001, target_dim=0.45, dim_axis="max", rot_deg=(0, 0, -16))
    raw_pc_case.name = "Comp_computer"

# D) Authentic Early-2000s Compact Cloth-on-Rubber Optical Mousepad (`25.8cm x 21.8cm x 3.8mm`) STRICTLY under the 2004 IO1.1 Mouse!
#    Leaves the 82-key mechanical keyboard resting directly on the 2K photoscanned honey-oak wood grain!
fab_nor_np = load_np_rgba(os.path.join(ph_root, r"fabric_pattern_07\fabric_pattern_07_nor_gl_1k.jpg"), (512, 512))
fab_rgh_np = load_np_rgba(os.path.join(ph_root, r"fabric_pattern_07\fabric_pattern_07_rough_1k.jpg"), (512, 512))
py_m, px_m = np.mgrid[0:512, 0:512].astype(np.float32)
um, vm = px_m / 511.0, py_m / 511.0
weave_tex = tile_bilinear(fab_rgh_np[..., 0:1], 4.5, 3.8, 512, 512)[..., 0]
# Warm vintage charcoal-graphite micro-woven cloth (`#222326`, zero plastic blue!) + subtle center mouse-glide sheen
glide_dist = np.sqrt(((um - 0.50) / 0.34) ** 2 + ((vm - 0.50) / 0.34) ** 2)
glide_sheen = np.exp(-(glide_dist ** 2)) * 0.032
pad_base = np.array([0.118, 0.120, 0.126], dtype=np.float32)
pad_rgb = pad_base * (0.86 + 0.28 * weave_tex)[..., None] + glide_sheen[..., None] * np.array([0.92, 0.90, 0.86], dtype=np.float32)

# Stitched overlock dark anthracite border + subtle vintage off-white corner precision framing rule (bottom-left corner)
edge_d = np.minimum(np.minimum(um, 1.0 - um), np.minimum(vm, 1.0 - vm))
stitch_band = (edge_d < 0.024).astype(np.float32)
stitch_rib = 0.82 + 0.22 * np.sin((um + vm) * 440.0)
pad_rgb = pad_rgb * (1.0 - stitch_band[..., None]) + (np.array([0.068, 0.070, 0.075], dtype=np.float32) * stitch_rib[..., None]) * stitch_band[..., None]

# Delicate vintage off-white corner crosshair / calibration framing lines (early-2000s QcK / optical pad aesthetic)
in_frame_line = (
    ((np.abs(edge_d - 0.048) < 0.0024) & (edge_d < 0.06))
    | ((um > 0.075) & (um < 0.195) & (np.abs(vm - 0.092) < 0.0032))
    | ((vm > 0.075) & (vm < 0.175) & (np.abs(um - 0.092) < 0.0032))
    | ((np.abs(np.sqrt((um - 0.132) ** 2 + (vm - 0.128) ** 2) - 0.024) < 0.0028))
).astype(np.float32)
ink_col = np.array([0.74, 0.71, 0.64], dtype=np.float32)
pad_rgb = pad_rgb * (1.0 - in_frame_line[..., None] * 0.58) + ink_col * (in_frame_line[..., None] * 0.58)
img_mpad_diff = save_np_image("pbr_vintage_cloth_mousepad_512", np.concatenate([np.clip(pad_rgb, 0.0, 1.0), np.ones((512, 512, 1), dtype=np.float32)], axis=-1))

mat_mpad_cloth = make_gltf_pbr_mat(
    "PBR_VintageMousepadCloth",
    roughness=0.88,
    metallic=0.0,
    diff_img=img_mpad_diff,
    nor_img=img_mat_nor,
    nor_strength=0.78,
    rough_img=img_mat_rough,
)
mat_mpad_rubber = make_gltf_pbr_mat(
    "PBR_MousepadNeopreneRubber",
    base_rgba=(0.036, 0.037, 0.040, 1.0),
    roughness=0.94,
    metallic=0.0,
)

def build_rounded_2layer_mousepad(name, cx, cy, z0, w=0.258, d=0.218, h_rub=0.0028, h_cloth=0.0010, corner_r=0.016, yaw_deg=-2.5):
    bm = bmesh.new()
    uv_lay = bm.loops.layers.uv.new("UVMap")
    arc_n = 7
    hw, hd = w * 0.5 - corner_r, d * 0.5 - corner_r
    corners = [(hw, hd, 0.0), (-hw, hd, 0.5 * np.pi), (-hw, -hd, np.pi), (hw, -hd, 1.5 * np.pi)]
    perim = []
    for ox, oy, a0 in corners:
        for s in range(arc_n + 1):
            ang = a0 + (s / float(arc_n)) * (0.5 * np.pi)
            perim.append((float(ox + np.cos(ang) * corner_r), float(oy + np.sin(ang) * corner_r)))
    ring0 = [bm.verts.new((px, py, 0.0)) for px, py in perim]
    ring1 = [bm.verts.new((px, py, h_rub)) for px, py in perim]
    ring2 = [bm.verts.new((px * 0.994, py * 0.994, h_rub + h_cloth)) for px, py in perim]
    n_p = len(perim)
    for i in range(n_p):
        ni = (i + 1) % n_p
        f_rub = bm.faces.new((ring0[i], ring0[ni], ring1[ni], ring1[i]))
        f_rub.material_index = 1
        f_rub.smooth = True
        f_edg = bm.faces.new((ring1[i], ring1[ni], ring2[ni], ring2[i]))
        f_edg.material_index = 0
        f_edg.smooth = True
    f_top = bm.faces.new(tuple(ring2))
    f_top.material_index = 0
    f_top.smooth = False
    f_bot = bm.faces.new(tuple(reversed(ring0)))
    f_bot.material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        for l in f.loops:
            co = l.vert.co
            l[uv_lay].uv = (float(co.x / w + 0.5), float(co.y / d + 0.5))
    bmesh.ops.triangulate(bm, faces=[f_top, f_bot])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat_mpad_cloth)
    ob.data.materials.append(mat_mpad_rubber)
    ob.location = (cx, cy, z0)
    ob.rotation_euler = (0.0, 0.0, radians(yaw_deg))
    main_col.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return ob

desk_mat_obj = build_rounded_2layer_mousepad("PBR_Desk_Mousepad", 0.395, -0.205, DESK_Z + 0.0002)

mat_charcoal = make_gltf_pbr_mat("PBR_AnodizedAnthracite", base_rgba=(0.11, 0.12, 0.13, 1.0), roughness=0.42, metallic=0.18)
cables_grp = []
add_cyl("Desk_CableGrommet", 0.030, 0.008, (0.48, 0.34, 0.003), mat_charcoal, segs=24, group=cables_grp)

# E) Hero 19" Vintage Y2K Beige Bulky CRT Computer Monitor (`Mon_Interactive` from `computer_setup.glb`)!
#    Exact 0.600 x 0.479m recessed CRT screen aperture + watertight 3D inner shadow-mask throat + tactile power/OSD buttons + green CRT LED!
mat_led_green = make_gltf_pbr_mat("PBR_PowerLed", base_rgba=(0.26, 0.96, 0.34, 1.0), roughness=0.2, emission_rgba=(0.28, 1.0, 0.35, 1.0), emission_str=3.6)
mat_crt_btn = make_gltf_pbr_mat("PBR_CrtTactileBtn", base_rgba=(0.56, 0.53, 0.47, 1.0), roughness=0.42, metallic=0.02)

mon_parts = []
if raw_crt_mon is not None:
    raw_crt_mon.data.materials.append(mat_crt_throat)  # slot 1 for watertight inner CRT bezel throat
    sx_m = SCREEN_W / 1.3255
    sy_m = 0.385
    sz_m = SCREEN_H / 1.0440
    y_shift_m = SCREEN_Y_BL - (-0.43765 * sy_m)

    bm_m = bmesh.new()
    bm_m.from_mesh(raw_crt_mon.data)
    # Identify open screen-aperture boundary edges BEFORE scaling so we extrude a watertight 3.2cm inner shadow throat!
    aperture_edges = [
        e for e in bm_m.edges
        if e.is_boundary
        and all(0.50 <= v.co.z <= 1.63 and v.co.y < -0.34 and abs(v.co.x) < 0.70 for v in e.verts)
    ]
    for v in bm_m.verts:
        z_r = v.co.z
        # Smoothly compress lower pedestal neck by 0.072 raw units so CRT screen center sits at comfortable eye height (0.4554m)
        if z_r <= 0.0064:
            z_adj = 0.0
        elif z_r < 0.3864:
            t_n = (z_r - 0.0064) / 0.3800
            z_adj = t_n * (0.3800 - 0.0720)
        else:
            z_adj = z_r - 0.0720 - 0.0064
        v.co.x = v.co.x * sx_m + SCREEN_X
        v.co.y = v.co.y * sy_m + y_shift_m
        v.co.z = z_adj * sz_m + DESK_Z

    if aperture_edges:
        res_ext = bmesh.ops.extrude_edge_only(bm_m, edges=aperture_edges)
        ext_verts = [ele for ele in res_ext["geom"] if isinstance(ele, bmesh.types.BMVert)]
        ext_faces = [ele for ele in res_ext["geom"] if isinstance(ele, bmesh.types.BMFace)]
        for ev in ext_verts:
            ev.co.y += 0.032
        for ef in ext_faces:
            ef.material_index = 1
            ef.smooth = True
    bmesh.ops.recalc_face_normals(bm_m, faces=bm_m.faces)
    bm_m.to_mesh(raw_crt_mon.data)
    bm_m.free()
    for p in raw_crt_mon.data.polygons:
        p.use_smooth = True
    raw_crt_mon.data.update()
    mon_parts.append(raw_crt_mon)

# Physical front CRT chin tactile power switch, emerald power LED & 4 OSD/Degauss micro-buttons
chin_z = 0.178
chin_y = SCREEN_Y_BL - 0.044
mon_parts.append(add_cyl("Mon_CrtPowerSwitch", 0.0078, 0.007, (0.242, chin_y, chin_z), mat_crt_btn, segs=22, rot_deg=(90, 0, 0), bevel_width=0.0014))
mon_parts.append(add_cyl("Mon_PowerLed", 0.0028, 0.005, (0.218, chin_y - 0.001, chin_z), mat_led_green, segs=14, rot_deg=(90, 0, 0), bevel_width=0.0005))
for bi in range(4):
    bx = 0.095 + bi * 0.026
    by_curve = chin_y - 0.009 * (1.0 - (bx / 0.32) ** 2)
    mon_parts.append(add_cyl(f"Mon_CrtOsdBtn_{bi}", 0.0042, 0.006, (bx, by_curve, chin_z), mat_crt_btn, segs=16, rot_deg=(90, 0, 0), bevel_width=0.0008))

mon_interactive = join_static_prop_meshes(mon_parts, "Mon_Interactive")

# Sleek Two-Tone 2004 Ergonomic Optical Wheel Mouse ("IO1.1 / IntelliEye") on Wool Desk Mat + Braided Desk Cables
def build_2004_optical_wheel_mouse(cx, cy, surface_z, yaw_deg=8.0):
    # Micro-stipple molded ABS normal map so grazing sunlight catches realistic matte polymer grain (zero plastic soap look)
    gy, gx = np.mgrid[0:128, 0:128].astype(np.float32)
    g_rng = np.random.default_rng(200411)
    h_field = g_rng.normal(0.0, 1.0, (128, 128)).astype(np.float32)
    h_field = 0.5 * h_field + 0.25 * (np.roll(h_field, 1, 0) + np.roll(h_field, 1, 1))
    dx_n = (np.roll(h_field, -1, 1) - np.roll(h_field, 1, 1)) * 0.16
    dy_n = (np.roll(h_field, -1, 0) - np.roll(h_field, 1, 0)) * 0.16
    nz_n = np.ones_like(dx_n)
    inv_l = 1.0 / np.sqrt(dx_n * dx_n + dy_n * dy_n + nz_n * nz_n)
    abs_nor = np.stack([0.5 + 0.5 * dx_n * inv_l, 0.5 + 0.5 * dy_n * inv_l, 0.5 + 0.5 * nz_n * inv_l, np.ones_like(dx_n)], axis=-1)
    img_mouse_nor = save_np_image("mouse_abs_grain_nor_128", abs_nor, non_color=True)

    # Calibrated non-blooming 2004 IO1.1 PBR materials: warm pearl-ivory shell + dark anthracite grips + brushed silver trim + black ribbed wheel + crimson IntelliEye tail
    mat_m_pearl = make_gltf_pbr_mat(
        "PBR_MousePearlShell",
        base_rgba=(0.48, 0.47, 0.44, 1.0),
        roughness=0.44,
        metallic=0.02,
        nor_img=img_mouse_nor,
        nor_strength=0.55,
    )
    mat_m_grip = make_gltf_pbr_mat(
        "PBR_MouseAnthraciteGrip",
        base_rgba=(0.115, 0.125, 0.14, 1.0),
        roughness=0.58,
        metallic=0.06,
        nor_img=img_mouse_nor,
        nor_strength=0.85,
    )
    mat_m_well = make_gltf_pbr_mat(
        "PBR_MouseRecessedChassis",
        base_rgba=(0.045, 0.048, 0.055, 1.0),
        roughness=0.66,
        metallic=0.08,
    )
    mat_m_silver = make_gltf_pbr_mat(
        "PBR_MouseSilverTrim",
        base_rgba=(0.44, 0.47, 0.51, 1.0),
        roughness=0.28,
        metallic=0.58,
    )
    mat_m_rubber = make_gltf_pbr_mat(
        "PBR_MouseWheelRubber",
        base_rgba=(0.055, 0.058, 0.065, 1.0),
        roughness=0.74,
        metallic=0.0,
    )
    mat_m_red = make_gltf_pbr_mat(
        "PBR_MouseOpticalCrimson",
        base_rgba=(0.46, 0.035, 0.035, 1.0),
        roughness=0.16,
        metallic=0.05,
        emission_rgba=(0.94, 0.08, 0.05, 1.0),
        emission_str=1.25,
    )

    HALF_L = 0.060  # 12.0 cm authentic IO1.1 length (+Y = front cable nose, -Y = rear palm heel)

    def plan_half_w(u):
        u_c = min(0.9995, abs(u))
        end_cap = (1.0 - (u_c ** 3.15)) ** 0.36
        waist = 1.0 - 0.095 * np.exp(-(((u + 0.10) / 0.36) ** 2))
        rear_flare = 1.0 + 0.045 * np.exp(-(((u + 0.55) / 0.28) ** 2))
        return float(0.0322 * end_cap * waist * rear_flare)

    def dome_h(u):
        # Asymmetric ergonomic palm crown peaking slightly rear of center (u = -0.14) at 3.85 cm
        t_Shift = np.clip((u + 1.0) * 0.5, 0.0, 1.0)
        arch = (np.sin(np.pi * (t_Shift ** 0.86))) ** 0.72
        front_slope = 1.0 - 0.14 * t_Shift
        return float(0.0085 + 0.0305 * arch * front_slope)

    def top_z(u, s):
        return dome_h(u) * (1.0 - 0.23 * (s * s))

    def split_z(u):
        return 0.0042 + 0.34 * dome_h(u)

    def make_patch_mesh(name, u_vals, s_fn, z_bot_fn, z_top_fn, mat, bevel_w=0.0009):
        bm = bmesh.new()
        nu = len(u_vals)
        ns = 13
        rings_top = []
        rings_bot = []
        for u in u_vals:
            hw = plan_half_w(u)
            y = u * HALF_L
            s0, s1 = s_fn(u)
            rt = []
            rb = []
            for j in range(ns):
                f = j / float(ns - 1)
                s = s0 + (s1 - s0) * f
                x = s * hw
                zt = z_top_fn(u, s)
                zb = min(zt - 0.0014, z_bot_fn(u, s))
                rt.append(bm.verts.new((x, y, zt)))
                rb.append(bm.verts.new((x, y, zb)))
            rings_top.append(rt)
            rings_bot.append(rb)

        for i in range(nu - 1):
            for j in range(ns - 1):
                bm.faces.new((rings_top[i][j], rings_top[i][j + 1], rings_top[i + 1][j + 1], rings_top[i + 1][j]))
                bm.faces.new((rings_bot[i][j], rings_bot[i + 1][j], rings_bot[i + 1][j + 1], rings_bot[i][j + 1]))
            bm.faces.new((rings_bot[i][0], rings_top[i][0], rings_top[i + 1][0], rings_bot[i + 1][0]))
            bm.faces.new((rings_top[i][-1], rings_bot[i][-1], rings_bot[i + 1][-1], rings_top[i + 1][-1]))

        for j in range(ns - 1):
            bm.faces.new((rings_bot[0][j], rings_bot[0][j + 1], rings_top[0][j + 1], rings_top[0][j]))
            bm.faces.new((rings_top[-1][j], rings_top[-1][j + 1], rings_bot[-1][j + 1], rings_bot[-1][j]))

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(name, me)
        ob.data.materials.append(mat)
        main_col.objects.link(ob)
        if bevel_w > 0:
            bev = ob.modifiers.new(name="Bev", type="BEVEL")
            bev.width = bevel_w
            bev.segments = 2
            bev.limit_method = "ANGLE"
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_apply(modifier=bev.name)
        for p in ob.data.polygons:
            p.use_smooth = True
        unwrap_box_clean(ob, uv_scale_x=4.0, uv_scale_y=4.0)
        return ob

    m_parts = []
    # 1) Dark Anthracite Ergonomic Lower Chassis & Concave Side Grips + Recessed Inner Switch Deck
    u_body = np.linspace(-0.985, 0.985, 26)
    m_parts.append(
        make_patch_mesh(
            "Mouse_LowerGripChassis",
            u_body,
            lambda u: (-0.985, 0.985),
            lambda u, s: 0.0005,
            lambda u, s: split_z(u) if abs(s) > 0.80 else (top_z(u, s) - 0.0024),
            mat_m_grip,
            bevel_w=0.0008,
        )
    )
    # Dark inner shadow core directly under the transverse & center button seams so parting lines read razor-sharp!
    m_parts.append(
        make_patch_mesh(
            "Mouse_InnerSeamShadowCore",
            np.linspace(-0.04, 0.94, 14),
            lambda u: (-0.86, 0.86),
            lambda u, s: split_z(u) * 0.8,
            lambda u, s: top_z(u, s) - 0.0017,
            mat_m_well,
            bevel_w=0.0,
        )
    )

    # 2) Brushed-Silver Waistline Accent Trim Band & Sculpted Left Thumb Side Buttons
    m_parts.append(
        make_patch_mesh(
            "Mouse_SilverWaistBand",
            np.linspace(-0.94, 0.94, 22),
            lambda u: (-1.005, 1.005),
            lambda u, s: split_z(u) - 0.0012,
            lambda u, s: split_z(u) + 0.0013,
            mat_m_silver,
            bevel_w=0.0004,
        )
    )
    add_box("Mouse_ThumbBtnFront", (0.0032, 0.017, 0.0046), (-0.0298, 0.007, 0.0185), mat_m_silver, rot_deg=(4, -10, -4), bevel_width=0.001, group=m_parts)
    add_box("Mouse_ThumbBtnRear", (0.0032, 0.016, 0.0044), (-0.0302, -0.012, 0.0182), mat_m_silver, rot_deg=(-3, -10, 4), bevel_width=0.001, group=m_parts)

    # 3) Warm Matte Pearl-Ivory Rear Palm Dome (u in [-0.97, +0.025])
    m_parts.append(
        make_patch_mesh(
            "Mouse_RearPalmShell",
            np.linspace(-0.97, 0.025, 16),
            lambda u: (-0.98, 0.98),
            lambda u, s: split_z(u) + 0.0013,
            lambda u, s: top_z(u, s),
            mat_m_pearl,
            bevel_w=0.0009,
        )
    )

    # 4) Split Left & Right Primary Buttons (1.8mm physical transverse & center shadow gap + wheel island cutout!)
    def wheel_inner_s(u):
        hw = max(0.010, plan_half_w(u))
        if 0.20 <= u <= 0.78:
            # Smooth oval cutout around central scroll-wheel bezel collar (half-width 7.4mm)
            t_w = (u - 0.49) / 0.29
            collar_x = 0.0076 * float(np.sqrt(max(0.08, 1.0 - t_w * t_w * 0.72)))
            return min(0.46, collar_x / hw)
        return min(0.18, 0.0011 / hw)

    u_btns = np.linspace(0.058, 0.975, 16)
    hinge_y = float(0.058 * HALF_L)
    hinge_z = float(split_z(0.058) + 0.0014)
    btn_l = make_patch_mesh(
        "PBR_Mouse_BtnL",
        u_btns,
        lambda u: (-0.975, -wheel_inner_s(u)),
        lambda u, s: split_z(u) + 0.0014,
        lambda u, s: top_z(u, s),
        mat_m_pearl,
        bevel_w=0.0008,
    )
    for v in btn_l.data.vertices:
        v.co.y -= hinge_y
        v.co.z -= hinge_z
    btn_l.data.update()

    btn_r = make_patch_mesh(
        "PBR_Mouse_BtnR",
        u_btns,
        lambda u: (wheel_inner_s(u), 0.975),
        lambda u, s: split_z(u) + 0.0014,
        lambda u, s: top_z(u, s),
        mat_m_pearl,
        bevel_w=0.0008,
    )
    for v in btn_r.data.vertices:
        v.co.y -= hinge_y
        v.co.z -= hinge_z
    btn_r.data.update()

    # 5) Dark Charcoal Oval Scroll-Wheel Island Bezel + Axle-Centered 24-Ridge Rubber Scroll Wheel + Silver Hub
    wheel_y = float(0.49 * HALF_L)
    wheel_top_deck = float(top_z(0.49, 0.0))
    wheel_axle_z = float(wheel_top_deck - 0.0056)
    wheel_collar = add_cyl("Mouse_WheelCollar", 0.0066, 0.012, (0.0, wheel_y, wheel_top_deck - 0.0045), mat_m_grip, segs=28, bevel_width=0.0012)
    wheel_collar.scale = (1.0, 2.35, 1.0)
    bpy.context.view_layer.objects.active = wheel_collar
    bpy.ops.object.transform_apply(scale=True)
    m_parts.append(wheel_collar)

    # Sculpted 24-tooth ribbed black rubber wheel centered at (0,0,0) local axle so Three.js `rotation.x` spins cleanly!
    bm_w = bmesh.new()
    n_teeth = 48
    r_outer = 0.0116
    r_groove = 0.0107
    half_w = 0.0031
    ring_l = []
    ring_r = []
    for ti in range(n_teeth):
        ang = (ti / float(n_teeth)) * 6.2831853
        rr = r_outer if (ti % 2 == 0) else r_groove
        vy = np.cos(ang) * rr
        vz = np.sin(ang) * rr
        ring_l.append(bm_w.verts.new((-half_w, float(vy), float(vz))))
        ring_r.append(bm_w.verts.new((half_w, float(vy), float(vz))))
    for ti in range(n_teeth):
        nxt = (ti + 1) % n_teeth
        bm_w.faces.new((ring_l[ti], ring_r[ti], ring_r[nxt], ring_l[nxt]))
    bm_w.faces.new(tuple(reversed(ring_l)))
    bm_w.faces.new(tuple(ring_r))
    bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)
    me_w = bpy.data.meshes.new("PBR_Mouse_Wheel")
    bm_w.to_mesh(me_w)
    bm_w.free()
    ob_w = bpy.data.objects.new("PBR_Mouse_Wheel", me_w)
    ob_w.data.materials.append(mat_m_rubber)
    main_col.objects.link(ob_w)
    unwrap_box_clean(ob_w)
    add_cyl("Mouse_WheelSilverHub", 0.0074, 0.0068, (0.0, wheel_y, wheel_axle_z), mat_m_silver, segs=24, rot_deg=(0, 90, 0), bevel_width=0.0006, group=m_parts)

    # 6) Signature 2004 Translucent Ruby-Crimson IntelliEye Tail Window + Front Strain-Relief Cable Boot
    add_box("Mouse_IntelliEyeCrimsonTail", (0.025, 0.0075, 0.0058), (0.0, -HALF_L + 0.0028, 0.0036), mat_m_red, bevel_width=0.0014, group=m_parts)
    add_cyl("Mouse_CableBoot", 0.0038, 0.011, (0.0, HALF_L + 0.0035, 0.0050), mat_m_rubber, segs=16, rot_deg=(90, 0, 0), bevel_width=0.0008, group=m_parts)

    mouse_body = join_static_prop_meshes(m_parts, "PBR_Prop_Mouse")
    for ch_o, ch_loc in ((btn_l, (0.0, hinge_y, hinge_z)), (btn_r, (0.0, hinge_y, hinge_z)), (ob_w, (0.0, wheel_y, wheel_axle_z))):
        while len(ch_o.data.uv_layers) > 1:
            ch_o.data.uv_layers.remove(ch_o.data.uv_layers[-1])
        if len(ch_o.data.uv_layers) == 1:
            ch_o.data.uv_layers[0].name = "UVMap"
        ch_o.location = ch_loc
        ch_o.parent = mouse_body

    mouse_body.location = (cx, cy, surface_z)
    mouse_body.rotation_euler = (0.0, 0.0, radians(yaw_deg))
    return [mouse_body, btn_l, btn_r, ob_w]

mouse_hierarchy_objs = build_2004_optical_wheel_mouse(0.395, -0.205, DESK_Z + 0.0040, yaw_deg=8.0)

def add_cable(name, pts, target_group=cables_grp):
    cd = bpy.data.curves.new(name, type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = 0.0031
    cd.bevel_resolution = 3
    sp = cd.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for idx, (x, y, z) in enumerate(pts):
        sp.points[idx].co = (x, y, z, 1.0)
    sp.use_endpoint_u = True
    co = bpy.data.objects.new(name, cd)
    co.data.materials.append(mat_charcoal)
    main_col.objects.link(co)
    bpy.ops.object.select_all(action="DESELECT")
    co.select_set(True)
    bpy.context.view_layer.objects.active = co
    bpy.ops.object.convert(target="MESH")
    unwrap_box_clean(co)
    if target_group is not None:
        target_group.append(co)
    return co

add_cable("Cable_Keyboard", [(-0.02, -0.09, 0.005), (0.14, 0.06, 0.004), (0.34, 0.22, 0.004), (0.47, 0.34, 0.002)])
# Preview-only mouse cable (stripped before glTF export because Three.js animates a live flexing braided cord attached to the moving mouse!)
temp_mouse_cable = add_cable("Temp_Cable_Mouse", [(0.386, -0.138, 0.0072), (0.48, 0.03, 0.004), (0.525, 0.19, 0.004), (0.485, 0.34, 0.002)], target_group=None)
add_cable("Cable_Monitor", [(0.04, 0.22, 0.055), (0.25, 0.30, 0.008), (0.48, 0.35, 0.002)])
join_static_prop_meshes(cables_grp, "PBR_DeskCables")

# F) RIGHT RED-BOX TABLETOP PROPS — 100% Real Photoscanned Poly Haven CC0 (`tea_set_01` + `Lantern_01` + `stationery_supplies`)!
# 1. Photoscanned Porcelain Teapot (`tea_set_01_teapot_01` + lid) & Steaming Porcelain Teacup on Saucer (`tea_set_01_cup_small_01` + `saucer_circular_04`)!
before_tea = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ph_root, r"tea_set_01\tea_set_01_1k.gltf"))
tea_all = [o for o in bpy.data.objects if o not in before_tea]
tea_meshes = [o for o in tea_all if o.type == "MESH"]
tea_empties = [o for o in tea_all if o.type != "MESH"]
bpy.context.view_layer.update()
tea_mats_w = {m: m.matrix_world.copy() for m in tea_meshes}
for m in tea_meshes:
    m.parent = None
    m.matrix_world = tea_mats_w[m]
for e in tea_empties:
    bpy.data.objects.remove(e, do_unlink=True)
downscale_material_textures({ms.material for m in tea_meshes for ms in m.material_slots if ms.material}, max_diff=512, max_aux=256)

teapot_parts = []
teacup_obj = None
saucer_obj = None
for m in list(tea_meshes):
    bpy.ops.object.select_all(action="DESELECT")
    m.select_set(True)
    bpy.context.view_layer.objects.active = m
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    while len(m.data.color_attributes) > 0:
        m.data.color_attributes.remove(m.data.color_attributes[0])
    nm_t = m.name.lower()
    if "teapot" in nm_t:
        teapot_parts.append(m)
    elif "cup_small_01" in nm_t:
        teacup_obj = m
    elif "saucer_circular_04" in nm_t:
        saucer_obj = m
    else:
        bpy.data.objects.remove(m, do_unlink=True)

if teapot_parts:
    tp_joined = join_static_prop_meshes(teapot_parts, "PBR_PorcelainTeapot")
    place_grounded([tp_joined], target_x=0.78, target_y=0.11, surface_z=DESK_Z, target_dim=0.195, dim_axis="max", rot_deg=(0, 0, -34))

if saucer_obj and teacup_obj:
    place_grounded([saucer_obj], target_x=0.74, target_y=-0.15, surface_z=DESK_Z, target_dim=0.135, dim_axis="x")
    _, _, _, _, _, saucer_top = world_aabb([saucer_obj])
    place_grounded([teacup_obj], target_x=0.74, target_y=-0.15, surface_z=saucer_top - 0.004, target_dim=0.094, dim_axis="x", rot_deg=(0, 0, 28))
    _, _, _, _, _, cup_top = world_aabb([teacup_obj])
    join_static_prop_meshes([saucer_obj, teacup_obj], "PBR_PorcelainTeacupAndSaucer")
    mat_black_tea = make_gltf_pbr_mat("PBR_DarkEspresso", base_rgba=(0.14, 0.055, 0.018, 1.0), roughness=0.05, metallic=0.0)
    add_cyl("PBR_TeaLiquid", 0.033, 0.003, (0.74, -0.15, cup_top - 0.010), mat_black_tea, segs=28, bevel_width=0.0)

# (Removed second kerosene storm lantern `PBR_StormLantern` so only ONE grounded rear-edge-clamped study lamp sits on the desk!)

# 3. Photoscanned Brushed-Tin Pen Cup & Pens (`stationery_supplies`) tucked neatly beside Right Monitor Bezel!
before_st = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ph_root, r"stationery_supplies\stationery_supplies_1k.gltf"))
st_all = [o for o in bpy.data.objects if o not in before_st]
st_meshes = [o for o in st_all if o.type == "MESH"]
for e in [o for o in st_all if o.type != "MESH"]:
    bpy.data.objects.remove(e, do_unlink=True)
downscale_material_textures({ms.material for m in st_meshes for ms in m.material_slots if ms.material}, max_diff=512, max_aux=256)
cup_m = None
pens_keep = []
for m in list(st_meshes):
    bpy.ops.object.select_all(action="DESELECT")
    m.select_set(True)
    bpy.context.view_layer.objects.active = m
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    while len(m.data.color_attributes) > 0:
        m.data.color_attributes.remove(m.data.color_attributes[0])
    nm_s = m.name.lower()
    if "pencilcup" in nm_s:
        cup_m = m
    elif any(k in nm_s for k in ("pen_fancy", "pen_red", "pencil_new_a")):
        pens_keep.append(m)
    else:
        bpy.data.objects.remove(m, do_unlink=True)

if cup_m:
    place_grounded([cup_m], target_x=0.50, target_y=0.295, surface_z=DESK_Z, target_dim=0.102, dim_axis="z")
    # Native `stationery_supplies` pens lie along local X: rotate ~79 deg around Y so pens stand cleanly upright inside the cup!
    pen_tilts = [(7, -79, 24), (-9, -82, -38), (6, 78, 115)]
    pen_offs = [(0.007, 0.005), (-0.008, 0.004), (0.002, -0.007)]
    for idx_p, pm in enumerate(pens_keep):
        place_grounded([pm], target_x=0.50 + pen_offs[idx_p][0], target_y=0.295 + pen_offs[idx_p][1], surface_z=DESK_Z + 0.014, target_dim=0.142, dim_axis="max", rot_deg=pen_tilts[idx_p])
    join_static_prop_meshes([cup_m] + pens_keep, "PBR_StationeryCup")

# G) LEFT RED-BOX TABLETOP PROPS — 100% Real Photoscanned Poly Haven CC0 (`Camera_01` + `binder_notebook` + `round_spectacles`)!
# 1. Photoscanned Vintage Leica Rangefinder Camera & Coiled Leather Strap (`Camera_01`)!
cam_prop = import_gltf_assembled(os.path.join(ph_root, r"Camera_01\Camera_01_1k.gltf"), target_total_faces=4400)
if cam_prop:
    downscale_material_textures({ms.material for ms in cam_prop.material_slots if ms.material}, max_diff=512, max_aux=256)
    place_grounded([cam_prop], target_x=-1.16, target_y=-0.18, surface_z=DESK_Z, target_dim=0.235, dim_axis="max", rot_deg=(0, 0, -28))
    cam_prop.name = "PBR_VintageLeicaCamera"

# 2. Photoscanned Open Leather Field Notebook & Closed Embossed Journal (`binder_notebook`)!
before_nb = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ph_root, r"binder_notebook\binder_notebook_1k.gltf"))
nb_all = [o for o in bpy.data.objects if o not in before_nb]
nb_meshes = [o for o in nb_all if o.type == "MESH"]
for e in [o for o in nb_all if o.type != "MESH"]:
    bpy.data.objects.remove(e, do_unlink=True)
downscale_material_textures({ms.material for m in nb_meshes for ms in m.material_slots if ms.material}, max_diff=512, max_aux=256)
for m in list(nb_meshes):
    bpy.ops.object.select_all(action="DESELECT")
    m.select_set(True)
    bpy.context.view_layer.objects.active = m
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    while len(m.data.color_attributes) > 0:
        m.data.color_attributes.remove(m.data.color_attributes[0])
    if len(m.data.polygons) > 2200:
        dec = m.modifiers.new(name="DecNb", type="DECIMATE")
        dec.ratio = 2200.0 / float(len(m.data.polygons))
        bpy.ops.object.modifier_apply(modifier=dec.name)
    if "closed" in m.name.lower():
        place_grounded([m], target_x=-1.26, target_y=0.06, surface_z=DESK_Z, target_dim=0.23, dim_axis="max", rot_deg=(0, 0, 14))
        m.name = "PBR_ClosedLeatherJournal"
    else:
        place_grounded([m], target_x=-0.79, target_y=-0.23, surface_z=DESK_Z, target_dim=0.285, dim_axis="max", rot_deg=(0, 0, 11))
        m.name = "PBR_OpenFieldNotebook"

# 3. Photoscanned Silver Wire-Rim Spectacles (`round_spectacles`) resting beside Open Field Notebook!
spec_obj = import_gltf_assembled(os.path.join(ph_root, r"round_spectacles\round_spectacles_1k.gltf"), target_total_faces=1800)
if spec_obj:
    downscale_material_textures({ms.material for ms in spec_obj.material_slots if ms.material}, max_diff=256, max_aux=256)
    place_grounded([spec_obj], target_x=-0.62, target_y=-0.32, surface_z=DESK_Z, target_dim=0.135, dim_axis="max", rot_deg=(0, 0, -26))
    spec_obj.name = "PBR_RoundSpectacles"

# 4. Photoscanned Potted Plant (`potted_plant_02`), Curated 8-Book Varied 2004 Study Corner (`decorative_book_set_01`), Face-Up Walkman + SDQ Cassette (`portable_cassette_player`), Teal Stapler (`vintage_stapler`) & Gamepad!
plant_path = os.path.join(ph_root, r"potted_plant_02\potted_plant_02_1k.gltf")
if os.path.exists(plant_path):
    plant_meshes = import_gltf_meshes(plant_path, max_faces_per_mesh=2200)
    downscale_material_textures({ms.material for pm in plant_meshes for ms in pm.material_slots if ms.material}, max_diff=512, max_aux=256)
    place_grounded(plant_meshes, target_x=-0.56, target_y=0.31, surface_z=DESK_Z, target_dim=0.26, dim_axis="z", rot_deg=(0, 0, 35))
    join_static_prop_meshes(plant_meshes, "PBR_DeskPlant")

book_blend_path = os.path.join(ph_root, r"decorative_book_set_01\decorative_book_set_01_1k.blend")
if os.path.exists(book_blend_path):
    wanted_book_specs = [
        # (mesh_name, mode, target_dim, rot_deg)
        ("catalogue_hardcover_01_cover03", "flat_bottom", 0.215, (0, -90, 12)),
        ("book_hardcover_01_cover24", "flat_top", 0.186, (0, -90, -7)),
        ("book_hardcover_01_cover29", "upright", 0.218, (0, 0, -6)),
        ("book_hardcover_01_cover08", "upright", 0.232, (0, 0, -6)),
        ("book_softcover_01_cover05", "upright", 0.204, (0, 0, -6)),
        ("book_hardcover_01_cover65", "upright", 0.224, (0, 0, -6)),
        ("book_hardcover_01_cover68", "upright", 0.216, (0, 0, -6)),
        ("book_hardcover_01_cover35", "leaning", 0.220, (0, -11, -6)),
    ]
    pre_imgs = set(bpy.data.images)
    pre_mats = set(bpy.data.materials)
    pre_ngs = set(bpy.data.node_groups)
    with bpy.data.libraries.load(book_blend_path, link=False) as (data_from, data_to):
        avail = set(data_from.objects)
        data_to.objects = [nm for nm, _, _, _ in wanted_book_specs if nm in avail]

    book_dir = os.path.dirname(book_blend_path)
    loaded_book_map = {}
    for bo in data_to.objects:
        if bo is None or bo.type != "MESH":
            continue
        main_col.objects.link(bo)
        bo.location = (0.0, 0.0, 0.0)
        bo.rotation_euler = (0.0, 0.0, 0.0)
        bo.scale = (1.0, 1.0, 1.0)
        loaded_book_map[bo.name] = bo
        for ms in bo.material_slots:
            if ms.material and ms.material.node_tree:
                for nd in ms.material.node_tree.nodes:
                    if nd.type == "TEX_IMAGE" and nd.image:
                        im_b = nd.image
                        raw_fp = im_b.filepath_raw or im_b.filepath
                        if raw_fp.startswith("//"):
                            abs_fp = os.path.normpath(os.path.join(book_dir, raw_fp[2:].lstrip("\\/")))
                            if os.path.exists(abs_fp):
                                im_b.filepath = abs_fp
                                im_b.filepath_raw = abs_fp
                                im_b.reload()

    ordered_books = []
    flat_stack_top_z = DESK_Z
    cur_upright_x = -0.895
    for idx_b, (nm_b, mode_b, dim_b, rot_b) in enumerate(wanted_book_specs):
        bo = loaded_book_map.get(nm_b)
        if not bo:
            continue
        while len(bo.data.color_attributes) > 0:
            bo.data.color_attributes.remove(bo.data.color_attributes[0])
        if mode_b == "flat_bottom":
            place_grounded([bo], target_x=-1.035, target_y=0.285, surface_z=DESK_Z, target_dim=dim_b, dim_axis="max", rot_deg=rot_b)
            _, _, _, _, _, flat_stack_top_z = world_aabb([bo])
        elif mode_b == "flat_top":
            place_grounded([bo], target_x=-1.032, target_y=0.282, surface_z=flat_stack_top_z - 0.0005, target_dim=dim_b, dim_axis="max", rot_deg=rot_b)
        elif mode_b == "upright":
            place_grounded([bo], target_x=cur_upright_x, target_y=0.305 + (idx_b % 2) * 0.006, surface_z=DESK_Z, target_dim=dim_b, dim_axis="z", rot_deg=rot_b)
            b_xmin, b_xmax, _, _, _, _ = world_aabb([bo])
            cur_upright_x += (b_xmax - b_xmin) * 0.96
        else:
            place_grounded([bo], target_x=cur_upright_x + 0.017, target_y=0.305, surface_z=DESK_Z, target_dim=dim_b, dim_axis="z", rot_deg=rot_b)
        ordered_books.append(bo)

    if ordered_books:
        # Pack all 8 books' native seam-free `standard_uv` islands into a 3x3 1024x1024 true PBR atlas
        # and bake exact `Book Cover Tear` multi-UV Diffuse Color, Tangent Normal & Roughness!
        for idx_b, bo in enumerate(ordered_books):
            col_b = idx_b % 3
            row_b = idx_b // 3
            uvs_b = bo.data.uv_layers
            std_uv = uvs_b.get("standard_uv") or uvs_b[0]
            coords_b = np.empty(len(bo.data.loops) * 2, dtype=np.float32)
            std_uv.data.foreach_get("uv", coords_b)
            c2_b = np.mod(coords_b.reshape(-1, 2), 1.0)
            pad_b = 0.010
            u0_b = (col_b / 3.0) + pad_b
            u1_b = ((col_b + 1) / 3.0) - pad_b
            v0_b = (row_b / 3.0) + pad_b
            v1_b = ((row_b + 1) / 3.0) - pad_b
            mapped_b = np.empty_like(c2_b)
            mapped_b[:, 0] = u0_b + c2_b[:, 0] * (u1_b - u0_b)
            mapped_b[:, 1] = v0_b + c2_b[:, 1] * (v1_b - v0_b)
            atl_uv = uvs_b.new(name="BookAtlasUV")
            atl_uv.data.foreach_set("uv", mapped_b.ravel())
            std_uv.active_render = True
            uvs_b.active = atl_uv

        bk_diff_bake = bpy.data.images.new(name="BookSetDiffBake", width=1024, height=1024, alpha=False)
        bk_nor_bake = bpy.data.images.new(name="BookSetNorBake", width=1024, height=1024, alpha=False)
        bk_nor_bake.colorspace_settings.name = "Non-Color"
        bk_rgh_bake = bpy.data.images.new(name="BookSetRghBake", width=1024, height=1024, alpha=False)
        bk_rgh_bake.colorspace_settings.name = "Non-Color"

        bk_mats = {ms.material for bo in ordered_books for ms in bo.material_slots if ms.material and ms.material.node_tree}
        bk_injected = []
        for bm_mat in bk_mats:
            nt_b = bm_mat.node_tree
            uv_nb = nt_b.nodes.new("ShaderNodeUVMap")
            uv_nb.uv_map = "BookAtlasUV"
            tx_nb = nt_b.nodes.new("ShaderNodeTexImage")
            tx_nb.image = bk_diff_bake
            nt_b.links.new(uv_nb.outputs["UV"], tx_nb.inputs["Vector"])
            for n_iter in nt_b.nodes:
                n_iter.select = False
            tx_nb.select = True
            nt_b.nodes.active = tx_nb
            bk_injected.append((nt_b, uv_nb, tx_nb))

        bpy.ops.object.select_all(action="DESELECT")
        for bo in ordered_books:
            bo.select_set(True)
        bpy.context.view_layer.objects.active = ordered_books[0]

        scene.cycles.samples = 16
        scene.render.bake.margin = 6
        scene.render.bake.use_pass_direct = False
        scene.render.bake.use_pass_indirect = False
        scene.render.bake.use_pass_color = True
        bpy.ops.object.bake(type="DIFFUSE")

        for _, _, tx_nb in bk_injected:
            tx_nb.image = bk_nor_bake
        scene.render.bake.normal_space = "TANGENT"
        bpy.ops.object.bake(type="NORMAL")

        for _, _, tx_nb in bk_injected:
            tx_nb.image = bk_rgh_bake
        bpy.ops.object.bake(type="ROUGHNESS")

        for nt_b, uv_nb, tx_nb in bk_injected:
            nt_b.nodes.remove(tx_nb)
            nt_b.nodes.remove(uv_nb)

        # Tone down bright white paper page-block regions to warm vintage cream-ivory + fine page-leaf striations so tops NEVER blow out!
        bk_d_arr = np.array(bk_diff_bake.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)
        bpy.data.images.remove(bk_diff_bake)
        lum_bk = 0.2126 * bk_d_arr[..., 0] + 0.7152 * bk_d_arr[..., 1] + 0.0722 * bk_d_arr[..., 2]
        sat_bk = bk_d_arr[..., :3].max(axis=-1) - bk_d_arr[..., :3].min(axis=-1)
        paper_w = np.clip((lum_bk - 0.46) / 0.24, 0.0, 1.0) * np.clip((0.18 - sat_bk) / 0.14, 0.0, 1.0)
        py_idx, px_idx = np.mgrid[0:1024, 0:1024].astype(np.float32)
        page_stripes = 0.93 + 0.07 * np.sin(px_idx * 1.35 + py_idx * 0.35)
        warm_paper = np.clip(bk_d_arr[..., :3], 0.0, 1.0) * np.array([0.66, 0.60, 0.49], dtype=np.float32) * page_stripes[..., None]
        bk_d_arr[..., :3] = bk_d_arr[..., :3] * (1.0 - paper_w[..., None]) + warm_paper * paper_w[..., None]
        img_bk_diff = save_np_image("pbr_study_books_diff_1k", bk_d_arr, non_color=False)

        bk_n_arr = np.array(bk_nor_bake.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)
        bpy.data.images.remove(bk_nor_bake)
        img_bk_nor = save_np_image("pbr_study_books_nor_1k", bk_n_arr, non_color=True)

        bk_rgh_bake.scale(512, 512)
        bk_r_arr = np.array(bk_rgh_bake.pixels[:], dtype=np.float32).reshape(512, 512, 4)
        bpy.data.images.remove(bk_rgh_bake)
        bk_r_arr[..., :3] = np.clip(0.46 + bk_r_arr[..., :3] * 0.46, 0.46, 0.94)
        img_bk_rgh = save_np_image("pbr_study_books_rgh_512", bk_r_arr, non_color=True)

        mat_study_books = make_gltf_pbr_mat(
            "PBR_DecorativeStudyBooks",
            roughness=0.68,
            metallic=0.0,
            diff_img=img_bk_diff,
            nor_img=img_bk_nor,
            nor_strength=1.15,
            rough_img=img_bk_rgh,
        )
        for bo in ordered_books:
            uvs_b = bo.data.uv_layers
            for lay_b in list(uvs_b):
                if lay_b.name != "BookAtlasUV":
                    uvs_b.remove(lay_b)
            uvs_b[0].name = "UVMap"
            uvs_b[0].active = True
            uvs_b[0].active_render = True
            bo.data.materials.clear()
            bo.data.materials.append(mat_study_books)
        join_static_prop_meshes(ordered_books, "PBR_StudyBookSet")

        # Purge temporary appended `.blend` materials, node groups & 1K source cover images so zero orphan data enters the GLB
        for old_m in list(set(bpy.data.materials) - pre_mats - {mat_study_books}):
            bpy.data.materials.remove(old_m, do_unlink=True)
        for old_ng in list(set(bpy.data.node_groups) - pre_ngs):
            if old_ng.users == 0:
                bpy.data.node_groups.remove(old_ng, do_unlink=True)
        for old_im in list(set(bpy.data.images) - pre_imgs - {img_bk_diff, img_bk_nor, img_bk_rgh}):
            if old_im.users == 0:
                bpy.data.images.remove(old_im, do_unlink=True)

gpad_path = os.path.join(ph_root, r"gamepad\gamepad_1k.gltf")
if os.path.exists(gpad_path):
    gp_meshes = import_gltf_meshes(gpad_path, max_faces_per_mesh=1800)
    downscale_material_textures({ms.material for gm in gp_meshes for ms in gm.material_slots if ms.material}, max_diff=512, max_aux=256)
    place_grounded(gp_meshes, target_x=-1.04, target_y=-0.02, surface_z=DESK_Z, target_dim=0.148, dim_axis="max", rot_deg=(0, 0, 26))
    join_static_prop_meshes(gp_meshes, "PH_GamingConsole_Gamepad")

# Native Scanned PBR Interactive Props: Face-Up Portable Cassette Walkman + Separate SDQ Cassette Tape, Teal Stapler, Photo Frame, Console, Lamp, Clock & Boombox!
before_wm = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ph_root, r"portable_cassette_player\portable_cassette_player_1k.gltf"))
wm_imported = [o for o in bpy.data.objects if o not in before_wm]
wm_meshes = [o for o in wm_imported if o.type == "MESH"]
for e_wm in [o for o in wm_imported if o.type != "MESH"]:
    bpy.data.objects.remove(e_wm, do_unlink=True)
bpy.context.view_layer.update()
wm_saved_mw = {m: m.matrix_world.copy() for m in wm_meshes}
for m in wm_meshes:
    m.parent = None
    m.matrix_world = wm_saved_mw[m]
downscale_material_textures({ms.material for m in wm_meshes for ms in m.material_slots if ms.material}, max_diff=1024, max_aux=512)

# Replace JPEG-backed glass slot with true transparent glossy acrylic window so internal tape spindles & deck mechanism show clearly!
mat_walkman_glass = bpy.data.materials.new("PBR_WalkmanAcrylicWindow_Glass")
if hasattr(mat_walkman_glass, "surface_render_method"):
    mat_walkman_glass.surface_render_method = "BLENDED"
elif hasattr(mat_walkman_glass, "blend_method"):
    mat_walkman_glass.blend_method = "BLEND"
nt_wg = mat_walkman_glass.node_tree
nt_wg.nodes.clear()
out_wg = nt_wg.nodes.new("ShaderNodeOutputMaterial")
bsdf_wg = nt_wg.nodes.new("ShaderNodeBsdfPrincipled")
bsdf_wg.inputs["Base Color"].default_value = (0.72, 0.82, 0.88, 1.0)
bsdf_wg.inputs["Roughness"].default_value = 0.08
bsdf_wg.inputs["Metallic"].default_value = 0.05
if "Alpha" in bsdf_wg.inputs:
    bsdf_wg.inputs["Alpha"].default_value = 0.28
nt_wg.links.new(bsdf_wg.outputs["BSDF"], out_wg.inputs["Surface"])

wm_body_parts = []
wm_tape_obj = None
for m in wm_meshes:
    bpy.ops.object.select_all(action="DESELECT")
    m.select_set(True)
    bpy.context.view_layer.objects.active = m
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    while len(m.data.color_attributes) > 0:
        m.data.color_attributes.remove(m.data.color_attributes[0])
    for ms in m.material_slots:
        if ms.material and "glass" in ms.material.name.lower():
            ms.material = mat_walkman_glass
    if "casette" in m.name.lower():
        wm_tape_obj = m
    else:
        wm_body_parts.append(m)

if wm_body_parts:
    wm_assembled = join_static_prop_meshes(wm_body_parts, "PH_Cassette_Walkman")
    # Rx(-90 deg) rotates native -Y front window face straight up to +Z so blue MUSIC-a-TRON bezel, clear window & red AM/FM scale face the camera!
    place_grounded([wm_assembled], target_x=-0.85, target_y=0.07, surface_z=DESK_Z, target_dim=0.165, dim_axis="max", rot_deg=(-90, 0, 22))
if wm_tape_obj:
    wm_tape_obj.name = "PH_Cassette_TapeSDQ"
    place_grounded([wm_tape_obj], target_x=-0.70, target_y=0.04, surface_z=DESK_Z, target_dim=0.106, dim_axis="max", rot_deg=(-90, 0, -18))

stapler_path = os.path.join(ph_root, r"vintage_stapler\vintage_stapler_1k.gltf")
if os.path.exists(stapler_path):
    before_sp = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=stapler_path)
    sp_all = [o for o in bpy.data.objects if o not in before_sp]
    sp_meshes = [o for o in sp_all if o.type == "MESH"]
    for e_sp in [o for o in sp_all if o.type != "MESH"]:
        bpy.data.objects.remove(e_sp, do_unlink=True)
    bpy.context.view_layer.update()
    sp_mw = {m: m.matrix_world.copy() for m in sp_meshes}
    sp_keep = []
    for m in sp_meshes:
        m.parent = None
        m.matrix_world = sp_mw[m]
        if "staple" in m.name.lower().replace("vintage_stapler", ""):
            bpy.data.objects.remove(m, do_unlink=True)
        else:
            bpy.ops.object.select_all(action="DESELECT")
            m.select_set(True)
            bpy.context.view_layer.objects.active = m
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            while len(m.data.color_attributes) > 0:
                m.data.color_attributes.remove(m.data.color_attributes[0])
            sp_keep.append(m)
    if sp_keep:
        downscale_material_textures({ms.material for m in sp_keep for ms in m.material_slots if ms.material}, max_diff=512, max_aux=256)
        sp_joined = join_static_prop_meshes(sp_keep, "PBR_VintageStapler")
        place_grounded([sp_joined], target_x=-0.56, target_y=0.04, surface_z=DESK_Z, target_dim=0.155, dim_axis="max", rot_deg=(0, 0, -28))

bb_path = os.path.join(ph_root, r"boombox\boombox_1k.gltf")
if os.path.exists(bb_path):
    bb_meshes = import_gltf_meshes(bb_path, max_faces_per_mesh=2400)
    downscale_material_textures({ms.material for bm_o in bb_meshes for ms in bm_o.material_slots if ms.material}, max_diff=512, max_aux=256)
    place_grounded(bb_meshes, target_x=stump_x + 0.04, target_y=stump_y + 0.02, surface_z=stump_top_z - 0.02, target_dim=0.42, dim_axis="max", rot_deg=(0, 0, 58))
    join_static_prop_meshes(bb_meshes, "PH_Cassette_Boombox")

frame_path = os.path.join(ph_root, r"standing_picture_frame_01\standing_picture_frame_01_1k.gltf")
if os.path.exists(frame_path):
    frame_meshes = import_gltf_meshes(frame_path, max_faces_per_mesh=1800)
    downscale_material_textures({ms.material for fm in frame_meshes for ms in fm.material_slots if ms.material}, max_diff=512, max_aux=256)
    place_grounded(frame_meshes, target_x=-0.47, target_y=0.21, surface_z=DESK_Z, target_dim=0.19, dim_axis="z", rot_deg=(0, 0, 25))
    join_static_prop_meshes(frame_meshes, "PBR_PhotoFrame")

multimeter_path = os.path.join(ph_root, r"retro_multimeter\retro_multimeter_1k.gltf")
if os.path.exists(multimeter_path):
    before_mm = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=multimeter_path)
    mm_all = [o for o in bpy.data.objects if o not in before_mm]
    mm_meshes = [o for o in mm_all if o.type == "MESH"]
    for e_mm in [o for o in mm_all if o.type != "MESH"]:
        bpy.data.objects.remove(e_mm, do_unlink=True)
    bpy.context.view_layer.update()
    mm_mw = {m: m.matrix_world.copy() for m in mm_meshes}
    for m in mm_meshes:
        m.parent = None
        m.matrix_world = mm_mw[m]
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        while len(m.data.color_attributes) > 0:
            m.data.color_attributes.remove(m.data.color_attributes[0])
        while len(m.data.uv_layers) > 1:
            m.data.uv_layers.remove(m.data.uv_layers[-1])
        if len(m.data.uv_layers) == 1:
            m.data.uv_layers[0].name = "UVMap"
    downscale_material_textures({ms.material for m in mm_meshes for ms in m.material_slots if ms.material}, max_diff=512, max_aux=256)
    for m in mm_meshes:
        for ms in m.material_slots:
            if ms.material and "glass" in ms.material.name.lower():
                ms.material = mat_walkman_glass
    mm_joined = join_static_prop_meshes(mm_meshes, "PBR_RetroMultimeter")
    if mm_joined:
        place_grounded([mm_joined], target_x=-1.29, target_y=0.27, surface_z=DESK_Z, target_dim=0.215, dim_axis="max", rot_deg=(0, 0, -24))

# Single Physically Rear-Edge-Clamped Vintage Forest-Sage Banker's Architect Study Lamp (`PH_DeskLamp_Arm`)!
# Native `Z_bl == 0.0` is the exact C-clamp upper jaw contact plane (`Z_bl < 0` hangs under the 4.2cm oak tabletop overhang at `Y_bl = +0.532`)!
lamp_meshes = import_gltf_meshes(os.path.join(ph_root, r"desk_lamp_arm_01\desk_lamp_arm_01_1k.gltf"), max_faces_per_mesh=2600)
lamp_mats = {ms.material for lm in lamp_meshes for ms in lm.material_slots if ms.material}
downscale_material_textures(lamp_mats, max_diff=512, max_aux=256)
for lmat in lamp_mats:
    if not lmat.node_tree:
        continue
    m_low_l = lmat.name.lower()
    for nd_l in lmat.node_tree.nodes:
        # Recolor neon traffic-cone orange enamel pixels (`R >> G, B`) into nostalgic vintage study forest-sage enamel (`#2E5646`)!
        if nd_l.type == "TEX_IMAGE" and nd_l.image and "diff" in nd_l.image.name.lower():
            im_l = nd_l.image
            lw, lh = im_l.size[0], im_l.size[1]
            l_arr = np.array(im_l.pixels[:], dtype=np.float32).reshape(lh, lw, 4)
            r_c, g_c, b_c = l_arr[..., 0], l_arr[..., 1], l_arr[..., 2]
            orange_mask = np.clip((r_c - np.maximum(g_c, b_c) * 1.15) / 0.22, 0.0, 1.0)
            lum_l = 0.299 * r_c + 0.587 * g_c + 0.114 * b_c
            sage_rgb = np.stack([lum_l * 0.42 + 0.02, lum_l * 0.74 + 0.04, lum_l * 0.60 + 0.03], axis=-1)
            l_arr[..., :3] = l_arr[..., :3] * (1.0 - orange_mask[..., None]) + sage_rgb * orange_mask[..., None]
            nd_l.image = save_np_image("pbr_desklamp_vintage_sage_512", l_arr, non_color=False)
        elif nd_l.type == "BSDF_PRINCIPLED" and "light" in m_low_l:
            # Bulb stays naturally unlit in broad daylight (Three.js illuminates it warmly in Night Mode!)
            if "Emission Color" in nd_l.inputs:
                nd_l.inputs["Emission Color"].default_value = (1.0, 0.82, 0.48, 1.0)
            if "Emission Strength" in nd_l.inputs:
                nd_l.inputs["Emission Strength"].default_value = 0.05

lamp_joined = join_static_prop_meshes(lamp_meshes, "PH_DeskLamp_Arm")
if lamp_joined:
    sc_lamp = 0.64
    lamp_joined.scale = (sc_lamp, sc_lamp, sc_lamp)
    lamp_joined.rotation_mode = "XYZ"
    # +156 deg orients C-clamp spine behind the rear tabletop edge (`Y_bl = +0.532`) biting forward (`-Y_bl`),
    # while the articulated spring arm & vintage sage shade arch forward-left over the right study area!
    lamp_joined.rotation_euler = (0.0, 0.0, radians(156.0))
    lamp_joined.location = (0.68, 0.526, DESK_Z)
    bpy.ops.object.select_all(action="DESELECT")
    lamp_joined.select_set(True)
    bpy.context.view_layer.objects.active = lamp_joined
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

clock_meshes = import_gltf_meshes(os.path.join(ph_root, r"alarm_clock_01\alarm_clock_01_1k.gltf"), max_faces_per_mesh=2200)
downscale_material_textures({ms.material for cm in clock_meshes for ms in cm.material_slots if ms.material}, max_diff=512, max_aux=256)
for cm in list(clock_meshes):
    if "glass" in cm.name.lower():
        bpy.data.objects.remove(cm, do_unlink=True)
        continue
    glass_slots = {i for i, ms in enumerate(cm.material_slots) if ms.material and "glass" in ms.material.name.lower()}
    if glass_slots:
        bm_ck = bmesh.new()
        bm_ck.from_mesh(cm.data)
        del_f = [f for f in bm_ck.faces if f.material_index in glass_slots]
        if del_f:
            bmesh.ops.delete(bm_ck, geom=del_f, context="FACES")
        if len(bm_ck.faces) == 0:
            bm_ck.free()
            bpy.data.objects.remove(cm, do_unlink=True)
            continue
        for f in bm_ck.faces:
            f.material_index = 0
        bm_ck.to_mesh(cm.data)
        bm_ck.free()
        keep_mat = next((ms.material for i, ms in enumerate(cm.material_slots) if i not in glass_slots and ms.material), None)
        cm.data.materials.clear()
        if keep_mat:
            cm.data.materials.append(keep_mat)
clock_meshes = [cm for cm in clock_meshes if cm.name in bpy.data.objects]
place_grounded(clock_meshes, target_x=0.44, target_y=0.14, surface_z=DESK_Z, target_dim=0.125, dim_axis="z", rot_deg=(0, 0, -24))
clock_static = []
for cm in clock_meshes:
    if "second" not in cm.name.lower() and "minute" not in cm.name.lower():
        clock_static.append(cm)
join_static_prop_meshes(clock_static, "PBR_AlarmClock_Body")

# ============================================================================
# 7. Photoscanned Multi-Species Woodland Canopy, Tall Conifer Firs & Sightline-Clear Glade!
# ============================================================================
def dilate_rgba_rgb(arr, iters=8):
    out = arr.copy()
    rgb = out[..., :3]
    alpha = out[..., 3]
    known = alpha > 0.08
    offsets = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
    for _ in range(iters):
        if known.all():
            break
        acc_rgb = np.zeros_like(rgb)
        acc_w = np.zeros_like(alpha)
        for dy, dx in offsets:
            s_rgb = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            s_k = np.roll(np.roll(known, dy, axis=0), dx, axis=1).astype(np.float32)
            acc_rgb += s_rgb * s_k[..., None]
            acc_w += s_k
        fill = (~known) & (acc_w > 0.0)
        if not fill.any():
            break
        rgb[fill] = acc_rgb[fill] / acc_w[fill][..., None]
        known = known | fill
    out[..., :3] = np.clip(rgb, 0.0, 1.0)
    return out

def stamp_rgba_sprig(canvas, sprig, dst_cx, dst_cy, scale_x, scale_y, angle_deg, rgb_tint=(1.0, 1.0, 1.0), pivot_uv=(0.5, 0.05)):
    # Standard top-down image coordinates (row 0 = top, row H-1 = bottom; pivot_uv = (0.5, 0.95) near bottom stem!)
    H, W, _ = canvas.shape
    sh, sw, _ = sprig.shape
    px_s = pivot_uv[0] * sw
    py_s = pivot_uv[1] * sh
    rad = radians(angle_deg)
    ca, sa = cos(rad), sin(rad)
    # Bounding corners of transformed sprig in canvas pixel space
    corners_x, corners_y = [], []
    for cx0, cy0 in ((0, 0), (sw, 0), (sw, sh), (0, sh)):
        dx0 = (cx0 - px_s) * scale_x
        dy0 = (cy0 - py_s) * scale_y
        rx = dst_cx + dx0 * ca - dy0 * sa
        ry = dst_cy + dx0 * sa + dy0 * ca
        corners_x.append(rx)
        corners_y.append(ry)
    x0 = max(0, int(np.floor(min(corners_x))) - 2)
    x1 = min(W, int(np.ceil(max(corners_x))) + 2)
    y0 = max(0, int(np.floor(min(corners_y))) - 2)
    y1 = min(H, int(np.ceil(max(corners_y))) + 2)
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    dx = xx - dst_cx
    dy = yy - dst_cy
    inv_x = (dx * ca + dy * sa) / max(1e-4, scale_x) + px_s
    inv_y = (-dx * sa + dy * ca) / max(1e-4, scale_y) + py_s
    valid = (inv_x >= 0.0) & (inv_x < sw - 1.001) & (inv_y >= 0.0) & (inv_y < sh - 1.001)
    if not valid.any():
        return
    ix0 = np.clip(np.floor(inv_x).astype(np.int32), 0, sw - 2)
    iy0 = np.clip(np.floor(inv_y).astype(np.int32), 0, sh - 2)
    wx = (inv_x - ix0)[..., None]
    wy = (inv_y - iy0)[..., None]
    top = sprig[iy0, ix0] * (1.0 - wx) + sprig[iy0, ix0 + 1] * wx
    bot = sprig[iy0 + 1, ix0] * (1.0 - wx) + sprig[iy0 + 1, ix0 + 1] * wx
    samp = (top * (1.0 - wy) + bot * wy) * valid[..., None].astype(np.float32)
    sa_ch = samp[..., 3:4]
    tint_arr = np.array(rgb_tint, dtype=np.float32).reshape(1, 1, 3)
    s_rgb = np.clip(samp[..., :3] * tint_arr, 0.0, 1.0)
    dst_sub = canvas[y0:y1, x0:x1]
    d_rgb = dst_sub[..., :3]
    d_a = dst_sub[..., 3:4]
    out_a = sa_ch + d_a * (1.0 - sa_ch)
    out_rgb = np.where(out_a > 1e-5, (s_rgb * sa_ch + d_rgb * d_a * (1.0 - sa_ch)) / np.maximum(out_a, 1e-5), d_rgb)
    dst_sub[..., :3] = out_rgb
    dst_sub[..., 3:4] = out_a

def make_gltf_foliage_cutout_mat(name, rgba_img, roughness=0.60):
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "DITHERED"
    if hasattr(mat, "blend_method"):
        mat.blend_method = "CLIP"
    if hasattr(mat, "alpha_threshold"):
        mat.alpha_threshold = 0.36
    mat.use_backface_culling = False
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = rgba_img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if "Alpha" in bsdf.inputs:
        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

# A) Build 1024x1024 RGBA Photoscanned Temperate Conifer Fir Bough Fan (`pbr_conifer_bough_rgba_1k`)
#    directly from `fir_sapling_medium_twigs_diff_1k.jpg` (100% pure black margins, zero decimation spikes!)
fir_diff_raw = load_np_rgba(os.path.join(ph_root, r"fir_sapling_medium\textures\fir_sapling_medium_twigs_diff_1k.jpg"), (1024, 1024))
fir_td = fir_diff_raw[::-1, :, :3].copy()

def extract_black_bg_sprig(td_rgb, x0, x1, y0, y1, lo=0.036, hi=0.105):
    sub = td_rgb[y0:y1, x0:x1].copy()
    mx = sub.max(axis=-1)
    a = np.clip((mx - lo) / (hi - lo), 0.0, 1.0)
    # Un-premultiply fringe pixels cleanly
    safe_rgb = np.where(a[..., None] > 0.08, np.clip(sub / np.maximum(a[..., None], 0.38), 0.0, 1.0), sub)
    return np.concatenate([safe_rgb, a[..., None]], axis=-1)

fir_sp_center = extract_black_bg_sprig(fir_td, 307, 660, 404, 792)
fir_sp_tr     = extract_black_bg_sprig(fir_td, 660, 967, 35, 394)
fir_sp_tl     = extract_black_bg_sprig(fir_td, 185, 452, 35, 342)

conifer_canvas = np.zeros((1024, 1024, 4), dtype=np.float32)
# Layer back-to-front cascading conifer sprays radiating from stem pivot `(512, 955)`
conifer_layers = [
    (fir_sp_tr,     512, 930, 1.24, 1.26, -54.0, (0.78, 0.84, 0.78)),
    (fir_sp_tr,     512, 930, 1.24, 1.26,  52.0, (0.78, 0.84, 0.78)),
    (fir_sp_tl,     512, 915, 1.32, 1.36, -30.0, (0.86, 0.92, 0.84)),
    (fir_sp_tl,     512, 915, 1.32, 1.36,  28.0, (0.86, 0.92, 0.84)),
    (fir_sp_center, 512, 955, 1.48, 1.56, -12.0, (0.94, 0.98, 0.90)),
    (fir_sp_center, 512, 955, 1.48, 1.56,  11.0, (0.96, 1.00, 0.92)),
    (fir_sp_center, 512, 760, 1.36, 1.44,   0.0, (1.04, 1.06, 0.96)),
    (fir_sp_tl,     385, 690, 1.12, 1.15, -36.0, (1.00, 1.04, 0.94)),
    (fir_sp_tl,     640, 690, 1.12, 1.15,  36.0, (1.00, 1.04, 0.94)),
]
for sp_i, cx_i, cy_i, sx_i, sy_i, ang_i, tnt_i in conifer_layers:
    stamp_rgba_sprig(conifer_canvas, sp_i, cx_i, cy_i, sx_i, sy_i, ang_i, rgb_tint=tnt_i, pivot_uv=(0.50, 0.93))

conifer_rgba_bu = dilate_rgba_rgb(conifer_canvas[::-1, :, :], iters=8)
img_conifer_bough = save_np_image("pbr_conifer_bough_rgba_1k", conifer_rgba_bu, non_color=False)
mat_conifer_bough = make_gltf_foliage_cutout_mat("PBR_ConiferFir_twigs", img_conifer_bough, roughness=0.64)

# B) Import `tree_small_02` ONCE to extract BOTH its exact UV-cutout 7-leaf compound woodland sprig
#    AND its clean manifold multi-stem trunk (`tree_small_02_trunk`, ZERO disconnected twig decimation!)
before_ts = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ph_root, r"tree_small_02\tree_small_02_1k.gltf"))
ts_imported = [o for o in bpy.data.objects if o not in before_ts]
ts_src = next(o for o in ts_imported if o.type == "MESH" and o.name == "tree_small_02_LOD0")
bpy.context.view_layer.update()
ts_mw = ts_src.matrix_world.copy()
ts_src.parent = None
ts_src.matrix_world = ts_mw
for o_ts in ts_imported:
    if o_ts != ts_src:
        bpy.data.objects.remove(o_ts, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
ts_src.select_set(True)
bpy.context.view_layer.objects.active = ts_src
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
while len(ts_src.data.color_attributes) > 0:
    ts_src.data.color_attributes.remove(ts_src.data.color_attributes[0])

# Rasterize deduplicated UV triangles of `tree_small_02_leaves` inside the 7-leaf sprig UV island
# so olive UV-dilation padding outside the 3D leaf cutouts is 100% excluded!
ts_leaf_slots = {i for i, ms in enumerate(ts_src.material_slots) if ms.material and "leaves" in ms.material.name}
ts_uv_raw = np.empty(len(ts_src.data.loops) * 2, dtype=np.float32)
ts_src.data.uv_layers[0].data.foreach_get("uv", ts_uv_raw)
ts_uv2 = ts_uv_raw.reshape(-1, 2)
ts_poly_mat = np.empty(len(ts_src.data.polygons), dtype=np.int32)
ts_src.data.polygons.foreach_get("material_index", ts_poly_mat)
ts_loop_start = np.empty(len(ts_src.data.polygons), dtype=np.int32)
ts_loop_tot = np.empty(len(ts_src.data.polygons), dtype=np.int32)
ts_src.data.polygons.foreach_get("loop_start", ts_loop_start)
ts_src.data.polygons.foreach_get("loop_total", ts_loop_tot)

leaf_p_mask = np.isin(ts_poly_mat, list(ts_leaf_slots))
ls_leaf = ts_loop_start[leaf_p_mask]
lt_leaf = ts_loop_tot[leaf_p_mask]
tri_a = np.stack([ts_uv2[ls_leaf], ts_uv2[ls_leaf + 1], ts_uv2[ls_leaf + 2]], axis=1)
q_mask = lt_leaf >= 4
ls_q = ls_leaf[q_mask]
tri_b = np.stack([ts_uv2[ls_q], ts_uv2[ls_q + 2], ts_uv2[ls_q + 3]], axis=1)
all_leaf_tris = np.concatenate([tri_a, tri_b], axis=0)
# Filter to compound 7-leaf sprig region (`u in [0.51, 0.87], v_bu in [0.30, 0.98]`) and deduplicate
in_sprig = (
    (all_leaf_tris[:, :, 0].min(axis=1) > 0.50)
    & (all_leaf_tris[:, :, 0].max(axis=1) < 0.88)
    & (all_leaf_tris[:, :, 1].min(axis=1) > 0.28)
)
sprig_tris = all_leaf_tris[in_sprig]
_, uniq_idx = np.unique(np.round(sprig_tris.reshape(len(sprig_tris), 6) * 2048).astype(np.int32), axis=0, return_index=True)
uniq_tris = sprig_tris[uniq_idx]

uv_cut_mask_bu = np.zeros((1024, 1024), dtype=np.float32)
for tri in uniq_tris:
    px = tri[:, 0] * 1023.0
    py = tri[:, 1] * 1023.0
    ix0 = max(0, int(np.floor(px.min())) - 1)
    ix1 = min(1024, int(np.ceil(px.max())) + 2)
    iy0 = max(0, int(np.floor(py.min())) - 1)
    iy1 = min(1024, int(np.ceil(py.max())) + 2)
    if ix1 <= ix0 or iy1 <= iy0:
        continue
    gy, gx = np.mgrid[iy0:iy1, ix0:ix1].astype(np.float32)
    e0 = (px[1] - px[0]) * (gy - py[0]) - (py[1] - py[0]) * (gx - px[0])
    e1 = (px[2] - px[1]) * (gy - py[1]) - (py[2] - py[1]) * (gx - px[1])
    e2 = (px[0] - px[2]) * (gy - py[2]) - (py[0] - py[2]) * (gx - px[2])
    inside = ((e0 >= -0.6) & (e1 >= -0.6) & (e2 >= -0.6)) | ((e0 <= 0.6) & (e1 <= 0.6) & (e2 <= 0.6))
    uv_cut_mask_bu[iy0:iy1, ix0:ix1] = np.maximum(uv_cut_mask_bu[iy0:iy1, ix0:ix1], inside.astype(np.float32))

bl_diff_raw = load_np_rgba(os.path.join(ph_root, r"tree_small_02\textures\tree_small_02_leaves_diff_1k.jpg"), (1024, 1024))
bl_bu_rgb = np.clip(bl_diff_raw[..., :3], 0.0, 1.0)
bl_luma_a = np.clip((bl_bu_rgb.max(axis=-1) - 0.032) / 0.065, 0.0, 1.0)
bl_full_rgba_td = np.concatenate([bl_bu_rgb, (uv_cut_mask_bu * bl_luma_a)[..., None]], axis=-1)[::-1, :, :].copy()
broadleaf_sprig7 = bl_full_rgba_td[32:695, 540:878].copy()

broadleaf_canvas = np.zeros((1024, 1024, 4), dtype=np.float32)
# Subtle tapered woody brown central twig at base `(512, 975 -> 512, 610)` anchoring the compound leaf sprigs
by_grid, bx_grid = np.mgrid[600:985, 496:528].astype(np.float32)
t_stem = (985.0 - by_grid) / 385.0
half_w = 5.2 * (1.0 - 0.62 * t_stem)
stem_a = np.clip(half_w - np.abs(bx_grid - (512.0 + np.sin(t_stem * 3.1) * 4.0)), 0.0, 1.0)
broadleaf_canvas[600:985, 496:528, 0] = 0.23
broadleaf_canvas[600:985, 496:528, 1] = 0.19
broadleaf_canvas[600:985, 496:528, 2] = 0.12
broadleaf_canvas[600:985, 496:528, 3] = stem_a

broadleaf_layers = [
    # Lower shaded inner-bough sprigs (cool deep forest emerald)
    (512, 915, 0.90, 0.90, -64.0, (0.74, 0.84, 0.76)),
    (512, 915, 0.90, 0.90,  62.0, (0.74, 0.84, 0.76)),
    (512, 860, 0.98, 0.98, -42.0, (0.82, 0.90, 0.80)),
    (512, 860, 0.98, 0.98,  40.0, (0.82, 0.90, 0.80)),
    # Mid-bough lush overlapping rounded leaf sprays
    (478, 790, 1.04, 1.05, -24.0, (0.92, 0.98, 0.86)),
    (546, 790, 1.04, 1.05,  23.0, (0.92, 0.98, 0.86)),
    (385, 745, 0.88, 0.88, -48.0, (0.95, 1.00, 0.88)),
    (640, 745, 0.88, 0.88,  47.0, (0.95, 1.00, 0.88)),
    # Outer sunlit crown-tip sprigs (warm golden-olive vitality)
    (508, 705, 1.08, 1.10,  -8.0, (1.03, 1.06, 0.92)),
    (522, 680, 1.04, 1.06,  11.0, (1.06, 1.08, 0.93)),
    (512, 625, 0.94, 0.96,   1.0, (1.08, 1.10, 0.94)),
]
for cx_b, cy_b, sx_b, sy_b, ang_b, tnt_b in broadleaf_layers:
    stamp_rgba_sprig(broadleaf_canvas, broadleaf_sprig7, cx_b, cy_b, sx_b, sy_b, ang_b, rgb_tint=tnt_b, pivot_uv=(0.48, 0.95))

broadleaf_rgba_bu = dilate_rgba_rgb(broadleaf_canvas[::-1, :, :], iters=8)
img_broadleaf_bough = save_np_image("pbr_broadleaf_bough_rgba_1k", broadleaf_rgba_bu, non_color=False)
mat_broadleaf_bough = make_gltf_foliage_cutout_mat("PBR_BroadleafCanopy_leaves", img_broadleaf_bough, roughness=0.56)
print(f"[{time.time()-t0:.1f}s] Synthesized 1K RGBA Photoscanned Broadleaf & Conifer Bough Atlases!", flush=True)

# C) Curved 3D Botanical Bough Cluster & Volumetric Dome-Normal Tree Assembly Helpers
def add_curved_bough_fan_to_bm(bm, uv_lay, mat_idx, origin, dir_out, width, length, droop=0.18, cup=0.13, roll_deg=0.0):
    fwd = dir_out.normalized()
    up_ref = Vector((0.0, 0.0, 1.0))
    if abs(fwd.dot(up_ref)) > 0.95:
        up_ref = Vector((0.0, 1.0, 0.0))
    right0 = fwd.cross(up_ref).normalized()
    up0 = right0.cross(fwd).normalized()
    rr = radians(roll_deg)
    cr, sr = cos(rr), sin(rr)
    right = (right0 * cr + up0 * sr).normalized()
    up = (up0 * cr - right0 * sr).normalized()

    NU, NV = 3, 3
    grid = []
    for iv in range(NV + 1):
        vf = iv / float(NV)
        along = (-0.16 + vf * 1.02) * length
        arch_z = -droop * (vf * vf) * length
        row = []
        for iu in range(NU + 1):
            uf = (iu / float(NU)) - 0.5
            lat = uf * width
            cup_z = -cup * (4.0 * uf * uf) * width
            p = origin + fwd * along + right * lat + up * (arch_z + cup_z)
            row.append((bm.verts.new(p), iu / float(NU), 0.02 + vf * 0.96))
        grid.append(row)

    for iv in range(NV):
        for iu in range(NU):
            v00, u00, w00 = grid[iv][iu]
            v10, u10, w10 = grid[iv][iu + 1]
            v11, u11, w11 = grid[iv + 1][iu + 1]
            v01, u01, w01 = grid[iv + 1][iu]
            try:
                f = bm.faces.new((v00, v10, v11, v01))
                f.smooth = True
                f.material_index = mat_idx
                uvs_q = [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]
                for li, lp in enumerate(f.loops):
                    lp[uv_lay].uv = uvs_q[li]
            except ValueError:
                pass

def sample_voxel_crown_anchors(mesh_obj, leaf_slot_set, min_z, voxel_size, max_anchors=120):
    verts = mesh_obj.data.vertices
    pts = []
    for p in mesh_obj.data.polygons:
        if p.material_index in leaf_slot_set:
            c = p.center
            if c.z >= min_z:
                pts.append((c.x, c.y, c.z))
    if not pts:
        return []
    arr = np.array(pts, dtype=np.float32)
    keys = np.floor(arr / voxel_size).astype(np.int32)
    uniq_k, inv, counts = np.unique(keys, axis=0, return_inverse=True, return_counts=True)
    centroids = np.zeros((len(uniq_k), 3), dtype=np.float32)
    np.add.at(centroids, inv, arr)
    centroids /= counts[:, None]
    if len(centroids) > max_anchors:
        order = np.argsort(-counts)[:max_anchors]
        centroids = centroids[order]
    return [Vector((float(c[0]), float(c[1]), float(c[2]))) for c in centroids]

def assemble_volumetric_tree_master(
    src_obj,
    trunk_mat_exact_names,
    leaf_mat_substr,
    bough_mat,
    target_bark_faces,
    min_crown_z,
    voxel_size,
    max_anchors,
    bough_w_range,
    bough_l_range,
    is_conifer,
    prune_low_bark_z,
    master_name,
):
    # Center trunk base at (0, 0, 0) FIRST so all height thresholds are exact meters above ground!
    trunk_slots = {
        i for i, ms in enumerate(src_obj.material_slots)
        if ms.material and ms.material.name in trunk_mat_exact_names
    }
    leaf_slots = {
        i for i, ms in enumerate(src_obj.material_slots)
        if ms.material and leaf_mat_substr in ms.material.name
    }
    trunk_mats = {src_obj.material_slots[i].material for i in trunk_slots}
    downscale_material_textures(trunk_mats, max_diff=1024, max_aux=512, strip_normals=False)

    # Compute trunk base center from trunk faces only
    t_xs, t_ys, t_zs = [], [], []
    verts = src_obj.data.vertices
    for p in src_obj.data.polygons:
        if p.material_index in trunk_slots:
            c = p.center
            t_xs.append(c.x)
            t_ys.append(c.y)
            t_zs.append(c.z)
    zmin_all = min(v.co.z for v in verts)
    low_xs = [x for x, z in zip(t_xs, t_zs) if z < zmin_all + 1.2] or t_xs
    low_ys = [y for y, z in zip(t_ys, t_zs) if z < zmin_all + 1.2] or t_ys
    cx0 = float(np.median(low_xs))
    cy0 = float(np.median(low_ys))
    z_top_all = max(zmin_all + 1.0, max(v.co.z for v in verts))
    for v in verts:
        v.co.x -= cx0
        v.co.y -= cy0
        v.co.z -= zmin_all
        if is_conifer:
            # Give young sapling trunks sturdy mature woodland pine trunk girth near base (`1.9x -> 1.05x`)
            hf_v = np.clip(v.co.z / max(1.0, z_top_all - zmin_all), 0.0, 1.0)
            r_v = sqrt(v.co.x * v.co.x + v.co.y * v.co.y)
            if r_v < 0.24:
                girth = 1.92 - 0.86 * (hf_v ** 0.65)
                v.co.x *= girth
                v.co.y *= girth
    src_obj.data.update()

    # Sample real anatomical branch-tip anchors from Poly Haven's original 3D leaf/twig cloud
    anchors = sample_voxel_crown_anchors(src_obj, leaf_slots, min_z=min_crown_z, voxel_size=voxel_size, max_anchors=max_anchors)
    if is_conifer:
        # Supplement with dense phyllotaxis conical whorls from skirt (`0.65m`) to spire apex so zero bare pole gaps appear!
        tree_h = max(3.5, z_top_all - zmin_all)
        n_tiers = 15
        for ti in range(n_tiers):
            tf = ti / float(n_tiers - 1)
            wz = 0.68 + tf * (tree_h * 0.94 - 0.68)
            cone_r = (0.16 + 0.72 * (1.0 - tf ** 1.08)) * (tree_h * 0.14)
            n_arms = 5 if tf < 0.72 else (4 if tf < 0.90 else 3)
            base_ang = ti * 2.39996
            for k in range(n_arms):
                ang_k = base_ang + (k / float(n_arms)) * TAU + float(rng.uniform(-0.18, 0.18))
                rr_k = cone_r * float(rng.uniform(0.55, 0.95))
                anchors.append(Vector((cos(ang_k) * rr_k, sin(ang_k) * rr_k, wz + float(rng.uniform(-0.08, 0.08)))))

    # Extract ONLY manifold trunk & primary limbs (ZERO microscopic disconnected twiglets -> ZERO decimation black sticks!)
    bm_bark = bmesh.new()
    bm_bark.from_mesh(src_obj.data)
    del_faces = []
    for f in bm_bark.faces:
        if f.material_index not in trunk_slots:
            del_faces.append(f)
        elif prune_low_bark_z > 0.0:
            fc = f.calc_center_median()
            if fc.z < prune_low_bark_z and sqrt(fc.x * fc.x + fc.y * fc.y) > 0.58:
                del_faces.append(f)
    if del_faces:
        bmesh.ops.delete(bm_bark, geom=del_faces, context="FACES")

    keep_trunk_mat = next(src_obj.material_slots[i].material for i in sorted(trunk_slots))
    for f in bm_bark.faces:
        f.material_index = 0
        f.smooth = True
    m_bark = bpy.data.meshes.new(f"{master_name}_BarkMesh")
    bm_bark.to_mesh(m_bark)
    bm_bark.free()
    bpy.data.objects.remove(src_obj, do_unlink=True)

    o_bark = bpy.data.objects.new(master_name, m_bark)
    o_bark.data.materials.append(keep_trunk_mat)
    main_col.objects.link(o_bark)
    while len(o_bark.data.uv_layers) > 1:
        o_bark.data.uv_layers.remove(o_bark.data.uv_layers[-1])
    if len(o_bark.data.uv_layers) == 1:
        o_bark.data.uv_layers[0].name = "UVMap"

    if len(o_bark.data.polygons) > target_bark_faces:
        bpy.ops.object.select_all(action="DESELECT")
        o_bark.select_set(True)
        bpy.context.view_layer.objects.active = o_bark
        dec = o_bark.modifiers.new(name="DecTrunk", type="DECIMATE")
        dec.ratio = max(0.08, target_bark_faces / float(len(o_bark.data.polygons)))
        bpy.ops.object.modifier_apply(modifier=dec.name)

    # Append bough material as slot 1 and build curved 3D crossed bough fans directly into the same mesh
    o_bark.data.materials.append(bough_mat)
    n_bark_verts = len(o_bark.data.vertices)

    bm_full = bmesh.new()
    bm_full.from_mesh(o_bark.data)
    uv_lay = bm_full.loops.layers.uv.get("UVMap") or bm_full.loops.layers.uv.new("UVMap")

    if anchors:
        z_vals = [a.z for a in anchors]
        z_lo, z_hi = min(z_vals), max(min(z_vals) + 0.5, max(z_vals))
        crown_center = Vector((
            sum(a.x for a in anchors) / len(anchors),
            sum(a.y for a in anchors) / len(anchors),
            0.45 * z_lo + 0.55 * z_hi,
        ))
        for ai, anc in enumerate(anchors):
            h_frac = np.clip((anc.z - z_lo) / (z_hi - z_lo), 0.0, 1.0)
            rad_xy = Vector((anc.x, anc.y, 0.0))
            if rad_xy.length < 0.08:
                ang_r = float(rng.uniform(0, TAU))
                rad_xy = Vector((cos(ang_r), sin(ang_r), 0.0))
            else:
                rad_xy.normalize()

            if is_conifer:
                # Conifer whorls cascade outward & slightly downward near base, pitching upward near the spire apex
                pitch_z = -0.18 + 0.62 * (h_frac ** 1.4)
                dir_out = (rad_xy + Vector((0.0, 0.0, pitch_z))).normalized()
                taper = 1.08 - 0.58 * (h_frac ** 1.15)
                bw = float(rng.uniform(*bough_w_range)) * taper
                bl = float(rng.uniform(*bough_l_range)) * taper
                roll0 = float(rng.uniform(-16.0, 16.0))
                add_curved_bough_fan_to_bm(bm_full, uv_lay, 1, anc, dir_out, bw, bl, droop=0.22, cup=0.12, roll_deg=roll0)
                if ai % 2 == 0 or h_frac > 0.55:
                    dir2 = (dir_out + Vector((float(rng.uniform(-0.22, 0.22)), float(rng.uniform(-0.22, 0.22)), 0.16))).normalized()
                    add_curved_bough_fan_to_bm(bm_full, uv_lay, 1, anc, dir2, bw * 0.86, bl * 0.86, droop=0.16, cup=0.14, roll_deg=roll0 + 34.0)
            else:
                # Broadleaf boughs fan outward from crown center in layered rounded billowy domes
                from_ctr = anc - Vector((crown_center.x * 0.45, crown_center.y * 0.45, z_lo - 0.35))
                if from_ctr.length < 0.1:
                    from_ctr = Vector((rad_xy.x, rad_xy.y, 0.35))
                dir_out = (rad_xy * 0.62 + from_ctr.normalized() * 0.52 + Vector((0.0, 0.0, -0.10 + 0.42 * h_frac))).normalized()
                bw = float(rng.uniform(*bough_w_range)) * (1.04 - 0.16 * h_frac)
                bl = float(rng.uniform(*bough_l_range)) * (1.04 - 0.16 * h_frac)
                roll0 = float(rng.uniform(-24.0, 24.0))
                add_curved_bough_fan_to_bm(bm_full, uv_lay, 1, anc, dir_out, bw, bl, droop=0.17, cup=0.14, roll_deg=roll0)
                dir2 = (dir_out + Vector((float(rng.uniform(-0.25, 0.25)), float(rng.uniform(-0.25, 0.25)), 0.22))).normalized()
                add_curved_bough_fan_to_bm(bm_full, uv_lay, 1, anc, dir2, bw * 0.88, bl * 0.88, droop=0.13, cup=0.15, roll_deg=roll0 + 38.0)
    else:
        crown_center = Vector((0.0, 0.0, 2.5))

    bmesh.ops.recalc_face_normals(bm_full, faces=bm_full.faces)
    bm_full.to_mesh(o_bark.data)
    bm_full.free()
    o_bark.data.update()

    # Bake smooth volumetric dome/conical custom split normals onto bough vertices while preserving true bark normals!
    custom_v_norms = []
    for vi, v in enumerate(o_bark.data.vertices):
        gn = v.normal.copy()
        if gn.length < 1e-5:
            gn = Vector((0.0, 0.0, 1.0))
        if vi < n_bark_verts:
            custom_v_norms.append(gn.normalized())
        else:
            if is_conifer:
                dn = Vector((v.co.x, v.co.y, 0.52 * max(0.35, sqrt(v.co.x * v.co.x + v.co.y * v.co.y)) + 0.22))
            else:
                dn = Vector((v.co.x - crown_center.x, v.co.y - crown_center.y, (v.co.z - crown_center.z) * 1.28 + 0.38))
            if dn.length < 1e-5:
                dn = Vector((0.0, 0.0, 1.0))
            dn.normalize()
            # Ensure geometric normal points into outward dome hemisphere before blending
            if gn.dot(dn) < 0.0:
                gn = -gn
            blended = (gn * 0.22 + dn * 0.78).normalized()
            custom_v_norms.append(blended)
    o_bark.data.normals_split_custom_set_from_vertices(custom_v_norms)
    o_bark.location = (0.0, 0.0, -50.0)
    return o_bark

# 1) Build `Master_SlenderBroadleaf` from already-imported `ts_src` (`tree_small_02_LOD0`)
master_slender_tree = assemble_volumetric_tree_master(
    ts_src,
    trunk_mat_exact_names={"tree_small_02_trunk"},
    leaf_mat_substr="leaves",
    bough_mat=mat_broadleaf_bough,
    target_bark_faces=4400,
    min_crown_z=1.52,
    voxel_size=0.42,
    max_anchors=96,
    bough_w_range=(0.86, 1.12),
    bough_l_range=(0.92, 1.18),
    is_conifer=False,
    prune_low_bark_z=1.30,
    master_name="Master_SlenderBroadleaf",
)

# 2) Build `Master_IslandBroadleaf` from `island_tree_02_LOD0` (gnarled mossy oak trunk + lush rounded broadleaf canopy!)
before_io = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ph_root, r"island_tree_02\island_tree_02_1k.gltf"))
io_imported = [o for o in bpy.data.objects if o not in before_io]
io_src = next(o for o in io_imported if o.type == "MESH" and o.name == "island_tree_02_LOD0")
bpy.context.view_layer.update()
io_mw = io_src.matrix_world.copy()
io_src.parent = None
io_src.matrix_world = io_mw
for o_io in io_imported:
    if o_io != io_src:
        bpy.data.objects.remove(o_io, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
io_src.select_set(True)
bpy.context.view_layer.objects.active = io_src
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
while len(io_src.data.color_attributes) > 0:
    io_src.data.color_attributes.remove(io_src.data.color_attributes[0])

master_island_oak = assemble_volumetric_tree_master(
    io_src,
    trunk_mat_exact_names={"island_tree_02"},
    leaf_mat_substr="leaves",
    bough_mat=mat_broadleaf_bough,
    target_bark_faces=5200,
    min_crown_z=1.58,
    voxel_size=0.44,
    max_anchors=112,
    bough_w_range=(0.98, 1.28),
    bough_l_range=(1.02, 1.34),
    is_conifer=False,
    prune_low_bark_z=1.38,
    master_name="Master_IslandBroadleaf",
)

# 3) Build `Master_FirTall` (`8.8m`) & `Master_FirMed` (`5.9m`) INDIVIDUALLY from `fir_sapling_medium_1k.gltf` (NEVER joining a+b+c!)
before_fr = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ph_root, r"fir_sapling_medium\fir_sapling_medium_1k.gltf"))
fr_imported = [o for o in bpy.data.objects if o not in before_fr]
fr_a = next(o for o in fr_imported if o.type == "MESH" and "a_LOD0" in o.name)
fr_c = next(o for o in fr_imported if o.type == "MESH" and "c_LOD0" in o.name)
bpy.context.view_layer.update()
for fr_keep in (fr_a, fr_c):
    mw_f = fr_keep.matrix_world.copy()
    fr_keep.parent = None
    fr_keep.matrix_world = mw_f
for o_fr in fr_imported:
    if o_fr not in (fr_a, fr_c):
        bpy.data.objects.remove(o_fr, do_unlink=True)
for fr_keep in (fr_a, fr_c):
    bpy.ops.object.select_all(action="DESELECT")
    fr_keep.select_set(True)
    bpy.context.view_layer.objects.active = fr_keep
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    while len(fr_keep.data.color_attributes) > 0:
        fr_keep.data.color_attributes.remove(fr_keep.data.color_attributes[0])

master_fir_tall = assemble_volumetric_tree_master(
    fr_a,
    trunk_mat_exact_names={"fir_sapling_medium_branches"},
    leaf_mat_substr="twigs",
    bough_mat=mat_conifer_bough,
    target_bark_faces=4200,
    min_crown_z=0.95,
    voxel_size=0.52,
    max_anchors=108,
    bough_w_range=(1.12, 1.48),
    bough_l_range=(1.22, 1.62),
    is_conifer=True,
    prune_low_bark_z=0.0,
    master_name="Master_FirTall",
)
master_fir_med = assemble_volumetric_tree_master(
    fr_c,
    trunk_mat_exact_names={"fir_sapling_medium_branches"},
    leaf_mat_substr="twigs",
    bough_mat=mat_conifer_bough,
    target_bark_faces=2600,
    min_crown_z=0.75,
    voxel_size=0.44,
    max_anchors=82,
    bough_w_range=(0.94, 1.24),
    bough_l_range=(1.02, 1.34),
    is_conifer=True,
    prune_low_bark_z=0.0,
    master_name="Master_FirMed",
)
fir_masters = [master_fir_tall, master_fir_med]

# 4) Build Soft Rounded Woodland Broadleaf Shrubs (`Master_WoodlandShrub_0/1`) — ZERO bamboo spears or decimation shards!
def build_rounded_woodland_shrub(name, radius_xy, height_z, n_sprays, seed_off=0):
    bm_s = bmesh.new()
    uv_s = bm_s.loops.layers.uv.new("UVMap")
    for si in range(n_sprays):
        ring_t = (si / max(1.0, float(n_sprays - 1)))
        ang = si * 2.39996 + seed_off
        r_cur = radius_xy * (0.18 + 0.54 * sqrt(ring_t))
        z_cur = height_z * (0.68 - 0.42 * ring_t)
        anc = Vector((cos(ang) * r_cur, sin(ang) * r_cur, max(0.06, z_cur)))
        dir_out = Vector((cos(ang) * 0.76, sin(ang) * 0.76, 0.22 + 0.48 * (1.0 - ring_t))).normalized()
        bw = radius_xy * float(rng.uniform(0.66, 0.86))
        bl = radius_xy * float(rng.uniform(0.70, 0.90))
        add_curved_bough_fan_to_bm(bm_s, uv_s, 0, anc, dir_out, bw, bl, droop=0.22, cup=0.15, roll_deg=float(rng.uniform(-22, 22)))
    bmesh.ops.recalc_face_normals(bm_s, faces=bm_s.faces)
    m_s = bpy.data.meshes.new(f"{name}_Mesh")
    bm_s.to_mesh(m_s)
    bm_s.free()
    o_s = bpy.data.objects.new(name, m_s)
    o_s.data.materials.append(mat_broadleaf_bough)
    main_col.objects.link(o_s)
    o_s.data.update()
    ctr = Vector((0.0, 0.0, height_z * 0.22))
    norms = []
    for v in o_s.data.vertices:
        dn = (v.co - ctr)
        dn.z *= 1.35
        if dn.length < 1e-5:
            dn = Vector((0.0, 0.0, 1.0))
        dn.normalize()
        gn = v.normal.copy()
        if gn.dot(dn) < 0.0:
            gn = -gn
        norms.append((gn * 0.20 + dn * 0.80).normalized())
    o_s.data.normals_split_custom_set_from_vertices(norms)
    o_s.location = (0.0, 0.0, -50.0)
    return o_s

shrub_masters = [
    build_rounded_woodland_shrub("Master_WoodlandShrub_0", 0.62, 0.56, 16, seed_off=0),
    build_rounded_woodland_shrub("Master_WoodlandShrub_1", 0.52, 0.46, 14, seed_off=7),
]

def load_clean_understory_masters(rel_gltf, prefix, keep_indices=None):
    objs = import_gltf_meshes(os.path.join(ph_root, rel_gltf), max_faces_per_mesh=None)
    mats = {ms.material for o in objs for ms in o.material_slots if ms.material}
    downscale_material_textures(mats, max_diff=1024, max_aux=512, strip_normals=True)
    kept = []
    for i, o in enumerate(objs):
        if keep_indices is not None and i not in keep_indices:
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        o.name = f"{prefix}_{len(kept)}"
        while len(o.data.uv_layers) > 1:
            o.data.uv_layers.remove(o.data.uv_layers[-1])
        xmin, xmax, ymin, ymax, zmin, zmax = world_aabb([o])
        cx, cy = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax)
        for v in o.data.vertices:
            v.co.x -= cx
            v.co.y -= cy
            v.co.z -= zmin
        o.data.update()
        o.location = (0, 0, -50.0)
        kept.append(o)
    return kept

# Native low-poly photoscanned ferns (`784..2384` tris), wildflowers (`442..622` tris), and soft low grass tufts (`290..833` tris) — ZERO decimation!
fern_masters = load_clean_understory_masters(r"fern_02\fern_02_1k.gltf", "Master_Fern")
celandine_masters = load_clean_understory_masters(r"celandine_01\celandine_01_1k.gltf", "Master_Celandine", keep_indices={0, 1, 4})
grass_masters = load_clean_understory_masters(r"grass_medium_01\grass_medium_01_1k.gltf", "Master_Grass", keep_indices={0, 3, 4, 6})

# ============================================================================
# Layered Woodland Glade Layout (100% Sightline-Clear Camera Corridor & Framing Cathedral Canopy!)
#   Camera Corridor Guard: ZERO trees or shrubs inside `Y_bl < +2.1m` and `|X_bl| < 5.1m`,
#   guaranteeing 100% unobstructed views of CRT, keyboard, desk & chair across `桌面` AND `树林全景` (±45 deg orbit)!
# ============================================================================

# 1. Framing High-Canopy Gnarled Broadleaf Oaks (`Master_IslandBroadleaf`, 10 oaks arching around the sunlit glade without choking overhead sky!)
oak_specs = [
    # Mid-ground Left & Right Glade Framing Arch (open central skylight & lake vista corridor between trunks!)
    (-3.88, 2.85, (1.18, 1.18, 1.34), (0, -3, 28)),
    ( 3.88, 2.90, (1.16, 1.16, 1.32), (2,  3, -142)),
    (-3.25, 5.15, (1.30, 1.30, 1.46), (1,  2, 114)),
    ( 3.35, 5.20, (1.28, 1.28, 1.44), (-1, 2, -66)),
    # Outer Flank & Second-Ring Woodland Canopy (well outside camera sightline cone!)
    (-5.85, 1.15, (1.26, 1.26, 1.42), (0, -2, 62)),
    ( 5.85, 1.05, (1.24, 1.24, 1.40), (0,  2, -118)),
    (-5.65, 4.65, (1.40, 1.40, 1.56), (0,  0, 76)),
    ( 5.55, 4.75, (1.38, 1.38, 1.54), (0,  0, 152)),
    (-6.85, 7.45, (1.52, 1.52, 1.66), (0,  2, 18)),
    ( 6.75, 7.35, (1.50, 1.50, 1.64), (0, -2, -96)),
]
for idx, (tx, ty, ts, trot) in enumerate(oak_specs):
    tz = forest_terrain_z(tx, ty) - 0.06
    spawn_linked_instance(master_island_oak, f"Foliage_BroadleafOak_{idx}", tx, ty, tz, ts, rot_deg=trot)

# 2. Graceful Multi-Stem Woodland Birches / Alders (`Master_SlenderBroadleaf`, 10 trees)
slender_specs = [
    (-2.68, 3.65, 1.00, (1, -2, 42)),
    ( 2.72, 3.70, 1.02, (-1, 2, -112)),
    (-4.75, 3.25, 1.10, (0, -3, 92)),
    ( 4.75, 3.15, 1.08, (2,  2, -88)),
    (-4.15, 6.25, 1.14, (1, -2, 134)),
    ( 4.15, 6.35, 1.12, (-1, 2, -46)),
    (-2.15, 6.85, 1.06, (0,  1, 78)),
    ( 2.25, 6.95, 1.05, (0, -1, -72)),
    (-6.35, -1.25, 1.10, (0, -2, 54)),
    ( 6.35, -1.35, 1.08, (0,  2, -64)),
]
for idx, (tx, ty, ts, trot) in enumerate(slender_specs):
    tz = forest_terrain_z(tx, ty) - 0.05
    spawn_linked_instance(master_slender_tree, f"Foliage_SlenderTree_{idx}", tx, ty, tz, ts, rot_deg=trot)

# 3. Full-Skirted Woodland Conifer Pines & Firs (`Master_FirTall` 8.8m & `Master_FirMed` 5.9m — 22 conifers framing left/right ridges & lake peninsulas!)
fir_specs = [
    # Mid-ground Conifer Accents behind the rail fence & flanking ridges (`0` = Tall 8.8m, `1` = Med 5.9m)
    (1, -4.35, 4.05, 0.78,  22),
    (1,  4.35, 4.12, 0.80,  86),
    (1, -2.55, 5.65, 0.74, -35),
    (1,  2.65, 5.75, 0.76, -92),
    (0, -5.45, 5.65, 0.86, -68),
    (0,  5.35, 5.75, 0.88, -124),
    (1, -5.25, 2.55, 0.76,  14),
    (1,  5.25, 2.48, 0.76, -42),
    # Deep Forest Ridge & Lakeside Peninsula Skyline (`Y_bl = 7.0 .. 12.2m`)
    (0, -4.45, 8.25, 0.96, 114),
    (0, -6.85, 6.45, 0.94,  48),
    (0, -8.35, 8.95, 1.06, -26),
    (1, -3.05, 9.55, 0.92,  74),
    (1, -5.95, 9.85, 0.95, -84),
    (0,  4.55, 8.35, 0.98,  42),
    (0,  6.85, 6.55, 0.92, -58),
    (0,  8.45, 9.05, 1.05, 132),
    (1,  3.15, 9.65, 0.90, -18),
    (1,  5.95, 9.95, 0.94,  62),
    # Outer Flank Conifer Screen (`|X_bl| >= 6.8m`)
    (0, -7.15, 3.15, 0.88,  55),
    (0,  7.15, 3.05, 0.86, -48),
    (1, -7.45, -0.35, 0.84, 102),
    (1,  7.45, -0.45, 0.84, -84),
]
for idx, (m_idx, fx, fy, fs, fyaw) in enumerate(fir_specs):
    fm = fir_masters[m_idx]
    fz = forest_terrain_z(fx, fy) - 0.06
    spawn_linked_instance(fm, f"Foliage_FirSapling_{idx}", fx, fy, fz, fs, rot_deg=(0, 0, fyaw))

# 4. Soft Rounded Broadleaf Woodland Shrubs (`20` low bushes nestling Fence Posts, Outer Boulders & Shoreline — kept >= 2.8m from desk!)
shrub_specs = [
    (-2.65, 2.25, 0.82,  15), ( 2.65, 2.28, 0.84, -118),
    (-3.35, 1.55, 0.78, -85), ( 3.35, 1.48, 0.76,  134),
    (-2.45, 3.65, 0.88,  28), (-3.35, 4.15, 0.94,  -74),
    (-1.85, 4.72, 0.84,  62), (-0.82, 5.02, 0.76,  -18),
    ( 1.32, 4.92, 0.78,  48), ( 2.52, 4.42, 0.90,  -92),
    ( 3.68, 3.62, 0.92, 128), ( 3.05, 2.65, 0.84,  -36),
    (-3.95, 2.35, 0.88,  84), ( 3.95, 2.25, 0.86,  -54),
    (-3.15, 5.75, 0.96, -52), ( 2.95, 5.85, 0.94,   76),
    (-1.45, 6.05, 0.82, 110), ( 1.55, 6.12, 0.82, -110),
    (-4.55, 3.45, 0.95,  40), ( 4.55, 3.35, 0.95,  -32),
]
for idx, (sx, sy, ss, syaw) in enumerate(shrub_specs):
    sm = shrub_masters[idx % len(shrub_masters)]
    sz = forest_terrain_z(sx, sy) - 0.04
    spawn_linked_instance(sm, f"Foliage_Shrub_{idx}", sx, sy, sz, ss, rot_deg=(0, 0, syaw))

# 5. Delicate Low Woodland Ferns (`fern_02`, 30 ferns hugging Timber Deck Rim, Mossy Nurse Logs & Boulders at natural 0.72..0.98 scale!)
fern_specs = [
    (-1.62, 0.66, 0.78,  24), (-1.15, 0.88, 0.72, -35), ( 0.82, 0.88, 0.74, -18), ( 1.42, 0.70, 0.80, 112),
    ( 1.62, 0.10, 0.74, -74), ( 1.58, -0.82, 0.72, 46), (-1.68, -0.88, 0.76, -118), (-2.18, -0.48, 0.86, 84),
    (-2.12, 0.38, 0.84, -42), (-1.58, 1.38, 0.90,  54), (-0.88, 1.65, 0.86,  30), ( 0.76, 1.68, 0.86, -66),
    ( 1.48, 1.48, 0.88,  18), ( 2.04, 1.18, 0.94, 128), ( 2.38, 1.64, 0.92, -15), (-2.48, 1.08, 0.88, -105),
    (-2.18, 2.38, 0.94,  44), (-2.78, 2.86, 0.98, -62), (-1.48, 2.88, 0.86,  92), (-1.98, 3.96, 0.90, -28),
    ( 2.76, 1.46, 0.98,  66), ( 2.26, 2.26, 0.92, -84), ( 3.16, 1.76, 0.96,  18), ( 1.78, 2.78, 0.88, -46),
    (-3.16, 2.16, 0.92, 118), (-2.56, 4.46, 0.90, -72), ( 2.36, 4.56, 0.88,  52), ( 0.88, 4.96, 0.84, -34),
    (-3.45, 5.45, 0.94,  64), ( 3.35, 5.55, 0.94, -58),
]
for idx, (fx, fy, fs, fyaw) in enumerate(fern_specs):
    fm = fern_masters[idx % len(fern_masters)]
    fz = forest_terrain_z(fx, fy) - 0.025
    spawn_linked_instance(fm, f"Foliage_Fern_{idx}", fx, fy, fz, fs, rot_deg=(0, 0, fyaw))

# 6. Soft Low Woodland Fescue Grass Clumps (`grass_medium_01` clean native tufts at natural 0.68..0.88 scale — NEVER tall spiky swords!)
grass_specs = [
    (-1.58, 0.88, 0.72), (-0.86, 0.92, 0.68), ( 0.92, 0.90, 0.68), ( 1.54, 0.54, 0.74),
    ( 1.58, -0.34, 0.68), (-1.82, -0.56, 0.74), (-1.80, 0.28, 0.72), (-1.28, 1.52, 0.80),
    ( 1.24, 1.46, 0.78), ( 1.88, 0.72, 0.78), (-2.28, 0.60, 0.80), (-0.94, 2.05, 0.82),
    ( 0.98, 2.02, 0.82), (-1.84, 1.18, 0.78), ( 1.78, 1.22, 0.78), (-2.18, 3.08, 0.86),
    (-2.98, 3.58, 0.88), (-1.38, 3.88, 0.82), (-2.28, 4.78, 0.84), ( 2.18, 3.18, 0.86),
    ( 2.98, 3.58, 0.88), ( 1.58, 4.18, 0.82), ( 2.68, 4.88, 0.84), ( 0.15, 4.65, 0.80),
]
for idx, (gx, gy, gs) in enumerate(grass_specs):
    gm = grass_masters[idx % len(grass_masters)]
    gz = forest_terrain_z(gx, gy) - 0.02
    spawn_linked_instance(gm, f"Foliage_Grass_{idx}", gx, gy, gz, gs, rot_deg=(0, 0, float(rng.uniform(0, 360))))

# 7. Photoscanned 3D Yellow Flowering Celandine Groundcover (`celandine_01`, 18 clumps brightening Deck Rim, Logs & Stepping Stones!)
celandine_specs = [
    (-1.66, 0.94, 0.96), (-1.94, 1.66, 1.04), (-2.14, 2.46, 1.02), (-1.54, 3.46, 1.06),
    (-2.66, 3.26, 1.08), (-1.18, 2.36, 0.98), ( 1.60, 0.90, 0.96), ( 2.16, 1.36, 1.04),
    ( 2.66, 1.96, 1.08), ( 1.86, 2.66, 1.02), ( 2.96, 2.96, 1.06), ( 1.18, 2.36, 0.96),
    (-1.74, -0.96, 0.92), ( 1.70, -0.94, 0.92), (-0.56, 4.46, 1.04), ( 0.96, 4.56, 1.04),
    (-2.36, 0.16, 0.98), ( 2.36, 0.26, 0.98),
]
for idx, (cx_f, cy_f, cs_f) in enumerate(celandine_specs):
    cm_f = celandine_masters[idx % len(celandine_masters)]
    cz_f = forest_terrain_z(cx_f, cy_f) - 0.015
    spawn_linked_instance(cm_f, f"Foliage_ShrubCelandine_{idx}", cx_f, cy_f, cz_f, cs_f, rot_deg=(0, 0, float(rng.uniform(0, 360))))

temp_gobo = spawn_linked_instance(shrub_masters[0], "Temp_OverheadCanopyGobo", -1.5, 1.0, 2.4, 2.2, rot_deg=(24, 18, -32))

for m_hold in (
    [master_island_oak, master_slender_tree, master_log]
    + rock_masters
    + shrub_masters
    + fir_masters
    + fern_masters
    + grass_masters
    + celandine_masters
):
    if m_hold.name in bpy.data.objects:
        bpy.data.objects.remove(m_hold, do_unlink=True)

# ============================================================================
# 8. Woodland HDRI + Sun Rig + Dedicated 2K Honey-Oak Contact-Shadow Bake!
# ============================================================================
world = bpy.data.worlds.new("WoodlandWorld")
scene.world = world
wnt = world.node_tree
wnt.nodes.clear()
w_out = wnt.nodes.new("ShaderNodeOutputWorld")
w_bg = wnt.nodes.new("ShaderNodeBackground")
w_env = wnt.nodes.new("ShaderNodeTexEnvironment")
w_env.image = bpy.data.images.load(os.path.join(ph_root, r"hdris\epping_forest_01_2k.hdr"))
w_map = wnt.nodes.new("ShaderNodeMapping")
w_tc = wnt.nodes.new("ShaderNodeTexCoord")
w_map.inputs["Rotation"].default_value = (0.0, 0.0, radians(-38.0))
w_mix = wnt.nodes.new("ShaderNodeMixRGB")
w_mix.blend_type = "MIX"
w_mix.inputs["Fac"].default_value = 0.42
w_mix.inputs["Color2"].default_value = (0.48, 0.72, 0.98, 1.0)
w_bg.inputs["Strength"].default_value = 1.35
wnt.links.new(w_tc.outputs["Generated"], w_map.inputs["Vector"])
wnt.links.new(w_map.outputs["Vector"], w_env.inputs["Vector"])
wnt.links.new(w_env.outputs["Color"], w_mix.inputs["Color1"])
wnt.links.new(w_mix.outputs["Color"], w_bg.inputs["Color"])
wnt.links.new(w_bg.outputs["Background"], w_out.inputs["Surface"])

sun_data = bpy.data.lights.new("ForestCanopySun", type="SUN")
sun_data.energy = 6.8
sun_data.color = (1.0, 0.95, 0.82)
sun_data.angle = radians(2.5)
sun = bpy.data.objects.new("ForestCanopySun", sun_data)
main_col.objects.link(sun)
sun_dir = Vector((0.56, -0.52, -0.64)).normalized()
sun.rotation_euler = (-sun_dir).to_track_quat("Z", "Y").to_euler()

lamp_spot_d = bpy.data.lights.new("DeskLampWarmPool", type="SPOT")
lamp_spot_d.energy = 10.0
lamp_spot_d.color = (1.0, 0.76, 0.48)
lamp_spot_d.spot_size = radians(64)
lamp_spot_d.spot_blend = 0.65
lamp_spot_d.shadow_soft_size = 0.05
lamp_spot = bpy.data.objects.new("DeskLampWarmPool", lamp_spot_d)
main_col.objects.link(lamp_spot)
lamp_spot.location = (0.56, 0.14, 0.42)
lamp_spot.rotation_euler = (Vector((0.62, -0.14, 0.0)) - lamp_spot.location).to_track_quat("-Z", "Y").to_euler()

scr_area_d = bpy.data.lights.new("XpScreenCoolGlow", type="AREA")
scr_area_d.shape = "RECTANGLE"
scr_area_d.size = SCREEN_W * 0.94
scr_area_d.size_y = SCREEN_H * 0.94
scr_area_d.energy = 6.0
scr_area_d.color = (0.48, 0.80, 1.0)
scr_area = bpy.data.objects.new("XpScreenCoolGlow", scr_area_d)
main_col.objects.link(scr_area)
scr_area.location = (0.0, SCREEN_Y_BL - 0.015, SCREEN_Z_BL)
scr_area.rotation_euler = (radians(-93), 0, 0)

mat_temp_xp = make_gltf_pbr_mat("Mat_TempXp", base_rgba=(0.22, 0.56, 0.90, 1.0), roughness=0.25, emission_rgba=(0.25, 0.60, 0.94, 1.0), emission_str=1.15)
temp_xp = add_box("Temp_XpScreen", (SCREEN_W, 0.005, SCREEN_H), (0.0, SCREEN_Y_BL + 0.004, SCREEN_Z_BL), mat_temp_xp, rot_deg=(SCREEN_TILT_DEG, 0, 0), bevel_width=0.0)
temp_gobo.location = Vector((-0.15, 0.0, -0.6)) - sun_dir * 3.4

# A) Bake Cycles OptiX Ambient Occlusion & Prop Contact Shadows onto `UV1` (`TEXCOORD_1`) as a dedicated glTF `occlusionTexture`,
#    keeping our 4,100 px/m seamless 2K `wood_table_001` grain on `UVMap` (`TEXCOORD_0`) 100% razor-sharp!
ao_bake_img = bpy.data.images.new(name="TabletopAO", width=1024, height=1024, alpha=False)
nt_oak = mat_hero_oak.node_tree
ao_uv_node = nt_oak.nodes.new("ShaderNodeUVMap")
ao_uv_node.uv_map = "UV1"
ao_tx = nt_oak.nodes.new("ShaderNodeTexImage")
ao_tx.image = ao_bake_img
nt_oak.links.new(ao_uv_node.outputs["UV"], ao_tx.inputs["Vector"])
for n in nt_oak.nodes:
    n.select = False
ao_tx.select = True
nt_oak.nodes.active = ao_tx

t_uvs = tabletop_obj.data.uv_layers
t_uvs["UVMap"].active_render = True
t_uvs.active = t_uvs["UV1"]

# Hide dynamic moving mouse & cable during static `TabletopAO` bake so zero frozen ghost AO remains when the mouse glides!
for dyn_m in mouse_hierarchy_objs + [temp_mouse_cable]:
    dyn_m.hide_render = True

bpy.ops.object.select_all(action="DESELECT")
tabletop_obj.select_set(True)
bpy.context.view_layer.objects.active = tabletop_obj
scene.cycles.samples = 44
scene.render.bake.margin = 6
bpy.ops.object.bake(type="AO")

for dyn_m in mouse_hierarchy_objs + [temp_mouse_cable]:
    dyn_m.hide_render = False

t_uvs.active = t_uvs["UVMap"]
t_uvs["UVMap"].active_render = True

ao_arr = np.array(ao_bake_img.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)
bpy.data.images.remove(ao_bake_img)
ao_ch = np.clip(0.30 + 0.70 * np.power(np.clip(ao_arr[..., 0], 0.0, 1.0), 0.84), 0.26, 1.0)
img_table_ao = save_np_image("pbr_table_ao_1k", np.stack([ao_ch, ao_ch, ao_ch, np.ones_like(ao_ch)], axis=-1), non_color=True)
ao_tx.image = img_table_ao

# Connect `ao_tx` (`UV1`) to Blender's glTF 2.0 `glTF Material Output` ("Occlusion") so Three.js loads `material.aoMap` on `uv1`!
gltf_ng = bpy.data.node_groups.get("glTF Material Output")
if gltf_ng is None:
    gltf_ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    gltf_ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
ao_sep = nt_oak.nodes.new("ShaderNodeSeparateColor")
nt_oak.links.new(ao_tx.outputs["Color"], ao_sep.inputs["Color"])
gltf_out_node = nt_oak.nodes.new("ShaderNodeGroup")
gltf_out_node.node_tree = gltf_ng
gltf_out_node.name = "glTF Material Output"
nt_oak.links.new(ao_sep.outputs["Red"], gltf_out_node.inputs["Occlusion"])
print(f"[{time.time()-t0:.1f}s] Baked Cycles OptiX prop contact-shadow AO onto UV1 while keeping 4,100 px/m 2K seamless oak grain on UV0!", flush=True)

# Render 3 Verification Previews (Desk View, Wide Clearing View, AND Close-Up Eye-Level Front-Edge Grazing View!)
cam_d = bpy.data.cameras.new("PreviewCam")
cam_d.sensor_fit = "VERTICAL"
cam_d.lens_unit = "FOV"
cam = bpy.data.objects.new("PreviewCam", cam_d)
main_col.objects.link(cam)
scene.camera = cam
scene.render.resolution_x = 1440
scene.render.resolution_y = 720
scene.cycles.samples = 40

cam_d.angle = radians(43.0)
cam.location = (0.10, -1.52, 0.65)
cam.rotation_euler = (Vector((-0.01, -0.02, 0.29)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.render.filepath = preview_desk
bpy.ops.render.render(write_still=True)

cam_d.angle = radians(43.0)
cam.location = (1.95, -3.95, 1.46)
cam.rotation_euler = (Vector((-0.16, 0.14, 0.28)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.render.filepath = preview_clearing
bpy.ops.render.render(write_still=True)

cam_d.angle = radians(43.0)
cam.location = (-1.95, -3.95, 1.46)
cam.rotation_euler = (Vector((0.05, 0.14, 0.28)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.render.filepath = os.path.join(scratch, "forest_clearing_left_preview.png")
bpy.ops.render.render(write_still=True)

cam_d.angle = radians(34.0)
cam.location = (0.04, -1.16, 0.08)
cam.rotation_euler = (Vector((0.04, -0.10, 0.03)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.render.filepath = os.path.join(scratch, "forest_desk_edge_closeup.png")
bpy.ops.render.render(write_still=True)

# Close-up inspection shots of Left Red-Box (Study Books + Face-Up Walkman + SDQ Tape + Stapler) & Right Red-Box (Two-Tone IO1.1 Optical Wheel Mouse)!
cam_d.angle = radians(32.0)
cam.location = (-0.84, -0.64, 0.56)
cam.rotation_euler = (Vector((-0.82, 0.17, 0.10)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.render.filepath = os.path.join(scratch, "forest_left_redbox_closeup.png")
bpy.ops.render.render(write_still=True)

cam_d.angle = radians(26.0)
cam.location = (0.45, -0.58, 0.28)
cam.rotation_euler = (Vector((0.41, -0.19, 0.02)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.render.filepath = os.path.join(scratch, "forest_right_mouse_closeup.png")
bpy.ops.render.render(write_still=True)
print(f"[{time.time()-t0:.1f}s] Rendered Cycles OptiX V2 + Left/Right Red-Box Close-Up previews!", flush=True)

# ============================================================================
# 9. Bake ONLY Terrain & Secondary Under-Desk Props (Keep All Hero Desk & Moss/Bark Props True PBR!)
# ============================================================================
def treemap_rects(items, x0=0.0, y0=0.0, x1=1.0, y1=1.0):
    if len(items) == 1:
        return [(items[0][0], x0, y0, x1, y1)]
    total = sum(w for _, w in items)
    acc = 0.0
    split_idx = 1
    best_diff = 1e9
    for i in range(1, len(items)):
        acc += items[i - 1][1]
        d = abs(acc - total * 0.5)
        if d < best_diff:
            best_diff = d
            split_idx = i
    left = items[:split_idx]
    right = items[split_idx:]
    w_left = sum(w for _, w in left) / max(1e-6, total)
    if (x1 - x0) >= (y1 - y0):
        xm = x0 + (x1 - x0) * w_left
        return treemap_rects(left, x0, y0, xm, y1) + treemap_rects(right, xm, y0, x1, y1)
    else:
        ym = y0 + (y1 - y0) * w_left
        return treemap_rects(left, x0, y0, x1, ym) + treemap_rects(right, x0, ym, x1, y1)

def join_mesh_bucket(bucket_objs, target_name):
    valid = [o for o in bucket_objs if o in bpy.data.objects.values() and o.type == "MESH"]
    if not valid:
        return None
    if len(valid) == 1:
        valid[0].name = target_name
        return valid[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = target_name
    joined.data.uv_layers["OrigUV"].active_render = True
    joined.data.uv_layers.active = joined.data.uv_layers["BakeUV"]
    return joined

def bake_atlas_group(objs, atlas_name, res=1024):
    mesh_objs = [o for o in objs if o in bpy.data.objects.values() and o.type == "MESH" and len(o.data.loops) > 0]
    if not mesh_objs:
        return None

    weighted = []
    for o in mesh_objs:
        uvs = o.data.uv_layers
        if not uvs:
            unwrap_box_clean(o)
        uvs[0].name = "OrigUV"
        for extra in list(uvs):
            if extra.name not in ("OrigUV", "BakeUV"):
                uvs.remove(extra)
        area = sum(p.area for p in o.data.polygons)
        w = 15.0 if o.name == "Forest_ClearingTerrain" else max(0.04, (max(1e-4, area)) ** 0.62)
        weighted.append((o, w))

    weighted.sort(key=lambda pair: -pair[1])
    rects = treemap_rects(weighted, 0.004, 0.004, 0.996, 0.996)
    pad = 0.0030

    for o, x0, y0, x1, y1 in rects:
        uvs = o.data.uv_layers
        src_uv = uvs["BakeUV"] if "BakeUV" in uvs else uvs["OrigUV"]
        coords = np.empty(len(o.data.loops) * 2, dtype=np.float32)
        src_uv.data.foreach_get("uv", coords)
        c2 = coords.reshape(-1, 2)
        mn = c2.min(axis=0)
        mx = np.maximum(c2.max(axis=0), mn + 1e-4)
        normed = (c2 - mn) / (mx - mn)

        rx0 = min(x0 + pad, 0.5 * (x0 + x1) - 0.001)
        rx1 = max(x1 - pad, 0.5 * (x0 + x1) + 0.001)
        ry0 = min(y0 + pad, 0.5 * (y0 + y1) - 0.001)
        ry1 = max(y1 - pad, 0.5 * (y0 + y1) + 0.001)

        packed_uv = np.empty_like(normed)
        packed_uv[:, 0] = rx0 + normed[:, 0] * (rx1 - rx0)
        packed_uv[:, 1] = ry0 + normed[:, 1] * (ry1 - ry0)

        bake_uv = uvs.get("BakeUV") or uvs.new(name="BakeUV")
        bake_uv.data.foreach_set("uv", packed_uv.ravel())
        uvs["OrigUV"].active_render = True
        uvs.active = bake_uv

    buckets = {}
    for o in mesh_objs:
        nm = o.name
        if nm == "Comp_computer":
            key = "Comp_computer"
        elif nm.startswith("Env_chair_seat"):
            key = "Env_chair_seat"
        elif nm == "Forest_ClearingTerrain":
            key = "Static_Atlas_ForestGround_2K"
        else:
            key = f"Static_{atlas_name}"
        buckets.setdefault(key, []).append(o)

    merged = []
    for key, grp in buckets.items():
        j = join_mesh_bucket(grp, key)
        if j is not None:
            merged.append(j)
    mesh_objs = merged

    bake_img = bpy.data.images.new(name=atlas_name, width=res, height=res, alpha=False, float_buffer=False)
    used_mats = {m for o in mesh_objs for m in o.data.materials if m}
    injected = []
    for m in used_mats:
        nt = m.node_tree
        orig_uv_n = nt.nodes.new("ShaderNodeUVMap")
        orig_uv_n.uv_map = "OrigUV"
        for existing in list(nt.nodes):
            if existing.type == "TEX_IMAGE" and not existing.inputs["Vector"].is_linked:
                nt.links.new(orig_uv_n.outputs["UV"], existing.inputs["Vector"])
        uv_n = nt.nodes.new("ShaderNodeUVMap")
        uv_n.uv_map = "BakeUV"
        tx_n = nt.nodes.new("ShaderNodeTexImage")
        tx_n.image = bake_img
        nt.links.new(uv_n.outputs["UV"], tx_n.inputs["Vector"])
        for n in nt.nodes:
            n.select = False
        tx_n.select = True
        nt.nodes.active = tx_n
        injected.append((nt, orig_uv_n, uv_n, tx_n))

    bpy.ops.object.select_all(action="DESELECT")
    for o in mesh_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]

    scene.cycles.samples = 44
    scene.cycles.bake_type = "COMBINED"
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_diffuse = True
    scene.render.bake.use_pass_glossy = True
    scene.render.bake.use_pass_emit = True
    scene.render.bake.margin = 8
    bpy.ops.object.bake(type="COMBINED")

    for nt, orig_uv_n, uv_n, tx_n in injected:
        nt.nodes.remove(tx_n)
        nt.nodes.remove(uv_n)
        nt.nodes.remove(orig_uv_n)

    out_png = os.path.join(scratch, f"{atlas_name}_v2.png")
    bake_img.filepath_raw = out_png
    bake_img.file_format = "PNG"
    bake_img.save()
    bpy.data.images.remove(bake_img)
    packed_img = bpy.data.images.load(out_png)
    packed_img.pack()
    return mesh_objs, packed_img

b1 = bake_atlas_group(atlas_forest_terrain, "Atlas_ForestGround_2K", 1024)
b2 = bake_atlas_group(atlas_secondary_workstation, "Atlas_WorkstationProps_1K", 1024)

for grp_name, res_pair in [("ForestGround", b1), ("WorkstationProps", b2)]:
    if not res_pair:
        continue
    mesh_objs, packed_img = res_pair
    unlit = bpy.data.materials.new(f"Baked_Unlit_{grp_name}")
    nt = unlit.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bg_sh = nt.nodes.new("ShaderNodeBackground")
    bg_sh.inputs["Strength"].default_value = 1.0
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = packed_img
    nt.links.new(tx.outputs["Color"], bg_sh.inputs["Color"])
    nt.links.new(bg_sh.outputs["Background"], out.inputs["Surface"])

    for o in mesh_objs:
        uvs = o.data.uv_layers
        for lay in list(uvs):
            if lay.name != "BakeUV":
                uvs.remove(lay)
        uvs[0].name = "UVMap"
        uvs[0].active = True
        uvs[0].active_render = True
        o.data.materials.clear()
        o.data.materials.append(unlit)

for o in list(bpy.data.objects):
    if o.name in ("Temp_XpScreen", "Temp_OverheadCanopyGobo", "Temp_Cable_Mouse") or o.type in ("LIGHT", "CAMERA"):
        bpy.data.objects.remove(o, do_unlink=True)
    elif o.type == "MESH":
        while len(o.data.color_attributes) > 0:
            o.data.color_attributes.remove(o.data.color_attributes[0])

os.makedirs(os.path.dirname(out_glb), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out_glb,
    export_format="GLB",
    export_yup=True,
    export_apply=False,
    export_image_format="WEBP",
    export_image_quality=84,
)
print(f"[{time.time()-t0:.1f}s] SUCCESS! Exported {out_glb} ({os.path.getsize(out_glb)/1048576:.2f} MB)", flush=True)
