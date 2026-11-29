"""
SJEC ATLAS — Blender 5.x Architectural 3D Campus Generator
Generates a grounded, realistic St Joseph Engineering College (Vamanjoor) 3D GLB:
- Packed procedural PNG textures (Mangalore laterite courses, weathered clay tiles,
  mottled tropical lawn/red earth, asphalt & paver stones, textured plaster walls)
- All 20 exact WGS84 OSM buildings with overhanging hipped clay roofs, window louvers,
  rooftop solar arrays, Saint Pio Chapel spire + Cross, and Main Gate 4 entrance pylons
- Josarena Amphitheatre (8 terraced grass steps, 3 radial stone aisles, perimeter walls, stage)
- Sports Ground running track + football pitch, basketball & volleyball courts, white markings
- Dense shared-mesh instanced open-space tropical canopy & leaning coconut palms + garden shrubs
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


def make_procedural_image(name, size, pixel_fn):
    """Create and pack an RGBA image natively in Blender for crisp glTF PBR textures."""
    img = bpy.data.images.new(name=name, width=size, height=size, alpha=False)
    buf = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            r, g, b = pixel_fn(x, y, size)
            i = (y * size + x) * 4
            buf[i] = max(0.0, min(1.0, r))
            buf[i + 1] = max(0.0, min(1.0, g))
            buf[i + 2] = max(0.0, min(1.0, b))
            buf[i + 3] = 1.0
    img.pixels.foreach_set(buf)
    img.pack()
    return img


def make_textured_material(name, img, tint_rgba=(1.0, 1.0, 1.0, 1.0), uv_scale=0.12, roughness=0.86, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["B"].default_value = tint_rgba

    nt.links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex_node.inputs["Vector"])
    nt.links.new(tex_node.outputs["Color"], mix.inputs["A"])
    if bsdf:
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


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


def segment_intersection_parameter(a, b, c, d):
    rx, ry = b[0] - a[0], b[1] - a[1]
    sx, sy = d[0] - c[0], d[1] - c[1]
    cross = rx * sy - ry * sx
    if abs(cross) < 1e-8:
        return None
    qx, qy = c[0] - a[0], c[1] - a[1]
    t = (qx * sy - qy * sx) / cross
    u = (qx * ry - qy * rx) / cross
    if -1e-8 <= t <= 1.0 + 1e-8 and -1e-8 <= u <= 1.0 + 1e-8:
        return max(0.0, min(1.0, t))
    return None


def clip_polyline_to_campus(points, boundary, obstacles):
    """Keep road centerlines inside the campus, clear of grounds and buildings."""
    if len(points) < 2:
        return []
    rings = ([boundary] if len(boundary) >= 3 else []) + obstacles
    chunks = []
    chunk = []

    def flush():
        nonlocal chunk
        length = sum(math.dist(chunk[i - 1], chunk[i]) for i in range(1, len(chunk)))
        if len(chunk) >= 2 and length >= 4.5:
            chunks.append(chunk)
        chunk = []

    for index in range(1, len(points)):
        start, end = points[index - 1], points[index]
        params = [0.0, 1.0]
        for ring in rings:
            for edge in range(len(ring)):
                t = segment_intersection_parameter(start, end, ring[edge], ring[(edge + 1) % len(ring)])
                if t is not None:
                    params.append(t)
        params.sort()
        unique = []
        for t in params:
            if not unique or abs(t - unique[-1]) > 1e-6:
                unique.append(t)

        for p_i in range(1, len(unique)):
            t0, t1 = unique[p_i - 1], unique[p_i]
            if t1 - t0 < 1e-6:
                continue
            midpoint_t = (t0 + t1) * 0.5
            mx = start[0] + (end[0] - start[0]) * midpoint_t
            my = start[1] + (end[1] - start[1]) * midpoint_t
            inside_boundary = len(boundary) < 3 or point_in_poly(mx, my, boundary)
            blocked = any(point_in_poly(mx, my, polygon) for polygon in obstacles)
            if not inside_boundary or blocked:
                flush()
                continue

            segment_start = (start[0] + (end[0] - start[0]) * t0, start[1] + (end[1] - start[1]) * t0)
            segment_end = (start[0] + (end[0] - start[0]) * t1, start[1] + (end[1] - start[1]) * t1)
            if not chunk:
                chunk.append(segment_start)
            elif math.dist(chunk[-1], segment_start) > 0.1:
                flush()
                chunk.append(segment_start)
            if math.dist(chunk[-1], segment_end) > 0.1:
                chunk.append(segment_end)
    flush()
    return chunks


def build_josarena_amphitheatre(amphi, mat_stone, mat_turf, mat_stage, mat_wall):
    if not amphi:
        return
    cx, cy = amphi["centerM"]
    R = amphi.get("radius", 25.0)
    ang0 = math.radians(amphi.get("stageDirDeg", 225.0))
    tiers = 7
    span = math.radians(230)
    inner_radius = 9.8
    a_start = ang0 + math.pi - span * 0.5
    a_end = a_start + span

    def annular_sector(inner, outer, start, end, steps=32):
        pts = [(cx + outer * math.cos(start + i / steps * (end - start)), cy + outer * math.sin(start + i / steps * (end - start))) for i in range(steps + 1)]
        pts.extend((cx + inner * math.cos(start + i / steps * (end - start)), cy + inner * math.sin(start + i / steps * (end - start))) for i in range(steps, -1, -1))
        return pts

    # The promenade follows the open bowl instead of making an unrelated full circle.
    create_prism("Josarena_UpperPromenade", annular_sector(R + 0.15, R + 3.05, a_start, a_end), 0.02, 0.18, mat_stone)
    entry_angle = ang0
    entry_inner, entry_outer, half_width = R + 2.9, R + 10.5, 5.3
    entry = [
        (cx + entry_inner * math.cos(entry_angle - half_width / entry_inner), cy + entry_inner * math.sin(entry_angle - half_width / entry_inner)),
        (cx + entry_outer * math.cos(entry_angle - half_width / entry_outer), cy + entry_outer * math.sin(entry_angle - half_width / entry_outer)),
        (cx + entry_outer * math.cos(entry_angle + half_width / entry_outer), cy + entry_outer * math.sin(entry_angle + half_width / entry_outer)),
        (cx + entry_inner * math.cos(entry_angle + half_width / entry_inner), cy + entry_inner * math.sin(entry_angle + half_width / entry_inner)),
    ]
    create_prism("Josarena_PavedEntry", entry, 0.02, 0.15, mat_stone)

    dr = (R - inner_radius) / tiers
    for k in range(tiers):
        r_in = inner_radius + k * dr
        r_out = r_in + dr
        z_top = 0.28 + k * 0.56
        pts = []
        steps = 26
        for s in range(steps + 1):
            a = a_start + (s / steps) * span
            pts.append((cx + r_out * math.cos(a), cy + r_out * math.sin(a)))
        for s in range(steps, -1, -1):
            a = a_start + (s / steps) * span
            pts.append((cx + r_in * math.cos(a), cy + r_in * math.sin(a)))
        # Raised turf seating rows alternate with pale stone nosings and broad walkways.
        create_prism(f"Josarena_StoneTier_{k}", pts, 0.0, z_top, mat_stone)
        grass = annular_sector(r_in + 0.22, r_out - 0.34, a_start, a_end, steps)
        create_prism(f"Josarena_GrassSeat_{k}", grass, z_top, z_top + 0.08, mat_turf)

        # Pale rear tread remains visible between the grass and the next riser.
        rim = annular_sector(r_out - 0.31, r_out - 0.04, a_start, a_end, steps)
        create_prism(f"Josarena_StoneTread_{k}", rim, z_top + 0.08, z_top + 0.18, mat_stone)

    # Three stone radial walk aisles cutting through the tiers
    for t_aisle in (-0.55, 0.0, 0.55):
        a = ang0 + math.pi + t_aisle * span * 0.5
        for k in range(tiers):
            r_in = 8.5 + k * dr
            r_out = r_in + dr
            z_top = 0.28 + k * 0.56
            w_rad = 0.85 / (r_in + dr * 0.5)
            ap = [
                (cx + r_in * math.cos(a - w_rad), cy + r_in * math.sin(a - w_rad)),
                (cx + r_out * math.cos(a - w_rad), cy + r_out * math.sin(a - w_rad)),
                (cx + r_out * math.cos(a + w_rad), cy + r_out * math.sin(a + w_rad)),
                (cx + r_in * math.cos(a + w_rad), cy + r_in * math.sin(a + w_rad)),
            ]
            create_prism(f"Josarena_Aisle_{int((t_aisle+1)*10)}_{k}", ap, 0.0, z_top + 0.08, mat_stone)

    # Outer curved perimeter wall
    back_wall = []
    for s in range(29):
        a = a_start + (s / 28) * span
        back_wall.append((cx + (R - 0.1) * math.cos(a), cy + (R - 0.1) * math.sin(a)))
    for s in range(28, -1, -1):
        a = a_start + (s / 28) * span
        back_wall.append((cx + (R - 0.8) * math.cos(a), cy + (R - 0.8) * math.sin(a)))
    create_prism("Josarena_BackWall", back_wall, 0.0, 0.28 + tiers * 0.56 + 0.9, mat_wall)

    # A low semicircular stage and curved backdrop sit in the open end of the bowl.
    sx = cx + math.cos(ang0) * 5.0
    sy = cy + math.sin(ang0) * 5.0
    stage_start, stage_end, stage_r = ang0 + math.pi / 2, ang0 + math.pi * 1.5, 4.7
    stage_pts = [(sx + stage_r * math.cos(stage_start + i / 32 * (stage_end - stage_start)), sy + stage_r * math.sin(stage_start + i / 32 * (stage_end - stage_start))) for i in range(33)]
    stage_pts.append((sx + stage_r * math.cos(stage_start), sy + stage_r * math.sin(stage_start)))
    create_prism("Josarena_SemicircularStage", stage_pts, 0.08, 0.36, mat_stone)
    back_wall = annular_sector(4.55, 5.05, ang0 - math.pi / 2, ang0 + math.pi / 2, 24)
    # Shift the curved backdrop from the amphitheatre origin to the stage center.
    back_wall = [(x - cx + sx, y - cy + sy) for x, y in back_wall]
    create_prism("Josarena_CurvedStageBackdrop", back_wall, 0.0, 2.6, mat_stage)


def build_lush_foliage(positions, shrubs, mat_trunk, leaf_mats, mat_palm, shrub_mats):
    """Build instanced multi-lobe coastal trees, curved V-frond coconut palms, & garden shrubs."""
    # 4 natural spreading canopy prototypes
    lobe_sets = [
        [(0.0, 0.0, 0.40, 2.15), (1.15, 0.50, -0.10, 1.50), (-1.05, 0.60, -0.05, 1.45), (0.10, -1.05, 0.05, 1.38)],
        [(0.0, 0.0, 0.45, 2.00), (1.20, -0.25, 0.0, 1.55), (-1.15, 0.30, -0.05, 1.52)],
        [(0.0, 0.0, 0.30, 2.25), (0.85, 0.85, -0.15, 1.45), (-0.85, -0.75, 0.0, 1.45)],
        [(0.0, 0.0, 0.50, 1.95), (1.05, 0.40, 0.10, 1.40), (-0.95, 0.45, -0.12, 1.42), (0.0, -0.95, -0.10, 1.35)],
    ]
    crown_meshes = []
    for vi, lmat in enumerate(leaf_mats):
        bm = bmesh.new()
        for lx, ly, lz, lr in lobe_sets[vi % len(lobe_sets)]:
            m = Matrix.Translation((lx, ly, lz)) @ Matrix.Scale(0.72, 4, (0, 0, 1))
            bmesh.ops.create_icosphere(bm, subdivisions=1, radius=lr, matrix=m)
        bm.normal_update()
        mesh = bpy.data.meshes.new(f"Proto_Crown_{vi}")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(lmat)
        crown_meshes.append(mesh)

    # Organic slightly curved tree trunk prototype
    bm_t = bmesh.new()
    segs = 4
    r_bot, r_top = 0.28, 0.14
    rings = []
    for si in range(segs + 1):
        t = si / segs
        r_s = r_bot + (r_top - r_bot) * t
        lean = math.sin(t * math.pi * 0.5) * 0.14
        ring = []
        for ai in range(6):
            a = ai * math.tau / 6.0
            ring.append(bm_t.verts.new((lean + r_s * math.cos(a), r_s * math.sin(a), t)))
        rings.append(ring)
    for si in range(segs):
        for ai in range(6):
            aj = (ai + 1) % 6
            bm_t.faces.new([rings[si][ai], rings[si][aj], rings[si + 1][aj], rings[si + 1][ai]])
    bm_t.faces.new(rings[-1])
    bm_t.normal_update()
    trunk_mesh = bpy.data.meshes.new("Proto_Trunk")
    bm_t.to_mesh(trunk_mesh)
    bm_t.free()
    trunk_mesh.materials.append(mat_trunk)

    #Gracefully tapering arching coconut palm frond crown
    bm_p = bmesh.new()
    for k in range(11):
        ang = (k / 11.0) * math.tau + (k % 2) * 0.18
        ca, sa = math.cos(ang), math.sin(ang)
        frond_len = 4.2 + (k % 3) * 0.45
        droop = 1.25 + (k % 2) * 0.4
        pts = []
        n_seg = 5
        for si in range(n_seg + 1):
            t = si / n_seg
            dist = t * frond_len
            z = math.sin(t * math.pi * 0.55) * 1.15 - t * t * droop
            w = 0.68 * math.sin(math.pi * min(0.95, t + 0.08))
            cx_f, cy_f = dist * ca, dist * sa
            nx_f, ny_f = -sa * w, ca * w
            v_l = bm_p.verts.new((cx_f + nx_f, cy_f + ny_f, z - 0.16))
            v_m = bm_p.verts.new((cx_f, cy_f, z + 0.04))
            v_r = bm_p.verts.new((cx_f - nx_f, cy_f - ny_f, z - 0.16))
            pts.append((v_l, v_m, v_r))
        for si in range(n_seg):
            l0, m0, r0 = pts[si]
            l1, m1, r1 = pts[si + 1]
            bm_p.faces.new([l0, m0, m1, l1])
            bm_p.faces.new([m0, r0, r1, m1])
    bm_p.normal_update()
    palm_mesh = bpy.data.meshes.new("Proto_PalmCrown")
    bm_p.to_mesh(palm_mesh)
    bm_p.free()
    palm_mesh.materials.append(mat_palm)

    # Low garden shrub/bougainvillea bush prototype
    shrub_meshes = []
    for si, smat in enumerate(shrub_mats):
        bm_s = bmesh.new()
        bmesh.ops.create_icosphere(bm_s, subdivisions=1, radius=0.9, matrix=Matrix.Scale(0.65, 4, (0, 0, 1)))
        bm_s.normal_update()
        smesh = bpy.data.meshes.new(f"Proto_Shrub_{si}")
        bm_s.to_mesh(smesh)
        bm_s.free()
        smesh.materials.append(smat)
        shrub_meshes.append(smesh)

    col = bpy.context.collection
    for idx, (x, y, is_palm, scale, variant) in enumerate(positions):
        if is_palm:
            h = 8.6 * scale
            lean_ang = ((idx * 1.9) % math.tau)
            obj_t = bpy.data.objects.new(f"PalmT_{idx}", trunk_mesh)
            obj_t.location = (x, y, 0.0)
            obj_t.rotation_euler = (0.04, 0.04, lean_ang)
            obj_t.scale = (scale * 0.78, scale * 0.78, h)
            col.objects.link(obj_t)

            obj_p = bpy.data.objects.new(f"PalmC_{idx}", palm_mesh)
            obj_p.location = (x + math.cos(lean_ang) * 0.14 * scale, y + math.sin(lean_ang) * 0.14 * scale, h)
            obj_p.rotation_euler = (0.0, 0.0, (idx * 0.41) % math.tau)
            obj_p.scale = (scale * 0.85, scale * 0.85, scale * 0.85)
            col.objects.link(obj_p)
        else:
            h = 3.2 * scale
            obj_t = bpy.data.objects.new(f"TreeT_{idx}", trunk_mesh)
            obj_t.location = (x, y, 0.0)
            obj_t.rotation_euler = (0.0, 0.0, (idx * 0.7) % math.tau)
            obj_t.scale = (scale, scale, h)
            col.objects.link(obj_t)

            obj_c = bpy.data.objects.new(f"TreeC_{idx}", crown_meshes[variant % len(crown_meshes)])
            obj_c.location = (x, y, h + 1.15 * scale)
            obj_c.rotation_euler = (0.0, 0.0, (idx * 1.17) % math.tau)
            obj_c.scale = (scale, scale, scale)
            col.objects.link(obj_c)

    for idx, (sx, sy, s_scale, s_var) in enumerate(shrubs):
        obj_s = bpy.data.objects.new(f"Shrub_{idx}", shrub_meshes[s_var % len(shrub_meshes)])
        obj_s.location = (sx, sy, 0.42 * s_scale)
        obj_s.rotation_euler = (0.0, 0.0, (idx * 0.8) % math.tau)
        obj_s.scale = (s_scale, s_scale * 1.1, s_scale * 0.85)
        col.objects.link(obj_s)


def main():
    clear_scene()
    with open(SCENE_JSON, "r", encoding="utf-8") as f:
        scene = json.load(f)

    # Generate rich procedural textures packed right into the GLB (natural realistic weathering)
    def px_grass(x, y, s):
        n = math.sin(x * 0.14) * math.cos(y * 0.14) + 0.5 * math.sin(x * 0.42 + y * 0.37)
        r = 0.43 + 0.09 * n + (((x * 73 ^ y * 139) & 15) / 15.0 - 0.5) * 0.08
        g = 0.59 + 0.10 * n + (((x * 37 ^ y * 97) & 15) / 15.0 - 0.5) * 0.08
        b = 0.28 + 0.05 * n
        return (r, g, b)

    def px_laterite(x, y, s):
        row = (y // 16) % 2
        off = row * 16
        seam = (y % 16 < 2) or ((x + off) % 32 < 2)
        grain = (((x * 31 ^ y * 83) & 7) / 7.0 - 0.5) * 0.07
        if seam:
            return (0.36 + grain, 0.20 + grain * 0.5, 0.15)
        return (0.54 + grain, 0.27 + grain * 0.6, 0.19 + grain * 0.4)

    def px_tiles(x, y, s):
        row = (y // 12) % 2
        off = row * 8
        rib = math.sin(((x + off) % 16) / 16.0 * math.pi) * 0.08
        step = -0.10 if (y % 12 < 2) else 0.0
        var = (((x // 16 * 19 ^ y // 12 * 53) & 7) / 7.0 - 0.5) * 0.07
        return (0.72 + rib + step + var, 0.29 + rib * 0.5 + step * 0.6 + var * 0.4, 0.18 + rib * 0.3 + step * 0.4)

    def px_pavers(x, y, s):
        row = (y // 16) % 2
        off = row * 12
        seam = (y % 16 < 2) or ((x + off) % 24 < 2)
        v = (((x // 24 * 29 ^ y // 16 * 71) & 7) / 7.0 - 0.5) * 0.06
        if seam:
            return (0.65, 0.60, 0.54)
        return (0.85 + v, 0.80 + v, 0.72 + v)

    def px_asphalt(x, y, s):
        grain = (((x * 53 ^ y * 113) & 15) / 15.0 - 0.5) * 0.08
        return (0.28 + grain, 0.30 + grain, 0.34 + grain)

    img_grass = make_procedural_image("TexGrass", 128, px_grass)
    img_laterite = make_procedural_image("TexLaterite", 128, px_laterite)
    img_tiles = make_procedural_image("TexClayTiles", 128, px_tiles)
    img_pavers = make_procedural_image("TexPavers", 128, px_pavers)
    img_asphalt = make_procedural_image("TexAsphalt", 128, px_asphalt)

    mat_terrain = make_textured_material("CampusTerrain", img_grass, (1.02, 1.04, 0.96, 1.0), uv_scale=0.04, roughness=0.95)
    mat_campus_lawn = make_textured_material("CampusInnerLawn", img_grass, (0.94, 1.06, 0.92, 1.0), uv_scale=0.05, roughness=0.93)
    mat_laterite = make_textured_material("LateritePlinth", img_laterite, uv_scale=0.22, roughness=0.88)
    mat_roof_terracotta = make_textured_material("TerracottaRoof", img_tiles, uv_scale=0.24, roughness=0.72)
    mat_stone = make_textured_material("StonePlaza", img_pavers, uv_scale=0.18, roughness=0.86)
    mat_road = make_textured_material("CampusRoad", img_asphalt, uv_scale=0.20, roughness=0.90)
    mat_path = make_textured_material("CampusFootpath", img_pavers, (0.94, 0.90, 0.85, 1.0), uv_scale=0.22, roughness=0.88)

    mat_slab = make_material("ConcreteSlab", (0.79, 0.81, 0.83, 1.0), 0.65)
    mat_glass = make_material("ArchitecturalGlass", (0.14, 0.24, 0.33, 1.0), 0.12, metallic=0.45)
    mat_mullion = make_material("FacadeMullion", (0.92, 0.90, 0.85, 1.0), 0.72)
    mat_chapel_spire = make_material("ChapelSpire", (0.97, 0.96, 0.92, 1.0), 0.48)
    mat_solar = make_material("SolarArray", (0.09, 0.16, 0.30, 1.0), 0.22, metallic=0.48)
    mat_mark = make_material("WhiteCourtMarkings", (0.98, 0.99, 1.0, 1.0), 0.74)
    mat_amphi_turf = make_textured_material("AmphiTurf", img_grass, (0.88, 1.06, 0.88, 1.0), uv_scale=0.08, roughness=0.92)
    mat_amphi_wall = make_material("AmphiWall", (0.80, 0.76, 0.69, 1.0), 0.82)
    mat_monument = make_material("StatueMonument", (0.96, 0.95, 0.91, 1.0), 0.48)
    mat_pylon = make_material("MainGatePylon", (0.94, 0.91, 0.85, 1.0), 0.68)

    mat_trunk = make_material("TreeTrunk", (0.35, 0.26, 0.19, 1.0), 0.94)
    leaf_mats = [
        make_material("CanopyDeepMango", (0.17, 0.40, 0.19, 1.0), 0.88),
        make_material("CanopyRainTree", (0.24, 0.49, 0.22, 1.0), 0.86),
        make_material("CanopySunlitLeaf", (0.33, 0.56, 0.24, 1.0), 0.85),
        make_material("CanopyCoastalPine", (0.14, 0.34, 0.17, 1.0), 0.90),
    ]
    mat_palm = make_material("PalmFronds", (0.27, 0.52, 0.22, 1.0), 0.82)
    shrub_mats = [
        make_material("ShrubEmerald", (0.18, 0.48, 0.20, 1.0), 0.88),
        make_material("ShrubBougainvillea", (0.74, 0.21, 0.38, 1.0), 0.82),
    ]

    create_prism(
        "TerrainBase",
        [(-270, -230), (350, -230), (350, 400), (-270, 400)],
        -0.36,
        -0.06,
        mat_terrain,
    )
    if scene.get("boundaryM"):
        create_prism("CampusInnerLawn", scene["boundaryM"], -0.06, -0.01, mat_campus_lawn)

    # Grounds, courts, track, plazas, roundabout, St. Joseph Statue
    area_polys = []
    color_mats = {}
    for idx, area in enumerate(scene.get("areas", [])):
        poly = area["polygonM"]
        kind = area.get("kind", "grass")
        hex_c = area.get("color", "#22c55e")
        area_polys.append(poly)
        if kind == "football_pitch":
            mat = make_textured_material("SportsPitch", img_grass, (0.80, 1.04, 0.80, 1.0), uv_scale=0.06, roughness=0.92)
        elif kind == "manicured_lawn":
            mat = make_textured_material("RoundaboutLawn", img_grass, (0.85, 1.08, 0.84, 1.0), uv_scale=0.10, roughness=0.90)
        elif kind == "plaza_pavement":
            mat = mat_stone
        elif kind == "running_track":
            mat = make_material("RunningTrackClay", (0.64, 0.31, 0.22, 1.0), 0.92)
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

    for idx, mk in enumerate(scene.get("marks", [])):
        pts = mk.get("pointsM", [])
        if len(pts) >= 2:
            create_ribbon(f"CourtMark_{idx}", pts, max(0.35, mk.get("width", 1.2) * 0.42), 0.08, 0.11, mat_mark)

    amphi = scene.get("amphi")
    build_josarena_amphitheatre(amphi, mat_stone, mat_amphi_turf, mat_amphi_wall, mat_amphi_wall)

    track_and_pitch = [
        area["polygonM"] for area in scene.get("areas", [])
        if area.get("kind") in ("running_track", "football_pitch")
    ]
    building_obstacles = [
        building["polygonM"] for building in scene.get("buildings", [])
        if building.get("id") != "bldg-main-gate"
    ]
    amphi_obstacle = []
    if amphi:
        amphi_obstacle = [
            (amphi["centerM"][0] + math.cos(i * math.tau / 64) * amphi.get("radius", 20.5),
             amphi["centerM"][1] + math.sin(i * math.tau / 64) * amphi.get("radius", 20.5))
            for i in range(64)
        ]
    road_obstacles = track_and_pitch + building_obstacles + ([amphi_obstacle] if amphi_obstacle else [])
    campus_boundary = scene.get("boundaryM", [])
    road_segments = []
    for idx, road in enumerate(scene.get("roads", [])):
        width = road.get("width", 4.0)
        is_path = road.get("isPedestrian") or road.get("highway") in ("footway", "path", "pedestrian", "steps")
        clipped_paths = clip_polyline_to_campus(road.get("pointsM", []), campus_boundary, road_obstacles)
        for path_idx, pts in enumerate(clipped_paths):
            for s_i in range(len(pts) - 1):
                road_segments.append((pts[s_i][0], pts[s_i][1], pts[s_i + 1][0], pts[s_i + 1][1], width * 0.5 + 2.2))
            suffix = f"_{path_idx}" if len(clipped_paths) > 1 else ""
            if not is_path:
                # Subtle warm laterite road shoulder verge under asphalt drives.
                create_ribbon(f"Verge_{idx}{suffix}", pts, width + 1.4, 0.01, 0.04, mat_laterite)
            create_ribbon(f"Road_{idx}{suffix}", pts, width, 0.05, 0.09 if is_path else 0.12, mat_path if is_path else mat_road)

    building_polys = []
    building_bboxes = []
    building_heights = {}
    for idx, b in enumerate(scene.get("buildings", [])):
        poly = b["polygonM"]
        building_polys.append(poly)
        bx0, by0, bx1, by1 = bbox_of(poly)
        building_bboxes.append((bx0 - 3.8, by0 - 3.8, bx1 + 3.8, by1 + 3.8, poly))

        levels = max(1, int(b.get("levels", 2)))
        floor_h = 3.8
        wall_top = 0.8 + levels * floor_h
        building_heights[b["id"]] = wall_top

        name_slug = (b.get("short") or b.get("name") or f"Bld_{idx}").replace(" ", "_").replace("-", "_")
        # Warm earthy Mangalore architectural plaster walls
        w_col = b.get("wallColor", "#e8e3d6")
        if b.get("category") == "academic":
            w_col = "#ebe6da"
        r_col = b.get("roofColor", "#852b1b")
        if w_col not in color_mats:
            color_mats[w_col] = make_material(f"Wall_{w_col.lstrip('#')}", hex_to_rgba(w_col), 0.78)
        if r_col not in color_mats:
            color_mats[r_col] = make_material(f"Roof_{r_col.lstrip('#')}", hex_to_rgba(r_col), 0.68)
        mat_wall = color_mats[w_col]
        mat_roof = mat_roof_terracotta if b.get("roofShape") in ("gabled", "hipped", "pyramidal", "cruciform") else color_mats[r_col]

        is_parking = b["id"] == "bldg-parking-pavilion"
        is_chapel = b["id"] == "bldg-chapel"
        is_gate = b["id"] == "bldg-main-gate"
        is_admin = b["id"] == "bldg-admin"
        is_cafe = b["id"] in ("bldg-cafeteria", "bldg-lassi-mech")
        is_flat_solar = b.get("roofShape") in ("flat_solar", "flat", "terraced")

        if is_gate:
            # Architectural SJEC Main Entrance Archway + Pylons spanning Road 20/21 heading to Admin Block
            cx, cy = b["centerM"]
            ux, uy = 0.8775, -0.4795  # Along road toward Administrative Block Roundabout
            px, py = 0.4795, 0.8775   # Perpendicular across entry & exit lanes

            def gate_rect(along_c, perp_c, along_hw, perp_hw):
                ox = cx + along_c * ux + perp_c * px
                oy = cy + along_c * uy + perp_c * py
                return [
                    (ox - along_hw * ux - perp_hw * px, oy - along_hw * uy - perp_hw * py),
                    (ox + along_hw * ux - perp_hw * px, oy + along_hw * uy - perp_hw * py),
                    (ox + along_hw * ux + perp_hw * px, oy + along_hw * uy + perp_hw * py),
                    (ox - along_hw * ux + perp_hw * px, oy - along_hw * uy + perp_hw * py),
                ]

            # 4 Tall entrance pylons straddling the divided dual carriageway (roadway stays clear!)
            for pi, p_off in enumerate((-8.2, -5.0, 5.0, 8.2)):
                create_prism(f"GatePylonPlinth_{pi}", gate_rect(0.0, p_off, 0.72, 0.72), 0.0, 1.0, mat_laterite)
                create_prism(f"GatePylonShaft_{pi}", gate_rect(0.0, p_off, 0.56, 0.56), 1.0, 6.2, mat_pylon)
                create_prism(f"GatePylonCap_{pi}", gate_rect(0.0, p_off, 0.70, 0.70), 6.2, 6.8, mat_roof_terracotta)

            # Central median lane divider island
            create_prism("GateMedianDivider", gate_rect(0.0, 0.0, 3.2, 0.42), 0.0, 0.95, mat_laterite)

            # Overhead SJEC Entrance Arch Fascia & Terracotta Gable Crown (clearance >= 5.2m)
            create_prism("GateArchLintel", gate_rect(0.0, 0.0, 1.05, 9.1), 5.2, 6.45, mat_pylon)
            create_prism("GateArchFascia", gate_rect(0.0, 0.0, 1.15, 9.3), 5.65, 6.05, mat_roof_terracotta)
            create_prism("GateArchCrown", gate_rect(0.0, 0.0, 1.45, 9.7), 6.45, 8.15, mat_roof_terracotta, top_inset=0.45)

            # Security Guardhouse Booth tucked neatly on SW road shoulder (-10.8m perp)
            create_prism("GateGuardPlinth", gate_rect(1.4, -10.8, 2.2, 1.7), 0.0, 0.55, mat_laterite)
            create_prism("GateGuardWalls", gate_rect(1.4, -10.8, 1.9, 1.45), 0.55, 3.4, mat_pylon)
            create_prism("GateGuardGlass", gate_rect(1.4, -10.8, 1.98, 1.52), 1.5, 2.6, mat_glass)
            create_prism("GateGuardRoof", gate_rect(1.4, -10.8, 2.45, 1.95), 3.4, 4.45, mat_roof_terracotta, top_inset=0.45)
            continue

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
        elif is_cafe:
            # Inviting wrap-around serving counter glass band & wide shady porch eaves for campus cafes
            create_prism(f"{name_slug}_CafeGlass", offset_polygon(poly, 0.08), 1.4, 2.95, mat_glass)
            create_prism(f"{name_slug}_CafePorchEaves", offset_polygon(poly, 1.15), wall_top - 0.15, wall_top + 0.18, mat_slab)

        slab_poly = offset_polygon(poly, 0.40)
        for lvl in range(1, levels + 1):
            z_slab = 0.8 + lvl * floor_h
            create_prism(f"{name_slug}_Slab_{lvl}", slab_poly, z_slab - 0.14, z_slab + 0.14, mat_slab)

        roof_poly = offset_polygon(poly, 0.72)
        if is_flat_solar:
            create_prism(f"{name_slug}_Parapet", offset_polygon(poly, 0.40), wall_top + 0.12, wall_top + 1.1, mat_slab)
        else:
            create_prism(f"{name_slug}_Roof", roof_poly, wall_top + 0.14, wall_top + (3.4 if is_chapel else 2.5), mat_roof, top_inset=0.42)

        cx, cy = b["centerM"]
        if is_chapel:
            # A small classical portico makes the sanctuary read as a chapel at campus scale.
            for ci, dx in enumerate((-3.2, 0.0, 3.2)):
                create_prism(f"{name_slug}_EntryColumn_{ci}", [(cx + dx - 0.24, cy - 13.6), (cx + dx + 0.24, cy - 13.6), (cx + dx + 0.24, cy - 13.12), (cx + dx - 0.24, cy - 13.12)], 0.8, 4.2, mat_pylon)
            create_prism(f"{name_slug}_EntryCanopy", [(cx - 4.2, cy - 14.3), (cx + 4.2, cy - 14.3), (cx + 4.2, cy - 12.7), (cx - 4.2, cy - 12.7)], 4.2, 4.75, mat_roof_terracotta)
            spire_poly = [(cx - 1.6, cy - 1.6), (cx + 1.6, cy - 1.6), (cx + 1.6, cy + 1.6), (cx - 1.6, cy + 1.6)]
            create_prism(f"{name_slug}_Spire", spire_poly, wall_top + 2.5, wall_top + 9.2, mat_chapel_spire, top_inset=0.65)
            # Crisp White Cross atop Saint Pio Chapel bell tower
            create_prism(f"{name_slug}_CrossV", [(cx - 0.25, cy - 0.25), (cx + 0.25, cy - 0.25), (cx + 0.25, cy + 0.25), (cx - 0.25, cy + 0.25)], wall_top + 9.2, wall_top + 13.5, mat_chapel_spire)
            create_prism(f"{name_slug}_CrossH", [(cx - 1.35, cy - 0.22), (cx + 1.35, cy - 0.22), (cx + 1.35, cy + 0.22), (cx - 1.35, cy + 0.22)], wall_top + 11.4, wall_top + 11.9, mat_chapel_spire)
        elif is_admin:
            # A deep shaded portico and broad entry stairs face the statue circle.
            front = None
            for edge in range(len(poly)):
                p0, p1 = poly[edge], poly[(edge + 1) % len(poly)]
                score = (p0[1] + p1[1]) * 0.5
                if front is None or score < front[0]:
                    front = (score, p0, p1)
            if front:
                _, p0, p1 = front
                ex, ey = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
                dx, dy = p1[0] - p0[0], p1[1] - p0[1]
                edge_len = math.hypot(dx, dy) or 1.0
                tx, ty = dx / edge_len, dy / edge_len
                nx, ny = ex - cx, ey - cy
                n_len = math.hypot(nx, ny) or 1.0
                nx, ny = nx / n_len, ny / n_len
                portico_width = min(17.0, edge_len + 1.8)

                def admin_entry_rect(length, depth, along=0.0, outward=0.0):
                    pcx, pcy = ex + tx * along + nx * outward, ey + ty * along + ny * outward
                    return [
                        (pcx - tx * length * 0.5 - nx * depth * 0.5, pcy - ty * length * 0.5 - ny * depth * 0.5),
                        (pcx + tx * length * 0.5 - nx * depth * 0.5, pcy + ty * length * 0.5 - ny * depth * 0.5),
                        (pcx + tx * length * 0.5 + nx * depth * 0.5, pcy + ty * length * 0.5 + ny * depth * 0.5),
                        (pcx - tx * length * 0.5 + nx * depth * 0.5, pcy - ty * length * 0.5 + ny * depth * 0.5),
                    ]

                for step in range(4):
                    create_prism(
                        f"{name_slug}_EntryStep_{step}",
                        admin_entry_rect(portico_width + 1.0, 0.9, outward=0.85 + step * 0.9),
                        0.36 - step * 0.11,
                        0.52 - step * 0.11,
                        mat_stone,
                    )
                for pi, along in enumerate((-portico_width * 0.41, -portico_width * 0.14, portico_width * 0.14, portico_width * 0.41)):
                    create_prism(f"{name_slug}_PorticoBase_{pi}", admin_entry_rect(1.05, 1.05, along, 1.55), 0.8, 1.15, mat_laterite)
                    create_prism(f"{name_slug}_PorticoColumn_{pi}", admin_entry_rect(0.68, 0.68, along, 1.55), 1.15, 4.85, mat_pylon)
                    create_prism(f"{name_slug}_PorticoCapital_{pi}", admin_entry_rect(1.0, 1.0, along, 1.55), 4.65, 5.05, mat_laterite)
                create_prism(f"{name_slug}_EntryCanopy", admin_entry_rect(portico_width + 2.0, 6.6, outward=2.9), 4.85, 5.38, mat_roof_terracotta)
                create_prism(f"{name_slug}_EntryFascia", admin_entry_rect(portico_width + 2.0, 0.42, outward=5.55), 4.2, 4.9, mat_laterite)
                create_prism(f"{name_slug}_EntryGlazing", admin_entry_rect(portico_width * 0.5, 0.18, outward=0.12), 0.8, 3.9, mat_glass)

            # A glazed dome crowns the administrative headquarters.
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.0, location=(cx, cy, wall_top + 1.7))
            dome = bpy.context.object
            dome.name = f"{name_slug}_GlassDome"
            dome.scale = (7.4, 7.4, 3.5)
            dome.data.materials.append(mat_glass)
            dome.display_type = 'TEXTURED'
            bpy.ops.mesh.primitive_torus_add(major_radius=7.1, minor_radius=0.2, major_segments=32, minor_segments=8, location=(cx, cy, wall_top + 0.18))
            bpy.context.object.name = f"{name_slug}_DomeRim"
            bpy.context.object.data.materials.append(mat_mullion)
            bpy.ops.mesh.primitive_torus_add(major_radius=3.92, minor_radius=0.17, major_segments=64, minor_segments=10, location=(-45.57, -6.68, 0.2))
            bpy.context.object.name = "Admin_StJosephCircle_Curb"
            bpy.context.object.data.materials.append(mat_laterite)
        elif levels >= 5:
            pent_poly = [(cx - 3.6, cy - 2.6), (cx + 3.6, cy - 2.6), (cx + 3.6, cy + 2.6), (cx - 3.6, cy + 2.6)]
            create_prism(f"{name_slug}_Penthouse", pent_poly, wall_top + 0.8, wall_top + 3.6, mat_slab)

    # Open-air parking beside the substation, drawn at exactly twice its footprint area.
    substation = next((b for b in scene.get("buildings", []) if b["id"] == "bldg-substation"), None)
    if substation:
        sx, sy = substation["centerM"]
        lot = [(sx + 31, sy - 19.09), (sx + 70.45, sy - 19.09), (sx + 70.45, sy + 19.09), (sx + 31, sy + 19.09)]
        create_prism("SubstationParkingLot", lot, 0.16, 0.28, mat_road)
        for bay in range(1, 7):
            x = sx + 31 + bay * (39.45 / 7)
            create_ribbon(f"SubstationParkingBay_{bay}", [(x, sy - 18.1), (x, sy + 18.1)], 0.12, 0.29, 0.34, mat_mark)

    # A simple two-post pedestrian/vehicle gate beside the stationery shop.
    stationery = next((b for b in scene.get("buildings", []) if b["id"] == "bldg-canteen"), None)
    if stationery:
        gx, gy = stationery["centerM"]
        for side in (-1, 1):
            x = gx + side * 5.5
            create_prism(f"StationeryGatePost_{side}", [(x - 0.32, gy - 0.32), (x + 0.32, gy - 0.32), (x + 0.32, gy + 0.32), (x - 0.32, gy + 0.32)], 0.0, 2.8, mat_pylon)
        create_ribbon("StationeryGateBar", [(gx - 5.2, gy), (gx + 5.2, gy)], 0.16, 1.35, 1.55, mat_mullion)

    for idx, rp in enumerate(scene.get("roofParts", [])):
        poly = rp["polygonM"]
        bid = rp.get("buildingId", "")
        # AB-II and AB-III get current runtime roofs; avoid exporting stale duplicates.
        if bid in ("bldg-ab2", "bldg-ab3"):
            continue
        z0 = building_heights.get(bid, rp.get("baseHeight", 8.0)) + 0.9
        z1 = z0 + max(0.35, min(2.4, rp.get("height", 1.0)))
        col = rp.get("roofColor", "#0f172a")
        is_solar = "solar" in (rp.get("name") or "").lower() or col == "#0f172a"
        mat = mat_solar if is_solar else (color_mats[col] if col in color_mats else mat_roof_terracotta)
        create_prism(f"RoofPart_{idx}", poly, z0, z1, mat, top_inset=0.18 if not is_solar else 0.0)

    # Multi-floor covered skybridge pathway connecting Administrative Block to Academic Block I
    # Runs from Admin south bay (-49.0, -2.5) to AB-I north bay (-58.5, -19.2) on every floor until AB-I ends
    bx0, by0 = -49.0, -2.5
    bx1, by1 = -58.5, -19.2
    bdx, bdy = bx1 - bx0, by1 - by0
    blen = math.hypot(bdx, bdy)
    bux, buy = bdx / blen, bdy / blen
    bpx, bpy = -buy, bux
    bhw = 2.15  # 4.3m wide multi-floor skybridge corridor
    bridge_poly = [
        (bx0 - bpx * bhw, by0 - bpy * bhw),
        (bx1 - bpx * bhw, by1 - bpy * bhw),
        (bx1 + bpx * bhw, by1 + bpy * bhw),
        (bx0 + bpx * bhw, by0 + bpy * bhw),
    ]
    bridge_floor_poly = offset_polygon(bridge_poly, 0.25)
    create_prism("Admin_AB1_Pathway_GroundWalk", offset_polygon(bridge_poly, 0.35), 0.0, 0.25, mat_stone)
    # 4 connected floor tiers (LG, UG, 1st, 2nd — stopping cleanly below AB-I's 4th Floor Sanjosh Hall / roof)
    for lvl in range(0, 4):
        zf0 = 0.8 + lvl * 3.8
        zf1 = zf0 + 3.8
        create_prism(f"Admin_AB1_Pathway_Glaze_{lvl}", bridge_poly, zf0 + 0.35, zf1 - 0.15, mat_glass)
        create_prism(f"Admin_AB1_Pathway_Slab_{lvl}", bridge_floor_poly, zf1 - 0.15, zf1 + 0.16, mat_slab)
    create_prism("Admin_AB1_Pathway_BaseDeck", bridge_floor_poly, 0.65, 0.96, mat_slab)
    create_prism("Admin_AB1_Pathway_Roof", offset_polygon(bridge_poly, 0.45), 16.0, 17.6, mat_roof_terracotta, top_inset=0.35)
    for t_frac in (0.28, 0.72):
        px = bx0 + bdx * t_frac
        py = by0 + bdy * t_frac
        for s_off in (-1.65, 1.65):
            cx_p = px + bpx * s_off
            cy_p = py + bpy * s_off
            create_prism(
                f"Admin_AB1_Pier_{int(t_frac*100)}_{int(s_off*10)}",
                [(cx_p - 0.28, cy_p - 0.28), (cx_p + 0.28, cy_p - 0.28), (cx_p + 0.28, cy_p + 0.28), (cx_p - 0.28, cy_p + 0.28)],
                0.0, 16.0, mat_mullion,
            )
    b_pbox = bbox_of(bridge_poly)
    building_bboxes.append((b_pbox[0] - 2.5, b_pbox[1] - 2.5, b_pbox[2] + 2.5, b_pbox[3] + 2.5, bridge_poly))

    # Dense lush planting filling every non-road/non-court open space + bougainvillea courtyard shrubs
    area_bboxes = [(*bbox_of(ap), ap) for ap in area_polys]
    rng = random.Random(2026)
    foliage = []
    shrubs = []
    amphi_cx, amphi_cy = amphi["centerM"] if amphi else (9999, 9999)
    amphi_r = (amphi.get("radius", 25.0) + 5.0) if amphi else 0

    def is_blocked(tx, ty):
        if math.hypot(tx - amphi_cx, ty - amphi_cy) < amphi_r:
            return True
        for bx0, by0, bx1, by1, bp in building_bboxes:
            if bx0 <= tx <= bx1 and by0 <= ty <= by1 and near_poly(tx, ty, bp, 3.8):
                return True
        for ax0, ay0, ax1, ay1, ap in area_bboxes:
            if ax0 - 2.5 <= tx <= ax1 + 2.5 and ay0 - 2.5 <= ty <= ay1 + 2.5 and near_poly(tx, ty, ap, 2.0):
                return True
        for x1, y1, x2, y2, clearance in road_segments:
            if dist_point_to_seg(tx, ty, x1, y1, x2, y2) < clearance:
                return True
        for fx, fy, *_ in foliage:
            if math.hypot(tx - fx, ty - fy) < 4.0:
                return True
        return False

    y_cur = -195.0
    while y_cur <= 360.0:
        x_cur = -238.0 + rng.uniform(0.0, 3.5)
        while x_cur <= 318.0:
            tx = x_cur + rng.uniform(-2.0, 2.0)
            ty = y_cur + rng.uniform(-2.0, 2.0)
            in_core_quad = -65 <= tx <= 95 and -50 <= ty <= 88
            keep_prob = 0.58 if in_core_quad else 0.94
            if rng.random() < keep_prob and not is_blocked(tx, ty):
                is_palm = rng.random() < (0.36 if in_core_quad else 0.24)
                scale = rng.uniform(0.85, 1.25) if in_core_quad else rng.uniform(0.95, 1.50)
                foliage.append((tx, ty, is_palm, scale, rng.randint(0, 3)))
            x_cur += 6.8
        y_cur += 6.4

    # Accent flowering & emerald shrubs lining Roundabout, Chapel & Entrance gardens
    for si in range(90):
        sx = rng.uniform(-90, 95)
        sy = rng.uniform(-45, 95)
        if not is_blocked(sx, sy):
            shrubs.append((sx, sy, rng.uniform(0.75, 1.2), 1 if rng.random() < 0.25 else 0))

    build_lush_foliage(foliage, shrubs, mat_trunk, leaf_mats, mat_palm, shrub_mats)

    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
    )
    print(f"Exported textured realistic 3D campus ({len(scene.get('buildings', []))} buildings, {len(foliage)} trees/palms, {len(shrubs)} shrubs) to {OUT_GLB}")


if __name__ == "__main__":
    main()
