"""Build the first Darb Al-Urdun prototype level and export a GLB.

Run with:
    blender --background --python scripts/build_maan_level.py

If gltf-transform is installed, this script also writes a Draco-compressed
assets/maan_level.glb. Otherwise it writes the raw GLB there and prints the
one-line command needed to compress it later.

All dimensions are authored in metres. The archaeological setting is a
stylized game interpretation, not a survey-accurate reconstruction.
"""
from __future__ import annotations

import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
ASSET_DIR = ROOT / "public" / "assets"
BUILD_DIR = ROOT / "build"
ASSET_DIR.mkdir(parents=True, exist_ok=True)
BUILD_DIR.mkdir(parents=True, exist_ok=True)
RAW_GLB = BUILD_DIR / "maan_level_raw.glb"
FINAL_GLB = ASSET_DIR / "maan_level.glb"
BLEND_FILE = BUILD_DIR / "maan_level.blend"


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.name != "Collection":
            bpy.data.collections.remove(collection)
    root = bpy.context.scene.collection
    for child in list(root.children):
        root.children.unlink(child)


def collection(name: str) -> bpy.types.Collection:
    result = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(result)
    return result


COLLECTIONS: dict[str, bpy.types.Collection] = {}
ACTIVE_COLLECTION = "ENV_WadiRum"


def move_to_collection(obj: bpy.types.Object, key: str | None = None) -> bpy.types.Object:
    target = COLLECTIONS[key or ACTIVE_COLLECTION]
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    target.objects.link(obj)
    return obj


def material(name: str, color: tuple[float, float, float], roughness: float = 0.86,
             metallic: float = 0.0, emission: float = 0.0) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if emission:
        shader.inputs["Emission Color"].default_value = (*color, 1.0)
        shader.inputs["Emission Strength"].default_value = emission
    return m


MATS = {
    "sand": material("MAT_Maan_Sandstone", (0.68, 0.43, 0.26)),
    "sand_light": material("MAT_Maan_PaleSand", (0.82, 0.61, 0.39)),
    "rock": material("MAT_WadiRum_BurntUmber", (0.49, 0.25, 0.16)),
    "rock_light": material("MAT_WadiRum_WarmFace", (0.72, 0.39, 0.24)),
    "rock_shadow": material("MAT_WadiRum_ShadedFace", (0.34, 0.17, 0.14)),
    "strata": material("MAT_Siq_MineralBand", (0.85, 0.53, 0.31)),
    "stone": material("MAT_Nabataean_Stonework", (0.64, 0.43, 0.30)),
    "stone_light": material("MAT_CutStone_Highlight", (0.81, 0.61, 0.42)),
    "stone_dark": material("MAT_Stone_Recess", (0.36, 0.24, 0.19)),
    "mud": material("MAT_Silt_Mud", (0.27, 0.18, 0.13)),
    "water": material("MAT_StoredWater_Teal", (0.08, 0.40, 0.43), roughness=0.25, metallic=0.12),
    "brass": material("MAT_ValveMarker_AgedBrass", (0.72, 0.48, 0.20), roughness=0.42, metallic=0.45),
}


def finish(obj: bpy.types.Object, mat: bpy.types.Material | None = None,
           collection_key: str | None = None) -> bpy.types.Object:
    if mat:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    return move_to_collection(obj, collection_key)


def box(name: str, location: tuple[float, float, float], dimensions: tuple[float, float, float],
        mat: bpy.types.Material, collection_key: str | None = None,
        bevel: float = 0.0) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(obj, mat, collection_key)
    if bevel:
        modifier = obj.modifiers.new("Single-segment worn edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 1
        obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return obj


def cylinder(name: str, location: tuple[float, float, float], radius: float, depth: float,
             mat: bpy.types.Material, vertices: int = 12,
             rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
             collection_key: str | None = None) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth,
                                        location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    return finish(obj, mat, collection_key)


def ico(name: str, location: tuple[float, float, float], scale: tuple[float, float, float],
        mat: bpy.types.Material, subdivisions: int = 1,
        collection_key: str | None = None) -> bpy.types.Object:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, mat, collection_key)


def cone(name: str, location: tuple[float, float, float], radius: float, depth: float,
         mat: bpy.types.Material, vertices: int = 6,
         collection_key: str | None = None) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=0.0,
                                    depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    return finish(obj, mat, collection_key)


