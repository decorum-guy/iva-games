"""Model the archived 10 December regulator set from the saved six-role elevation.

The design stations below are in millimetre-like units on a 1180-wide working
copy of the original. Z=0 is the plane beneath the brass soles. No raster is
used as a face of a playing piece. Run in Blender using --output and --blend.
"""

from pathlib import Path
import argparse, math, sys
import bpy, bmesh
from mathutils import Vector

ART = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(ART.parents[3] / "tools/chess-sculptures"))
from workshop import Bench, KINDS, palette, rgb

sys.path.insert(0, str(ART.parents[3] / "packages/chess-table/art"))
from atelier import share_army_geometry

sys.path.insert(0, str(ART))
import escapement

S = 0.00332
CENTRES = [94, 277, 471, 661, 863, 1073]
BASELINE = 411
PAINT = {
    "w": [
        ("#dac6a2", 0.33, 0.12),
        ("#b58c50", 0.30, 0.69),
        ("#886d54", 0.50, 0.14),
        ("#efdfbc", 0.32, 0.11),
        ("#d8c29a", 0.39, 0.09),
    ],
    "b": [
        ("#562624", 0.32, 0.18),
        ("#bd9557", 0.31, 0.73),
        ("#351e21", 0.40, 0.26),
        ("#71322c", 0.37, 0.22),
        ("#512625", 0.40, 0.16),
    ],
}


def path(start, *segments):
    pts = [start]
    p = start
    for a, b, q in segments:
        for k in range(1, 11):
            t = k / 10
            v = 1 - t
            pts.append(
                tuple(v**3 * p[i] + 3 * v * v * t * a[i] + 3 * v * t * t * b[i] + t**3 * q[i] for i in [0, 1])
            )
        p = q
    return pts


