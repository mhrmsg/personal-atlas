import bpy
import bmesh
import os
import time
import numpy as np
from math import radians, sin, cos, pi, hypot
from mathutils import Vector, noise

t0 = time.time()
out_glb = r"D:\code\workspace\devWeb\personal-atlas\public\assets\wilderness\old_world_living_assets.glb"
preview_png = r"C:\Users\90815\.gemini\antigravity\brain\05ffadfa-20fb-4d90-a86a-15f078c4e693\scratch\old_world_assets_preview.png"
tex_path = r"C:\Users\90815\.gemini\antigravity\brain\05ffadfa-20fb-4d90-a86a-15f078c4e693\scratch\koi_gouache_atlas.png"

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ==============================================================================
# 1. Generate 1024x1024 Painterly Gouache RGBA Koi Atlas (3 Variants + Gossamer Veil-Fin Alpha!)
#    Band 2 (v in [0.667, 1.000]): Hero Kohaku (Warm Ivory + Bold Vermilion-Persimmon Saddle Patches)
#    Band 1 (v in [0.333, 0.667]): Taisho Sanke (Warm Ivory + Tangerine-Vermilion + Sumi Ink Spots)
#    Band 0 (v in [0.000, 0.333]): Hariwake / Yamabuki Ogon (Cream-Silver + Sunlit Golden-Ochre Patches)
# ==============================================================================
W, H = 1024, 1024
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
u = xx / float(W - 1)
v_full = 1.0 - yy / float(H - 1)

band_idx = np.where(v_full >= 2.0 / 3.0, 2, np.where(v_full >= 1.0 / 3.0, 1, 0))
v_loc = (v_full - band_idx * (1.0 / 3.0)) * 3.0
v_loc = np.clip(v_loc, 0.0, 1.0)
# v_loc = 0.5 is the dorsal centerline (top of back); 0.0 and 1.0 wrap down to the ventral belly!
dorsal_dist = np.abs(v_loc - 0.5) * 2.0

def fbm2(x, y, seed=0.0):
    n = (
        0.50 * np.sin(x * 7.1 + np.cos(y * 6.3 + seed) * 1.9 + seed)
        + 0.32 * np.cos(y * 13.9 - np.sin(x * 11.7 - seed) * 1.6)
        + 0.18 * np.sin((x + y) * 26.0 + seed * 3.3)
    )
    return 0.5 + 0.5 * n

rng = np.random.default_rng(20261221)
fine_grain = rng.normal(0.0, 1.0, (H, W)).astype(np.float32)

# Body occupies u in [0.0, 0.80] (0.0 = caudal peduncle tail base, 0.80 = snout tip!)
# Gossamer translucent veil fins occupy u in [0.815, 1.000] (0.815 = fleshy fin root -> 1.000 = feathery outer veil margin!)
body_u = np.clip(u / 0.80, 0.0, 1.0)

# Overlapping diamond-crescent Nishikigoi scale brushwork (strongest along dorsal & lateral flanks, fading on head u>0.78 & belly)
head_smooth = 1.0 - np.clip((body_u - 0.74) / 0.10, 0.0, 1.0)
scale_a = np.sin(body_u * 76.0 + v_loc * 30.0)
scale_b = np.sin(body_u * 76.0 - v_loc * 30.0)
scale_cell = np.clip(scale_a * scale_b, 0.0, 1.0)
scale_rim = np.clip(1.0 - np.abs(scale_a * scale_b - 0.28) * 4.5, 0.0, 1.0)
scales = (scale_cell * 0.65 + scale_rim * 0.35) * (1.0 - dorsal_dist * 0.68) * head_smooth

img = np.zeros((H, W, 4), dtype=np.float32)
# Warm luminous Shiroji (porcelain-milk gouache white) on dorsal back -> soft cool celadon-ivory belly
cream_top = np.array([0.975, 0.948, 0.872], dtype=np.float32)
cream_belly = np.array([0.845, 0.858, 0.805], dtype=np.float32)
for c in range(3):
    img[:, :, c] = cream_top[c] * (1.0 - dorsal_dist * 0.60) + cream_belly[c] * (dorsal_dist * 0.60)
    img[:, :, c] += scales * 0.032
img[:, :, 3] = 1.0

is_b2 = (band_idx == 2).astype(np.float32) * (u < 0.81).astype(np.float32)
is_b1 = (band_idx == 1).astype(np.float32) * (u < 0.81).astype(np.float32)
is_b0 = (band_idx == 0).astype(np.float32) * (u < 0.81).astype(np.float32)

# --- Band 2: Classic Hero Kohaku (bold warm tangerine-vermilion head/front saddle + clean porcelain-white mid band + tail-peduncle saddle, matching @lifelikeone!) ---
n_h = fbm2(body_u * 2.5, v_loc * 2.1, 1.7)
p_head = np.exp(-(((body_u - 0.83) / 0.165) ** 2 + ((v_loc - 0.50) / 0.36) ** 2))
p_shld = np.exp(-(((body_u - 0.60) / 0.175) ** 2 + ((v_loc - 0.49) / 0.35) ** 2))
p_ped  = np.exp(-(((body_u - 0.19) / 0.115) ** 2 + ((v_loc - 0.51) / 0.28) ** 2))
kohaku_f = np.maximum(np.maximum(p_head * 1.08, p_shld * 1.12), p_ped * 1.02) + (n_h - 0.5) * 0.24 + fine_grain * 0.022
# Crisp Kiwa (scalloped scale-aligned pigment edge!)
kohaku_m = np.clip((kohaku_f - 0.45) / 0.058, 0.0, 1.0) * is_b2

# --- Band 1: Taisho Sanke (vermilion-tangerine + crisp sumi ink dabs) ---
n_s = fbm2(body_u * 2.7, v_loc * 2.2, 4.3)
s_p1 = np.exp(-(((body_u - 0.74) / 0.165) ** 2 + ((v_loc - 0.47) / 0.32) ** 2))
s_p2 = np.exp(-(((body_u - 0.35) / 0.145) ** 2 + ((v_loc - 0.53) / 0.28) ** 2))
sanke_f = np.maximum(s_p1, s_p2) + (n_s - 0.5) * 0.24 + fine_grain * 0.025
sanke_m = np.clip((sanke_f - 0.45) / 0.068, 0.0, 1.0) * is_b1