def arch_stone(name: str, angle_start: float, angle_end: float,
               center_z: float = 3.0, inner_radius: float = 2.4,
               outer_radius: float = 3.1, y_center: float = -16.2,
               depth: float = 1.15) -> bpy.types.Object:
    """Create one low-poly voussoir in the Siq-inspired half-arch."""
    verts = []
    for y in (y_center - depth / 2, y_center + depth / 2):
        for radius, angle in ((inner_radius, angle_start), (inner_radius, angle_end),
                              (outer_radius, angle_end), (outer_radius, angle_start)):
            verts.append((math.cos(angle) * radius, y, center_z + math.sin(angle) * radius))
    faces = [
        (0, 1, 2, 3), (7, 6, 5, 4),
        (0, 4, 5, 1), (3, 2, 6, 7),
        (0, 3, 7, 4), (1, 5, 6, 2),
    ]
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(MATS["stone_light"])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    COLLECTIONS[ACTIVE_COLLECTION].objects.link(obj)
    return obj


def build_ground() -> None:
    box("ENV_WadiRum_Ground_32m", (0, 1, -0.22), (34, 42, 0.42), MATS["sand"])
    # Low-poly travel track leads from the open desert toward the narrow Siq.
    box("ENV_Desert_Track", (0, -3.0, 0.015), (5.4, 25, 0.06), MATS["sand_light"])
    for index, (x, y, z, sx, sy, sz, tone) in enumerate([
        (-11, 10, 3.8, 4.2, 3.4, 7.5, "rock"), (-7, 14, 2.9, 3.3, 2.8, 5.8, "rock_light"),
        (11, 11, 4.4, 4.5, 3.8, 8.6, "rock_light"), (7, 16, 2.7, 3.2, 3.1, 5.4, "rock"),
        (-13, -1, 2.6, 3.1, 4.0, 5.0, "rock_light"), (13, 1, 3.2, 3.8, 4.3, 6.1, "rock"),
        (-10, -13, 3.2, 3.0, 3.6, 6.1, "rock"), (10, -14, 3.5, 3.4, 3.9, 6.6, "rock_light"),
    ]):
        obj = ico(f"ENV_WadiRum_Butte_{index + 1:02d}", (x, y, z), (sx, sy, sz), MATS[tone])
        # Tilt a few silhouettes for a less repetitive horizon.
        obj.rotation_euler[1] = (index % 3 - 1) * 0.11
        obj.rotation_euler[0] = ((index + 1) % 3 - 1) * 0.08
    # Ground-level rocks frame the route while keeping the playable corridor open.
    for i, (x, y, scale) in enumerate([
        (-4.4, 5, .75), (4.5, 7, .8), (-5.0, -2, .62), (5.1, -4, .68),
        (-4.2, -10, .7), (4.2, -12, .63), (-6.0, 13, .8), (6.2, 13, .72),
    ]):
        ico(f"ENV_Route_Rock_{i + 1:02d}", (x, y, scale * .52), (scale * 1.1, scale, scale * .8),
            MATS["rock_shadow"] if i % 2 else MATS["rock"])


def build_siq_gate() -> None:
    global ACTIVE_COLLECTION
    ACTIVE_COLLECTION = "ENV_Siq_Gate"
    # Narrow sandstone passage, composed from chunky low-poly blocks.
    for side in (-1, 1):
        x = side * 3.35
        box(f"ENV_Siq_Wall_{'L' if side < 0 else 'R'}_Lower", (x, -9, 2.35), (2.0, 15.0, 4.7), MATS["rock"])
        box(f"ENV_Siq_Wall_{'L' if side < 0 else 'R'}_Upper", (x + side * .16, -9, 6.0), (2.1, 15.0, 2.7), MATS["rock_light"])
        # Three broad, inset strata lines on each wall.
        for band, z in enumerate((1.3, 2.65, 4.0)):
            box(f"ENV_Siq_Strata_{side}_{band + 1}", (x - side * 1.015, -9, z), (.035, 14.2, .105), MATS["strata"])
    # Entrance lintel frames the transition from open Wadi Rum to the carved route.
    box("ENV_Siq_Gate_LeftPier", (-2.72, -16.2, 3.0), (1.0, 1.05, 6.0), MATS["stone"])
    box("ENV_Siq_Gate_RightPier", (2.72, -16.2, 3.0), (1.0, 1.05, 6.0), MATS["stone"])
    # Individual wedge stones keep the doorway open and read as an arch at a distance.
    segments = 9
    for i in range(segments):
        a0 = math.pi * i / segments
        a1 = math.pi * (i + 1) / segments
        arch_stone(f"ENV_Siq_Gate_ArchStone_{i + 1:02d}", a0, a1)
    # Faceted natural-looking cliff caps outside the route.
    ico("ENV_Siq_Left_Crown", (-3.4, -12.1, 7.4), (1.45, 4.2, 2.2), MATS["rock"])
    ico("ENV_Siq_Right_Crown", (3.4, -12.8, 7.6), (1.3, 4.0, 2.4), MATS["rock_light"])


