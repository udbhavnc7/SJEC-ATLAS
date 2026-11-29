"""
SJEC ATLAS — Blender 5.x Architectural 3D Campus Generator
Builds an Apple Maps / architectural-grade 3D campus GLB from OpenStreetMap (ODbL)
footprints in public/data/sjec-campus-3d-scene.json.

Features:
- Campus terrain + styled OSM areas (Saint Joseph College Ground, Volleyball/Sports pitches,
  Mary's Garden, Student Square plaza)
- Paved roads (highway, campus drive) + warm stone footpaths
- Multi-story buildings with laterite plinths, stucco spandrels, reflective glass window
  ribbons, vertical mullions, floor slab overhangs, roof parapets, terracotta hipped roofs,
  rooftop lift/stair bulkheads, and Saint Pio Chapel spire
- Tropical shade trees & curved coconut palms (excluded from buildings, roads & courts)
"""

import json
import math
import os
import random
import bpy
import bmesh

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


def clean_ring(pts_2d):
    pts = pts_2d[:-1] if len(pts_2d) > 3 and pts_2d[0] == pts_2d[-1] else list(pts_2d)
    # Deduplicate consecutive near-identical points
    out = []
    for x, y in pts:
        if not out or math.hypot(x - out[-1][0], y - out[-1][1]) > 0.15:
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
    """Simple centroid-radial offset for clean overhangs/insets without self-intersection."""
    if len(pts) < 3:
        return pts
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    out = []
    for x, y in pts:
        dx, dy = x - cx, y - cy
        d = math.hypot(dx, dy) or 1.0
        scale = max(0.2, (d + delta) / d)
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
    if top_inset != 0.0:
        verts_top = [
            bm.verts.new((cx + (x - cx) * (1.0 - top_inset), cy + (y - cy) * (1.0 - top_inset), z1))
            for x, y in pts
        ]
    else:
        verts_top = [bm.verts.new((x, y, z1)) for x, y in pts]
    try:
        bm.faces.new(verts_bot[::-1])
        bm.faces.new(verts_top)
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((verts_bot[i], verts_bot[j], verts_top[j], verts_top[i]))
    except ValueError:
        bm.free()
        return None
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_box_to_bmesh(bm, cx, cy, z0, z1, sx, sy, angle=0.0):
    ca, sa = math.cos(angle), math.sin(angle)
    hx, hy = sx * 0.5, sy * 0.5
    corners = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
    pts = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in corners]
    vb = [bm.verts.new((x, y, z0)) for x, y in pts]
    vt = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(vb[::-1])
    bm.faces.new(vt)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((vb[i], vb[j], vt[j], vt[i]))


