"""Build the migration office chess set in Blender and export it in board units."""
import argparse
from math import cos, pi, sin, sqrt
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))

ROLES = ("pawn", "knight", "bishop", "rook", "queen", "king")
parser = argparse.ArgumentParser()

parser.add_argument("--blend", type=Path, default=ART / "fms.blend")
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
        "body": material("Ivory vitreous enamel", "eedabb", .28, .06, .20),
        "panel": material("Recessed green enamel", "184636", .30, .14, .14),
        "metal": material("Warm machined brass", "bf9147", .30, .64, .06),
    },
    "b": {
        "body": material("Pine green vitreous enamel", "244942", .35, .07, .19),
        "panel": material("Celadon recessed enamel", "598a70", .35, .17, .14),
        "metal": material("Smoky machined brass", "d3ab64", .34, .61, .06),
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

    def lathe(self, name, profile, surface, sides=48, phase=0, smooth=True):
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



# Design coordinates in pixels of the physical reference. Profile heights measured from the sole.
def base(p):
    p.lathe("brass foot", [(0,109),(2,115),(9,115),(12,113)],"metal")
    p.lathe("porcelain moulding", [(7,113),(9,117),(12,118),(34,118),(38,116),(40,112),
             (78,110),(84,111),(91,108),(99,101),(105,94),(114,91)],"body")
    p.lathe("green office band", [(40,113),(45,116),(74,114),(78,111)],"panel")
    for z,r,h in [(36,117,8),(74,115,8),(106,99,15)]:
        p.lathe("turned brass rim",[(z,r-5),(z+2,r-1),(z+h*.48,r),(z+h-2,r-1),(z+h,r-6)],"metal")
    p.lathe("seat",[(119,89),(121,93),(126,94),(131,90),(134,84)],"body")


def pawn(p):
    p.lathe("traveler",[(125,82),(130,87),(145,90),(171,91),(196,87),(221,78),
            (247,62),(267,47),(276,36)],"body")
    p.lathe("collar",[(270,37),(272,43),(278,47),(284,45),(289,40),(290,32)],"body")
    p.sphere("head",(0,0,338),(56,56,56),"body")
    # The long axis of the suitcase follows the walking direction (Y).
    p.tube("sleeve",[(43,-7,255),(59,-8,252),(76,-9,245),(95,-11,234),
                     (109,-12,220),(119,-13,205),(126,-14,190),(130,-15,178)],15,"body")
    hand = p.sphere("hand",(130,-15,169),(16,15,16),"body")
    # Horizontal bore along the grip, with a small manufacturing clearance.
    bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=4.35, depth=60,
                                      location=(130,-15,166), rotation=(pi/2,0,0))
    bore = bpy.context.object
    opening = hand.modifiers.new("grip", "BOOLEAN")
    opening.operation = "DIFFERENCE"
    opening.object = bore
    bpy.context.view_layer.objects.active = hand
    bpy.ops.object.modifier_apply(modifier=opening.name)
    bpy.data.objects.remove(bore, do_unlink=True)
    p.box("case",(130,-11,116),(37,72,59),"panel",6)
    for y in [-37,15]:
        p.box("binding",(130,y,116),(39,6,62),"metal",2)
        for z in [93,139]:
            p.sphere("rivet",(150,y,z),(2,4,4),"metal")
    p.tube("handle",[(130,-42,143),(130,-42,161),(130,-38,166),(130,8,166),
                     (130,13,161),(130,13,143)],4,"metal")


def knight(p):
    p.lathe("saddle",[(123,88),(137,90),(147,84),(162,79),(180,77),(195,81),(208,88)],"body")
    # Cross sections of neck and brow. The cheek widens under the bridle.
    rings=[(193,0,86,67),(211,-7,91,64),(246,-3,83,60),(280,6,74,55),
           (315,29,59,48),(345,34,56,46),(379,27,60,44),(424,12,64,43),
           (461,-2,65,41),(487,-9,45,32),(499,-12,22,18)]
    n=16
    verts=[(x+w*cos(i*2*pi/n),d*sin(i*2*pi/n),z) for z,x,w,d in rings for i in range(n)]
    faces=[tuple(range(n)),tuple(range(len(verts)-n,len(verts)))]
    for j in range(len(rings)-1):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    p.mesh("arched neck",verts,faces,"body",True)
    p.shape("face",[(-134,372),(-100,409),(-71,457),(-38,483),(-9,486),(7,471),
            (28,421),(16,377),(-19,356),(-61,357),(-96,325),(-121,331)],(-39,39),"body",12)
    for d in (-1,1):
        p.sphere("cheek",(-21,d*26,405),(53,24,49),"body")
        ear=p.shape("ear",[(-28,480),(-37,535),(-30,531),(-5,504),(5,471)],(d*20,d*41),"body",5)
        ear.location.x=d*13
        p.sphere("eye",(-58,d*40,439),(12,5,8),"body")
        p.sphere("nostril",(-117,d*39,362),(5,3,7),"metal")
        p.tube("strap",[(-108,d*39,398),(-89,d*43,385),(-71,d*44,364),
                (-34,d*51,388),(7,d*49,429),(17,d*31,473)],6,"panel")
        for x,y,z in [(-71,44,364),(7,49,429)]:
            p.sphere("rosette",(x,d*y,z),(12,7,12),"metal")
    p.tube("noseband",[(-111,-39,397),(-115,0,397),(-111,39,397)],6,"panel")
    mane=[(-23,489,6,511,36,496),(2,471,35,497,78,469),(25,454,76,466,102,428),
          (41,427,101,425,114,381),(57,396,113,377,117,333),(66,360,109,331,111,294),
          (64,322,102,292,95,260),(54,293,87,262,72,235)]
    for x,z,u,v,a,b in mane:
        p.shape("swept mane",[(x,z),(u,v),(a,b),(x-4,z-49)],(-25,25),"body",4)


