"""Create a low-poly Amman downtown GLB from the accompanying OSM extract.

Run from the repository root with:
  blender --background --python scripts/build_amman_osm.py

The extract is ODbL-licensed and must be distributed with attribution.
"""
import bpy
import bmesh
import gzip
import json
import math
import os
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM_PATH = os.path.join(ROOT, "assets", "source", "amman_downtown.osm.gz")
OUT_GLB = os.path.join(ROOT, "public", "assets", "amman_downtown.glb")
OUT_JSON = os.path.join(ROOT, "src", "data", "amman_osm_colliders.json")

# OpenStreetMap extract bounds: downtown Amman around the Roman Theatre.
ANCHOR_LAT = 31.9515
ANCHOR_LON = 35.9393
SCALE = 0.35  # game units per metre
WORLD_Z_ANCHOR = -68.0

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.materials):
    for block in list(datablocks):
        if block.users == 0:
            datablocks.remove(block)

def material(name, color, roughness=0.9):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.roughness = roughness
    return mat

stone_mats = [
    material("Amman limestone", (0.72, 0.66, 0.54)),
    material("Warm limestone", (0.79, 0.72, 0.59)),
    material("Pale stone", (0.84, 0.78, 0.66)),
    material("Aged stone", (0.65, 0.60, 0.51)),
]
road_mat = material("Asphalt roads", (0.20, 0.21, 0.21))

def xy(lat, lon):
    north_m = (lat - ANCHOR_LAT) * 111320.0
    east_m = (lon - ANCHOR_LON) * 111320.0 * math.cos(math.radians(ANCHOR_LAT))
    return east_m * SCALE, north_m * SCALE

def ground_y(x, local_z):
    z = local_z + WORLD_Z_ANCHOR
    if z > -20 and z < 30 and abs(x) < 35:
        return 2.2
    if z >= 30 and z < 55:
        return 2.2 * (1.0 - (z - 30) / 25.0)
    if z <= -20 and z > -38:
        return 2.2 * (1.0 - (-20 - z) / 18.0)
    return 0.0

def clip_segment(a, b, limit=108.0):
    """Clip long OSM ways at the export tile edge so roads stay in the level."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    t0, t1 = 0.0, 1.0
    for p, q in ((-dx, a[0] + limit), (dx, limit - a[0]),
                 (-dz, a[1] + limit), (dz, limit - a[1])):
        if abs(p) < 1e-9:
            if q < 0:
                return None
            continue
        t = q / p
        if p < 0:
            t0 = max(t0, t)
        else:
            t1 = min(t1, t)
        if t0 > t1:
            return None
    return ((a[0] + t0 * dx, a[1] + t0 * dz),
            (a[0] + t1 * dx, a[1] + t1 * dz))

with gzip.open(OSM_PATH, "rb") as source:
    tree = ET.parse(source).getroot()
nodes = {}
for node in tree.findall("node"):
    nodes[node.attrib["id"]] = (float(node.attrib["lat"]), float(node.attrib["lon"]))

def tags_of(element):
    return {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}

building_vertices, building_faces, building_material_ids = [], [], []
road_vertices, road_faces = [], []
colliders = []
building_count = 0
road_segment_count = 0

for way in tree.findall("way"):
    refs = [nd.attrib["ref"] for nd in way.findall("nd")]
    if len(refs) < 2 or any(ref not in nodes for ref in refs):
        continue
    tags = tags_of(way)
    points = [xy(*nodes[ref]) for ref in refs]

    if "building" in tags and refs[0] == refs[-1] and len(points) >= 4:
        ring = points[:-1]
        # Ignore degenerate and tiny auxiliary footprints.
        area = abs(sum(ring[i][0] * ring[(i + 1) % len(ring)][1] - ring[(i + 1) % len(ring)][0] * ring[i][1]
                       for i in range(len(ring))) * 0.5)
        if area < 0.18 or area > 120:
            continue
        cx = sum(p[0] for p in ring) / len(ring)
        cz = sum(p[1] for p in ring) / len(ring)
        # Leave the existing Roman Theatre landmark visible in the game.
        if math.hypot(cx, cz) < 9.0:
            continue
        levels_raw = tags.get("building:levels", "")
        try:
            floors = max(1.0, min(16.0, float(levels_raw)))
        except ValueError:
            floors = 3.0 if tags.get("building") not in ("garage", "shed", "hut") else 1.0
        height = max(1.4, floors * 0.94)
        base_y = ground_y(cx, cz)
        n = len(ring)
        start = len(building_vertices)
        # Blender uses Z-up internally; the exporter converts this to glTF Y-up.
        building_vertices.extend([(x, z, base_y) for x, z in ring])
        building_vertices.extend([(x, z, base_y + height) for x, z in ring])
        # Faces are deliberately simple, keeping the downtown mesh low-poly.
        building_faces.append(tuple(start + n + i for i in range(n)))
        building_material_ids.append(building_count % len(stone_mats))
        for i in range(n):
            j = (i + 1) % n
            building_faces.append((start + i, start + j, start + n + j, start + n + i))
            building_material_ids.append((building_count + i) % len(stone_mats))
        xs = [p[0] for p in ring]
        zs = [p[1] for p in ring]
        # Colliders use the same local coordinates as the exported GLB.
        colliders.append({"minX": min(xs), "maxX": max(xs), "minZ": min(zs) + WORLD_Z_ANCHOR,
                          "maxZ": max(zs) + WORLD_Z_ANCHOR})
        building_count += 1

    highway = tags.get("highway")
    if highway and len(points) >= 2:
        width_m = {"motorway": 11, "trunk": 10, "primary": 9, "secondary": 7,
                   "tertiary": 6, "residential": 5, "service": 3.4, "footway": 1.8,
                   "pedestrian": 3.0, "steps": 1.5}.get(highway, 4.0)
        half_width = width_m * SCALE * 0.5
        for a, b in zip(points[:-1], points[1:]):
            clipped = clip_segment(a, b)
            if clipped is None:
                continue
            a, b = clipped
            dx, dz = b[0] - a[0], b[1] - a[1]
            length = math.hypot(dx, dz)
            if length < 0.12:
                continue
            px, pz = -dz / length * half_width, dx / length * half_width
            quad = [(a[0] + px, a[1] + pz), (b[0] + px, b[1] + pz),
                    (b[0] - px, b[1] - pz), (a[0] - px, a[1] - pz)]
            base = len(road_vertices)
            for x, z in quad:
                road_vertices.append((x, z, ground_y(x, z) + 0.035))
            road_faces.append((base, base + 1, base + 2, base + 3))
            road_segment_count += 1

def mesh_object(name, vertices, faces, materials):
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.clear()
    for mat in materials:
        mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

buildings = mesh_object("Amman downtown buildings", building_vertices, building_faces, stone_mats)
for poly, mat_id in zip(buildings.data.polygons, building_material_ids):
    poly.material_index = mat_id
buildings.data.update()
roads = mesh_object("Downtown street network", road_vertices, road_faces, [road_mat])

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
buildings.select_set(True)
roads.select_set(True)
bpy.context.view_layer.objects.active = buildings
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True,
                           export_apply=True, export_yup=True, export_draco_mesh_compression_enable=True,
                           export_draco_mesh_compression_level=5)

with open(OUT_JSON, "w", encoding="utf-8") as f:
    json.dump(colliders, f, ensure_ascii=False, separators=(",", ":"))

print("Created", OUT_GLB, "with", building_count, "buildings and", road_segment_count,
      "road segments; wrote", len(colliders), "colliders")
