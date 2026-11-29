"""
SJEC ATLAS — Blender 5.x Procedural 3D Campus Generator
Generates public/models/sjec-campus.glb from OpenStreetMap (ODbL) footprints in
public/data/sjec-campus-3d-scene.json.

Includes:
- Campus terrain + OSM leisure/landuse lawns
- Paved campus roads & warm laterite footpaths
- Multi-story buildings with laterite plinths, cream/sage stucco walls,
  floor-slab bands, and pitched terracotta roofs
- Low-poly tropical trees around campus plazas

Run headless:
  blender -b --python scripts/blender_build_campus.py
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


def create_extruded_polygon(name, pts_2d, z0, z1, mat, roof_inset=0.0):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = pts_2d[:-1] if len(pts_2d) > 3 and pts_2d[0] == pts_2d[-1] else pts_2d
    if len(pts) < 3:
        return None
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    verts_bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    if roof_inset > 0.0:
        verts_top = [
            bm.verts.new((cx + (x - cx) * (1.0 - roof_inset), cy + (y - cy) * (1.0 - roof_inset), z1))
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
    return create_extruded_polygon(name, poly, z - 0.04, z, mat)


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


def add_tree(idx, x, y, mat_trunk, mat_canopy):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.28, radius2=0.18, depth=3.2
    )
    for v in bm.verts:
        v.co.x += x
        v.co.y += y
        v.co.z += 1.6
    mesh_t = bpy.data.meshes.new(f"Trunk_{idx}")
    bm.to_mesh(mesh_t)
    bm.free()
    obj_t = bpy.data.objects.new(f"Trunk_{idx}", mesh_t)
    obj_t.data.materials.append(mat_trunk)
    bpy.context.collection.objects.link(obj_t)

    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=2.1)
    for v in bm_c.verts:
        v.co.x += x
        v.co.y += y
        v.co.z = v.co.z * 0.72 + 4.0
    mesh_c = bpy.data.meshes.new(f"Canopy_{idx}")
    bm_c.to_mesh(mesh_c)
    bm_c.free()
    obj_c = bpy.data.objects.new(f"Canopy_{idx}", mesh_c)
    obj_c.data.materials.append(mat_canopy)
    bpy.context.collection.objects.link(obj_c)


def main():
    clear_scene()
    with open(SCENE_JSON, "r", encoding="utf-8") as f:
        scene = json.load(f)

    mat_terrain = make_material("CampusTerrain", (0.87, 0.89, 0.85, 1.0), 0.96)
    mat_grass = make_material("CampusGrass", (0.64, 0.77, 0.56, 1.0), 0.95)
    mat_laterite = make_material("LateritePlinth", (0.54, 0.29, 0.22, 1.0), 0.85)
    mat_wall_acad = make_material("AcademicStucco", (0.94, 0.92, 0.86, 1.0), 0.76)
    mat_wall_other = make_material("CampusStucco", (0.85, 0.87, 0.81, 1.0), 0.80)
    mat_ledge = make_material("SlabLedge", (0.44, 0.49, 0.56, 1.0), 0.65)
    mat_roof = make_material("TerracottaRoof", (0.74, 0.34, 0.22, 1.0), 0.68)
    mat_road = make_material("CampusRoad", (0.31, 0.34, 0.39, 1.0), 0.90)
    mat_path = make_material("CampusFootpath", (0.78, 0.73, 0.65, 1.0), 0.90)
    mat_trunk = make_material("TreeTrunk", (0.40, 0.29, 0.20, 1.0), 0.92)
    mat_canopy = make_material("TropicalCanopy", (0.29, 0.52, 0.27, 1.0), 0.88)

    # Base terrain slab
    create_extruded_polygon(
        "TerrainBase",
        [(-280, -280), (280, -280), (280, 280), (-280, 280)],
        -0.25,
        -0.02,
        mat_terrain,
    )

    # Campus areas (grounds / greenery)
    for idx, area in enumerate(scene.get("areas", [])):
        create_extruded_polygon(
            f"Area_{idx}_{area.get('kind', 'green')}",
            area["polygonM"],
            -0.04,
            0.03,
            mat_grass,
        )

    # Roads & footpaths
    for idx, road in enumerate(scene.get("roads", [])):
        is_path = road.get("highway") in ("footway", "path", "pedestrian", "steps")
        create_road_ribbon(
            f"Road_{idx}",
            road["pointsM"],
            road.get("width", 4.0),
            0.07 if is_path else 0.09,
            mat_path if is_path else mat_road,
        )

    # Buildings
    building_polys = []
    for idx, b in enumerate(scene.get("buildings", [])):
        poly = b["polygonM"]
        building_polys.append(poly)
        levels = max(1, int(b.get("levels", 2)))
        floor_h = 3.8
        total_h = levels * floor_h
        name_slug = (b.get("name") or f"Building_{b.get('osmId', idx)}").replace(" ", "_")
        is_academic = "Academic" in name_slug or "Administrative" in name_slug or "Civil" in name_slug

        create_extruded_polygon(f"{name_slug}_Plinth", poly, 0.0, 0.75, mat_laterite)
        create_extruded_polygon(
            f"{name_slug}_Walls",
            poly,
            0.75,
            total_h,
            mat_wall_acad if is_academic else mat_wall_other,
        )
        for lvl in range(1, levels):
            z_ledge = lvl * floor_h
            create_extruded_polygon(f"{name_slug}_Slab_{lvl}", poly, z_ledge - 0.12, z_ledge + 0.12, mat_ledge)
        # Beveled/hipped terracotta roof
        create_extruded_polygon(f"{name_slug}_Roof", poly, total_h, total_h + 1.5, mat_roof, roof_inset=0.22)

    # Deterministic tropical trees around campus lawns (avoiding building footprints)
    rng = random.Random(42)
    tree_idx = 0
    for _ in range(90):
        tx = rng.uniform(-170, 170)
        ty = rng.uniform(-150, 170)
        if any(point_in_poly(tx, ty, bp) for bp in building_polys):
            continue
        add_tree(tree_idx, tx, ty, mat_trunk, mat_canopy)
        tree_idx += 1

    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    print(f"Exported Blender 3D campus ({tree_idx} trees) to {OUT_GLB}")


if __name__ == "__main__":
    main()
