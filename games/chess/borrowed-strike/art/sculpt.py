"""Machinist's chess set. Profile stations are measured on the saved 2172px ImageGen plate."""
import argparse, math, struct, sys, tempfile, zlib
from pathlib import Path
import bpy, bmesh
import numpy as np
from mathutils import Vector
ART=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(ART.parents[3]/'packages/chess-table/art'))
from atelier import ball,clay,mesh,skin,stem,smooth_points,share_army_geometry
K=.00210
BASE=635
CENTERS=(181,514,850,1197,1557,1947)
ROLES=('pawn','knight','bishop','rook','queen','king')
C,S,TAU=math.cos,math.sin,math.tau

def finish_texture(mat,hex_colour,ivory):
    """Paint a restrained satin finish. Motifs are broad and smoothly filtered."""
    if mat.node_tree.nodes.get('Mineral finish'):
        return
    size=512
    v,u=np.mgrid[0:size,0:size]/size
    a=TAU*u;b=TAU*v
    wave=(np.cos(a+1.6*np.sin(b))+.47*np.sin(3*b+2*np.sin(a))+.32*np.cos(4*a-3*b))/1.79
    # Warped, tileable Voronoi boundaries give the ivory a faint mineral vein.
    x=(u+.016*np.sin(3*b+np.cos(a))+.008*np.sin(7*a-4*b))%1
    y=(v+.021*np.sin(2*a+.7*np.sin(b))+.006*np.sin(5*b-2*a))%1
    d1=np.ones_like(u);d2=np.ones_like(u)
    rng=np.random.default_rng(42)
    for iy in range(4):
        for ix in range(4):
            cx=(ix+.18+.64*rng.random())/4;cy=(iy+.18+.64*rng.random())/4
            dx=np.abs(x-cx);dy=np.abs(y-cy)
            distance=np.hypot(np.minimum(dx,1-dx),np.minimum(dy,1-dy))
            d2=np.minimum(d2,np.maximum(d1,distance));d1=np.minimum(d1,distance)
    vein=np.exp(-((d2-d1)/.0038)**2)*(.55+.35*np.sin(2*a+3*b))
    modulation=(1+.021*wave-.067*vein) if ivory else (1+.036*wave+.013*np.cos(3*b+np.sin(2*a)))
    base=np.array([int(hex_colour[i:i+2],16) for i in (0,2,4)])
    rgb=np.round(np.clip(modulation[:,:,None]*base,0,255)).astype(np.uint8)
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data)&0xffffffff)
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,2,0,0,0))
    png+=chunk(b'IDAT',zlib.compress(b''.join(b'\0'+row.tobytes() for row in rgb),9))+chunk(b'IEND',b'')
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/(mat.name+' finish.png');path.write_bytes(png)
        image=bpy.data.images.load(str(path));image.pack()
    tree=mat.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.name='Mineral finish'
    tree.links.new(tex.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])

def finish_uv(obj):
    uv=obj.data.uv_layers.new(name='Surface scale')
    for face in obj.data.polygons:
        # Box mapping keeps the finish at a fixed size on sloping shoulders,
        # the steel horse's side and the horizontal sole.
        normal=face.normal
        axis=max(range(3),key=lambda j:abs(normal[j]))
        for li in face.loop_indices:
            pos=obj.data.vertices[obj.data.loops[li].vertex_index].co
            uv.data[li].uv=((pos.y,pos.z) if axis==0 else (pos.x,pos.z) if axis==1 else (pos.x,pos.y))

def contact_shading(obj):
    """Sample short hemisphere rays on the exported mesh to shade deep contacts."""
    from mathutils.bvhtree import BVHTree
    data=obj.data
    surface=BVHTree.FromObject(obj,bpy.context.evaluated_depsgraph_get())
    paint=data.color_attributes.new(name='Local contact',type='BYTE_COLOR',domain='POINT')
    data.color_attributes.active_color=paint
    golden=math.pi*(3-math.sqrt(5))
    samples=[]
    for i in range(20):
        cosine=math.sqrt((i+.5)/20)
        sine=math.sqrt(1-cosine*cosine)
        samples.append((sine*C(i*golden),sine*S(i*golden),cosine))
    for v in data.vertices:
        normal=v.normal.normalized()
        tangent=normal.cross(Vector((0,0,1) if abs(normal.z)<.8 else (1,0,0))).normalized()
        bitangent=normal.cross(tangent)
        origin=v.co+.0032*normal
        blocked=0
        for x,y,z in samples:
            _,_,_,distance=surface.ray_cast(origin,x*tangent+y*bitangent+z*normal,.15)
            if distance is not None:blocked+=max(0,1-distance/.15)
        value=max(.46,1-.75*blocked/len(samples))
        paint.data[v.index].color=(value,value,value,1)

def palette(white):
    def make(name,h,r,m,c=.19):
        return bpy.data.materials.get(name) or clay(name,h,r,m,c)
    clear=make('Curved protective crown glass','87b4be',.085,.06,.65)
    surface=clear.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Alpha'].default_value=.085
    clear.diffuse_color=(.24,.45,.51,.085)
    # A physically separate transparent cover leaves the iris and its screws
    # visible on mobile WebGL without a separate transmission render pass.
    mats=dict(body=make('Brushed ivory enamel' if white else 'Polished blue-black enamel',
                          'dfcfaf' if white else '29313f',.255 if white else .22,.28 if white else .54,.32),
        shade=make('Brushed ivory in recess' if white else 'Blued steel in shadow','ae9d83' if white else '16202d',.29,.53,.27),
        facet=make('Milled ivory facet' if white else 'Milled midnight facet','ecddc6' if white else '3b4758',.22,.55,.31),
        dark=make('Blackened steel','22272a',.26,.68), copper=make('Turned satin copper','bb7951',.255,.73),
        edge=make('Freshly milled copper','e0aa81',.215,.76), glass=clear,
        deep=make('Deep optical backing','0f2026',.15,.51),
        iris=make('Blued iris leaf','437581',.19,.57), iris_light=make('Polished edge of iris','a0cfd2',.20,.56),
        green=make('Antireflection coating','234750',.16,.54), line=make('Steel graduations','4d4743',.29,.57))

    finishes=('dfcfaf','ae9d83','ecddc6') if white else ('29313f','16202d','3b4758')
    for key,hue in zip(('body','shade','facet'),finishes):
        finish_texture(mats[key],hue,white)
    return mats