sumi_1 = np.exp(-(((body_u - 0.58) / 0.044) ** 2 + ((v_loc - 0.42) / 0.088) ** 2))
sumi_2 = np.exp(-(((body_u - 0.25) / 0.038) ** 2 + ((v_loc - 0.57) / 0.080) ** 2))
sumi_3 = np.exp(-(((body_u - 0.80) / 0.030) ** 2 + ((v_loc - 0.58) / 0.065) ** 2))
sumi_m = np.clip((np.maximum(np.maximum(sumi_1, sumi_2), sumi_3) + (n_s - 0.5) * 0.16 - 0.54) / 0.065, 0.0, 1.0) * is_b1

# --- Band 0: Hariwake / Yamabuki Golden-Ochre Koi (warm sunlit amber-gold over platinum cream) ---
n_g = fbm2(body_u * 2.3, v_loc * 1.9, 8.1)
g_p1 = np.exp(-(((body_u - 0.78) / 0.18) ** 2 + ((v_loc - 0.50) / 0.36) ** 2))
g_p2 = np.exp(-(((body_u - 0.42) / 0.20) ** 2 + ((v_loc - 0.50) / 0.34) ** 2))
gold_f = np.maximum(g_p1, g_p2) + (n_g - 0.5) * 0.24 + fine_grain * 0.025
gold_m = np.clip((gold_f - 0.43) / 0.075, 0.0, 1.0) * is_b0

verm_core = np.array([0.945, 0.372, 0.118], dtype=np.float32)  # Rich Ghibli vermilion-persimmon
verm_kiwa = np.array([0.755, 0.205, 0.062], dtype=np.float32)  # Deep beni pigment pooling at patch border!
tang_core = np.array([0.948, 0.468, 0.165], dtype=np.float32)
gold_core = np.array([0.945, 0.695, 0.215], dtype=np.float32)
gold_kiwa = np.array([0.795, 0.515, 0.125], dtype=np.float32)
sumi_col  = np.array([0.145, 0.168, 0.152], dtype=np.float32)

kiwa_h = np.clip(kohaku_m * (1.0 - kohaku_m) * 4.0, 0.0, 1.0)
kiwa_g = np.clip(gold_m * (1.0 - gold_m) * 4.0, 0.0, 1.0)
for c in range(3):
    hc = verm_core[c] * (1.0 - kiwa_h * 0.48) + verm_kiwa[c] * (kiwa_h * 0.48) + scales * 0.062
    img[:, :, c] = img[:, :, c] * (1.0 - kohaku_m) + hc * kohaku_m

    sc_c = tang_core[c] * (1.0 - kiwa_h * 0.2) + scales * 0.055
    img[:, :, c] = img[:, :, c] * (1.0 - sanke_m) + sc_c * sanke_m
    img[:, :, c] = img[:, :, c] * (1.0 - sumi_m * 0.88) + sumi_col[c] * (sumi_m * 0.88)

    gc = gold_core[c] * (1.0 - kiwa_g * 0.42) + gold_kiwa[c] * (kiwa_g * 0.42) + scales * 0.058
    img[:, :, c] = img[:, :, c] * (1.0 - gold_m) + gc * gold_m

# Subtle gill-plate crescent crease (`鳃盖弧线` around body_u ~ 0.78) + glossy dark dorsolateral eyes (`body_u ~ 0.895`)
gill_arc = np.exp(-(((body_u - (0.775 - 0.025 * np.cos((v_loc - 0.5) * pi))) / 0.011) ** 2)) * np.clip(1.0 - np.abs(v_loc - 0.5) * 1.4, 0.0, 1.0) * (u < 0.81).astype(np.float32)
for c in range(3):
    img[:, :, c] *= (1.0 - gill_arc * 0.16)

eye_l = np.exp(-(((body_u - 0.895) / 0.023) ** 2 + ((v_loc - 0.335) / 0.048) ** 2))
eye_r = np.exp(-(((body_u - 0.895) / 0.023) ** 2 + ((v_loc - 0.665) / 0.048) ** 2))
eye_ring_l = np.exp(-(((body_u - 0.895) / 0.032) ** 2 + ((v_loc - 0.335) / 0.064) ** 2))
eye_ring_r = np.exp(-(((body_u - 0.895) / 0.032) ** 2 + ((v_loc - 0.665) / 0.064) ** 2))
eye_ring = np.clip((np.maximum(eye_ring_l, eye_ring_r) - 0.45) / 0.20, 0.0, 1.0) * (u < 0.81).astype(np.float32)
eye_pupil = np.clip((np.maximum(eye_l, eye_r) - 0.46) / 0.14, 0.0, 1.0) * (u < 0.81).astype(np.float32)
for c, ring_val in enumerate([0.92, 0.86, 0.72]):
    img[:, :, c] = img[:, :, c] * (1.0 - eye_ring * 0.65) + ring_val * (eye_ring * 0.65)
    img[:, :, c] = img[:, :, c] * (1.0 - eye_pupil) + 0.08 * eye_pupil

# --- Feathery Translucent Silk Veil-Fin Zone (`u >= 0.815`) with Crisp Gouache Fin-Ray Striations & Alpha Feathering! ---
fin_zone = u >= 0.815
fin_t = np.clip((u - 0.820) / 0.175, 0.0, 1.0)  # 0.0 at fleshy root -> 1.0 at wispy veil tip!
fin_rays = 0.5 + 0.5 * np.sin(v_loc * 96.0 + np.sin(fin_t * 4.5) * 0.32)
fin_fine = 0.5 + 0.5 * np.sin(v_loc * 210.0)
ray_ridge = np.clip(0.68 * (fin_rays ** 0.75) + 0.32 * fin_fine, 0.0, 1.0)

