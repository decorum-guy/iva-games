"""Build the checkpoint chess set in Blender and export it in board units."""
import argparse
from math import ceil, cos, hypot, pi, sin, sqrt
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))
from import_envoy import ARMY_ENAMEL, import_envoy
from export_set import export_workshop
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
    # Cross sections of the chest, arched neck and poll, traced from the first plate.
    neck=[(.129,-.163,.159,.138),(.163,-.184,.161,.152),(.221,-.205,.151,.157),
          (.277,-.207,.150,.153),(.328,-.194,.164,.149),(.385,-.158,.187,.144),
          (.444,-.110,.208,.137),(.505,-.062,.224,.129),(.568,-.029,.235,.125),
          (.625,-.028,.234,.126),(.680,-.049,.218,.127),(.729,-.078,.202,.125),
          (.771,-.093,.179,.116),(.812,-.082,.139,.101),(.840,-.062,.093,.076),
          (.857,-.039,.054,.053),(.866,-.015,.026,.027)]
    segments=52
    def loft(name,rings):
        vertices=[p for section in rings for p in section]
        n=len(rings[0]);faces=[tuple(reversed(range(n)))]
        for row in range(len(rings)-1):
            for i in range(n):
                j=(i+1)%n;k=row*n
                faces.append((k+i,k+j,k+j+n,k+i+n))
        faces.append(tuple(range(len(vertices)-n,len(vertices))))
        return piece.mesh(name,vertices,faces,'body',True)
    angles=[2*pi*i/segments for i in range(segments)]
    rings=[]
    for z,left,right,depth in neck:
        mid=(left+right)*.5;radius=(right-left)*.5
        row=[]
        for t in angles:
            # One broad muscle travels down from the jaw to the centre of the breast.
            pos=cos(t);swell=.095*(1-min(1,abs((z-.44)/.41)))*max(0,1-abs(pos+.42-(z-.45)*.42)/.73)
            row.append((mid+radius*pos,depth*sin(t)*(1+swell),z))
        rings.append(row)
    body=loft('arched enamel breast and neck',rings)
    head=[(-.279,.579,.059,.030),(-.275,.595,.078,.050),(-.255,.619,.084,.057),
          (-.231,.641,.083,.056),(-.198,.664,.080,.053),(-.164,.691,.082,.055),
          (-.137,.725,.092,.063),(-.105,.759,.104,.067),(-.071,.785,.107,.067),
          (-.033,.806,.098,.062),(.006,.813,.086,.057),(.048,.797,.063,.050)]
    rings=[]
    for i,(x,z,width,depth) in enumerate(head):
        last=head[max(0,i-1)];nxt=head[min(len(head)-1,i+1)]
        dx=nxt[0]-last[0];dz=nxt[1]-last[1];span=hypot(dx,dz)
        rings.append([(x-dz/span*depth*cos(t),width*sin(t),z+dx/span*depth*cos(t)) for t in angles])
    organic=[body,loft('curved brow, nasal bridge and muzzle',rings)]
    for side in (-1,1):
        cheek=piece.sphere('rounded masseter',(-.060,side*.071,.711),(.110,.066,.094),'body')
        cheek.rotation_euler.y=-.32
        organic.append(cheek)
        base_x=-.094 if side<0 else -.022
        tip_x=base_x-(.070 if side<0 else .052)
        ear=[]
        for t,rx,ry in [(0,.039,.028),(.22,.038,.026),(.53,.030,.023),(.82,.018,.014),(.97,.008,.006),(1,.003,.003)]:
            ear.append([(base_x+(tip_x-base_x)*t+rx*cos(a),side*(.055+.013*t)+ry*sin(a),
                         .824+t*(.131 if side>0 else .117)) for a in angles])
        organic.append(loft('pointed horse ear',ear))
    # Blend the intersecting clay masses into one continuous carving before fitting any hardware.
    bpy.ops.object.select_all(action='DESELECT')
    for obj in organic: obj.select_set(True)
    bpy.context.view_layer.objects.active=body
    bpy.ops.object.join()
    piece.parts=[part for part in piece.root.children if part.type=='MESH']
    body.name=piece.root.name+' · continuous carved horse'
    body.data.remesh_voxel_size=.0046
    bpy.ops.object.voxel_remesh()
    polish=body.modifiers.new('Polish the joined sculpture','SMOOTH')
    polish.factor=.68;polish.iterations=5
    bpy.ops.object.modifier_apply(modifier=polish.name)
    reduce=body.modifiers.new('Playing mesh','DECIMATE')
    body.data.calc_loop_triangles()
    reduce.ratio=min(1.,9500/max(1,len(body.data.loop_triangles)))
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    for polygon in body.data.polygons: polygon.use_smooth=True
    skin=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    def face(x,z,side):
        hit=skin.ray_cast(Vector((x,side*.50,z)),Vector((0,-side,0)))[0]
        if hit is None: raise ValueError(f'Outside horse casting {x:.4f}, {z:.4f}')
        return hit.y
    crest=[(.030,.858,.038),(.083,.845,.060),(.129,.816,.075),(.169,.774,.080),
           (.203,.714,.080),(.227,.642,.077),(.240,.571,.069),(.229,.507,.064),
           (.214,.445,.059),(.186,.382,.046),(.165,.348,.024)]
    mane=[]
    for x,z,w in crest:
        mane.append([(x-.014+.026*cos(a),w*sin(a),z) for a in angles])
    ridge=loft('broad curved rail of the mane',mane)
    ridge.data.materials[0]=piece.finish['panel']
    crest_skin=BVHTree.FromObject(ridge,bpy.context.evaluated_depsgraph_get())
    def harness_loop(name,center,direction,width,full):
        # The two cheek straps meet on the actual nose and poll. Each edge of a
        # strap follows the solid underneath it, all the way around the casting.
        dx,dz=direction;angle_limit=2*pi if full else pi
        section=[(-1,-.002),(-.95,.002),(-.70,.005),(.70,.005),(.95,.002),(1,-.002)]
        rows=[];count=80 if full else 46
        for i in range(count if full else count+1):
            t=angle_limit*i/count
            ray=Vector((dx*sin(t),cos(t),dz*sin(t))).normalized();row=[]
            for across,relief in section:
                core=Vector((center[0]+dz*across*width,0,center[1]-dx*across*width))
                hit=skin.ray_cast(core,ray,.22)[0]
                if hit is None: raise ValueError(f'Outside harness {name} station {i}')
                if not full:
                    crest_hit=crest_skin.ray_cast(core+ray*.21,-ray,.21)[0]
                    if crest_hit is not None and (crest_hit-core).dot(ray)>(hit-core).dot(ray):
                        hit=crest_hit
                row.append(tuple(hit+ray*relief))
            rows.append(row)
        n=len(section);vertices=[point for row in rows for point in row];faces=[]
        for i in range(len(rows) if full else len(rows)-1):
            k=(i+1)%len(rows)
            for j in range(n):
                b=(j+1)%n;faces.append((i*n+j,k*n+j,k*n+b,i*n+b))
        if not full:faces.extend([tuple(range(n)),tuple(range(len(vertices)-n,len(vertices)))])
        return piece.mesh(name,vertices,faces,'panel',True)
    harness_loop('continuous muzzle band',(-.193,.645),(-.94,.342),.011,True)
    harness_loop('arched poll strap joining both cheeks over the mane',(.026,.825),(.66,.751),.013,False)
    for side in (-1,1):
        piece.tube('brass edging cast into the mane',[(x-.012,side*w*.97,z) for x,z,w in crest],.0058,'metal')
        def strap(name,path,width):
            cross=[(-1,-.002),(-.98,.001),(-.79,.004),(.79,.004),(.98,.001),(1,-.002)]
            stations=[]
            for (x,z),(nx,nz) in zip(path,path[1:]):
                steps=max(1,ceil(hypot(nx-x,nz-z)/.0048))
                for i in range(steps):
                    t=i/steps;stations.append((x+(nx-x)*t,z+(nz-z)*t))
            path=[*stations,path[-1]]
            sections=[]
            for j,(x,z) in enumerate(path):
                a=path[max(0,j-1)];b=path[min(len(path)-1,j+1)]
                dx,dz=b[0]-a[0],b[1]-a[1];dist=hypot(dx,dz)
                row=[]
                for u,h in cross:
                    px=x-dz/dist*u*width;pz=z+dx/dist*u*width
                    row.append((px,face(px,pz,side)+side*h,pz))
                sections.append(row)
            ribbon=loft(name,sections)
            ribbon.data.materials[0]=piece.finish['panel']
        strap('inset leather cheek strap',[(-.193,.645),(-.162,.658),(-.133,.676),
              (-.105,.696),(-.078,.720),(-.052,.747),(-.029,.772),(-.007,.800),(.009,.816),(.026,.825)],.015)
        for tag,x,z,sx,sz,material in [
            ('brass orbit',-.137,.752,.021,.022,'metal'),
            ('inset enamel eye',-.138,.752,.0125,.013,'panel'),('bridle fastener',-.193,.645,.019,.019,'metal')]:
            above=.008 if tag=='inset enamel eye' else .0015
            piece.sphere(tag,(x,face(x,z,side)+side*above,z),(sx,.009,sz),material)
        for center in (-.063,0,.063):
            height=.316 if center==0 else .280
            piece.badge('arched stall panel',center,[(.154,.028),(height-.025,.028),(height-.011,.023),
                        (height-.003,.014),(height,.003)],lambda x,z:face(x,z,-1),'panel',side)
        # Carve a real oval recess in the muzzle; only its concave wall is enamelled.
        nostril_x,nostril_z=-.268,.607
        bpy.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=20,radius=1,
            location=(nostril_x,face(nostril_x,nostril_z,side)+side*.005,nostril_z))
        die=bpy.context.object
        die.scale=(.014,.024,.021);die.rotation_euler.y=-.43
        die.data.materials.append(piece.finish['panel'])
        for polygon in die.data.polygons: polygon.use_smooth=True
        mod=body.modifiers.new('Scoop the enamelled nostril','BOOLEAN')
        mod.operation='DIFFERENCE';mod.solver='EXACT';mod.material_mode='TRANSFER';mod.object=die
        bpy.context.view_layer.objects.active=body
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(die,do_unlink=True)
    return body