def bishop(p):
    p.lathe("stamp pad",[(127,82),(151,82),(165,88),(168,110),(171,116),(197,116),
                         (201,112),(210,68),(213,58),(224,57),(229,51)],"body")
    p.lathe("stamp handle",[(222,38),(236,45),(260,55),(289,60),(312,60),
            (341,55),(367,47),(386,42),(411,43),(419,37)],"body")
    for z,r in [(379,58),(396,48)]:
        p.lathe("polished collar",[(z,r-8),(z+3,r-1),(z+9,r),(z+14,r-3),(z+16,r-10)],"metal")
    head=p.lathe("mitre",[(410,36),(421,43),(438,56),(456,63),(476,65),(496,63),
              (520,54),(542,40),(563,20),(580,2)],"body")
    cut(head,[(-23,438),(-14,435),(49,585),(33,585)],(-80,80),p.finish["panel"])
    round_edges(head,1.8)
    for d in [-1,1]:
        p.sphere("seal edge",(0,d*57,303),(40,10,40),"metal")
        p.sphere("ink",(0,d*61,303),(37,9,37),"panel")
        p.shape("approved",[(25*d,302),(18*d,309),(7*d,298),(-18*d,326),(-25*d,319),(7*d,284)],(d*67,d*74),"metal",1.3)


def rook(p):
    p.lathe("foundation",[(120,88),(126,96),(130,98),(154,98),(162,94)],"body")
    p.box("service hall",(0,0,251),(178,136,188),"body",6)
    for d in (-1,1):
        for x in (-48,0,48):
            p.box("window",(x,d*68,254),(24,5,101),"panel",2)
            p.box("window sill",(x,d*71,202),(27,7,4),"metal",1)
        for y in (-32,32):
            p.box("side window",(d*89,y,254),(5,23,101),"panel",2)
    for z,w,h in [(344,196,16),(357,209,15),(371,230,20)]:
        p.box("cornice",(0,0,z),(w,w*.79,h),"metal",4)
    p.box("roof",(0,0,405),(189,140,68),"body",4)
    for x in (-75,75):
        for y in (-54,54):
            p.box("battlement",(x,y,426),(49,49,94),"body",4)
    for d in (-1,1):
        p.box("parapet",(0,d*54,431),(49,49,76),"body",3)
        for i in range(3):
            p.box("stepped awning",(0,d*77,386+14*i),(151-i*27,18,15),"panel",2)


def queen(p):
    p.lathe("pleated skirt",[(126,93),(130,109),(140,117),(148,116),(181,100),
            (242,76),(299,56),(341,58),(371,62)],"body",20,pi/20,False)
    p.lathe("neck",[(325,55),(356,65),(379,68),(395,62),(407,48),(422,38),
            (440,36),(459,40),(480,50),(494,57)],"body")
    p.lathe("diadem",[(482,54),(487,61),(508,66),(515,64)],"panel")
    for z,r in [(480,64),(506,69)]:
        p.lathe("crown band",[(z,r-4),(z+3,r),(z+8,r),(z+10,r-5)],"metal")
    n=8
    for i in range(n):
        a=2*pi*i/n
        def vertex(r,t,z):
            return (r*cos(t),r*sin(t),z)
        v=[]
        for r in [55,66]:
            v.extend([vertex(r,a-pi/n,513),vertex(r,a+pi/n,513),vertex(r+20,a+pi/n,544),
                      vertex(r+34,a,601),vertex(r+20,a-pi/n,544)])
        faces=[tuple(range(5)),tuple(range(5,10))]+[(j,(j+1)%5,(j+1)%5+5,j+5) for j in range(5)]
        round_edges(p.mesh("crown point",v,faces,"body"),3)
        p.sphere("pearl",vertex(96,a,601),(11,11,11),"metal")
    p.box("portfolio",(0,-71,328),(123,28,102),"panel",7).rotation_euler.y=-.095
    p.shape("flap",[(-59,372),(58,384),(58,359),(3,321),(-59,347)],(-93,-81),"panel",3)
    p.sphere("clasp",(4,-96,322),(10,6,10),"metal")
    for d in [-1,1]:
        p.tube("sleeve",[(d*x,y,z) for x,y,z in [(49,-12,365),(61,-20,348),(70,-39,323),
            (71,-56,308),(64,-72,297),(47,-85,292)]],16,"body")
        p.sphere("hand",(d*46,-85,292),(19,16,15),"body")


