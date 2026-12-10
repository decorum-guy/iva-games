"""Small-scale solid modelling tools. Coordinates use Z up and one chess cell as a unit."""
import math
import bpy
from mathutils import Vector

TAU = math.tau
ROLES = ("body", "metal", "inset", "light", "dial")
KINDS = ("pawn", "knight", "bishop", "rook", "queen", "king")


def linear(v):
    v = int(v, 16) / 255
    return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4


def rgb(code):
    value = code.lstrip("#")
    return tuple(linear(value[i:i + 2]) for i in (0, 2, 4)) + (1,)


def palette(side, paints):
    materials = {}
    for role, (color, roughness, metallic) in zip(ROLES, paints):
        m = bpy.data.materials.new(side + "_" + role)
        m.diffuse_color = rgb(color)
        m.use_nodes = True
        shader = m.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = rgb(color)
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metallic
        materials[role] = m
    return materials


class Bench:
    def __init__(self, materials):
        self.materials = materials
        self.parts = []

    def finish(self, obj, role):
        obj.data.materials.append(self.materials[role])
        self.parts.append(obj)
        return obj

    def mesh(self, name, verts, faces, role="body", smooth=False):
        data = bpy.data.meshes.new(name)
        data.from_pydata(verts, [], faces)
        data.update()
        for polygon in data.polygons:
            polygon.use_smooth = smooth
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        return self.finish(obj, role)

    def bevel(self, obj, width, segments=3):
        if width:
            bpy.context.view_layer.objects.active = obj
            mod = obj.modifiers.new("Rounded machined edge", "BEVEL")
            mod.width = width
            mod.segments = segments
            mod.affect = "EDGES"
            mod.harden_normals = True
            bpy.ops.object.modifier_apply(modifier=mod.name)
            normals = obj.modifiers.new("Preserve broad faces", "WEIGHTED_NORMAL")
            normals.keep_sharp = True
            bpy.ops.object.modifier_apply(modifier=normals.name)
        return obj

    def turn(self, profile, role="body", sides=40, center=(0, 0), aspect=(1, 1),
             angle=0, smooth=True):
        """Surface of revolution from a sequence of (height, radius) sections."""
        verts, rings, faces = [], [], []
        for z, rad in profile:
            ring = []
            for i in range(sides if rad > 0 else 1):
                a = angle + TAU * i / sides
                ring.append(len(verts))
                verts.append((center[0]+aspect[0]*rad*math.cos(a), center[1]+aspect[1]*rad*math.sin(a), z))
            rings.append(ring)
        for low, high in zip(rings, rings[1:]):
            for i in range(sides):
                j=(i+1)%sides
                if len(low)==1: faces.append((low[0],high[j],high[i]))
                elif len(high)==1: faces.append((low[i],low[j],high[0]))
                else: faces.append((low[i],low[j],high[j],high[i]))
        if len(rings[0])>1: faces.append(tuple(reversed(rings[0])))
        if len(rings[-1])>1: faces.append(tuple(rings[-1]))
        obj = self.mesh("Turned section", verts, faces, role, smooth)
        if smooth:
            for polygon in obj.data.polygons:
                if abs(polygon.normal.z) > .995: polygon.use_smooth = False
        return obj

    def box(self, pos, size, role="body", bevel=.015, tilt=(0, 0, 0)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
        obj = bpy.context.object
        obj.dimensions = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        self.bevel(obj, bevel)
        obj.rotation_euler = tilt
        return self.finish(obj, role)

    def orb(self, pos, size, role="light", facets=28):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=facets, ring_count=max(8,facets//2), radius=1, location=pos)
        o = bpy.context.object
        o.scale = size
        for face in o.data.polygons: face.use_smooth = True
        return self.finish(o, role)

    def rod(self, start, end, r1, r2=None, role="metal", sides=16):
        a,b = Vector(start),Vector(end)
        bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r1, radius2=r1 if r2 is None else r2,
                                         depth=(b-a).length, location=(a+b)/2)
        o=bpy.context.object
        o.rotation_euler=(b-a).to_track_quat("Z","Y").to_euler()
        for face in o.data.polygons:
            face.use_smooth=len(face.vertices)<=4 and sides>9
        return self.finish(o, role)

    def tube(self, coords, radius, role="metal", closed=False):
        curve=bpy.data.curves.new("Bent tube","CURVE")
        curve.dimensions="3D"
        curve.resolution_u=1
        curve.bevel_depth=radius
        curve.bevel_resolution=3
        curve.use_fill_caps=True
        spline=curve.splines.new("POLY")
        spline.points.add(len(coords)-1)
        for point,co in zip(spline.points,coords): point.co=(*co,1)
        spline.use_cyclic_u=closed
        o=bpy.data.objects.new("Bent tube",curve)
        bpy.context.collection.objects.link(o)
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True); bpy.context.view_layer.objects.active=o
        bpy.ops.object.convert(target="MESH")
        return self.finish(o,role)

    def ring(self,pos,radius,thick,role="metal",normal=(0,0,1),aspect=(1,1)):
        direction=Vector(normal).normalized()
        q=direction.to_track_quat("Z","Y")
        coords=[Vector(pos)+q@Vector((radius*aspect[0]*math.cos(i*TAU/40),radius*aspect[1]*math.sin(i*TAU/40),0)) for i in range(40)]
        return self.tube(coords,thick,role,True)

    def profile(self,points,depth,role="body",y=0,bevel=.012):
        """An extruded relief cut from an X/Z drawing, optionally bevelled."""
        n=len(points)
        verts=[(x,y+offset,z) for offset in (-depth/2,depth/2) for x,z in points]
        faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
        for i in range(n):
            j=(i+1)%n;faces.append((i,n+i,n+j,j))
        obj=self.mesh("Cut profile",verts,faces,role)
        # Recalculate side winding for concave outlines drawn in either direction.
        import bmesh
        bm=bmesh.new();bm.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free()
        return self.bevel(obj,bevel)

    def shell(self,rings,role="body",closed=True,smooth=True):
        """Loft matched contours, then close the first and last section."""
        n=len(rings[0]);verts=[p for ring in rings for p in ring];faces=[]
        for k in range(len(rings)-1):
            for i in range(n if closed else n-1):
                j=(i+1)%n
                faces.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i))
        if closed:
            faces.extend([tuple(reversed(range(n))),tuple(range((len(rings)-1)*n,len(rings)*n))])
        return self.mesh("Sculpted surface",verts,faces,role,smooth)

    def join(self,name):
        bpy.ops.object.select_all(action="DESELECT")
        for o in self.parts:o.select_set(True)
        bpy.context.view_layer.objects.active=self.parts[0]
        bpy.ops.object.join()
        o=bpy.context.object
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        o.name=name
        o.data.name=name+" sculpture"
        self.parts=[]
        return o


