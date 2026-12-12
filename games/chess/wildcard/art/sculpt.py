"""Model the six playing-card chessmen against the original ImageGen plate."""
import argparse
import math
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector

ART=Path(__file__).resolve().parent
sys.path.insert(0,str(ART.parents[3]/'packages/chess-table/art'))
from atelier import ball,clay,lathe,mesh,section,skin,smooth_points,stem,share_army_geometry,TAU,C,S

ROLES=('pawn','knight','bishop','rook','queen','king')
CENTERS=(105,300,509,722,954,1183)
BASE=409
K=.00338
DEFAULT=ART.parent/'public/assets/wildcard/atelier/pieces.glb'

def normals(obj):
    m=bmesh.new();m.from_mesh(obj.data);bmesh.ops.recalc_face_normals(m,faces=list(m.faces));m.to_mesh(obj.data);m.free()
def bevel(obj,width):
    bpy.context.view_layer.objects.active=obj
    mod=obj.modifiers.new('Hand eased bevel','BEVEL');mod.width=width*K;mod.segments=3;mod.limit_method='ANGLE'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=obj.modifiers.new('Machined planar normals','WEIGHTED_NORMAL');mod.keep_sharp=True;bpy.ops.object.modifier_apply(modifier=mod.name)

def veneer(material,amplitude):
    # A small band-limited veneer, carried by the GLB with normal mipmapping.
    # Its broad, curving fibres follow the cut and have no screen-space noise.
    size=256
    y,x=np.mgrid[0:size,0:size]
    theta=(x+.5)*TAU/size
    height=(y+.5)*TAU/size
    course=6*theta+2.35*np.sin(2*theta+height)+.82*np.sin(theta-2*height)
    fibre=.52+.28*np.sin(course)+.16*np.sin(2*course+.5*np.cos(height))+.04*np.cos(3*course-height)
    tone=1-amplitude*(1-fibre)
    pixels=np.stack((tone,tone**1.25,tone**1.48,np.ones_like(tone)),axis=-1).astype(np.float32)
    image=bpy.data.images.new('Seamless '+material.name+' veneer',width=size,height=size,alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    tree=material.node_tree
    base=tree.nodes['Principled BSDF'].inputs['Base Color']
    tex=tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.interpolation='Linear'
    mix=tree.nodes.new('ShaderNodeMix');mix.data_type='RGBA';mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1
    inputs={s.identifier:s for s in mix.inputs if s.enabled}
    inputs['B_Color'].default_value=base.default_value
    tree.links.new(tex.outputs['Color'],inputs['A_Color'])
    tree.links.new(next(s for s in mix.outputs if s.enabled),base)

def cabinet_uv(obj):
    mesh=obj.data
    layer=mesh.uv_layers.get('Cabinet cut') or mesh.uv_layers.new(name='Cabinet cut')
    for face in mesh.polygons:
        coords=[mesh.vertices[mesh.loops[i].vertex_index].co for i in face.loop_indices]
        if abs(face.normal.z)>.78:
            uv=[(v.x*1.35+.5,v.y*1.35+.5) for v in coords]
        else:
            uv=[(math.atan2(v.y,v.x)/TAU+.5,v.z*.80+.06) for v in coords]
            us=[p[0] for p in uv]
            if max(us)-min(us)>.5:uv=[(u+1 if u<.5 else u,h) for u,h in uv]
        for index,p in zip(face.loop_indices,uv):layer.data[index].uv=p

class Bench:
    def __init__(self,role,palette):
        self.x=CENTERS[ROLES.index(role)];self.p=palette
    def pos(self,x,y,v):
        return ((x-self.x)*K,y*K,(BASE-v)*K)
    def turn(self,name,rows,mat='body'):
        return lathe(name,[((BASE-z)*K,r*K) for z,r in rows],self.p[mat],80)
    def oval(self,name,x,y,v,rx,ry,rz,key='body',tilt=0):
        return ball(name,self.pos(x,y,v),(rx*K,ry*K,rz*K),self.p[key],44,22,tilt)
    def pipe(self,name,path,key='body'):
        return stem(name,[(*self.pos(x,y,z),r*K) for x,y,z,r in path],self.p[key],samples=4,sides=12)
    def shape(self,name,stations,key='body'):
        return section(name,[((BASE-v)*K,(x-self.x)*K,y*K,rx*K,ry*K) for v,x,y,rx,ry in stations],self.p[key],44,3)
    def plate(self,name,outline,y,depth,key='body',edge=0):
        n=len(outline)
        vertices=[self.pos(x,y+offset,v) for offset in (-depth/2,depth/2) for x,v in outline]
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        obj=mesh(name,vertices,faces,self.p[key],smooth=False);normals(obj)
        if edge:bevel(obj,edge)
        return obj
    def photodiamond(self,name,x,y,v,rx,rz,depth,key):
        vertices=[self.pos(x+dx,y+dy,v+dv) for dx,dy,dv in [(0,0,-rz),(rx,0,0),(0,0,rz),(-rx,0,0),(0,-depth,0),(0,depth,0)]]
        return mesh(name,vertices,[(i,(i+1)%4,4) for i in range(4)]+[((i+1)%4,i,5) for i in range(4)],self.p[key],smooth=False)
    def foot(self,r):
        self.turn('Black polished plinth',[(409,r-6),(408.8,r-2),(406,r),(400,r+1),(391,r),(385,r-3),(381,r-7),(380,r-12)],'black')
        self.turn('Copper lower bezel',[(382,r-12),(382,r-9),(379,r-6),(374,r-6),(369,r-10),(367,r-17)],'copper')
        self.turn('Lower wood bead',[(370,r-14),(369,r-9),(366,r-6),(362,r-7),(359,r-11),(358,r-15)])
    def braid(self,foot,neck,bottom,top,n):
        # Engrave the crossing lines into a *single* polished upper surface.
        # Its curved diamonds must not catch the studio as loose flat triangles.
        rings=[];segments=n*20;levels=32
        for row in range(levels+1):
            t=row/levels;v=bottom-(bottom-top)*t
            radius=neck+(foot-neck)*(1-t)**1.55
            ring=[]
            for j in range(segments):
                a=j*TAU/segments;u=j*n/segments
                line=min(abs((u+t+.5)%1-.5),abs((u-t+.5)%1-.5))
                incision=math.exp(-(line/.058)**2)
                r=radius-1.05*incision
                ring.append(self.pos(self.x+r*C(a),r*S(a),v))
            rings.append(ring)
        skin('Engraved diamond trellis in the polished wood',rings,self.p['body'])
        for direction in (-1,1):
            for i in range(n):
                path=[]
                for j in range(13):
                    t=j/12;a=TAU*(i+direction*t)/n
                    r=neck+(foot-neck)*(1-t)**1.55-.82
                    path.append((self.x+r*C(a),r*S(a),bottom-(bottom-top)*t,.54))
                stem('Fine umber incision',[(*self.pos(x,y,v),w*K) for x,y,v,w in path],self.p['line'],samples=1,sides=6)
        self.turn('Top moulding of the fluted core',[(top+2,neck-1),(top+1,neck+1),(top-2,neck+2),(top-5,neck)])

def pawn(b):
    b.foot(66);b.braid(52,30,360,315,14)
    b.turn('Lotus stem collar',[(318,25),(317,32),(314,34),(309,32),(306,28),(305,25)])
    # Each spoon-shaped petal opens out from the collar and rolls back at its lip.
    for i in range(11):
        a=TAU*i/11
        profile=[(308,20,5,2),(302,26,10,3.8),(293,32,12.7,5.1),(282,39,14.4,5.6),
                 (273,45,14.6,4.7),(267,48,12.7,3.8),(264,50,8.5,2.4),(265,51,2,1)]
        rings=[]
        for v,r,w,d in smooth_points(profile,3):
            twist=a+(308-v)*.0015
            ring=[]
            for j in range(32):
                t=TAU*j/32
                radial=r+d*C(t)-3.4*S(t)**2
                ring.append(b.pos(b.x+radial*C(twist)-w*S(t)*S(twist),radial*S(twist)+w*S(t)*C(twist),v+1.6*S(t)**2))
            rings.append(ring)
        skin('Overlapping spoon-carved lotus petal',rings,b.p['body'])
    b.oval('Polished billiard pearl',105,0,247.5,36.1,36.1,36.1)

def horse(b):
    b.foot(82);b.braid(69,50,360,304,16)
    b.turn('Carved saddle foot',[(305,47),(304,54),(301,59),(294,59),(290,54),(289,47)])
    start=set(bpy.context.scene.objects)
    b.shape('Sculpted neck',[(290,300,0,54,46),(282,297,0,54,43),(268,291,0,48,37),(248,285,0,41,33),
       (225,288,0,37,29),(203,300,0,34,27),(182,316,0,30,25),(164,331,0,26,22),(146,336,0,19,18),(137,339,0,9,12)])
    centers=[(385,246,4,8),(385,239,15.5,18),(378,229,20,20),(370,211,20,18),(359,191,22,18),
       (351,176,25,20),(341,164,29,23),(328,156,27,24),(316,160,20,20),(310,171,8,14)]
    rows=[]
    for x,v,r,depth in smooth_points(centers,4):
        rows.append([b.pos(x-.79*r*C(t),depth*S(t),v+.61*r*C(t)) for t in (TAU*i/44 for i in range(44))])
    skin('Continuous ridge of forehead and muzzle',rows,b.p['body'])
    for side in (-1,1):
        b.oval('Jaw sweeping towards the throat',326,side*15,186,29,16,34,'body',.38)
        b.oval('Bridge above nostril',381,side*11,229,9,9,13,'body',.32)
    solids=sorted(set(bpy.context.scene.objects)-start,key=lambda o:o.name);bpy.ops.object.select_all(action='DESELECT')
    for o in solids:o.select_set(True)
    cast=solids[0];bpy.context.view_layer.objects.active=cast;bpy.ops.object.join();normals(cast)
    cast.name='Single sculpted wooden neck, poll and jaw'
    cast.data.remesh_voxel_size=1.5*K;bpy.ops.object.voxel_remesh()
    mod=cast.modifiers.new('Polish the cheek','SMOOTH');mod.factor=.72;mod.iterations=11;bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in cast.data.polygons:poly.use_smooth=True
    mod=cast.modifiers.new('Polished timber surface','DECIMATE');mod.ratio=.22;bpy.ops.object.modifier_apply(modifier=mod.name)
    for side in (-1,1):
        # Place lids and cheeks directly against the finished casting on both sides.
        def surface(x,v):
            hit,point,_,_=cast.ray_cast(Vector(b.pos(x,side*94,v)),Vector((0,-side,0)))
            if not hit: raise ValueError(f'Facial detail outside the cast at {x}, {v}')
            return point.y/K
        def chased(name,line,mat):
            b.pipe(name,[(x,surface(x,v)+side*rise,v,r) for x,v,rise,r in line],mat)
        ox=0 if side==-1 else 17
        b.shape('Carved folded ear',[(150,328+ox,side*12,8,7),(140,329+ox,side*14,12,8),(127,334+ox,side*15,9.3,6.6),(113,339+ox,side*16,5.5,4.3),(99,342+ox,side*17,.6,.5)])
        b.pipe('Hollow of ear',[(329+ox,side*19,142,.6),(331+ox,side*20,134,2.1),(336+ox,side*20,121,1.9),(341+ox,side*17,104,.3)],'shade')
        orbit=[]
        for i in range(19):
            t=i/18
            x=341+19*t
            mid=170.8+5.4*t
            radius=max(.13,4.1*S(math.pi*t)**.82)
            ring=[]
            for j in range(20):
                a=TAU*j/20;v=mid+radius*S(a)
                ring.append(b.pos(x,surface(x,v)+side*(.6+radius*.65*C(a)),v))
            orbit.append(ring)
        skin('Almond eye in the carved socket',orbit,b.p['shade'])
        b.oval('Dark pupil',351, surface(351,174)+side*2.9,174,3.1,1.3,3.1,'black')
        b.oval('Polished eye highlight',350,surface(350,172.5)+side*3.5,172.5,.9,.49,.82,'trim')
        chased('Overhanging carved upper lid',[(340,170,.2,.6),(346,168.2,.9,1.75),(353,170.3,1,1.95),(359.5,175.8,.4,.7)],'body')
        chased('Lower eyelid',[(342,172,.3,.45),(349,176.8,.75,.9),(356,177.1,.4,.9),(360,176,.3,.4)],'body')
        chased('Ridge of the cheekbone',[(338,171,.2,.5),(344,178,.3,1.7),(355,188,.2,2),(364,201,.2,.7)],'body')
        b.oval('Recessed nostril',385,surface(385,234)+side*.5,234,4.8,1.6,5.5,'shade',.16)
        chased('Edge of the nostril',[(381,230,.2,.65),(385,228.8,.45,1.6),(389,232,.5,1.45),(389,236,.2,.65)],'body')
        chased('Carved lip',[(388,241,.2,.4),(384,244,.2,.8),(378,243,.2,.85),(374,240,.15,.35)],'shade')
    # The broad timber mane continues behind the curling locks and merges
    # their dark roots into the back of the neck.
    b.shape('Full layered tress behind the cheek',[(278,264,0,18,17),(263,258,0,27,23),
        (241,255,0,29,26),(220,258,0,30,29),(196,267,0,28,30),(175,282,0,29,30),
        (154,298,0,27,26),(139,313,0,22,22),(129,324,0,9,16)])
    # The long baroque locks turn *up* at their tips. Their lenticular cross
    # section carries one bright copper ridge and two darker carved striations.
    curves=[[(334,125,17,5),(308,113,22,7),(279,113,23,9),(259,124,20,8),(251,138,10,5)],
       [(321,129,20,6),(301,125,25,9),(279,135,28,13),(251,154,25,15),(231,155,16,11),(222,145,7,5),(226,135,.4,.4)],
       [(305,145,23,5),(284,153,29,10),(259,177,33,16),(232,196,29,16),(213,196,23,13),(204,188,12,8),(207,177,.5,.5)],
       [(296,168,24,5),(279,184,30,11),(261,210,35,16),(239,247,34,18),(219,255,25,18),(207,251,19,14),(201,240,9,8),(204,228,.5,.5)]]
    for n,curve in enumerate(curves):
        rows=[];samples=smooth_points(curve,4)
        line=[[],[]]
        for j,(x,v,w,d) in enumerate(samples):
            before=samples[max(0,j-1)];after=samples[min(len(samples)-1,j+1)]
            tang=Vector((after[0]-before[0],after[1]-before[1])).normalized()
            rows.append([b.pos(x-tang.y*d*C(t),w*S(t),v+tang.x*d*C(t)) for t in (TAU*i/36 for i in range(36))])
            for k,side in enumerate((-1,1)):line[k].append((x+tang.y*d*.52,side*w*.82,v-tang.x*d*.52,max(.3,min(1.4,w*.065))))
        curl=skin('Recurved, broad hand carved mane',rows,b.p['body'])
        if n:
            curl.data.materials.append(b.p['copper'])
            for poly in curl.data.polygons:
                if poly.index>1+int((len(rows)-1)*.84)*36: poly.material_index=1
        for ridge in line:b.pipe('Gold fillet in curl',ridge[::3]+[ridge[-1]],'gold')
    for side in (-1,1):
        for j in range(3):
            b.pipe('Short swept forelock',[(321+j*2,side*(15+j),136,2.1),(331+j*2,side*(18+j*1.3),146,2.7),(337+j*1.8,side*(20+j*.7),156,2.1),(342+j*1.6,side*19,162,.35)])
        b.pipe('Wide copper cheek strap',[(338,side*21,138,2),(326,side*26,158,3),(309,side*29,178,4),(322,side*27,192,3.4),(342,side*22,213,3.2),(359,side*20,229,3)],'copper')
        b.pipe('Noseband',[(359,side*19,230,3),(368,side*19,221,3.5),(377,side*16,215,3.6),(384,side*5,212,3)],'copper')
        b.oval('Bridle rosette rim',309,side*31,179,16,4,16,'gold')
        b.oval('Bridle rosette medallion',309,side*34,179,13.8,2.7,13.8,'copper')
        for ray in range(12):
            a=TAU*ray/12
            b.pipe('Radial hand chased rosette',[(309+4*C(a),side*37,179+4*S(a),.8),(309+11*C(a),side*36.6,179+11*S(a),1.15)],'gold')
        b.oval('Rosette boss',309,side*37,179,3,1.9,3,'gold')
        b.oval('Ring for reins',359,side*21.4,229,6.6,2.2,6.6,'gold')
        b.oval('Centre of rein ring',359,side*23.2,229,3.5,1.1,3.5,'shade')

def bishop(b):
    b.foot(79);b.braid(65,39,360,294,16)
    b.turn('Double collar under the wings',[(294,36),(293,42),(290,44),(283,43),(279,38),(278,36),(276,40),(272,43),(267,40),(266,35)])
    # Outer and inner edges are traced from the first photograph. At the
    # collar the right leaf crosses in front; the window opens only above it.
    left=[(269,468,525,29),(257,462,523,33),(240,454,517,38),(228,449,503,40),
          (216,445,492,41),(202,441,483,40),(182,438,480,38),(163,439,484,35),
          (148,447,490,30),(132,460,496,24),(114,479,502,17),(96,496,508,9),(81,508,510,1)]
    right=[(269,549,477,28),(257,551,464,33),(240,559,483,37),(228,563,498,40),
           (216,568,515,41),(202,572,528,40),(182,574,535,38),(163,572,532,35),
           (148,564,527,30),(132,551,523,24),(115,535,519,16),(101,521,515,9),(94,516,514,1)]
    for k,edges in enumerate((left,right)):
        profile=[]
        for i,(v,outside,inside,ry) in enumerate(edges):
            f=i/(len(edges)-1)
            cy=(1 if k==0 else -1)*(5.5*(1-f)+6*S(math.pi*f))
            profile.append((v,(outside+inside)/2,cy,abs(outside-inside)/2,ry))
        leaf=b.shape('Overlapping spade leaf',profile)
        def surface(x,v):
            hit,p,_,_=leaf.ray_cast(Vector(b.pos(x,-110,v)),Vector((0,1,0)))
            if not hit: raise ValueError(f'Engraving off leaf {k} at {x},{v}')
            return p.y/K
        crest=([(467,260),(461,235),(455,215),(450,196),(443,182),(441,168)] if k==0 else
               [(471,259),(484,247),(501,231),(523,211),(536,197),(548,187),(565,175),(568,162)])
        # Only the crest on the upper side of each carved panel catches light.
        b.pipe('Rolled rim where the leaves cross',
               [(x,surface(x,v)-.35,v,.5 if n in (0,len(crest)-1) else 2.3) for n,(x,v) in enumerate(crest)],'body')
        for u,w in ((.22,.71),(.43,.88),(.85,.33),(.68,.16)):
            cut=[]
            for n,(v,outside,inside,_) in enumerate(edges[1:7]):
                x=outside+(inside-outside)*(u+(w-u)*n/5)
                cut.append((x,surface(x,v)-.18,v,.32 if n in (0,5) else .66))
            b.pipe('Shallow lozenge cut in the leaf',cut,'line')
    b.pipe('Rear setting behind the stone',[(548,13,194,1.65),(534,8,183,1.4),(524,4,179,1.1),(509,1,175,1.1)],'gold')
    b.photodiamond('Suspended four-sided copper diamond',509,-1,175.5,21.5,30.5,14,'copper')

def rook(b):
    b.foot(102);b.braid(92,75,360,294,18)
    b.turn('Wide cardinal collar',[(295,72),(293,84),(288,88),(282,91),(277,92),(273,88),(271,81)])
    # The castle is a square card case. Its front wall runs between two
    # relieved lozenge panels, with a second pair at the rear.
    def block(name,x,y,v,w,d,h,key,edge=3):
        return b.plate(name,[(x-w/2,v-h/2),(x+w/2,v-h/2),(x+w/2,v+h/2),(x-w/2,v+h/2)],y,d,key,edge)
    block('Rounded bottom of the card case',722,0,266,179,128,12,'body',4.2)
    block('Inset silk at the bottom of the empty card well',722,0,258.2,143,98,4,'lining',2.2)
    for sign in (-1,1):
        rail_top=236 if sign==-1 else 216
        block('Carved front or rear case rail',722,sign*54,(267+rail_top)/2,126,13,267-rail_top,'body',3.3)
        block('Dark rebate inside the case rail',722,sign*46.5,(263+rail_top+3)/2,122,2.4,260-rail_top,'lining',.9)
        block('Polished edge of the rail',722,sign*54,rail_top,124,14,4.2,'edge',1.8)
        block('Short side wall',722+sign*80,0,246,14,111,40,'body',3.2)
        block('Lined return inside the short wall',722+sign*71.8,0,246,2.8,100,29,'lining',.9)
        # A tapered rebate exposes two return faces even from the front. Behind
        # the low rail the player sees the well descend to its dark silk lining.
        cheek=[(54,-47,235),(40,47,215),(40,47,258),(48,-47,258)]
        verts=[b.pos(722+sign*(x+thickness),y,v) for thickness in (0,5.5) for x,y,v in cheek]
        walls=[(3,2,1,0),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)]
        inner=mesh('Tapered return into the card well',verts,walls,b.p['edge'],smooth=False)
        normals(inner);bevel(inner,1.3)
        for sy in (-1,1):
            x=722+sign*(76 if sy==-1 else 63)
            top=202 if sy==-1 else 192
            block('Raised and rounded corner of the card case',x,sy*44,(top+266)/2,45,42,266-top,'body',4.8)
            block('Burnished copper tablet surround',x,sy*65.4,top+32,43,5.5,61,'copper',2.9)
            block('Recessed face of the tablet',x,sy*67.9,top+32,36.4,2.6,53.8,'body',2.5)
            b.photodiamond('Embossed lozenge in the corner tablet',x,sy*69.7,top+32,10,17,5,'copper')

