"""Model the six playing-card chessmen against the original ImageGen plate."""
import argparse
import math
import sys
from pathlib import Path

import bpy
import bmesh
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
                r=radius-1.6*incision
                ring.append(self.pos(self.x+r*C(a),r*S(a),v))
            rings.append(ring)
        skin('Engraved diamond trellis in the polished wood',rings,self.p['body'])
        for direction in (-1,1):
            for i in range(n):
                path=[]
                for j in range(13):
                    t=j/12;a=TAU*(i+direction*t)/n
                    r=neck+(foot-neck)*(1-t)**1.55-1.1
                    path.append((self.x+r*C(a),r*S(a),bottom-(bottom-top)*t,.69))
                stem('Fine umber incision',[(*self.pos(x,y,v),w*K) for x,y,v,w in path],self.p['line'],samples=1,sides=6)
        self.turn('Top moulding of the fluted core',[(top+2,neck-1),(top+1,neck+1),(top-2,neck+2),(top-5,neck)])

def pawn(b):
    b.foot(66);b.braid(52,30,360,315,14)
    b.turn('Lotus stem collar',[(318,25),(317,32),(314,34),(309,32),(306,28),(305,25)])
    # Nine individually edged overlapping petals support the sphere.
    for i in range(9):
        a=TAU*i/9
        profile=[(307,21,6,2),(301,29,10,3),(291,36,13,4),(279,43,15,4),(269,47,14,4),(263,48,9,3),(262,48,2,1)]
        rings=[]
        for v,r,w,d in smooth_points(profile,3):
            rings.append([b.pos(b.x+(r+d*C(t))*C(a)-w*S(t)*S(a),(r+d*C(t))*S(a)+w*S(t)*C(a),v) for t in (TAU*j/28 for j in range(28))])
        skin('Glazed lotus petal',rings,b.p['body'])
    b.oval('Polished billiard pearl',105,0,247,35.6,35,35.6)