class Bench:
    def __init__(self,c,p):
        self.c=c;self.p=p
    def point(self,x,y,z):
        return ((x-self.c)*K,y*K,(BASE-z)*K)
    def turn(self,name,profile,material,n=64,center=None):
        x=self.c if center is None else center
        rings=[[self.point(x+r*C(i*TAU/n),r*S(i*TAU/n),z) for i in range(n)] for z,r in profile]
        return skin(name,rings,self.p[material])
    def oval(self,name,x,y,z,rx,ry,rz,material):
        return ball(name,self.point(x,y,z),(rx*K,ry*K,rz*K),self.p[material],n=32,bands=16)
    def axle(self,name,start,end,profile,material,n=40):
        v,w=Vector(self.point(*start)),Vector(self.point(*end));axis=w-v
        normal=axis.normalized();guide=Vector((0,0,1)) if abs(normal.z)<.87 else Vector((0,1,0))
        side=normal.cross(guide).normalized();up=normal.cross(side).normalized()
        rings=[[v+t*axis+r*K*(side*C(i*TAU/n)+up*S(i*TAU/n)) for i in range(n)] for t,r in profile]
        return skin(name,rings,self.p[material])
    def rod(self,name,start,end,r,material):
        return self.axle(name,start,end,[(0,r*.91),(.025,r),(.97,r),(1,r*.91)],material)
    def line(self,name,points,material,r):
        return stem(name,[(*self.point(x,y,z),K*(radius[0] if radius else r)) for x,y,z,*radius in points],
                    self.p[material],samples=3,sides=8)
    def plate(self,name,outline,depth,material,bevel=2,side=0,rounded=False):
        if rounded:outline=[tuple(q) for q in smooth_points(outline+[outline[0]],3)[:-1]]
        n=len(outline)
        v=[self.point(x,y,z) for y in (side-depth/2,side+depth/2) for x,z in outline]
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        obj=mesh(name,v,faces,self.p[material],False)
        if bevel:
            m=obj.modifiers.new('Machined edge roll','BEVEL');m.width=K*bevel;m.segments=3;m.harden_normals=True
            w=obj.modifiers.new('Flat field normals','WEIGHTED_NORMAL');w.keep_sharp=True
        return obj
    def hoop(self,name,center,r,frame,profile,material,n=72):
        # Non-capped toroidal profile. The entire centre is open at every angle.
        hub=Vector(self.point(*center));u,v=map(Vector,frame);u.normalize();v.normalize()
        normal=u.cross(v).normalized();q=len(profile)
        verts=[hub+K*((r+dr)*(u*C(i*TAU/n)+v*S(i*TAU/n))+normal*d) for dr,d in profile for i in range(n)]
        ring=mesh(name,verts,[(j*n+i,j*n+(i+1)%n,((j+1)%q)*n+(i+1)%n,((j+1)%q)*n+i)
                   for j in range(q) for i in range(n)],self.p[material],True)
        # Each radial contour is a different machined face, while tangential
        # normals run continuously around the circle.
        for edge in ring.data.edges:
            ia,ib=edge.vertices
            if ia//n == ib//n:edge.use_edge_sharp=True
        return ring

    def forging(self,name,stations,material,bevel=.72):
        """Profiled forging with eight ground faces; each section follows its tangent."""
        points=smooth_points(stations,4)
        section=((-bevel,-.88),(0,-1.18),(bevel,-.87),(1,-.60),(1,.60),(bevel,.88),(0,1.18),(-bevel,.87),(-1,.60),(-1,-.60))
        rings=[]
        for i,(x,y,z,half_width,half_depth) in enumerate(points):
            before=points[max(0,i-1)];after=points[min(len(points)-1,i+1)]
            dx=after[0]-before[0];dz=after[2]-before[2];length=max(.001,math.hypot(dx,dz))
            rings.append([self.point(x+dz/length*w*half_width,y+h*half_depth,z-dx/length*w*half_width) for w,h in section])
        o=skin(name,rings,self.p[material],False)
        o.data.materials.append(self.p['facet'] if material=='body' else self.p[material])
        for i,polygon in enumerate(o.data.polygons[1:-1]):
            polygon.material_index=1 if i%len(section) in (2,7) else 0
        return o

    def foot(self,r):
        self.turn('Continuous copper underside',[(635,r*.98),(634,r),(627,r),(626,r*.97)],'copper')
        self.turn('Bevelled bed of the instrument',[(627,r*.98),(622,r),(615,r*.991),(612,r*.95),
              (608,r*.933),(585,r*.909),(578,r*.875),(576,r*.79)],'body')
        self.turn('Copper on the reference shoulder',[(577,r*.79),(574,r*.795),(570,r*.78),(568,r*.78)],'copper')
        self.turn('Machined top seat',[(568,r*.78),(563,r*.796),(557,r*.78),(553,r*.73)],'body')
    def pivot(self,x,z,r,depth=64):
        self.axle('Bronze bearing through the frame',(x,-depth/2,z),(x,depth/2,z),
             [(0,r*.84),(.035,r),(.10,r),(.13,r*.83),(.87,r*.83),(.90,r),(1,r*.9)],'copper')
        for side in (-1,1):
            y=side*depth/2
            self.axle('Black oiled groove around the screw',(x,y,z),(x,y+side*2.1,z),[(0,r*.79),(.47,r*.81),(1,r*.78)],'dark')
            self.axle('Recessed retainer',(x,y+side*1.6,z),(x,y+side*3.0,z),[(0,r*.65),(.3,r*.71),(.81,r*.69),(1,r*.62)],'edge')
            self.line('Cut screwdriver slot',[(x-r*.30,y+side*3.1,z+r*.17),(x+r*.30,y+side*3.1,z-r*.17)],'line',.94)