def suit(kind):
    if kind=='diamond':return [(0,-1),(.62,0),(0,1),(-.62,0)]
    if kind=='heart':
        points=[]
        for i in range(40):
            a=TAU*i/40
            points.append((S(a)**3,-(13*C(a)-5*C(2*a)-2*C(3*a)-C(4*a))/17))
        return points
    if kind=='club':
        # Continuous silhouette of three lobes, the two cusps and the foot.
        return [(0,-.96),(.29,-.89),(.45,-.66),(.45,-.46),(.37,-.28),(.56,-.37),(.77,-.32),(.91,-.15),(.93,.08),(.81,.31),(.57,.4),(.38,.34),(.21,.17),(.14,.11),(.18,.48),(.34,.75),(.48,.87),(-.49,.87),(-.33,.75),(-.18,.48),(-.14,.11),(-.21,.17),(-.38,.34),(-.57,.4),(-.81,.31),(-.93,.08),(-.91,-.15),(-.77,-.32),(-.56,-.37),(-.37,-.28),(-.45,-.46),(-.45,-.66),(-.29,-.89)]
    if kind=='spade':
        outline=suit('heart');upper=[(x*.89,-v*.82-.10) for x,v in outline]
        return upper
    return []

def queen(b):
    b.foot(81);b.braid(65,47,359,314,16)
    b.turn('Upper collar and neck of the fan',[(316,44),(314,51),(308,55),(303,53),(300,47),(295,43),(284,38),
        (268,32),(243,29),(225,30),(214,34),(206,47),(202,52),(198,53),(194,48)])
    for i in range(12):
        a=TAU*i/12
        b.pipe('Flute carved from fan foot to setting',[(954+44*C(a),44*S(a),300,1),(954+31*C(a),31*S(a),263,1.8),
             (954+29*C(a),29*S(a),234,2.1),(954+34*C(a),34*S(a),214,2.2),(954+48*C(a),48*S(a),201,1)],'body')
    for lane,(degrees,kind) in zip(range(-2,3),((-42,'spade'),(-21,'heart'),(0,'diamond'),(21,'club'),(42,'spade'))):
        a=math.radians(degrees)
        def card(u,t,depth):
            # Separate leaves emerge from a single hinge. The crosswise camber
            # and the splay in depth remain visible from a high playing camera.
            f=(t-12)/122
            y=abs(lane)*(4.5+9.5*f)-8+8.5*f*f+3.4*(u/30)**2+lane*u*.085
            return (954+u*C(a)+t*S(a),y+depth,207+abs(lane)*4.7+u*S(a)-t*C(a))
        stations=[(12,21),(18,25),(54,26.6),(90,28.6),(121,30),(126,29.3),
                  (130.2,27.7),(133,24.5),(134,20.5)]
        rings=[]
        for t,w in stations:
            profile=[(-w+1.5,-4.1),(-.67*w,-4.6),(-.33*w,-4.8),(0,-4.9),
                     (.33*w,-4.8),(.67*w,-4.6),(w-1.5,-4.1),(w,-2.5),
                     (w,2.4),(w-1.5,4.1),(.67*w,4.4),(0,4.6),(-.67*w,4.4),(-w+1.5,4.1),(-w,2.4),(-w,-2.5)]
            rings.append([b.pos(*card(u,t,d)) for u,d in profile])
        leaf=skin('Vaulted playing card '+kind,rings,b.p['body'])
        leaf.data.materials.append(b.p['edge'])
        for i in range(len(rings)-1):
            for j in (7,14): leaf.data.polygons[1+i*len(profile)+j].material_index=1
        def stamp(name,outline,side):
            n=len(outline)
            vertices=[b.pos(*card(u,t,side*d)) for d in (4.4,7.35) for u,t in outline]
            faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
            mark=mesh(name,vertices,faces,b.p['copper'],smooth=False);normals(mark);bevel(mark,.9)
        for side in (-1,1):
            for edge in (-1,1):
                rim=[(*card(edge*u,t,side*4.05),w) for t,u,w in
                     [(24,24.7,.3),(60,26.6,.72),(96,28.2,1.02),(120,29.2,.95),(126,28.8,.7),(130,27.4,.4)]]
                b.pipe('Burnished edge of a single card',rim,'edge')
            center=107
            sx=lane*3.2
            stamp('Copper suit in relief '+kind,[(sx+x*11.8,center-v*13.8) for x,v in suit(kind)],side)
            if kind=='spade':
                stamp('Foot of the spade',[(sx+x,center-v) for x,v in [(-2,3),(2,3),(2.3,9),(5.5,12),(-5.5,12),(-2.3,9)]],side)
    for side in (-1,1):
        for direction in (-1,1):
            b.pipe('Ivory prong folding around the hinge',[(954+direction*55,side*19,198,2),(954+direction*43,side*27,194,5),
                  (954+direction*32,side*34,198,5.8),(954+direction*24,side*40,207,5.3),(954+direction*13,side*32,221,2)])
        b.oval('Gold cabochon bezel',954,side*51,196,19,6,20,'gold')
        rings=[]
        for depth,r,twist in ((0,13,.1),(2,16,0),(6,13,.21),(9,7,0)):
            rings.append([b.pos(954+r*C(a),side*(53+depth),196+1.04*r*S(a)) for a in (TAU*j/10+twist for j in range(10))])
        gem=skin('Faceted garnet at the fan hinge',rings,b.p['ruby'],smooth=False);gem.data.materials.append(b.p['wine'])
        for f in gem.data.polygons:
            if f.index%4==0:f.material_index=1