def horse(b):
    b.foot(82);b.braid(69,50,360,304,16)
    b.turn('Carved saddle foot',[(305,47),(304,54),(301,59),(294,59),(290,54),(289,47)])
    start=set(bpy.context.scene.objects)
    b.shape('Sculpted neck',[(290,300,0,54,46),(282,297,0,54,43),(268,291,0,48,37),(248,285,0,41,33),
       (225,288,0,37,29),(203,300,0,34,27),(182,316,0,30,25),(164,331,0,26,22),(146,336,0,19,18),(137,339,0,9,12)])
    centers=[(385,246,3,7),(385,239,14,14),(378,229,19,17),(370,211,20,17),(359,191,22,18),
       (351,176,25,20),(341,164,29,23),(328,156,27,24),(316,160,20,20),(310,171,8,14)]
    rows=[]
    for x,v,r,depth in smooth_points(centers,4):
        rows.append([b.pos(x-.79*r*C(t),depth*S(t),v+.61*r*C(t)) for t in (TAU*i/44 for i in range(44))])
    skin('Continuous ridge of forehead and muzzle',rows,b.p['body'])
    for side in (-1,1):b.oval('Defined cheek and masseter',326,side*14,183,28,14,32,'body',.38)
    solids=sorted(set(bpy.context.scene.objects)-start,key=lambda o:o.name);bpy.ops.object.select_all(action='DESELECT')
    for o in solids:o.select_set(True)
    cast=solids[0];bpy.context.view_layer.objects.active=cast;bpy.ops.object.join();normals(cast)
    cast.name='Single sculpted wooden neck, poll and jaw'
    cast.data.remesh_voxel_size=1.5*K;bpy.ops.object.voxel_remesh()
    mod=cast.modifiers.new('Polish the cheek','SMOOTH');mod.factor=.72;mod.iterations=11;bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in cast.data.polygons:poly.use_smooth=True
    mod=cast.modifiers.new('Polished timber surface','DECIMATE');mod.ratio=.22;bpy.ops.object.modifier_apply(modifier=mod.name)
    for side in (-1,1):
        ox=0 if side==-1 else 17
        b.shape('Carved folded ear',[(150,328+ox,side*12,8,7),(140,329+ox,side*14,11,7),(127,334+ox,side*15,8,6),(113,339+ox,side*16,4.6,4),(99,342+ox,side*17,.6,.5)])
        b.pipe('Hollow of ear',[(329+ox,side*19,142,.6),(331+ox,side*20,134,2.1),(336+ox,side*20,121,1.9),(341+ox,side*17,104,.3)],'shade')
        b.oval('Eyelid',351,side*19,174,10.5,4.8,6.6,'body',-.22)
        b.oval('Glass eye',352,side*23.5,175,6.6,2.1,4.1,'black',-.22)
        b.pipe('Progression of the brow',[(338,side*18,164,.4),(347,side*22.2,168.8,1.8),(354,side*22.6,170.8,2),(360,side*18,173,.5)])
        b.oval('Nostril',386,side*15.3,233.1,4.8,2.1,6,'shade',.14)
        b.pipe('Soft muzzle seam',[(390,side*8.5,241,.3),(386,side*12,245,.75),(379,side*13.4,246,.7),(373,side*12.7,242,.3)],'shade')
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
        skin('Recurved, broad hand carved mane',rows,b.p['body'])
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
    # Profiles intersect only at their roots; diamond is suspended inside a
    # genuine open spade. The outer leaves twist around opposed faces.
    left=[(269,506,17,27),(257,495,25,31),(239,484,30,39),(213,468,29,39),(185,462,24,34),
          (164,460,22,32),(153,462,21.5,29),(134,473,18,24),(112,489,12,16),(95,501,5.6,8),(81,509,.6,1)]
    right=[(269,505,24,31),(255,517,32,36),(237,534,31,40),(215,548,24,39),(188,553,22,34),
           (163,552,22,32),(151,548,18,27),(134,541,14.4,22),(118,532,10,14),(103,523,5.5,7),(94,515,.6,1)]
    for side,profile in enumerate((left,right)):
        b.shape('Sculpted outer spade leaf',[(v,x,(-9 if side==0 else 8)*S(math.pi*i/(len(profile)-1)),rx,ry) for i,(v,x,rx,ry) in enumerate(profile)])
        # Follow the rounded surface itself; a straight stroke inside a
        # curved leaf disappears in the rendered front view.
        for vein in range(3):
            path=[]
            for j,(v,x,rx,ry) in enumerate(profile[:6]):
                phase=j/(len(profile)-1)
                offset=(-1 if side else 1)*(-.72+vein*.42+j*.105)
                px=x+rx*offset
                y=(-9 if side==0 else 8)*S(math.pi*phase)-ry*math.sqrt(max(.08,1-offset**2))-.6
                path.append((px,y,v, .55 if j in (0,5) else .83))
            b.pipe('Angled incisions on the lower leaf',path,'trim')
        path=[]
        for j,(v,x,rx,ry) in enumerate(profile[:8]):
            offset=(-1 if side else 1)*(.68-j*.14)
            py=(-9 if side==0 else 8)*S(math.pi*j/(len(profile)-1))-ry*math.sqrt(1-offset**2)-.7
            path.append((x+rx*offset,py,v,1.8 if 0<j<7 else .7))
        b.pipe('Raised twist along the wing',path,'body')
    b.pipe('Fine setting from the rear of the leaf',[(543,12,201,1.5),(526,4,184,1.3),(508,1,177,1.3)],'gold')
    b.photodiamond('Suspended four-sided copper diamond',509,-1,176,21,30,10,'copper')

