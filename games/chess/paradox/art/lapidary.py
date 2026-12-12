"""Facet stations for the Paradox reference set, in the front elevation's coordinates."""

import bmesh
import bpy


def split_seed(b):
    # Front stations are the four corners of the actual broken seed. Let the
    # pink plane roll back towards the pin behind both cut lips.
    def fracture(x, row, d):
        return x, row + 0.18 * d, 0.72 * d - 0.80 * (x - 65)

    b.faceted(
        "Upper fractured point",
        [(22, 186, 3.8), (67, 132, 0.8), (105, 175, 3.5), (39, 211, 4.2)],
        [(58, 180, 25), (33, 195, 13), (90, 172, 13), (50, 196, 15)],
        [(0, 1, 4, 5), (1, 2, 6, 4), (2, 3, 7, 6), (3, 0, 5, 7), (4, 6, 7, 5)],
        ["edge", "stone", "seedglass", "shade", "stone"],
        depth_factor=1.04,
        cut_edges=(2,),
        form=fracture,
    )
    b.faceted(
        "Full lower half of the seed",
        [(32, 227, 3), (109, 192, 3), (97, 221, 4), (69, 255, 12), (56, 253, 11)],
        [(73, 225, 25), (47, 230, 15), (96, 207, 14)],
        [(0, 1, 7, 6), (1, 2, 5, 7), (2, 3, 5), (3, 4, 6, 5), (4, 0, 6), (5, 6, 7)],
        ["seedglass", "edge", "stone", "stone", "shade", "stone"],
        depth_factor=1.05,
        cut_edges=(0,),
        form=fracture,
    )
    b.pin("Single brass pin between the cleavage planes", 66, 185, 225, 5.7)


def carve_sockets(b, head, scale):
    def recess(tool, name, material):
        tool.data.materials.append(b.paints[material])
        cut = head.modifiers.new(name, "BOOLEAN")
        cut.operation = "DIFFERENCE"
        cut.solver = "EXACT"
        cut.material_mode = "TRANSFER"
        cut.object = tool
        bpy.context.view_layer.objects.active = head
        bpy.ops.object.modifier_apply(modifier=cut.name)
        bpy.data.objects.remove(tool, do_unlink=True)

    # Each eye follows the two oblique facets of the brow. The inset narrows
    # inside the stone; its side and its floor catch different reflections.
    lids = [
        (-1, 0.03),
        (-0.74, -0.29),
        (-0.23, -0.52),
        (0.36, -0.45),
        (1, -0.28),
        (0.68, 0.23),
        (0.22, 0.48),
        (-0.43, 0.37),
    ]
    for sign in (-1, 1):
        rings = [(143, 1.10), (164, 1.0), (170, 0.77), (173, 0.30)]
        vs = [
            b.coord(x, 105 + v * 6.8 * size - u * 3.4, sign * (19.0 + u * 7.7 * size))
            for x, size in rings
            for u, v in lids
        ]
        n = len(lids)
        faces = [list(reversed(range(n))), list(range(len(vs) - n, len(vs)))]
        for layer in range(len(rings) - 1):
            for i in range(n):
                a = n * layer + i
                c = n * layer + (i + 1) % n
                faces.append((a, c, c + n, a + n))
        mesh = bpy.data.meshes.new("Faceted socket cutter")
        mesh.from_pydata(vs, [], faces)
        mesh.update()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        tool = bpy.data.objects.new("Inward-sloping eye", mesh)
        bpy.context.collection.objects.link(tool)
        recess(tool, tool.name, "shade")
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=18, ring_count=10, location=b.coord(134, 144.5, sign * 8.6)
        )
        tool = bpy.context.object
        tool.scale = (5.4 * scale, 2.7 * scale, 4.2 * scale)
        tool.rotation_euler.x = sign * 0.23
        tool.rotation_euler.y = -0.29
        recess(tool, "Nostril in the muzzle", "shade")