def king(b):
    b.foot(96);b.braid(83,41,358,219,16)
    b.turn('Double chased collar',[(221,38),(220,44),(217,49),(212,49),(208,44),(204,43),(203,46),(200,48),(195,47),(191,42)])
    for side in (-1,1):
        path=[(193,1183+side*36,13,22),(182,1183+side*42,13.5,24),(165,1183+side*53,14.4,23),
              (146,1183+side*67,16,20),(129,1183+side*78,14.7,18),(119,1183+side*74,14,16),
              (110,1183+side*58,13,14),(98,1183+side*29,10,12),(87,1183+side*8,7,10)]
        b.shape('Carved shoulder of open reliquary',[(v,x,0,w,d) for v,x,w,d in path])
        for face in (-1,1):
            b.pipe('Burnished arris along the reliquary',[(1183+side*25,face*14,191,2.8),(1183+side*38,face*15,170,3.1),
                (1183+side*53,face*13,146,3.8),(1183+side*66,face*12,127,3.5),
                (1183+side*57,face*10,118,3),(1183+side*16,face*6,94,2.6)],'gold')
    # The gold setting is open front and back and tightly follows the crystal.
    for y in (-7,7):
        corners=[(1183,y,99,2.5),(1221,y,143,2.5),(1183,y,185,2.5),(1144,y,143,2.5)]
        for j in range(4):b.pipe('Straight gold facet bezel',[corners[j],corners[(j+1)%4]],'gold')
    verts=[];loops=[]
    # Stagger the star and kite facets on both faces of the rose cut. The
    # thin girdle makes the crystal catch the board light at oblique angles.
    for y,scale,twist in ((-23,.29,.12),(-16,.65,.36),(-5,1,0),(3,1,0),(15,.66,-.32),(22,.29,-.12)):
        loop=[]
        for i in range(8):
            a=(i+twist)*TAU/8
            u,v=S(a),-C(a)
            norm=abs(u)+abs(v)
            loop.append(len(verts));verts.append(b.pos(1183+36.5*scale*u/norm,y,143+41*scale*v/norm))
        loops.append(loop)
    faces=[];tones=[]
    for j in range(len(loops)-1):
        for i in range(8):
            k=(i+1)%8
            faces.extend(((loops[j][i],loops[j][k],loops[j+1][k]),(loops[j][i],loops[j+1][k],loops[j+1][i])))
            light=(i+(1 if j>2 else 0))%8
            tones.extend(((2,0,1,0,0,2,1,0)[light],(0,1,0,2,1,0,2,0)[light]))
    faces.extend((tuple(reversed(loops[0])),tuple(loops[-1])));tones.extend((0,0))
    obj=mesh('Rose-cut clear crystal',verts,faces,b.p['crystal'],smooth=False)
    obj.data.materials.append(b.p['facet']);obj.data.materials.append(b.p['glint'])
    for face,tone in zip(obj.data.polygons,tones):face.material_index=tone
    b.turn('Moulding over the reliquary',[(92,14),(90,21),(87,26),(82,28),(78,25),(75,17),(72,13)],'body')
    b.turn('Brass cross socket',[(76,10),(74,15),(71,16),(69,11)])
    cross=[(-13,70),(11,70),(7,64),(5,43),(18,45),(27,50),(27,26),(19,30),(4,33),(6,15),(10,7),(-14,7),(-10,16),(-8,33),(-23,30),(-32,26),(-32,50),(-24,46),(-8,43),(-9,60)]
    b.plate('Raised cross pattée cut from brass',[(1183+x,z) for x,z in cross],0,17,'gold',3.3)