def bishop(piece):
    piece.base(.228)
    piece.enamel_tower("bishop skirt", .166, .091, .562)
    station_inlays(piece, .166, .091, .562, .438)
    piece.collar("lower brass neck band", .548, .113, .026)
    piece.lathe("continuous neck under the mitre",[(.557,.080),(.572,.079),(.583,.074),
               (.600,.076),(.614,.079),(.627,.075)],"metal")
    piece.collar("upper brass neck band", .602, .095, .021)
    mitre = piece.lathe("almond mitre", [(.613, .071), (.631, .088), (.661, .108), (.710, .130), (.759, .139),
                       (.806, .131), (.846, .117), (.884, .097), (.922, .074), (.962, .046),
                       (.998, .017), (1.004, .009)], "body", 80)
    slot = [(-.103, .687), (-.088, .676), (.092, .888), (.078, .899)]
    cut(mitre, slot, (-.19, .19), piece.finish["panel"])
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
    piece.lathe("spindle joining the signet to its skirt",[(.739,.084),(.756,.084),
               (.762,.079),(.775,.082),(.793,.089),(.798,.087)],"metal")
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
    piece.lathe("dished ink-enamel seal",[(.868,.101),(.877,.111),(.905,.125),
               (.913,.124),(.911,.116),(.901,.086),(.896,.052),(.893,.012)],"panel")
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

export_workshop(args.output)