# Warm tangerine-persimmon pigment extending 48% into fleshy fin base, fading into luminous cream-ivory silk fin rays!
root_blush = np.exp(-((fin_t / 0.48) ** 1.75))
fin_r = (0.990 - 0.045 * (1.0 - ray_ridge)) * (1.0 - root_blush * 0.02)
fin_g = (0.968 - 0.080 * (1.0 - ray_ridge)) * (1.0 - root_blush * 0.44)
fin_b = (0.912 - 0.100 * (1.0 - ray_ridge)) * (1.0 - root_blush * 0.68)

# Crisp readable gouache fin-ray opacity: 0.96 at root -> 0.64..0.88 along bright rays & 0.38..0.54 web between rays, soft outer 11% scallop!
scallop_edge = 1.0 - 0.08 * (1.0 - fin_rays)
edge_fade = 1.0 - np.clip((fin_t - (0.88 * scallop_edge)) / 0.11, 0.0, 1.0)
fin_alpha = np.clip((0.97 - 0.36 * (fin_t ** 0.85) + 0.26 * ray_ridge * fin_t) * (0.30 + 0.70 * edge_fade), 0.30, 0.98)

img[:, :, 0] = np.where(fin_zone, fin_r, img[:, :, 0])
img[:, :, 1] = np.where(fin_zone, fin_g, img[:, :, 1])
img[:, :, 2] = np.where(fin_zone, fin_b, img[:, :, 2])
img[:, :, 3] = np.where(fin_zone, fin_alpha, 1.0)

for c in range(3):
    img[:, :, c] = np.clip(img[:, :, c] + fine_grain * 0.014, 0.0, 1.0)

bl_img = bpy.data.images.new("KoiGouacheAtlas", width=W, height=H, alpha=True)
bl_img.pixels.foreach_set(np.flipud(img).ravel())
bl_img.filepath_raw = tex_path
bl_img.file_format = "PNG"
bl_img.save()
bl_img.pack()

def make_koi_mat():
    mat = bpy.data.materials.new("Mat_OldWorld_Koi")
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    elif hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.38
    bsdf.inputs["Metallic"].default_value = 0.0
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = bl_img
    nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tx.outputs["Alpha"], bsdf.inputs["Alpha"])
    return mat

koi_mat = make_koi_mat()

