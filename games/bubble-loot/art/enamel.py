"""Workshop for the submerged resort. Model in game coordinates (one metre, Y up).

Each moving part has a real hinge and a single mesh. Blender's active colour layer
holds the fired enamel, UV0 carries per-vertex roughness and metal fraction. A
negative roughness means crew livery. A negative metal fraction means light.
The stage shader uses the same convention for its scenery and the moving cast.
"""
from math import sin, cos, pi, tau, sqrt
import bpy
from mathutils import Vector as V, Euler
from mathutils.bvhtree import BVHTree

INK = ('132339', .59, .08)
MIDNIGHT = ('132f41', .42, .12)
RUBBER = ('244451', .72, 0)
PATINA = ('22686c', .45, .33)
GOLD = ('f5ac43', .29, .71)
BRASS = ('b96622', .37, .64)
LIGHT = ('ffdf8a', .25, .48)
PORCELAIN = ('fff3d4', .28, .04)
PEARL = ('fff9e8', .23, .0)
BONE = ('e3c697', .45, .08)
GLASS = ('17364a', .14, .21)
BLACK = ('0b1423', .37, .0)
HOT = ('fff1b1', .25, -.87)
WHITE = ('fffef5', .23, -.58)
LIVERY = ('ffb527', -.4, .11)
PIPING = ('ffdd86', -.28, .39)
LOBSTER = ('ea3e26', .3, .11)
ROUGE = ('a32736', .36, .12)
MELON = ('ff9063', .44, .03)
PUNCH = ('ff6685', .34, .05)
PUPIL = ('080e23', .31, .07)
TURQUOISE = ('50e9d8', .28, .18)
LIGHTBLUE = ('abfffc', .17, -.41)
MAHOGANY = ('542432', .44, .0)

def coord(p):
    return p[0], -p[2], p[1]

def color(ink):
    if isinstance(ink, str):
        ink = (ink, .54, 0)
    h, rough, metallic = ink
    return (*[int(h[i:i+2],16)/255 for i in [0,2,4]], 1), (rough, 1-metallic)

def pts(p, r, rot, data):
    mat = Euler(rot).to_matrix() if rot else None
    centre = V(p)
    for u,v,w in data:
        q = V((u*r[0],v*r[1],w*r[2]))
        yield (mat @ q if mat else q) + centre

def softpath(points, steps):
    """Catmull-Rom interpolation through controls, endpoints included."""
    p = [V(a) for a in points]
    if steps < 2:
        return p
    path = []
    for i in range(len(p)-1):
        a,b,c,d = p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
        for j in range(steps):
            t = j / steps
            path.append(.5*(2*b + (-a+c)*t + (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t))
    path.append(p[-1])
    return path

def rect(x,z,r,n=4):
    """Rounded XZ contour, starting on the positive X axis at the near corner."""
    a,b=x*.5,z*.5
    k=max(.00001,min(r,a-.00001,b-.00001))
    return [(u*(a-k)+k*cos((i+j/n)*pi/2), v*(b-k)+k*sin((i+j/n)*pi/2))
            for i,(u,v) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)])
            for j in range(n+1)]

