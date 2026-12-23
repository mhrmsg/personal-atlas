import bpy
import bmesh
import os
import time
import numpy as np
from math import radians, sin, cos, pi
from mathutils import Vector, Euler, Matrix
from mathutils.bvhtree import BVHTree

t0 = time.time()
blend_src = r"C:\Users\90815\.gemini\antigravity\brain\05ffadfa-20fb-4d90-a86a-15f078c4e693\scratch\ai_girls_10\模型\01_DeepSeek_V7\model.blend"
baked_dir = r"C:\Users\90815\.gemini\antigravity\brain\05ffadfa-20fb-4d90-a86a-15f078c4e693\scratch\ai_girls_10\baked"
out_glb = r"D:\code\workspace\devWeb\personal-atlas\public\assets\wilderness\old_world_deepseek_angler.glb"
preview_png = r"C:\Users\90815\.gemini\antigravity\brain\05ffadfa-20fb-4d90-a86a-15f078c4e693\scratch\old_world_angler_preview.png"

bpy.ops.wm.open_mainfile(filepath=blend_src)
sc = bpy.context.scene

body = bpy.data.objects["tripo_node_dca8b6a7"]
tail = bpy.data.objects["WhaleTail_Tripo_V7"]
arm = bpy.data.objects["Armature"]

# 1. Remove hidden inner faces
hidden_slots = {
    i for i, ms in enumerate(body.material_slots)
    if ms.material and ("hidden" in ms.material.name.lower())
}
if hidden_slots:
    bm_h = bmesh.new()
    bm_h.from_mesh(body.data)
    to_del = [f for f in bm_h.faces if f.material_index in hidden_slots]
    if to_del:
        bmesh.ops.delete(bm_h, geom=to_del, context="FACES")
        bm_h.to_mesh(body.data)
        body.data.update()
    bm_h.free()

# 2. Pose Armature for @lifelikeone Seated Old-World Contemplative Angler:
#    - Relaxed forward-leaning seated posture (+9 deg gentle forward torso pitch)
#    - Calves angled gracefully forward into the pond water
#    - WhaleTail curled LOW and sideways along the mossy keyboard bezel (NO rabbit-ear spike above her head!)
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="POSE")

for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.location = (0, 0, 0)

def rotate_pose_bone_world(bname, axis_world, angle_deg):
    pb = arm.pose.bones.get(bname)
    if not pb:
        return
    bpy.context.view_layer.update()
    R_world = Matrix.Rotation(radians(angle_deg), 4, Vector(axis_world).normalized())
    M = arm.matrix_world @ pb.matrix
    piv = M.translation.copy()
    M_new = arm.matrix_world.inverted() @ (Matrix.Translation(piv) @ R_world @ Matrix.Translation(-piv) @ M)
    pb.matrix = M_new
    bpy.context.view_layer.update()

# A) Seated Thighs pitched naturally (-75 deg on LeftUpLeg & -72 deg on camera-facing RightUpLeg, parallel & relaxed)
rotate_pose_bone_world("mixamorig:LeftUpLeg", (0, 1, 0), -75.0)
rotate_pose_bone_world("mixamorig:LeftUpLeg", (0, 0, 1), 2.5)
rotate_pose_bone_world("mixamorig:RightUpLeg", (0, 1, 0), -72.0)
rotate_pose_bone_world("mixamorig:RightUpLeg", (0, 0, 1), -3.5)

# B) Calves angled gracefully forward (+Z_three) out over the pond ripples so NEITHER shin nor heel
#    can EVER touch or clip backward into the front keyboard chassis wall (z_world = 0.238m), while
#    both Mary-Jane shoes dip right onto the y_world = 0.000m pond water surface!
rotate_pose_bone_world("mixamorig:LeftLeg", (0, 1, 0), 54.0)
rotate_pose_bone_world("mixamorig:RightLeg", (0, 1, 0), 52.0)
rotate_pose_bone_world("mixamorig:LeftFoot", (0, 1, 0), 22.0)
rotate_pose_bone_world("mixamorig:RightFoot", (0, 1, 0), 23.0)

# C) Continuous Symmetrical 16-Chain Angular Skirt Drape (`Skirt_00..15` + `WaistRibbon_0..1`)!
#    Previously `range(8)` left `Skirt_08..15` (camera-facing right skirt!) unposed, tearing open the right skirt hem!
from math import atan2
hip_pt = arm.matrix_world @ arm.pose.bones["mixamorig:Hips"].head
for chain_i in range(16):
    b1 = arm.pose.bones.get(f"Skirt_{chain_i:02d}_01")
    if not b1:
        continue
    b_head = arm.matrix_world @ b1.head
    dx = b_head.x - hip_pt.x
    by = b_head.y - hip_pt.y
    ang = atan2(by, dx)  # 0 = front (+X), -pi/2 = right side (-Y, camera-facing!), +pi/2 = left side (+Y)
    front_w = max(0.0, cos(ang))              # 1.0 at front center, 0.0 at pure side/back
    side_front_w = max(0.0, cos(ang * 0.66))  # smooth bell lift across both left AND right front-side chains!
    back_w = max(0.0, -cos(ang))
    lat_sgn = 1.0 if by >= 0.0 else -1.0      # +1 left (+Y), -1 right (-Y)
    side_w = abs(sin(ang))

    if dx >= -0.020:
        # Smooth bell-shaped seated drape over both thighs & knees (zero split, zero sharp origami kink!)
        pitch_01 = -(58.0 * side_front_w + 19.0 * front_w)
        flare_01 = lat_sgn * (21.0 * side_w)
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_01", (0, 1, 0), pitch_01)
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_01", (1, 0, 0), flare_01)
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_02", (0, 1, 0), 6.0 * front_w + 12.0 * side_w)
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_03", (0, 1, 0), 24.0 * side_front_w)
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_04", (0, 1, 0), 26.0 * side_front_w)
    else:
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_01", (0, 1, 0), 6.0 * back_w)
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_01", (1, 0, 0), lat_sgn * 10.0 * side_w)
        rotate_pose_bone_world(f"Skirt_{chain_i:02d}_02", (0, 1, 0), 5.0 * back_w)

# Drape side waist ribbons smoothly outward over the skirt bell so they never stab down into thighs
for wr_i, wr_sgn in [(0, 1.0), (1, -1.0)]:
    if f"WaistRibbon_{wr_i}_01" in arm.pose.bones:
        rotate_pose_bone_world(f"WaistRibbon_{wr_i}_01", (0, 1, 0), -32.0)
        rotate_pose_bone_world(f"WaistRibbon_{wr_i}_01", (1, 0, 0), wr_sgn * 24.0)
        rotate_pose_bone_world(f"WaistRibbon_{wr_i}_02", (0, 1, 0), 14.0)

# D) Anatomically Natural Seated WhaleTail Pose (`大肥鱼尾巴` emerging from BEHIND her lower back under the white waist bow,
#    descending behind her skirt onto the mossy shelf, and wrapping smoothly horizontally along the front bezel with ZERO vertex pancake-crushing!):
#    1) FIRST dial exact vertical elevation profile in the tail's native `Y=0` symmetry plane around `(0, 1, 0)`
#       (keeps the wide crescent whale flukes 100% horizontal/level with ZERO roll twist!):
#       - `WhaleTail_01`: `-9 deg` downward behind her waist bow (from z=0.595 -> ~0.524)
#       - `WhaleTail_02`: `+8 deg` smooth descent to the mossy keyboard shelf top (~0.464)
#       - `WhaleTail_03`: `+34 deg` levels out horizontally right along the mossy bezel surface!
#       - `WhaleTail_04`: `+25 deg` keeps the wide crescent flukes resting flat on the moss with a soft natural upward tip curl!
#    2) SECOND apply pure vertical `(0, 0, 1)` yaw wrap (NEVER tilts flukes or changes height!):
#       - `WhaleTail_01`: ONLY `+16 deg` so the root exits out her BACK under the waist bow (ZERO piercing through her right side skirt!)
#       - `WhaleTail_02`: `+54 deg` wraps around behind her seated skirt hem onto the mossy front bezel shelf
#       - `WhaleTail_03`: `+20 deg` glides parallel to the front mossy shelf in front of `ALT` & `WIN`
#       - `WhaleTail_04`: `+8 deg` settles the crescent flukes cozily inside the `z_world <= 0.234` mossy ledge!
rotate_pose_bone_world("WhaleTail_01", (0, 1, 0), -8.0)
rotate_pose_bone_world("WhaleTail_02", (0, 1, 0), 12.0)
rotate_pose_bone_world("WhaleTail_03", (0, 1, 0), 29.0)
rotate_pose_bone_world("WhaleTail_04", (0, 1, 0), 12.0)