# ==============================================================================
# 2. Sculpt High-Detail Organic 3D Nishikigoi (`Koi_Kohaku`, `Koi_Sanke`, `Koi_Yamabuki`)
#    Note Blender coords before glTF Y-up export:
#      +X_bl -> +X_three (Right)
#      -Y_bl -> +Z_three (Forward Snout! So Snout is at Y_bl = -0.074, Caudal Veil-Tail Tip is at Y_bl = +0.106!)
#      +Z_bl -> +Y_three (Up Dorsal!)
#    Encodes biomechanical vertex color `KoiRig` (`Col`):
#      R = spineFrac (0.0 at snout tip -> 1.0 at tail tip, continuous across body & fins!)
#      G = finKind   (0.0 = body/barbels, 0.35 = dorsal veil ridge, 0.70 = pectoral/pelvic sculling oars, 1.0 = caudal veil-tail)
#      B = finDist   (0.0 at fin root socket on body -> 1.0 at outer gossamer margin)
# ==============================================================================
def build_sculpted_koi(name, band_id):
    v_offset = band_id / 3.0
    v_span = 1.0 / 3.0
    bm = bmesh.new()
    # CRITICAL: Remove any default Blender 5.x loop/vert color layers so `Col` exports strictly as `COLOR_0`!
    for existing_lay in list(bm.loops.layers.color.values()):
        bm.loops.layers.color.remove(existing_lay)
    for existing_vlay in list(bm.verts.layers.color.values()):
        bm.verts.layers.color.remove(existing_vlay)

    # Streamlined, supple Japanese Nishikigoi torpedo profile (~4.3:1 body ratio matching @lifelikeone!):
    # Snout at y_bl = -0.082 -> caudal wrist at y_bl = +0.066 (0.148m sleek body) -> forked veil-tail tip at y_bl = +0.120 (total 0.202m!)
    # (u_tex_frac, y_bl, half_width_x, dorsal_height_z_up, ventral_depth_z_down, spine_z_camber)
    sections = [
        (0.00,  0.066, 0.0020, 0.0038, 0.0033,  0.0000),  # Slender muscular caudal peduncle wrist
        (0.08,  0.055, 0.0034, 0.0048, 0.0041,  0.0002),
        (0.18,  0.041, 0.0056, 0.0068, 0.0056,  0.0005),
        (0.30,  0.023, 0.0088, 0.0094, 0.0076,  0.0010),
        (0.43,  0.004, 0.0122, 0.0120, 0.0094,  0.0015),
        (0.56, -0.016, 0.0146, 0.0138, 0.0106,  0.0019),  # Smooth mid-shoulder
        (0.67, -0.032, 0.0156, 0.0144, 0.0108,  0.0018),  # Peak Nishikigoi shoulder behind gills (sleek, never bloated!)
        (0.77, -0.047, 0.0142, 0.0128, 0.0095,  0.0012),  # Operculum (gill cheek) swell
        (0.87, -0.061, 0.0110, 0.0098, 0.0073,  0.0003),  # Pre-orbital head
        (0.95, -0.072, 0.0072, 0.0064, 0.0047, -0.0005),  # Upper lip / snout taper
        (0.99, -0.079, 0.0038, 0.0033, 0.0026, -0.0011),  # Rounded mouth tip
    ]
    N_RING = 20
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rig_uv_layer = bm.loops.layers.uv.new("KoiRigUV")

    vert_rig_meta = {}  # BMVert -> (finKind, finDist)

    rings, ring_ts = [], []
    for t_s, yb, rx, rzu, rzd, zc in sections:
        rv = []
        is_eye_ring = abs(t_s - 0.87) < 0.02
        is_gill_ring = abs(t_s - 0.77) < 0.02
        for k in range(N_RING):
            ang = (k / float(N_RING)) * 2.0 * pi  # 0 = top dorsal (+Z), pi/2 = +X right flank, pi = ventral (-Z), 3pi/2 = -X left flank
            ca, sa = cos(ang), sin(ang)
            zz = zc + (rzu * ca if ca >= 0 else rzd * ca)
            flank_swell = 1.0 + 0.08 * max(0.0, ca)
            if is_gill_ring:
                flank_swell += 0.040 * (abs(sa) ** 2)
            xx_p = sa * rx * flank_swell
            if is_eye_ring and 0.35 < ca < 0.82 and abs(sa) > 0.55:
                xx_p += (0.0011 if sa > 0 else -0.0011)
                zz += 0.0006
            vt = bm.verts.new((xx_p, yb, zz))
            vert_rig_meta[vt] = (0.0, 0.0)
            rv.append(vt)
        rings.append(rv)
        ring_ts.append(t_s)

    v_tail_cap = bm.verts.new((0.0, 0.068, 0.0))
    v_snout_cap = bm.verts.new((0.0, -0.0820, -0.0013))
    vert_rig_meta[v_tail_cap] = (0.0, 0.0)
    vert_rig_meta[v_snout_cap] = (0.0, 0.0)

    def set_face_uv(face, uvs_list):
        for loop, uv_co in zip(face.loops, uvs_list):
            loop[uv_layer].uv = uv_co

    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        u0, u1 = ring_ts[ri] * 0.80, ring_ts[ri + 1] * 0.80
        for k in range(N_RING):
            kn = (k + 1) % N_RING
            def v_of(kk):
                raw = 0.5 + (kk / float(N_RING))
                if raw > 1.0:
                    raw -= 1.0
                return v_offset + (raw * 0.94 + 0.03) * v_span
            vk0, vkn = v_of(k), v_of(kn)
            half_k = N_RING // 2
            if k == half_k - 1:
                vkn = v_offset + 0.97 * v_span
            elif k == half_k:
                vk0 = v_offset + 0.03 * v_span
            f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
            f.smooth = True
            set_face_uv(f, [(u0, vk0), (u0, vkn), (u1, vkn), (u1, vk0)])

    for k in range(N_RING):
        kn = (k + 1) % N_RING
        ft = bm.faces.new((v_tail_cap, rings[0][kn], rings[0][k]))
        ft.smooth = True
        set_face_uv(ft, [(0.01, v_offset + 0.5 * v_span)] * 3)
        fs = bm.faces.new((rings[-1][k], rings[-1][kn], v_snout_cap))
        fs.smooth = True
        set_face_uv(fs, [(0.79, v_offset + 0.5 * v_span), (0.79, v_offset + 0.5 * v_span), (0.80, v_offset + 0.5 * v_span)])

    # Delicate Nishikigoi Upper Lip Barbels (`鲤鱼须`) curving gracefully out from corners of mouth!
    for sgn in (-1.0, 1.0):
        b0 = bm.verts.new((sgn * 0.0038, -0.0775, -0.0018))
        b1 = bm.verts.new((sgn * 0.0050, -0.0762, -0.0023))
        b2 = bm.verts.new((sgn * 0.0090, -0.0738, -0.0033))
        bt = bm.verts.new((sgn * 0.0118, -0.0702, -0.0040))
        for bv in (b0, b1, b2, bt):
            vert_rig_meta[bv] = (0.0, 0.0)
        for fa in ((b0, b1, b2), (b1, bt, b2)):
            fb_m = bm.faces.new(fa)
            fb_m.smooth = True
            set_face_uv(fb_m, [(0.76, v_offset + 0.5 * v_span)] * 3)

    # Recalculate outward normals strictly on the closed koi body & barbels BEFORE adding our explicitly-oriented 2-sided fin sheets!
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    def add_sculpted_fin(grid_pts, fin_kind, thickness=0.00036, prefer_normal=Vector((0, 0, 1))):
        rows, cols = len(grid_pts), len(grid_pts[0])
        # Compute true local sheet normal at center so thickness & outward winding are 100% exact for horizontal AND vertical fins!
        du = grid_pts[0][min(cols - 1, 1)] - grid_pts[0][0]
        dv = grid_pts[min(rows - 1, 1)][0] - grid_pts[0][0]
        sheet_n = du.cross(dv)
        if sheet_n.length < 1e-8:
            sheet_n = prefer_normal.copy()
        else:
            sheet_n.normalize()
        flip_winding = False
        if sheet_n.dot(prefer_normal) < 0.0:
            sheet_n = -sheet_n
            flip_winding = True

        top_v, bot_v = [], []
        for r, row in enumerate(grid_pts):
            fr = r / float(max(1, rows - 1))
            th = thickness * (1.0 - 0.68 * fr)
            t_row, b_row = [], []
            for p in row:
                vt_a = bm.verts.new(p + sheet_n * th)
                vt_b = bm.verts.new(p - sheet_n * th)
                vert_rig_meta[vt_a] = (fin_kind, fr)
                vert_rig_meta[vt_b] = (fin_kind, fr)
                t_row.append(vt_a)
                b_row.append(vt_b)
            top_v.append(t_row)
            bot_v.append(b_row)

        for r in range(rows - 1):
            u_a = 0.822 + (r / float(rows - 1)) * 0.172
            u_b = 0.822 + ((r + 1) / float(rows - 1)) * 0.172
            for c in range(cols - 1):
                va = v_offset + ((c / float(cols - 1)) * 0.88 + 0.06) * v_span
                vb = v_offset + (((c + 1) / float(cols - 1)) * 0.88 + 0.06) * v_span
                if not flip_winding:
                    ft = bm.faces.new((top_v[r][c], top_v[r][c + 1], top_v[r + 1][c + 1], top_v[r + 1][c]))
                    set_face_uv(ft, [(u_a, va), (u_a, vb), (u_b, vb), (u_b, va)])
                    fb = bm.faces.new((bot_v[r][c], bot_v[r + 1][c], bot_v[r + 1][c + 1], bot_v[r][c + 1]))
                    set_face_uv(fb, [(u_a, va), (u_b, va), (u_b, vb), (u_a, vb)])
                else:
                    ft = bm.faces.new((top_v[r][c], top_v[r + 1][c], top_v[r + 1][c + 1], top_v[r][c + 1]))
                    set_face_uv(ft, [(u_a, va), (u_b, va), (u_b, vb), (u_a, vb)])
                    fb = bm.faces.new((bot_v[r][c], bot_v[r][c + 1], bot_v[r + 1][c + 1], bot_v[r + 1][c]))
                    set_face_uv(fb, [(u_a, va), (u_a, vb), (u_b, vb), (u_b, va)])
                ft.smooth = True
                fb.smooth = True

    # A) Long, Deeply-Forked Flowing Butterfly Caudal Veil-Tail (`燕尾长纱鳍`, finKind = 1.0)
    caudal_grid = []
    for r in range(7):
        fr = r / 6.0
        row_p = []
        for c in range(9):
            fc = (c / 8.0) * 2.0 - 1.0  # -1 = left lobe, 0 = deep central V-notch, +1 = right lobe
            fork_profile = 0.48 + 0.56 * (abs(fc) ** 1.28) - 0.10 * (abs(fc) ** 4.0)
            lobe_len = 0.060 * fork_profile
            spread_x = fc * (0.0028 + (fr ** 0.80) * 0.038)
            py = 0.061 + fr * lobe_len
            pz = (0.0010 + fr * 0.0072) * (0.60 + 0.40 * abs(fc)) - (fr ** 2) * 0.0024 * (1.0 - abs(fc))
            row_p.append(Vector((spread_x, py, pz)))
        caudal_grid.append(row_p)
    add_sculpted_fin(caudal_grid, 1.0, thickness=0.00032)

    # B) Iconic Wide Rounded Fan-Shaped Pectoral Sculling Oar-Fins (`宽圆扇形胸鳍`, finKind = 0.70)
    #    Generous Ghibli watercolor fan silhouette unmistakably visible from the 38.5 deg overhead camera!
    for sgn in (-1.0, 1.0):
        pec_grid = []
        for r in range(5):
            fr = r / 4.0
            row_p = []
            for c in range(8):
                fc = c / 7.0  # 0 = curved leading fin ray, 1 = rounded trailing inner lobe
                fan_shape = sin(fc * 0.84 * pi + 0.18)
                px = sgn * (0.0110 + (fr ** 0.76) * (0.010 + 0.033 * fan_shape))
                py = -0.040 + fc * 0.022 + fr * (0.002 + fc * 0.020)
                pz = -0.0032 - fr * 0.0010 + sin(fc * pi) * 0.0016 * fr
                row_p.append(Vector((px, py, pz)))
            pec_grid.append(row_p)
        add_sculpted_fin(pec_grid, 0.70, thickness=0.00030)

    # C) Rounded Ventral / Pelvic Fins (`腹鳍`, finKind = 0.70)
    for sgn in (-1.0, 1.0):
        pel_grid = []
        for r in range(4):
            fr = r / 3.0
            row_p = []
            for c in range(5):
                fc = c / 4.0
                px = sgn * (0.0078 + (fr ** 0.82) * 0.020 * (0.48 + 0.52 * sin(fc * pi)))
                py = 0.003 + fc * 0.014 + fr * 0.010
                pz = -0.0050 - fr * 0.0012
                row_p.append(Vector((px, py, pz)))
            pel_grid.append(row_p)
        add_sculpted_fin(pel_grid, 0.70, thickness=0.00026)

    # D) Flowing Ribbon Dorsal Ridge Fin (`长背鳍`, finKind = 0.35)
    dors_grid = []
    for r in range(4):
        fr = r / 3.0
        row_p = []
        for c in range(8):
            fc = c / 7.0
            height_env = 1.02 - 0.36 * fc + 0.14 * sin(fc * pi)
            px = 0.0
            py = -0.018 + fc * 0.052 + fr * (0.005 + fc * 0.006)
            pz = 0.0108 * (1.0 - 0.34 * fc) + fr * 0.0088 * height_env
            row_p.append(Vector((px, py, pz)))
        dors_grid.append(row_p)
    add_sculpted_fin(dors_grid, 0.35, thickness=0.00032, prefer_normal=Vector((1, 0, 0)))

    # Bake exact 32-bit linear biomechanical `(finKind, finDist)` into `KoiRigUV` (`TEXCOORD_1` -> Three.js `uv1`)!
    # Note: glTF flips V (`v_gltf = 1.0 - v_blender`), so store `1.0 - fd` in Blender V to read exact `fd` in Three.js!
    for f in bm.faces:
        for loop in f.loops:
            vt = loop.vert
            fk, fd = vert_rig_meta.get(vt, (0.0, 0.0))
            loop[rig_uv_layer].uv = (fk, 1.0 - fd)

    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    sc.collection.objects.link(obj)
    obj.data.materials.append(koi_mat)

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    if hasattr(sub, "boundary_smooth"):
        sub.boundary_smooth = "PRESERVE_CORNERS"
    bpy.ops.object.modifier_apply(modifier=sub.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj

koi_hero = build_sculpted_koi("Koi_Kohaku", 2)
koi_sub  = build_sculpted_koi("Koi_Sanke", 1)
koi_gold = build_sculpted_koi("Koi_Yamabuki", 0)

# ==============================================================================
# 3. Sculpt Vintage Tactile Mechanical Switch (`Switch_Housing` + `Switch_Stem`)
# ==============================================================================
def build_vintage_switch():
    bm_h = bmesh.new()
    bmesh.ops.create_cube(bm_h, size=1.0)
    for v in bm_h.verts:
        x_s = 0.0168 if v.co.z < 0 else 0.0142
        y_s = 0.0168 if v.co.z < 0 else 0.0142
        z_v = 0.000 if v.co.z < 0 else 0.0135
        v.co = Vector((np.sign(v.co.x) * x_s, np.sign(v.co.y) * y_s, z_v))
    bmesh.ops.bevel(bm_h, geom=list(bm_h.edges), offset=0.0015, segments=2, affect="EDGES")

    for cx_c, cy_c, sx_c, sy_c in [
        (0.0,  0.0085, 0.0192, 0.0023),
        (0.0, -0.0085, 0.0192, 0.0023),
        ( 0.0085, 0.0, 0.0023, 0.0146),
        (-0.0085, 0.0, 0.0023, 0.0146),
    ]:
        ret = bmesh.ops.create_cube(bm_h, size=1.0)
        for v in ret["verts"]:
            v.co = Vector((cx_c + v.co.x * sx_c, cy_c + v.co.y * sy_c, 0.0150 + v.co.z * 0.0034))

    bmesh.ops.recalc_face_normals(bm_h, faces=bm_h.faces)
    mh = bpy.data.meshes.new("Switch_Housing_Mesh")
    bm_h.to_mesh(mh)
    bm_h.free()
    for p in mh.polygons:
        p.use_smooth = True
    oh = bpy.data.objects.new("Switch_Housing_Proto", mh)
    sc.collection.objects.link(oh)
    mat_sh = bpy.data.materials.new("Mat_VintageSwitchHousing")
    mat_sh.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.85, 0.80, 0.65, 1.0)
    oh.data.materials.append(mat_sh)

    bm_s = bmesh.new()
    for sx_b, sy_b in [(0.0110, 0.0033), (0.0033, 0.0110)]:
        ret = bmesh.ops.create_cube(bm_s, size=1.0)
        for v in ret["verts"]:
            v.co = Vector((v.co.x * sx_b, v.co.y * sy_b, 0.0175 + v.co.z * 0.0092))
    bmesh.ops.bevel(bm_s, geom=list(bm_s.edges), offset=0.00045, segments=1, affect="EDGES")
    bmesh.ops.recalc_face_normals(bm_s, faces=bm_s.faces)
    ms = bpy.data.meshes.new("Switch_Stem_Mesh")
    bm_s.to_mesh(ms)
    bm_s.free()
    for p in ms.polygons:
        p.use_smooth = True
    os_obj = bpy.data.objects.new("Switch_Stem_Proto", ms)
    sc.collection.objects.link(os_obj)
    mat_ss = bpy.data.materials.new("Mat_VintageSwitchStem")
    mat_ss.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.72, 0.65, 0.46, 1.0)
    os_obj.data.materials.append(mat_ss)
    return oh, os_obj

