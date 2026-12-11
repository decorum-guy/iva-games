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
    clear=make('Curved protective crown glass','93bfca',.105,.10,.46)
    surface=clear.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Alpha'].default_value=.095
    clear.diffuse_color=(.30,.53,.60,.095)
    # A physically separate transparent cover leaves the iris and its screws
    # visible on mobile WebGL without a separate transmission render pass.
    mats=dict(body=make('Brushed ivory enamel' if white else 'Polished blue-black enamel',
                          'd6c6a8' if white else '293344',.32 if white else .285,.34 if white else .51,.24),
        shade=make('Brushed ivory in recess' if white else 'Blued steel in shadow','a09279' if white else '182436',.35,.41,.19),
        facet=make('Milled ivory facet' if white else 'Milled midnight facet','e3d6c0' if white else '3e4d61',.29,.46,.24),
        dark=make('Blackened steel','222c31',.32,.56), copper=make('Turned satin copper','b77750',.29,.69),
        edge=make('Freshly milled copper','e0aa81',.215,.76), glass=clear,
        deep=make('Deep optical backing','0f2026',.15,.51),
        iris=make('Blued iris leaf','396673',.21,.56), iris_light=make('Polished edge of iris','79a6b0',.18,.54),
        green=make('Antireflection coating','24424c',.21,.50), line=make('Steel graduations','4d4743',.29,.57))

    finishes=('d6c6a8','a09279','e3d6c0') if white else ('293344','182436','3e4d61')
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
    b.axle('Suspension bolt under the arch',(181,0,374),(181,0,405),
           [(0,6),(.18,7.8),(.32,7.8),(.4,4.4),(.7,4.4),(.9,6.6),(1,5.1)],'copper')
    b.axle('Horizontal pivot',(137,0,410),(225,0,410),[(0,7),(.04,9),(.09,9),(.13,6),(.18,5.2),(.82,5.2),(.87,6),(.91,9),(.96,9),(1,7)],'copper')
    b.oval('Swivel',(181),0,410,9.5,9.5,9.5,'edge')
    b.turn('Suspension hook',[(418,3),(424,3),(426,6),(432,6),(437,3),(445,10),(450,16),(456,24),(461,24)],'copper')
    b.turn('Solid conical weight',[(455,24),(458,29),(464,29),(479,24),(501,15),(521,6),(529,1)],'body',n=64)
    b.turn('Weight balance seam',[(451,21),(454,27),(457,29.8),(460,29.8),(462,28.6)],'edge')
    b.turn('Recessed seat beneath the swinging plumb',[(558,74),(555,78),(551,77),(549,72)],'shade')
    b.turn('Finished face of the plumb seat',[(551,72),(549,74),(546,70),(545,64)],'body')