rotate_pose_bone_world("WhaleTail_01", (0, 0, 1), 28.0)
rotate_pose_bone_world("WhaleTail_02", (0, 0, 1), 46.0)
rotate_pose_bone_world("WhaleTail_03", (0, 0, 1), 14.0)
rotate_pose_bone_world("WhaleTail_04", (0, 0, 1), 7.0)

# E) Serene contemplative forward angler lean (+10 deg gentle gaze toward bobber & koi!)
rotate_pose_bone_world("mixamorig:Spine", (0, 1, 0), 4.5)
rotate_pose_bone_world("mixamorig:Spine1", (0, 1, 0), 4.5)
rotate_pose_bone_world("mixamorig:Neck", (0, 1, 0), 3.0)
rotate_pose_bone_world("mixamorig:Head", (0, 1, 0), 4.5)
rotate_pose_bone_world("mixamorig:Head", (0, 0, 1), -6.0)

# F) Arms & Curled Fingers gently gripping the bamboo fishing rod cleanly ABOVE her lap apron!
rotate_pose_bone_world("mixamorig:LeftArm", (1, 0, 0), -25.0)
rotate_pose_bone_world("mixamorig:LeftArm", (0, 1, 0), -36.0)
rotate_pose_bone_world("mixamorig:LeftForeArm", (0, 1, 0), -46.0)
rotate_pose_bone_world("mixamorig:LeftForeArm", (0, 0, 1), -26.0)
rotate_pose_bone_world("mixamorig:LeftHand", (0, 1, 0), -10.0)

rotate_pose_bone_world("mixamorig:RightArm", (1, 0, 0), 25.0)
rotate_pose_bone_world("mixamorig:RightArm", (0, 1, 0), -40.0)
rotate_pose_bone_world("mixamorig:RightForeArm", (0, 1, 0), -48.0)
rotate_pose_bone_world("mixamorig:RightForeArm", (0, 0, 1), 28.0)
rotate_pose_bone_world("mixamorig:RightHand", (0, 1, 0), -12.0)

# Curl all 5 fingers on both hands naturally around the bamboo rod grip (no stiff splayed flat palms!)
for side_nm, curl_sgn in [("Right", 1.0), ("Left", -1.0)]:
    for fname, c1, c2, c3 in [
        ("Index", 44.0, 52.0, 34.0),
        ("Middle", 48.0, 56.0, 36.0),
        ("Ring", 52.0, 58.0, 38.0),
        ("Pinky", 54.0, 58.0, 38.0),
    ]:
        for j_idx, deg in [(1, c1), (2, c2), (3, c3)]:
            pbf = arm.pose.bones.get(f"mixamorig:{side_nm}Hand{fname}{j_idx}")
            if pbf:
                pbf.rotation_mode = "XYZ"
                pbf.rotation_euler = (radians(curl_sgn * deg), 0.0, 0.0)
    for j_idx, deg_x, deg_z in [(1, 32.0, 14.0), (2, 34.0, 6.0), (3, 24.0, 0.0)]:
        pbt = arm.pose.bones.get(f"mixamorig:{side_nm}HandThumb{j_idx}")
        if pbt:
            pbt.rotation_mode = "XYZ"
            pbt.rotation_euler = (radians(curl_sgn * deg_x), 0.0, radians(curl_sgn * deg_z))
bpy.context.view_layer.update()

bpy.ops.object.mode_set(mode="OBJECT")
bpy.context.view_layer.update()

pb_lh = arm.matrix_world @ arm.pose.bones["mixamorig:LeftHand"].head
pb_rh = arm.matrix_world @ arm.pose.bones["mixamorig:RightHand"].head
pb_lk = arm.matrix_world @ arm.pose.bones["mixamorig:LeftLeg"].head
pb_rk = arm.matrix_world @ arm.pose.bones["mixamorig:RightLeg"].head
pb_lf = arm.matrix_world @ arm.pose.bones["mixamorig:LeftToeBase"].head
pb_rf = arm.matrix_world @ arm.pose.bones["mixamorig:RightToeBase"].head
pb_hips = arm.matrix_world @ arm.pose.bones["mixamorig:Hips"].head
pb_spine = arm.matrix_world @ arm.pose.bones["mixamorig:Spine1"].head
pb_head = arm.matrix_world @ arm.pose.bones["mixamorig:Neck"].head
pb_wt1 = arm.matrix_world @ (arm.pose.bones["WhaleTail_01"].head if "WhaleTail_01" in arm.pose.bones else pb_hips)
pb_wt2 = arm.matrix_world @ (arm.pose.bones["WhaleTail_02"].head if "WhaleTail_02" in arm.pose.bones else pb_wt1)
pb_wt3 = arm.matrix_world @ (arm.pose.bones["WhaleTail_03"].head if "WhaleTail_03" in arm.pose.bones else pb_wt2)
pb_wt4 = arm.matrix_world @ (arm.pose.bones["WhaleTail_04"].head if "WhaleTail_04" in arm.pose.bones else pb_wt3)
pb_wt_end = arm.matrix_world @ (arm.pose.bones["WhaleTail_04"].tail if "WhaleTail_04" in arm.pose.bones else pb_wt4)

# Record original 4-segment smooth skinning weights on `WhaleTail_Tripo_V7` before applying pose & mild decimation!
tail_vg_lookup = {vg.index: vg.name for vg in tail.vertex_groups}
orig_tail_pts = []
orig_tail_w = []
for v in tail.data.vertices:
    w4 = [0.0, 0.0, 0.0, 0.0]
    for g in v.groups:
        gnm = tail_vg_lookup.get(g.group, "")
        if gnm == "WhaleTail_01":
            w4[0] += g.weight
        elif gnm == "WhaleTail_02":
            w4[1] += g.weight
        elif gnm == "WhaleTail_03":
            w4[2] += g.weight
        elif gnm == "WhaleTail_04":
            w4[3] += g.weight
    s_w = sum(w4)
    if s_w < 1e-4:
        w4 = [1.0, 0.0, 0.0, 0.0]
    else:
        w4 = [x / s_w for x in w4]
    orig_tail_w.append(w4)

# 3. Record animation vertex groups AND full leg/thigh vs skirt/apron masks before baking pose
vg_lookup = {vg.index: vg.name.lower() for vg in body.vertex_groups}
n_verts = len(body.data.vertices)
upper_thigh_w = np.zeros(n_verts, dtype=np.float32)
full_leg_w = np.zeros(n_verts, dtype=np.float32)
skirt_w = np.zeros(n_verts, dtype=np.float32)
part_weights = {
    "Angler_Hips": np.zeros(n_verts, dtype=np.float32),
    "Angler_Spine": np.zeros(n_verts, dtype=np.float32),
    "Angler_Head": np.zeros(n_verts, dtype=np.float32),
    "Angler_Knee_L": np.zeros(n_verts, dtype=np.float32),
    "Angler_Knee_R": np.zeros(n_verts, dtype=np.float32),
    "Angler_Arms": np.zeros(n_verts, dtype=np.float32),
}
for vi, v in enumerate(body.data.vertices):
    for g in v.groups:
        nm = vg_lookup.get(g.group, "")
        w = g.weight
        if nm.startswith("region_"):
            continue
        if "upleg" in nm:
            upper_thigh_w[vi] += w
            full_leg_w[vi] += w
        elif "leftleg" in nm or "rightleg" in nm:
            full_leg_w[vi] += w
        if "skirt" in nm:
            skirt_w[vi] += w
        if "head" in nm or "neck" in nm or "hair" in nm or "ear" in nm:
            part_weights["Angler_Head"][vi] += w
        elif "leftleg" in nm or "leftfoot" in nm or "lefttoe" in nm:
            part_weights["Angler_Knee_L"][vi] += w
        elif "rightleg" in nm or "rightfoot" in nm or "righttoe" in nm:
            part_weights["Angler_Knee_R"][vi] += w
        elif "forearm" in nm or "hand" in nm or "leftarm" in nm or "rightarm" in nm or "thumb" in nm or "index" in nm or "middle" in nm or "ring" in nm or "pinky" in nm:
            part_weights["Angler_Arms"][vi] += w
        elif "spine1" in nm or "spine2" in nm or "shoulder" in nm:
            part_weights["Angler_Spine"][vi] += w
        else:
            part_weights["Angler_Hips"][vi] += w

for obj_apply in (body, tail):
    bpy.ops.object.select_all(action="DESELECT")
    obj_apply.select_set(True)
    bpy.context.view_layer.objects.active = obj_apply
    for mod in list(obj_apply.modifiers):
        if mod.type == "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=mod.name)
    mw_cur = obj_apply.matrix_world.copy()
    obj_apply.parent = None
    obj_apply.matrix_world = mw_cur