sw_h, sw_s = build_vintage_switch()

# ==============================================================================
# 4. Exact 82-Key Layout Table & 3D SDF Collision-Free Moss Sculptor!
# ==============================================================================
U = 0.060
START_X = -0.450
ROW_Z = [-0.1608, -0.090, -0.030, 0.030, 0.090, 0.150]
LAYOUT_SPEC = [
    [(1,0.25,False),(1,0,False),(1,0,False),(1,0,False),(1,0.25,False),(1,0,False),(1,0,False),(1,0,False),(1,0.25,False),(1,0,False),(1,0,False),(1,0,False),(1,0.25,False),(1,0,False),(1,0,False)],
    [(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(2.0,0,False),(1,0,False)],
    [(1.5,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1.5,0,False),(1,0,False)],
    [(1.75,0,False),(1,0,False),(1,0,False),(1,0,True),(1,0,False),(1,0,True),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(2.25,0,False),(1,0,False)],
    [(2.25,0,False),(1,0,False),(1,0,False),(1,0,True),(1,0,True),(1,0,False),(1,0,True),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1.75,0,False),(1,0,False),(1,0,False)],
    [(1.25,0,False),(1.25,0,False),(1.25,0,False),(6.25,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False),(1,0,False)],
]

intact_key_boxes = []
missing_switches = []
for r_idx, row in enumerate(LAYOUT_SPEC):
    cur_u = 0.0
    cz = ROW_Z[r_idx]
    for uw, gap, is_miss in row:
        cx = START_X + (cur_u + uw * 0.5) * U
        hw = (uw * U - 0.0044) * 0.5 + 0.0014
        hd = (U - 0.0044) * 0.5 + 0.0014
        if is_miss:
            missing_switches.append((cx, cz))
        else:
            intact_key_boxes.append((cx, cz, hw, hd))
        cur_u += uw + gap

