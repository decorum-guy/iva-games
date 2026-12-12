"""Re-import the production GLB, measure its seat and photograph its surfaces."""

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
ROLES = ("pawn", "knight", "bishop", "rook", "queen", "king")
parser = argparse.ArgumentParser()
parser.add_argument("--catalogue",action="store_true")
parser.add_argument("--quick", action="store_true")
parser.add_argument("--portraits", action="store_true")
parser.add_argument("--roles", nargs="+", choices=ROLES, default=ROLES)
parser.add_argument("--output", type=Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ART / "pieces.glb"))
pieces = {
    o.name: o for o in bpy.context.scene.objects if o.name in [s + "_" + r for s in "wb" for r in ROLES]
}
assert len(pieces) == 12


def parts(obj):
    return [p for p in (obj, *obj.children_recursive) if p.type == "MESH"]


def visible(obj, enabled):
    for p in (obj, *obj.children_recursive):
        p.hide_render = not enabled


def bounds(obj):
    return [part.matrix_world @ v.co for part in parts(obj) for v in part.data.vertices]


measured = {}
for key, obj in pieces.items():
    vertices = bounds(obj)
    lo = [min(q[i] for q in vertices) for i in range(3)]
    hi = [max(q[i] for q in vertices) for i in range(3)]
    foot = [q for q in vertices if q.z < lo[2] + 0.03]
    center = [(min(q[i] for q in foot) + max(q[i] for q in foot)) * 0.5 for i in range(2)]
    measured[key] = {
        "width": round(hi[0] - lo[0], 4),
        "depth": round(hi[1] - lo[1], 4),
        "height": round(hi[2] - lo[2], 4),
        "bottom": round(lo[2], 4),
        "foot_xy": [round(n, 5) for n in center],
    }
    assert max(map(abs, center)) < 0.001 and -0.001 <= lo[2] <= 0.002
    obj.rotation_mode = "XYZ"
if not (args.portraits or args.catalogue):
    (out / "seat.json").write_text(json.dumps(measured, indent=2) + "\n")


def aim(o, target):
    o.rotation_euler = (Vector(target) - o.location).to_track_quat("-Z", "Y").to_euler()


scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 8 if args.quick else 32
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("Observatory workshop")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.30, 0.34, 0.33, 1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.48


def softbox(name, location, size, height, energy, colour):
    bpy.ops.object.light_add(type="AREA", location=location)
    o = bpy.context.object
    o.name = name
    o.data.shape = "RECTANGLE"
    o.data.size = size
    o.data.size_y = height
    o.data.energy = energy
    o.data.color = colour
    aim(o, (0, 0, 0.62))