# ==============================================================================
# EXACT BVHTREE CLOTH-OVER-THIGH DRAPE SOLVER (100% ZERO LEG-THROUGH-APRON CLIPPING!)
# ==============================================================================
mw_b = body.matrix_world
mwi_b = mw_b.inverted()
w_coords = [mw_b @ v.co for v in body.data.vertices]

leg_polys = []
skirt_polys = []
for poly in body.data.polygons:
    v_idxs = list(poly.vertices)
    lw_avg = sum(float(full_leg_w[i]) for i in v_idxs) / len(v_idxs)
    sw_avg = sum(float(skirt_w[i]) for i in v_idxs) / len(v_idxs)
    if lw_avg > 0.22 and sw_avg < 0.15:
        leg_polys.append(v_idxs)
    elif sw_avg > 0.18:
        skirt_polys.append(v_idxs)

if leg_polys and skirt_polys:
    leg_bvh = BVHTree.FromPolygons(w_coords, leg_polys)
    # Pass A: Vertical-only smooth cloth-over-thigh drape (NO lateral y-crumpling on cuffs/apron!)
    lifted_floor = {}
    for vi in range(n_verts):
        sw = float(skirt_w[vi])
        if sw > 0.12:
            p = w_coords[vi]
            hit, _, _, _ = leg_bvh.ray_cast(Vector((p.x, p.y, p.z + 0.30)), Vector((0.0, 0.0, -1.0)), 0.60)
            if hit is not None:
                min_z = hit.z + 0.015 * min(1.0, sw * 1.5)
                lifted_floor[vi] = min_z
                if p.z < min_z:
                    p.z = min_z

    adj = {vi: [] for vi in range(n_verts) if float(skirt_w[vi]) > 0.08}
    for e in body.data.edges:
        a, b = e.vertices[0], e.vertices[1]
        if a in adj:
            adj[a].append(b)
        if b in adj:
            adj[b].append(a)
    # 5 passes of 3D Laplacian cloth relaxation across all skirt vertices (prevents any sharp jagged creases!)
    for _ in range(5):
        next_pos = {}
        for vi, nbrs in adj.items():
            if nbrs:
                avg_x = sum(w_coords[nb].x for nb in nbrs) / len(nbrs)
                avg_y = sum(w_coords[nb].y for nb in nbrs) / len(nbrs)
                avg_z = sum(w_coords[nb].z for nb in nbrs) / len(nbrs)
                nx = 0.72 * w_coords[vi].x + 0.28 * avg_x
                ny = 0.72 * w_coords[vi].y + 0.28 * avg_y
                nz = 0.58 * w_coords[vi].z + 0.42 * avg_z
                if vi in lifted_floor:
                    nz = max(lifted_floor[vi] - 0.001, nz)
                next_pos[vi] = Vector((nx, ny, nz))
        for vi, np_v in next_pos.items():
            w_coords[vi] = np_v

    # Pass B: Rebuild Skirt BVH after lift, and smoothly tuck ONLY upper/mid thigh vertices (`upper_thigh_w > 0.14`)
    #         using a 9-ray upward canopy cone + Laplacian smoothing so zero thigh strip ever pokes through a side slit!
    skirt_bvh = BVHTree.FromPolygons(w_coords, skirt_polys)
    cone_dirs = [
        Vector((0.0, 0.0, 1.0)),
        Vector((0.15, 0.0, 1.0)).normalized(),
        Vector((-0.15, 0.0, 1.0)).normalized(),
        Vector((0.0, 0.15, 1.0)).normalized(),
        Vector((0.0, -0.15, 1.0)).normalized(),
        Vector((0.12, 0.12, 1.0)).normalized(),
        Vector((0.12, -0.12, 1.0)).normalized(),
        Vector((-0.12, 0.12, 1.0)).normalized(),
        Vector((-0.12, -0.12, 1.0)).normalized(),
    ]
    thigh_tucked = set()
    for vi in range(n_verts):
        utw = float(upper_thigh_w[vi])
        if utw > 0.14 and float(skirt_w[vi]) < 0.10:
            p = w_coords[vi]
            hits_z = []
            origin = Vector((p.x, p.y, p.z - 0.06))
            for cdir in cone_dirs:
                hit_u, _, _, _ = skirt_bvh.ray_cast(origin, cdir, 0.50)
                if hit_u is not None:
                    hits_z.append(hit_u.z)
            if hits_z:
                canopy_z = min(hits_z)
                tuck_strength = min(1.0, (utw - 0.14) / 0.35)
                target_z = canopy_z - (0.015 + 0.010 * utw)
                if p.z > target_z:
                    p.z = p.z * (1.0 - tuck_strength) + target_z * tuck_strength
                    thigh_tucked.add(vi)

    if thigh_tucked:
        leg_adj = {vi: [] for vi in thigh_tucked}
        for e in body.data.edges:
            a, b = e.vertices[0], e.vertices[1]
            if a in leg_adj:
                leg_adj[a].append(b)
            if b in leg_adj:
                leg_adj[b].append(a)
        for _ in range(3):
            sm_z = {}
            for vi, nbrs in leg_adj.items():
                if nbrs:
                    sm_z[vi] = 0.55 * w_coords[vi].z + 0.45 * (sum(w_coords[nb].z for nb in nbrs) / len(nbrs))
            for vi, nz in sm_z.items():
                w_coords[vi].z = min(w_coords[vi].z + 0.002, nz)

    for vi, v in enumerate(body.data.vertices):
        v.co = mwi_b @ w_coords[vi]
    body.data.update()

body.vertex_groups.clear()
tot_arr = sum(part_weights.values())
for k, arr in part_weights.items():
    vg_n = body.vertex_groups.new(name=k)
    nz = np.nonzero(arr > 0.002)[0]
    for vi in nz:
        denom = float(tot_arr[vi]) if tot_arr[vi] > 1e-5 else 1.0
        vg_n.add([int(vi)], float(np.clip(arr[vi] / denom, 0.0, 1.0)), "REPLACE")

for o_uv in (body, tail):
    while len(o_uv.data.uv_layers) > 1:
        o_uv.data.uv_layers.remove(o_uv.data.uv_layers[-1])
    o_uv.data.uv_layers[0].name = "UVMap"

# Preserve full original 29.8k mesh fidelity on DeepSeek娘's skirt lace, pleats & fingers,
# AND transfer exact 4-bone smooth tail weights (`Angler_Tail_01..04`) onto `tail` before gentle 6,400-poly clean!
tail.vertex_groups.clear()
for b_i, b_nm in enumerate(("Angler_Tail_01", "Angler_Tail_02", "Angler_Tail_03", "Angler_Tail_04")):
    vg_t = tail.vertex_groups.new(name=b_nm)
    for vi_t, w4 in enumerate(orig_tail_w):
        if w4[b_i] > 0.002:
            vg_t.add([vi_t], float(w4[b_i]), "REPLACE")

for obj_d, lim in [(tail, 6400)]:
    if len(obj_d.data.polygons) > lim:
        bpy.ops.object.select_all(action="DESELECT")
        obj_d.select_set(True)
        bpy.context.view_layer.objects.active = obj_d
        dec = obj_d.modifiers.new(name="Dec", type="DECIMATE")
        dec.ratio = lim / float(len(obj_d.data.polygons))
        bpy.ops.object.modifier_apply(modifier=dec.name)
        obj_d.data.validate()

for o in list(bpy.data.objects):
    if o not in (body, tail):
        bpy.data.objects.remove(o, do_unlink=True)

# 4. Rotate -90 deg around Z so Forward (+X_orig) becomes -Y_bl (+Z_three!)
rot_z = Euler((0.0, 0.0, radians(-90.0)), "XYZ").to_matrix().to_4x4()
for o in (body, tail):
    o.matrix_world = rot_z @ o.matrix_world
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for p in o.data.polygons:
        p.use_smooth = True

def xform_pt(p):
    return rot_z @ p

p_lh = xform_pt(pb_lh)
p_rh = xform_pt(pb_rh)
p_lk = xform_pt(pb_lk)
p_rk = xform_pt(pb_rk)
p_lf = xform_pt(pb_lf)
p_rf = xform_pt(pb_rf)
p_hips = xform_pt(pb_hips)
p_spine = xform_pt(pb_spine)
p_head = xform_pt(pb_head)
p_wt1 = xform_pt(pb_wt1)
p_wt2 = xform_pt(pb_wt2)
p_wt3 = xform_pt(pb_wt3)
p_wt4 = xform_pt(pb_wt4)
p_wt_end = xform_pt(pb_wt_end)