def rook(b):
    b.foot(102);b.braid(92,75,360,294,18)
    b.turn('Wide cardinal collar',[(295,72),(293,84),(288,88),(282,91),(277,92),(273,88),(271,81)])
    # The castle is a square card case. Its front wall runs between two
    # relieved lozenge panels, with a second pair at the rear.
    def block(name,x,y,v,w,d,h,key,edge=3):
        return b.plate(name,[(x-w/2,v-h/2),(x+w/2,v-h/2),(x+w/2,v+h/2),(x-w/2,v+h/2)],y,d,key,edge)
    block('Bottom of the card case',722,0,266,179,128,12,'body',3)
    for sign in (-1,1):
        block('Front and back case wall',722,sign*55,248 if sign==-1 else 235,112,11,34,'body',2.4)
        block('Inside lacquered lip',722,sign*55,231 if sign==-1 else 218,110,12,3,'body',.8)
        block('Short side wall',722+sign*80,0,247,11,109,38,'body',2)
        for sy in (-1,1):
            # Rear corner pieces are inset and fractionally taller as on the plate.
            x=722+sign*(76 if sy==-1 else 62)
            block('Vertical corner of the card case',x,sy*44,232 if sy==-1 else 225,45,38,64,'body',3.3)
            block('Copper-framed embossed tablet',x,sy*65,237,42,3,58,'copper',1.8)
            block('Inlaid tablet face',x,sy*67.1,237,34,2,49,'body',1.2)
            b.photodiamond('Carved red-gold lozenge',x,sy*69,238,9,16,3,'copper')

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
    for idx,(degrees,kind) in enumerate(((-42,'spade'),(-21,'heart'),(0,'diamond'),(21,'club'),(42,'spade'))):
        a=math.radians(degrees)
        def local(u,t):
            return (954+u*C(a)+t*S(a),208+abs(idx-2)*4.5+u*S(a)-t*C(a))
        level=abs(idx-2)*5
        rect=[(-26,12),(26,12),(30,124),(29,130),(26,133),(21,134),(-21,134),(-27,133),(-30,130),(-30,124)]
        b.plate('Playing card in the fan', [local(x,t) for x,t in rect],level,6,'body',1.6)
        for face in (-1,1):
            for edge in (-1,1):
                line=[(*local(edge*u,t),) for u,t in [(25,22),(27,83),(29,122),(28.7,128)]]
                b.pipe('Raised bevel of playing card',[(x,level+face*3.1,v,.7) for x,v in line],'trim')
        center=109
        symbol_x=(idx-2)*3.2
        shape=suit(kind)
        if shape:
            for side in (-1,1):
                y=level+side*3.5
                outline=[local(symbol_x+x*11,center-v*13) for x,v in shape]
                b.plate('Raised copper '+kind,outline,y,1.6,'copper',.65)
                if kind=='spade':
                    b.plate('Stem of spade',[local(symbol_x+x,center-v) for x,v in [(-2,3),(2,3),(2.3,9),(5.5,12),(-5.5,12),(-2.3,9)]],y,1.7,'copper',.5)
    for side in (-1,1):
        for direction in (-1,1):
            b.pipe('Curved prong at the pivot of the fan',[(954+direction*51,side*27,199,3),(954+direction*38,side*32,197,5),
                  (954+direction*26,side*34,201,5),(954+direction*16,side*34,210,4),(954+direction*9,side*30,224,1.4)])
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
        b.pipe('Inner gold lining of the reliquary',[(1183+side*25,-14,191,3),(1183+side*38,-15,170,3),
            (1183+side*53,-12,146,3.5),(1183+side*66,-10,127,3),(1183+side*57,-8,118,2.8),(1183+side*16,-4,94,2.8)],'gold')
    # The gold setting is open front and back and tightly follows the crystal.
    for y in (-7,7):
        corners=[(1183,y,99,2.5),(1221,y,143,2.5),(1183,y,185,2.5),(1144,y,143,2.5)]
        for j in range(4):b.pipe('Straight gold facet bezel',[corners[j],corners[(j+1)%4]],'gold')
    verts=[];loops=[]
    for y,s in ((-15,.40),(-8,.80),(0,1.06),(8,.80),(15,.40)):
        loop=[]
        for dx,dv in [(0,-40),(22,-17),(34,0),(19,20),(0,40),(-19,20),(-34,0),(-22,-17)]:
            loop.append(len(verts));verts.append(b.pos(1183+dx*s,y,143+dv*s))
        loops.append(loop)
    faces=[]
    for j in range(len(loops)-1):
        for i in range(8):
            a=loops[j][i];c=loops[j+1][(i+1)%8]
            faces.extend(((a,loops[j][(i+1)%8],c),(a,c,loops[j+1][i])))
    faces.extend((tuple(reversed(loops[0])),tuple(loops[-1])))
    obj=mesh('Faceted rock crystal within the gold setting',verts,faces,b.p['crystal'],smooth=False);obj.data.materials.append(b.p['facet']);obj.data.materials.append(b.p['glint'])
    for face in obj.data.polygons:
        if face.index%5 in (0,3):face.material_index=1
        elif face.index%5==1:face.material_index=2
    b.turn('Moulding over the reliquary',[(92,14),(90,21),(87,26),(82,28),(78,25),(75,17),(72,13)],'body')
    b.turn('Brass cross socket',[(76,10),(74,15),(71,16),(69,11)])
    cross=[(-13,70),(11,70),(7,64),(5,43),(18,45),(27,50),(27,26),(19,30),(4,33),(6,15),(10,7),(-14,7),(-10,16),(-8,33),(-23,30),(-32,26),(-32,50),(-24,46),(-8,43),(-9,60)]
    b.plate('Maltese cross with flared ends',[(1183+x,z) for x,z in cross],0,10,'gold',1.4)