def pawn(b):
    b.foot(128)
    half=[(181,326),(151,327),(145,343),(135,355),(119,370),(104,381),
          (93,394),(87,406),(85,428),(83,479),(78,506),(69,521),(68,547),(74,562),
          (116,565),(121,548),(120,532),(119,490),(119,430),(123,414),(132,398),(147,385),(164,377),(181,374)]
    for sign in (-1,1):
        outline=[(181+sign*(x-181),z) for x,z in half]
        b.plate('Arched pedestal of the plumb bob',outline,57,'body',5)
        b.pivot(181+sign*99,535,10,67)
    for sign in (-1,1):
        # Both polished shoulders have real rounded sections; the inside remains
        # broad enough for the plumb weight to swing past the pendulum pin.
        b.forging('Ground facets on the arch',[(181+sign*x,0,z,w,d) for x,z,w,d in
                  ((34,343,15,28),(51,361,18,30),(72,381,18,32),(82,414,17,31),
                   (84,477,17,31),(91,515,21,32),(94,545,21,29))],'body')
    b.turn('Copper chuck under the pin',[(374,14),(376,14),(379,9),(387,7),(389,4)],'edge')
    b.turn('Raised stationary seat between arch toes',[(570,85),(569,85),(559,83),(556,79)],'body')
    b.turn('Bright shoulder below arch heels',[(580,103),(578,104),(567,103),(564,100)],'copper')
    b.turn('Threaded cap',[(339,37),(335,42),(328,42),(326,48),(317,49),(314,45)],'copper')
    b.turn('Domed satin cap',[(315,43),(307,40),(299,34),(291,24),(286,15),(283,3)],'body')
    b.rod('Upper plumb screw',(181,0,374),(181,0,404),3.7,'copper')
    b.axle('Horizontal pivot',(141,0,410),(221,0,410),[(0,7),(.07,10),(.13,9),(.16,4.2),(.84,4.2),(.87,8),(.94,9),(1,7)],'copper')
    b.oval('Swivel',(181),0,410,9.5,9.5,9.5,'edge')
    b.turn('Suspension hook',[(418,3),(424,3),(426,6),(432,6),(437,3),(445,10),(450,16),(456,24),(461,24)],'copper')
    b.turn('Solid conical weight',[(459,26),(464,27),(480,22),(501,14),(523,4),(527,1)],'body',n=48)
    b.turn('Weight balance seam',[(456,25),(458,28),(462,27),(464,25)],'edge')