def knight(b):
    b.foot(133)
    # The neck is a single volume from the poll to the projecting chest. Its
    # transverse ovals change width and centre as the throat curves inward.
    neck=[(191,478,517,13),(202,470,537,28),(220,468,555,37),(243,474,569,43),
          (267,483,581,46),(292,490,589,45),(316,495,595,42),(340,492,596,43),
          (363,482,594,45),(382,470,589,44),(399,450,582,43),(409,457,575,37)]
    rings=[]
    for z,lo,hi,d in smooth_points(neck,4):
        rows=[]
        for j in range(48):
            a=TAU*j/48
            x=(lo+hi)/2+(hi-lo)/2*math.copysign(abs(C(a))**.81,C(a))
            y=d*math.copysign(abs(S(a))**.81,S(a))
            rows.append(b.point(x,y,z))
        rings.append(rows)
    skin('Continuous equine neck casting',rings,b.p['body'])

    # Stations run along the oblique axis of the skull. The wide brow tapers
    # towards a blunt, slightly flared muzzle; the jaw is modelled underneath.
    # Upper and lower stations are taken from the actual nasal profile.
    # This preserves the planar forehead and the square nostril face while
    # the temple retains almost twice the transverse width of the muzzle.
    head=[(378,323,342,13),(384,313,361,22),(393,297,363,26),(408,274,351,29),
          (425,250,335,32),(443,228,323,37),(466,211,309,39),(486,205,306,41),
          (505,211,302,40),(519,226,287,36),(526,239,274,30)]
    silhouette=((-1,-.38),(-.83,-.76),(-.46,-1),(.38,-1),(.83,-.77),(1,-.38),
                (1,.37),(.80,.77),(.37,1),(-.38,.96),(-.82,.74),(-1,.37))
    rings=[]
    for x,upper,lower,depth in smooth_points(head,2):
        rings.append([b.point(x,depth*side,(upper+lower)/2+(lower-upper)/2*height)
                      for side,height in silhouette])
    skin('Ground planes of the equine muzzle and forehead',rings,b.p['body'],False)
    for f in (-1,1):
        # The cheek is a curved, independent boss which stands proud of the
        # skull. Rear fastener, cheek shell and chin have different depths.
        b.forging('Convex cheek casting',[(510,f*34,247,11,8),(498,f*39,264,16,10),
            (482,f*40,280,17,10),(466,f*37,294,15,9),(450,f*31,304,10,7),(438,f*25,308,4,4)],'body')
        b.forging('Edge of the lower jaw',[(477,f*27,297,6,5),(456,f*27,308,8,6),
            (435,f*26,321,7,5),(416,f*20,337,6,4),(398,f*18,354,5,3),(387,f*14,352,3,2)],'body')
        b.forging('Central bevel of forehead',[(490,f*22,212,7,6),(466,f*29,226,9,6),
            (442,f*30,247,8,5),(418,f*26,278,6,4),(395,f*20,310,4,2)],'facet')
        b.axle('Bevelled seat of the eye',(461,f*36,264),(461,f*49,264),
               [(0,13),(.36,16),(.60,15.8),(1,13)],'copper')
        b.oval('Deep jade optical eye',461,f*49,264,10.5,6.6,10.5,'deep')
        b.oval('Reflected window in the eye',458,f*54.2,260,2.2,1.2,2.1,'iris_light')
        b.oval('Recessed nostril on the square muzzle',391,f*25.8,334,7.8,4,9.3,'dark')
        b.oval('Deep bore of nostril',390,f*28.5,334,4.5,1.6,6.9,'deep')
        b.line('Split of lips',[(388,f*22.2,346),(397,f*22.4,348),(408,f*21.2,339),(419,f*19.4,328)],'dark',1.45)
        # The ears turn gently inwards. Their broad hollow faces and the
        # pointed ends stay separated around the poll from either army.
        dx=0 if f<0 else 31
        ear=[]
        for x,z,w,d in ((458,226,17,12),(452,214,18,12),(443,198,14.5,11),(434,183,9,7.5),(422,168,1.5,1.2)):
            row=[]
            for j in range(28):
                a=j*TAU/28
                row.append(b.point(x+dx+w*C(a),f*(21+d*S(a)),z-(5 if f>0 else 0)))
            ear.append(row)
        skin('Swept cast ear',ear,b.p['body'])
        b.forging('Scooped inside of ear',[(452+dx,f*29,214,4,1.5),(446+dx,f*30,204,5,1.8),
            (438+dx,f*28,191,3.8,1.6),(430+dx,f*26,178,1,1)],'shade')

    # Each leaf has a full, cambered cross section across the spine. It
    # starts inside its predecessor and curls over a genuinely undercut lip.
    locks=[((474,207),(493,193),(526,186),(564,191),24,10),
           ((487,218),(520,209),(554,208),(599,226),31,13),
           ((509,236),(545,225),(586,239),(624,271),34,15),
           ((528,262),(567,252),(608,281),(644,323),37,16),
           ((543,294),(579,287),(618,327),(648,368),37,16),
           ((550,331),(584,326),(619,369),(640,400),34,15),
           ((553,367),(583,363),(607,395),(627,437),30,14)]
    for start,m1,m2,end,width,thickness in locks:
        rings=[]
        for j in range(23):
            t=j/22;u=1-t
            x=u**3*start[0]+3*u*u*t*m1[0]+3*u*t*t*m2[0]+t**3*end[0]
            z=u**3*start[1]+3*u*u*t*m1[1]+3*u*t*t*m2[1]+t**3*end[1]
            dx=3*u*u*(m1[0]-start[0])+6*u*t*(m2[0]-m1[0])+3*t*t*(end[0]-m2[0])
            dz=3*u*u*(m1[1]-start[1])+6*u*t*(m2[1]-m1[1])+3*t*t*(end[1]-m2[1])
            length=math.hypot(dx,dz)
            breadth=width*1.52*(.32+.68*math.sin(math.pi*t)**.68)*(1-.91*t**3)
            depth=thickness*1.76*(.77+.23*S(math.pi*t))*(1-.93*t**3.25)
            row=[]
            for q in range(28):
                angle=q*TAU/28
                across=math.copysign(abs(C(angle))**.61,C(angle))
                around=math.copysign(abs(S(angle))**.69,S(angle))
                row.append(b.point(x+dz/length*depth*around,breadth*across,
                                   z-dx/length*depth*around))
            rings.append(row)
        shield=skin('Swept shield of the armoured mane',rings,b.p['body'])
        shield.data.materials.append(b.p['shade'])
        for i,face in enumerate(shield.data.polygons[1:-1]):
            if 17 <= i%28 <= 23:face.material_index=1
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
                  [(524,f*52,257,12,6),(537,f*51,266,10,7),(554,f*51,286,9,7),
                   (565,f*50,302,9,6),(573,f*47,330,11,6)],'body')
        b.forging('Brake shoe under the forward hinge',
                  [(453,f*29,477,6,6),(479,f*36,477,10,7),(507,f*39,465,9,5),(518,f*33,448,5,4)],'shade')
        b.forging('Cut edge of the arched throat',[(514,f*37,281,8,5),(517,f*40,307,12,7),
            (507,f*42,339,12,6),(493,f*41,367,11,6),(469,f*39,395,10,5),(457,f*37,403,4,3)],'shade')
        b.forging('Raised cheek muscle beneath the eye',[(503,f*37,248,9,6),(489,f*43,259,12,8),
                 (473,f*40,278,13,7),(450,f*32,300,9,5),(436,f*30,309,3,2)],'body')
        b.rod('Lower link',(485,f*37,422),(587,f*37,422),4,'copper')
        b.forging('Copper cheek stay from poll bushing to jaw',
                  [(524,f*49,256,4.4,2.3),(521,f*49,273,5,2.5),(516,f*48,292,5.3,2.6),(510,f*43,304,4,2.5),(497,f*40,308,2,2)],'copper')
        b.forging('Heavy stepped shoe bearing the lower hinge',
                  [(429,f*30,480,9,7),(438,f*33,461,15,8),(451,f*34,437,17,8),(471,f*34,417,12,8),(486,f*34,412,5,4)],'body')
        b.forging('Convex web embracing the lower rocker',
                  [(460,f*27,533,6,6),(466,f*30,507,9,7),(484,f*33,492,9,7),
                   (508,f*34,485,13,7),(535,f*32,476,10,7),(565,f*31,462,8,7)],'body')
    for x,z,r,span in ((524,257,15,120),(560,296,7.3,112),(573,330,15,112),(512,462,15,108),(486,421,8,78),(587,422,8,78)):
        b.pivot(x,z,r,span)

