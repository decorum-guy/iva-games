"""Build the checkpoint chess set in Blender and export it in board units."""
import argparse
from math import cos, pi, sin, sqrt
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))
from import_envoy import ARMY_ENAMEL, import_envoy
ROLES = ("pawn", "knight", "bishop", "rook", "queen", "king")
parser = argparse.ArgumentParser()
parser.add_argument("--envoy", type=Path, required=True, help="Original GLB supplied by the owner")
parser.add_argument("--blend", type=Path, default=ART / "diplomat.blend")
parser.add_argument("--output", type=Path, default=ART / "pieces.glb")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0


def rgba(code):
    rgb = [int(code[index:index + 2], 16) / 255 for index in (0, 2, 4)]
    return (*(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in rgb), 1)


def material(name, color, roughness, metallic=0, coat=0, light=0):
    pigment = rgba(color)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = pigment
    mat.use_nodes = True
    shader = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = pigment
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Coat Weight"].default_value = coat
    shader.inputs["Coat Roughness"].default_value = .23
    if light:
        shader.inputs["Emission Color"].default_value = pigment
        shader.inputs["Emission Strength"].default_value = light
    return mat


finishes = {
    "w": {
        "body": material("Ivory vitreous enamel", ARMY_ENAMEL["w"], .48, .045, .06),
        "panel": material("Recessed petrol enamel", "5a6c68", .48, .10, .05),
        "signal": material("Jade signal glass", "5c886f", .46, .12, .07, .035),
        "metal": material("Warm machined brass", "ad8958", .47, .44, .03),
        "sole": material("Oxidized base plate", "605950", .62, .23),
    },
    "b": {
        "body": material("Slate blue vitreous enamel", ARMY_ENAMEL["b"], .48, .045, .06),
        "panel": material("Midnight recessed enamel", "344b57", .49, .10, .05),
        "signal": material("Amber signal glass", "ab8152", .46, .12, .06, .035),
        "metal": material("Smoky machined brass", "967751", .48, .43, .03),
        "sole": material("Blue oxidized base plate", "364450", .62, .23),
    },
}