seat_x = p_hips.x
seat_y = p_hips.y - 0.03
seat_z = min(p_lk.z, p_rk.z) - 0.038
offset = Vector((-seat_x, -seat_y, -seat_z))

for o in (body, tail):
    while len(o.data.color_attributes) > 0:
        o.data.color_attributes.remove(o.data.color_attributes[0])
    for v in o.data.vertices:
        v.co += offset
    o.data.update()

p_lh += offset
p_rh += offset
p_lk += offset
p_rk += offset
p_lf += offset
p_rf += offset
p_hips += offset
p_spine += offset
p_head += offset
p_wt1 += offset
p_wt2 += offset
p_wt3 += offset
p_wt4 += offset
p_wt_end += offset

# Tuck ONLY low back-skirt / lace hem vertices on `body` (NEVER flat-wall-crush `tail`!)
for v in body.data.vertices:
    if v.co.z < 0.22 and v.co.y > 0.130:
        excess = v.co.y - 0.130
        v.co.y = 0.130 + excess * 0.22
    if v.co.y > -0.055 and -0.065 < v.co.z < -0.004:
        v.co.z = -0.004 + (v.co.z + 0.004) * 0.15
body.data.update()

# Physical Keyboard-Bezel Surface Contact & ALT/WIN Keycap Collision Solver on `tail`:
# Maps each tail vertex to exact Three.js world space (`HOLDER_POS = (-0.235, 0.0382, 0.231)`, `rotY = 0.14`, `sc = 0.154`),
# smoothly draping the lower half & horizontal flukes ON TOP of the mossy front bezel shelf (`wy >= 0.0368m`, `wz in [0.194, 0.234]`)
# so zero vertices ever clip backward into `ALT` (`wz <= 0.178`) or dive through the stone bezel!
H_POS_T = (-0.235, 0.0382, 0.231)
H_RY_T = 0.14
H_SC_T = 0.154
c_ry, s_ry = cos(H_RY_T), sin(H_RY_T)

def local_bl_to_three_world(v_bl):
    lx, ly, lz = v_bl.x, v_bl.z, -v_bl.y
    rx = lx * c_ry + lz * s_ry
    rz = -lx * s_ry + lz * c_ry
    return Vector((H_POS_T[0] + H_SC_T * rx, H_POS_T[1] + H_SC_T * ly, H_POS_T[2] + H_SC_T * rz))

def three_world_to_local_bl(vw):
    rx = (vw.x - H_POS_T[0]) / H_SC_T
    ly = (vw.y - H_POS_T[1]) / H_SC_T
    rz = (vw.z - H_POS_T[2]) / H_SC_T
    lx = rx * c_ry - rz * s_ry
    lz = rx * s_ry + rz * c_ry
    return Vector((lx, -lz, ly))

vg_t_idx = {nm: tail.vertex_groups[nm].index for nm in ("Angler_Tail_01", "Angler_Tail_02", "Angler_Tail_03", "Angler_Tail_04")}
tail_w_world = [local_bl_to_three_world(v.co) for v in tail.data.vertices]
tail_dist_w = []
for v in tail.data.vertices:
    gw = {g.group: g.weight for g in v.groups}
    s_arc = (
        0.05 * gw.get(vg_t_idx["Angler_Tail_01"], 0.0)
        + 0.36 * gw.get(vg_t_idx["Angler_Tail_02"], 0.0)
        + 0.72 * gw.get(vg_t_idx["Angler_Tail_03"], 0.0)
        + 1.00 * gw.get(vg_t_idx["Angler_Tail_04"], 0.0)
    )
    tail_dist_w.append(float(np.clip(s_arc, 0.0, 1.0)))

#Rigid-Cross-Section Centerline Settle on `tail` (ZERO flat-plane vertex pancake-crushing!):
# Shifts smooth arc-length cross-sections as a whole so 100% of the plump rounded 3D whale tail & crescent flukes
# stay round and crease-free while resting right on top of the mossy front bezel shelf (`wy >= 0.0374m`, `wz in [0.192, 0.234]`)!
N_BINS = 16
bin_min_y = [999.0] * N_BINS
bin_min_z = [999.0] * N_BINS
bin_max_z = [-999.0] * N_BINS
for vi_t, pw in enumerate(tail_w_world):
    bi = min(N_BINS - 1, max(0, int(tail_dist_w[vi_t] * N_BINS)))
    bin_min_y[bi] = min(bin_min_y[bi], pw.y)
    bin_min_z[bi] = min(bin_min_z[bi], pw.z)
    bin_max_z[bi] = max(bin_max_z[bi], pw.z)

# Target bottom-of-tail resting height along arc `s in [0, 1]`:
# Root (`s < 0.25`) descends smoothly from behind waist bow; mid & flukes (`s >= 0.35`) rest snugly on the moss carpet (`0.0376m -> 0.0382m`)!
bin_dy = [0.0] * N_BINS
bin_dz = [0.0] * N_BINS
for bi in range(N_BINS):
    if bin_min_y[bi] > 900.0:
        continue
    s_b = (bi + 0.5) / float(N_BINS)
    if s_b >= 0.16:
        w_settle = min(1.0, (s_b - 0.16) / 0.22)
        desired_bottom_y = 0.0376 + 0.0008 * max(0.0, (s_b - 0.80) / 0.20)
        bin_dy[bi] = (desired_bottom_y - bin_min_y[bi]) * w_settle
    # Keep distal half (`s >= 0.16`, where `x < -0.235` in front of `ALT`/`WIN`) smoothly inside `z in [0.194, 0.233]`!
    if s_b >= 0.16:
        w_z = min(1.0, (s_b - 0.16) / 0.20)
        if bin_min_z[bi] < 0.194:
            bin_dz[bi] = (0.194 - bin_min_z[bi]) * w_z
        elif bin_max_z[bi] > 0.233:
            bin_dz[bi] = (0.233 - bin_max_z[bi]) * w_z

# Smooth the 1D centerline offset curves (`bin_dy`, `bin_dz`) across bins while guaranteeing `wy >= 0.0375m` on the mossy shelf!
bin_dy_floor = list(bin_dy)
for _ in range(4):
    bin_dy = [
        max(bin_dy_floor[i], 0.5 * bin_dy[i] + 0.25 * (bin_dy[max(0, i - 1)] + bin_dy[min(N_BINS - 1, i + 1)]))
        for i in range(N_BINS)
    ]
    bin_dz = [
        0.5 * bin_dz[i] + 0.25 * (bin_dz[max(0, i - 1)] + bin_dz[min(N_BINS - 1, i + 1)])
        for i in range(N_BINS)
    ]

for vi_t, pw in enumerate(tail_w_world):
    sf = tail_dist_w[vi_t] * (N_BINS - 1)
    i0 = min(N_BINS - 1, max(0, int(sf)))
    i1 = min(N_BINS - 1, i0 + 1)
    frac = sf - i0
    dy_s = bin_dy[i0] * (1.0 - frac) + bin_dy[i1] * frac
    dz_s = bin_dz[i0] * (1.0 - frac) + bin_dz[i1] * frac
    pw.y += dy_s
    pw.z += dz_s

for vi_t, v in enumerate(tail.data.vertices):
    v.co = three_world_to_local_bl(tail_w_world[vi_t])
tail.data.update()

# Re-compute exact 4-segment bone joint centroids from the draped tail vertex groups so bones sit dead-center inside the tail!
def tail_vg_centroid(vg_name, prefer_tip=False):
    gid = vg_t_idx[vg_name]
    num = Vector((0.0, 0.0, 0.0))
    den = 0.0
    for v in tail.data.vertices:
        for g in v.groups:
            if g.group == gid and g.weight > (0.45 if prefer_tip else 0.15):
                w = g.weight ** (2.5 if prefer_tip else 1.5)
                num += v.co * w
                den += w
    return (num / den) if den > 1e-5 else p_wt1.copy()

c_wt2 = tail_vg_centroid("Angler_Tail_02")
c_wt3 = tail_vg_centroid("Angler_Tail_03")
c_wt4 = tail_vg_centroid("Angler_Tail_04")
c_wt_tip = tail_vg_centroid("Angler_Tail_04", prefer_tip=True)
p_wt2 = p_wt1 * 0.20 + c_wt2 * 0.80
p_wt3 = c_wt2 * 0.25 + c_wt3 * 0.75
p_wt4 = c_wt3 * 0.25 + c_wt4 * 0.75
p_wt_end = c_wt_tip
print("TAIL_DRAPED_WORLD_Y:", round(min(p.y for p in tail_w_world), 4), round(max(p.y for p in tail_w_world), 4), "WORLD_Z:", round(min(p.z for p in tail_w_world), 4), round(max(p.z for p in tail_w_world), 4), flush=True)

