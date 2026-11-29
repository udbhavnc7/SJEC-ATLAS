"""
SJEC ATLAS — Blender 5.x Architectural 3D Campus Generator
Builds a bright, greenery-rich architectural 3D campus GLB from exact WGS84
OpenStreetMap (ODbL) footprints, roof structures, courts, track, Josarena
Amphitheatre, roads & landscape in public/data/sjec-campus-3d-scene.json.
"""

import json
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SCENE_JSON = os.path.join(ROOT, "public", "data", "sjec-campus-3d-scene.json")
OUT_DIR = os.path.join(ROOT, "public", "models")
OUT_GLB = os.path.join(OUT_DIR, "sjec-campus.glb")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, rgba, roughness=0.78, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def hex_to_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip("#")
    if len(h) != 6:
        return (0.78, 0.78, 0.78, alpha)
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0, alpha)


def clean_ring(pts_2d):
    pts = pts_2d[:-1] if len(pts_2d) > 3 and pts_2d[0] == pts_2d[-1] else list(pts_2d)
    out = []
    for x, y in pts:
        if not out or math.hypot(x - out[-1][0], y - out[-1][1]) > 0.12:
            out.append((x, y))
    return out


def signed_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return 0.5 * a


def ensure_ccw(pts):
    return pts if signed_area(pts) >= 0 else pts[::-1]


def offset_polygon(pts, delta):
    if len(pts) < 3:
        return pts
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    out = []
    for x, y in pts:
        dx, dy = x - cx, y - cy
        d = math.hypot(dx, dy) or 1.0
        scale = max(0.25, (d + delta) / d)
        out.append((cx + dx * scale, cy + dy * scale))
    return out