def build_settling_basin() -> None:
    global ACTIVE_COLLECTION
    ACTIVE_COLLECTION = "PUZZLE_Water_System"
    cx, cy = 0.0, -23.0
    # The basin is named as a gameplay target; the top is deliberately open.
    box("PUZZLE_SettlingBasin_Floor", (cx, cy, .22), (7.8, 5.8, .44), MATS["stone_dark"], bevel=.08)
    box("PUZZLE_SettlingBasin_Mud", (cx, cy, .49), (6.4, 4.5, .12), MATS["mud"])
    for name, loc, dims in [
        ("NorthWall", (cx, cy + 2.8, .77), (7.8, .55, 1.1)),
        ("SouthWall", (cx, cy - 2.8, .77), (7.8, .55, 1.1)),
        ("EastWall", (cx + 3.65, cy, .77), (.55, 5.1, 1.1)),
        ("WestWall", (cx - 3.65, cy, .77), (.55, 5.1, 1.1)),
    ]:
        box(f"PUZZLE_SettlingBasin_Wall_{name}", loc, dims, MATS["stone"])
    # Sediment lip sits just above the mud, so later interaction can animate it away.
    box("PUZZLE_SettlingBasin_SiltPlate", (cx, cy, .59), (5.5, .7, .12), MATS["sand"])

    # Three distinct, exposed channels connect the settling basin to an open cistern.
    channel_y = (-25.0, -23.0, -21.0)
    for index, y in enumerate(channel_y, start=1):
        x0, x1 = 4.1, 10.6
        mid = (x0 + x1) / 2
        length = x1 - x0
        box(f"PUZZLE_Channel_{index}_Bed", (mid, y, .32), (length, .82, .22), MATS["stone_dark"])
        box(f"PUZZLE_Channel_{index}_WaterGuide", (mid, y, .46), (length - .3, .27, .055), MATS["water"])
        for side in (-1, 1):
            box(f"PUZZLE_Channel_{index}_Rim_{side}", (mid, y + side * .40, .62), (length, .16, .48), MATS["stone"])
        # A separately named wheel/handle lets the next implementation rotate each valve.
        vx = 4.55
        cylinder(f"PUZZLE_Valve_{index}_Stem", (vx, y, 1.02), .11, .75, MATS["stone_dark"], vertices=8)
        wheel = cylinder(f"PUZZLE_Valve_{index}_Wheel", (vx, y, 1.43), .48, .13,
                         MATS["brass"], vertices=12, rotation=(math.pi / 2, 0, 0))
        wheel.name = f"PUZZLE_Valve_{index}_Wheel"
        hub = cylinder(f"PUZZLE_Valve_{index}_Hub", (vx, y, 1.43), .15, .18,
                       MATS["stone_light"], vertices=8, rotation=(math.pi / 2, 0, 0))
        valve_parts = [wheel, hub]
        for spoke in range(4):
            angle = spoke * math.pi / 2
            sx = vx + math.cos(angle) * .29
            sz = 1.43 + math.sin(angle) * .29
            # Thin stone spokes remain separate, readable puzzle pieces.
            spoke_obj = box(f"PUZZLE_Valve_{index}_Spoke_{spoke + 1}", (sx, y, sz), (.085, .13, .72), MATS["stone_light"])
            spoke_obj.rotation_euler[1] = -angle
            valve_parts.append(spoke_obj)
        valve_parts = join_by_material(valve_parts, f"SM_Valve_{index}")
        pivot = bpy.data.objects.new(f"PUZZLE_Valve_{index}_Pivot", None)
        pivot.empty_display_type = "CIRCLE"
        pivot.empty_display_size = .7
        pivot.location = (vx, y, 1.43)
        COLLECTIONS["PUZZLE_Water_System"].objects.link(pivot)
        for part in valve_parts:
            world = part.matrix_world.copy()
            part.parent = pivot
            part.matrix_parent_inverse = pivot.matrix_world.inverted()
            part.matrix_world = world

    # Open cistern: separated wall blocks leave its water surface visible.
    cylinder("PUZZLE_Cistern_Floor", (11.7, -23.0, .31), 1.95, .22,
             MATS["stone_dark"], vertices=12)
    cylinder("PUZZLE_Cistern_Water", (11.7, -23.0, .63), 1.62, .08,
             MATS["water"], vertices=12)
    for angle in range(0, 360, 30):
        a = math.radians(angle)
        radius = 1.82
        wall = box(f"PUZZLE_Cistern_Wall_{angle:03d}",
                   (11.7 + math.cos(a) * radius, -23.0 + math.sin(a) * radius, .83),
                   (.94, .55, 1.18), MATS["stone"])
        wall.rotation_euler[2] = a + math.pi / 2
        rim = box(f"PUZZLE_Cistern_Rim_{angle:03d}",
                  (11.7 + math.cos(a) * radius, -23.0 + math.sin(a) * radius, 1.47),
                  (.98, .59, .17), MATS["stone_light"])
        rim.rotation_euler[2] = a + math.pi / 2

    # Three small direction markers are environmental clues, not written quiz answers.
    for index, y in enumerate(channel_y, start=1):
        cone(f"PUZZLE_Channel_{index}_FlowMarker", (7.1, y, 1.0), .18, .48,
             MATS["brass"], vertices=4)