def center_hits_keepout(x3, z3, margin=0.004):
    for cx, cz, hw, hd in intact_key_boxes:
        if abs(x3 - cx) < (hw + margin) and abs(z3 - cz) < (hd + margin):
            return True
    for sx, sz in missing_switches:
        if abs(x3 - sx) < (0.0195 + margin * 0.5) and abs(z3 - sz) < (0.0195 + margin * 0.5):
            return True
    return False

bm_moss = bmesh.new()

def add_moss_pillow(x3, y3, z3, rx, ry_up, rz, seed_val, subdiv=2):
    ret = bmesh.ops.create_icosphere(bm_moss, subdivisions=subdiv, radius=1.0)
    xb, yb, zb = x3, -z3, y3
    for v in ret["verts"]:
        p = v.co.copy()
        if p.z < 0.0:
            p.z *= 0.36
        n1 = noise.noise(Vector((p.x * 2.3 + seed_val, p.y * 2.3 - seed_val, p.z * 2.3 + seed_val * 0.7)))
        n2 = noise.noise(Vector((p.x * 5.6 - seed_val * 1.3, p.y * 5.6, p.z * 5.6 + seed_val * 2.1)))
        disp = 1.0 + 0.24 * n1 + 0.12 * n2
        v.co = Vector((
            xb + p.x * rx * disp,
            yb + p.y * rz * disp,
            zb + p.z * ry_up * disp,
        ))

def add_moss_sprig(x3, y3, z3, h_sprig, tilt_x, tilt_z):
    xb, yb, zb = x3, -z3, y3
    r_b = h_sprig * 0.26
    v0 = bm_moss.verts.new((xb - r_b, yb - r_b * 0.6, zb - 0.001))
    v1 = bm_moss.verts.new((xb + r_b, yb - r_b * 0.6, zb - 0.001))
    v2 = bm_moss.verts.new((xb, yb + r_b, zb - 0.001))
    vt = bm_moss.verts.new((xb + tilt_x, yb - tilt_z, zb + h_sprig))
    for fa in ((v0, v1, vt), (v1, v2, vt), (v2, v0, vt)):
        f = bm_moss.faces.new(fa)
        f.smooth = True