def build(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    palettes={name:clay(name,color,rough,metal,coat) for name,color,rough,metal,coat in [
        ('body','DEC395',.33,.025,.32),('lacquer','661D1A',.28,.025,.44),('black','211C19',.24,.08,.28),
        ('copper','B26A41',.26,.68,.31),('gold','CE974C',.24,.73,.32),('trim','C1955E',.35,.35,.28),
        ('edge','B58C59',.32,.09,.38),('mahogany edge','65261B',.28,.06,.36),('lining','2C1714',.51,.02,.08),
        ('line','AA865A',.4,.09,.23),('darkline','4C201A',.4,.08,.28),('shade','422622',.27,.07,.29),
        ('ruby','501424',.15,.18,.52),('wine','96313B',.17,.23,.53),('glint','F0EFE5',.105,.48,.56),
        ('crystal','CAD2CB',.13,.37,.56),('facet','71827F',.16,.43,.53)]}
    veneer(palettes['body'],.10);veneer(palettes['lacquer'],.32)
    output=DEFAULT;output.parent.mkdir(parents=True,exist_ok=True)
    master=[]
    if blend:
        workshop=bpy.data.collections.new('Editable carving patterns')
        bpy.context.scene.collection.children.link(workshop)
        workshop.hide_viewport=True;workshop.hide_render=True
    for i,(role,sculpt) in enumerate(zip(ROLES,(pawn,horse,bishop,rook,queen,king))):
        before=set(bpy.context.scene.objects);sculpt(Bench(role,palettes))
        parts=sorted(set(bpy.context.scene.objects)-before,key=lambda o:o.name)
        if blend:
            tray=bpy.data.collections.new(role.title()+' patterns')
            workshop.children.link(tray)
            for part in parts:
                pattern=part.copy();pattern.data=part.data.copy()
                cabinet_uv(pattern)
                pattern.name=role.title()+' / '+part.name
                pattern.location.x+=(CENTERS[i]-660)*K
                tray.objects.link(pattern)
        engraving=next(o for o in parts if o.name.startswith('Engraved diamond trellis'))
        # Keep the radiused grooves of the diamond lattice at close-up quality.
        # Most of the curved sculpture can use fewer triangles at board scale.
        parts.remove(engraving)
        bpy.ops.object.select_all(action='DESELECT')
        for o in parts:o.select_set(True)
        obj=parts[0];bpy.context.view_layer.objects.active=obj;bpy.ops.object.join();normals(obj)
        for part,ratio in ((obj,.22),(engraving,.52)):
            bpy.context.view_layer.objects.active=part
            mod=part.modifiers.new('Tabletop topology','DECIMATE');mod.ratio=ratio
            bpy.ops.object.modifier_apply(modifier=mod.name)
        engraving.select_set(True);obj.select_set(True);bpy.context.view_layer.objects.active=obj
        bpy.ops.object.join();obj.name='w_'+role
        vertices=obj.data.vertices
        bottom=min(v.co.z for v in vertices)
        foot=[v.co for v in vertices if v.co.z<bottom+.03]
        offset=Vector([(max(v[i] for v in foot)+min(v[i] for v in foot))*.5 for i in (0,1)]+[bottom])
        for v in vertices:v.co-=offset
        cabinet_uv(obj)
        # Broad strokes in carved wood follow the length of the piece. They
        # are vertex colours in the GLB and never turn into screen-space noise.
        layer=obj.data.color_attributes.new(name='Wood polish',type='BYTE_COLOR',domain='CORNER')
        for face in obj.data.polygons:
            wooden=obj.data.materials[face.material_index]==palettes['body']
            for index in face.loop_indices:
                q=obj.data.vertices[obj.data.loops[index].vertex_index].co
                angle=math.atan2(q.y,q.x)
                band=.5+.5*math.sin(8*angle+4*q.z+1.65*math.sin(3*angle+3.1*q.z))
                t=(.68+.32*band) if wooden else 1
                layer.data[index].color=(t,t**1.15,t**1.22,1.)
        twin=obj.copy();twin.data=obj.data.copy();twin.name='b_'+role;bpy.context.collection.objects.link(twin)
        for idx,m in enumerate(twin.data.materials):
            if m==palettes['body']:twin.data.materials[idx]=palettes['lacquer']
            elif m==palettes['line']:twin.data.materials[idx]=palettes['darkline']
            elif m==palettes['edge']:twin.data.materials[idx]=palettes['mahogany edge']
        master.extend((obj,twin))
    bpy.ops.object.select_all(action='DESELECT')
    for o in master:o.select_set(True)
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=True,export_yup=True,export_vertex_color='ACTIVE')
    share_army_geometry(output)
    if blend:
        blend.parent.mkdir(parents=True,exist_ok=True)
        for i,role in enumerate(ROLES):
            for side in 'wb':bpy.data.objects[side+'_'+role].location=((CENTERS[i]-660)*K,0 if side=='wb'[i%2] else 1.65,0)
        ref=bpy.data.objects.new('Original ImageGen plate',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept.png'));ref.data.pack();ref.empty_display_size=1320*K
        ref.rotation_euler.x=math.pi/2;ref.location=(0,.7,(BASE-220)*K);ref.empty_image_depth='BACK'
        extra=ref.copy()
        extra.name='Original ImageGen plate, second angle'
        extra.data=bpy.data.images.load(str(ART/'concept-cardsharp-v2.png'));extra.data.pack()
        extra.location.y=2.4;bpy.context.collection.objects.link(extra);extra.hide_set(True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(args.blend.resolve() if args.blend else None)