softbox("Tall left silk", (-3.2, -2.5, 4), 0.96, 4.2, 268, (1, 0.87, 0.78))
softbox("Warm strip at upper right", (2.5, -1.1, 3.8), 0.7, 3.3, 165, (1, 0.84, 0.68))
softbox("Broad frontal fill", (1.7, -3.9, 2.2), 1.1, 2.8, 32, (0.83, 0.90, 1))
softbox("Upright linen reflector", (-2.2, -4, 0.79), 1.25, 4.2, 77, (0.97, 0.94, 0.87))
softbox("Rim card", (-0.4, 2.4, 4.1), 3.8, 1.1, 320, (1, 0.87, 0.75))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.0005))
floor = bpy.context.object
floor.name = "Observatory cyclorama"
mat = bpy.data.materials.new("Slate studio ground")
mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.12, 0.19, 0.20, 1)
mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.65
floor.data.materials.append(mat)
# A painted studio cyclorama prevents a black horizon at the low
# camera elevation. It still receives the actual contact shadows of the GLB.
ground = mat.node_tree.nodes.get("Principled BSDF")
ground.inputs["Emission Color"].default_value = (0.12, 0.21, 0.22, 1)
ground.inputs["Emission Strength"].default_value = 0.88
if not args.portraits:
    # The paper backdrop is visible to the camera. Its painted colour must
    # not illuminate ivory undersides or wash out the recesses of the iris.
    path_info = mat.node_tree.nodes.new("ShaderNodeLightPath")
    backdrop = mat.node_tree.nodes.new("ShaderNodeMath")
    backdrop.operation = "MULTIPLY"
    backdrop.inputs[1].default_value = 0.58
    mat.node_tree.links.new(path_info.outputs["Is Camera Ray"], backdrop.inputs[0])
    mat.node_tree.links.new(backdrop.outputs[0], ground.inputs["Emission Strength"])
    ground.inputs["Base Color"].default_value = (0.09, 0.17, 0.18, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.28
bpy.ops.object.camera_add()
camera = bpy.context.object
scene.camera = camera
camera.data.type = "ORTHO"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 95


def photograph(file, scale, pitch, height, transparent=False, center_x=0):
    a = math.radians(pitch)
    camera.location = (center_x, -8 * math.cos(a), height + 8 * math.sin(a))
    aim(camera, (center_x, 0, height))
    camera.data.ortho_scale = scale
    scene.render.film_transparent = transparent
    floor.hide_render = transparent
    scene.render.filepath = str(out / file)
    bpy.ops.render.render(write_still=True)


if args.catalogue:
    for obj in pieces.values():
        visible(obj, False)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.63, 0.54))
    tier = bpy.context.object
    tier.name = "Verdigris workshop shelf"
    tier.dimensions = (2.65, 0.90, 1.08)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    tier.data.materials.append(mat)
    bevel = tier.modifiers.new("Soft rim", "BEVEL")
    bevel.width = 0.025
    bevel.segments = 4
    for name, x, y, z in [
        ("w_pawn", -0.82, -0.52, 0),
        ("b_rook", 0, -0.52, 0),
        ("w_bishop", 0.82, -0.52, 0),
        ("b_knight", -0.82, 0.65, 1.08),
        ("w_queen", 0, 0.65, 1.08),
        ("b_king", 0.82, 0.65, 1.08),
    ]:
        obj = pieces[name]
        obj.location = (x, y, z)
        visible(obj, True)
    scene.render.resolution_x = 864
    scene.render.resolution_y = 640
    photograph("catalogue.webp", 3.65, 14, 1.21)
elif args.portraits:
    scene.render.resolution_x = scene.render.resolution_y = 704
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    pitch = 54
    a = math.radians(pitch)
    scales = {}
    for name, obj in pieces.items():
        visible(obj, False)
        vs = bounds(obj)
        ys = [v.y * math.sin(a) + v.z * math.cos(a) for v in vs]
        scales[name] = (min(ys), max(ys), max(abs(v.x) for v in vs))
    scale = max(max((hi - lo) / 0.932, 2 * extent / 0.95) for lo, hi, extent in scales.values())
    for name, obj in pieces.items():
        if name.split("_")[1] not in args.roles:
            continue
        visible(obj, True)
        ground_height = (scales[name][0] + 0.465 * scale) / math.cos(a)
        photograph(name.replace("_", "-") + ".webp", scale, pitch, ground_height, True)
        visible(obj, False)
else:
    for name, obj in pieces.items():
        visible(obj, False)
    xy = tuple((u - 590) * 0.00332 for u in (94, 277, 471, 661, 863, 1073))
    selected = []
    for i, role in enumerate(ROLES):
        obj = pieces[("w" if i % 2 == 0 else "b") + "_" + role]
        obj.location.x = xy[i]
        visible(obj, True)
        selected.append(obj)
    scene.render.resolution_x = 996 if args.quick else 1680
    scene.render.resolution_y = round(scene.render.resolution_x * 437 / 1180)
    for label, yaw, pitch, height in (
        ("front", 0, 5, 0.59),
        ("reverse", 180, 6, 0.59),
        ("side", -90, 8, 0.59),
        ("board", 8, 48, 0.55),
    ):
        for obj in selected:
            obj.rotation_euler.z = math.radians(yaw)
        photograph(label + ".webp", 3.95, pitch, height)
        if args.quick:
            break