class Piece:
    def __init__(self, name, parent=None, hinge=(0,0,0)):
        self.name=name
        self.parent=parent
        self.hinge=V(hinge)
        self.verts=[]
        self.faces=[]
        self.tints=[]
        self.uv=[]
        self.flat=[]
        self.obj=None

    def add(self, ink, vertices, faces, smooth=True):
        base=len(self.verts)
        cl,uv=color(ink)
        for v in vertices:
            self.verts.append(coord(v))
            self.tints.append(cl)
            self.uv.append(uv)
        for face in faces:
            if not smooth:
                self.flat.append(len(self.faces))
            self.faces.append(tuple(base+i for i in face))

    def band(self, ink, loops, caps=False, closed=False, smooth=True):
        n = len(loops[0])
        m = len(loops)
        faces=[]
        for i in range(m if closed else m-1):
            a=i*n
            b=((i+1)%m)*n
            for j in range(n):
                k=(j+1)%n
                faces.append((a+j,b+j,b+k,a+k))
        self.add(ink,(v for row in loops for v in row),faces,smooth)
        if caps:
            for i,flip in [(0,False),(-1,True)]:
                # The cap duplicate keeps the broad face from bending into a rim.
                self.add(ink,loops[i],[tuple(reversed(range(n))) if flip else tuple(range(n))],False)

    def lathe(self,ink,p,profile,n=16,s=(1,1,1),rot=None,caps=True):
        self.band(ink,[list(pts(p,s,rot,((r*cos(tau*i/n),y,r*sin(tau*i/n)) for i in range(n))))
                  for y,r in profile], caps)

    def ball(self,ink,p,r,n=14,m=None,rot=None):
        if isinstance(r,(float,int)):
            r=(r,r,r)
        m=m or max(5,round(n*.61))
        # Share both poles to avoid the pinholes that show up on the glass.
        rings=[(cos(pi*j/m-pi/2),sin(pi*j/m-pi/2)) for j in range(1,m)]
        vs=[(0,-1,0)]+[(rad*cos(tau*i/n),y,rad*sin(tau*i/n)) for rad,y in rings for i in range(n)]+[(0,1,0)]
        faces=[]
        end=len(vs)-1
        for i in range(n):
            j=(i+1)%n
            faces += [(0,1+i,1+j),(end,end-n+j,end-n+i)]
            for k in range(m-2):
                start=1+n*k
                faces.append((start+i,start+i+n,start+j+n,start+j))
        self.add(ink,pts(p,r,rot,vs),faces)

    def tube(self,ink,points,r,n=8,ease=1,closed=False):
        path=softpath(points,ease)
        if isinstance(r,(int,float)):
            widths=[r]*len(path)
        else:
            widths=[.00001+max(.00001,v.x) for v in softpath([(a,0,0) for a in r],ease)]
        loops=[]
        u=None
        for i,p in enumerate(path):
            q=path[(i+1)%len(path)] if closed or i<len(path)-1 else p
            b=path[i-1] if closed or i>0 else p
            tangent=(q-b).normalized()
            if u is None or abs(tangent.dot(u))>.985:
                u=V((0,0,1)) if abs(tangent.z)<.83 else V((0,1,0))
            u=(u-tangent*tangent.dot(u)).normalized()
            v=u.cross(tangent)
            loops.append([p+widths[i]*(u*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)])
        self.band(ink,loops,not closed,closed)

    def hoop(self,ink,p,rx,ry,r,n=24,rot=None,k=7):
        path=pts(p,(rx,ry,1),rot,[(cos(tau*i/n),sin(tau*i/n),0) for i in range(n)])
        self.tube(ink,list(path),r,k,closed=True)

    def slab(self,ink,p,shape,h,bevel,rot=None):
        bx=max(max(x for x,z in shape)-min(x for x,z in shape),.001)*.5
        bz=max(max(z for x,z in shape)-min(z for x,z in shape),.001)*.5
        b=max(0,min(h*.46,bevel,bx*.85,bz*.85))
        rings=[(-h*.5,b),(-h*.5+.32*b,.28*b),(-h*.5+b,0),
               (h*.5-b,0),(h*.5-.32*b,.28*b),(h*.5,b)] if b>.0001 else [(-h*.5,0),(h*.5,0)]
        self.band(ink,[list(pts(p,(1,1,1),rot,((x*(1-k/bx),y,z*(1-k/bz)) for x,z in shape))) for y,k in rings],True)

    def box(self,ink,p,size,r=.012,rot=None,n=2):
        if r<=.0001:
            x,y,z=(a*.5 for a in size)
            self.add(ink,pts(p,(x,y,z),rot,[(a,b,c) for b in (-1,1) for a,c in [(1,1),(-1,1),(-1,-1),(1,-1)]]),
                     [(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],False)
        else:
            self.slab(ink,p,rect(size[0],size[2],r,n),size[1],r*.72,rot)
    def bead(self,ink,p,d=.012):
        self.ball(ink,p,d,7,4)

    def build(self,collection):
        if self.verts:
            mesh=bpy.data.meshes.new(self.name+'Mesh')
            mesh.from_pydata(self.verts,[],self.faces)
            mesh.polygons.foreach_set('use_smooth',[True]*len(self.faces))
            for i in self.flat:
                mesh.polygons[i].use_smooth=False
            attr=mesh.color_attributes.new(name='Glaze',type='BYTE_COLOR',domain='POINT')
            attr.data.foreach_set('color_srgb',[c for rgba in self.tints for c in rgba])
            mesh.color_attributes.active_color_index=0
            uv=mesh.uv_layers.new(name='Finish')
            uv.data.foreach_set('uv',[x for f in self.faces for v in f for x in self.uv[v]])
            mesh.update()
        else:
            mesh=None
        self.obj=bpy.data.objects.new(self.name,mesh)
        collection.objects.link(self.obj)
        if self.parent is not None:
            self.obj.parent=self.parent.obj
        if not mesh:
            self.obj.empty_display_type='SPHERE'
            self.obj.empty_display_size=.055
        self.obj.location=coord(self.hinge)
        return self.obj

class Cast:
    def __init__(self):
        self.parts=[]
        self.names=set()

    def make(self,name, parent=None, p=(0,0,0)):
        assert name not in self.names, name
        self.names.add(name)
        part=Piece(name,parent,p)
        self.parts.append(part)
        return part

    def occlusion(self):
        # Cosine-weighted hemisphere, golden angle sequence. Bake local cavities
        # and a softer contact term from other hinged parts at the bind pose.
        # No light or shadow is painted onto a moving part from the set.
        directions=[]
        for i in range(24):
            radius=sqrt((i+.5)/24)
            a=i*2.39996323
            directions.append(V((cos(a)*radius,sin(a)*radius,sqrt(1-radius*radius))))
        groups={}
        for p in self.parts:
            p.offset=V(coord(p.hinge))+(p.parent.offset if p.parent else V((0,0,0)))
            p.anchor=p.parent.anchor if p.parent else p.name
            if p.verts:
                groups.setdefault(p.anchor,[]).append(p)
        for group in groups.values():
            verts=[]
            polys=[]
            for p in group:
                off=len(verts)
                verts.extend(p.offset+V(q) for q in p.verts)
                p.base=len(polys)
                polys.extend(tuple(v+off for v in f) for f in p.faces)
            tree=BVHTree.FromPolygons(verts,polys)
            for p in group:
                mesh=p.obj.data
                attr=mesh.color_attributes['Glaze']
                tint=[]
                dist=.145 if p.anchor=='Grand' else .089
                for i,v in enumerate(mesh.vertices):
                    n=v.normal.copy()
                    start=v.co+p.offset+.0017*n
                    spin=n.to_track_quat('Z','Y')
                    amount=0
                    for d in directions:
                        _,_,hit,depth=tree.ray_cast(start,spin@d,dist)
                        if depth is not None:
                            strength=1 if p.base<=hit<p.base+len(p.faces) else .52
                            amount+=strength*(1-depth/dist)
                    k=max(.52,1-.023*amount)
                    color=p.tints[i]
                    tint.extend((color[0]*k,color[1]*k,color[2]*(k*.85+.15),1))
                attr.data.foreach_set('color_srgb',tint)
                mesh.update()

    def save(self,stage,src,layout,save_blend):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene=bpy.context.scene
        scene.name=stage
        collection=bpy.data.collections.new(stage)
        scene.collection.children.link(collection)
        for part in self.parts:
            obj=part.build(collection)
            if part.name in layout:
                obj.location=coord(layout[part.name])
        self.occlusion()
        # Colour display in the editable source and working metres.
        scene.unit_settings.system='METRIC'
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type=='VIEW_3D':
                    area.spaces.active.shading.color_type='VERTEX'
                    area.spaces.active.overlay.show_floor=False
                    area.spaces.active.region_3d.view_distance=6.7
                    area.spaces.active.region_3d.view_rotation=Euler((1.37,0,.13)).to_quaternion()
        if save_blend:
            bpy.ops.wm.save_as_mainfile(filepath=str(src.parent/'art'/(stage+'.blend')),compress=True)
        for part in self.parts:
            if part.name in layout:
                part.obj.location=(0,0,0)
        print(f'{stage} · {len(self.parts)} hinges · {sum(len(p.verts) for p in self.parts)} vertices')
        bpy.ops.export_scene.gltf(
            filepath=str(src/(stage+'.glb')),export_format='GLB',export_materials='NONE',
            export_animations=False,export_lights=False,export_cameras=False,export_yup=True,
            export_texcoords=True,export_normals=True,export_vertex_color='ACTIVE',
            export_active_vertex_color_when_no_material=True,export_apply=True)
