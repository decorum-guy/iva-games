"""Machined fittings for the two editions of the regulator chess set."""

import math

import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt


def crown_button(clock):
    rings = []
    for row, radius, knurl in (
        (202, 14, 0),
        (200, 21, 0.5),
        (196, 22, 1.8),
        (190, 21, 1.8),
        (188, 18, 0.4),
        (187, 14, 0),
    ):
        rings.append(
            [
                clock.pt(
                    94 + (radius + knurl * (index % 2)) * math.cos(angle),
                    row,
                    (radius + knurl * (index % 2)) * math.sin(angle),
                )
                for index in range(32)
                for angle in [index * math.tau / 32]
            ]
        )
    casting = clock.b.shell(rings, "metal", smooth=False)
    casting.name = "Fluted winding crown"
    clock.b.bevel(casting, 0.0009, 2)


def dial_bezel(clock, sign):
    """A rolled edge, sunken enamel face and one domed hand on each side."""
    for outer, inner, depth, offset, material in (
        (58.5, 53.8, 4.5, 23.8, "body"),
        (55.0, 51.8, 4.6, 25.9, "light"),
        (52.1, 49.0, 3.8, 23.4, "inset"),
    ):
        clock.washer(94, 291, outer, inner, depth, offset * sign, material, 0.7)
    clock.shaft(94, 291, 49.5, 2.4, 22.4 * sign, "dial").name = "Recessed dial"
    direction = [(91, 290), (124.5, 260.5), (131.5, 255), (129, 261.5), (97.5, 294.5)]
    clock.face(direction, 3.8, "metal", 26.3 * sign, 0.8).name = "Single watch hand"
    clock.b.orb(clock.pt(94, 291, sign * 29.2), (0.029, 0.012, 0.029), "metal", 32).name = "Bearing cap"


def bore_wheel(clock, cast):
    """The lower shoulder has a real opening all the way through its casting."""
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=64, radius=0.103, depth=0.39, location=clock.pt(312, 345), rotation=(math.pi / 2, 0, 0)
    )
    tool = bpy.context.object
    cutter = cast.modifiers.new("Wheel pocket", "BOOLEAN")
    cutter.operation = "DIFFERENCE"
    cutter.solver = "EXACT"
    cutter.object = tool
    bpy.context.view_layer.objects.active = cast
    bpy.ops.object.modifier_apply(modifier=cutter.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def clock_head(clock):
    """Carve the skull in horizontal sections from the chin through the brow.

    The cheek and the raised upper lid are part of the same volume as the
    muzzle. Each section is fitted to the visible outline of the elevation.
    """
    stations = [
        (191, 208, 272, 9),
        (185, 218, 269, 14),
        (181, 222, 263, 18.5),
        (178, 224, 255, 19),
        (175, 225, 247, 20),
        (176, 231, 240, 20),
        (179, 239, 231, 21),
        (183, 250, 224, 23),
        (186, 267, 219, 26),
        (188, 276, 214, 29),
        (191, 282, 207, 32),
        (195, 284, 198, 33),
        (198, 284, 190, 34),
        (200, 284, 186, 34),
        (203, 283, 181, 34),
        (206, 283, 177, 34),
        (209, 282, 173, 33),
        (213, 281, 168, 33),
        (215, 279, 163, 32),
        (222, 275, 154, 29),
        (231, 268, 145, 24),
        (237, 262, 135, 18),
        (239, 254, 128, 10),
    ]
    rings = []
    for front, rear, row, depth in stations:
        ring = []
        for j in range(48):
            angle = math.tau * j / 48
            x = front + (rear - front) * (1 - math.cos(angle)) / 2
            cheek = 11 * math.exp(-(((x - 258) / 22) ** 2) - ((row - 192) / 26) ** 2)
            lid = 4.5 * math.exp(-(((row - (177 - 0.44 * (x - 226))) / 3.8) ** 2) - ((x - 226) / 16) ** 4)
            flank = math.sin(angle)
            side = math.copysign(abs(flank) ** 0.62, flank) * (depth + cheek + lid)
            ring.append(clock.pt(x, row, side))
        rings.append(ring)
    head = clock.b.shell(rings, "body", smooth=True)
    head.name = "Carved muzzle, cheek and eyelid"
    for sign in (-1, 1):
        for label, x, row, side, dimensions, tilt in (
            ("Recessed nostril", 193, 244.5, 18.7, (0.017, 0.026, 0.026), -0.22),
            ("Eye beneath the brow", 228, 180.5, 32.4, (0.054, 0.028, 0.0135), -0.43),
            ("Mouth at the lip", 207, 258, 17.1, (0.038, 0.020, 0.0065), -0.88),
        ):
            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=32, ring_count=16, location=clock.pt(x, row, sign * side)
            )
            tool = bpy.context.object
            tool.scale = dimensions
            tool.rotation_euler.y = tilt
            tool.data.materials.append(clock.b.materials["inset"])
            cut = head.modifiers.new(label, "BOOLEAN")
            cut.operation = "DIFFERENCE"
            cut.solver = "EXACT"
            cut.material_mode = "TRANSFER"
            cut.object = tool
            bpy.context.view_layer.objects.active = head
            bpy.ops.object.modifier_apply(modifier=cut.name)
            bpy.data.objects.remove(tool, do_unlink=True)