def add_facade_windows_and_mullions(name_slug, poly, levels, floor_h, mat_glass, mat_mullion):
    pts = ensure_ccw(clean_ring(poly))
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
        if edge_len < 3.5:
            continue
        angle = math.atan2(dy, dx)
        # Outward normal for CCW polygon is (dy, -dx) / edge_len
        nx, ny = dy / edge_len, -dx / edge_len
        mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
        win_len = max(1.0, edge_len - 1.2)

        for lvl in range(levels):
            base_z = 0.8 + lvl * floor_h
            win_z0 = base_z + 0.95
            win_z1 = base_z + floor_h - 0.85
            if win_z1 <= win_z0:
                continue
            # Continuous subtle recessed/proud glass band along wall
            add_box_to_bmesh(
                bm_glass,
                mx + nx * 0.08,
                my + ny * 0.08,
                win_z0,
                win_z1,
                win_len,
                0.14,
                angle,
            )

        # Vertical mullions along the wall every ~4.5 m
        mullion_count = max(1, int(edge_len // 4.5))
        for k in range(1, mullion_count):
            t = k / mullion_count
            px = x1 + dx * t + nx * 0.16
            py = y1 + dy * t + ny * 0.16
            add_box_to_bmesh(
                bm_mullion,
                px,
                py,
                0.8,
                0.8 + levels * floor_h,
                0.24,
                0.24,
                angle,
            )

    if len(bm_glass.verts) > 0:
        bm_glass.normal_update()
        mg = bpy.data.meshes.new(f"{name_slug}_Glass")
        bm_glass.to_mesh(mg)
        og = bpy.data.objects.new(f"{name_slug}_Glass", mg)
        og.data.materials.append(mat_glass)
        bpy.context.collection.objects.link(og)
    bm_glass.free()

    if len(bm_mullion.verts) > 0:
        bm_mullion.normal_update()
        mm = bpy.data.meshes.new(f"{name_slug}_Mullions")
        bm_mullion.to_mesh(mm)
        om = bpy.data.objects.new(f"{name_slug}_Mullions", mm)
        om.data.materials.append(mat_mullion)
        bpy.context.collection.objects.link(om)
    bm_mullion.free()


def create_road_ribbon(name, pts_2d, width, z, mat):
    if len(pts_2d) < 2:
        return None
    half = width * 0.5
    left_pts = []
    right_pts = []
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
    poly = left_pts + right_pts[::-1]
    return create_prism(name, poly, z - 0.04, z, mat)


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


def build_foliage_batch(positions, mat_trunk, mat_canopy, mat_palm):
    bm_trunks = bmesh.new()
    bm_canopies = bmesh.new()
    bm_palms = bmesh.new()

    for idx, (x, y, is_palm, scale) in enumerate(positions):
        if is_palm:
            # Tall slender palm trunk
            h = 7.5 * scale
            bmesh.ops.create_cone(
                bm_trunks,
                cap_ends=True,
                cap_tris=False,
                segments=6,
                radius1=0.22,
                radius2=0.12,
                depth=h,
                matrix=bmesh.ops.create_cone.__globals__["Matrix"].Translation((x, y, h * 0.5))
                if False
                else __import__("mathutils").Matrix.Translation((x, y, h * 0.5)),
            )
            # Radiating palm frond crown
            for f_idx in range(6):
                ang = (f_idx / 6.0) * math.tau + (idx * 0.3)
                fx = x + math.cos(ang) * 1.45 * scale
                fy = y + math.sin(ang) * 1.45 * scale
                add_box_to_bmesh(
                    bm_palms,
                    fx,
                    fy,
                    h - 0.25,
                    h + 0.15,
                    2.6 * scale,
                    0.55 * scale,
                    ang,
                )
        else:
            h = 3.2 * scale
            mat_t = __import__("mathutils").Matrix.Translation((x, y, h * 0.5))
            bmesh.ops.create_cone(
                bm_trunks,
                cap_ends=True,
                cap_tris=False,
                segments=6,
                radius1=0.26 * scale,
                radius2=0.17 * scale,
                depth=h,
                matrix=mat_t,
            )
            mat_c = __import__("mathutils").Matrix.Translation((x, y, h + 1.2 * scale)) @ __import__("mathutils").Matrix.Scale(0.75, 4, (0, 0, 1))
            bmesh.ops.create_icosphere(
                bm_canopies,
                subdivisions=1,
                radius=2.1 * scale,
                matrix=mat_c,
            )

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

    mat_terrain = make_material("CampusTerrain", (0.86, 0.89, 0.84, 1.0), 0.95)
    mat_turf = make_material("SportsTurf", (0.34, 0.58, 0.31, 1.0), 0.92)
    mat_court = make_material("TerracottaCourt", (0.76, 0.44, 0.29, 1.0), 0.85)
    mat_lawn = make_material("GardenLawn", (0.43, 0.65, 0.37, 1.0), 0.94)
    mat_plaza = make_material("StonePlaza", (0.82, 0.78, 0.71, 1.0), 0.86)

    mat_laterite = make_material("LateritePlinth", (0.55, 0.29, 0.21, 1.0), 0.85)
    mat_wall_acad = make_material("AcademicStucco", (0.95, 0.93, 0.88, 1.0), 0.72)
    mat_wall_other = make_material("CampusStucco", (0.88, 0.89, 0.83, 1.0), 0.78)
    mat_slab = make_material("ConcreteSlab", (0.70, 0.73, 0.78, 1.0), 0.62)
    mat_glass = make_material("ArchitecturalGlass", (0.16, 0.28, 0.40, 1.0), 0.14, metallic=0.35)
    mat_mullion = make_material("FacadeMullion", (0.90, 0.88, 0.82, 1.0), 0.70)
    mat_roof = make_material("TerracottaRoof", (0.74, 0.33, 0.21, 1.0), 0.65)
    mat_chapel_spire = make_material("ChapelSpire", (0.96, 0.95, 0.90, 1.0), 0.50)

    mat_road = make_material("CampusRoad", (0.28, 0.31, 0.36, 1.0), 0.88)
    mat_path = make_material("CampusFootpath", (0.80, 0.74, 0.65, 1.0), 0.88)
    mat_trunk = make_material("TreeTrunk", (0.38, 0.27, 0.19, 1.0), 0.92)
    mat_canopy = make_material("ShadeCanopy", (0.25, 0.48, 0.24, 1.0), 0.86)
    mat_palm = make_material("PalmFronds", (0.31, 0.56, 0.25, 1.0), 0.82)

    # Terrain base
    create_prism(
        "TerrainBase",
        [(-280, -280), (280, -280), (280, 280), (-280, 280)],
        -0.30,
        -0.02,
        mat_terrain,
    )

    area_polys = []
    for idx, area in enumerate(scene.get("areas", [])):
        poly = area["polygonM"]
        kind = area.get("kind", "grass")
        name = area.get("name", "")
        area_polys.append(poly)
        if kind == "pitch":
            mat = mat_court
            z1 = 0.05
        elif kind == "playground":
            mat = mat_turf
            z1 = 0.04
        elif kind == "outdoor_seating":
            mat = mat_plaza
            z1 = 0.06
        else:
            mat = mat_lawn
            z1 = 0.03
        create_prism(f"Area_{idx}_{kind}", poly, -0.04, z1, mat)
        if "Ground" in name:
            # Subtle perimeter track border around main SJEC ground
            create_prism(f"GroundBorder_{idx}", offset_polygon(poly, 2.2), -0.05, 0.02, mat_plaza)

    # Roads & footpaths
    for idx, road in enumerate(scene.get("roads", [])):
        is_path = road.get("highway") in ("footway", "path", "pedestrian", "steps")
        create_road_ribbon(
            f"Road_{idx}",
            road["pointsM"],
            road.get("width", 4.0),
            0.08 if is_path else 0.10,
            mat_path if is_path else mat_road,
        )

    # Buildings with full multi-story architectural detail
    building_polys = []
    for idx, b in enumerate(scene.get("buildings", [])):
        poly = b["polygonM"]
        building_polys.append(poly)
        levels = max(1, int(b.get("levels", 2)))
        floor_h = 3.8
        wall_top = 0.8 + levels * floor_h
        raw_name = b.get("name") or f"Building_{b.get('osmId', idx)}"
        name_slug = raw_name.replace(" ", "_")
        is_academic = "Academic" in name_slug or "Administrative" in name_slug or "Civil" in name_slug
        is_chapel = "Chapel" in name_slug

        # 1. Laterite plinth
        create_prism(f"{name_slug}_Plinth", offset_polygon(poly, 0.35), 0.0, 0.8, mat_laterite)

        # 2. Main architectural shaft
        create_prism(
            f"{name_slug}_Walls",
            poly,
            0.8,
            wall_top,
            mat_wall_acad if is_academic else mat_wall_other,
        )

        # 3. Recessed/glazing window ribbons & facade mullions
        add_facade_windows_and_mullions(name_slug, poly, levels, floor_h, mat_glass, mat_mullion)

        # 4. Crisp overhanging concrete floor-slab ledges
        slab_poly = offset_polygon(poly, 0.42)
        for lvl in range(1, levels + 1):
            z_slab = 0.8 + lvl * floor_h
            create_prism(f"{name_slug}_Slab_{lvl}", slab_poly, z_slab - 0.16, z_slab + 0.16, mat_slab)

        # 5. Roof: hipped terracotta roof + parapet (+ chapel spire or academic lift bulkhead)
        roof_poly = offset_polygon(poly, 0.55)
        create_prism(f"{name_slug}_Roof", roof_poly, wall_top + 0.15, wall_top + (3.2 if is_chapel else 2.0), mat_roof, top_inset=0.35)

        cx, cy = b["centerM"]
        if is_chapel:
            # Iconic Chapel bell spire
            spire_poly = [(cx - 1.4, cy - 1.4), (cx + 1.4, cy - 1.4), (cx + 1.4, cy + 1.4), (cx - 1.4, cy + 1.4)]
            create_prism(f"{name_slug}_Spire", spire_poly, wall_top + 2.5, wall_top + 8.0, mat_chapel_spire, top_inset=0.65)
        elif is_academic and levels >= 5:
            # Rooftop lift/staircase penthouse
            pent_poly = [(cx - 3.6, cy - 2.6), (cx + 3.6, cy - 2.6), (cx + 3.6, cy + 2.6), (cx - 3.6, cy + 2.6)]
            create_prism(f"{name_slug}_Penthouse", pent_poly, wall_top + 1.5, wall_top + 4.2, mat_slab)

    # Tropical shade trees + coconut palms
    rng = random.Random(2026)
    foliage = []
    for _ in range(150):
        tx = rng.uniform(-175, 175)
        ty = rng.uniform(-160, 175)
        if any(point_in_poly(tx, ty, bp) for bp in building_polys):
            continue
        if any(point_in_poly(tx, ty, ap) for ap in area_polys):
            continue
        is_palm = rng.random() < 0.35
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
    print(f"Exported architectural Blender 3D campus ({len(foliage)} trees/palms) to {OUT_GLB}")


if __name__ == "__main__":
    main()