def knight(b):
    b.foot(133)
    # Dramatic concave throat at the back of the muzzle and under the cantilever.
    # The upper and lower bodies are separated by an opening around the conrod.
    neck=[(449,402),(472,373),(486,342),(489,315),(477,300),(492,271),(527,246),
          (552,249),(575,272),(590,313),(588,349),(567,371),(539,401),(501,412)]
    b.plate('Neck casting and open throat',neck,62,'body',5,rounded=True)
    # Eight changing transverse sections cut a convex brow, chamfron, jaw
    # and muzzle in the round. Flat cheeks catch different highlights as the
    # board turns. The 2D reference contour remains visible in elevation.
    head=[(526,252,31,37),(516,246,41,46),(499,247,44,47),(479,253,43,47),
          (457,264,38,43),(435,279,33,38),(414,299,28,34),(396,318,24,29),
          (384,332,20,22),(381,342,17,14),(386,348,14,9)]
    rings=[]
    for x,z,d,h in head:
        # forward tilted upper facets end in a squared mouth
        rings.append([b.point(x+offset,y*d,z+height*h) for offset,y,height in
            ((-6,-.52,-1),(-2,.52,-1),(2,1,-.60),(5,1,.34),(7,.48,1),(3,-.48,1),(-1,-1,.46),(-4,-1,-.54))])
    skin('Eight-facet nasal bridge and jaw',rings,b.p['body'],False)
    for f in (-1,1):
        for name,points in [
            ('Milled forehead shield',[(396,303,23),(440,246,32),(481,218,30),(507,229,32),(482,252,44),(442,274,36)]),
            ('Raised cheek plate',[(428,293,33),(463,267,43),(495,270,42),(484,296,40),(462,309,30),(429,328,24)]),
            ('Bevel on the nose',[(381,328,19),(398,311,23),(419,304,29),(416,320,29),(396,345,21),(385,349,17)])]:
            verts=[b.point(x,f*(y+1),z) for x,z,y in points]
            # Make each armour plate convex rather than printing a flat decal.
            center=sum((Vector(v) for v in verts),Vector())/len(verts)
            center.y+=f*5*K;n=len(verts)
            mesh(name,verts+[center],[(i,(i+1)%n,n) for i in range(n)],b.p['body'],False)
    # The temple sits over a separate bearing cup, as on a horse bridle.
    # It projects beyond both side shells and its seam follows the cheekbone.
    for sign in (-1,1):
        b.forging('Chamfron from brow to nose',[(x,sign*d,z,w,4) for x,z,d,w in
                  ((488,219,36,6),(469,233,42,10),(449,252,42,9),(426,279,35,7),(404,309,29,5))],'facet')
        b.forging('Bevelled articulated cheek',[(x,sign*d,z,w,h) for x,z,d,w,h in
                  ((510,259,35,7,5),(500,277,43,12,7),(485,290,43,12,7),(466,297,39,9,5),(443,309,34,4,3))],'body')
        b.line('Cheek reveals the dark seam behind its lower lip',
               [(444,sign*36,314),(466,sign*43,304),(485,sign*47,296),(500,sign*45,279)],'dark',1.8)

    for side in (-1,1):
        b.axle('Flanged gemstone socket',(461,side*40,265),(461,side*48,265),
               [(0,13),(.23,15),(.47,15),(1,12)],'copper')
        b.oval('Optical eye',460,side*48,265,10,5.5,10,'deep')
        b.oval('Pupil reflection',457,side*54,262,2.1,1.0,2.4,'iris_light')
        b.oval('Milled nostril',393,side*23.5,335,5,3.8,8,'dark')
        b.plate('Lower lip of the muzzle',[(382,342),(392,348),(414,332),(428,320),(433,322),
            (425,335),(410,352),(399,359),(388,359),(382,354)],16,'body',2.2,side*14)
        b.line('Split muzzle',[(387,side*22.2,351),(394,side*22.6,353),(408,side*22.6,347),(420,side*21.6,335)],'dark',1.25)
        dx=0 if side==-1 else 28
        rings=[]
        for x,z,rx,ry in ((456,223,13,9),(451,211,12,10),(442,195,9,8),(431,180,6,6),(421,170,1.2,1.1)):
            rings.append([b.point(x+dx+rx*C(a*TAU/14),side*22+ry*S(a*TAU/14),z-(5 if dx else 0)) for a in range(14)])
        skin('Forged ear with cupped taper',rings,b.p['body'])
        b.plate('Recess in ear',[(430+dx,184),(448+dx,198),(459+dx,218),(451+dx,212)],2.5,'dark',.7,side*30)
    # Each leaf of the mane has a different sweep; the lower scales flange at their ends.
    mane_shapes=[
        [(485,200),(503,191),(528,185),(550,185),(563,191),(544,196),(526,206),(513,213)],
        [(500,214),(518,202),(546,201),(571,207),(591,219),(600,227),(577,223),(551,224),(531,232)],
        [(522,233),(541,219),(565,219),(589,232),(611,252),(623,270),(594,258),(571,253),(553,255)],
        [(540,257),(562,246),(583,249),(613,271),(634,302),(644,323),(613,306),(590,297),(566,298)],
        [(550,291),(576,281),(602,295),(624,317),(642,351),(648,368),(616,349),(589,335),(566,336)],
        [(557,329),(579,320),(606,337),(628,372),(640,400),(616,387),(588,372),(570,370)],
        [(560,365),(580,360),(603,378),(616,403),(627,437),(603,422),(578,409),(566,411)]]
    for i,outline in enumerate(mane_shapes):
        b.plate('Overlapping curved armoured mane',outline,48-i*1.6,'body',3)
        for f in (-1,1):
            # The chamfer follows the top rake of each plate, leaving a broad
            # blue plane and a narrow highlight, as on stamped metal.
            top=outline[1:5]
            b.line('Rounded edge to the mane plate',[(x,f*(24-i*.8),z,1.3) for x,z in top],'shade',1.3)
    for f in (-1,1):
        for name,outline,bulge in [
            ('Main curved cheek of the neck',[(499,394),(511,361),(524,333),(532,306),(534,276),
               (546,268),(568,280),(584,312),(589,339),(580,369),(562,399),(540,409)],12),
            ('Raised median ridge of neck',[(454,401),(467,386),(480,372),(492,350),(503,327),
               (510,307),(517,309),(516,335),(508,357),(496,376),(477,398)],5)]:
            verts=[b.point(x,f*31,z) for x,z in outline];center=sum((Vector(v) for v in verts),Vector())/len(verts)
            center.y+=f*bulge*K;n=len(verts)
            mesh(name,verts+[center],[(i,(i+1)%n,n) for i in range(n)],b.p['body'],False)
    # Bottom fork is a pair of concave piers, leaving a true through opening at the foot.
    b.forging('Convex neck between layered cheek and backbone',
              [(540,0,254,13,28),(556,0,278,22,32),(565,0,302,24,34),
               (562,0,328,24,36),(549,0,353,28,38),(527,0,384,32,39),(507,0,403,28,37)],'body')
    for f in (-1,1):
        b.forging('Raised lateral crest running down the neck',
                  [(545,f*27,273,3,3),(555,f*32,292,5,4),(556,f*36,323,6,5),
                   (541,f*36,350,7,5),(523,f*37,374,6,5),(502,f*35,395,4,3)],'facet')
        b.forging('Broad rear cheek of the cantilever',[(583,f*29,351,7,5),(584,f*28,379,11,7),
                  (580,f*29,414,13,7),(566,f*28,444,10,7),(542,f*28,463,8,7)],'body')
    b.forging('Stepped undercut between the two exposed hinges',
              [(444,0,482,15,37),(455,0,462,19,37),(470,0,443,18,35),(488,0,421,14,34)],'body')
    b.plate('Rear fork',[(442,542),(461,493),(468,477),(482,470),(547,469),(580,443),
           (590,436),(580,489),(580,521),(599,547),(566,547),(552,518),(538,506),
           (507,501),(481,505),(463,516),(453,543)],70,'body',4)
    b.plate('Projecting front plate',[(407,486),(411,466),(426,439),(451,410),(481,412),
           (479,428),(464,448),(458,467),(465,483)],72,'body',4)
    # A continuous chassis joins the pegs under both outer cheeks. Daylight
    # remains between the conrod and the chassis, and below its cantilever.
    b.plate('Main casting joining neck to the rear fork',[(533,248),(558,263),(580,292),(598,335),
        (600,374),(593,412),(580,449),(547,476),(516,477),(526,460),(541,435),
        (561,405),(573,371),(573,333),(562,297),(542,277)],56,'shade',5,rounded=True)
    b.plate('Inner shoulder under the forward plate',[(466,400),(493,399),(528,411),(520,427),
        (497,444),(481,463),(472,480),(455,488),(439,482),(448,451)],54,'shade',4,rounded=True)
    b.turn('Flanged mount underneath the mechanical horse',[(555,102),(552,106),(547,105),(541,99)],'body')
    b.turn('Piston at the foot',[(548,22),(543,20),(540,12),(511,11),(504,17),(498,17)],'copper')
    for f in (-1,1):
        b.axle('Polished connecting rod with separate big and little ends',
               (512,f*48,462),(572,f*48,331),[(0,10),(.045,11),(.10,6.6),(.18,6),(.82,6),(.91,6.6),(.96,10),(1,10)],'copper')
        b.rod('Machined highlight on the piston shaft',(520,f*52,445),(565,f*52,349),1.25,'edge')
        b.forging('Load bearing rocker from the poll to the rear pin',
                  [(524,f*28,257,9,4),(545,f*30,280,8,7),(565,f*35,311,7,6),(573,f*39,330,10,5)],'body')
        b.forging('Brake shoe under the forward hinge',
                  [(453,f*29,477,6,6),(479,f*36,477,10,7),(507,f*39,465,9,5),(518,f*33,448,5,4)],'shade')
        b.rod('Lower link',(485,f*37,422),(587,f*37,422),4,'copper')
        b.forging('Copper cheek stay from poll bushing to jaw',
                  [(524,f*49,256,4.4,2.3),(521,f*49,273,5,2.5),(516,f*48,292,5.3,2.6),(510,f*43,304,4,2.5),(497,f*40,308,2,2)],'copper')
        b.forging('Heavy stepped shoe bearing the lower hinge',
                  [(429,f*30,480,9,7),(438,f*33,461,15,8),(451,f*34,437,17,8),(471,f*34,417,12,8),(486,f*34,412,5,4)],'body')
        b.forging('Convex web embracing the lower rocker',
                  [(460,f*27,533,6,6),(466,f*30,507,9,7),(484,f*33,492,9,7),
                   (508,f*34,485,13,7),(535,f*32,476,10,7),(565,f*31,462,8,7)],'body')
    for x,z,r in ((524,257,14),(573,330,14),(512,462,15),(486,421,8),(587,422,8)):
        b.pivot(x,z,r,108 if (x,z) in ((573,330),(512,462)) else (88 if r>8 else 78))