rng_m = np.random.default_rng(7749)

for i in range(52):
    t = i / 51.0
    x3 = -0.472 + t * 0.405 + float(rng_m.uniform(-0.007, 0.007))
    z3 = float(rng_m.uniform(0.194, 0.231))
    rx = float(rng_m.uniform(0.013, 0.021))
    rz = float(rng_m.uniform(0.012, 0.018))
    ry = float(rng_m.uniform(0.007, 0.012))
    add_moss_pillow(x3, 0.0290, z3, rx, ry, rz, i * 1.73, subdiv=2)

for i in range(115):
    x3 = float(rng_m.uniform(-0.475, -0.062))
    z3 = float(rng_m.uniform(0.190, 0.234))
    r_s = float(rng_m.uniform(0.0050, 0.0092))
    add_moss_pillow(x3, 0.033, z3, r_s * 1.15, r_s * 0.85, r_s * 1.1, 200 + i * 2.1, subdiv=2)

for i in range(280):
    x3 = float(rng_m.uniform(-0.475, -0.065))
    z3 = float(rng_m.uniform(0.189, 0.234))
    if hypot(x3 - (-0.235), z3 - 0.228) < 0.058:
        continue
    if hypot(x3 - (-0.128), z3 - 0.212) < 0.042:
        continue
    hs = float(rng_m.uniform(0.0040, 0.0082))
    add_moss_sprig(x3, 0.033, z3, hs, float(rng_m.uniform(-0.002, 0.002)), float(rng_m.uniform(-0.002, 0.002)))

for x3, y3, z3, sc_m in [
    (-0.480, 0.022, 0.235, 0.012),
    (-0.486, 0.018, 0.205, 0.011),
    (-0.486, 0.024, 0.162, 0.011),
    (-0.486, 0.022, 0.095, 0.010),
    (-0.435, 0.019, 0.237, 0.011),
    (-0.355, 0.016, 0.237, 0.010),
    (-0.305, 0.020, 0.237, 0.011),
    (-0.145, 0.019, 0.237, 0.010),
    ( 0.045, 0.027, 0.218, 0.011),
    ( 0.072, 0.025, 0.228, 0.009),
    ( 0.215, 0.028, 0.214, 0.013),
    ( 0.238, 0.026, 0.226, 0.011),
    ( 0.258, 0.020, 0.236, 0.009),
    ( 0.395, 0.027, 0.216, 0.011),
    ( 0.418, 0.022, 0.234, 0.009),
    ( 0.518, 0.028, 0.215, 0.013),
    ( 0.538, 0.023, 0.228, 0.011),
    ( 0.545, 0.019, 0.175, 0.010),
    ( 0.545, 0.024, 0.112, 0.011),
    ( 0.536, 0.027, -0.015, 0.010),
]:
    add_moss_pillow(x3, y3, z3, sc_m * 1.18, sc_m * 0.86, sc_m * 0.92, x3 * 90.0 + z3 * 45.0, subdiv=2)

# Organic Crevice & Gutter Moss creeping outward from missing-keycap wells into neighboring key valleys (@lifelikeone signature!)
for i in range(95):
    gx = float(rng_m.uniform(-0.315, 0.155))
    gz = float(rng_m.uniform(-0.065, 0.135))
    if not center_hits_keepout(gx, gz, -0.0035):
        rs = float(rng_m.uniform(0.0046, 0.0082))
        add_moss_pillow(gx, 0.0132, gz, rs * 1.12, rs * 0.88, rs * 1.12, 900 + i * 1.9, subdiv=1)
        if i % 2 == 0:
            add_moss_sprig(gx, 0.0155, gz, float(rng_m.uniform(0.0032, 0.0062)), float(rng_m.uniform(-0.0015, 0.0015)), float(rng_m.uniform(-0.0015, 0.0015)))

# Left & Right inner switch-well gutter moss cushions (around CAPS/SHIFT/CTRL left trench & right nav trench)
for i in range(28):
    lx = -0.452 + float(rng_m.uniform(-0.006, 0.008))
    lz = float(rng_m.uniform(-0.055, 0.185))
    rs = float(rng_m.uniform(0.0048, 0.0078))
    add_moss_pillow(lx, 0.0145, lz, rs, rs * 0.9, rs * 1.2, 1200 + i * 2.3, subdiv=1)

w_seed = 500
for wx, wz in missing_switches:
    for k in range(22):
        w_seed += 1
        ang = (k / 22.0) * 2.0 * pi + float(rng_m.uniform(-0.18, 0.18))
        rad = float(rng_m.uniform(0.0205, 0.0295))
        mx = wx + cos(ang) * rad
        mz = wz + sin(ang) * rad
        my = 0.0125 + float(rng_m.uniform(0.0, 0.0052))
        rs = float(rng_m.uniform(0.0060, 0.0098))
        add_moss_pillow(mx, my, mz, rs * 1.08, rs * 0.88, rs * 1.08, w_seed * 1.3, subdiv=2)
        if k % 2 == 0 and not center_hits_keepout(mx, mz, 0.0015):
            add_moss_sprig(mx, my + rs * 0.5, mz, float(rng_m.uniform(0.0038, 0.0070)), 0.0, 0.0)

# Match updated angler seat (-0.235, 0.0382, 0.231, yaw = 0.14)
ANGLER_X, ANGLER_Z = -0.235, 0.228
ANGLER_YAW = 0.14
COS_A, SIN_A = cos(-ANGLER_YAW), sin(-ANGLER_YAW)
HAT_X, HAT_Z = -0.128, 0.212