def compass_leg(b,sign):
    """Mill the adjusting slot through a single solid, bevelled forging."""
    def mirror(x):return 850+sign*(x-850)
    stations=[(832,283,10,16),(829,305,19,21),(817,344,18.5,22),
              (801,391,17,21),(786,437,15.5,19),(769,488,14,18),(761,509,12,16)]
    leg=b.forging('Milled compass leg',[(mirror(x),0,z,w,d) for x,z,w,d in stations],'body',.82)
    x0,z0=815,353
    x1,z1=797,407
    length=math.hypot(x1-x0,z1-z0)
    vx,vz=(x1-x0)/length,(z1-z0)/length
    outline=[]
    for x,z,start in ((x1,z1,0),(x0,z0,math.pi)):
        for i in range(13):
            angle=start+math.pi*i/12
            outline.append((mirror(x+5.1*(-vz*C(angle)+vx*S(angle))),z+5.1*(vx*C(angle)+vz*S(angle))))
    bit=b.plate('Slitting cutter',outline,96,'dark',0)
    for obj in (leg,bit):
        body=bmesh.new();body.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(body,faces=body.faces)
        body.to_mesh(obj.data);body.free()
    bore=leg.modifiers.new('Through slot with round ends','BOOLEAN')
    bore.operation='DIFFERENCE';bore.solver='EXACT';bore.object=bit
    bpy.context.view_layer.objects.active=leg
    bpy.ops.object.modifier_apply(modifier=bore.name)
    bpy.data.objects.remove(bit,do_unlink=True)
    bevel=leg.modifiers.new('Deburred slot and outside edges','BEVEL')
    bevel.width=K*.82;bevel.segments=2;bevel.harden_normals=True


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
        compass_leg(b,sign)
        b.forging('Curved central ridge of the split nib',
                  [(850+sign*(x-850),0,z,w,d) for x,z,w,d in
                   ((841,119,4,12),(823,152,8,19),(803,202,9,20),(805,216,9,18),(819,239,8,17),(826,267,5,14))],'facet')
        x=lambda q:850+sign*(q-850)
        b.axle('Point in a brass collet',(x(761),0,507),(x(748),0,554),
               [(0,9),(.13,9.3),(.18,7.2),(.26,7.1),(.90,1.7),(1,.45)],'copper')
        b.pivot(x(782),430,11,45)
    b.axle('Bronze bevel on the hinge housing',(850,-34,282),(850,34,282),[(0,24),(.06,30),(.17,32),(.83,32),(.94,30),(1,24)],'copper')
    b.pivot(850,282,28,76);b.rod('Axial rod through the mitre',(850,0,105),(850,0,253),5.0,'copper')
    b.oval('Knob over the nib',850,0,96,10.5,10.5,10.5,'copper')
    for sign in (-1,1):
        x=850+sign*65
        b.axle('Thumbwheel on the outer face of the leg',(x,0,430),(850+sign*101,0,430),
               [(0,7),(.50,7),(.58,12),(.69,14),(.94,14),(1,11)],'copper')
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
            center.y+=f*.046*r*K
            metal=('iris_light','iris','green','deep','iris','iris_light','green')[i]
            mesh('Spun face of the blued diaphragm',vertices+[center],
                 [(j,(j+1)%len(vertices),len(vertices)) for j in range(len(vertices))],b.p[metal],False)
        b.oval('Dark pupil beneath the iris',x,y-f*r*.132,z,r*.125,r*.039,r*.125,'deep')
        # The cover is closed on both sides, carrying environment highlights
        # over the moving facets of the diaphragm across the complete dome.
        b.oval('Convex clear face of the optical cell',x,y-f*r*.015,z,r*.700,r*.169,r*.700,'glass')
        # A ground meniscus forms the curved cyan edge around the inner iris.
        # Its sloped, polished annulus reflects a broad edge at oblique angles.
        b.hoop('Ground optical meniscus',(x,y-f*r*.09,z),r*.621,frame,
               [(.069*r,-.027*r),(.065*r,.025*r),(.034*r,.062*r),
                (-.024*r,.081*r),(-.044*r,.041*r),(-.015*r,-.027*r)],'iris')
        b.hoop('Ground petrol-blue bevel at the edge of the glass',(x,y,z),r*.696,frame,
               [(.027*r,-.046*r),(.025*r,.046*r),(0,.055*r),(-.035*r,.014*r),(-.036*r,-.015*r),(0,-.055*r)],'green')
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
    # The crown is an annular casting. From the board camera the viewer can
    # see its stepped inner bore and the real sight barrel underneath.
    horizontal=((1,0,0),(0,1,0))
    b.hoop('Bored turret crown',(1197,0,303),103,horizontal,
           [(-2,-25),(4,-22),(19,-12),(20,-7),(16,-1),(15,19),(11,25),
            (-16,25),(-20,21),(-20,-17),(-15,-25)],'body',n=96)
    b.hoop('Blackened internal shoulder of the crown',(1197,0,303),82,horizontal,
           [(3,-20),(3,16),(1,20),(-3,19),(-3,-8),(-7,-12),(-7,-18),(-4,-21)],'dark')
    b.hoop('Machined inner lip',(1197,0,282),85,horizontal,
           [(2,-2),(2,.6),(1,2),(-1,2),(-2,.4),(-2,-2)],'shade')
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
    # A circular pedestal leaves four true arches. Above its collar the
    # vane roots can start on the entire circumference of the instrument.
    for quadrant in range(4):
        axis=quadrant*TAU/4
        rings=[]
        for z,r,half in ((555,111,.74),(550,111,.69),(546,106,.49),(539,96,.31),
                         (522,82,.25),(505,72,.25),(496,70,.36),(490,70,.57),(486,71,.77)):
            angles=[axis+half*(1-2*j/12) for j in range(13)]
            rings.append([b.point(1557+radius*C(a),radius*S(a),z)
                         for radius,arc in ((r,angles),(r-12,list(reversed(angles)))) for a in arc])
        skin('Machined flared pier under the optical collar',rings,b.p['body'])
    b.turn('Copper joint behind collar',[(490,79),(488,81),(485,81)],'copper')
    b.turn('Swaged shoulder under flare',[(557,112),(555,113),(549,113),(546,110)],'facet')
    b.turn('Bridging collar under rotor',[(489,81),(486,86),(472,86),(469,83),(469,79),(473,78)],'body')

    # Each station records x, depth, elevation on the reference, half-width
    # and half-thickness. An independent transported frame keeps the ribbon
    # broad face tangent to the circular housing instead of the picture plane.
    front=[(11,-67,475,18,12),(16,-73,445,20,12),(13,-82,412,21,12),
           (3,-86,383,22,12),(-16,-83,355,23,11),(-40,-73,328,22,11),
           (-65,-57,302,18,10),(-84,-39,281,13,9),(-96,-25,268,6,6)]
    rear=[(51,47,475,18,12),(55,68,447,17,12),(56,83,415,19,13),
          (61,90,379,22,13),(72,88,344,23,12),(85,70,308,23,12),
          (90,53,274,24,12),(80,40,239,25,15), (62,29,206,24,17),
          (45,19,179,21,15),(29,13,160,15,12),(3,0,139,5,6)]
    rim=[(-56,32,475,17,12),(-65,31,446,17,12),(-70,24,410,17,12),
         (-76,12,374,19,13),(-90,-3,338,20,13),(-111,-12,299,20,12),
         (-124,-14,256,17,12),(-124,1,218,14,10),(-112,17,183,11,9),
         (-88,30,151,5,5)]
    # The shallowly convex faces and rounded narrow edge remain distinct at
    # ninety degrees. Opposing front blades cross at different depths.
    section=((-1,-.18),(-.98,-.53),(-.87,-.79),(-.59,-.99),(0,-1.05),(.61,-.94),
             (.87,-.76),(.97,-.53),(1,-.18),(1,.22),(.97,.53),(.85,.76),
             (.59,.92),(0,1.01),(-.62,.92),(-.87,.74),(-.98,.49),(-1,.22))
    for sign in (-1,1):
        for family,stations in enumerate((front,rear,rim)):
            path=smooth_points(stations,4)
            centres=[]
            for index,(x,y,z,unused_width,unused_depth) in enumerate(path):
                t=index/(len(path)-1)
                # Mirror the paired blades around the lens and offset the
                # foreground crossing physically, along the viewing axis.
                if family==0: y+=sign*17*S(math.pi*t)
                if family==1: y+=sign*13*S(math.pi*t)
                if family==2: y*=sign
                centres.append(Vector(b.point(1557+sign*x,y,z)))
            rings=[]
            for i,((x,y,z,width,depth),centre) in enumerate(zip(path,centres)):
                t=i/(len(path)-1)
                tangent=(centres[min(len(path)-1,i+1)]-centres[max(0,i-1)]).normalized()
                radius=Vector((centre.x,centre.y,0))
                if radius.length<.05:radius=Vector((sign,sign if family==1 else -1,0))
                outward=(radius-tangent*radius.dot(tangent)).normalized()
                transverse=tangent.cross(outward).normalized()
                roll=sign*(.10+.16*S(math.pi*t))*(1 if family!=1 else -1)
                face=outward*C(roll)+transverse*S(roll)
                wide=transverse*C(roll)-outward*S(roll)
                if family==1 and z<320:
                    # The master shows a broad shell wrapped around the glass,
                    # tapering to the shared copper apex.
                    width*=1.32
                    depth*=1.52
                rings.append([centre+K*(wide*width*u+face*depth*v) for u,v in section])
            blade=skin('Three-dimensional twisted iris vane',rings,b.p['body'])
            count=len(section)
            # The bead-blasted inner wall and milled lip follow the turn of
            # the same solid ribbon around the lens on both sides.
            blade.data.materials.append(b.p['shade'])
            blade.data.materials.append(b.p['facet'])
            for i,polygon in enumerate(blade.data.polygons[1:-1]):
                u=i%count
                if 2 <= u <= 5:polygon.material_index=1
                if u in (8,9):polygon.material_index=2
            for edge in blade.data.edges:
                ia,ib=edge.vertices
                if ia%count==ib%count and ia%count in (1,8,10,16):edge.use_edge_sharp=True
            tip=centres[-1]
            if family!=1 or sign==1:ball('Copper swivel on the petal',tip,(8.6*K,9.3*K,8.6*K),b.p['copper'])
            if family==2:
                joint=centres[-5]
                ball('Retaining button on outer horn',joint,(7.3*K,7.3*K,7.3*K),b.p['edge'])
    # The lens barrel is a real cylinder; its two trunnions terminate at the
    # two front vanes and never bisect the glass visible from the side.
    for sign in (-1,1):
        b.axle('Cranked spindle from lens to ball joint',(1557+sign*50,0,269),
               (1557+sign*96,-25,268),[(0,10),(.1,10),(.18,6),(.78,6),(.89,9),(1,8)],'copper')
    optics(b,1557,269,51,24)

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
    b.axle('Tapered central sight wire',(1947,0,124),(1947,0,356),
           [(0,6),(.07,4.4),(.16,3.3),(.84,3.3),(.93,4.4),(1,6)],'edge')
    b.oval('Intersection of crosshairs',1947,0,241,10.8,10.8,10.8,'copper')
    for sign in (-1,1):
        x=1947+sign*142
        b.axle('Stepped copper trunnion at the outside bearing',(x,0,242),(x+sign*14,0,242),
               [(0,18),(.12,20),(.29,20),(.40,16),(.60,16),(.72,18),(.90,18),(1,15)],'copper')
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
        dated=ref.copy()
        bpy.context.collection.objects.link(dated)
        dated.name='11 December instrument plate — registered to the same sole'
        dated.data=bpy.data.images.load(str(ART/'concept-instruments-v2.png'))
        dated.data.pack()
        # Switch the coincident photo guides individually in the Outliner.
        ref.hide_viewport=True
        alternate=bpy.data.objects.new('Supplementary three-quarter reference — knight and queen',None)
        bpy.context.collection.objects.link(alternate)
        alternate.empty_display_type='IMAGE'
        alternate.data=bpy.data.images.load(str(ART/'references/2026-12-10-knight-queen/01-three-quarter.png'))
        alternate.data.pack()
        alternate.empty_display_size=2.90
        alternate.rotation_euler.x=math.pi/2
        alternate.location=(0,2.52,.62)
        alternate.empty_image_depth='BACK'
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path,default=ART/'pieces.glb');parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    args.output.parent.mkdir(exist_ok=True,parents=True)
    if args.blend:args.blend.parent.mkdir(exist_ok=True,parents=True)
    build(args.output.resolve(),args.blend.resolve() if args.blend else None)