def bishop(b):
    # Lower ivory casting is pierced by six half-round recesses.
    b.turn('Copper sole of compass',[(635,134),(634,137),(628,137),(626,134)],'copper')
    b.turn('Lower rim of ivory casting',[(627,135),(623,137),(617,136),(614,132)],'body')
    b.turn('Recess behind the scallops',[(616,131),(610,111),(598,108),(583,110)],'shade')
    n=192
    rings=[]
    for level in range(6):
        ring=[]
        for i in range(n):
            angle=TAU*i/n
            phase=((angle+math.pi/6)%(math.pi/3)-math.pi/6)/.28
            arch=20*math.sqrt(max(0,1-phase*phase))
            z,r=((615-arch,124),(612-arch,132),(607-arch,131),(585,125),(579,122),(577,115))[level]
            ring.append(b.point(850+r*C(angle),r*S(angle),z))
        rings.append(ring)
    skin('Cast scallops on the compass plinth',rings,b.p['body'])
    b.turn('Copper rule under compass needles',[(578,113),(577,116),(563,115),(560,111)],'copper')
    b.turn('Ivory scale platform',[(562,111),(559,114),(556,113),(553,106)],'body')
    for sign in (-1,1):
        def flip(points):return [(850+sign*(x-850),z) for x,z in points]
        # The circular inner cut is sampled independently of the triangular
        # grind on the outside of the nib. Its hole remains round when lit.
        blade=[(843,109),(828,127),(807,159),(790,194),(785,214),(794,225),(805,239),
              (814,259),(817,278),(834,275),(840,250)]
        for i in range(13):
            angle=math.radians(107+(253-107)*i/12)
            blade.append((850+35*C(angle),214+37*S(angle)))
        blade += [(842,176)]
        b.plate('Split pen-nib of the mitre',flip(blade),36,'body',3)
        # Each solid compass leg has an enclosed adjustment slot with a darker
        # lower floor, and its own tapering copper point at the base.
        body=[(823,281),(843,294),(827,351),(805,415),(777,505),(769,515),
              (748,510),(758,466),(771,418),(788,366),(802,322)]
        b.plate('Tapered compass leg',flip(body),34,'body',3.3)
        b.forging('Ground diamond shoulders on the compass leg',
                  [(850+sign*(x-850),0,z,w,d) for x,z,w,d in
                   ((833,287,8,17),(824,317,15,21),(809,366,15,21),(790,424,13,19),(762,505,11,15))],'body')
        b.forging('Curved central ridge of the split nib',
                  [(850+sign*(x-850),0,z,w,d) for x,z,w,d in
                   ((841,119,4,12),(823,152,8,19),(803,202,9,20),(805,216,9,18),(819,239,8,17),(826,267,5,14))],'facet')
        for f in (-1,1):
            b.plate('Inset adjustment slot',flip([(812,350),(816,352),(816,358),(798,412),(794,413),
                (791,410),(808,353)]),3,'dark',1.8,f*25)
        x=lambda q:850+sign*(q-850)
        b.axle('Point in a brass collet',(x(761),0,510),(x(748),0,554),[(0,8),(.11,8),(.18,5),(.90,1.3),(1,.40)],'copper')
        b.pivot(x(782),430,11,45)
    b.axle('Bronze bevel on the hinge housing',(850,-34,282),(850,34,282),[(0,24),(.06,30),(.17,32),(.83,32),(.94,30),(1,24)],'copper')
    b.pivot(850,282,28,76);b.rod('Axial rod through the mitre',(850,0,105),(850,0,253),5.0,'copper')
    b.oval('Knob over the nib',850,0,96,10.5,10.5,10.5,'copper')
    b.axle('Thrust screw',(756,0,431),(947,0,431),[(0,9),(.026,14),(.048,14),(.06,6),(.92,6),(.944,14),(.975,14),(1,10)],'copper')
    b.axle('Central knurled barrel',(836,0,411),(860,0,411),[(0,11),(.16,14),(.84,14),(1,11)],'copper')
    b.rod('Spindle through the barrel',(790,0,411),(902,0,411),5.8,'copper')
    for i in range(13):
        b.axle('Lead-screw thread',(802+i*7,0,411),(804+i*7,0,411),[(0,5),(.48,7.2),(1,5)],'edge')