def build_ancillary_props() -> None:
    global ACTIVE_COLLECTION
    ACTIVE_COLLECTION = "PROP_Desert_Details"
    # Sparse scrub clusters use primitive, shared-looking silhouettes.
    for i, (x, y) in enumerate([(-7, 8), (7, 6), (-8, 1), (8, -4), (-7, -9), (7, -14)]):
        cylinder(f"PROP_Desert_Shrub_{i + 1}_Stem", (x, y, .36), .13, .72, MATS["rock_shadow"], vertices=6)
        for j, offset in enumerate((-.3, .25, .52)):
            ico(f"PROP_Desert_Shrub_{i + 1}_Leaf_{j + 1}",
                (x + offset, y, .74 + j * .12), (.42, .23, .22),
                MATS["rock_light"] if j % 2 else MATS["sand_light"])
    # Route stones create a clear driving/walking line and help establish scale.
    for i, y in enumerate((8, 4, 0, -4, -8, -12, -16, -19)):
        ico(f"PROP_RouteMarker_L_{i + 1}", (-1.35, y, .13), (.2, .18, .12), MATS["stone_light"])
        ico(f"PROP_RouteMarker_R_{i + 1}", (1.35, y, .13), (.2, .18, .12), MATS["stone_light"])


def join_by_material(objects: list[bpy.types.Object], merged_name: str) -> list[bpy.types.Object]:
    """Merge static geometry by material so named puzzle pieces stay independent."""
    groups: dict[str, list[bpy.types.Object]] = {}
    result: list[bpy.types.Object] = []
    for obj in objects:
        if obj.type != "MESH" or obj.parent is not None:
            continue
        material_name = obj.data.materials[0].name if obj.data.materials else "MAT_Unassigned"
        groups.setdefault(material_name, []).append(obj)
    for material_name, parts in groups.items():
        if len(parts) < 2:
            result.extend(parts)
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for part in parts:
            part.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        joined = bpy.context.object
        joined.name = f"{merged_name}_{material_name.replace('MAT_', '')}"
        result.append(joined)
    return result


def optimize_static_geometry() -> None:
    """Reduce draw calls while keeping basin, water, and valve targets addressable."""
    for key, name in [
        ("ENV_WadiRum", "SM_Env_WadiRum"),
        ("ENV_Siq_Gate", "SM_Env_Siq"),
        ("PROP_Desert_Details", "SM_Prop_Desert"),
    ]:
        join_by_material(list(COLLECTIONS[key].objects), name)

    puzzle_objects = list(COLLECTIONS["PUZZLE_Water_System"].objects)
    # The three valve pivots, mud plate, and water surface remain independently controllable.
    protected_prefixes = ("PUZZLE_Valve_", "PUZZLE_SettlingBasin_Mud", "PUZZLE_Channel_1_WaterGuide",
                          "PUZZLE_Channel_2_WaterGuide", "PUZZLE_Channel_3_WaterGuide",
                          "PUZZLE_Cistern_Water")
    static_puzzle = [obj for obj in puzzle_objects
                     if not obj.name.startswith(protected_prefixes)
                     and "PUZZLE_Valve_" not in obj.name]
    join_by_material(static_puzzle, "SM_Puzzle_Static")