class Piece:
    def __init__(self, side, role):
        self.finish = finishes[side]
        self.parts = []
        self.root = bpy.data.objects.new(f"{side}_{role}", None)
        scene.collection.objects.link(self.root)
        self.root.empty_display_size = .08

    def add(self, obj, name, surface):
        obj.name = f"{self.root.name} · {name}"
        obj.parent = self.root
        obj.data.materials.append(self.finish[surface])
        self.parts.append(obj)
        return obj

    def mesh(self, name, vertices, faces, surface, smooth=False):
        data = bpy.data.meshes.new(name)
        data.from_pydata(vertices, [], faces)
        data.update()
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(data)
        bm.free()
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        if smooth:
            for poly in data.polygons:
                poly.use_smooth = True
        return self.add(obj, name, surface)

    def lathe(self, name, profile, surface, sides=64, phase=0, smooth=True):
        vertices = [
            (r * cos(2 * pi * index / sides + phase), r * sin(2 * pi * index / sides + phase), z)
            for z, r in profile for index in range(sides)
        ]
        faces = [tuple(reversed(range(sides)))]
        for row in range(len(profile) - 1):
            start = row * sides
            for index in range(sides):
                nxt = (index + 1) % sides
                faces.append((start + index, start + nxt, start + nxt + sides, start + index + sides))
        faces.append(tuple(range(len(vertices) - sides, len(vertices))))
        obj = self.mesh(name, vertices, faces, surface)
        if smooth:
            for poly in obj.data.polygons[1:-1]:
                poly.use_smooth = True
        return obj

    def sphere(self, name, center, radii, surface):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1, location=center)
        obj = bpy.context.object
        obj.scale = radii
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        for poly in obj.data.polygons:
            poly.use_smooth = True
        return self.add(obj, name, surface)

    def box(self, name, center, size, surface, rounding=.008):
        bpy.ops.mesh.primitive_cube_add(size=1, location=center)
        obj = bpy.context.object
        obj.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        return round_edges(self.add(obj, name, surface), rounding)

    def shape(self, name, polygon, depth, surface, rounding=.006):
        vertices, faces = extruded(polygon, depth)
        return round_edges(self.mesh(name, vertices, faces, surface), rounding)

    def tube(self, name, points, radius, surface):
        path = bpy.data.curves.new(name, "CURVE")
        path.dimensions = "3D"
        path.bevel_depth = radius
        path.bevel_resolution = 2
        path.use_fill_caps = True
        spline = path.splines.new("POLY")
        spline.points.add(len(points) - 1)
        for point, co in zip(spline.points, points):
            point.co = (*co, 1)
        obj = bpy.data.objects.new(name, path)
        scene.collection.objects.link(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target="MESH")
        return self.add(bpy.context.object, name, surface)

    def base(self, radius):
        self.lathe("low oxidized sole", [(0, radius * .975), (.002, radius), (.012, radius), (.014, radius * .985)],
                   "sole", 8, pi / 8, False)
        self.lathe("brass octagonal shoe", [(.013, radius * .983), (.018, radius * 1.025),
                   (.058, radius * 1.025), (.064, radius)], "metal", 8, pi / 8, False)
        self.lathe("two steps of fired enamel", [(.063, radius * .981), (.068, radius * .985), (.099, radius * .985),
                   (.110, radius * .947), (.113, radius * .894), (.128, radius * .891),
                   (.141, radius * .846)], "body", 8, pi / 8, False)

    def collar(self, name, z, radius, height=.025):
        self.lathe(name, [(z, radius * .88), (z + .004, radius * .97), (z + height * .38, radius),
                   (z + height * .73, radius), (z + height - .003, radius * .95),
                   (z + height, radius * .84)], "metal")

    def enamel_tower(self, name, foot, neck, top):
        self.lathe(name, tower_profile(foot, neck, top), "body", 48)

    def badge(self, tag, center, profile, surface_y, pigment, side=1):
        for label, width_factor, lower, upper, depth, finish in (
            ("brass rim", 1, 0, 0, .0028, "metal"),
            ("enamel field", .82, .006, .005, .006, pigment),
        ):
            z0, z1 = profile[0][0], profile[-1][0]
            levels = [
                (z0 + lower + (z - z0) / (z1 - z0) * (z1 - z0 - lower - upper), width * width_factor)
                for z, width in profile
            ]
            strips = 8
            vertices = []
            for z, width in levels:
                for column in range(strips + 1):
                    x = center + width * (2 * column / strips - 1)
                    vertices.append((x, side * (surface_y(x, z) - depth), z))
            faces = []
            for level in range(len(levels) - 1):
                for column in range(strips):
                    n = level * (strips + 1) + column
                    a = (n, n + 1, n + strips + 2, n + strips + 1)
                    faces.append(a if side == 1 else a[::-1])
            self.mesh(f"{tag} · {label}", vertices, faces, finish)