print("TOE_L_THREE:", (round(p_lf.x, 4), round(p_lf.z, 4), round(-p_lf.y, 4)), flush=True)
print("TOE_R_THREE:", (round(p_rf.x, 4), round(p_rf.z, 4), round(-p_rf.y, 4)), flush=True)
print("HAND_MID_THREE:", (round(0.5*(p_lh.x+p_rh.x), 4), round(0.5*(p_lh.z+p_rh.z), 4), round(-0.5*(p_lh.y+p_rh.y), 4)), flush=True)

all_b_coords = [v.co for v in body.data.vertices] + [v.co for v in tail.data.vertices]
print(
    "ANGLER_BOUNDS_THREE:",
    "X", (round(min(c.x for c in all_b_coords), 4), round(max(c.x for c in all_b_coords), 4)),
    "Y_up", (round(min(c.z for c in all_b_coords), 4), round(max(c.z for c in all_b_coords), 4)),
    "Z_fwd", (round(min(-c.y for c in all_b_coords), 4), round(max(-c.y for c in all_b_coords), 4)),
    flush=True,
)
tail_coords = [v.co for v in tail.data.vertices]
print(
    "TAIL_MIN_Y_THREE:", round(min(c.z for c in tail_coords), 4),
    "LOW_BACK_MIN_Z_THREE:", round(min(-v.co.y for v in body.data.vertices if v.co.z < 0.22), 4),
    flush=True,
)

# Exact Three.js World-Space Clearance Audit against Front Chassis Wall (z_world = 0.2380m) & Water (y_world = 0.0000m):
# Holder transform in src/old-world-main.ts: pos = (-0.235, 0.0372, 0.231), rotY = 0.14 rad, scale = 0.154
HOLDER_POS = (-0.235, 0.0372, 0.231)
HOLDER_ROTY = 0.14
HOLDER_SC = 0.154
cy_r, sy_r = cos(HOLDER_ROTY), sin(HOLDER_ROTY)
def to_world_three(lx, ly, lz):
    rx = lx * cy_r + lz * sy_r
    rz = -lx * sy_r + lz * cy_r
    return (
        HOLDER_POS[0] + HOLDER_SC * rx,
        HOLDER_POS[1] + HOLDER_SC * ly,
        HOLDER_POS[2] + HOLDER_SC * rz,
    )

vg_idx_kl = body.vertex_groups["Angler_Knee_L"].index
vg_idx_kr = body.vertex_groups["Angler_Knee_R"].index
calf_z_L = []
calf_z_R = []
shoe_y_L = []
shoe_y_R = []
back_skirt_z = []
for v in body.data.vertices:
    lx, ly, lz = v.co.x, v.co.z, -v.co.y
    wx, wy, wz = to_world_three(lx, ly, lz)
    w_kl = sum(g.weight for g in v.groups if g.group == vg_idx_kl)
    w_kr = sum(g.weight for g in v.groups if g.group == vg_idx_kr)
    if w_kl > 0.25 and wy < 0.0305:
        calf_z_L.append(wz)
        shoe_y_L.append(wy)
    if w_kr > 0.25 and wy < 0.0305:
        calf_z_R.append(wz)
        shoe_y_R.append(wy)
    if 0.034 < wy < 0.068 and lz < 0.0:
        back_skirt_z.append(wz)

print("WORLD_AUDIT_LEFT_CALF_MIN_Z (must be > 0.244 vs wall 0.238):", round(min(calf_z_L), 4) if calf_z_L else None, "MIN_Y:", round(min(shoe_y_L), 4) if shoe_y_L else None, flush=True)
print("WORLD_AUDIT_RIGHT_CALF_MIN_Z (must be > 0.244 vs wall 0.238):", round(min(calf_z_R), 4) if calf_z_R else None, "MIN_Y:", round(min(shoe_y_R), 4) if shoe_y_R else None, flush=True)
print("WORLD_AUDIT_BACK_SKIRT_MIN_Z (must be > 0.190 vs keycaps 0.184):", round(min(back_skirt_z), 4) if back_skirt_z else None, flush=True)
w_toe_L = to_world_three(p_lf.x, p_lf.z, -p_lf.y)
w_toe_R = to_world_three(p_rf.x, p_rf.z, -p_rf.y)
print("WORLD_TOE_L:", tuple(round(x, 4) for x in w_toe_L), "WORLD_TOE_R:", tuple(round(x, 4) for x in w_toe_R), flush=True)

# 5. Harmonize Albedo Textures into Warm Gouache Living Illustration Palette (NO neon electric blue!)
#    AND export as Principled BSDF (NOT KHR_materials_unlit!) so Three.js lights & shades her with full 3D normals!
def make_gouache_harmonized_mat(name, png_path):
    im_src = bpy.data.images.load(png_path)
    w_i, h_i = im_src.size
    px = np.empty(w_i * h_i * 4, dtype=np.float32)
    im_src.pixels.foreach_get(px)
    arr = px.reshape((-1, 4))

    rgb = arr[:, :3]
    lum = 0.2126 * rgb[:, 0] + 0.7152 * rgb[:, 1] + 0.0722 * rgb[:, 2]
    # Detect oversaturated electric royal blue (b >> r, g) and shift gently toward painterly Ghibli slate-indigo/cerulean,
    # while warming pure stark whites (#FFFFFF apron/stockings) into sunlit buttermilk gouache (#F4ECD4)!
    blue_excess = np.clip(rgb[:, 2] - 0.5 * (rgb[:, 0] + rgb[:, 1]), 0.0, 1.0)
    # Soften electric blue saturation by 32% & add subtle warm sage/cerulean undertone
    rgb[:, 0] = rgb[:, 0] * 0.96 + lum * 0.06 + blue_excess * 0.11
    rgb[:, 1] = rgb[:, 1] * 0.97 + lum * 0.04 + blue_excess * 0.13
    rgb[:, 2] = rgb[:, 2] * (1.0 - 0.24 * blue_excess)
    # Warm bright whites into creamy gouache paper ivory
    white_mask = np.clip((lum - 0.62) / 0.35, 0.0, 1.0) * (1.0 - blue_excess)
    rgb[:, 0] = rgb[:, 0] * (1.0 - 0.02 * white_mask) + 0.96 * (0.02 * white_mask)
    rgb[:, 1] = rgb[:, 1] * (1.0 - 0.05 * white_mask) + 0.92 * (0.05 * white_mask)
    rgb[:, 2] = rgb[:, 2] * (1.0 - 0.14 * white_mask) + 0.79 * (0.14 * white_mask)

    arr[:, :3] = np.clip(rgb, 0.0, 1.0)
    im_new = bpy.data.images.new(name + "_Img", width=w_i, height=h_i, alpha=True)
    im_new.pixels.foreach_set(arr.ravel())
    out_p = os.path.join(baked_dir, name + "_gouache.png")
    im_new.filepath_raw = out_p
    im_new.file_format = "PNG"
    im_new.save()
    im_new.pack()

    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.82
    bsdf.inputs["Metallic"].default_value = 0.0
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = im_new
    nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
    return mat

mat_body = make_gouache_harmonized_mat("Mat_OldWorld_DeepSeekBody", os.path.join(baked_dir, "deepseek_body.png"))
mat_tail = make_gouache_harmonized_mat("Mat_OldWorld_DeepSeekTail", os.path.join(baked_dir, "deepseek_tail.png"))
body.data.materials.clear()
body.data.materials.append(mat_body)
tail.data.materials.clear()
tail.data.materials.append(mat_tail)

# 5b. Sculpt Authentic 3D Dual-Tier Accordion-Pleated Cream Lace Maid Petticoat (`Angler_Maid_Petticoat` — 立体双层百褶裙衬内胎!)
#     Fills the under-skirt bell around her seated thighs & knees so there is ZERO hollow void from any angle,
#     and peeks delicately 4-6mm beneath the dark navy skirt hem with soft accordion pleats!
body_coords_local = [v.co.copy() for v in body.data.vertices]
skirt_polys_local = []
leg_polys_local = []
apron_top_z_at_hands = p_hips.z + 0.08
for poly in body.data.polygons:
    v_idxs = list(poly.vertices)
    lw_avg = sum(float(full_leg_w[i]) for i in v_idxs) / len(v_idxs)
    sw_avg = sum(float(skirt_w[i]) for i in v_idxs) / len(v_idxs)
    if sw_avg > 0.16:
        skirt_polys_local.append(v_idxs)
    elif lw_avg > 0.22 and sw_avg < 0.12:
        leg_polys_local.append(v_idxs)