def setup_scene() -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.world.color = (0.42, 0.29, 0.23)
    scene.world.use_nodes = True
    world_background = scene.world.node_tree.nodes.get("Background")
    world_background.inputs["Color"].default_value = (0.38, 0.48, 0.55, 1.0)
    world_background.inputs["Strength"].default_value = 0.48
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = str(BUILD_DIR / "maan_level_preview.png")
    bpy.ops.object.camera_add(location=(38, -68, 78))
    camera = bpy.context.object
    camera.name = "CAMERA_Level_Overview"
    move_to_collection(camera, "LIGHTS")
    direction = Vector((0, -7, 1.0)) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 40
    camera.data.type = "PERSP"
    camera.data.dof.use_dof = False
    camera.data.clip_end = 150
    scene.camera = camera
    sun_data = bpy.data.lights.new("Sun | warm desert afternoon", type="SUN")
    sun = bpy.data.objects.new("LIGHT_Sun", sun_data)
    COLLECTIONS["LIGHTS"].objects.link(sun)
    sun.rotation_euler = (math.radians(28), math.radians(-25), math.radians(-32))
    sun_data.energy = 2.1
    sun_data.angle = math.radians(10)
    fill_data = bpy.data.lights.new("Sky fill", type="AREA")
    fill = bpy.data.objects.new("LIGHT_SoftFill", fill_data)
    COLLECTIONS["LIGHTS"].objects.link(fill)
    fill.location = (-4, 0, 18)
    fill_data.energy = 900
    fill_data.shape = "DISK"
    fill_data.size = 14
    fill.rotation_euler = (0, 0, 0)
    # Export data is explicitly documented for the R3F loader.
    scene["level_id"] = "maan_01"
    scene["level_title"] = "معان | وادي رم وبوابة السيق"
    scene["gameplay_note"] = "Open desert route leads into a narrow sandstone passage and a three-channel settling-basin puzzle."
    scene["unit_scale_meters"] = 1.0


def export_raw() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_FILE))
    bpy.ops.export_scene.gltf(
        filepath=str(RAW_GLB),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=False,
    )


def compress_with_draco() -> bool:
    """Compress geometry while retaining gameplay node names."""
    executable = shutil.which("gltf-transform")
    command: list[str]
    if executable:
        command = [executable, "draco", str(RAW_GLB), str(FINAL_GLB), "--method", "edgebreaker"]
    elif shutil.which("npx"):
        command = ["npx", "--yes", "@gltf-transform/cli@4.5.1", "draco",
                   str(RAW_GLB), str(FINAL_GLB), "--method", "edgebreaker"]
    else:
        return False
    try:
        subprocess.run(command, check=True, cwd=str(ROOT))
        return FINAL_GLB.exists()
    except (OSError, subprocess.CalledProcessError) as exc:
        print(f"Draco step failed ({exc}); retaining the uncompressed GLB.", file=sys.stderr)
        return False


def main() -> None:
    global COLLECTIONS
    clear_scene()
    COLLECTIONS = {
        "ENV_WadiRum": collection("ENV_WadiRum"),
        "ENV_Siq_Gate": collection("ENV_Siq_Gate"),
        "PUZZLE_Water_System": collection("PUZZLE_Water_System"),
        "PROP_Desert_Details": collection("PROP_Desert_Details"),
        "LIGHTS": collection("LIGHTS"),
    }
    build_ground()
    build_siq_gate()
    build_settling_basin()
    build_ancillary_props()
    optimize_static_geometry()
    setup_scene()
    export_raw()
    if compress_with_draco():
        RAW_GLB.unlink(missing_ok=True)
        print(f"Draco-compressed level written: {FINAL_GLB}")
    else:
        shutil.copyfile(RAW_GLB, FINAL_GLB)
        print(f"Uncompressed GLB written: {FINAL_GLB}")
        print("After installing @gltf-transform/cli, compress it with:")
        print(f"  gltf-transform draco '{RAW_GLB}' '{FINAL_GLB}' --method edgebreaker")
    print(f"Blender source: {BLEND_FILE}")
    print(f"Gameplay objects: {len(bpy.context.scene.objects)}")


if __name__ == "__main__":
    main()