def ring_center_xy(pts):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return ((min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5)


def bbox_of(pts):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return (min(xs), min(ys), max(xs), max(ys))


def dist_point_to_seg(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    l2 = dx * dx + dy * dy
    if l2 <= 1e-8:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def near_poly(px, py, poly, margin):
    if point_in_poly(px, py, poly):
        return True
    if margin <= 0:
        return False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if dist_point_to_seg(px, py, x1, y1, x2, y2) < margin:
            return True
    return False


def create_prism(name, pts_2d, z0, z1, mat, top_inset=0.0):
    pts = clean_ring(pts_2d)
    if len(pts) < 3:
        return None
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    verts_bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    if top_inset > 0.0:
        verts_top = [
            bm.verts.new((cx + (x - cx) * (1.0 - top_inset), cy + (y - cy) * (1.0 - top_inset), z1))
            for x, y in pts
        ]
    else:
        verts_top = [bm.verts.new((x, y, z1)) for x, y in pts]

    try:
        bm.faces.new(verts_top)
        bm.faces.new(list(reversed(verts_bot)))
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([verts_bot[i], verts_bot[j], verts_top[j], verts_top[i]])
    except ValueError:
        pass

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_box_to_bmesh(bm, cx, cy, z0, z1, length, depth, angle_rad):
    hw, hd = length * 0.5, depth * 0.5
    ca, sa = math.cos(angle_rad), math.sin(angle_rad)
    local_corners = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
    world_xy = [(cx + lx * ca - ly * sa, cy + lx * sa + ly * ca) for lx, ly in local_corners]
    vb = [bm.verts.new((x, y, z0)) for x, y in world_xy]
    vt = [bm.verts.new((x, y, z1)) for x, y in world_xy]
    try:
        bm.faces.new(vt)
        bm.faces.new(list(reversed(vb)))
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new([vb[i], vb[j], vt[j], vt[i]])
    except ValueError:
        pass


def add_facade_windows_and_mullions(name_slug, pts_2d, levels, floor_h, mat_glass, mat_mullion):
    pts = ensure_ccw(clean_ring(pts_2d))
    if len(pts) < 3:
        return
    bm_glass = bmesh.new()
    bm_mullion = bmesh.new()
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        edge_len = math.hypot(dx, dy)
        if edge_len < 4.0:
            continue
        angle = math.atan2(dy, dx)
        nx, ny = dy / edge_len, -dx / edge_len
        mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
        win_len = max(1.0, edge_len - 1.2)

        for lvl in range(levels):
            base_z = 0.8 + lvl * floor_h
            win_z0 = base_z + 0.95
            win_z1 = base_z + floor_h - 0.85
            if win_z1 <= win_z0:
                continue
            add_box_to_bmesh(bm_glass, mx + nx * 0.08, my + ny * 0.08, win_z0, win_z1, win_len, 0.14, angle)

        mullion_count = max(1, int(edge_len // 4.5))
        for k in range(1, mullion_count):
            t = k / mullion_count
            px = x1 + dx * t + nx * 0.16
            py = y1 + dy * t + ny * 0.16
            add_box_to_bmesh(bm_mullion, px, py, 0.8, 0.8 + levels * floor_h, 0.24, 0.24, angle)

    for suffix, bm, mat in [
        ("Glass", bm_glass, mat_glass),
        ("Mullions", bm_mullion, mat_mullion),
    ]:
        if len(bm.verts) > 0:
            bm.normal_update()
            mesh = bpy.data.meshes.new(f"{name_slug}_{suffix}")
            bm.to_mesh(mesh)
            obj = bpy.data.objects.new(f"{name_slug}_{suffix}", mesh)
            obj.data.materials.append(mat)
            bpy.context.collection.objects.link(obj)
        bm.free()


def create_ribbon(name, pts_2d, width, z0, z1, mat):
    if len(pts_2d) < 2:
        return None
    half = width * 0.5
    left_pts, right_pts = [], []
    for i, (x, y) in enumerate(pts_2d):
        if i == 0:
            dx, dy = pts_2d[1][0] - x, pts_2d[1][1] - y
        elif i == len(pts_2d) - 1:
            dx, dy = x - pts_2d[i - 1][0], y - pts_2d[i - 1][1]
        else:
            dx, dy = pts_2d[i + 1][0] - pts_2d[i - 1][0], pts_2d[i + 1][1] - pts_2d[i - 1][1]
        length = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / length, dx / length
        left_pts.append((x + nx * half, y + ny * half))
        right_pts.append((x - nx * half, y - ny * half))
    return create_prism(name, left_pts + right_pts[::-1], z0, z1, mat)


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-9) + xi):
            inside = not inside
        j = i
    return inside


def build_josarena_amphitheatre(amphi, mat_stone, mat_turf, mat_stage):
    if not amphi:
        return
    cx, cy = amphi["centerM"]
    R = amphi.get("radius", 25.0)
    ang0 = math.radians(amphi.get("stageDirDeg", 225.0))

    outer = [(cx + (R + 2.5) * math.cos(t), cy + (R + 2.5) * math.sin(t)) for t in [i * math.tau / 40 for i in range(40)]]
    create_prism("Josarena_Promenade", outer, -0.02, 0.14, mat_stone)

    tiers = 8
    span = math.radians(220)
    a_start = ang0 + math.pi - span * 0.5
    for k in range(tiers):
        r_in = 8.5 + (k / tiers) * (R - 9.0)
        r_out = r_in + (R - 9.0) / tiers
        z_top = 0.28 + k * 0.52
        pts = []
        steps = 24
        for s in range(steps + 1):
            a = a_start + (s / steps) * span
            pts.append((cx + r_out * math.cos(a), cy + r_out * math.sin(a)))
        for s in range(steps, -1, -1):
            a = a_start + (s / steps) * span
            pts.append((cx + r_in * math.cos(a), cy + r_in * math.sin(a)))
        create_prism(f"Josarena_Tier_{k}", pts, 0.0, z_top, mat_turf if k % 2 == 0 else mat_stone)

    sx = cx + math.cos(ang0) * 6.5
    sy = cy + math.sin(ang0) * 6.5
    stage_pts = [(sx + 7.5 * math.cos(i * math.tau / 24), sy + 7.5 * math.sin(i * math.tau / 24)) for i in range(24)]
    create_prism("Josarena_Stage", stage_pts, 0.0, 0.85, mat_stage)


def build_lush_foliage(positions, mat_trunk, leaf_mats, mat_palm):
    """Build multi-lobe organic shade trees (4 rich green shades) & graceful coconut palms."""
    bm_trunks = bmesh.new()
    bm_canopies = [bmesh.new() for _ in leaf_mats]
    bm_palms = bmesh.new()

    lobe_offsets = [
        (0.0, 0.0, 0.35, 1.95),
        (1.0, 0.50, -0.10, 1.40),
        (-0.95, 0.55, -0.05, 1.40),
    ]

    for idx, (x, y, is_palm, scale, variant) in enumerate(positions):
        if is_palm:
            h = 8.4 * scale
            lean_x = math.cos(idx * 1.7) * 0.45 * scale
            lean_y = math.sin(idx * 1.7) * 0.45 * scale
            bmesh.ops.create_cone(
                bm_trunks, cap_ends=True, cap_tris=False, segments=6,
                radius1=0.24, radius2=0.12, depth=h,
                matrix=Matrix.Translation((x + lean_x * 0.3, y + lean_y * 0.3, h * 0.5)),
            )
            crown_x, crown_y = x + lean_x * 0.5, y + lean_y * 0.5
            for f_idx in range(8):
                ang = (f_idx / 8.0) * math.tau + (idx * 0.35)
                fx = crown_x + math.cos(ang) * 1.65 * scale
                fy = crown_y + math.sin(ang) * 1.65 * scale
                add_box_to_bmesh(bm_palms, fx, fy, h - 0.35, h + 0.12, 3.0 * scale, 0.58 * scale, ang)
        else:
            h = 3.1 * scale
            bmesh.ops.create_cone(
                bm_trunks, cap_ends=True, cap_tris=False, segments=6,
                radius1=0.28 * scale, radius2=0.16 * scale, depth=h,
                matrix=Matrix.Translation((x, y, h * 0.5)),
            )
            bm_target = bm_canopies[variant % len(bm_canopies)]
            rot_ang = (idx * 1.17) % math.tau
            ca, sa = math.cos(rot_ang), math.sin(rot_ang)
            for li, (lx, ly, lz, lr) in enumerate(lobe_offsets):
                wx = x + (lx * ca - ly * sa) * scale
                wy = y + (lx * sa + ly * ca) * scale
                wz = h + 1.05 * scale + lz * scale
                mat_c = Matrix.Translation((wx, wy, wz)) @ Matrix.Scale(0.76, 4, (0, 0, 1))
                bmesh.ops.create_icosphere(bm_target, subdivisions=0, radius=lr * scale, matrix=mat_c)

    if len(bm_trunks.verts) > 0:
        bm_trunks.normal_update()
        mesh_t = bpy.data.meshes.new("Campus_TreeTrunks")
        bm_trunks.to_mesh(mesh_t)
        obj_t = bpy.data.objects.new("Campus_TreeTrunks", mesh_t)
        obj_t.data.materials.append(mat_trunk)
        bpy.context.collection.objects.link(obj_t)
    bm_trunks.free()

    for vi, bm in enumerate(bm_canopies):
        if len(bm.verts) > 0:
            bm.normal_update()
            mesh_c = bpy.data.meshes.new(f"Campus_LeafCanopy_{vi}")
            bm.to_mesh(mesh_c)
            obj_c = bpy.data.objects.new(f"Campus_LeafCanopy_{vi}", mesh_c)
            obj_c.data.materials.append(leaf_mats[vi])
            bpy.context.collection.objects.link(obj_c)
        bm.free()

    if len(bm_palms.verts) > 0:
        bm_palms.normal_update()
        mesh_p = bpy.data.meshes.new("Campus_PalmCrowns")
        bm_palms.to_mesh(mesh_p)
        obj_p = bpy.data.objects.new("Campus_PalmCrowns", mesh_p)
        obj_p.data.materials.append(mat_palm)
        bpy.context.collection.objects.link(obj_p)
    bm_palms.free()


def main():
    clear_scene()
    with open(SCENE_JSON, "r", encoding="utf-8") as f:
        scene = json.load(f)

    # Cheerful, sunlit tropical campus palette
    mat_terrain = make_material("CampusTerrain", (0.64, 0.78, 0.49, 1.0), 0.94)
    mat_campus_lawn = make_material("CampusInnerLawn", (0.56, 0.74, 0.40, 1.0), 0.94)
    mat_laterite = make_material("LateritePlinth", (0.58, 0.30, 0.21, 1.0), 0.85)
    mat_slab = make_material("ConcreteSlab", (0.76, 0.79, 0.83, 1.0), 0.62)
    mat_glass = make_material("ArchitecturalGlass", (0.16, 0.30, 0.44, 1.0), 0.14, metallic=0.35)
    mat_mullion = make_material("FacadeMullion", (0.93, 0.91, 0.86, 1.0), 0.70)
    mat_roof_terracotta = make_material("TerracottaRoof", (0.77, 0.33, 0.20, 1.0), 0.65)
    mat_chapel_spire = make_material("ChapelSpire", (0.98, 0.97, 0.93, 1.0), 0.48)
    mat_solar = make_material("SolarArray", (0.10, 0.18, 0.34, 1.0), 0.22, metallic=0.45)

    mat_road = make_material("CampusRoad", (0.28, 0.31, 0.36, 1.0), 0.88)
    mat_path = make_material("CampusFootpath", (0.85, 0.79, 0.69, 1.0), 0.88)
    mat_mark = make_material("WhiteCourtMarkings", (0.98, 0.99, 1.0, 1.0), 0.72)

    mat_stone = make_material("StonePlaza", (0.88, 0.84, 0.78, 1.0), 0.84)
    mat_stage = make_material("StageDeck", (0.62, 0.67, 0.73, 1.0), 0.75)
    mat_amphi_turf = make_material("AmphiTurf", (0.26, 0.66, 0.32, 1.0), 0.92)
    mat_monument = make_material("StatueMonument", (0.97, 0.96, 0.93, 1.0), 0.45)

    mat_trunk = make_material("TreeTrunk", (0.41, 0.29, 0.20, 1.0), 0.92)
    leaf_mats = [
        make_material("CanopyEmerald", (0.19, 0.50, 0.22, 1.0), 0.86),
        make_material("CanopyLime", (0.34, 0.60, 0.24, 1.0), 0.86),
        make_material("CanopyForest", (0.15, 0.42, 0.19, 1.0), 0.88),
        make_material("CanopyMango", (0.26, 0.55, 0.24, 1.0), 0.85),
    ]
    mat_palm = make_material("PalmFronds", (0.30, 0.58, 0.24, 1.0), 0.82)

    # Outer bright surrounding hillside grass + inner campus turf boundary
    create_prism(
        "TerrainBase",
        [(-270, -230), (350, -230), (350, 400), (-270, 400)],
        -0.36,
        -0.06,
        mat_terrain,
    )
    if scene.get("boundaryM"):
        create_prism("CampusInnerLawn", scene["boundaryM"], -0.06, -0.01, mat_campus_lawn)

    # Grounds, courts, running track, plazas, roundabout, statue pedestal
    area_polys = []
    color_mats = {}
    for idx, area in enumerate(scene.get("areas", [])):
        poly = area["polygonM"]
        kind = area.get("kind", "grass")
        hex_c = area.get("color", "#22c55e")
        area_polys.append(poly)
        if kind == "football_pitch":
            mat = make_material("SportsPitch", (0.20, 0.63, 0.28, 1.0), 0.90)
        elif kind == "manicured_lawn":
            mat = make_material("RoundaboutLawn", (0.22, 0.68, 0.30, 1.0), 0.90)
        elif kind == "plaza_pavement":
            mat = mat_stone
        else:
            if hex_c not in color_mats:
                color_mats[hex_c] = make_material(f"Area_{hex_c.lstrip('#')}", hex_to_rgba(hex_c), 0.86)
            mat = color_mats[hex_c]

        z1 = 0.04
        if kind in ("plaza_pavement", "volleyball_court", "sports_court_apron"):
            z1 = 0.07
        elif kind in ("basketball_court", "court_marking_zone", "court_key_box", "court_center_circle", "court_circle"):
            z1 = 0.09
        elif kind == "running_track":
            z1 = 0.05
        elif kind == "football_pitch":
            z1 = 0.06
        elif kind == "architectural_monument":
            create_prism(f"Monument_Base_{idx}", poly, 0.0, 2.2, mat_monument, top_inset=0.22)
            cx, cy = ring_center_xy(poly)
            st_poly = [(cx - 0.65, cy - 0.65), (cx + 0.65, cy - 0.65), (cx + 0.65, cy + 0.65), (cx - 0.65, cy + 0.65)]
            create_prism(f"Monument_Statue_{idx}", st_poly, 2.2, 5.1, mat_monument, top_inset=0.35)
            continue

        create_prism(f"Area_{idx}_{kind}", poly, -0.02, z1, mat)

    # White court & running track lane markings
    for idx, mk in enumerate(scene.get("marks", [])):
        pts = mk.get("pointsM", [])
        if len(pts) >= 2:
            create_ribbon(f"CourtMark_{idx}", pts, max(0.35, mk.get("width", 1.2) * 0.42), 0.08, 0.11, mat_mark)

    # Josarena Amphitheatre
    amphi = scene.get("amphi")
    build_josarena_amphitheatre(amphi, mat_stone, mat_amphi_turf, mat_stage)

    # Roads & footpaths
    road_segments = []
    for idx, road in enumerate(scene.get("roads", [])):
        pts = road["pointsM"]
        w = road.get("width", 4.0)
        is_path = road.get("isPedestrian") or road.get("highway") in ("footway", "path", "pedestrian", "steps")
        for s_i in range(len(pts) - 1):
            road_segments.append((pts[s_i][0], pts[s_i][1], pts[s_i + 1][0], pts[s_i + 1][1], w * 0.5 + 2.4))
        create_ribbon(f"Road_{idx}", pts, w, 0.05, 0.09 if is_path else 0.12, mat_path if is_path else mat_road)

    # Buildings (all 20 exact OSM buildings)
    building_polys = []
    building_bboxes = []
    building_heights = {}
    for idx, b in enumerate(scene.get("buildings", [])):
        poly = b["polygonM"]
        building_polys.append(poly)
        bx0, by0, bx1, by1 = bbox_of(poly)
        building_bboxes.append((bx0 - 4.2, by0 - 4.2, bx1 + 4.2, by1 + 4.2, poly))

        levels = max(1, int(b.get("levels", 2)))
        floor_h = 3.8
        wall_top = 0.8 + levels * floor_h
        building_heights[b["id"]] = wall_top

        name_slug = (b.get("short") or b.get("name") or f"Bld_{idx}").replace(" ", "_").replace("-", "_")
        w_col = b.get("wallColor", "#ece8df")
        r_col = b.get("roofColor", "#852b1b")
        if w_col not in color_mats:
            color_mats[w_col] = make_material(f"Wall_{w_col.lstrip('#')}", hex_to_rgba(w_col), 0.74)
        if r_col not in color_mats:
            color_mats[r_col] = make_material(f"Roof_{r_col.lstrip('#')}", hex_to_rgba(r_col), 0.65)
        mat_wall = color_mats[w_col]
        mat_roof = color_mats[r_col] if b.get("roofShape") != "gabled" else mat_roof_terracotta

        is_parking = b["id"] == "bldg-parking-pavilion"
        is_chapel = b["id"] == "bldg-chapel"
        is_flat_solar = b.get("roofShape") in ("flat_solar", "flat", "terraced")

        create_prism(f"{name_slug}_Plinth", offset_polygon(poly, 0.35), 0.0, 0.8, mat_laterite)

        if is_parking:
            create_prism(f"{name_slug}_CanopyRoof", offset_polygon(poly, 0.45), 3.6, 4.4, mat_roof)
            xs = [p[0] for p in poly]
            ys = [p[1] for p in poly]
            for pi, (px, py) in enumerate([(min(xs)+0.8, min(ys)+0.8), (max(xs)-0.8, min(ys)+0.8), (max(xs)-0.8, max(ys)-0.8), (min(xs)+0.8, max(ys)-0.8)]):
                create_prism(f"{name_slug}_Pillar_{pi}", [(px-0.25, py-0.25), (px+0.25, py-0.25), (px+0.25, py+0.25), (px-0.25, py+0.25)], 0.8, 3.6, mat_slab)
            continue

        create_prism(f"{name_slug}_Walls", poly, 0.8, wall_top, mat_wall)
        if levels >= 2:
            add_facade_windows_and_mullions(name_slug, poly, levels, floor_h, mat_glass, mat_mullion)

        slab_poly = offset_polygon(poly, 0.40)
        for lvl in range(1, levels + 1):
            z_slab = 0.8 + lvl * floor_h
            create_prism(f"{name_slug}_Slab_{lvl}", slab_poly, z_slab - 0.14, z_slab + 0.14, mat_slab)

        roof_poly = offset_polygon(poly, 0.52)
        if is_flat_solar:
            create_prism(f"{name_slug}_Parapet", roof_poly, wall_top + 0.12, wall_top + 1.1, mat_slab)
        else:
            create_prism(f"{name_slug}_Roof", roof_poly, wall_top + 0.14, wall_top + (3.2 if is_chapel else 2.2), mat_roof, top_inset=0.36)

        cx, cy = b["centerM"]
        if is_chapel:
            spire_poly = [(cx - 1.5, cy - 1.5), (cx + 1.5, cy - 1.5), (cx + 1.5, cy + 1.5), (cx - 1.5, cy + 1.5)]
            create_prism(f"{name_slug}_Spire", spire_poly, wall_top + 2.5, wall_top + 8.5, mat_chapel_spire, top_inset=0.68)
        elif levels >= 5:
            pent_poly = [(cx - 3.6, cy - 2.6), (cx + 3.6, cy - 2.6), (cx + 3.6, cy + 2.6), (cx - 3.6, cy + 2.6)]
            create_prism(f"{name_slug}_Penthouse", pent_poly, wall_top + 0.8, wall_top + 3.6, mat_slab)

    # Secondary roof parts (AB-III solar arrays, tiered roofs)
    for idx, rp in enumerate(scene.get("roofParts", [])):
        poly = rp["polygonM"]
        bid = rp.get("buildingId", "")
        z0 = building_heights.get(bid, rp.get("baseHeight", 8.0)) + 0.9
        z1 = z0 + max(0.35, min(2.4, rp.get("height", 1.0)))
        col = rp.get("roofColor", "#0f172a")
        is_solar = "solar" in (rp.get("name") or "").lower() or col == "#0f172a"
        mat = mat_solar if is_solar else (color_mats[col] if col in color_mats else mat_roof_terracotta)
        create_prism(f"RoofPart_{idx}", poly, z0, z1, mat, top_inset=0.15 if not is_solar else 0.0)

    # Rich view-safe greenery: dense perimeter tropical forest + courtyard-safe gardens + coconut palms
    area_bboxes = [(*bbox_of(ap), ap) for ap in area_polys]
    rng = random.Random(2026)
    foliage = []
    amphi_cx, amphi_cy = amphi["centerM"] if amphi else (9999, 9999)
    amphi_r = (amphi.get("radius", 25.0) + 5.0) if amphi else 0

    def is_blocked(tx, ty):
        if math.hypot(tx - amphi_cx, ty - amphi_cy) < amphi_r:
            return True
        for bx0, by0, bx1, by1, bp in building_bboxes:
            if bx0 <= tx <= bx1 and by0 <= ty <= by1 and near_poly(tx, ty, bp, 4.0):
                return True
        for ax0, ay0, ax1, ay1, ap in area_bboxes:
            if ax0 - 2.5 <= tx <= ax1 + 2.5 and ay0 - 2.5 <= ty <= ay1 + 2.5 and near_poly(tx, ty, ap, 2.2):
                return True
        for x1, y1, x2, y2, clearance in road_segments:
            if dist_point_to_seg(tx, ty, x1, y1, x2, y2) < clearance:
                return True
        # Keep existing placed foliage spaced >= 5.2m apart
        for fx, fy, *_ in foliage:
            if math.hypot(tx - fx, ty - fy) < 5.0:
                return True
        return False

    # Grid jittered scattering so campus edges, hostels, chapel gardens & sports perimeter are lush without blocking views
    y_cur = -180.0
    while y_cur <= 340.0:
        x_cur = -225.0 + rng.uniform(0.0, 5.5)
        while x_cur <= 300.0:
            tx = x_cur + rng.uniform(-2.2, 2.2)
            ty = y_cur + rng.uniform(-2.2, 2.2)
            # Keep central academic quadrangle extra open so building facades stay clearly visible
            in_core_quad = -70 <= tx <= 95 and -55 <= ty <= 90
            keep_prob = 0.38 if in_core_quad else 0.78
            if rng.random() < keep_prob and not is_blocked(tx, ty):
                is_palm = rng.random() < (0.30 if in_core_quad else 0.20)
                scale = rng.uniform(0.85, 1.25) if in_core_quad else rng.uniform(0.95, 1.45)
                foliage.append((tx, ty, is_palm, scale, rng.randint(0, 3)))
            x_cur += 14.0
        y_cur += 12.5

    build_lush_foliage(foliage, mat_trunk, leaf_mats, mat_palm)

    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    print(f"Exported bright greenery-filled Blender 3D campus ({len(scene.get('buildings', []))} buildings, {len(foliage)} trees/palms) to {OUT_GLB}")


if __name__ == "__main__":
    main()