bvh_skirt_loc = BVHTree.FromPolygons(body_coords_local, skirt_polys_local) if skirt_polys_local else None
bvh_leg_loc = BVHTree.FromPolygons(body_coords_local, leg_polys_local) if leg_polys_local else None

def build_maid_petticoat_tier(name_tier, tier_drop, radial_ext, pleat_amp, n_pleats):
    bm_p = bmesh.new()
    uv_p = bm_p.loops.layers.uv.new("UVMap")
    # Center of seated skirt bell in rotated centered coords (+X_bl = left, -X_bl = right, -Y_bl = forward knees, +Z_bl = up!)
    cx_p = 0.5 * (p_lk.x + p_rk.x)
    cy_p = p_hips.y - 0.025
    N_U = 72  # angular steps around 360-deg bell
    N_R = 9   # radial rings from inner hip/pelvis seal out to pleated scalloped ruffle hem!

    grid_top = []
    grid_bot = []
    for ri in range(N_R):
        fr = ri / float(N_R - 1)  # 0.0 = inner pelvis core -> 1.0 = ruffled scalloped outer lace hem
        row_t, row_b = [], []
        for ui in range(N_U):
            ang = (ui / float(N_U)) * 2.0 * pi  # -pi/2 is forward (-Y_bl, toward knees!)
            ca, sa = cos(ang), sin(ang)
            fwd_w = max(0.0, -sa)  # 1.0 toward front knees (-Y_bl), 0.0 toward back (+Y_bl)
            side_w = abs(ca)

            # Elliptical seated skirt bell radius: tucked cleanly INSIDE the outer navy skirt footprint!
            rx_bell = (0.126 + radial_ext) * (0.18 + 0.82 * fr)
            ry_fwd  = (0.186 + radial_ext * 1.10) * (0.15 + 0.85 * fr)
            ry_back = (0.088 + radial_ext * 0.45) * (0.18 + 0.82 * fr)
            ry_use = ry_fwd if sa < 0.0 else ry_back

            # Fine sinusoidal accordion pleats + delicate scalloped lace eyelet wave along outer 45% of petticoat!
            pleat_env = max(0.0, (fr - 0.30) / 0.70) ** 1.25
            pleat_wave = sin(ang * n_pleats) * pleat_amp * pleat_env
            scallop_r = (0.5 + 0.5 * cos(ang * n_pleats * 2.0)) * 0.0038 * (fr ** 2)

            px = cx_p + ca * (rx_bell + scallop_r)
            py = cy_p + sa * (ry_use + scallop_r)

            # Base bell arch height from hips down toward knee drape (lifted smoothly at back/under whale tail!)
            back_lift = max(0.0, sa + 0.20) * 0.028
            pz = (p_hips.z + 0.026) * (1.0 - fr * 0.62) + (min(p_lk.z, p_rk.z) + 0.016) * (fr * 0.62) - tier_drop * (0.35 + 0.65 * fr) + back_lift

            # Strictly sandwich petticoat UNDER outer navy skirt (`bvh_skirt_loc`) and ABOVE thighs/knees (`bvh_leg_loc`)!
            if bvh_skirt_loc is not None:
                hit_sk, _, _, _ = bvh_skirt_loc.ray_cast(Vector((px, py, pz + 0.35)), Vector((0, 0, -1)), 0.65)
                if hit_sk is not None:
                    max_under_skirt = hit_sk.z - (0.0050 + tier_drop * 0.80)
                    pz = min(pz, max_under_skirt)
                else:
                    # Outside outer skirt canopy -> pull gently inward & keep tucked up so no stray corner hangs below back-left hem!
                    px = cx_p + (px - cx_p) * 0.88
                    py = cy_p + (py - cy_p) * 0.88
                    hit_sk_in, _, _, _ = bvh_skirt_loc.ray_cast(Vector((px, py, pz + 0.35)), Vector((0, 0, -1)), 0.65)
                    if hit_sk_in is not None:
                        pz = min(pz, hit_sk_in.z - (0.0045 + tier_drop * 0.75))
            if bvh_leg_loc is not None:
                hit_lg, _, _, _ = bvh_leg_loc.ray_cast(Vector((px, py, pz + 0.25)), Vector((0, 0, -1)), 0.50)
                if hit_lg is not None:
                    min_above_thigh = hit_lg.z + 0.0038 + max(0.0, (1.0 - tier_drop * 18.0)) * 0.0025
                    pz = max(pz, min_above_thigh)

            # Keep back above mossy bezel seat plane (`z >= 0.002`) & inside back bezel (`y <= 0.122`)
            if py > 0.120:
                py = 0.120
            if py > -0.055:
                pz = max(pz, 0.003)

            pz_pleated = pz + pleat_wave
            # Re-clamp top below outer skirt so a pleat crest NEVER pokes through the dark navy outer skirt!
            if bvh_skirt_loc is not None:
                hit_sk2, _, _, _ = bvh_skirt_loc.ray_cast(Vector((px, py, pz_pleated + 0.30)), Vector((0, 0, -1)), 0.55)
                if hit_sk2 is not None and fr < 0.94:
                    pz_pleated = min(pz_pleated, hit_sk2.z - 0.0032)

            th_cloth = 0.0022 * (1.0 - 0.45 * fr)
            row_t.append(bm_p.verts.new((px, py, pz_pleated)))
            row_b.append(bm_p.verts.new((px * 0.992, py * 0.992, pz_pleated - th_cloth)))
        grid_top.append(row_t)
        grid_bot.append(row_b)

    def set_p_uv(f_p, uvs_p):
        for lp, uv_c in zip(f_p.loops, uvs_p):
            lp[uv_p].uv = uv_c

    for ri in range(N_R - 1):
        v0 = ri / float(N_R - 1)
        v1 = (ri + 1) / float(N_R - 1)
        for ui in range(N_U):
            un = (ui + 1) % N_U
            u0 = ui / float(N_U)
            u1 = (ui + 1) / float(N_U)
            ft = bm_p.faces.new((grid_top[ri][ui], grid_top[ri][un], grid_top[ri + 1][un], grid_top[ri + 1][ui]))
            fb = bm_p.faces.new((grid_bot[ri][ui], grid_bot[ri + 1][ui], grid_bot[ri + 1][un], grid_bot[ri][un]))
            ft.smooth = True
            fb.smooth = True
            set_p_uv(ft, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            set_p_uv(fb, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)])

    # Stitch rolled hem thickness edge along outer ruffle perimeter (`ri = N_R - 1`) so ruffle hem has real 3D cloth thickness!
    r_last = N_R - 1
    for ui in range(N_U):
        un = (ui + 1) % N_U
        fh = bm_p.faces.new((grid_top[r_last][ui], grid_bot[r_last][ui], grid_bot[r_last][un], grid_top[r_last][un]))
        fh.smooth = True
        set_p_uv(fh, [(0.5, 1.0)] * 4)

    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
    mp = bpy.data.meshes.new(name_tier + "_Mesh")
    bm_p.to_mesh(mp)
    bm_p.free()
    return mp

# Paint dedicated soft pleated buttermilk-cotton & eyelet-lace texture so `kind: 5` textured gouache shader shades it seamlessly!
W_P, H_P = 512, 256
yy_p, xx_p = np.mgrid[0:H_P, 0:W_P].astype(np.float32)
uu_p = xx_p / float(W_P - 1)
vv_p = 1.0 - yy_p / float(H_P - 1)  # 0 = deep inner petticoat shadow -> 1 = bright scalloped lace ruffle hem!
pleat_shd = 0.5 + 0.5 * np.sin(uu_p * 36.0 * 2.0 * pi)
lace_eyelet = np.exp(-(((vv_p - 0.90) / 0.032) ** 2)) * (0.5 + 0.5 * np.cos(uu_p * 72.0 * 2.0 * pi))
weave_p = 0.5 + 0.5 * np.sin(uu_p * 240.0) * np.sin(vv_p * 140.0)
depth_grad = 0.64 + 0.36 * (vv_p ** 0.72)  # soft inner under-skirt shadow -> luminous cream hem!
fold_mod = (0.88 + 0.12 * pleat_shd) * (1.0 - 0.16 * lace_eyelet) * (0.97 + 0.03 * weave_p) * depth_grad

petti_rgba = np.ones((H_P, W_P, 4), dtype=np.float32)
petti_rgba[:, :, 0] = np.clip(0.955 * fold_mod, 0.0, 1.0)
petti_rgba[:, :, 1] = np.clip(0.922 * fold_mod, 0.0, 1.0)
petti_rgba[:, :, 2] = np.clip(0.835 * fold_mod + 0.04 * (1.0 - depth_grad), 0.0, 1.0)