def optics(b,x,z,r,depth):
    frame=((1,0,0),(0,0,1))
    # Section through an instrument sight: an external lip, a narrow steel
    # seal, a deeply recessed diaphragm and a separately mounted convex glass.
    rim=[(-.015*r,-depth-.035*r),(.032*r,-depth),(.035*r,-depth+.06*r),
         (.035*r,depth-.06*r),(.032*r,depth),(-.015*r,depth+.035*r),
         (-.12*r,depth+.035*r),(-.21*r,depth-.04*r),(-.245*r,depth-.14*r),
         (-.245*r,-depth+.14*r),(-.21*r,-depth+.04*r),(-.12*r,-depth-.035*r)]
    b.hoop('Turned copper lens barrel and bevel',(x,0,z),r,frame,rim,'copper')
    for f in (-1,1):
        y=f*depth
        b.hoop('Polished copper collar edge',(x,y,z),r*.979,frame,
               [(0,-1.2),(1,-.4),(1,.6),(0,1.3),(-1.3,.4),(-1.3,-.4)],'edge')
        b.hoop('Black internal stepped baffle',(x,y-f*r*.105,z),r*.777,frame,
               [(0,-r*.10),(0,r*.10),(-r*.060,r*.10),(-r*.09,0),(-r*.09,-r*.10)],'dark')
        b.axle('Dark backing behind the aperture',(x,y-f*r*.36,z),(x,y-f*r*.295,z),
               [(0,r*.725),(.6,r*.73),(1,r*.73)],'deep')
        # Overlapping arcs converge on an off-axis optical aperture. Different
        # normals reveal individual leaves even when the light or player turns.
        for i in range(7):
            a=TAU*i/7+.13
            # Wide, nearly triangular iris lamellae converge inside a dark
            # opening. End radii set the aperture independently of the cover.
            vertices=[]
            for rho,delta,lift in ((.755,-.09,.00),(.755,.45,.00),(.72,.86,.01),
                    (.38,1.00,.035),(.145,1.18,.065),(.14,.46,.040),(.38,.17,.020)):
                angle=a+delta
                vertices.append(b.point(x+r*rho*C(angle),y-f*r*(.155+lift),z+r*rho*S(angle)))
            center=sum((Vector(v) for v in vertices),Vector())/len(vertices)
            center.y+=f*.065*r*K
            metal=('iris_light','green','deep','iris','iris_light','green','iris')[i]
            mesh('Spun face of the blued diaphragm',vertices+[center],
                 [(j,(j+1)%len(vertices),len(vertices)) for j in range(len(vertices))],b.p[metal],False)
        b.oval('Dark pupil beneath the iris',x,y-f*r*.132,z,r*.125,r*.039,r*.125,'deep')
        # The cover is closed on both sides, carrying environment highlights
        # over the moving facets of the diaphragm across the complete dome.
        b.oval('Convex clear face of the optical cell',x,y-f*r*.033,z,r*.688,r*.135,r*.688,'glass')
        for i in range(4):
            a=i*math.pi/2
            xx=x+r*.891*C(a);zz=z+r*.891*S(a)
            b.axle('Recess behind the retaining screw',(xx,y,zz),(xx,y+f*3.0,zz),[(0,r*.084),(1,r*.084)],'dark',n=24)
            b.axle('Slotted retaining screw',(xx,y+f*2.8,zz),(xx,y+f*4.8,zz),
                   [(0,r*.063),(.35,r*.074),(1,r*.057)],'edge',n=20)
            b.line('Slots in lens collar',[(xx-r*.033,y+f*4.9,zz+r*.021),(xx+r*.033,y+f*4.9,zz-r*.021)],'line',.9)

def rook(b):
    b.foot(143)
    # Four load-bearing curved piers support the crown. Centre strip and
    # diagonal stay move into view when the sight is turned on the board.
    for side in (-1,1):
        def reflect(points):return [(1197+side*(x-1197),z) for x,z in points]
        for face in (-1,1):
            pier=[(1079,538),(1091,523),(1099,493),(1105,353),(1101,326),
                  (1110,319),(1145,321),(1141,346),(1134,494),(1136,512),(1145,524),(1161,536)]
            b.plate('Four frame piers',reflect(pier),27,'body',3.3,face*48,rounded=True)
            b.plate('Long inset on the pier',reflect([(1111,351),(1116,345),(1124,346),(1124,384),
                  (1117,404),(1111,404)]),2,'dark',1.5,face*62)
    b.rod('Hidden diagonal transit brace',(1131,38,507),(1262,38,347),5.3,'shade')
    b.axle('Optic pivot',(1074,0,413),(1319,0,413),[(0,14),(.012,23),(.047,23),(.066,11),(.93,11),(.951,23),(.986,23),(1,14)],'copper')
    b.turn('Threaded optical stand',[(530,33),(520,35),(515,24),(509,17),(477,16),(471,21)],'copper')
    optics(b,1197,410,67,30)
    b.turn('Broad square-column bed',[(555,122),(552,128),(546,127),(539,123),(536,115)],'body')
    b.turn('Casing over the sight',[(328,101),(323,107),(315,122),(310,123),(304,118),(289,117),(278,114)],'body')
    # Flat machined merlons follow the circular parapet rather than floating
    # over it. Four gaps remain readable from the high camera.
    for i in range(6):
        a=i*TAU/6-math.pi/2
        angles=[a+(.5-j/9)*.52 for j in range(10)]
        rings=[]
        for z,r0,r1 in ((303,93,119),(294,90,121),(252,90,121),(246,91,117)):
            rings.append([b.point(1197+r1*C(t),r1*S(t),z) for t in angles]+
                         [b.point(1197+r0*C(t),r0*S(t),z) for t in reversed(angles)])
        skin('Notched turret cap',rings,b.p['body'],False)
    for side in (-1,1):
        for j in range(21):
            a=TAU*j/21
            b.rod('Knurl on focus wheel',(1197+side*112,21*C(a),413+21*S(a)),
                  (1197+side*121,21*C(a),413+21*S(a)),1.0,'edge')