def equine_head(b):
    # The narrow bridge projects ahead of both cheeks. At the end elevation
    # the sockets and nostrils face the lens, cut through the sloping facets.
    stations = [
        (158, 139, 151, 9),
        (155, 133, 156, 12),
        (151, 133.7, 160, 14.4),
        (147, 130.9, 164, 15.2),
        (142, 133, 171, 15.5),
        (136, 136, 179, 16.3),
        (129, 139, 188, 18.1),
        (122, 142.5, 196, 20.6),
        (115, 147, 202, 23.2),
        (109, 149.5, 206, 25.1),
        (104, 153.3, 208, 26.8),
        (99, 155.8, 210, 28.1),
        (93, 160, 211, 28.6),
        (84, 165, 212, 27.2),
        (76, 173, 208, 23.5),
        (68, 181, 203, 18),
        (61, 188, 198, 12),
    ]
    half = [
        (0, 0),
        (0.055, 0.41),
        (0.195, 0.70),
        (0.345, 0.91),
        (0.58, 1),
        (0.85, 0.78),
        (1, 0.29),
    ]
    profile = half + [(along, -depth) for along, depth in reversed(half[1:])]
    n = len(profile)
    vs = []
    for row, front, rear, width in stations:
        for along, depth in profile:
            x = front + (rear - front) * along
            # Grind the nasal bridge against one plane from muzzle to brow.
            # Its two long bevels carry a continuous reflection along the nose.
            if 93 <= row <= 142 and abs(depth) <= 0.42:
                x = 133.2 + (142 - row) * 0.544 + abs(depth * width) * 0.23
            if 0.32 < abs(depth) < 0.92 and 93 <= row <= 109:
                x -= 1.4 * max(0, 1 - abs(row - 101) / 9)
            vs.append((x, row, depth * width))
    faces = [tuple(reversed(range(n)))]
    inks = ["shade"]
    for k in range(len(stations) - 1):
        for j in range(n):
            start = k * n + j
            end = k * n + (j + 1) % n
            faces.append((start, end, end + n, start + n))
            facet = min(j, n - 1 - j)
            inks.append("shade" if facet >= 5 else "stone")
    faces.append(tuple(range(len(vs) - n, len(vs))))
    inks.append("stone")
    b.mesh(
        "Chiselled skull, cheekbones and muzzle", vs, faces, inks, 0.38, sockets=True
    )


def cut_neck(b):
    # The diagonal break runs both across and along the horse. Mounting the
    # pin beside its median plane exposes the brass from the end elevation.
    def fracture(x, row, d):
        weight = max(0, min(1, (row - 126) / 40, (251 - row) / 32))
        return x, row + 0.32 * d * weight, d - 0.55 * (x - 201) * weight

    b.faceted(
        "High angular neck and upper cleavage",
        [
            (152, 199, 8),
            (167, 166, 17),
            (184, 137, 22),
            (180, 112, 16),
            (186, 82, 8),
            (203, 65, 6),
            (222, 79, 6),
            (245, 118, 7),
            (250, 164, 4),
        ],
        [(197, 100, 27), (216, 128, 35), (204, 153, 31), (194, 173, 21)],
        [
            (0, 1, 11, 12),
            (1, 2, 11),
            (2, 3, 9, 10, 11),
            (3, 4, 9),
            (4, 5, 9),
            (5, 6, 10, 9),
            (6, 7, 10),
            (7, 8, 12, 11, 10),
            (8, 0, 12),
        ],
        ["stone", "edge", "stone", "shade", "stone", "edge", "stone", "shade", "seam"],
        depth_factor=1.0,
        cut_edges=(8,),
        form=fracture,
    )
    b.faceted(
        "Heavy lower neck and the opposing cleavage",
        [
            (149, 224, 3),
            (247, 183, 4),
            (240, 226, 12),
            (245, 251, 20),
            (219, 255, 27),
            (158, 251, 23),
        ],
        [(195, 213, 22), (201, 239, 34), (231, 207, 21)],
        [
            (0, 1, 8, 6),
            (1, 2, 8),
            (2, 3, 7, 8),
            (3, 4, 7),
            (4, 5, 7),
            (5, 0, 6, 7),
            (6, 8, 7),
        ],
        ["seam", "edge", "stone", "shade", "stone", "shade", "stone"],
        depth_factor=1,
        cut_edges=(0,),
        form=fracture,
    )
    b.pin("Single offset brass pin through the neck", 218, 146, 216, 5.4, -15)