def build(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    palettes={name:clay(name,color,rough,metal,coat) for name,color,rough,metal,coat in [
        ('body','EED8B0',.25,.04,.45),('lacquer','521A20',.25,.04,.46),('black','241F1E',.22,.16,.3),
        ('copper','AC6945',.30,.68,.26),('gold','C49048',.25,.7,.3),('trim','BC9368',.36,.40,.32),
        ('line','947452',.4,.15,.25),('darkline','392022',.41,.10,.25),('shade','40242C',.29,.10,.26),('ruby','4E1521',.14,.20,.53),('wine','962D38',.16,.22,.52),('glint','ECF7F1',.12,.51,.55),('crystal','C2DEDB',.18,.40,.56),('facet','536C77',.16,.47,.54)]}
    output=DEFAULT;output.parent.mkdir(parents=True,exist_ok=True)
    master=[]
    for i,(role,sculpt) in enumerate(zip(ROLES,(pawn,horse,bishop,rook,queen,king))):
        before=set(bpy.context.scene.objects);sculpt(Bench(role,palettes))
        parts=sorted(set(bpy.context.scene.objects)-before,key=lambda o:o.name)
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
        # Broad strokes in carved wood follow the length of the piece. They
        # are vertex colours in the GLB and never turn into screen-space noise.
        layer=obj.data.color_attributes.new(name='Wood polish',type='BYTE_COLOR',domain='CORNER')
        for face in obj.data.polygons:
            wooden=obj.data.materials[face.material_index]==palettes['body']
            for index in face.loop_indices:
                q=obj.data.vertices[obj.data.loops[index].vertex_index].co
                angle=math.atan2(q.y,q.x)
                band=.5+.5*math.sin(11*angle+5*q.z+1.5*math.sin(4*angle+2*q.z))
                t=(.75+.25*band) if wooden else 1
                layer.data[index].color=(t,t**1.15,t**1.22,1.)
        twin=obj.copy();twin.data=obj.data.copy();twin.name='b_'+role;bpy.context.collection.objects.link(twin)
        for idx,m in enumerate(twin.data.materials):
            if m==palettes['body']:twin.data.materials[idx]=palettes['lacquer']
            elif m==palettes['line']:twin.data.materials[idx]=palettes['darkline']
        master.extend((obj,twin))
    bpy.ops.object.select_all(action='DESELECT')
    for o in master:o.select_set(True)
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True,export_vertex_color='ACTIVE')
    share_army_geometry(output)
    if blend:
        blend.parent.mkdir(parents=True,exist_ok=True)
        for i,role in enumerate(ROLES):
            for side in 'wb':bpy.data.objects[side+'_'+role].location=((CENTERS[i]-660)*K,0 if side=='wb'[i%2] else 1.65,0)
        ref=bpy.data.objects.new('Original ImageGen plate',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept.png'));ref.data.pack();ref.empty_display_size=1320*K
        ref.rotation_euler.x=math.pi/2;ref.location=(0,.7,(BASE-220)*K);ref.empty_image_depth='BACK'
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(args.blend.resolve() if args.blend else None)
