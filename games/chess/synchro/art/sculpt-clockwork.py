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
from workshop import Bench, KINDS, palette

sys.path.insert(0, str(ART.parents[3] / "packages/chess-table/art"))
from atelier import share_army_geometry

S = 0.00332
CENTRES = [94, 277, 471, 661, 863, 1073]
BASELINE = 411
PAINT = {
    "w": [
        ("#e9d8b8", 0.34, 0.12),
        ("#bd9557", 0.31, 0.73),
        ("#8b6953", 0.43, 0.22),
        ("#f6e5c7", 0.32, 0.12),
        ("#d6bd93", 0.39, 0.14),
    ],
    "b": [
        ("#582421", 0.38, 0.22),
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
        c.face(outline, 45, "body", bevel=3)
    c.shaft(94, 291, 60, 44, mat="body")
    c.face([(66, 367), (73, 349), (84, 341), (104, 341), (116, 351), (122, 367)], 29, "body", bevel=3.5)
    for sign in (-1, 1):
        c.washer(94, 291, 58, 50, 5, 25 * sign, "light", 1.8)
        c.shaft(94, 291, 50, 3, 25 * sign, "dial")
        c.face([(92, 288), (131, 255), (98, 292)], 3, "metal", 28 * sign, 1)
        c.cap(94, 291, 9, 31 * sign)
    c.rod((94, 238, 0), (94, 202, 0), 12)
    c.rod((94, 203, 0), (94, 192, 0), 21, "metal", 20)
    c.rod((94, 192, 0), (94, 188.5, 0), 18, "metal", 12)
    for x, s in [(58, -1), (129, 1)]:
        c.rod((x, 237, 0), (x + s * 7, 226, 0), 6)
        c.rod((x + s * 6, 229, 0), (x + s * 9, 224, 0), 8)


def knight(c):
    c.sole(90, 60, 366)
    # The lower scroll is built around the wheel pocket. Its deepest bearing
    # is behind the cheek, with a bore at both sides and six separately cast spokes.
    c.carve(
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
    # Muscular cheek taper, oblique forehead and muzzle run through the section in opposing planes.
    c.carve(
        [
            (185, 202, 271, 10),
            (181, 208, 265, 14),
            (176, 212, 252, 16),
            (177, 216, 239, 17),
            (184, 225, 222, 19),
            (194, 243, 207, 23),
            (208, 266, 191, 28),
            (216, 277, 172, 32),
            (228, 276, 156, 31),
            (237, 267, 143, 24),
            (242, 252, 137, 8),
        ],
        power=2.5,
    )
    for sg in (-1, 1):
        cheek = path(
            (225, 176),
            ((239, 151), (252, 146), (263, 153)),
            ((275, 163), (281, 182), (275, 201)),
            ((272, 213), (262, 220), (250, 217)),
            ((236, 215), (228, 200), (225, 176)),
        )
        c.face(cheek, 10, "body", sg * 29, bevel=3.8)
        eye = path((213, 183), ((226, 176), (236, 172), (246, 171)), ((238, 184), (229, 190), (216, 187)))
        c.face(eye, 3.8, "inset", sg * 34.8, 1.3)
        brow = path((214, 183), ((226, 179), (236, 174), (246, 170)), ((240, 176), (229, 183), (214, 184)))
        c.face(brow, 3, "light", sg * 36.5, 1.2)
        c.b.orb(c.pt(190, 245, sg * 15), (4.5 * S, 2.4 * S, 7 * S), "inset", 32)
        mouth = path((187, 263), ((194, 261), (200, 257), (205, 254)), ((200, 262), (193, 267), (188, 266)))
        c.face(mouth, 2, "inset", sg * 12, 1)
        ear = path(
            (236, 115),
            ((242, 113), (253, 126), (260, 151)),
            ((252, 155), (248, 155), (243, 151)),
            ((241, 140), (239, 128), (236, 115)),
        )
        c.face(ear, 12, "body", sg * 21, 2.2)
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
        c.shaft(312, 345, 32, 2, sg * 32, "inset")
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
        muzzle = path(
            (176, 244),
            ((180, 231), (190, 213), (204, 201)),
            ((202, 217), (194, 238), (192, 252)),
            ((190, 262), (188, 265), (184, 267)),
            ((178, 263), (176, 251), (176, 244)),
        )
        c.face(muzzle, 4.5, "body", sg * 14.8, 1.6)
        jaw = path(
            (188, 267),
            ((202, 258), (212, 238), (226, 225)),
            ((236, 215), (249, 209), (262, 207)),
            ((248, 221), (234, 233), (223, 250)),
            ((217, 262), (209, 275), (198, 274)),
            ((194, 274), (190, 271), (188, 267)),
        )
        c.face(jaw, 7, "body", sg * 15.3, 1.9)
        lip = path((190, 268), ((196, 265), (203, 257), (212, 247)), ((207, 257), (201, 267), (194, 271)))
        c.face(lip, 2.4, "inset", sg * 20, 1)
        c.b.orb(c.pt(189.5, 244.5, sg * 19), (4.5 * S, 2.1 * S, 7.2 * S), "inset", 32)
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
        57,
        12,
    )
    for sg in (-1, 1):
        c.face([(470, 102), (478, 102), (478, 134), (468, 134)], 4, "metal", sg * 30, 1.1)
    c.shaft(449, 332, 21, 29)
    c.rod((449, 333, 0), (490, 164, 0), 3.5, "metal")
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
    c.face(crown, 94, "body", bevel=4)
    for sg in (-1, 1):
        for x1, x2 in [(596, 616), (641, 676), (702, 721)]:
            c.face([(x1, 131), (x2, 131), (x2, 155), (x1, 155)], 4, "body", d=sg * 46, bevel=1.5)
        c.face(
            [(578, 154), (594, 161), (722, 161), (738, 154), (738, 174), (728, 182), (590, 182), (578, 175)],
            7,
            "body",
            d=sg * 47,
            bevel=2.1,
        )
    c.face([(583, 350), (737, 350), (741, 364), (579, 364)], 94, "body", bevel=2)
    for y in [222, 309]:
        c.rod((598, y, 0), (723, y, 0), 12, "inset")
        c.rod((615, y, 0), (706, y, 0), 28, "metal")
        for x, w in [(615, 8), (625, 52), (679, 11), (692, 10)]:
            c.rod((x, y, 0), (x + w, y, 0), 32, "metal")
    c.face([(602, 179), (719, 179), (719, 352), (602, 352)], 5, "inset", bevel=1)
    c.face([(609, 260), (711, 260), (711, 270), (609, 270)], 82, "body", bevel=1.6)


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
    from mathutils.geometry import tessellate_polygon

    loop = [Vector(q) for q in outline]
    n = len(loop)
    inset = []
    for i, point in enumerate(loop):
        tangent = (loop[(i + 1) % n] - loop[i - 1]).normalized()
        inset.append(point + 4.4 * Vector((-tangent.y, tangent.x)))
    contours = [inset, loop, loop, inset]
    verts = [c.pt(x, y, depth) for contour, depth in zip(contours, (-19, -11, 11, 19)) for x, y in contour]
    faces = [
        (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
        for j in range(3)
        for i in range(n)
    ]
    caps = tessellate_polygon([[Vector((v.x, v.y, 0)) for v in inset]])
    faces += list(caps) + [tuple(3 * n + q for q in reversed(tri)) for tri in caps]
    star = c.b.mesh("Curved Geneva regulator wheel", verts, faces, "body")
    star.data.materials.append(c.b.materials["light"])
    for j in range(n):
        star.data.polygons[j].material_index = 1
        star.data.polygons[2 * n + j].material_index = 1
    bm = bmesh.new()
    bm.from_mesh(star.data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(star.data)
    bm.free()
    c.shaft(cx, cy, 20, 53)
    c.cap(cx, cy, 17, -28)
    c.cap(cx, cy, 17, 28)
    for sign in [-1, 1]:
        support = path(
            (795, 365),
            ((800, 338), (780, 334), (766, 279)),
            ((772, 300), (789, 316), (812, 324)),
            ((828, 330), (829, 348), (843, 365)),
        )
        if sign > 0:
            support = [(2 * cx - x, y) for x, y in support]
        c.face(support, 48, "body", bevel=3.5)
    c.face([(834, 365), (839, 350), (844, 338), (881, 338), (886, 352), (891, 365)], 35, "body", bevel=3)
    c.face([(831, 340), (842, 336), (885, 336), (896, 340), (887, 347), (840, 347)], 37, "body", bevel=2)
    c.rod((cx, 152, 0), (cx, 143, 0), 38, "metal")
    c.rod((cx, 148, 0), (cx, 144, 0), 41, "metal")
    for ang in [-30, -15, 0, 15, 30]:
        ax = math.radians(ang)
        off = ang * 0.58
        lower = (cx + off * 0.62, 146, 0)
        upper = (cx + off + 41 * math.sin(ax), 87 + abs(ang) * 0.66, 0)
        c.face(
            [
                (lower[0] - 9, 144),
                (upper[0] - 12, upper[1]),
                (upper[0] + 12, upper[1] - 3),
                (lower[0] + 9, 144),
            ],
            26,
            "body",
            d=-3 + abs(ang) * 0.22,
            bevel=2.8,
        )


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
        c.cap(1073, 290, 32, sg * 27.5)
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


def build(output, blend):
    global MATERIALS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIALS = {s: palette(s, paint) for s, paint in PAINT.items()}
    models = []
    for i, sculpt in enumerate((pawn, knight, bishop, rook, queen, king)):
        for side in ("w", "b"):
            c = Clock(i, side)
            sculpt(c)
            models.append(c.b.join(side + "_" + KINDS[i]))
    if blend:
        for i, kind in enumerate(KINDS):
            for side in ("w", "b"):
                obj = bpy.data.objects[side + "_" + kind]
                obj.location = (
                    (CENTRES[i] - 590) * S,
                    0 if side == ("w" if i % 2 == 0 else "b") else 1.65,
                    0,
                )
        ref = bpy.data.objects.new("Original ImageGen — clockwork master", None)
        bpy.context.collection.objects.link(ref)
        ref.empty_display_type = "IMAGE"
        ref.data = bpy.data.images.load(str(ART / "references/2026-12-10-revision/01-front.png"))
        ref.data.pack()
        ref.empty_display_size = 1180 * S
        ref.rotation_euler.x = math.pi / 2
        ref.location = (0, 0.46, (BASELINE - 437 / 2) * S)
        ref.empty_image_depth = "BACK"
        ref.hide_render = True
        blend.parent.mkdir(exist_ok=True, parents=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    for model in models:
        model.location = (0, 0, 0)
        bpy.context.view_layer.objects.active = model
        simplify = model.modifiers.new("Playing scale", "DECIMATE")
        simplify.ratio = 0.52
        bpy.ops.object.modifier_apply(modifier=simplify.name)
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
    parser.add_argument("--blend", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    build(args.output.resolve(), args.blend.resolve() if args.blend else None)