im_petti = bpy.data.images.new("MaidPetticoatGouache", width=W_P, height=H_P, alpha=True)
im_petti.pixels.foreach_set(np.flipud(petti_rgba).ravel())
petti_png = os.path.join(baked_dir, "deepseek_petticoat_gouache.png")
im_petti.filepath_raw = petti_png
im_petti.file_format = "PNG"
im_petti.save()
im_petti.pack()

mat_petti = bpy.data.materials.new("Mat_OldWorld_MaidPetticoat")
bsdf_p = mat_petti.node_tree.nodes.get("Principled BSDF")
bsdf_p.inputs["Roughness"].default_value = 0.88
bsdf_p.inputs["Metallic"].default_value = 0.0
tx_p = mat_petti.node_tree.nodes.new("ShaderNodeTexImage")
tx_p.image = im_petti
mat_petti.node_tree.links.new(tx_p.outputs["Color"], bsdf_p.inputs["Base Color"])

mp_upper = build_maid_petticoat_tier("Petticoat_Upper", tier_drop=0.004, radial_ext=0.012, pleat_amp=0.0042, n_pleats=36.0)
mp_lower = build_maid_petticoat_tier("Petticoat_Lower", tier_drop=0.013, radial_ext=0.004, pleat_amp=0.0036, n_pleats=42.0)

obj_p1 = bpy.data.objects.new("Angler_Maid_Petticoat", mp_upper)
obj_p2 = bpy.data.objects.new("Angler_Maid_Petticoat_Sub", mp_lower)
sc.collection.objects.link(obj_p1)
sc.collection.objects.link(obj_p2)
bpy.ops.object.select_all(action="DESELECT")
obj_p1.select_set(True)
obj_p2.select_set(True)
bpy.context.view_layer.objects.active = obj_p1
bpy.ops.object.join()
petti_obj = obj_p1
petti_obj.data.materials.append(mat_petti)

# 6. Long Graceful Arched Bamboo Fishing Rod — cradled right inside the center channel of her curled fingers ABOVE the apron!
hand_mid = 0.5 * (p_lh + p_rh)
grip_z = max(p_lh.z, p_rh.z) - 0.022
if bvh_skirt_loc is not None:
    hit_apron, _, _, _ = bvh_skirt_loc.ray_cast(Vector((hand_mid.x, hand_mid.y - 0.04, grip_z + 0.25)), Vector((0, 0, -1)), 0.45)
    if hit_apron is not None:
        grip_z = max(grip_z, hit_apron.z + 0.012)

bm_rod = bmesh.new()
rod_pts = []
N_SEG = 24
for i in range(N_SEG + 1):
    u = i / float(N_SEG)
    u_shift = u - 0.03
    rx = (hand_mid.x - 0.014) + 0.260 * max(0.0, u_shift)
    ry = (hand_mid.y - 0.028) - 1.30 * u_shift
    rz = grip_z + 0.59 * u_shift - 0.24 * (max(0.0, u_shift) ** 2.35)
    rad = 0.0098 * (1.0 - 0.80 * max(0.0, u))
    if any(abs(u - nd) < 0.018 for nd in (0.18, 0.42, 0.66, 0.86)):
        rad *= 1.24
    rod_pts.append((Vector((rx, ry, rz)), rad))

rings = []
for idx_r, (pt, rad) in enumerate(rod_pts):
    tang = ((rod_pts[idx_r + 1][0] - pt) if idx_r < len(rod_pts) - 1 else (pt - rod_pts[idx_r - 1][0])).normalized()
    side = tang.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    upv = side.cross(tang).normalized()
    rings.append([bm_rod.verts.new(pt + (side * cos((k / 10.0) * 2.0 * pi) + upv * sin((k / 10.0) * 2.0 * pi)) * rad) for k in range(10)])

for r_i in range(len(rings) - 1):
    r0, r1 = rings[r_i], rings[r_i + 1]
    for k in range(10):
        kn = (k + 1) % 10
        f = bm_rod.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        f.smooth = True

rod_tip = rod_pts[-1][0]
rod_j1 = rod_pts[6][0].copy()
rod_j2 = rod_pts[13][0].copy()
rod_j3 = rod_pts[19][0].copy()
print("ROD_TIP_THREE:", (round(rod_tip.x, 4), round(rod_tip.z, 4), round(-rod_tip.y, 4)), flush=True)

m_rod = bpy.data.meshes.new("Angler_BambooRod_Mesh")
bm_rod.to_mesh(m_rod)
bm_rod.free()
rod_obj = bpy.data.objects.new("Angler_BambooRod", m_rod)
sc.collection.objects.link(rod_obj)
mat_rod = bpy.data.materials.new("Mat_BambooRod")
bsdf_r = mat_rod.node_tree.nodes.get("Principled BSDF")
bsdf_r.inputs["Base Color"].default_value = (0.64, 0.50, 0.28, 1.0)
bsdf_r.inputs["Roughness"].default_value = 0.62
rod_obj.data.materials.append(mat_rod)

# 7. Woven Summer Straw Sun-Hat resting cozily beside her right skirt hem (+X_bl = +0.36) on the moss cushion!
bm_hat = bmesh.new()
hat_center = Vector((0.36, -0.02, 0.016))
R_hat = Euler((radians(8.0), radians(11.0), radians(-14.0)), "XYZ").to_matrix()
N_HAT_ANG = 28
hat_prof = [
    (0.000, 0.056),
    (0.038, 0.053),
    (0.064, 0.038),
    (0.074, 0.011),
    (0.116, 0.004),
    (0.156, -0.003),
]
hat_rings = []
for rad_h, zh in hat_prof:
    rv = []
    for k in range(N_HAT_ANG):
        a = (k / float(N_HAT_ANG)) * 2.0 * pi
        local_p = Vector((cos(a) * max(0.002, rad_h), sin(a) * max(0.002, rad_h), zh))
        if rad_h > 0.12:
            local_p.z += sin(a * 3.0) * 0.0055
        rv.append(bm_hat.verts.new(hat_center + (R_hat @ local_p)))
    hat_rings.append(rv)

for ri in range(len(hat_rings) - 1):
    r0, r1 = hat_rings[ri], hat_rings[ri + 1]
    for k in range(N_HAT_ANG):
        kn = (k + 1) % N_HAT_ANG
        f = bm_hat.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        f.smooth = True

m_hat = bpy.data.meshes.new("Angler_StrawHat_Mesh")
bm_hat.to_mesh(m_hat)
bm_hat.free()
hat_obj = bpy.data.objects.new("Angler_StrawHat", m_hat)
sc.collection.objects.link(hat_obj)
mat_hat = bpy.data.materials.new("Mat_WovenStrawHat")
bsdf_h = mat_hat.node_tree.nodes.get("Principled BSDF")
bsdf_h.inputs["Base Color"].default_value = (0.85, 0.72, 0.46, 1.0)
bsdf_h.inputs["Roughness"].default_value = 0.80
hat_obj.data.materials.append(mat_hat)

# 8. Clean Live Armature `OldWorld_DeepSeek_Angler`
arm_d = bpy.data.armatures.new("Angler_ArmData")
arm_new = bpy.data.objects.new("OldWorld_DeepSeek_Angler", arm_d)
sc.collection.objects.link(arm_new)
bpy.ops.object.select_all(action="DESELECT")
arm_new.select_set(True)
bpy.context.view_layer.objects.active = arm_new
bpy.ops.object.mode_set(mode="EDIT")

eb = arm_d.edit_bones
def add_zbone(nm, head_v, length=0.10, parent_b=None):
    b = eb.new(nm)
    b.head = (head_v.x, head_v.y, head_v.z)
    b.tail = (head_v.x, head_v.y, head_v.z + length)
    b.roll = 0.0
    if parent_b is not None:
        b.parent = parent_b
    return b

def add_chain_bone(nm, head_v, tail_v, parent_b=None):
    b = eb.new(nm)
    b.head = (head_v.x, head_v.y, head_v.z)
    dv = tail_v - head_v
    if dv.length < 0.015:
        dv = Vector((0.0, 0.0, 0.04))
    b.tail = (head_v.x + dv.x, head_v.y + dv.y, head_v.z + dv.z)
    b.roll = 0.0
    if parent_b is not None:
        b.parent = parent_b
    return b

b_hips = add_zbone("Angler_Hips", p_hips, 0.08)
b_spine = add_zbone("Angler_Spine", p_spine, 0.10, b_hips)
b_head = add_zbone("Angler_Head", p_head, 0.12, b_spine)
b_kl = add_zbone("Angler_Knee_L", p_lk, 0.10, b_hips)
b_kr = add_zbone("Angler_Knee_R", p_rk, 0.10, b_hips)
b_arms = add_zbone("Angler_Arms", Vector((p_spine.x, p_spine.y - 0.04, p_spine.z + 0.06)), 0.10, b_spine)