def escapement_drum(clock, row):
    rings = []
    for x, radius in (
        (609, 21),
        (614, 25),
        (616, 28.5),
        (622, 28.5),
        (623.5, 25),
        (627, 25),
        (629, 28),
        (676, 29.7),
        (681, 28),
        (683.5, 25),
        (686, 25),
        (688, 29),
        (699, 29),
        (706, 25),
        (711, 21),
    ):
        rings.append(
            [
                clock.pt(x, row + radius * math.sin(a), radius * 0.80 * math.cos(a))
                for a in (math.tau * j / 64 for j in range(64))
            ]
        )
    barrel = clock.b.shell(rings, "drum", smooth=True)
    barrel.name = "Stepped flywheel barrel"
    barrel.data.materials.append(clock.b.materials["inset"])
    for poly in barrel.data.polygons[:-2]:
        if poly.index // 64 in (4, 9):
            poly.material_index = 1
    clock.rod((598, row, 0), (723, row, 0), 12, "inset")
    drum_bearings(clock, row)


def ear(clock, sign):
    sections = [
        (251, 151, 22, 14.5, 8),
        (251, 143, 24, 13, 8.5),
        (247, 132, 28, 10.1, 6.8),
        (241, 119, 32, 6.4, 4.8),
        (234, 107, 35, 1.4, 1.8),
    ]
    rings = [
        [
            clock.pt(x + rx * math.cos(a), y, sign * (depth + ry * math.sin(a)))
            for a in (i * math.tau / 24 for i in range(24))
        ]
        for x, y, depth, rx, ry in sections
    ]
    clock.b.shell(rings, "body", smooth=True).name = "Upright ear"
    inner = [(237, 115), (244, 125), (252, 143), (247, 140), (241, 132)]
    clock.face(inner, 3.4, "inset", sign * 34, 1.4).name = "Inner ear fold"


def metronome(clock):
    for sign in (-1, 1):
        clock.washer(449, 332, 20.5, 14, 4.3, sign * 17.8, "inset", 1)
        clock.b.orb(clock.pt(449, 332, sign * 19.5), (0.047, 0.014, 0.047), "metal", 36)
    # A sliding weight has two collars and a narrower shank on the same axis.
    clock.rod((472, 243, 0), (474, 237.0, 0), 12.0, "metal", 11.0)
    clock.rod((478.5, 220.3, 0), (480, 215.4, 0), 10.8, "metal", 11.7)
    clock.rod((449, 332, 0), (490, 164, 0), 4.4, "metal", 3.3)


def drum_bearings(clock, row):
    for sign, start in ((-1, 581), (1, 738)):
        for at, until, radius, material in (
            (0, 3.5, 17, "inset"),
            (3.0, 6.8, 14, "metal"),
            (6.2, 8.5, 8, "body"),
        ):
            clock.rod((start + sign * at, row, 0), (start + sign * until, row, 0), radius, material)