def queen(b):
    b.foot(145)
    # Each swept petal has actual thickness, a convex quarter, and a bevel.
    # Three opposed pairs interlace below the iris. Endpoints carry copper pins.
    # Front, middle and rear pairs follow the perimeter of six visibly
    # separate vanes. Their hand-ground wide faces meet at the central ridge,
    # leaving a second narrow bevel along each edge.
    profiles=[
        [(1555,552,24,16),(1557,529,17,14),(1558,501,13,14),(1561,472,18,14),
         (1578,448,22,14),(1571,408,22,15),(1553,368,23,15),(1529,341,23,15),
         (1500,313,22,15),(1475,287,17,13),(1458,267,5,7)],
        [(1624,551,21,17),(1611,526,17,14),(1598,497,14,14),(1587,471,14,13),
         (1575,430,19,13),(1559,389,21,14),(1534,348,21,14),(1507,313,22,14),
         (1476,275,25,15),(1475,242,25,15),(1489,203,22,14),(1516,165,18,13),(1558,137,3,5)],
        [(1485,552,18,15),(1506,523,16,14),(1519,492,13,13),(1519,461,13,13),
         (1508,416,15,13),(1485,368,16,14),(1456,323,15,14),(1436,285,14,13),
         (1428,248,14,12),(1430,207,12,10),(1442,181,9,8),(1471,150,3,4)]]
    section=((-1,-.60),(-.83,-.91),(-.18,-1),(.72,-.92),(1,-.52),(1,.49),(.77,.85),
             (.07,.92),(-.70,.87),(-1,.58))
    for sign in (-1,1):
        for k,stations in enumerate(profiles):
            rows=[]
            for j,(xx,z,w,d) in enumerate(smooth_points(stations,4)):
                t=j/(4*(len(stations)-1)); x=1557+sign*(xx-1557)
                y=((-53+sign*20*math.sin(math.pi*t)) if k==0 else (12 if k==1 else 1+13*math.cos(math.pi*t)))
                y+=6*sign
                yaw=(.13+.34*math.sin(math.pi*t))*sign
                rows.append([b.point(x+w*dx*C(yaw)-d*dy*S(yaw),y+w*dx*S(yaw)+d*dy*C(yaw),z)
                             for dx,dy in section])
            blade=skin('Faceted ribbon of the measuring crown',rows,b.p['body'],True)
            blade.data.materials.append(b.p['facet']);blade.data.materials.append(b.p['shade'])
            for idx,face in enumerate(list(blade.data.polygons)[1:-1]):
                facet=idx%len(section)
                face.material_index=1 if facet in (0,5) else (2 if facet in (4,8) else 0)
            for edge in blade.data.edges:
                ia,ib=edge.vertices
                if ia%len(section)==ib%len(section):edge.use_edge_sharp=True
            xx,z,_,_=stations[-1];x=1557+sign*(xx-1557)
            y=(-53 if k==0 else 12 if k==1 else -12)+6*sign
            if k!=1 or sign>0:b.oval('Polished copper fastener at tip',x,y,z,8.5,9,8.5,'copper')
            if k==0:
                b.axle('Countersunk pivot in the crown blade',(x,y-6,z),(x,y-12,z),[(0,6),(.2,7),(1,5.5)],'edge')
                b.line('Slot of crown pivot',[(x-2.8,y-12.15,z+1.6),(x+2.8,y-12.15,z-1.6)],'dark',.85)
            if k==2:b.oval('Upper pin of the outer petal',1557+sign*(1442-1557),1+6*sign,181,7.7,9,7.7,'copper')
    b.turn('Bridging collar under the rotor',[(488,81),(485,86),(472,86),(469,83),(469,79),(473,78)],'body')
    b.turn('Swaged shoulder under the flare',[(557,112),(555,113),(549,113),(546,110)],'facet')
    for sign in (-1,1):
        b.axle('Separate iris trunnion',(1557+sign*50,0,269),(1557+sign*98,0,269),
               [(0,9),(.14,9),(.22,5),(.74,5),(.81,9),(1,8)],'copper')
    optics(b,1557,269,51,13)