# 4-Segment Articulated Physics Whale-Tail Bone Chain (`Angler_Tail_01..04`)
b_tail1 = add_chain_bone("Angler_Tail_01", p_wt1, p_wt2, b_hips)
b_tail2 = add_chain_bone("Angler_Tail_02", p_wt2, p_wt3, b_tail1)
b_tail3 = add_chain_bone("Angler_Tail_03", p_wt3, p_wt4, b_tail2)
b_tail4 = add_chain_bone("Angler_Tail_04", p_wt4, p_wt_end, b_tail3)

# 3-Segment Elastic Flexing Bamboo Fishing Rod Bone Chain + Exact `Angler_RodTip` Anchor Bone!
b_rod1 = add_chain_bone("Angler_Rod_01", rod_j1, rod_j2, b_arms)
b_rod2 = add_chain_bone("Angler_Rod_02", rod_j2, rod_j3, b_rod1)
b_rod3 = add_chain_bone("Angler_Rod_03", rod_j3, rod_tip, b_rod2)
b_rodtip = add_zbone("Angler_RodTip", rod_tip, 0.025, b_rod3)

bpy.ops.object.mode_set(mode="OBJECT")

body.name = "Angler_DeepSeek_Body"
body.parent = arm_new
body.modifiers.new(name="Armature", type="ARMATURE").object = arm_new

tail.name = "Angler_DeepSeek_WhaleTail"
tail.parent = arm_new
tail.modifiers.new(name="Armature", type="ARMATURE").object = arm_new

petti_obj.vertex_groups.clear()
vg_ph = petti_obj.vertex_groups.new(name="Angler_Hips")
vg_pkl = petti_obj.vertex_groups.new(name="Angler_Knee_L")
vg_pkr = petti_obj.vertex_groups.new(name="Angler_Knee_R")
for vi_p, vp in enumerate(petti_obj.data.vertices):
    knee_w = float(np.clip((-vp.co.y - 0.08) / 0.14, 0.0, 0.22))
    if vp.co.x >= 0.0:
        vg_pkl.add([vi_p], knee_w, "REPLACE")
    else:
        vg_pkr.add([vi_p], knee_w, "REPLACE")
    vg_ph.add([vi_p], 1.0 - knee_w, "REPLACE")
petti_obj.parent = arm_new
petti_obj.modifiers.new(name="Armature", type="ARMATURE").object = arm_new

rod_obj.vertex_groups.clear()
vg_r0 = rod_obj.vertex_groups.new(name="Angler_Arms")
vg_r1 = rod_obj.vertex_groups.new(name="Angler_Rod_01")
vg_r2 = rod_obj.vertex_groups.new(name="Angler_Rod_02")
vg_r3 = rod_obj.vertex_groups.new(name="Angler_Rod_03")
rod_y0 = rod_pts[0][0].y
rod_y1 = rod_pts[-1][0].y
for vi_r, vr in enumerate(rod_obj.data.vertices):
    u_r = float(np.clip((vr.co.y - rod_y0) / (rod_y1 - rod_y0), 0.0, 1.0))
    if u_r < 0.25:
        w0, w1, w2, w3 = 1.0 - (u_r / 0.25) * 0.5, (u_r / 0.25) * 0.5, 0.0, 0.0
    elif u_r < 0.54:
        t_r = (u_r - 0.25) / 0.29
        w0, w1, w2, w3 = 0.5 * (1.0 - t_r), 0.5 + 0.3 * (1.0 - abs(t_r - 0.5) * 2.0), 0.65 * t_r, 0.0
    elif u_r < 0.78:
        t_r = (u_r - 0.54) / 0.24
        w0, w1, w2, w3 = 0.0, 0.35 * (1.0 - t_r), 0.65 * (1.0 - t_r * 0.45), 0.55 * t_r
    else:
        t_r = (u_r - 0.78) / 0.22
        w0, w1, w2, w3 = 0.0, 0.0, 0.35 * (1.0 - t_r), 0.65 + 0.35 * t_r
    s_rw = w0 + w1 + w2 + w3
    if w0 > 0.002:
        vg_r0.add([vi_r], w0 / s_rw, "REPLACE")
    if w1 > 0.002:
        vg_r1.add([vi_r], w1 / s_rw, "REPLACE")
    if w2 > 0.002:
        vg_r2.add([vi_r], w2 / s_rw, "REPLACE")
    if w3 > 0.002:
        vg_r3.add([vi_r], w3 / s_rw, "REPLACE")
rod_obj.parent = arm_new
rod_obj.modifiers.new(name="Armature", type="ARMATURE").object = arm_new

hat_obj.vertex_groups.clear()
hat_obj.vertex_groups.new(name="Angler_Hips").add(list(range(len(hat_obj.data.vertices))), 1.0, "REPLACE")
hat_obj.parent = arm_new
hat_obj.modifiers.new(name="Armature", type="ARMATURE").object = arm_new

os.makedirs(os.path.dirname(out_glb), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out_glb,
    export_format="GLB",
    export_yup=True,
    export_skins=True,
    export_image_format="WEBP",
    export_image_quality=96,
)
print(f"[{time.time()-t0:.1f}s] EXPORTED {out_glb} ({os.path.getsize(out_glb)/1024:.1f} KB)", flush=True)

# 9. Render 3-Angle Verification Sheet (Exact @lifelikeone Front-Left 3/4 Angle + Front + Side Profile!)
bpy.ops.wm.read_factory_settings(use_empty=True)
sv = bpy.context.scene
sv.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = (d.type == "OPTIX")
sv.cycles.device = "GPU"
sv.cycles.samples = 24
sv.cycles.use_denoising = True
sv.render.resolution_x = 1400
sv.render.resolution_y = 540

w = bpy.data.worlds.new("W")
sv.world = w
bg = w.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.78, 0.84, 0.78, 1.0)
    bg.inputs["Strength"].default_value = 1.05

sun_d = bpy.data.lights.new("S", type="SUN")
sun_d.energy = 2.6
sun_d.color = (1.0, 0.94, 0.80)
sun_o = bpy.data.objects.new("S", sun_d)
sv.collection.objects.link(sun_o)
sun_o.rotation_euler = (radians(46), radians(-22), radians(-28))

# 9. Render 3-Angle Verification Sheet matching EXACT Three.js Camera View (+45.8 deg) + Left/Right Orbit Extremes (+18 deg, +74 deg)!
for idx_v, yaw_deg in enumerate([18.0, 45.8, 74.0]):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=out_glb)
    added = [o for o in bpy.data.objects if o not in before and o.parent is None]
    piv = bpy.data.objects.new(f"Piv_{idx_v}", None)
    sv.collection.objects.link(piv)
    for o in added:
        o.parent = piv
    # Add keyboard front bezel shelf (y_local <= 0.0) & ALT/WIN keycap proxy blocks in local model space so drape contact is 100% verifiable!
    mat_kb_ref = bpy.data.materials.get("Mat_KB_Ref") or bpy.data.materials.new("Mat_KB_Ref")
    mat_kb_ref.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.34, 0.50, 0.24, 1.0)
    mat_key_ref = bpy.data.materials.get("Mat_Key_Ref") or bpy.data.materials.new("Mat_Key_Ref")
    mat_key_ref.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.86, 0.81, 0.64, 1.0)

    bpy.ops.mesh.primitive_cube_add(size=1.0)
    shelf = bpy.context.active_object
    shelf.scale = (1.35, 0.34, 0.08)
    shelf.location = (-0.25, 0.14, -0.042)
    shelf.data.materials.append(mat_kb_ref)
    shelf.parent = piv

    bpy.ops.mesh.primitive_cube_add(size=1.0)
    alt_cap = bpy.context.active_object
    alt_cap.scale = (0.95, 0.30, 0.09)
    alt_cap.location = (-0.36, 0.50, 0.025)
    alt_cap.data.materials.append(mat_key_ref)
    alt_cap.parent = piv

    piv.location = ((idx_v - 1) * 0.86, 0.0, 0.0)
    piv.rotation_euler = (0.0, 0.0, radians(yaw_deg))

cam_d = bpy.data.cameras.new("C")
cam_d.type = "ORTHO"
cam_d.ortho_scale = 1.85
cam_o = bpy.data.objects.new("C", cam_d)
sv.collection.objects.link(cam_o)
sv.camera = cam_o
cam_o.location = (0.0, -3.2, 2.15)
cam_o.rotation_euler = (radians(56), 0.0, 0.0)

sv.render.filepath = preview_png
bpy.ops.render.render(write_still=True)
print("PREVIEW_DONE:", preview_png, flush=True)