class Clock:
    def __init__(self, index, side):
        self.cx = CENTRES[index]
        self.b = Bench(MATERIALS[side])
        self.side = side

    def pt(self, x, y, d=0):
        return ((x - self.cx) * S, d * S, (BASELINE - y) * S)

    def face(self, points, depth, mat="body", d=0, bevel=2):
        points = list(points)
        if math.dist(points[-1], points[0]) < 0.001:
            points.pop()
        coords = [((x - self.cx) * S, (BASELINE - y) * S) for x, y in points]
        return self.b.profile(coords, depth * S, mat, y=d * S, bevel=bevel * S)

    def rod(self, a, b, r, mat="metal", end=None):
        return self.b.rod(self.pt(*a), self.pt(*b), r * S, (end or r) * S, mat, 48)

    def shaft(self, x, y, r, width, d=0, mat="metal"):
        return self.rod((x, y, d - width / 2), (x, y, d + width / 2), r, mat)

    def cap(self, x, y, r, d, mat="metal"):
        o = self.b.orb(self.pt(x, y, d), (r * S, 2.4 * S, r * S), mat, 40)
        return o

    def slot(self, outer, inner, width, d=0, mat="body", bevel=2):
        n = len(outer)
        assert n == len(inner)
        pts = [
            self.pt(x, y, k)
            for k in [d - width / 2, d + width / 2]
            for loop in [outer, inner]
            for x, y in loop
        ]
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces += [
                (i, j, n + j, n + i),
                (2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j),
                (i, 2 * n + i, 2 * n + j, j),
                (n + i, n + j, 3 * n + j, 3 * n + i),
            ]
        o = self.b.mesh("Open machined frame", pts, faces, mat)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(o.data)
        bm.free()
        return self.b.bevel(o, bevel * S)

    def aperture(self, outer, inner, depth, cut, d=0):
        """Solid ring with three separately ground surfaces at either opening."""
        n = len(outer)
        points = []
        faces = []
        levels = (
            (0, -depth / 2 + cut * 0.4),
            (0.16, -depth / 2),
            (0.58, -depth / 2),
            (1, -depth / 2 + cut),
            (1, depth / 2 - cut),
            (0.58, depth / 2),
            (0.16, depth / 2),
            (0, depth / 2 - cut * 0.4),
        )
        for t, y in levels:
            for (x, z), (ix, iz) in zip(outer, inner):
                points.append(self.pt(x + (ix - x) * t, z + (iz - z) * t, d + y))
        for row in range(len(levels)):
            other = (row + 1) % len(levels)
            for i in range(n):
                j = (i + 1) % n
                faces.append((row * n + i, row * n + j, other * n + j, other * n + i))
        ring = self.b.mesh("Machined inner bevel of the window", points, faces, "body")
        ring.data.materials.append(self.b.materials["light"])
        for index, face in enumerate(ring.data.polygons):
            face.material_index = 1 if index // n in (0, 6) else 0
        bm = bmesh.new()
        bm.from_mesh(ring.data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(ring.data)
        bm.free()
        return self.b.bevel(ring, 0.65 * S)

    def washer(self, x, y, ro, ri, width, d, mat="metal", bevel=0.8):
        def circle(r):
            return [
                (x + r * math.cos(i * math.tau / 64), y + r * math.sin(i * math.tau / 64)) for i in range(64)
            ]

        return self.slot(circle(ro), circle(ri), width, d, mat, bevel)

    def carve(self, stations, material="body", power=2.2):
        # Cross-sections in the two photographs' shared vertical plane. Every
        # station is a complete oval; curvature continues around the flank.
        rings = []
        for left, right, row, half_depth in stations:
            ring = []
            for i in range(48):
                angle = math.tau * i / 48
                x = math.cos(angle)
                y = math.sin(angle)
                ring.append(
                    self.pt(
                        (left + right) / 2 + (right - left) / 2 * math.copysign(abs(x) ** (2 / power), x),
                        row,
                        half_depth * math.copysign(abs(y) ** (2 / power), y),
                    )
                )
            rings.append(ring)
        return self.b.shell(rings, material, smooth=True)

    def sole(self, half, deep, top):
        def rim(w, y, k):
            dep = deep * w / half
            c = w * 0.255
            return [
                self.pt(self.cx + x, y, d)
                for x, d in [
                    (-w + c, -dep),
                    (w - c, -dep),
                    (w, -dep + c),
                    (w, dep - c),
                    (w - c, dep),
                    (-w + c, dep),
                    (-w, dep - c),
                    (-w, -dep + c),
                ]
            ]

        for mat, sections in [
            ("metal", [(half - 2, 411), (half, 409), (half, 403), (half - 1, 401.5)]),
            ("body", [(half - 1, 402), (half, 399), (half, top + 9), (half - 8, top), (half - 9, top - 1)]),
        ]:
            self.b.bevel(self.b.shell([rim(w, y, 0) for w, y in sections], mat, smooth=False), 0.7 * S)


def pawn(c):
    c.sole(74, 54, 366)
    jaw = path(
        (35, 367),
        ((42, 357), (46, 349), (38, 336)),
        ((36, 329), (34, 322), (35, 314)),
        ((45, 320), (52, 334), (57, 341)),
        ((65, 352), (70, 359), (73, 367)),
    )
    for outline in [jaw, [(188 - x, y) for x, y in jaw]]:
        c.face(outline, 55, "body", bevel=4.5)
    c.shaft(94, 291, 60, 44, mat="body")
    c.face([(66, 367), (73, 349), (84, 341), (104, 341), (116, 351), (122, 367)], 29, "body", bevel=3.5)
    for sign in (-1, 1):
        escapement.dial_bezel(c, sign)
    c.rod((94, 238, 0), (94, 202, 0), 12)
    escapement.crown_button(c)
    for x, s in [(58, -1), (129, 1)]:
        c.rod((x, 237, 0), (x + s * 7, 226, 0), 6)
        c.rod((x + s * 6, 229, 0), (x + s * 9, 224, 0), 8)


def knight(c):
    c.sole(90, 60, 366)
    # The lower scroll is built around the wheel pocket. Its deepest bearing
    # is behind the cheek, with a bore at both sides and six separately cast spokes.
    neck = c.carve(
        [
            (198, 353, 362, 31),
            (200, 354, 349, 32),
            (210, 357, 326, 31),
            (230, 359, 306, 29),
            (256, 364, 283, 28),
            (276, 370, 260, 30),
            (283, 374, 243, 33),
            (278, 376, 222, 36),
            (262, 376, 202, 37),
            (250, 370, 178, 38),
            (242, 359, 154, 35),
            (244, 342, 136, 30),
            (257, 318, 122, 21),
            (272, 299, 117, 10),
        ],
        power=2.75,
    )
    escapement.bore_wheel(c, neck)
    escapement.clock_head(c)
    for sg in (-1, 1):
        escapement.ear(c, sg)
        accent = path(
            (202, 359),
            ((212, 322), (245, 297), (281, 286)),
            ((309, 275), (337, 273), (363, 273)),
            ((362, 285), (356, 293), (353, 300)),
            ((319, 281), (284, 293), (259, 316)),
            ((243, 331), (237, 345), (235, 360)),
        )
        c.face(accent, 8, "body", sg * 30, 2.5)
        c.washer(312, 345, 44, 35, 8, sg * 33, "inset", 1.4)
        c.washer(312, 345, 39, 32, 7, sg * 38, "metal", 1.3)
        c.washer(312, 345, 34, 29, 13, sg * 27, "inset", 1.8)
        for i in range(6):
            a = i * math.tau / 6 + math.pi / 6
            c.rod(
                (312, 345, sg * 38),
                (312 + 33 * math.cos(a), 345 + 33 * math.sin(a), sg * 38),
                4.4,
                "metal",
                3.3,
            )
        c.cap(312, 345, 11, sg * 42)
        # Three swept locks follow the back of the cast neck. Their stepped
        # planes remain outside the rounded casting on both faces.
        locks = [
            (
                path(
                    (240, 117),
                    ((274, 101), (315, 102), (348, 127)),
                    ((358, 135), (363, 145), (365, 151)),
                    ((332, 125), (283, 115), (244, 127)),
                ),
                25,
                7,
            ),
            (
                path(
                    (245, 129),
                    ((281, 112), (324, 119), (352, 146)),
                    ((369, 164), (375, 185), (375, 203)),
                    ((360, 172), (335, 149), (306, 141)),
                    ((285, 133), (267, 134), (249, 145)),
                ),
                30,
                8,
            ),
            (
                path(
                    (255, 145),
                    ((291, 128), (325, 140), (350, 166)),
                    ((374, 193), (380, 232), (371, 268)),
                    ((370, 231), (357, 204), (337, 184)),
                    ((316, 161), (287, 153), (266, 159)),
                ),
                33.5,
                8,
            ),
        ]
        for lock, projection, thickness in locks:
            c.face(lock, thickness, "body", sg * projection, bevel=2.7)
        # A narrow sloping surface separates the central lock from the neck.
        crest = path(
            (275, 144),
            ((305, 139), (330, 155), (348, 180)),
            ((360, 198), (368, 221), (368, 241)),
            ((364, 217), (354, 198), (342, 181)),
            ((324, 160), (301, 148), (275, 144)),
        )
        c.face(crest, 3.1, "light", sg * 37.6, bevel=1.5)


def bishop(c):
    c.sole(83, 51, 364)
    c.aperture(
        [(385, 358), (459, 105), (487, 105), (557, 358), (550, 365), (392, 365)],
        [(410, 343), (466, 148), (478, 148), (530, 343), (526, 346), (414, 346)],
        67,
        14,
    )
    for sg in (-1, 1):
        c.face([(470, 102), (478, 102), (478, 134), (468, 134)], 4, "metal", sg * 34, 1.1)
    c.shaft(449, 332, 21, 29)
    escapement.metronome(c)
    c.rod((472, 243, 0), (481, 217, 0), 10, "metal")
    c.cap(449, 332, 6, -17)
    for pts in [
        [(385, 356), (385, 317), (398, 311), (394, 359)],
        [(543, 315), (557, 319), (557, 358), (548, 361)],
    ]:
        c.face(pts, 61, "body", bevel=2)


def rook(c):
    c.sole(91, 63, 365)
    # The two drums are axle-mounted, visible through the housing from either end.
    c.face([(582, 358), (582, 211), (610, 205), (610, 355)], 82, "body", bevel=3)
    c.face([(709, 205), (739, 211), (739, 358), (709, 355)], 82, "body", bevel=3)
    c.face([(595, 355), (595, 178), (610, 171), (615, 185), (615, 355)], 71, "body", bevel=2)
    c.face([(704, 172), (723, 176), (723, 355), (704, 355)], 71, "body", bevel=2)
    crown = [
        (578, 132),
        (595, 128),
        (617, 128),
        (617, 151),
        (640, 151),
        (640, 129),
        (678, 129),
        (678, 151),
        (700, 151),
        (700, 129),
        (722, 128),
        (739, 133),
        (739, 174),
        (730, 183),
        (588, 183),
        (578, 174),
    ]
    c.face(crown, 53, "body", bevel=4)
    for sg in (-1, 1):
        for x1, x2 in [(596, 616), (641, 676), (702, 721)]:
            c.face([(x1, 131), (x2, 131), (x2, 155), (x1, 155)], 4, "body", d=sg * 26, bevel=1.5)
        c.face(
            [(578, 154), (594, 161), (722, 161), (738, 154), (738, 174), (728, 182), (590, 182), (578, 175)],
            7,
            "body",
            d=sg * 26.5,
            bevel=2.1,
        )
    c.face([(583, 350), (737, 350), (741, 364), (579, 364)], 94, "body", bevel=2)
    for row in (214, 321):
        escapement.escapement_drum(c, row)
    c.face([(602, 179), (719, 179), (719, 352), (602, 352)], 5, "inset", bevel=1)
    c.face([(609, 260), (711, 260), (711, 270), (609, 270)], 33, "inset", bevel=1.6)


def queen(c):
    c.sole(88, 54, 365)
    cx, cy = 863, 245
    # A scalloped Geneva balance cut from one solid. Each tangent arc opens
    # onto a slot; the large cutaways stay legible in the high board view.
    # Front contour of the actual Geneva wheel. The undercuts curve back
    # toward the axis: triangulate the cap inside its contour so that a fan
    # from the hub can never bridge the open mouths between the spokes.
    outline = path(
        (816, 164),
        ((824, 154), (847, 148), (863, 149)),
        ((883, 148), (900, 156), (906, 162)),
        ((896, 164), (884, 177), (880, 189)),
        ((876, 201), (875, 217), (882, 219)),
        ((895, 218), (917, 204), (925, 182)),
        ((938, 192), (949, 213), (952, 228)),
        ((954, 232), (951, 241), (948, 247)),
        ((934, 238), (912, 239), (901, 249)),
        ((893, 256), (897, 261), (908, 269)),
        ((921, 276), (938, 280), (950, 275)),
        ((951, 292), (941, 313), (924, 321)),
        ((920, 301), (906, 284), (891, 279)),
        ((883, 276), (874, 272), (876, 286)),
        ((875, 311), (879, 326), (892, 338)),
        ((875, 346), (848, 347), (833, 340)),
        ((847, 324), (851, 305), (850, 286)),
        ((849, 270), (839, 276), (826, 283)),
        ((814, 290), (805, 306), (802, 321)),
        ((786, 315), (775, 292), (772, 273)),
        ((786, 282), (807, 277), (820, 268)),
        ((830, 260), (838, 254), (827, 246)),
        ((810, 235), (787, 237), (771, 244)),
        ((769, 223), (779, 200), (795, 182)),
        ((802, 200), (816, 214), (836, 218)),
        ((844, 222), (850, 217), (846, 200)),
        ((843, 184), (831, 170), (816, 164)),
    )[:-1]
    escapement.geneva_wheel(c, outline, cx, cy)
    c.shaft(cx, cy, 20.5, 54)
    for sign in (-1, 1):
        c.washer(cx, cy, 20.5, 15, 4, sign * 26.2, "metal")
        c.b.orb(c.pt(cx, cy, sign * 28), (0.055, 0.016, 0.055), "metal", 40)
    for sign in [-1, 1]:
        support = path(
            (795, 365),
            ((800, 338), (780, 334), (766, 279)),
            ((772, 300), (789, 316), (812, 324)),
            ((828, 330), (829, 348), (843, 365)),
        )
        if sign > 0:
            support = [(2 * cx - x, y) for x, y in support]
        c.face(support, 58, "body", d=4, bevel=4.0)
    c.face([(834, 365), (839, 350), (844, 338), (881, 338), (886, 352), (891, 365)], 35, "body", bevel=3)
    c.face([(831, 340), (842, 336), (885, 336), (896, 340), (887, 347), (840, 347)], 37, "body", bevel=2)
    c.rod((cx, 152, 0), (cx, 143, 0), 38, "metal")
    c.rod((cx, 148, 0), (cx, 144, 0), 41, "metal")
    escapement.fan(c)


def king(c):
    c.sole(99, 64, 361)
    outer = [
        (986, 132),
        (1019, 94),
        (1125, 94),
        (1158, 132),
        (1158, 322),
        (1163, 354),
        (1152, 365),
        (993, 365),
        (981, 354),
        (986, 322),
    ]
    inner = [
        (1030, 145),
        (1047, 124),
        (1099, 124),
        (1117, 145),
        (1117, 305),
        (1116, 319),
        (1102, 340),
        (1044, 340),
        (1030, 320),
        (1030, 304),
    ]
    c.aperture(outer, inner, 85, 14)
    # Side buttresses step inward above and below the shoulders. The two
    # pendulum faces sit in dark, deep wells on either side of the partition.
    fin = [(981, 352), (981, 265), (990, 258), (990, 228), (1000, 225), (1000, 354)]
    upp = [(987, 132), (1019, 98), (1027, 101), (1000, 141), (1000, 210), (987, 195)]
    for shape in [fin, upp]:
        for mirror in [False, True]:
            c.face([(2146 - x if mirror else x, y) for x, y in shape], 95, "body", bevel=3)
    c.face(
        [
            (1027, 142),
            (1045, 121),
            (1103, 121),
            (1120, 142),
            (1120, 319),
            (1104, 343),
            (1040, 343),
            (1026, 321),
        ],
        5,
        "inset",
        bevel=2,
    )
    # Recessed champagne-brass pendulum swings in the open octagonal corridor.
    for sg in [-1, 1]:
        c.rod((1073, 121, sg * 13), (1073, 292, sg * 13), 7.8, "metal")
        c.shaft(1073, 291, 33, 18, sg * 18, mat="metal")
        escapement.pendulum(c, sg)
        c.rod((1073, 317, sg * 13), (1073, 329, sg * 13), 4.5)
    for sg in [-1, 1]:
        bead = [
            (1006, 139),
            (1033, 107),
            (1111, 107),
            (1138, 139),
            (1138, 317),
            (1141, 335),
            (1115, 351),
            (1028, 351),
            (1005, 332),
            (1007, 316),
        ]
        recess = [
            (1028, 143),
            (1045, 121),
            (1101, 121),
            (1120, 143),
            (1120, 309),
            (1119, 321),
            (1104, 342),
            (1042, 342),
            (1027, 321),
            (1027, 310),
        ]
        c.aperture(bead, recess, 14, 4, d=sg * 40.5)
    c.rod((1073, 94, 0), (1073, 78, 0), 39)
    c.rod((1073, 79, 0), (1073, 52, 0), 12)
    c.face(
        path(
            (1052, 17),
            ((1061, 18), (1059, 25), (1072, 25)),
            ((1085, 25), (1085, 18), (1093, 17)),
            ((1087, 27), (1086, 36), (1093, 47)),
            ((1086, 47), (1080, 51), (1079, 58)),
            ((1076, 61), (1070, 60), (1066, 57)),
            ((1065, 49), (1060, 46), (1052, 47)),
        ),
        13,
        "metal",
        bevel=1.5,
    )
    for x in [1041, 1104]:
        c.washer(x, 33, 22, 12, 16, 0, "metal", 1.6)


def build_workshop(blend):
    global MATERIALS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIALS = {s: palette(s, paint) for s, paint in PAINT.items()}
    for side, finishes in MATERIALS.items():
        drum = finishes["metal"].copy()
        drum.name = side + " brushed barrel brass"
        ink = rgb("#a57c43" if side == "w" else "#bd9559")
        drum.diffuse_color = ink
        shader = drum.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = ink
        shader.inputs["Roughness"].default_value = 0.36
        shader.inputs["Metallic"].default_value = 0.64
        finishes["drum"] = drum
        cut = finishes["body"].copy()
        cut.name = side + " cut enamel"
        cut.diffuse_color = rgb("#bc9b70" if side == "w" else "#79463a")
        cut.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = cut.diffuse_color
        finishes["cut"] = cut
        finishes["body"].node_tree.nodes["Principled BSDF"].inputs["Coat Weight"].default_value = 0.19
    for i, sculpt in enumerate((pawn, knight, bishop, rook, queen, king)):
        for side in ("w", "b"):
            c = Clock(i, side)
            sculpt(c)
            name = side + "_" + KINDS[i]
            root = bpy.data.objects.new(name + " workbench", None)
            bpy.context.collection.objects.link(root)
            root.empty_display_size = 0.08
            for index, part in enumerate(c.b.parts):
                part.parent = root
                part.name = f"{name} {index:03d} {part.name.split('.')[0]}"
            root.location = ((CENTRES[i] - 590) * S, 0 if side == ("w" if i % 2 == 0 else "b") else 1.65, 0)
    photos = bpy.data.collections.new("ImageGen construction photographs")
    bpy.context.scene.collection.children.link(photos)
    for i, file in enumerate(sorted((ART / "references").rglob("*.png"))):
        ref = bpy.data.objects.new(file.parent.name + " " + file.stem, None)
        photos.objects.link(ref)
        ref.empty_display_type = "IMAGE"
        ref.data = bpy.data.images.load(str(file))
        ref.data.pack()
        ref.data.use_fake_user = True
        ref.empty_display_size = 1180 * S
        ref.rotation_euler.x = math.pi / 2
        ref.location = (0, 2.7 + 0.05 * i, 1 + 1.8 * i)
        ref.empty_image_depth = "BACK"
        ref.hide_render = True
    photos.hide_viewport = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active.region_3d
                view.view_rotation = Vector((0, 1, -0.28)).to_track_quat("-Z", "Y")
                view.view_distance, view.view_location = 6.7, (0, 0.6, 0.54)
    bpy.ops.object.select_all(action="DESELECT")
    blend.parent.mkdir(exist_ok=True, parents=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)


def export(output):
    models = []
    budgets = dict(pawn=6800, knight=18000, bishop=5600, rook=8600, queen=12000, king=10200)
    bpy.context.view_layer.update()
    for role in KINDS:
        for side in ("w", "b"):
            name = side + "_" + role
            root = bpy.data.objects[name + " workbench"]
            bench = Bench({})
            for part in sorted(root.children_recursive, key=lambda p: p.name):
                if part.type != "MESH":
                    continue
                data = part.data.copy()
                relative = part.matrix_local.copy()
                ancestor = part.parent
                while ancestor != root:
                    relative = ancestor.matrix_local @ relative
                    ancestor = ancestor.parent
                data.transform(relative)
                item = bpy.data.objects.new("Export " + part.name, data)
                bpy.context.collection.objects.link(item)
                bench.parts.append(item)
            model = bench.join(name)
            triangles = sum(len(p.vertices) - 2 for p in model.data.polygons)
            if triangles > budgets[role]:
                simplify = model.modifiers.new("Playing scale", "DECIMATE")
                simplify.ratio = budgets[role] / triangles
                bpy.ops.object.modifier_apply(modifier=simplify.name)
            models.append(model)
    bpy.ops.object.select_all(action="DESELECT")
    for model in models:
        model.select_set(True)
    output.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.export_scene.gltf(
        use_selection=True,
        filepath=str(output),
        export_format="GLB",
        export_normals=True,
        export_yup=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    share_army_geometry(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=ART / "pieces.glb")
    parser.add_argument("--blend", type=Path, default=ART / "regulators.blend")
    sources = parser.add_mutually_exclusive_group()
    sources.add_argument("--from-blend", type=Path, help="Export individually edited workshop parts")
    sources.add_argument("--resculpt", action="store_true", help="Rebuild the editable workshop")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    blend = (args.from_blend or args.blend).resolve()
    if args.resculpt or (not args.from_blend and not blend.is_file()):
        build_workshop(blend)
    else:
        bpy.ops.wm.open_mainfile(filepath=str(blend))
    export(args.output.resolve())
