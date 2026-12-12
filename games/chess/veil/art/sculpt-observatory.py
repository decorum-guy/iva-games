"""Fit turned optics and a six-leaf iris to the archived observatory chessmen."""

import argparse
import hashlib
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
REPO = ART.parents[3]
CAST = ("pawn", "knight", "bishop", "rook", "queen", "king")
ORIGINAL = "a78c36802cc2f62725512b2c44f0b0915ee80789"
ORIGINAL_HASH = "fb88c6d290250466e1d938b30421c602d398cbcf79954c615de4eb7c1075039e"
TAU = math.tau
V = Vector
sys.path.insert(0,str(REPO / 'packages/chess-table/art'))
sys.path.insert(0,str(ART))
from lanterns import install


def material(name, ink, rough, metallic, coat=0, glow=0):
    def linear(channel):
        c = int(channel, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    rgb = tuple(linear(ink[i : i + 2]) for i in (0, 2, 4))
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    p = mat.node_tree.nodes["Principled BSDF"]
    for field, value in (
        ("Base Color", (*rgb, 1)),
        ("Roughness", rough),
        ("Metallic", metallic),
        ("Coat Weight", coat),
        ("Coat Roughness", 0.15),
        ("Emission Color", (*rgb, 1)),
        ("Emission Strength", glow),
    ):
        p.inputs[field].default_value = value
    return mat


def finishes(side):
    ivory = side == "w"
    return {
        "case": material(side + " satin enamel", "dac6a3" if ivory else "263c40", 0.37, 0.16, 0.22),
        "edge": material(side + " folded enamel edge", "ddc9a5" if ivory else "4a6263", 0.35, 0.19, 0.23),
        "reverse": material(side + " inner enamel", "af946b" if ivory else "253639", 0.44, 0.14),
        "brass": material(side + " turned brass", "b99153", 0.30, 0.65),
        "lip": material(side + " polished bevel", "d9b677", 0.23, 0.62),
        "bronze": material(side + " oxidised brass", "6e5231", 0.42, 0.6),
        "black": material(side + " blackened optical well", "17292b", 0.36, 0.34),
        "well": material(side + " light-absorbing well", "514237" if ivory else "172527", 0.83, 0.04, 0.05),
        "niche": material(side + " sheltered stone", "71614c" if ivory else "2c3735", 0.77, 0.06, 0.06),
        "riser": material(side + " shaded stair riser", "534333" if ivory else "243330", 0.78, 0.06, 0.04),
        "glazeEdge": material(
            side + " honey glass lip", "ad7b3b" if ivory else "a28550", 0.48, 0.055, 0.12
        ),
        "wick": material(side + " amber slit in the chimney", "a96725", 0.38, 0.05, 0.22, 0.20),
        "step": material(
            side + " sheltered stone stair", "938063" if ivory else "536259", 0.46, 0.11, 0.08
        ),
        "amber": material(side + " warm oil flame", "efbd66", 0.27, 0.09, 0.38, 0.28),
        "alabaster": material(
            side + " storm lantern shade", "ddc69b" if ivory else "bcac85", 0.34, 0.08, 0.28, 0.035
        ),
        "glass": material(side + " coated ocular", "426c78", 0.14, 0.39, 0.87),
        "pearl": material(side + " milk glass", "e5d8bb" if ivory else "abcbc4", 0.22, 0.16, 0.64, 0.09),
    }


def surface(parent, name, vertices, faces, materials, indices=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.clear()
    for m in materials:
        mesh.materials.append(m)
    for i, face in enumerate(mesh.polygons):
        face.use_smooth = smooth
        if indices:
            face.material_index = indices[i]
    mesh.update()
    obj = bpy.data.objects.new(parent.name + " " + name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def lathe(parent, name, origin, axis, profile, materials, oval=(1, 1)):
    """Turn a radial profile including the bore, lip, recessed shoulder and convex face."""
    axis = V(axis).normalized()
    u = axis.cross(V((0, 0, 1))).normalized()
    v = axis.cross(u)
    rings = 48
    vertices, faces, indices = [], [], []
    for i, (distance, radius, finish) in enumerate(profile):
        for j in range(rings):
            angle = TAU * j / rings
            point = (
                V(origin)
                + distance * axis
                + radius * (oval[0] * math.cos(angle) * u + oval[1] * math.sin(angle) * v)
            )
            vertices.append(point)
            if i:
                a = (i - 1) * rings + j
                b = (i - 1) * rings + (j + 1) % rings
                faces.append((a, b, b + rings, a + rings))
                indices.append(finish)
    return surface(parent, name, vertices, faces, materials, indices)


def globe(parent, name, center, radii, finish):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32)
    obj = bpy.context.object
    obj.name = parent.name + " " + name
    for v in obj.data.vertices:
        v.co = V([center[i] + radii[i] * v.co[i] for i in range(3)])
    obj.data.materials.append(finish)
    for f in obj.data.polygons:
        f.use_smooth = True
    obj.parent = parent
    return obj


def telescope(obj, m):
    pointed_ears(obj, m)
    # The barrel projects forward from the brow and toward the observer in the
    # master view. Its stepped lip is a real open tube with a concave interior.
    start = (0.072, 0.043, 0.837)
    direction = V((0.97, -0.23, 0.067)).normalized()
    mats = [m[k] for k in ("brass", "lip", "bronze", "black", "glass")]
    profile = [
        (0, 0.026, 2),
        (0.012, 0.036, 2),
        (0.019, 0.038, 1),
        (0.025, 0.034, 0),
        (0.075, 0.037, 0),
        (0.080, 0.041, 1),
        (0.086, 0.042, 1),
        (0.091, 0.039, 0),
        (0.135, 0.045, 0),
        (0.142, 0.050, 1),
        (0.148, 0.050, 2),
        (0.152, 0.054, 1),
        (0.169, 0.056, 0),
        (0.174, 0.057, 1),
        (0.183, 0.057, 1),
        (0.186, 0.054, 1),
        (0.186, 0.0475, 1),
        (0.181, 0.045, 2),
        (0.169, 0.0445, 3),
        (0.161, 0.041, 3),
        (0.165, 0.040, 4),
        (0.169, 0.032, 4),
        (0.173, 0.020, 4),
        (0.175, 0, 4),
    ]
    profile = [(d, r * 1.15, mat) for d, r, mat in profile]
    lathe(obj, "collimated field telescope", start, direction, profile, mats)
    # A coaxial thumbwheel reads as a fitting in profile and connects the
    # bell to the brow. The fine circumferential grooves survive the 2D bake.
    lathe(
        obj,
        "focusing thumbwheel",
        (0.085, -0.066, 0.821),
        (0.04, -1, 0),
        [
            (0, 0.019, 2),
            (0.034, 0.021, 0),
            (0.036, 0.024, 1),
            (0.046, 0.024, 0),
            (0.049, 0.021, 1),
            (0.049, 0, 0),
        ],
        mats,
    )
    for distance in (0.156, 0.160, 0.164):
        lathe(
            obj,
            "objective chasing",
            start,
            direction,
            [(distance, 0.06325, 2), (distance + 0.0018, 0.064, 1)],
            mats,
        )


def pointed_ears(obj, m):
    trim_top(obj, 0.938)
    ivory = obj.name.startswith("w_")
    lining = material(obj.name + " ear lining", "9f8868" if ivory else "192a2b", 0.48, 0.10)
    for sign in (-1, 1):
        cx, cy = (-0.018, -0.044) if sign < 0 else (0.030, 0.045)
        base = 0.916
        height = 0.139 if sign < 0 else 0.132
        vertices = []
        faces = []
        indices = []
        rows = 20
        cols = 12
        # The dark hollow runs the length of the pointed ear. The far ear
        # sits slightly farther forward, as on the preserved front plate.
        for back in (False, True):
            for i in range(rows + 1):
                t = i / rows
                x = cx + (0.084 if sign > 0 else 0.062) * t + 0.006 * math.sin(math.pi * t)
                y = cy + sign * 0.017 * t
                breadth = (0.026 * (1 - t) ** 0.70 + 0.013 * math.sin(math.pi * t)) + 0.0007
                for j in range(cols + 1):
                    u = 2 * j / cols - 1
                    bulge = math.sin(math.pi * t) ** 0.73 * (1 - u * u)
                    if back:
                        dx = -0.018 * (1 - u * u) * (1 - t) ** 0.40
                    else:
                        dx = 0.010 * (1 - t) - 0.009 * bulge + 0.008 * (abs(u) ** 3) * (1 - t) ** 0.4
                    vertices.append(
                        (
                            x + u * breadth * 0.66 + dx,
                            y + sign * (u * breadth * 0.78 - dx * 0.52),
                            base + height * t,
                        )
                    )
        layer = (rows + 1) * (cols + 1)
        for i in range(rows):
            for j in range(cols):
                a = i * (cols + 1) + j
                q = (a, a + cols + 1, a + cols + 2, a + 1)
                faces.extend((q, tuple(k + layer for k in reversed(q))))
                indices.extend((0 if j in (0, cols - 1) or i > rows - 3 else 1, 2))
        edge = [
            *range(cols + 1),
            *[(r + 1) * (cols + 1) - 1 for r in range(1, rows + 1)],
            *[rows * (cols + 1) + c for c in range(cols - 1, -1, -1)],
            *[r * (cols + 1) for r in range(rows - 1, 0, -1)],
        ]
        for j, a in enumerate(edge):
            b = edge[(j + 1) % len(edge)]
            faces.append((a, b, b + layer, a + layer))
            indices.append(0)
        ear = surface(
            obj,
            "far pointed ear" if sign > 0 else "near pointed ear",
            vertices,
            faces,
            [m["edge"], lining, m["case"]],
            indices,
        )
        recalc(ear)


def recalc(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()


def mantle(obj, m):
    """Loft a single C-shaped shell around the lens and turn its open hem."""
    # The seven columns are z, left and right contour in front, respective
    # depths in profile, and the two edges of the lens opening in front.
    levels = [
        (0.222, -0.178, 0.181, -0.156, 0.153, -0.065, -0.064),
        (0.260, -0.158, 0.165, -0.137, 0.140, -0.087, -0.086),
        (0.33, -0.141, 0.138, -0.124, 0.126, -0.107, -0.106),
        (0.40, -0.144, 0.137, -0.127, 0.128, -0.113, -0.112),
        (0.465, -0.153, 0.138, -0.135, 0.136, -0.105, -0.095),
        (0.510, -0.158, 0.147, -0.151, 0.146, -0.098, -0.041),
        (0.560, -0.166, 0.164, -0.165, 0.156, -0.091, 0.055),
        (0.608, -0.180, 0.187, -0.171, 0.169, -0.086, 0.120),
        (0.660, -0.191, 0.191, -0.164, 0.176, -0.067, 0.151),
        (0.710, -0.170, 0.181, -0.157, 0.179, -0.049, 0.150),
        (0.766, -0.146, 0.174, -0.132, 0.171, -0.028, 0.145),
        (0.817, -0.113, 0.166, -0.109, 0.165, 0.010, 0.140),
        (0.858, -0.094, 0.157, -0.097, 0.161, 0.064, 0.136),
        (0.884, -0.078, 0.153, -0.086, 0.155, 0.116, 0.127),
        (0.908, -0.064, 0.148, -0.078, 0.146, 0.119, 0.120),
        (0.955, -0.028, 0.128, -0.059, 0.132, 0.095, 0.096),
        (1.01, 0.003, 0.107, -0.024, 0.112, 0.077, 0.078),
        (1.066, 0.032, 0.093, 0.003, 0.099, 0.070, 0.071),
        (1.112, 0.060, 0.079, 0.047, 0.085, 0.070, 0.071),
        (1.124, 0.070, 0.074, 0.063, 0.071, 0.071, 0.072),
    ]
    trim_top(obj, 0.225)
    import numpy as np

    knots = np.array(levels)
    # Shape-preserving Hermite slopes keep the profile smooth at the narrow
    # tip and preserve the convex change of direction at the lower fold.
    dz = np.diff(knots[:, 0])
    sec = np.diff(knots[:, 1:], axis=0) / dz[:, None]
    slopes = np.vstack((sec[0], (sec[:-1] + sec[1:]) * 0.5, sec[-1]))
    for k in range(1, len(knots) - 1):
        ok = sec[k - 1] * sec[k] > 0
        slopes[k] = np.where(
            ok,
            np.sign(slopes[k]) * np.minimum(abs(slopes[k]), 2 * np.minimum(abs(sec[k - 1]), abs(sec[k]))),
            0,
        )
    stations = []
    for k, h in enumerate(dz):
        for j in range(3):
            t = j / 3
            row = (
                (2 * t**3 - 3 * t * t + 1) * knots[k, 1:]
                + (-2 * t**3 + 3 * t * t) * knots[k + 1, 1:]
                + (t**3 - 2 * t * t + t) * h * slopes[k]
                + (t**3 - t * t) * h * slopes[k + 1]
            )
            stations.append((knots[k, 0] + t * h, *row))
    stations.append(levels[-1])
    N = 64
    verts = []
    faces = []
    indices = []
    for inside in (False, True):
        for z, left, right, near, far, opening_l, opening_r in stations:
            cx, cy = (left + right) / 2, (near + far) / 2
            rx, ry = (right - left) / 2, (far - near) / 2
            angle = lambda x: math.asin(max(-0.997, min(0.997, (x - cx) / rx)))
            a, b = angle(opening_r), TAU + angle(opening_l)
            hi = min(1.0, max(0.0, (z - 0.24) / 0.28)) * min(1.0, max(0.0, (1.12 - z) / 0.20))
            for j in range(N + 1):
                theta = a + (b - a) * j / N
                arc = lambda pos: math.atan2(math.sin(theta - pos), math.cos(theta - pos))
                # One diagonal leading ridge winds from the back over the
                # shoulder to the upper lip. Below it the stem carries three
                # broad flutes, continuously blended into the hood.
                rtheta = 0.61 + 1.34 * math.exp(-(((z - 0.69) / 0.169) ** 2))
                groove = arc(rtheta)
                shoulder_width = 0.22 if groove < 0 else 0.63
                relief = hi * (
                    0.071 * math.exp(-((groove / shoulder_width) ** 2))
                    - 0.041 * math.exp(-(((groove + 0.235) / 0.18) ** 2))
                )
                relief += hi * 0.025 * math.exp(-(((theta - a - 0.12) / 0.19) ** 2))
                relief += (
                    0.018 * (1 + math.cos(3 * theta + 5.3 * z)) * max(0.0, min(1.0, (0.58 - z) / 0.20))
                )
                if inside:
                    relief -= min(0.021, 0.34 * min(rx, ry))
                dx = (rx + relief) * math.sin(theta)
                dy = -(ry + relief) * math.cos(theta)
                verts.append((cx + dx, cy + dy, z))
    layer = (N + 1) * len(stations)
    for i in range(len(stations) - 1):
        for j in range(N):
            a = i * (N + 1) + j
            q = (a, a + 1, a + N + 2, a + N + 1)
            faces.extend((q, tuple(x + layer for x in reversed(q))))
            indices.extend((0, 2))
    edge = [
        *range(N + 1),
        *[(r + 1) * (N + 1) - 1 for r in range(1, len(stations))],
        *[(len(stations) - 1) * (N + 1) + c for c in range(N - 1, -1, -1)],
        *[r * (N + 1) for r in range(len(stations) - 2, 0, -1)],
    ]
    for j, a in enumerate(edge):
        b = edge[(j + 1) % len(edge)]
        faces.append((a, b, b + layer, a + layer))
        indices.append(1)
    hood = surface(obj, "folded stone hood", verts, faces, [m["case"], m["edge"], m["reverse"]], indices)
    uv = hood.data.uv_layers.new(name="Stonework")
    for loop in hood.data.loops:
        i, j = divmod(loop.vertex_index % layer, N + 1)
        uv.data[loop.index].uv = (j / N, i / (len(stations) - 1))
    recalc(hood)
    # Bore a receiving window in the reverse fold. Its brass lining connects
    # to the same optical housing; the front and the outside silhouette remain intact.
    from atelier import skin

    rear_axis = V((-0.14, 1, 0.28)).normalized()
    horizon = rear_axis.cross(V((0, 0, 1))).normalized()
    upright = horizon.cross(rear_axis).normalized()
    # A canted oval follows the diagonal of the fold in the two elevations.
    centre = V((0.012, 0.133, 0.695))
    ring = []
    for i in range(72):
        t = TAU * i / 72
        xx = 0.091 * math.cos(t)
        zz = 0.134 * math.sin(t)
        ring.append(horizon * (xx + 0.14 * zz) + upright * zz)
    cutter = skin(
        "Tool for the rear lens opening",
        [[centre + rad + rear_axis * d for rad in ring] for d in (-0.105, 0.18)],
        m["black"],
    )
    recalc(cutter)
    bpy.context.view_layer.objects.active = hood
    cut = hood.modifiers.new("Bore the return of the opal socket", "BOOLEAN")
    cut.operation = "DIFFERENCE"
    cut.solver = "EXACT"
    cut.object = cutter
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    recalc(hood)
    lathe(
        obj,
        "rear optical bezel in the folded hood",
        centre,
        rear_axis,
        [
            (-0.081, 0.084, 0),
            (-0.035, 0.089, 0),
            (0.002, 0.089, 1),
            (0.012, 0.086, 1),
            (0.012, 0.074, 1),
            (0.003, 0.071, 0),
            (-0.021, 0.067, 0),
        ],
        [m["bronze"], m["brass"]],
        (1, 1.44),
    )
    lathe(
        obj,
        "convex rear face of the sleeve optic",
        centre,
        rear_axis,
        [
            (-0.026, 0.061, 0),
            (-0.006, 0.070, 0),
            (0.009, 0.065, 1),
            (0.029, 0.053, 1),
            (0.040, 0.036, 1),
            (0.046, 0.016, 1),
            (0.048, 0, 1),
        ],
        [m["black"], m["pearl"]],
        (1, 1.44),
    )


def bishop(obj, m):
    mantle(obj, m)
    center = V((0.042, -0.067, 0.687))
    axis = V((0.16, -1, 0.10)).normalized()
    mats = [m[k] for k in ("bronze", "brass", "black", "pearl")]
    lathe(
        obj,
        "flared socket behind the opal",
        center,
        axis,
        [
            (-0.09, 0, 0),
            (-0.076, 0.078, 0),
            (-0.043, 0.106, 0),
            (-0.017, 0.104, 0),
            (0.030, 0.093, 1),
            (0.041, 0.084, 1),
            (0.034, 0.079, 0),
        ],
        mats,
        (1.10, 1.58),
    )
    lathe(
        obj,
        "opal behind the folded hood",
        center,
        axis,
        [
            (-0.075, 0.050, 0),
            (-0.035, 0.069, 0),
            (0.025, 0.079, 0),
            (0.057, 0.082, 1),
            (0.065, 0.083, 1),
            (0.071, 0.080, 1),
            (0.071, 0.073, 1),
            (0.064, 0.070, 2),
            (0.071, 0.069, 3),
            (0.088, 0.064, 3),
            (0.105, 0.049, 3),
            (0.119, 0.027, 3),
            (0.124, 0, 3),
        ],
        mats,
        (1, 1.51),
    )
    u = axis.cross(V((0, 0, 1))).normalized()
    v = axis.cross(u)
    for i in range(8):
        t = TAU * (i + 0.33) / 8
        pos = center + axis * 0.070 + u * 0.077 * math.cos(t) + v * 0.117 * math.sin(t)
        globe(obj, "opal bezel rivet", pos, (0.0044, 0.0037, 0.0049), m["lip"])
    lathe(
        obj,
        "mantle hinge",
        (-0.111, -0.089, 0.379),
        (-0.65, -1, 0),
        [
            (0, 0.032, 0),
            (0.018, 0.035, 0),
            (0.021, 0.033, 1),
            (0.022, 0.023, 2),
            (0.029, 0.020, 1),
            (0.032, 0, 1),
        ],
        mats,
    )


def trim_top(obj, height):
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    result = bmesh.ops.bisect_plane(
        mesh,
        geom=[*mesh.verts, *mesh.edges, *mesh.faces],
        dist=1e-6,
        plane_co=(0, 0, height),
        plane_no=(0, 0, 1),
        clear_outer=True,
    )
    boundary = [
        edge for edge in result["geom_cut"] if isinstance(edge, bmesh.types.BMEdge) and edge.is_boundary
    ]
    if boundary:
        bmesh.ops.holes_fill(mesh, edges=boundary)
    mesh.to_mesh(obj.data)
    mesh.free()


def fired_stone(mat):
    """Bake the archival ivory and slate pigment as a portable glTF texture."""
    import numpy as np

    # Subtle irregular mineral ribbons in the enamel. Both sides retain the
    # recorded colour, including the subdued green of the dark observatory.
    shader = mat.node_tree.nodes["Principled BSDF"]
    linear = np.array(tuple(shader.inputs["Base Color"].default_value)[:3])
    sz = 384
    y, x = np.mgrid[0 : 1 : complex(sz), 0 : 1 : complex(sz)]
    field = (
        x * 2.7
        + y * 0.8
        + 0.28 * np.sin(TAU * (y * 2.2 + x * 0.47))
        + 0.14 * np.sin(TAU * (x * 1.6 - y * 3.1))
        + 0.020 * np.sin(TAU * (3 * x + 12 * y))
        + 0.005 * np.sin(TAU * (19 * x - 9 * y))
    )
    vein = np.exp(-np.power(np.sin(TAU * field) / 0.076, 2))
    warmth = (
        0.981 + 0.016 * np.sin(TAU * field * 0.67) + 0.014 * np.cos(TAU * (x * 2 + y * 1.3)) - 0.11 * vein
    )
    rgba = np.ones((sz, sz, 4), dtype="float32")
    rgba[:, :, :3] = linear * warmth[:, :, None]
    img = bpy.data.images.new(mat.name + " mineral veins", width=sz, height=sz, alpha=False)
    # Generated byte images consume sRGB values, which Blender decodes in the shader.
    rgba[:, :, :3] = np.where(
        rgba[:, :, :3] <= 0.0031308, 12.92 * rgba[:, :, :3], 1.055 * rgba[:, :, :3] ** (1 / 2.4) - 0.055
    )
    img.pixels.foreach_set(rgba.ravel())
    img.file_format = "PNG"
    img.pack()
    stone = mat.node_tree.nodes.new("ShaderNodeTexImage")
    stone.image = img
    mat.node_tree.links.new(stone.outputs["Color"], shader.inputs["Base Color"])


def iris_leaf(obj, m, i, rear=False):
    # The broad leaf emerges from behind the pearl, turns across the adjacent
    # leaf and curls forward at the lip. Each has a convex obverse, recessed
    # reverse and continuous rounded edge, like a press-formed enamel part.
    along, across = 26, 20
    vertices, faces, indices = [], [], []
    for back in (False, True):
        for row in range(along + 1):
            t = row / along
            for column in range(across + 1):
                u = 2 * column / across - 1
                # A continuous circular throat looks through the six vanes.
                # Their wide tips overlap at the corners of a six-sided rose.
                lip = 0.106 + 0.007 * (1 + u) / 2
                crown = 0.319 - 0.085 * abs(u) ** 0.82 - 0.012 * u
                radius = (1 - t) * lip + t * crown
                theta = math.radians(90 + i * 60 + 38 * u + 65 * (1 - t) ** 1.22)
                x = radius * math.cos(theta)
                z = radius * math.sin(theta)
                # The leading edge lifts toward the next plate while the
                # trailing margin reaches its seat behind that plate.
                depth = -0.124 + 0.119 * t + 0.074 * u * (0.40 + 0.60 * math.sin(math.pi * t) ** 0.65)
                depth -= 0.046 * (1 - u * u) * math.sin(math.pi * t)
                if back:
                    depth += 0.012 + 0.035 * (1 - u * u) * math.sin(math.pi * t)
                if rear:
                    # A second aperture exposes the far surface of the same
                    # opal from the opposite seat. The leaves curl around it.
                    radius = (1 - t) * (0.088 + 0.005 * u) + t * crown
                    theta = math.radians(90 + i * 60 + 38 * u - 38 * (1 - t))
                    x, z = radius * math.cos(theta), radius * math.sin(theta)
                    depth = -0.005 + 0.0296 * u * t + 0.118 * math.cos(t * math.pi / 2) ** 0.80
                    depth += 0.027 * u * math.sin(math.pi * t)
                    if back:
                        depth -= 0.009 + 0.018 * (1 - u * u) * math.sin(math.pi * t)
                vertices.append((1.04 * x, depth, 0.763 + z * 1.03))
    layer = (along + 1) * (across + 1)

    def quad(face, mat):
        faces.append(face)
        indices.append(mat)

    for row in range(along):
        for col in range(across):
            a = row * (across + 1) + col
            four = (a, a + across + 1, a + across + 2, a + 1)
            quad(four, 0)
            quad(tuple(layer + k for k in reversed(four)), 2)
    border = [
        *range(across + 1),
        *[(r + 1) * (across + 1) - 1 for r in range(1, along + 1)],
        *[along * (across + 1) + c for c in range(across - 1, -1, -1)],
        *[r * (across + 1) for r in range(along - 1, 0, -1)],
    ]
    for j, a in enumerate(border):
        b = border[(j + 1) % len(border)]
        quad((a, b, b + layer, a + layer), 1)
    part = surface(
        obj,
        f"iris {'back fold' if rear else 'leaf'} {i+1}",
        vertices,
        faces,
        [m["case"], m["edge"], m["reverse"]],
        indices,
    )
    uv = part.data.uv_layers.new(name="Stonework")
    for loop in part.data.loops:
        row, col = divmod(loop.vertex_index % layer, across + 1)
        uv.data[loop.index].uv = (0.12 + i * 0.096 + 0.68 * col / across, 0.04 + 0.91 * row / along)
    recalc(part)


def queen(obj, m):
    bpy.data.objects.remove(bpy.data.objects[obj.name + "_fitting"], do_unlink=True)
    # Retain the painted pedestal and the open folded supports that already
    # correspond to the same stone bands and knots on the reference.
    trim_top(obj, 0.54)
    for vertex in obj.data.vertices:
        t = max(0, (vertex.co.z - 0.408) / 0.132)
        vertex.co.x *= 1 - 0.25 * t
        vertex.co.y *= 1 - 0.52 * t
    lathe(obj, "brass return around the rear optical aperture", (0,0.103,0.763), (0,1,0),
          [(0,.089,0),(.007,.094,0),(.012,.092,1),(.012,.079,1),(.003,.077,0)],
          [m["brass"],m["lip"]])
    globe(obj, "single opal seen from both sides of the iris", (.002,-.010,.763), (.111,.169,.114), m["pearl"])
    for i in range(6):
        iris_leaf(obj, m, i)
        iris_leaf(obj, m, i, rear=True)


def export(output):
    """Export one divided-by-material mesh per role, preserving the editable assembly."""
    bpy.context.view_layer.update()
    roots = {s + "_" + k: bpy.data.objects[s + "_" + k] for s in "wb" for k in CAST}
    temporary = []
    try:
        for name, root in roots.items():
            origin = root.matrix_world.copy()
            inverse = origin.inverted()
            root.name = "Workshop " + name
            bpy.ops.object.select_all(action="DESELECT")
            copies = []
            for part in (root, *sorted(root.children_recursive, key=lambda o: o.name)):
                if part.type != "MESH":
                    continue
                data = part.data.copy()
                if data.uv_layers.active:
                    data.uv_layers.active.name = "Sculpture UV"
                    data.uv_layers.active.active_render = True
                data.transform(inverse @ part.matrix_world)
                obj = bpy.data.objects.new("Casting", data)
                bpy.context.collection.objects.link(obj)
                obj.select_set(True)
                copies.append(obj)
            obj = copies[0]
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.join()
            obj.name = name
            obj.matrix_world = origin
            temporary.append(obj)
        bpy.ops.object.select_all(action="DESELECT")
        for obj in temporary:
            obj.select_set(True)
        output.parent.mkdir(exist_ok=True, parents=True)
        bpy.ops.export_scene.gltf(
            filepath=str(output.resolve()),
            export_format="GLB",
            use_selection=True,
            export_animations=False,
            export_yup=True,
            export_extras=False,
            export_lights=False,
            export_cameras=False,
        )
        from atelier import share_army_geometry

        share_army_geometry(output)
    finally:
        for obj in temporary:
            bpy.data.objects.remove(obj, do_unlink=True)
        for name, root in roots.items():
            root.name = name
        for data in list(bpy.data.meshes):
            if data.users == 0:
                bpy.data.meshes.remove(data)


def from_workshop(args):
    bpy.ops.wm.open_mainfile(filepath=str(args.from_blend.resolve()))
    for side in "wb":
        for role in CAST:
            bpy.data.objects[side + "_" + role].location = (0, 0, 0)
    export(args.output)


def make(args):
    with tempfile.TemporaryDirectory() as where:
        baseline = args.source
        if baseline is None:
            baseline = Path(where) / "archived-veil.glb"
            with baseline.open("wb") as stream:
                subprocess.run(
                    ["git", "-C", str(REPO), "show", ORIGINAL + ":games/chess/veil/art/pieces.glb"],
                    stdout=stream,
                    check=True,
                )
        if hashlib.sha256(baseline.read_bytes()).hexdigest() != ORIGINAL_HASH:
            raise ValueError("The source must be the archived master with the documented digest.")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(baseline))
    pieces = []
    for side in "wb":
        m = finishes(side)
        fired_stone(m["case"])
        for role, work in (("knight", telescope), ("bishop", bishop), ("queen", queen)):
            work(bpy.data.objects[side + "_" + role], m)
        for role in ("pawn","rook","king"):
            install(bpy.data.objects[side + "_" + role],role,m)
        for role in CAST:
            obj = bpy.data.objects[side + "_" + role]
            # The old image-based carving can move a foot by a few millimetres.
            # Move the mesh and all the attachments in the same local frame.
            bottom = min(v.co.z for v in obj.data.vertices)
            foot = [v.co for v in obj.data.vertices if v.co.z < bottom + 0.03 / 0.90]
            seat = V(
                [(min(v[i] for v in foot) + max(v[i] for v in foot)) * 0.5 for i in range(2)] + [bottom]
            )
            for v in obj.data.vertices:
                v.co -= seat
            for child in obj.children:
                child.location -= seat
            obj.scale = (0.90, 0.90, 0.90)
            pieces.append(obj)
    export(args.output)
    if args.blend:
        # The editable workbench opens with both armies separated; all optical
        # fittings and six leaves remain individually selectable and editable.
        for i, obj in enumerate(pieces):
            obj.location = ((i % 6 - 2.5) * 0.78, (i // 6 - 0.5) * 1.3, 0)
        refs = bpy.data.collections.new("Оригиналы ImageGen")
        bpy.context.scene.collection.children.link(refs)
        for i, path in enumerate(sorted((ART / "references").rglob("*.png"))):
            image = bpy.data.images.load(str(path), check_existing=True)
            image.pack()
            image.use_fake_user = True
            plate = bpy.data.objects.new(path.stem, None)
            refs.objects.link(plate)
            plate.empty_display_type = "IMAGE"
            plate.data = image
            plate.empty_display_size = 5
            plate.rotation_euler.x = math.pi / 2
            plate.location = (0, 2.2 + i * 0.05, 1 + i * 2)
        refs.hide_viewport = True
        bpy.ops.file.pack_all()
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    view = area.spaces.active.region_3d
                    view.view_rotation = V((0, 1, -0.28)).to_track_quat("-Z", "Y")
                    view.view_distance = 6.5
                    view.view_location = (0, 0, 0.49)
        args.blend.parent.mkdir(exist_ok=True, parents=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()), compress=True)


parser = argparse.ArgumentParser()
sources = parser.add_mutually_exclusive_group()
sources.add_argument("--resculpt", action="store_true", help="Rebuild the master from its original carving")
sources.add_argument("--source", type=Path, help="Archived GLB to resculpt")
sources.add_argument("--from-blend", type=Path, help="Export the artist-edited workbench")

parser.add_argument("--output", type=Path, default=ART / "pieces.glb")
parser.add_argument("--blend", type=Path, default=ART / "observatory.blend")
options = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
sys.dont_write_bytecode = True
if not (options.resculpt or options.source or options.from_blend) and options.blend.is_file():
    options.from_blend = options.blend
if options.from_blend:
    from_workshop(options)
else:
    make(options)