def geneva_wheel(clock, outline, cx, cy):
    """Grind a continuous chamfer to the six re-entrant edges of the wheel.

    The face depth is a function of distance to the cutter. This gives
    narrow tips a shallower face automatically, even where an offset outline
    would cross itself. Both sides are ground from the same boundary.
    """
    boundary = [Vector(point) for point in outline]
    count = len(boundary)
    segments = [(p, boundary[(i + 1) % count] - p) for i, p in enumerate(boundary)]
    edges = [(i, (i + 1) % count) for i in range(count)]
    sites = boundary.copy()
    spacing = 3.5
    row = min(v.y for v in boundary) + spacing / 2
    while row < max(v.y for v in boundary):
        crossings = sorted(
            p.x + (row - p.y) * d.x / d.y for p, d in segments if (p.y > row) != (p.y + d.y > row)
        )
        for left, right in zip(crossings[::2], crossings[1::2]):
            x = left + spacing / 2
            while x < right:
                sites.append(Vector((x, row)))
                x += spacing
        row += spacing
    coords, _, triangles, sources, _, regions = delaunay_2d_cdt(
        sites, edges, [list(range(count))], 1, 0.00001
    )
    triangles = [tuple(face) for face, region in zip(triangles, regions) if 0 in region]
    # Check the ground faces cover precisely the closed blank, including the
    # two undercut mouths below the central shaft.
    expected_area = abs(sum(p.cross(d) for p, d in segments)) / 2
    area = sum(abs((coords[b] - coords[a]).cross(coords[c] - coords[a])) / 2 for a, b, c in triangles)
    if abs(area - expected_area) > expected_area * 0.00002:
        raise ValueError(f"Open wheel face: {area:.3f} of {expected_area:.3f}")

    rims = {source: i for i, source_ids in enumerate(sources) for source in source_ids if source < count}
    heights = []
    for v in coords:
        nearest = min(
            (v - (p + d * max(0, min(1, (v - p).dot(d) / d.length_squared)))).length for p, d in segments
        )
        radius = math.hypot(v.x - cx, v.y - cy)
        width = 4.5 + 9 * max(0, min(1, (98 - radius) / 46))
        u = min(1, nearest / width)
        heights.append(12 + 11 * u * (1.20 - 0.20 * u))
    vertices = [clock.pt(v.x, v.y, sign * h) for sign in (-1, 1) for v, h in zip(coords, heights)]
    n = len(coords)
    faces = [tuple(reversed(tri)) for tri in triangles]
    faces += [tuple(n + i for i in tri) for tri in triangles]
    for a, b in edges:
        i, j = rims[a], rims[b]
        faces.append((i, j, n + j, n + i))
    wheel = clock.b.mesh("Ground Geneva wheel", vertices, faces, "body")
    wheel.data.materials.append(clock.b.materials["cut"])
    for face in wheel.data.polygons:
        if face.index < 2 * len(triangles):
            face.use_smooth = True
        else:
            face.material_index = 1


def fan(clock):
    """Pleated finial on the Geneva wheel. Each leaf has a full rear ridge."""
    for i, angle in enumerate((-30, -15, 0, 15, 30)):
        a = math.radians(angle)
        bottom = 863 + 0.36 * angle
        top = 863 + 0.53 * angle + 39 * math.sin(a)
        y = 87 + abs(angle) * 0.66
        crest = 2 + abs(angle) * 0.19
        rings = []
        for x, row, width, depth in (
            (bottom, 146, 8.3, 10),
            (0.72 * bottom + 0.28 * top, 130, 9, 13),
            (top, y + 2, 13.4, 15),
            (top, y, 12.6, 13),
        ):
            rings.append(
                [
                    clock.pt(x + dx * width, row, crest + dd * depth)
                    for dx, dd in ((-1, -0.60), (0, -1), (0.98, -0.60), (1, 0.57), (0, 1), (-1, 0.58))
                ]
            )
        blade = clock.b.shell(rings, "body", smooth=False)
        blade.name = "Pleat " + str(i + 1)
        blade.data.materials.append(clock.b.materials["light"])
        for p in blade.data.polygons:
            if p.normal.x < -0.40 and abs(p.normal.y) > 0.25:
                p.material_index = 1
        clock.b.bevel(blade, 0.0018, 2)


def pendulum(clock, sign):
    clock.shaft(1073, 292, 34.5, 6.5, sign * 20, "inset")
    clock.washer(1073, 291, 33.2, 28.5, 4.3, sign * 23.4, "metal", 1.3)
    clock.b.orb(
        clock.pt(1073, 291, sign * 25.4), (0.098, 0.030, 0.101), "metal", 48
    ).name = "Bowed pendulum lens"