def round_edges(obj, width, segments=3):
    if width:
        bevel = obj.modifiers.new("Machined rounding", "BEVEL")
        bevel.width = width
        bevel.segments = segments
        bevel.limit_method = "ANGLE"
        bevel.harden_normals = True
        normal = obj.modifiers.new("Planar reflections", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
    return obj


def extruded(poly, depth):
    vertices = [(x, y, z) for y in depth for x, z in poly]
    count = len(poly)
    faces = [tuple(range(count)), tuple(reversed(range(count, 2 * count)))]
    for i in range(count):
        j = (i + 1) % count
        faces.append((i, j, count + j, count + i))
    return vertices, faces


def cut(obj, profile, depth, liner=None):
    data = bpy.data.meshes.new("Tooling profile")
    vertices, faces = extruded(profile, depth)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    tool = bpy.data.objects.new("Temporary die", data)
    scene.collection.objects.link(tool)
    if liner:
        obj.data.materials.append(liner)
        tool.data.materials.append(liner)
    mod = obj.modifiers.new("Cut through the solid", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    if liner:
        mod.material_mode = "TRANSFER"
    mod.object = tool
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def arch(width, bottom, shoulders, top, resolution=20):
    half = width / 2
    return [(-half, bottom), (half, bottom), *[
        (half * cos(i * pi / resolution), shoulders + (top - shoulders) * sin(i * pi / resolution))
        for i in range(resolution + 1)
    ]]


def tower_profile(foot, neck, top):
    return [(.133, foot * .96), (.144, foot), (.161, foot * .996), (.21, foot * .94),
            (.25 + (top - .40) * .37, foot * .79), (top - .092, neck * 1.17),
            (top - .026, neck * 1.015), (top, neck)]


def tower_face(foot, neck, top):
    contour = tower_profile(foot, neck, top)
    def front(x, z):
        start, end = next(((a, b) for a, b in zip(contour, contour[1:]) if a[0] <= z <= b[0]),
                          (contour[0], contour[1]))
        fraction = max(0, min(1, (z - start[0]) / (end[0] - start[0])))
        radius = start[1] + fraction * (end[1] - start[1])
        return -sqrt(max(.001, radius * radius - x * x))
    return front

def station_inlays(piece, foot, neck, top, extent):
    front = tower_face(foot, neck, top)
    base = .155
    for side in (-1, 1):
        piece.badge("central station light", 0, [
            (base, .026), (extent - .030, .026), (extent - .013, .023), (extent - .004, .015),
            (extent, .003),
        ], front, "signal", side)
        for x in (-.058, .058):
            h = base + (extent - base) * .68
            piece.badge("flank panel", x, [(base, .052), (base + .03, .043), (h - .026, .035),
                        (h - .008, .023), (h, .008)], front, "panel", side)


def pawn(piece):
    piece.base(.235)
    piece.enamel_tower("pawn skirt", .172, .091, .418)
    p = tower_face(.172, .091, .418)
    for side in (-1, 1):
        for x in (-.095, .095):
            piece.badge("low arched panel", x, [(.154, .028), (.190, .024), (.231, .014), (.244, .003)], p, "panel", side)
    piece.collar("lower throat band", .414, .105, .022)
    piece.collar("upper throat band", .443, .090, .016)
    piece.sphere("round clerk's knob", (0, 0, .555), (.131, .131, .120), "body")
    piece.collar("equator of the knob", .544, .134, .019)


def knight(piece):
    piece.base(.252)
    outline = [(-.180, .134), (.163, .134), (.163, .169), (.151, .232), (.158, .306),
               (.184, .389), (.219, .476), (.231, .563), (.224, .639), (.209, .706),
               (.181, .761), (.146, .807), (.106, .844), (.054, .871), (.005, .880),
               (-.043, .930), (-.078, .931), (-.083, .911), (-.071, .856),
               (-.125, .840), (-.170, .816), (-.174, .785), (-.200, .755), (-.222, .718),
               (-.247, .687), (-.271, .640), (-.291, .599), (-.280, .562), (-.257, .540),
               (-.222, .529), (-.190, .538), (-.176, .566), (-.152, .580), (-.129, .587),
               (-.078, .614), (-.044, .607), (-.057, .543), (-.091, .494), (-.130, .449),
               (-.173, .387), (-.202, .329), (-.204, .276), (-.186, .212)]
    levels = [(-.140, .79), (-.133, .89), (-.119, .96), (-.093, .99), (-.051, 1),
              (0, 1), (.051, 1), (.093, .99), (.119, .96), (.133, .89), (.140, .79)]
    vertices = []
    for y, ratio in levels:
        for x, z in outline:
            upper = max(.27, min(1, (z - .17) / .31))
            taper = 1 - (1 - ratio) * upper
            vertices.append((-.065 + (x + .065) * taper, y * (.81 + .19 * upper), .649 + (z - .649) * taper))
    length = len(outline)
    faces = [tuple(reversed(range(length)))]
    for level in range(len(levels) - 1):
        a, b = level * length, (level + 1) * length
        for i in range(length):
            j = (i + 1) % length
            faces.append((a + i, a + j, b + j, b + i))
    faces.append(tuple(range(len(vertices) - length, len(vertices))))
    geometry = piece.mesh("shaped neck and cheek", vertices, faces, "body", True)
    geometry.data.polygons[0].use_smooth = geometry.data.polygons[-1].use_smooth = False
    ear = [(-.139, .830), (-.169, .910), (-.168, .939), (-.146, .940), (-.127, .924),
           (-.097, .891), (-.085, .846)]
    piece.shape("second raised ear", ear, (.006, .103), "body", .011)
    mane = [(.027, .873), (.100, .857), (.163, .809), (.202, .750), (.228, .666),
            (.244, .571), (.228, .480), (.202, .397), (.166, .373), (.177, .446),
            (.195, .525), (.196, .599), (.183, .690), (.153, .752), (.108, .798), (.050, .828)]
    piece.shape("petrol cast mane", mane, (-.102, .102), "panel", .007)
    for side in (-1, 1):
        face = side * -.129
        piece.sphere("bronze eye socket", (-.141, face * 1.093, .744), (.022, .011, .022), "metal")
        piece.sphere("dark eye", (-.143, face * 1.17, .744), (.012, .007, .012), "panel")
        piece.sphere("brass eye reflection", (-.147, face * 1.195, .749), (.0062, .003, .005), "metal")
        piece.sphere("nostril", (-.268, face * .87, .605), (.010, .006, .014), "panel")
        noseband = [(-.266, face * .91, .659), (-.231, face * 1.024, .648), (-.198, face * 1.06, .623),
                    (-.180, face * 1.12, .606), (-.159, face * 1.12, .616), (-.116, face * 1.16, .652),
                    (-.066, face * 1.14, .692), (-.031, face * 1.07, .737), (-.013, face * .92, .792)]
        piece.tube("enamel bridle", noseband, .0105, "panel")
        piece.sphere("round bridle fastener", (-.181, face * 1.20, .608), (.020, .010, .020), "metal")
        piece.tube("fine edge of mane", [(x, face * .83, z) for x, z in mane[:9]], .0052, "metal")
        for center in (-.064, 0, .064):
            height = .318 if center == 0 else .282
            piece.badge("octagonal stall badge", center, [(.150, .030), (height - .021, .030),
                        (height - .006, .023), (height, .008)], lambda _x, _z: -.120, "panel", side)
    return geometry


def bishop(piece):
    piece.base(.228)
    piece.enamel_tower("bishop skirt", .166, .091, .562)
    station_inlays(piece, .166, .091, .562, .438)
    piece.collar("lower brass neck band", .548, .113, .026)
    piece.collar("upper brass neck band", .602, .095, .021)
    mitre = piece.lathe("almond mitre", [(.613, .071), (.631, .088), (.661, .108), (.710, .130), (.759, .139),
                       (.806, .131), (.846, .117), (.884, .097), (.922, .074), (.962, .046),
                       (.998, .017), (1.004, .009)], "body", 80)
    slot = [(-.103, .687), (-.088, .676), (.092, .888), (.078, .899)]
    cut(mitre, slot, (-.19, -.038), piece.finish["panel"])
    cut(mitre, [(-x, z) for x, z in slot], (.037, .19), piece.finish["panel"])
    round_edges(mitre, .0035, 2)
    piece.sphere("finial bead", (0, 0, 1.026), (.028, .028, .028), "metal")


def rook(piece):
    piece.base(.280)
    pillars = piece.mesh("tapered gate tower", [
        (sx * rx, sy * ry, z) for z, rx, ry in ((.130, .229, .184), (.678, .192, .165))
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], "body")
    gate = arch(.214, .098, .333, .456)
    cut(pillars, gate, (-.32, .32), piece.finish["panel"])
    round_edges(pillars, .009)
    piece.box("brass parapet belt", (0, 0, .663), (.449, .398, .038), "metal")
    piece.box("enamel parapet body", (0, 0, .710), (.485, .427, .079), "body", .014)
    for side in (-1, 1):
        for x in (-.192, 0, .192):
            piece.box("raised front crenellation", (x, side * .168, .787), (.098, .081, .115), "body", .013)
        piece.box("side crenellation", (side * .196, 0, .784), (.087, .090, .107), "body", .013)
        for flank in (-1, 1):
            panel = [(flank * x, z) for x, z in
                     ((.151, .176), (.174, .176), (.174, .577), (.083, .577), (.151, .514))]
            for shape, color, offset in (
                (panel, "metal", .003),
                ([(.149 * flank + (x - .149 * flank) * .87, .39 + (z - .39) * .96)
                  for x, z in panel], "panel", .005),
            ):
                xyz = [(x, side * (-.184 + (z - .130) * .019 / .548 - offset), z)
                       for x, z in shape]
                faces = [(4, 3, 2, 1, 0)] if side * flank == 1 else [(0, 1, 2, 3, 4)]
                piece.mesh("flush checkpoint pier panel", xyz, faces, color)
        path = arch(.222, .136, .333, .459)
        piece.tube("arched opening rim", [(x, side * (-.186 + .029 * (z - .15)), z)
                   for x, z in [path[1], *path[2:], path[0]]], .0058, "metal")


def queen(piece):
    piece.base(.241)
    piece.enamel_tower("signet skirt", .185, .091, .753)
    station_inlays(piece, .185, .091, .753, .509)
    piece.collar("rounded crown neck ring", .725, .115, .034)
    piece.collar("brass signet lip", .771, .110, .019)
    sides = 100
    vertices = []
    profiles = [(.784, .097, 0), (.795, .112, 0), (.853, .123, .015), (.938, .160, .045),
                (.947, .178, .086), (.940, .166, .083), (.919, .147, .062), (.854, .103, .018),
                (.833, .085, 0)]
    for z, radius, rise in profiles:
        for i in range(sides):
            a = 2 * pi * i / sides + pi / 2
            point = max(0, cos(5 * (a - pi / 2))) ** 2.6
            r = radius + .023 * point * (rise / .086)
            vertices.append((r * cos(a), r * sin(a), z + rise * point))
    faces = []
    for row in range(len(profiles)):
        for i in range(sides):
            j = (i + 1) % sides
            n = ((row + 1) % len(profiles)) * sides
            faces.append((row * sides + i, row * sides + j, n + j, n + i))
    piece.mesh("flared five-point solid crown", vertices, faces, "metal", True)
    piece.lathe("recessed ink enamel seal", [(.908, .127), (.930, .139), (.931, .126), (.921, .097)], "panel")
    for i in range(5):
        a = 2 * pi * i / 5 + pi / 2
        piece.sphere("ball on crown tip", (.200 * cos(a), .200 * sin(a), 1.036), (.020, .020, .020), "metal")



envoy_template, envoy_finishes = import_envoy(args.envoy.resolve())
builders = (pawn, knight, bishop, rook, queen)
pieces = []
for side in ("w", "b"):
    for role, sculpt in zip(ROLES[:-1], builders):
        piece = Piece(side, role)
        sculpt(piece)
        pieces.append(piece)
    envoy = Piece(side, "king")
    statue = envoy_template.copy()
    statue.name = side + "_envoy"
    scene.collection.objects.link(statue)
    statue.parent = envoy.root
    statue.material_slots[0].link = "OBJECT"
    statue.material_slots[0].material = envoy_finishes[side]
    envoy.parts.append(statue)
    pieces.append(envoy)
bpy.data.objects.remove(envoy_template, do_unlink=True)

# The editable studio lays the figures out beside the original plate.
for index, piece in enumerate(pieces):
    piece.root.location = ((index % 6 - 2.5) * .68, 0 if index < 6 else 1.45, 0)
reference = bpy.data.images.load(str(ART / "concept-envoy.png"), check_existing=True)
reference.pack()
plate = bpy.data.objects.new("Original ImageGen plate", None)
scene.collection.objects.link(plate)
plate.empty_display_type = "IMAGE"
plate.data = reference
plate.empty_display_size = 4.12
plate.location = (0, 2.9, 1.06)
plate.rotation_euler.x = pi / 2
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.color_type = "MATERIAL"
            space.region_3d.view_rotation = Vector((0, -6, 3.2)).to_track_quat("Z", "Y")
            space.region_3d.view_distance = 6.8
            space.region_3d.view_location = (0, .80, .64)
bpy.ops.object.select_all(action="DESELECT")
args.blend.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)

for piece in pieces:
    piece.root.location = (0, 0, 0)
    if len(piece.parts) == 1:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for obj in piece.parts:
        for layer in list(obj.data.uv_layers):
            obj.data.uv_layers.remove(layer)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = piece.parts[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    bpy.context.object.name = piece.root.name + "_mesh"

bpy.ops.object.select_all(action="DESELECT")
for piece in pieces:
    piece.root.select_set(True)
    for obj in piece.root.children_recursive:
        obj.select_set(True)
args.output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_format="GLB",
                          use_selection=True, export_animations=False, export_extras=False)