def king(p):
    p.lathe("coat",[(121,90),(126,98),(145,98),(155,96),(178,86),(211,79),(245,77),
            (280,80),(354,97),(425,112),(449,114),(465,107),(488,53),(495,43)],"body",48)
    p.lathe("collar",[(482,43),(495,44),(506,31)],"body")
    p.sphere("head",(0,0,555),(61,61,61),"body")
    p.lathe("peaked cap",[(580,57),(587,62),(614,67),(625,82),(636,92),(650,91),
            (661,74),(666,54),(668,3)],"body")
    p.lathe("cap band",[(581,58),(586,65),(610,67),(614,62)],"panel")
    p.lathe("cord",[(593,62),(595,68),(600,68),(603,64)],"metal")
    p.sphere("visor",(0,-38,586),(63,51,7),"panel")
    p.shape("cross",[(-14,661),(-10,696),(-36,692),(-36,719),(-10,716),(-14,743),
            (14,743),(10,716),(36,719),(36,692),(10,696),(14,661)],(-10,10),"metal",3)
    for d in [-1,1]:
        p.box("epaulette",(d*79,0,476),(71,49,10),"metal",4).rotation_euler.y=d*.335
        p.sphere("stud",(d*81,0,482),(11,10,6),"metal")
        for z,r in [(232,77),(286,82),(340,94)]:
            p.sphere("button",(d*25,-r+1,z),(11,9,11),"metal")
    p.shape("tie",[(0,490),(-12,476),(-6,461),(-16,426),(0,402),(15,426),(7,461),(12,476)],(-120,-60),"panel",2)
    for d in [-1,1]:
        p.shape("lapel",[(d*41,493),(d*76,454),(d*54,454),(d*79,442),
                (d*(-40 if d==1 else 0),367 if d==1 else 390),(d*2,418)],(-123-d*3,-61),"panel",2)


# The plate is placed on the common baseline before constructing the individual parts.
reference = bpy.data.images.load(str(ART / "concept.png"), check_existing=True)
reference.pack()
plate = bpy.data.objects.new("Original ImageGen plate", None)
scene.collection.objects.link(plate)
plate.empty_display_type = "IMAGE"
plate.data = reference
plate.empty_display_size = 3.54
plate.location = (0, 2.9, .69)
plate.rotation_euler.x = pi / 2

pieces = []
for side in ("w", "b"):
    for role, sculpt in zip(ROLES, (pawn, knight, bishop, rook, queen, king)):
        piece=Piece(side,role)
        base(piece)
        sculpt(piece)
        piece.root.scale=(.00204,.00204,.00184)
        pieces.append(piece)
for index, piece in enumerate(pieces):
    piece.root.location = ((index % 6 - 2.5) * .63, 0 if index < 6 else 1.25, 0)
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
    groups = {}
    for obj in piece.parts:
        label = obj.name.split(" · ")[-1].split(".")[0]
        part = "body"
        if piece.root.name.endswith("_pawn"):
            if label in ("binding","case","rivet"):
                part = "luggage"
            if label in ("hand","handle","sleeve"):
                part = label
        groups.setdefault(part, []).append(obj)
    for label, parts in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in parts:
            for layer in list(obj.data.uv_layers):
                obj.data.uv_layers.remove(layer)
            obj.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.convert(target="MESH")
        if len(parts) > 1:
            bpy.ops.object.join()
        bpy.context.object.name = piece.root.name + "_" + label

bpy.ops.object.select_all(action="DESELECT")
for piece in pieces:
    # Face the opposing army on the board. Portraits use their own studio angle.
    if piece.root.name.endswith("_king"):
        piece.root.rotation_euler.z = pi
    piece.root.select_set(True)
    for obj in piece.root.children_recursive:
        obj.select_set(True)
args.output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_format="GLB",
                          use_selection=True, export_animations=False, export_extras=False)