for v in bm_moss.verts:
    x3 = v.co.x
    z3 = -v.co.y
    y3 = v.co.z

    if y3 > 0.0112:
        for cx, cz, hw, hd in intact_key_boxes:
            dx = x3 - cx
            dz = z3 - cz
            if abs(dx) < hw and abs(dz) < hd:
                pen_x = hw - abs(dx)
                pen_z = hd - abs(dz)
                if pen_x < pen_z:
                    x3 = cx + (hw if dx >= 0 else -hw)
                else:
                    z3 = cz + (hd if dz >= 0 else -hd)
                y3 = min(y3, 0.0165)

    if y3 > 0.0115:
        sw_moat = 0.0196
        for sx, sz in missing_switches:
            dx = x3 - sx
            dz = z3 - sz
            if abs(dx) < sw_moat and abs(dz) < sw_moat:
                pen_x = sw_moat - abs(dx)
                pen_z = sw_moat - abs(dz)
                if pen_x < pen_z:
                    x3 = sx + (sw_moat if dx >= 0 else -sw_moat)
                else:
                    z3 = sz + (sw_moat if dz >= 0 else -sw_moat)
                y3 = min(y3, 0.0160)

    rel_x = x3 - ANGLER_X
    rel_z = z3 - ANGLER_Z
    loc_x = rel_x * COS_A - rel_z * SIN_A
    loc_z = rel_x * SIN_A + rel_z * COS_A

    seat_r = hypot(loc_x / 0.048, loc_z / 0.033)
    if seat_r < 1.18:
        t_cradle = np.clip((1.18 - seat_r) / 0.28, 0.0, 1.0)
        max_seat_y = 0.0354 * t_cradle + 0.044 * (1.0 - t_cradle)
        y3 = min(y3, float(max_seat_y))

    if loc_z > 0.008 and abs(loc_x) < 0.038:
        calf_cap = 0.0345 - (loc_z - 0.008) * 1.65
        y3 = min(y3, max(0.016, float(calf_cap)))

    if -0.345 < x3 < -0.242 and 0.184 < z3 < 0.238:
        y3 = min(y3, 0.0415)

    d_hat = hypot(x3 - HAT_X, z3 - HAT_Z)
    if d_hat < 0.041:
        t_hat = np.clip((0.041 - d_hat) / 0.008, 0.0, 1.0)
        max_hat_y = 0.0374 * t_hat + 0.044 * (1.0 - t_hat)
        y3 = min(y3, float(max_hat_y))

    v.co = Vector((x3, -z3, y3))

faces_to_del = []
for f in bm_moss.faces:
    cx_f = sum(vt.co.x for vt in f.verts) / len(f.verts)
    max_z_f = max(-vt.co.y for vt in f.verts)
    min_y_f = min(vt.co.z for vt in f.verts)
    if (-0.282 < cx_f < -0.172 and max_z_f > 0.225) or max_z_f > 0.243 or (-0.30 < cx_f < -0.08 and max_z_f > 0.233 and min_y_f < 0.0275):
        faces_to_del.append(f)
if faces_to_del:
    bmesh.ops.delete(bm_moss, geom=faces_to_del, context="FACES")

bmesh.ops.recalc_face_normals(bm_moss, faces=bm_moss.faces)
m_moss = bpy.data.meshes.new("Moss_Overgrowth_Mesh")
bm_moss.to_mesh(m_moss)
bm_moss.free()
for p in m_moss.polygons:
    p.use_smooth = True

v_count = len(m_moss.vertices)
coords = np.empty(v_count * 3, dtype=np.float32)
norms = np.empty(v_count * 3, dtype=np.float32)
m_moss.vertices.foreach_get("co", coords)
m_moss.vertices.foreach_get("normal", norms)
coords = coords.reshape((-1, 3))
norms = norms.reshape((-1, 3))

z_norm = np.clip((coords[:, 2] - 0.011) / 0.030, 0.0, 1.0)
up_dot = np.clip(norms[:, 2] * 0.5 + 0.5, 0.0, 1.0)
d_ang_v = np.hypot((coords[:, 0] - ANGLER_X) / 0.044, (-coords[:, 1] - ANGLER_Z) / 0.028)
d_hat_v = np.hypot((coords[:, 0] - HAT_X) / 0.034, (-coords[:, 1] - HAT_Z) / 0.034)
contact_ao = np.minimum(
    np.clip(0.35 + 0.65 * d_ang_v, 0.35, 1.0),
    np.clip(0.42 + 0.58 * d_hat_v, 0.42, 1.0),
)

ao_val = np.clip((0.28 + 0.44 * z_norm + 0.34 * up_dot) * contact_ao, 0.16, 1.0)
sun_tip = np.clip((z_norm * 0.65 + up_dot * 0.45) * contact_ao + 0.14 * np.sin(coords[:, 0] * 170.0 + coords[:, 1] * 150.0), 0.0, 1.0)
hue_jit = 0.5 + 0.5 * np.sin(coords[:, 0] * 95.0 - coords[:, 1] * 112.0 + coords[:, 2] * 210.0)

col_attr = m_moss.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
v_rgba = np.stack([ao_val, sun_tip, hue_jit, np.ones_like(ao_val)], axis=1).astype(np.float32)
col_attr.data.foreach_set("color", v_rgba.ravel())

moss_obj = bpy.data.objects.new("Moss_Overgrowth", m_moss)
sc.collection.objects.link(moss_obj)
mat_moss = bpy.data.materials.new("Mat_OldWorld_Moss")
nt_m = mat_moss.node_tree
nt_m.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.92
vc_node = nt_m.nodes.new("ShaderNodeVertexColor")
vc_node.layer_name = "Col"
nt_m.links.new(vc_node.outputs["Color"], nt_m.nodes["Principled BSDF"].inputs["Base Color"])
moss_obj.data.materials.append(mat_moss)

os.makedirs(os.path.dirname(out_glb), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out_glb,
    export_format="GLB",
    export_yup=True,
    export_image_format="WEBP",
    export_image_quality=94,
)
print(
    f"[{time.time()-t0:.1f}s] EXPORTED HIGH-DETAIL KOI & ASSETS {out_glb} ({os.path.getsize(out_glb)/1024:.1f} KB) | "
    f"Koi tris={len(koi_hero.data.polygons)} each | Moss tris={len(m_moss.polygons)}",
    flush=True,
)