def stepped_mane(b):
    # One uninterrupted casting. At each step the rear plane changes pitch,
    # while the inner edge follows the skull and neck without an air gap.
    stations = [
        (185, 61, 184, 68, 8),
        (201, 57, 191, 70, 13),
        (216, 59, 203, 75, 22),
        (231, 62, 211, 79, 31),
        (231, 73, 217, 84, 27),
        (242, 76, 222, 87, 34),
        (253, 88, 228, 95, 42),
        (251, 99, 231, 102, 34),
        (260, 105, 234, 107, 36),
        (268, 120, 237, 117, 47),
        (264, 129, 239, 124, 37),
        (272, 142, 240, 135, 48),
        (272, 154, 241, 147, 39),
        (266, 163, 241, 157, 37),
        (269, 175, 241, 166, 47),
        (263, 190, 240, 180, 38),
        (255, 195, 238, 187, 34),
        (252, 207, 235, 199, 39),
        (240, 219, 233, 210, 16),
    ]
    verts = []
    profile = [
        (0, -0.48),
        (0.24, -1),
        (0.82, -0.84),
        (1, -0.36),
        (1, 0.36),
        (0.82, 0.84),
        (0.24, 1),
        (0, 0.48),
    ]
    for ox, oy, ix, iy, d in stations:
        # The crests fan out towards the tips of the four broad locks in
        # both elevations. Both faces return into the neck in one casting.
        for t, side in profile:
            fall = 19 * (abs(side) - 0.48) * min(1, max(0, (oy - 52) / 38))
            verts.append((ix + t * (ox - ix), iy + t * (oy - iy) + fall, side * d))
    n = len(profile)
    faces = [tuple(reversed(range(n)))]
    tones = ["shade"]
    for k in range(len(stations) - 1):
        for j in range(n):
            a = k * n + j
            c = k * n + (j + 1) % n
            faces.append((a, c, c + n, a + n))
            tones.append(
                ("edge", "stone", "edge", "stone", "edge", "stone", "edge", "shade")[j]
            )
    faces.append(tuple(range(len(verts) - n, len(verts))))
    tones.append("shade")
    b.mesh("Six steps carved into one amethyst mane", verts, faces, tones, 0.48)


def bipyramid(b, name, x, y, width, height, depth):
    # Two four-sided pyramids share an equatorial girdle. The lower pavilion
    # remains deeper in colour, as in the master photograph of the loose gems.
    equator = [(x - width, y, 0), (x, y, -depth), (x + width, y, 0), (x, y, depth)]
    points = [
        (x, y - height, 0),
        *[(a, c - 0.9, d) for a, c, d in equator],
        *[(a, c + 0.9, d) for a, c, d in equator],
        (x, y + height, 0),
    ]
    faces = []
    tones = []
    for i in range(4):
        j = (i + 1) % 4
        faces.extend(
            [(0, i + 1, j + 1), (i + 1, i + 5, j + 5, j + 1), (9, j + 5, i + 5)]
        )
        tones.extend(
            [
                ("gemedge", "gem", "gemedge", "gem")[i],
                "gem",
                ("gem", "gemdeep", "gem", "gemdeep")[i],
            ]
        )
    b.mesh(name, points, faces, tones, 0.48)
