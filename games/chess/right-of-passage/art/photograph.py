"""Check the exact GLB and photograph it at the reference and game angles."""
import argparse
import json
from math import cos, radians, sin
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
ROLES = ("pawn", "knight", "bishop", "rook", "queen", "king")
parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--quick", action="store_true")
parser.add_argument("--portraits", action="store_true")
parser.add_argument("--envoys", action="store_true")
parser.add_argument("--envoy-pair", action="store_true")
parser.add_argument("--envoy-details", action="store_true")
parser.add_argument("--catalogue", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ART / "pieces.glb"))
pieces = {}
report = {}


for color in "wb":
    for role in ROLES:
        key = f"{color}_{role}"
        root = bpy.data.objects[key]
        root.rotation_euler = root.matrix_basis.to_euler("XYZ")
        root.rotation_mode = "XYZ"
        pieces[key] = root
        points = [obj.matrix_world @ vertex.co for obj in (root, *root.children_recursive)
                  if obj.type == "MESH" for vertex in obj.data.vertices]
        minimum = [min(v[i] for v in points) for i in range(3)]
        maximum = [max(v[i] for v in points) for i in range(3)]
        sole = [v for v in points if v.z <= minimum[2] + .014]
        seat = [(max(v[i] for v in sole) + min(v[i] for v in sole)) / 2 for i in range(2)]
        if abs(minimum[2]) > .001 or max(map(abs, seat)) > .001:
            raise RuntimeError(f"Sculpture outside its seat: {key}: {minimum[2]}, {seat}")
        report[key] = {
            "width": round(maximum[0] - minimum[0], 5), "depth": round(maximum[1] - minimum[1], 5),
            "height": round(maximum[2] - minimum[2], 5), "sole_z": round(minimum[2], 6),
            "sole_center": [round(x, 6) for x in seat],
        }
    if color == "b":
        for role in ROLES:
            for field in ("width", "depth", "height"):
                assert report[f"w_{role}"][field] == report[f"b_{role}"][field]

if not (args.portraits or args.catalogue):
    (out / "seat.json").write_text(json.dumps(report, indent=2) + "\n")

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 8 if args.quick else 24
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("Petrol photographic studio")
scene.world.use_nodes = True
world = next(node for node in scene.world.node_tree.nodes if node.type == "BACKGROUND")
world.inputs[0].default_value = (.31, .40, .42, 1)
world.inputs[1].default_value = .51
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium Low Contrast"
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 94


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def softbox(name, xyz, width, height, watts, color):
    obj = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    scene.collection.objects.link(obj)
    obj.location = xyz
    light = obj.data
    light.shape = "RECTANGLE"
    light.size, light.size_y, light.energy, light.color = width, height, watts, color
    aim(obj, (0, 0, .61))


softbox("Large warm front silk", (-3.0, -3.2, 4.1), 3.8, 3.2, 330, (1, .92, .79))
softbox("Cool right fill", (2.9, -1.6, 2.8), 3.0, 2.8, 115, (.80, .91, 1))
softbox("Long rim light", (-.1, 2.2, 3.1), 3.7, .9, 250, (1, .90, .77))
softbox("Front reflection strip", (-1.4, -4.4, 1.4), .42, 2.7, 42, (.90, .96, 1))

bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.0006))
floor = bpy.context.object
floor.name = "Charcoal textured sweep"
floor_mat = bpy.data.materials.new("Charcoal with petrol pigment")
floor_mat.use_nodes = True
shader = next(node for node in floor_mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
shader.inputs["Base Color"].default_value = (.030, .047, .053, 1)
shader.inputs["Roughness"].default_value = .57
shader.inputs["Emission Color"].default_value = (.013, .028, .035, 1)
shader.inputs["Emission Strength"].default_value = .48
floor.data.materials.append(floor_mat)

camera = bpy.data.objects.new("Inspection camera", bpy.data.cameras.new("Inspection camera"))
scene.collection.objects.link(camera)
camera.data.type = "ORTHO"
scene.camera = camera


def enable(root, visible):
    for obj in (root, *root.children_recursive):
        obj.hide_render = not visible


def photograph(filename, scale, pitch, height, x=0, transparent=False):
    a = radians(pitch)
    camera.location = (x, -8 * cos(a), height + 8 * sin(a))
    aim(camera, (x, 0, height))
    camera.data.ortho_scale = scale
    scene.render.film_transparent = transparent
    floor.hide_render = transparent
    scene.render.filepath = str(out / filename)
    bpy.ops.render.render(write_still=True)


for root in pieces.values():
    enable(root, False)

if args.catalogue:
    scene.render.resolution_x, scene.render.resolution_y = 864, 640
    shelf_height = .76
    layout = {
        "b_rook": (-.92, -.52, 0), "w_pawn": (0, -.52, 0), "b_knight": (.94, -.52, 0),
        "w_bishop": (-.91, .69, shelf_height), "w_king": (0, .69, shelf_height),
        "b_queen": (.91, .69, shelf_height),
    }
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.24, shelf_height / 2))
    shelf = bpy.context.object
    shelf.name = "Charcoal display step"
    shelf.dimensions = (9, 2.15, shelf_height)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    edge = shelf.modifiers.new("Soft display edge", "BEVEL")
    edge.width, edge.segments = .024, 4
    shelf.data.materials.append(floor_mat)
    for key, location in layout.items():
        root = pieces[key]
        root.location = location
        root.rotation_euler.z = radians(188 if key == "w_king" else 8)
        enable(root, True)
    bpy.context.view_layer.update()
    pitch = 13
    angle = radians(pitch)
    points = [obj.matrix_world @ vertex.co for key in layout for obj in
              (pieces[key], *pieces[key].children_recursive) if obj.type == "MESH" for vertex in obj.data.vertices]
    xs = [p.x for p in points]
    ys = [p.y * sin(angle) + p.z * cos(angle) for p in points]
    scale = max((max(xs) - min(xs)) / .91, (864 / 640) * (max(ys) - min(ys)) / .92)
    photograph("catalogue.webp", scale, pitch, (max(ys) + min(ys)) / (2 * cos(angle)), (max(xs) + min(xs)) / 2)
