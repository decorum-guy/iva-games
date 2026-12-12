"""Load-bearing optics, stairwell and lantern room of the maritime observatory."""

import math

import bmesh
import bpy
from atelier import ball, mesh, skin, stem

TAU = math.tau


def courses(name, stations, sides, finishes, phase=0, aspect=1, centre=(0, 0)):
    """Each step in the moulding shares the boundary of the preceding material."""
    x0, y0 = centre
    rings = [
        [
            (
                x0 + r * math.cos(phase + TAU * j / sides),
                y0 + aspect * r * math.sin(phase + TAU * j / sides),
                z,
            )
            for j in range(sides)
        ]
        for z, r, _ in stations
    ]
    obj = skin(name, rings, finishes[0], smooth=sides >= 32)
    for m in finishes[1:]:
        obj.data.materials.append(m)
    for face in obj.data.polygons[1:-1]:
        face.material_index = stations[(face.index - 1) // sides + 1][2]
    return obj


def box(name, centre, size, material, bevel=0.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if bevel:
        rounding = obj.modifiers.new("Broken edge", "BEVEL")
        rounding.width = bevel
        rounding.segments = 3
        bpy.ops.object.modifier_apply(modifier=rounding.name)
        normals = obj.modifiers.new("Broad flat faces", "WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=normals.name)
    return obj


def pipe(name, points, radius, material):
    return stem(
        name, [(*point, radius) for point in points], material, samples=3, sides=12
    )


def fastener(x, y, z, radius, m):
    return ball("Domed brass pin", (x, y, z), (radius, radius, radius), m["lip"], 16, 8)


def sole(width, aspect, top, m):
    base = courses(
        "Stepped octagonal casting",
        [
            (0, width * 0.976, 2),
            (0.003, width * 0.989, 2),
            (0.009, width, 1),
            (0.025, width, 1),
            (0.035, width * 0.995, 2),
            (0.040, width * 0.987, 1),
            (0.044, width * 0.987, 0),
            (top * 0.61, width * 0.98, 0),
            (top * 0.63, width * 0.972, 0),
            (top * 0.87, width * 0.866, 0),
            (top * 0.94, width * 0.86, 0),
            (top - 0.003, width * 0.839, 0),
            (top, width * 0.83, 0),
        ],
        8,
        [m["case"], m["brass"], m["bronze"]],
        math.pi / 8,
        aspect,
    )
    lip = width * math.cos(math.pi / 8)
    for i in range(8):
        a = i * TAU / 8
        for direction in (-1, 1):
            tangent = direction * width * 0.19
            x = math.cos(a) * lip - math.sin(a) * tangent
            y = (math.sin(a) * lip + math.cos(a) * tangent) * aspect
            fastener(x, y, 0.021, 0.0046, m)
    return base


def pawn(m):
    base = sole(0.232, 0.95, 0.168, m)
    courses(
        "Vented lower lamp holder",
        [
            (0.155, 0.155, 0),
            (0.162, 0.163, 0),
            (0.185, 0.16, 0),
            (0.196, 0.149, 2),
            (0.208, 0.142, 1),
            (0.215, 0.154, 0),
            (0.224, 0.157, 0),
            (0.229, 0.152, 2),
        ],
        40,
        [m["brass"], m["case"], m["bronze"]],
    )
    courses(
        "Golden flame behind the louvers",
        [
            (0.223, 0.116, 0),
            (0.242, 0.123, 0),
            (0.421, 0.105, 0),
            (0.475, 0.095, 0),
            (0.479, 0.086, 0),
        ],
        48,
        [m["wick"]],
    )
    # Each course is made of four flared shutters. The dipped centre of a
    # shutter leaves a curved slit through to the warm core at either edge.
    for i in range(4):
        z = 0.232 + i * 0.054
        r = 0.148 - i * 0.0043
        for sector in range(4):
            shell = []
            for j in range(25):
                u = 2 * j / 24 - 1
                a = (sector + 0.5) * math.pi / 2 + u * (math.pi / 4 - 0.02)
                crest = abs(u) ** 1.5
                toe = z - 0.004 + 0.024 * crest
                # The amber return runs up and over the lip. A purely vertical
                # strip disappears under the white glass at the high camera.
                profile = [
                    (r - 0.010, toe + 0.003),
                    (r - 0.001, toe),
                    (r + 0.005, toe + 0.004),
                    (r + 0.003, toe + 0.009),
                    (r - 0.008, toe + 0.014),
                    (r - 0.030, z + 0.035),
                    (r - 0.036, z + 0.037),
                    (r - 0.040, z + 0.032),
                    (r - 0.019, toe + 0.006),
                ]
                shell.append(
                    [
                        (radius * math.sin(a), -radius * math.cos(a), elev)
                        for radius, elev in profile
                    ]
                )
            panel = skin("Scalloped porcelain shutter", shell, m["alabaster"])
            panel.data.materials.append(m["pearl"])
            panel.data.materials.append(m["glazeEdge"])
            for face in panel.data.polygons[1:-1]:
                band = (face.index - 1) % len(profile)
                if band in (1, 2, 3, 7, 8):
                    face.material_index = 2
                elif band == 5:
                    face.material_index = 1
    for i in range(4):
        angle = i * TAU / 4
        x, y = math.sin(angle), -math.cos(angle)
        rail = box(
            "Pressed brass lantern stay",
            (0.145 * x, 0.145 * y, 0.353),
            (0.019, 0.016, 0.258),
            m["brass"],
            0.0035,
        )
        rail.rotation_euler.z = angle
        for z, r in [(0.235, 0.0085), (0.452, 0.0085)]:
            fastener(0.15 * x, 0.15 * y, z, r, m)
    courses(
        "Spun enamel ventilator cap",
        [
            (0.457, 0.127, 2),
            (0.462, 0.150, 0),
            (0.472, 0.158, 0),
            (0.485, 0.159, 1),
            (0.494, 0.153, 0),
            (0.501, 0.142, 1),
            (0.518, 0.135, 1),
            (0.548, 0.104, 1),
            (0.568, 0.070, 1),
            (0.576, 0.041, 1),
            (0.583, 0.031, 0),
            (0.591, 0.024, 1),
            (0.594, 0.007, 1),
        ],
        64,
        [m["brass"], m["case"], m["bronze"]],
    )
    for sign in (-1, 1):
        for x, r, size, mat in [
            (0.155, 0.037, 0.025, "brass"),
            (0.174, 0.031, 0.018, "lip"),
            (0.189, 0.019, 0.008, "bronze"),
        ]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=40,
                radius=r,
                depth=size,
                location=(sign * x, 0, 0.458),
                rotation=(0, math.pi / 2, 0),
            )
            boss = bpy.context.object
            boss.name = "Handle pivot with raised boss"
            boss.data.materials.append(m[mat])
    wire = [(-0.166, 0, 0.455), (-0.166, 0, 0.555), (-0.166, 0, 0.575)]
    wire += [
        (-0.166 * math.cos(a), 0, 0.576 + 0.173 * math.sin(a))
        for a in (j * math.pi / 24 for j in range(25))
    ]
    wire += [(0.166, 0, 0.55), (0.166, 0, 0.455)]
    pipe("Solid brass carrying bow around open air", wire, 0.0116, m["brass"])
    return base


def facade(m):
    # The opening passes through the front face. There is no cutaway in either
    # side elevation. Outer corners taper toward the corbel below the parapet.
    radius = 0.124
    z0 = 0.420
    top = 0.718
    stations = [(-0.216, 0.201), (-0.155, 0.201), (-radius, 0.201), (-radius, z0)]
    stations += [
        (radius * math.cos(a), z0 + 0.187 * math.sin(a))
        for a in ((24 - i) * math.pi / 24 for i in range(1, 24))
    ]
    stations += [(radius, z0), (radius, 0.201), (0.155, 0.201), (0.216, 0.201)]
    verts = []
    faces = []
    slots = []
    for x, z in stations:
        for xx, y, zz in [
            (x, -0.183, z),
            (x * 0.89, -0.157, top),
            (x * 0.89, -0.117, top),
            (x, -0.131, z),
        ]:
            verts.append((xx, y, zz))
    for j in range(len(stations) - 1):
        for d in range(4):
            q = 4 * j + d
            r = 4 * j + (d + 1) % 4
            faces.append((q, q + 4, r + 4, r))
            slots.append(1 if d == 2 or (d == 3 and 2 <= j < len(stations) - 3) else 0)
    faces += [(0, 1, 2, 3), tuple(range(len(verts) - 4, len(verts)))]
    slots += [0, 0]
    obj = mesh("Vaulted entrance and deep stone soffit", verts, faces, m["case"], False)
    obj.data.materials.append(m["niche"])
    for face, slot in zip(obj.data.polygons, slots):
        face.material_index = slot
    # A gentle bevel catches light along the carved arch without turning it gold.
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("Stone arris", "BEVEL")
    mod.width = 0.0035
    mod.segments = 2
    bpy.ops.object.modifier_apply(modifier=mod.name)


def stepped_wall(name, side, m):
    vertices = [
        (side * dx, y, z)
        for z, dx, depth in [(0.200, 0.206, 0.189), (0.705, 0.172, 0.158)]
        for dx, y in [
            (dx, -depth),
            (dx, depth),
            (dx - 0.048, depth),
            (dx - 0.048, -depth),
        ]
    ]
    casing = mesh(
        name,
        vertices,
        [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ],
        m["case"],
        False,
    )
    casing.data.materials.append(m["niche"])
    casing.data.polygons[4].material_index = 1
    # A narrow inset-looking embrasure on the intact exterior flank.
    y0 = 0.005
    z0 = 0.463
    for radius, fill, offset in [
        (0.037, m["brass"], 0.0),
        (0.028, m["black"], 0.0035),
        (0.014, m["amber"], 0.006),
    ]:
        path = [(-radius, -0.066), (radius, -0.066), (radius, 0.047)] + [
            (
                radius * math.cos(j * math.pi / 12),
                0.047 + radius * math.sin(j * math.pi / 12),
            )
            for j in range(1, 13)
        ]
        poly = [
            (side * (0.195 + offset - (z0 + dz - 0.4) * 0.068), y0 + y, z0 + dz)
            for y, dz in path
        ]
        mesh(
            "Rebated arched flank window", poly, [tuple(range(len(poly)))], fill, False
        )


def rook(m):
    base = sole(0.308, 0.97, 0.178, m)
    courses(
        "Tower threshold",
        [
            (0.165, 0.246, 0),
            (0.179, 0.248, 0),
            (0.186, 0.247, 1),
            (0.198, 0.241, 1),
            (0.202, 0.228, 0),
        ],
        8,
        [m["case"], m["brass"]],
        math.pi / 8,
        0.96,
    )
    box(
        "Inset stairwell floor",
        (0, -0.006, 0.205),
        (0.341, 0.332, 0.008),
        m["well"],
        0.002,
    )
    facade(m)
    for side in (-1, 1):
        stepped_wall("Continuous wall enclosing the stair", side, m)
    # Daylight crosses the inner gallery through the narrower rear arcade.
    # The window is above its sill; each long outer flank remains solid.
    bottom, spring, radius = 0.344, 0.445, 0.093
    box(
        "Stonework below gallery window",
        (0, 0.154, (bottom + 0.20) / 2),
        (0.349, 0.045, bottom - 0.20),
        m["step"],
        0.004,
    )
    for sign in (-1, 1):
        box(
            "Rear jamb beside gallery window",
            (sign * 0.139, 0.154, 0.504),
            (0.092, 0.045, 0.32),
            m["case"],
            0.004,
        )
    rows = []
    for j in range(25):
        a = j * math.pi / 24
        x = radius * math.cos(a)
        inside = spring + 0.127 * math.sin(a)
        rows.append(
            [
                (x, 0.127, inside),
                (x, 0.127, 0.705),
                (x, 0.177, 0.705),
                (x, 0.177, inside),
            ]
        )
    arch = skin("Arched gallery window", rows, m["case"], False)
    arch.data.materials.append(m["step"])
    for face in arch.data.polygons:
        if face.index > 0 and (face.index - 1) % 4 == 3:
            face.material_index = 1
    box(
        "Warm threshold of rear arcade",
        (0, 0.145, bottom),
        (0.202, 0.063, 0.017),
        m["brass"],
        0.003,
    )
    for sign in (-1, 1):
        for end in (-1, 1):
            # Each pier runs from its shoe up to the coping on the same axis.
            footprint = [
                (-0.032, -0.031),
                (0.032, -0.031),
                (0.032, 0.031),
                (-0.032, 0.031),
            ]
            rings = []
            for z, cx, cy, r in [
                (0.197, 0.185, 0.165, 1.3),
                (0.266, 0.18, 0.163, 1.14),
                (0.635, 0.153, 0.143, 0.94),
                (0.716, 0.149, 0.14, 1),
            ]:
                rings.append(
                    [(sign * cx + x * r, end * cy + y * r, z) for x, y in footprint]
                )
            skin("Tapered corner pier", rings, m["edge"], False)
            box(
                "Cast bronze corner shoe",
                (sign * 0.185, end * 0.174, 0.237),
                (0.081, 0.068, 0.084),
                m["brass"],
            )
            for z in (0.214, 0.261):
                fastener(sign * 0.185, end * 0.209, z, 0.0065, m)
    for i in range(8):
        x = -0.128 + i * 0.035
        top = 0.214 + i * 0.023
        tread = box(
            "Internal stair tread " + str(i + 1),
            (x, 0.0, (0.199 + top) / 2),
            (0.038, 0.148, top - 0.199),
            m["step"],
            0.002,
        )
        tread.data.materials.append(m["riser"])
        for face in tread.data.polygons:
            if face.normal.z < 0.40:
                face.material_index = 1
        box(
            "Worn brass nosing",
            (x - 0.0165, 0, top),
            (0.007, 0.151, 0.006),
            m["brass"],
            0.0013,
        )
    for y in (-0.078, 0.077):
        for i in (0, 2, 4, 6, 7):
            x = -0.143 + i * 0.035
            z = 0.213 + i * 0.023
            pipe(
                "Internal baluster", [(x, y, z), (x, y, z + 0.077)], 0.0046, m["brass"]
            )
        pipe(
            "Internal stair handrail",
            [
                (-0.148, y, 0.292),
                (-0.074, y, 0.34),
                (0.026, y, 0.404),
                (0.119, y, 0.462),
                (0.142, y, 0.462),
            ],
            0.0065,
            m["lip"],
        )
    box("Landing inside tower", (0, 0.091, 0.389), (0.306, 0.080, 0.019), m["step"])
    for x in (-0.14, -0.07, 0, 0.07, 0.14):
        pipe(
            "Gallery baluster",
            [(x, 0.054, 0.394), (x, 0.054, 0.483)],
            0.0048,
            m["brass"],
        )
    pipe(
        "Gallery rail",
        [(-0.145, 0.054, 0.486), (0.145, 0.054, 0.486)],
        0.0065,
        m["brass"],
    )
    for z, rad, depth, thick, paint in [
        (0.704, 0.194, 0.173, 0.024, "case"),
        (0.732, 0.202, 0.178, 0.034, "brass"),
        (0.762, 0.198, 0.17, 0.028, "case"),
    ]:
        for sign in (-1, 1):
            box(
                "Parapet frieze",
                (0, sign * depth, z),
                (2 * rad, 0.036, thick),
                m[paint],
            )
            box(
                "Parapet frieze",
                (sign * (rad - 0.017), 0, z),
                (0.035, 2 * depth - 0.035, thick),
                m[paint],
            )
    for end in (-1, 1):
        for x in (-0.165, -0.085, 0.085, 0.165):
            fastener(x, end * 0.196, 0.731, 0.009, m)
        box(
            "Raised keeper plate",
            (0, end * 0.188, 0.774),
            (0.159, 0.019, 0.035),
            m["brass"],
            0.004,
        )
        for x in (-0.059, 0.059):
            fastener(x, end * 0.201, 0.774, 0.007, m)
    box("Bottom of the open roof well", (0, 0, 0.630), (0.342, 0.29, 0.020), m["well"])
    for i in (-1, 1):
        for j in (-1, 1):
            box(
                "Rectangular merlon",
                (i * 0.147, j * 0.126, 0.826),
                (0.102, 0.100, 0.128),
                m["case"],
                0.004,
            )
            box(
                "Brass cap",
                (i * 0.147, j * 0.126, 0.9),
                (0.108, 0.105, 0.032),
                m["brass"],
                0.003,
            )
            for x in (-0.027, 0.027):
                for y in (-0.028, 0.028):
                    fastener(i * 0.147 + x, j * 0.126 + y, 0.916, 0.0033, m)
    return base


def lighthouse(m):
    base = sole(0.307, 0.985, 0.18, m)
    courses(
        "Foot of the tapering lighthouse",
        [
            (0.168, 0.242, 0),
            (0.175, 0.251, 1),
            (0.191, 0.25, 1),
            (0.197, 0.241, 0),
            (0.203, 0.237, 0),
        ],
        8,
        [m["case"], m["brass"]],
        math.pi / 8,
    )
    courses(
        "Eight planes of the lighthouse casing",
        [
            (0.188, 0.227, 0),
            (0.213, 0.226, 0),
            (0.44, 0.177, 0),
            (0.604, 0.157, 0),
            (0.644, 0.162, 0),
            (0.681, 0.175, 0),
        ],
        8,
        [m["case"]],
        math.pi / 8,
    )
    for i in range(8):
        a = (i + 0.5) * TAU / 8
        cs, sn = math.cos(a), math.sin(a)
        pipe(
            "Cast corner ridge",
            [
                (cs * 0.228, sn * 0.228, 0.206),
                (cs * 0.183, sn * 0.183, 0.419),
                (cs * 0.159, sn * 0.159, 0.605),
                (cs * 0.17, sn * 0.17, 0.674),
            ],
            0.009,
            m["edge"],
        )
        for z, rad, length, w in [
            (0.258, 0.218, 0.088, 0.027),
            (0.633, 0.161, 0.067, 0.020),
        ]:
            obj = box(
                "Brass shoe on the seam",
                (rad * cs, rad * sn, z),
                (w, 0.014, length),
                m["brass"],
                0.003,
            )
            obj.rotation_euler = (0.143, 0, a + math.pi / 2)
            for hi in (-1, 1):
                fastener(
                    (rad + 0.008 - hi * 0.006) * cs,
                    (rad + 0.008 - hi * 0.006) * sn,
                    z + hi * length * 0.33,
                    0.0048,
                    m,
                )
    for i in range(4):
        a = i * math.pi / 2
        cs, sn = math.cos(a), math.sin(a)
        for radius, lower, outer, finish in [
            (0.027, 0.334, 0.003, "brass"),
            (0.020, 0.343, 0.006, "black"),
            (0.0118, 0.348, 0.0075, "amber"),
        ]:
            profile = [
                (-radius, lower),
                (radius, lower),
                (radius, 0.464),
                (0.72 * radius, 0.478),
                (0, 0.488),
                (-0.72 * radius, 0.478),
                (-radius, 0.464),
            ]
            verts = []
            for x, z in profile:
                front = 0.204 - (z - 0.30) * 0.195 + outer
                verts.append((cs * x + sn * front, sn * x - cs * front, z))
            mesh(
                "Gothic lighthouse window",
                verts,
                [tuple(range(len(verts)))],
                m[finish],
                False,
            )
    for title, levels in [
        (
            "Balcony moulding",
            [
                (0.653, 0.170, 0),
                (0.665, 0.180, 1),
                (0.693, 0.198, 0),
                (0.701, 0.202, 1),
                (0.716, 0.205, 1),
                (0.721, 0.196, 2),
                (0.733, 0.189, 0),
                (0.740, 0.18, 0),
            ],
        ),
        (
            "Broad lower eave",
            [
                (0.961, 0.157, 2),
                (0.968, 0.185, 0),
                (0.979, 0.228, 1),
                (0.988, 0.236, 1),
                (0.995, 0.234, 0),
                (1.044, 0.138, 0),
                (1.052, 0.124, 1),
            ],
        ),
        (
            "Upper stepped eave",
            [
                (1.045, 0.123, 0),
                (1.058, 0.136, 0),
                (1.065, 0.169, 1),
                (1.072, 0.170, 1),
                (1.103, 0.104, 0),
                (1.113, 0.081, 1),
                (1.13, 0.061, 0),
                (1.135, 0.045, 1),
            ],
        ),
    ]:
        courses(title, levels, 8, [m["case"], m["brass"], m["bronze"]], math.pi / 8)
    for j in range(8):
        a = j * TAU / 8
        for delta in (-0.23, 0.23):
            fastener(
                0.19 * math.cos(a + delta), 0.19 * math.sin(a + delta), 0.709, 0.0065, m
            )
    for i in range(4):
        a = (i + 0.5) * TAU / 4
        x, y = math.cos(a) * 0.143, math.sin(a) * 0.143
        courses(
            "Upright of the lantern room",
            [
                (0.73, 0.019, 0),
                (0.745, 0.024, 0),
                (0.759, 0.020, 1),
                (0.767, 0.013, 0),
                (0.883, 0.011, 0),
                (0.919, 0.013, 1),
                (0.944, 0.019, 0),
                (0.971, 0.021, 0),
            ],
            12,
            [m["brass"], m["lip"]],
            a,
            centre=(x, y),
        )
    for z, rad, coat in [(0.746, 0.13, "brass"), (0.765, 0.13, "brass")]:
        pts = [
            (math.cos(j * TAU / 64) * rad, math.sin(j * TAU / 64) * rad, z)
            for j in range(65)
        ]
        pipe("Curved brass guard rail", pts, 0.0045, m[coat])
    courses(
        "Fresnel lantern pedestal",
        [
            (0.742, 0.074, 2),
            (0.749, 0.078, 0),
            (0.758, 0.078, 0),
            (0.767, 0.061, 1),
            (0.779, 0.057, 0),
        ],
        48,
        [m["brass"], m["lip"], m["bronze"]],
    )
    courses(
        "Tall convex Fresnel chimney",
        [
            (0.778, 0.053, 0),
            (0.793, 0.059, 0),
            (0.818, 0.065, 0),
            (0.871, 0.071, 0),
            (0.925, 0.066, 0),
            (0.95, 0.051, 0),
        ],
        64,
        [m["amber"]],
    )
    for z, r in [
        (0.797, 0.061),
        (0.82, 0.067),
        (0.845, 0.072),
        (0.872, 0.073),
        (0.898, 0.072),
        (0.926, 0.066),
    ]:
        courses(
            "Horizontal optical prism",
            [(z - 0.005, r - 0.002, 0), (z, r + 0.001, 1), (z + 0.006, r - 0.001, 0)],
            48,
            [m["amber"], m["pearl"]],
        )
    # The compass remains a separate pierced piece with an air gap under the ring.
    courses(
        "Knop and neck below compass",
        [
            (1.122, 0.048, 0),
            (1.14, 0.043, 0),
            (1.157, 0.034, 1),
            (1.166, 0.021, 0),
            (1.187, 0.018, 0),
            (1.197, 0.025, 1),
        ],
        32,
        [m["brass"], m["lip"]],
    )
    z = 1.293
    for plane, radius, width in [("front", 0.106, 0.0065), ("meridian", 0.092, 0.0048)]:
        pts = [
            (
                radius * math.cos(t) if plane == "front" else 0,
                radius * math.cos(t) if plane == "meridian" else 0,
                z + radius * math.sin(t),
            )
            for t in (j * TAU / 72 for j in range(73))
        ]
        pipe("Pierced compass " + plane, pts, width, m["brass"])
    for i in range(8):
        a = i * TAU / 8
        dx, dz = math.cos(a), math.sin(a)
        length = 0.152 if i % 2 == 0 else 0.094
        w = 0.024 if i % 2 == 0 else 0.014
        xs = [
            (-dz * w, 0, z + dx * w),
            (0, -0.025, z),
            (dz * w, 0, z - dx * w),
            (0, 0.025, z),
            (length * dx, 0, z + length * dz),
        ]
        needle = mesh(
            "Compass rose with alternating facets",
            xs,
            [(i, (i + 1) % 4, 4) for i in range(4)],
            m["brass"],
            False,
        )
        needle.data.materials.append(m["lip"])
        for poly in needle.data.polygons:
            poly.material_index = poly.index % 2
    for sign in (-1, 1):
        xs = [
            (-0.021, 0, z),
            (0, sign * 0.02, z + 0.019),
            (0.021, 0, z),
            (0, sign * 0.02, z - 0.019),
            (0, sign * 0.115, z),
        ]
        mesh(
            "Compass fore and aft point",
            xs,
            [(j, (j + 1) % 4, 4) for j in range(4)],
            m["brass"],
            False,
        )
    ball("Central compass pivot", (0, 0, z), (0.028, 0.036, 0.028), m["lip"], 28, 14)
    return base


def install(obj, role, m):
    """The central foot is the board origin. Keep the rest editable as attachments."""
    for child in list(obj.children_recursive):
        bpy.data.objects.remove(child, do_unlink=True)
    before = set(bpy.context.scene.objects)
    base = {"pawn": pawn, "rook": rook, "king": lighthouse}[role](m)
    for part in set(bpy.context.scene.objects) - before:
        if part.type != "MESH":
            continue
        bm = bmesh.new()
        bm.from_mesh(part.data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(part.data)
        bm.free()
        # Wrapped coordinates reach every face when the artwork is combined
        # into the runtime mesh, including both returns of a wall opening.
        if not part.data.uv_layers.active:
            uv = part.data.uv_layers.new(name="Sculpture UV")
            for face in part.data.polygons:
                normal = face.normal
                for index in face.loop_indices:
                    co = part.data.vertices[part.data.loops[index].vertex_index].co
                    if abs(normal.z) > 0.72:
                        uv.data[index].uv = (co.x * 1.5 + 0.5, co.y * 1.5 + 0.5)
                    elif abs(normal.x) > abs(normal.y):
                        uv.data[index].uv = (co.y * 1.5 + 0.5, co.z)
                    else:
                        uv.data[index].uv = (co.x * 1.5 + 0.5, co.z)
        if part != base:
            part.parent = obj
            part.name = obj.name + " " + part.name
    obj.data = base.data
    bpy.data.objects.remove(base, do_unlink=True)