def orbit(radius,z,count,phase=0):
    return [(radius*math.cos(phase+i*TAU/count),radius*math.sin(phase+i*TAU/count),z) for i in range(count)]


def circular_sections(spec,count=24):
    """Elliptical cross sections defined by (z, x, y, x-radius, y-radius)."""
    return [[(x+rx*math.cos(i*TAU/count),y+ry*math.sin(i*TAU/count),z) for i in range(count)] for z,x,y,rx,ry in spec]


def horse(b, sections, ear_base, material="body", mane="inset", eye="metal"):
    """Carved equine head. A projecting tapered muzzle and two separate ears read from above."""
    b.shell(circular_sections(sections),material)
    z,x,y=ear_base
    for side in (-1,1):
        cy=y+side*.075
        ears=[(z,x,cy,.063,.043),(z+.045,x+.006,cy+side*.012,.065,.044),
              (z+.135,x+.028,cy+side*.023,.025,.023),(z+.177,x+.039,cy+side*.030,.006,.006)]
        b.shell(circular_sections(ears,12),material)
        b.rod((x+.005,cy+side*.033,z+.045),(x+.035,cy+side*.036,z+.137),.026,.007,mane,8)
    for side in (-1,1):
        b.orb((x+.094,y+side*.123,z-.071),(.035,.014,.026),eye,16)


def sunburst(b,center,radius,role="metal",points=4,depth=.044):
    cx,cy,cz=center
    coords=[]
    for i in range(points*2):
        a=math.pi/2+math.pi*i/points
        r=radius if i%2==0 else radius*.26
        coords.append((cx+r*math.cos(a),cz+r*math.sin(a)))
    b.profile(coords,depth,role,y=cy,bevel=.005)
    b.orb(center,(radius*.17,depth*.72,radius*.17),role,16)