def king(b):
    b.foot(156)
    # Raised pierced drum with three relief windows underneath the stand.
    b.turn('Drum top',[(509,85),(505,91),(498,89),(491,85),(485,82)],'body')
    for i in range(4):
        # The flared drum is cut from a solid conical shell. Four arched
        # windows leave a central mullion and a ring at top and bottom.
        a=TAU*i/4
        profile=[(561,135,.67),(555,134,.61),(549,126,.36),(542,119,.24),
                 (523,102,.21),(514,96,.31),(507,92,.53),(503,89,.775),(498,87,.775)]
        rings=[]
        for z,r,half in profile:
            aa=[a+half*(1-2*j/12) for j in range(13)]
            rings.append([b.point(1947+rad*C(t),rad*S(t),z) for rad,angles in ((r,aa),(r-14,list(reversed(aa)))) for t in angles])
        skin('Machined window in flared pedestal',rings,b.p['body'])
    b.turn('Mount flange under the windows',[(570,135),(566,138),(559,138),(554,134)],'body')
    # Two upright Y-shaped supports end at the actual horizontal trunnions.
    for sign in (-1,1):
        b.forging('Forged gimbal yoke with ground edge and deep central web',
                  [(1947+sign*(x-1947),0,z,w,d) for x,z,w,d in
                   ((1929,476,21,32),(1919,449,25,31),(1888,413,19,29),
                    (1853,377,13,26),(1827,330,12,26),(1816,281,12,26),(1816,244,11,25))],'body')
    b.turn('Turned root of the bearing fork',[(490,65),(485,67),(478,62),(469,58),(457,58),(447,62),
           (439,63),(432,55),(425,40),(422,27)],'body')
    b.turn('Seat for the lower gimbal column',[(433,63),(431,65),(427,62),(425,44)],'facet')
    b.turn('Narrow copper rotating joint',[(498,85),(496,88),(492,87),(490,83)],'copper')
    b.turn('Collar closing the two yoke arms',[(492,69),(490,70),(483,68),(480,66),(472,63),(466,60)],'shade')
    b.turn('Vertical lower bearing',[(426,29),(420,31),(416,24),(410,17),(369,12),(366,24),(354,23)],'copper')
    frame=((1,0,0),(0,0,1))
    b.hoop('Outer blue gimbal',(1947,0,240),123,frame,[(-6,-18),(2,-18),(7,-14),(8,-8),(8,12),(5,17),(-10,18),(-15,13),(-15,-13)],'body')
    y=math.radians(47);tilt=math.radians(-38)
    u=Vector((C(y),S(y),0));v=Vector((0,0,1))
    # Rotate the vertical hoop in its face plane *after* tilting in depth.
    # This gives the diagonal ellipse in the reference through every view.
    def around_view(vec):
        return (vec.x*C(tilt)-vec.z*S(tilt),vec.y,vec.x*S(tilt)+vec.z*C(tilt))
    b.hoop('Tilted bronze ocular ring',(1947,0,240),108,(around_view(u),around_view(v)),
           [(-8,-15),(3,-15),(8,-11),(9,-5),(9,9),(5,15),(-8,15),(-13,10),(-13,-10)],'copper')
    # Trunnions sit outside the yoke with paired rings and knurled endcaps.
    for side in (-1,1):
        xx=1947+side*141
        b.axle('Oiled steel bearing shoulder',(xx,0,242),(xx+side*11,0,242),
               [(0,18),(.12,23),(.33,24),(.48,21),(.68,19),(.87,19),(1,15)],'dark')
        for n in range(16):
            a=TAU*n/16
            b.rod('Fine grooves on thumbwheel',(1947+side*144,17*C(a),242+17*S(a)),
                  (1947+side*153,17*C(a),242+17*S(a)),1.15,'edge')
    b.hoop('Ground outer bevel of blue gimbal',(1947,-15,240),123,frame,
           [(2,-.8),(3,.1),(2.2,1.15),(-.8,1.25),(-1.1,-.7)],'facet')
    b.axle('Horizontal pivot',(1788,0,242),(2107,0,242),[(0,11),(.015,17),(.043,17),(.047,24),(.08,24),
           (.091,12),(.104,10),(.112,3.4),(.887,3.4),(.90,10),(.912,12),(.92,24),(.956,24),(.961,17),(.984,17),(1,10)],'copper')
    b.rod('Vertical crosshair',(1947,0,128),(1947,0,353),2.6,'edge')
    b.oval('Intersection of crosshairs',1947,0,241,10.8,10.8,10.8,'copper')
    b.turn('Upper sight bead',[(131,6),(124,7),(114,7),(110,15),(104,18),(91,23),(81,21),(74,13),(72,9),(67,8)],'copper')
    for i in range(4):
        a=i*math.pi/2
        outline=[(-4,0),(4,0),(3.3,18),(8.2,29),(-8.2,29),(-3.3,17)]
        b.plate('Maltese sight cross',[(1947+x*C(a)+r*S(a),43+x*S(a)-r*C(a)) for x,r in outline],10,'copper',1.8)

def build(output,blend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for side in ('w','b'):
        p=palette(side=='w')
        for i,(role,fn) in enumerate(zip(ROLES,(pawn,knight,bishop,rook,queen,king))):
            existing=set(bpy.context.scene.objects);fn(Bench(CENTERS[i],p))
            objs=sorted(set(bpy.context.scene.objects)-existing,key=lambda obj:obj.name)
            bpy.ops.object.select_all(action='DESELECT')
            for ob in objs:
                ob.select_set(True);bpy.context.view_layer.objects.active=ob
                for m in list(ob.modifiers):bpy.ops.object.modifier_apply(modifier=m.name)
            bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join()
            obj=bpy.context.object;obj.name=side+'_'+role;obj.data.name=obj.name
            finish_uv(obj)
            bb=bmesh.new();bb.from_mesh(obj.data);bmesh.ops.recalc_face_normals(bb,faces=bb.faces);bb.to_mesh(obj.data);bb.free()
            # Preserve the precision of small bores and shoulders. The studio
            # source stays untouched; only the runtime copy is simplified.
            master=obj.copy();master.data=obj.data.copy();master.name='Master '+obj.name
            bpy.context.collection.objects.link(master);master.hide_render=True;master.hide_viewport=True
            mod=obj.modifiers.new('Playing scale','DECIMATE');mod.ratio=.50;bpy.ops.object.modifier_apply(modifier=mod.name)
            contact_shading(obj)
    bpy.ops.object.select_all(action='DESELECT')
    for role in ROLES:
        for side in ('w','b'):bpy.data.objects[side+'_'+role].select_set(True)
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=True,export_vertex_color='ACTIVE',export_yup=True)
    share_army_geometry(output)
    if blend:
        for i,role in enumerate(ROLES):
            for side in ('w','b'):
                obj=bpy.data.objects[side+'_'+role]
                obj.location=((CENTERS[i]-1086)*K,0 if side==('w' if i%2==0 else 'b') else 1.65,0)
                bpy.data.objects['Master '+side+'_'+role].location=obj.location.copy()
        ref=bpy.data.objects.new('Original ImageGen instrument plate',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept.png'));ref.data.pack()
        ref.empty_display_size=2172*K;ref.rotation_euler.x=math.pi/2;ref.location=(0,.46,(BASE-362)*K);ref.empty_image_depth='BACK'
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path,default=ART/'pieces.glb');parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    args.output.parent.mkdir(exist_ok=True,parents=True)
    if args.blend:args.blend.parent.mkdir(exist_ok=True,parents=True)
    build(args.output.resolve(),args.blend.resolve() if args.blend else None)