elif args.envoy_pair:
    scene.render.resolution_x = 1220
    scene.render.resolution_y = 1080
    for side, x in (("w", -.37), ("b", .37)):
        root = pieces[f"{side}_king"]
        enable(root, True)
        root.location.x = x
        root.rotation_euler.z = radians(188)
    photograph("envoys.webp", 1.79, 12, .71)
elif args.envoy_details:
    scene.render.resolution_x = scene.render.resolution_y = 840
    for side in "wb":
        root = pieces[f"{side}_king"]
        enable(root, True)
        root.rotation_euler.z = radians(180)
        photograph(side + "-face.webp", .329, 6, 1.348, .029)
        root.rotation_euler.z = radians(149)
        photograph(side + "-face-profile.webp", .329, 5, 1.35)
        root.rotation_euler.z = radians(-15)
        photograph(side + "-rear.webp", 1.7, 12, .73)
        root.rotation_euler.z = radians(180)
        photograph(side + "-grip.webp", .77, 12, .68, -.089)
        enable(root, False)
elif args.envoys:
    scene.render.resolution_x = 850
    scene.render.resolution_y = 1110
    for side in "wb":
        root = pieces[f"{side}_king"]
        enable(root, True)
        root.rotation_euler.z = radians(196)
        photograph(side + "-envoy.webp", 1.7, 12, .73)
        enable(root, False)
elif args.portraits:
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.image_settings.color_mode = "RGBA"
    # A common photographic scale shows the same height and footprint relationships as the GLB.
    for key, root in pieces.items():
        enable(root, True)
        envoy = key.endswith("_king")
        pitch = 16 if envoy else 42
        angle = radians(pitch)
        for suffix, yaw in (("", 188), ("-rear", 8)) if envoy else (("", 8), ("-rear", 188)):
            root.rotation_euler.z = radians(yaw)
            bpy.context.view_layer.update()
            points = [obj.matrix_world @ vertex.co for obj in (root, *root.children_recursive)
                      if obj.type == "MESH" for vertex in obj.data.vertices]
            projected = [point.y * sin(angle) + point.z * cos(angle) for point in points]
            center_x = (max(p.x for p in points) + min(p.x for p in points)) / 2
            height = (max(projected) + min(projected)) / (2 * cos(angle))
            if not envoy:
                # One physical scale and a shared bottom margin at both seats.
                # Keep the sole centred even on the asymmetric horse.
                foot_z = min(point.z for point in points)
                sole = [point.x for point in points if point.z < foot_z + .002]
                center_x = (min(sole) + max(sole)) / 2
                height = (min(projected) + .467 * 1.19) / cos(angle)
            photograph(key.replace("_", "-") + suffix + ".webp", 1.48 if envoy else 1.19,
                       pitch, height, center_x, True)
        enable(root, False)
else:
    scene.render.resolution_x = 1100 if args.quick else 1774
    scene.render.resolution_y = scene.render.resolution_x // 2
    for side in "wb":
        for i, role in enumerate(ROLES):
            root = pieces[f"{side}_{role}"]
            root.location.x = (-1.54, -.928, -.332, .258, .860, 1.416)[i]
            root.rotation_euler.z = radians(176 if role == "king" else -4)
            enable(root, True)
        photograph(side + "-line.webp", 3.61, 8, .59)
        if not args.quick:
            for role in ROLES:
                pieces[f"{side}_{role}"].rotation_euler.z = radians(-8 if role == "king" else 172)
            photograph(side + "-reverse.webp", 3.61, 10, .57)
            for role in ROLES:
                pieces[f"{side}_{role}"].rotation_euler.z = radians(8)
            photograph(side + "-board-angle.webp", 3.61, 54, .38)
        for role in ROLES:
            enable(pieces[f"{side}_{role}"], False)
