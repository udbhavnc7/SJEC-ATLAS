"""
SJEC ATLAS — Blender 5.x Architectural 3D Campus Generator
Builds a full-campus 3D GLB from exact OpenStreetMap (ODbL) WGS84 footprints,
roof structures, courts, track, Josarena Amphitheatre, roads & landscape in
public/data/sjec-campus-3d-scene.json.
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

    # Outer promenade pad
    outer = [(cx + (R + 2.5) * math.cos(t), cy + (R + 2.5) * math.sin(t)) for t in [i * math.tau / 40 for i in range(40)]]
    create_prism("Josarena_Promenade", outer, -0.02, 0.14, mat_stone)

    # 8 concentric terraced seating steps spanning 220 degrees behind the stage direction
    tiers = 8
    span = math.radians(220)
    a_start = ang0 + math.pi - span * 0.5
    for k in range(tiers):
        r_in = 8.5 + (k / tiers) * (R - 9.0)
        r_out = r_in + (R - 9.0) / tiers
        z_top = 0.25 + k * 0.48
        pts = []
        steps = 22
        for s in range(steps + 1):
            a = a_start + (s / steps) * span
            pts.append((cx + r_out * math.cos(a), cy + r_out * math.sin(a)))
        for s in range(steps, -1, -1):
            a = a_start + (s / steps) * span
            pts.append((cx + r_in * math.cos(a), cy + r_in * math.sin(a)))
        create_prism(f"Josarena_Tier_{k}", pts, 0.0, z_top, mat_turf if k % 2 == 0 else mat_stone)

    # Stage deck
    sx = cx + math.cos(ang0) * 6.5
    sy = cy + math.sin(ang0) * 6.5
    stage_pts = [(sx + 7.5 * math.cos(i * math.tau / 24), sy + 7.5 * math.sin(i * math.tau / 24)) for i in range(24)]
    create_prism("Josarena_Stage", stage_pts, 0.0, 0.75, mat_stage)


def build_foliage_batch(positions, mat_trunk, mat_canopy, mat_palm):
    bm_trunks = bmesh.new()
    bm_canopies = bmesh.new()
    bm_palms = bmesh.new()

    for idx, (x, y, is_palm, scale) in enumerate(positions):
        if is_palm:
            h = 7.5 * scale
            bmesh.ops.create_cone(
                bm_trunks, cap_ends=True, cap_tris=False, segments=6,
                radius1=0.22, radius2=0.12, depth=h, matrix=Matrix.Translation((x, y, h * 0.5)),
            )
            for f_idx in range(6):
                ang = (f_idx / 6.0) * math.tau + (idx * 0.3)
                fx = x + math.cos(ang) * 1.45 * scale
                fy = y + math.sin(ang) * 1.45 * scale
                add_box_to_bmesh(bm_palms, fx, fy, h - 0.25, h + 0.15, 2.6 * scale, 0.55 * scale, ang)
        else:
            h = 3.2 * scale
            bmesh.ops.create_cone(
                bm_trunks, cap_ends=True, cap_tris=False, segments=6,
                radius1=0.26 * scale, radius2=0.17 * scale, depth=h, matrix=Matrix.Translation((x, y, h * 0.5)),
            )
            mat_c = Matrix.Translation((x, y, h + 1.2 * scale)) @ Matrix.Scale(0.75, 4, (0, 0, 1))
            bmesh.ops.create_icosphere(bm_canopies, subdivisions=1, radius=2.1 * scale, matrix=mat_c)

    for mesh_name, bm, mat in [
        ("Campus_TreeTrunks", bm_trunks, mat_trunk),
        ("Campus_ShadeCanopies", bm_canopies, mat_canopy),
        ("Campus_PalmCrowns", bm_palms, mat_palm),
    ]:
        if len(bm.verts) > 0:
            bm.normal_update()
            mesh = bpy.data.meshes.new(mesh_name)
            bm.to_mesh(mesh)
            obj = bpy.data.objects.new(mesh_name, mesh)
            obj.data.materials.append(mat)
            bpy.context.collection.objects.link(obj)
        bm.free()


def main():
    clear_scene()
    with open(SCENE_JSON, "r", encoding="utf-8") as f:
        scene = json.load(f)

    mat_terrain = make_material("CampusTerrain", (0.85, 0.89, 0.82, 1.0), 0.95)
    mat_laterite = make_material("LateritePlinth", (0.55, 0.29, 0.21, 1.0), 0.85)
    mat_slab = make_material("ConcreteSlab", (0.72, 0.75, 0.80, 1.0), 0.62)
    mat_glass = make_material("ArchitecturalGlass", (0.16, 0.28, 0.40, 1.0), 0.14, metallic=0.35)
    mat_mullion = make_material("FacadeMullion", (0.90, 0.88, 0.82, 1.0), 0.70)
    mat_roof_terracotta = make_material("TerracottaRoof", (0.74, 0.32, 0.20, 1.0), 0.65)
    mat_chapel_spire = make_material("ChapelSpire", (0.96, 0.95, 0.90, 1.0), 0.50)
    mat_solar = make_material("SolarArray", (0.09, 0.15, 0.28, 1.0), 0.25, metallic=0.45)

    mat_road = make_material("CampusRoad", (0.27, 0.30, 0.35, 1.0), 0.88)
    mat_path = make_material("CampusFootpath", (0.80, 0.74, 0.65, 1.0), 0.88)
    mat_mark = make_material("WhiteCourtMarkings", (0.97, 0.98, 0.99, 1.0), 0.75)

    mat_stone = make_material("StonePlaza", (0.84, 0.81, 0.76, 1.0), 0.84)
    mat_stage = make_material("StageDeck", (0.58, 0.63, 0.69, 1.0), 0.75)
    mat_amphi_turf = make_material("AmphiTurf", (0.28, 0.62, 0.34, 1.0), 0.92)
    mat_monument = make_material("StatueMonument", (0.96, 0.95, 0.92, 1.0), 0.45)

    mat_trunk = make_material("TreeTrunk", (0.38, 0.27, 0.19, 1.0), 0.92)
    mat_canopy = make_material("ShadeCanopy", (0.25, 0.48, 0.24, 1.0), 0.86)
    mat_palm = make_material("PalmFronds", (0.31, 0.56, 0.25, 1.0), 0.82)

    # Dynamic expanded terrain base covering Main Gate west (-220) to Running Track east (+310), South (-180) to Depot north (+360)
    create_prism(
        "TerrainBase",
        [(-250, -210), (330, -210), (330, 380), (-250, 380)],
        -0.32,
        -0.02,
        mat_terrain,
    )

    # Grounds, courts, running track, plazas, roundabout, statue pedestal
    area_polys = []
    color_mats = {}
    for idx, area in enumerate(scene.get("areas", [])):
        poly = area["polygonM"]
        kind = area.get("kind", "grass")
        hex_c = area.get("color", "#22c55e")
        area_polys.append(poly)
        if hex_c not in color_mats:
            color_mats[hex_c] = make_material(f"Area_{hex_c.lstrip('#')}", hex_to_rgba(hex_c), 0.88)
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
            # Central St Joseph Statue spire/figure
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
    for idx, road in enumerate(scene.get("roads", [])):
        is_path = road.get("isPedestrian") or road.get("highway") in ("footway", "path", "pedestrian", "steps")
        create_ribbon(
            f"Road_{idx}",
            road["pointsM"],
            road.get("width", 4.0),
            0.05,
            0.09 if is_path else 0.12,
            mat_path if is_path else mat_road,
        )

    # Buildings (all 20 exact OSM buildings!)
    building_polys = []
    building_heights = {}
    for idx, b in enumerate(scene.get("buildings", [])):
        poly = b["polygonM"]
        building_polys.append(poly)
        levels = max(1, int(b.get("levels", 2)))
        floor_h = 3.8
        wall_top = 0.8 + levels * floor_h
        building_heights[b["id"]] = wall_top

        name_slug = (b.get("short") or b.get("name") or f"Bld_{idx}").replace(" ", "_").replace("-", "_")
        w_col = b.get("wallColor", "#e2dfd7")
        r_col = b.get("roofColor", "#852b1b")
        if w_col not in color_mats:
            color_mats[w_col] = make_material(f"Wall_{w_col.lstrip('#')}", hex_to_rgba(w_col), 0.76)
        if r_col not in color_mats:
            color_mats[r_col] = make_material(f"Roof_{r_col.lstrip('#')}", hex_to_rgba(r_col), 0.65)
        mat_wall = color_mats[w_col]
        mat_roof = color_mats[r_col] if b.get("roofShape") != "gabled" else mat_roof_terracotta

        is_parking = b["id"] == "bldg-parking-pavilion"
        is_chapel = b["id"] == "bldg-chapel"
        is_flat_solar = b.get("roofShape") in ("flat_solar", "flat", "terraced")

        # 1. Laterite plinth
        create_prism(f"{name_slug}_Plinth", offset_polygon(poly, 0.35), 0.0, 0.8, mat_laterite)

        if is_parking:
            # Open-sided parking canopy roof + corners
            create_prism(f"{name_slug}_CanopyRoof", offset_polygon(poly, 0.45), 3.6, 4.4, mat_roof)
            xs = [p[0] for p in poly]
            ys = [p[1] for p in poly]
            for pi, (px, py) in enumerate([(min(xs)+0.8, min(ys)+0.8), (max(xs)-0.8, min(ys)+0.8), (max(xs)-0.8, max(ys)-0.8), (min(xs)+0.8, max(ys)-0.8)]):
                create_prism(f"{name_slug}_Pillar_{pi}", [(px-0.25, py-0.25), (px+0.25, py-0.25), (px+0.25, py+0.25), (px-0.25, py+0.25)], 0.8, 3.6, mat_slab)
            continue

        # 2. Main walls
        create_prism(f"{name_slug}_Walls", poly, 0.8, wall_top, mat_wall)

        # 3. Glazing bands + mullions
        if levels >= 2:
            add_facade_windows_and_mullions(name_slug, poly, levels, floor_h, mat_glass, mat_mullion)

        # 4. Concrete floor slab overhangs
        slab_poly = offset_polygon(poly, 0.40)
        for lvl in range(1, levels + 1):
            z_slab = 0.8 + lvl * floor_h
            create_prism(f"{name_slug}_Slab_{lvl}", slab_poly, z_slab - 0.14, z_slab + 0.14, mat_slab)

        # 5. Roof geometry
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

    # Secondary roof parts (AB-III solar panels, tiered hostel roofs, chapel roof ridges)
    for idx, rp in enumerate(scene.get("roofParts", [])):
        poly = rp["polygonM"]
        bid = rp.get("buildingId", "")
        z0 = building_heights.get(bid, rp.get("baseHeight", 8.0)) + 0.9
        z1 = z0 + max(0.35, min(2.4, rp.get("height", 1.0)))
        col = rp.get("roofColor", "#0f172a")
        is_solar = "solar" in (rp.get("name") or "").lower() or col == "#0f172a"
        mat = mat_solar if is_solar else (color_mats[col] if col in color_mats else mat_roof_terracotta)
        create_prism(f"RoofPart_{idx}", poly, z0, z1, mat, top_inset=0.15 if not is_solar else 0.0)

    # Tropical shade trees & coconut palms (never inside buildings, courts, track or Josarena!)
    rng = random.Random(2026)
    foliage = []
    amphi_cx, amphi_cy = amphi["centerM"] if amphi else (9999, 9999)
    amphi_r = (amphi.get("radius", 25.0) + 4.0) if amphi else 0
    for _ in range(260):
        tx = rng.uniform(-210, 290)
        ty = rng.uniform(-165, 320)
        if math.hypot(tx - amphi_cx, ty - amphi_cy) < amphi_r:
            continue
        if any(point_in_poly(tx, ty, bp) for bp in building_polys):
            continue
        if any(point_in_poly(tx, ty, ap) for ap in area_polys):
            continue
        is_palm = rng.random() < 0.32
        scale = rng.uniform(0.85, 1.25)
        foliage.append((tx, ty, is_palm, scale))

    build_foliage_batch(foliage, mat_trunk, mat_canopy, mat_palm)

    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    print(f"Exported complete architectural Blender 3D campus ({len(scene.get('buildings', []))} buildings, {len(foliage)} trees) to {OUT_GLB}")


def ring_center_xy(pts):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return ((min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5)


if __name__ == "__main__":
    main()
