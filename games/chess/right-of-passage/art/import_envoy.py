"""Fit the owner's envoy to a cell and make two monochrome editions."""
from math import pi
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np


HEIGHT = 1.45
BOARD_TRIANGLES = 48_000
COLOR_SIZE = 2048
ARMY_ENAMEL = {"w": "d6c6ab", "b": "4b6578"}


def points(obj):
    coords = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", coords)
    return coords.reshape(-1, 3)


def fit(obj):
    coords = points(obj)
    foot, top = float(coords[:, 2].min()), float(coords[:, 2].max())
    sole = coords[coords[:, 2] < foot + (top - foot) * .012, :2]
    center = (sole.min(axis=0) + sole.max(axis=0)) / 2
    before = coords.max(axis=0) - coords.min(axis=0)
    coords -= (center[0], center[1], foot)
    coords *= HEIGHT / before[2]
    obj.data.vertices.foreach_set("co", coords.ravel())
    obj.data.update()
    return before.tolist()


def pack_image(image, directory, name, mode):
    image.file_format = mode
    image.filepath_raw = str(directory / (name + (".jpg" if mode == "JPEG" else ".png")))
    image.save(quality=95)
    packed = bpy.data.images.load(image.filepath_raw, check_existing=False)
    packed.name = name
    packed.colorspace_settings.name = image.colorspace_settings.name
    packed.pack()
    return packed


def color_texture(luminance, directory, name, shade):
    """Keep the original shading around the army's enamel color."""
    pigment = np.array([int(shade[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
    pixels = np.ones((COLOR_SIZE * COLOR_SIZE, 4), np.float32)
    pixels[:, :3] = (1 + .28 * (luminance[:, None] - np.median(luminance))) * pigment
    image = bpy.data.images.new(name, width=COLOR_SIZE, height=COLOR_SIZE, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    packed = pack_image(image, directory, name, "JPEG")
    bpy.data.images.remove(image)
    return packed


def import_envoy(path):
    bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=True)
    meshes = [obj for obj in bpy.context.selected_objects if obj.type == "MESH"]
    if len(meshes) != 1 or len(meshes[0].data.materials) != 1:
        raise RuntimeError("The envoy source must be a single textured mesh")

    obj = meshes[0]
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    polygon_count = len(obj.data.polygons)
    if polygon_count > BOARD_TRIANGLES:
        lod = obj.modifiers.new("Board mesh", "DECIMATE")
        lod.ratio = BOARD_TRIANGLES / polygon_count
        lod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=lod.name)
    proportions = fit(obj)
    obj.rotation_mode = "XYZ"
    obj.rotation_euler.z = pi
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    white = obj.data.materials[0]
    original_images = {node.image for node in white.node_tree.nodes if node.type == "TEX_IMAGE" and node.image}
    shader = next(node for node in white.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    color = shader.inputs["Base Color"].links[0].from_node
    normal = shader.inputs["Normal"].links[0].from_node.inputs["Color"].links[0].from_node
    for channel in ("Metallic", "Roughness"):
        for link in list(shader.inputs[channel].links):
            white.node_tree.links.remove(link)
    for node in list(white.node_tree.nodes):
        if node.type == "TEX_IMAGE" and node not in (color, normal):
            white.node_tree.nodes.remove(node)

    with TemporaryDirectory(prefix="iva-diplomat-") as temp:
        directory = Path(temp)
        normal_map = normal.image.copy()
        normal_map.scale(1024, 1024)
        normal.image = pack_image(normal_map, directory, "Diplomat embossed details", "PNG")
        bpy.data.images.remove(normal_map)

        base = color.image.copy()
        base.scale(COLOR_SIZE, COLOR_SIZE)
        source = np.empty(COLOR_SIZE * COLOR_SIZE * 4, np.float32)
        base.pixels.foreach_get(source)
        luminance = source.reshape(-1, 4)[:, :3] @ np.array((.2126, .7152, .0722), np.float32)
        bpy.data.images.remove(base)

        white.name = "Diplomat · ivory enamel"
        shader.inputs["Metallic"].default_value = .045
        shader.inputs["Roughness"].default_value = .48
        color.image = color_texture(luminance, directory, white.name, ARMY_ENAMEL["w"])
        black = white.copy()
        black.name = "Diplomat · slate blue enamel"
        black.node_tree.nodes[color.name].image = color_texture(
            luminance, directory, black.name, ARMY_ENAMEL["b"])
    for image in original_images:
        if not image.users:
            bpy.data.images.remove(image)
    print(f"Envoy triangles: {polygon_count} -> {len(obj.data.polygons)}. Source bounds {proportions}.", flush=True)
    return obj, {"w": white, "b": black}
