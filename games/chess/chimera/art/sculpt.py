"""Chimera: a porcelain figure has a removable upper module in a brass shoe.

The coordinates in the modelling functions trace a 1,400-pixel-wide view of
the preserved concept.png. Blender Z is height and negative Y faces the camera.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

ART = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(ART.parents[3] / 'packages/chess-table/art'))
from atelier import ball, clay, lathe, mesh, section, skin, smooth_points, stem, share_army_geometry, TAU, C, S

ROLES = ('pawn', 'knight', 'bishop', 'rook', 'queen', 'king')
CENTERS = (124, 347, 573, 796, 1032, 1271)
K = .00312
BASE = 444
MOUNT = (BASE-377)*K
DOCK = json.loads((ART/"docking.json").read_text())

def normalise(obj):
    m=bmesh.new();m.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(m,faces=list(m.faces))
    m.to_mesh(obj.data);m.free()
    return obj

def soften(obj,radius):
    bpy.context.view_layer.objects.active=obj
    mod=obj.modifiers.new('Hand-rounded edges','BEVEL');mod.width=radius*K;mod.segments=4
    mod.limit_method='ANGLE';bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=obj.modifiers.new('Flat cheeks retain their reflection','WEIGHTED_NORMAL');mod.keep_sharp=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj

def split_pear(obj,origin,normal,keep_upper,inside):
    obj.data.materials.append(inside)
    m=bmesh.new();m.from_mesh(obj.data)
    result=bmesh.ops.bisect_plane(m,geom=list(m.verts)+list(m.edges)+list(m.faces),dist=.000001,
        plane_co=origin,plane_no=normal,clear_inner=keep_upper,clear_outer=not keep_upper)
    edges=[e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
    result=bmesh.ops.holes_fill(m,edges=edges)
    for f in result['faces']:
        f.smooth=False;f.material_index=1
    bmesh.ops.recalc_face_normals(m,faces=list(m.faces))
    m.to_mesh(obj.data);m.free()
    return soften(obj,.85)

class Bench:
    def __init__(self,role,palette):
        self.x=CENTERS[ROLES.index(role)];self.p=palette
    def pos(self,x,y,v):
        return Vector(((x-self.x)*K,y*K,(BASE-v)*K))
    def turn(self,name,rows,mat='glaze',n=64):
        return lathe(name,[((BASE-z)*K,r*K) for z,r in rows],self.p[mat],n)
    def oval(self,name,x,y,v,rx,ry,rz,key='glaze',tilt=0):
        return ball(name,self.pos(x,y,v),(rx*K,ry*K,rz*K),self.p[key],36,18,tilt)
    def section(self,name,stations,key='glaze'):
        return section(name,[((BASE-v)*K,(x-self.x)*K,y*K,rx*K,ry*K) for v,x,y,rx,ry in stations],self.p[key],52,4)
    def line(self,name,path,key='gold',samples=3):
        return stem(name,[(*self.pos(x,y,v),r*K) for x,y,v,r in path],self.p[key],samples=samples,sides=12)
    def block(self,name,x,y,v,w,d,h,edge,key='glaze'):
        bpy.ops.mesh.primitive_cube_add(size=1,location=self.pos(x,y,v))
        obj=bpy.context.object;obj.name=name;obj.dimensions=(w*K,d*K,h*K)
        bpy.ops.object.transform_apply(location=True,rotation=False,scale=True)
        obj.data.materials.append(self.p[key]);return soften(obj,edge)
    def plate(self,name,outline,y,depth,edge,key='gold'):
        n=len(outline)
        points=[self.pos(x,y+dy,v) for dy in (-depth/2,depth/2) for x,v in outline]
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n)]
        return soften(normalise(mesh(name,points,faces,self.p[key],False)),edge)
    def cast(self,name,path,key='glaze'):
        """Oval, variable-section casting in the X/Z plane; Y is its thickness."""
        points=smooth_points(path,4);rings=[]
        for j,(x,y,v,w,d) in enumerate(points):
            nose=points[min(j+1,len(points)-1)]-points[max(0,j-1)]
            length=max(.001,math.hypot(nose[0],nose[2]));nx=-nose[2]/length;nv=nose[0]/length
            rings.append([self.pos(x+nx*w*C(a),y+d*S(a),v+nv*w*C(a)) for a in (TAU*k/28 for k in range(28))])
        return skin(name,rings,self.p[key])
    def pin(self,name,x,y,v,r,key='gold'):
        self.oval(name+' shadow washer',x,y*.985,v,r*1.12,r*.44,r*1.12,'shade')
        return self.oval(name+' warm raised face',x,y,v,r,r*.49,r,key)

def shoe(b,r=84):
    profile=[(443.6,r-4),(443.4,r-1.6),(441,r),(434,r+.4),(408,r-.8),(399,r-2),(393,r-5),(390,r-12),(388.5,r-23),(388.5,26)]
    for sign in (-1,1):
        rings=[]
        for v,radius in profile:
            ring=[]
            for j in range(45):
                a=-math.pi/2+math.pi*j/44
                x=radius*C(a)+1.08
                # A mortise in each half receives the two halves of the brass key.
                notch=max(0,min(1,(16-x)/3))*max(0,min(1,(410-v)/4))
                y=S(a)*(radius-6.5*notch)
                ring.append(b.pos(b.x+sign*x,y,v))
            rings.append(ring)
        n=45
        vertices=[q for ring in rings for q in ring]
        faces=[tuple(reversed(range(n))),tuple(range((len(rings)-1)*n,len(rings)*n))]
        for i in range(len(rings)-1):
            for j in range(n-1):faces.append((i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j))
        wall=[i*n for i in range(len(rings))]+[i*n+n-1 for i in reversed(range(len(rings)))]
        obj=normalise(mesh('Split ceramic shoulder',vertices,faces+[tuple(wall)],b.p['glaze']))
        obj.data.polygons[-1].use_smooth=False
    b.turn('Heel shadow and fine standing ring',[(444,r-12),(443.9,r-4),(443,r-3),(442,r-4)],'shade')
    b.turn('Bayonet collar',[(390,42),(388.7,51),(386.8,53),(367,52),(364,48),(364,34)],'gold')
    b.turn('Dark gasket below the brass shoe',[(390.8,49),(390,53),(388,53),(387,51)],'shade')
    b.block('Recess behind the ceramic joint',b.x,0,421,2.4,(r-6)*2,44,1,'night')
    for s in (-1,1):
        rings=[]
        # The wide T engages the brass collar. Its narrow shank follows the
        # actual radius of the ceramic shoulder down into the front mortise.
        for v,inside,outside,halfwidth in [(368.2,45,54,18.5),(369.5,45,55.8,20.5),
                (380,45,56.1,20.5),(386.8,45,56.5,20.5),(388.7,49,r-18,20.3),
                (390.2,r-28,r-11,19.5),(391.4,r-20,r-8,11.1),
                (393,r-16,r-4.9,10),(397,r-13,r-2.8,10),(402,r-13,r-2,10),
                (404,r-12,r-2,9.3)]:
            edge=1.6
            rim=[(-halfwidth+edge,inside),(halfwidth-edge,inside),(halfwidth,inside+edge),
                 (halfwidth,outside-edge),(halfwidth-edge,outside),(-halfwidth+edge,outside),
                 (-halfwidth,outside-edge),(-halfwidth,inside+edge)]
            rings.append([b.pos(b.x+x,s*y,v) for x,y in rim])
        key=normalise(skin('Fitted bayonet key with a broad T head',rings,b.p['gold'],False))
        soften(key,.8)
    b.turn('Narrow docking spindle',[(365,25),(363,33),(349,32),(347,27)],'gold')

def pawn(b):
    # The slot climbs across the porcelain and exits at both shoulders. Its
    # axis lies horizontally through the pearl so the two seats see the same
    # diagonal while looking down on the piece.
    centre=(124,0,277)
    normal=Vector((-.92,.04,1)).normalized()
    for upper in (False,True):
        shell=b.oval('Upper pearl' if upper else 'Lower pearl',123,0,284,64,59,71,tilt=-.08)
        split_pear(shell,b.pos(*centre)+normal*((7.7 if upper else -7.7)*K),normal,upper,b.p['biscuit'])
    b.turn('Recessed rotary stem',[(319,13),(311,19),(267,19),(257,13)],'gold')
    x=118
    def axle_height(y):return centre[2]-.92*(x-centre[0])+.04*y
    b.line('Through axle of the split shell',[(x,y,axle_height(y),5.5) for y in (-57,57)])
    for y in (-58,58):
        b.pin('Round pivot seated in the diagonal opening',x,y,axle_height(y),8.4)

def knight(b):
    for name,rows in [('Lower neck shield',[(348,29),(345,43),(340,55),(335,65),(331,67),(328,60),(302,43),(287,33)]),
                      ('Middle neck shield',[(312,37),(309,51),(305,61),(301,64),(296,57),(266,41),(251,33)])]:
        b.turn(name,rows)
    b.section('Curved gorget',[(285,344,0,45,34),(280,345,0,61,38),(275,350,0,65,41),(260,350,0,58,40),
        (241,351,0,50,37),(219,354,0,44,32),(190,354,0,39,29),(161,342,0,34,25),(136,334,0,22,17),(127,327,0,8,7)])
    before=set(bpy.context.scene.objects)
    b.cast('Long facial plane',[(238,0,246,7,9),(249,0,237,17.5,18),(264,0,223,20,22),(278,0,203,22,25),
        (295,0,181,24,25),(310,0,159,27,25),(328,0,145,28,23),(347,0,144,20,19),(354,0,156,9,10)])
    for s in (-1,1):
        b.oval('Cheek mass',325,s*16,187,34,17,30,tilt=.32)
        b.oval('Soft nose',252,s*11,229,20,15,20,tilt=-.32)
        b.oval('Fleshy jaw extending to the mouth',276,s*9,226,32,14,15,tilt=.43)
    pieces=list(set(bpy.context.scene.objects)-before);bpy.ops.object.select_all(action='DESELECT')
    for obj in pieces:obj.select_set(True)
    cast=pieces[0];bpy.context.view_layer.objects.active=cast;bpy.ops.object.join()
    cast.name='One-piece equine head';cast.data.remesh_voxel_size=.0047
    bpy.ops.object.voxel_remesh()
    mod=cast.modifiers.new('Polish the cheek','SMOOTH');mod.factor=.65;mod.iterations=7;bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in cast.data.polygons:poly.use_smooth=True
    for s in (-1,1):
        b.section('Sculpted ear',[(143,320+s*11,s*12,17,10),(128,318+s*13,s*14,15,8),(110,309+s*14,s*16,11,6),(90,297+s*14,s*19,3,2),(88,294+s*14,s*19,.8,.7)])
        b.cast('Recess of ear',[(301+s*14,s*24,101,1,1),(309+s*14,s*24,114,4,1.4),(318+s*13,s*22,130,3,1)],'shade')
        b.oval('Carved almond eye socket',312,s*28.5,164,12,5.3,9,'shade',tilt=.30)
        b.oval('Polished dark eye',312,s*32,164,8.7,3.8,6.6,'eye',tilt=.25)
        b.cast('Long eyebrow',[(290,s*21,170,1.5,1.7),(301,s*28,157,4,3.8),(315,s*30,152,5,6),(331,s*28,146,3.2,3.3),(340,s*22,141,.8,1)])
        b.line('Lower lid',[(298,s*26,170,1),(310,s*30,171,2),(319,s*29,166,1.5)],'glaze')
        b.oval('Open nostril',248,s*24,222,5.3,3.8,8.2,'shade',tilt=-.29)
        b.line('Lip line',[(238,s*12,246,1),(251,s*18,247,1.2),(264,s*23,239,1.6),(278,s*23,231,.7)],'shade')
        b.pin('Head pivot',362,s*36,181,17)
    # A solid sweep ties the overlapping locks to the gorget. The backs taper
    # towards the neck; their crests remain broad enough to see on a fused head.
    b.section('Continuous undercut behind the mane',[(278,389,5,12,16),(266,398,5,22,25),
              (231,400,5,29,30),(196,397,5,31,34),(157,386,5,31,30),(129,365,5,28,25),
              (110,343,5,18,18),(105,337,5,8,7)])
    for x,v,end,drop in [(331,114,400,136),(341,123,421,158),(353,145,434,190),
                         (364,169,438,225),(374,197,433,256),(382,223,419,278)]:
        b.cast('Swept porcelain mane shield',[(x,2,v+17,10,12),(x+18,1,v+2,15,20),
               (end-20,2,v+4,17,25),(end-8,3,(v+drop)/2,15,22),
               (end-3,4,drop-4,9,13),(end-5,5,drop+4,2,4)])
    b.cast('Forelock',[(341,0,129,2,6),(330,0,139,8,15),(312,0,145,8,17),(295,0,156,6,12),(283,0,171,1,2)])

def bishop(b):
    # Widths and the break in the inner edge were traced at these heights
    # on the 1400-pixel front study. The offset in depth keeps the opening
    # visible from the three-quarter board camera.
    def blade(name,profile,sweep):
        rings=[]
        for v,left,right,depth in smooth_points(profile,3):
            # Open the interlocking edges through the middle of the slip. The
            # inward bevel tapers to a thinner wall at both faces of the cast.
            relief=6.5*max(0,min(1,(v-112)/38,(305-v)/36))
            if sweep<0:right-=min(relief,(right-left)*.29)
            else:left+=min(relief,(right-left)*.29)
            mid=(left+right)/2;half=max(.6,(right-left)/2)
            y=sweep*(.35+.65*S(math.pi*max(0,min(1,(v-82)/239))))
            ring=[]
            for j in range(64):
                a=j*TAU/64
                x=math.copysign(abs(C(a))**.81,C(a))
                z=math.copysign(abs(S(a))**.78,S(a))
                edge=x if sweep<0 else -x
                bevel=1-.49*max(0,min(1,(edge-.10)/.82))
                ring.append(b.pos(mid+half*x,y+max(.65,depth)*z*bevel+3*x,v))
            rings.append(ring)
        casting=skin(name,rings,b.p['glaze'])
        casting.data.materials.append(b.p['shade'])
        for face in list(casting.data.polygons)[1:-1]:
            edge=C(TAU*((face.index-1)%64+.5)/64)
            if (edge if sweep<0 else -edge)>.77:face.material_index=1
        return casting
    blade('Front porcelain shell with a raked cutting edge',[
        (310,522,540,15),(295,522,534,13),(280,519,527,12),(260,514,534,18),
        (240,502,547,27),(220,491,561,37),(202,491,574,40),(186,494,582,40),
        (173,500,589,36),(165,503,590,34),(150,509,580,29),(130,521,574,23),
        (110,535,570,16),(91,554,571,8),(82,566,571,2),(80,569,570,.6)],-11)
    blade('Rear shell and diagonal inner bevel',[
        (324,524,618,34),(320,516,625,37),(311,518,623,35),(300,522,620,31),
        (286,541,621,29),(270,552,628,31),(250,567,641,32),(230,578,648,34),
        (210,592,652,35),(191,604,650,32),(175,602,646,27),(161,593,639,25),
        (145,590,631,18),(131,591,620,13),(116,592,606,7),(109,593,596,2),
        (108,594,595,.7)],10)
    b.block('Square brass plug',573,0,344,40,44,40,2,'gold')

def rook(b):
    def radius_to_edge(angle,width,depth,corner):
        # A ray through the centre intersects a rounded rectangular footprint.
        ca,sa=abs(C(angle)),abs(S(angle))
        low,high=0,math.hypot(width,depth)
        for _ in range(17):
            radius=(low+high)*.5
            qx,qy=ca*radius-width+corner,sa*radius-depth+corner
            distance=math.hypot(max(qx,0),max(qy,0))+min(max(qx,qy),0)-corner
            if distance>0:high=radius
            else:low=radius
        return (low+high)*.5

    # A single surface runs from the round foot into the square gallery and
    # returns down the open shaft. No overlapping lip cuts across the facade.
    levels=[(350,31,31,31),(347,52,52,52),(340,71,68,65),(332,81,73,67),
            (327,82,73,67),(321,77,69,65),(307,71,63,61),(279,65,58,56),
            (262,65,57,51),(245,69,57.5,43),(233,74,58,32),(225,78,59,23),
            (218,82,60,15),(214,86,62,10),(210,88,64,8),(185,88,64,8),
            (181,85,61,7),(180,62,45,6),(180,42,35,5),(183,39,32,4),
            (198,38,31,4),(212,36,29,4),(224,34,27,4)]
    rings=[]
    for v,w,d,r in levels:
        row=[]
        for j in range(96):
            a=TAU*j/96
            radius=radius_to_edge(a,w,d,r)
            row.append(b.pos(796+radius*C(a),radius*S(a),v))
        rings.append(row)
    gallery=skin('Socket, parapet and hollow gallery in one casting',rings,b.p['glaze'])
    gallery.data.materials.append(b.p['shade'])
    for face in list(gallery.data.polygons)[1+19*96:]:face.material_index=1
    gallery.data.polygons[-1].use_smooth=False
    for sx in (-1,1):
        for sy in (-1,1):
            top=124 if sy>0 else 161
            # Keep the merlon faces inset from the gallery wall, including
            # below the parapet where two coplanar faces would shimmer.
            b.block('Corner merlon',796+sx*61,sy*43,(top+194)/2,46,36,194-top,6.4)
    b.block('Raised rear wall of the gallery',796,50,174,84,21,35,3.2)
    for sy in (-1,1):
        b.line('Transverse locking pin',[(749,sy*59,262,5.5),(842,sy*59,262,5.5)],'copper',1)
        for x in (751,837):
            b.line('Foot of the pin',[(x,sy*39,262,5),(x,sy*59,262,5)],'copper',1)
            b.pin('Copper pin head',x,sy*61,262,7.5,'copper')

def queen(b):
    b.turn('Gadrooned flower socket',[(350,30),(347,49),(342,61),(336,66),(331,65),(325,58),(321,58),(316,65),
        (312,65),(305,57),(298,53),(280,50),(267,52),(263,57),(256,59),(250,54),(244,45),(237,34)])
    b.turn('Brass column supporting the flower centre',[(224,14),(218,17),(213,17),
            (181,17),(178,16.3),(177.2,10),(170,10),(163,13)],'gold')
    b.oval('Polished central bud',1036,0,149,22,22,22,'gold')
    b.turn('Porcelain cup beneath the five petals',[(251,40),(247,51),(238,53),
            (228,51.5),(219,49),(215,45),(215,40),(219,32),(221,16)])

    def petal(name,rows,slope,dish):
        # Every station traces the left and right contour of a particular
        # petal on the photograph. The midrib bows radially outward in depth
        # while the rolled margins turn back into the flower.
        rings=[]
        for v,left,right,y,w in smooth_points(rows,4):
            mid=(left+right)*.5
            half=max(.65,(right-left)*.5)
            row=[]
            for j in range(48):
                a=j*TAU/48;u=C(a)
                rolled=dish*(1-u*u)*min(1,half/24)
                row.append(b.pos(mid+half*u,y+(half*u)*slope+rolled+max(.65,w)*S(a),v))
            rings.append(row)
        return skin(name,rings,b.p['glaze'])

    petal('Tall rear tepal',[(245,1003,1063,23,10),(224,989,1077,27,12),
          (191,986,1083,39,13),(164,992,1080,49,11),(140,1000,1073,59,9),
          (116,1009,1065,63,8),(94,1020,1051,65,6),(83,1033,1041,67,3),
          (81,1036,1038,67,1)],0,16)
    petal('Overturned left tepal',[(247,989,1041,0,9),(224,975,1032,5,11),
          (200,954,1012,8,13),(181,941,1001,11,13),(163,932,988,13,11),
          (149,929,972,16,10),(138,932,951,19,7),(134,935,943,21,3.8)],
          .64,12)
    petal('Overturned right tepal',[(247,1029,1078,0,9),(227,1042,1092,5,12),
          (205,1057,1107,8,13),(185,1069,1122,13,12),(170,1081,1135,16,10),
          (158,1098,1142,19,8),(152,1115,1137,21,5),(150,1125,1130,22,2.5)],
          -.64,12)
    petal('Folded front left tepal',[(248,980,1035,-27,8),(239,979,1034,-31,10),
          (225,973,1031,-39,12),(209,964,1026,-45,13),(195,956,1019,-49,12),
          (183,954,1009,-51,10),(175,961,998,-52,8),(171,971,988,-52,5),
          (170,978,982,-51,2)],-.48,-12)
    petal('Folded front right tepal',[(248,1031,1080,-27,8),(239,1033,1083,-32,10),
          (225,1037,1092,-40,12),(211,1044,1101,-46,13),(200,1055,1106,-50,12),
          (191,1068,1108,-52,10),(186,1081,1105,-53,7),(184,1092,1098,-52,3)],
          .48,-12)


def king(b):
    b.turn('Column shoe',[(350,30),(347,52),(343,64),(334,78),(329,83),(324,82),(318,73),(314,58),(309,43)])
    b.turn('Gold spindle visible through the four channels',[(323,15),(317,18),(283,13),(251,13),(177,13),(139,12),(124,15)],'gold')
    for i in range(4):
        a=math.pi/4+i*math.pi/2
        rings=[]
        for v,r,w,d in smooth_points([(319,42,27,18),(312,42,29,18),(296,33,25,17),(270,27,20,16),(243,24,17,14),
            (215,26,17,14),(187,31,20,16),(161,40,25,17),(144,49,26,15),(137,49,27,16)],4):
            rings.append([b.pos(b.x+(r+d*S(t))*C(a)-w*C(t)*S(a),(r+d*S(t))*S(a)+w*C(t)*C(a),v) for t in (j*TAU/32 for j in range(32))])
        skin('Flared porcelain quarter',rings,b.p['glaze'])
    for side in (-1,1):
        # The two porcelain cheeks flare around a longitudinal opening. At
        # playing height that channel gives the brass spindle a visible edge.
        levels=[(152,54,24),(147,69,20),(141,80,14),(135,82,12),
                (130,79,12),(125,67,13),(122,48,13),(121,30,12)]
        rings=[]
        for height,radius,clearance in levels:
            arc=[]
            for j in range(45):
                a=-math.pi/2+math.pi*j/44
                arc.append(b.pos(b.x+side*(clearance+(radius-clearance)*C(a)),radius*S(a),height))
            rings.append(arc)
        lip=normalise(skin('One split half of the capital',rings,b.p['glaze']))
        soften(lip,1.3)
    for height,radius in [(237,51),(119,32)]:
        b.turn('Machined lock band',[(height+13,radius-3),(height+11,radius),(height+7,radius+1),(height-8,radius+1),(height-12,radius-1)],'gold')
        for s in (-1,1):
            for x in (-.68,.68):
                xx=b.x+x*radius
                b.pin('Removable lock-band fastener',xx,s*radius*.78,height,7)
    b.plate('Cast cross',[(1249,10),(1284,10),(1283,47),(1322,46),(1324,73),(1281,72),(1281,109),
        (1252,109),(1252,73),(1210,75),(1210,47),(1250,47)],0,24,4.2)

def bridge(b):
    shoe(b,87)
    for sign in (-1,1):
        a=b.x+sign*DOCK['headOffset']/K
        b.cast('Splayed ceramic ankle',[(b.x+sign*15,0,365,13,19),(b.x+sign*29,0,358,16,19),
            (b.x+sign*49,0,343,15,20),(a,0,334,15,17)])
        b.cast('Polished fork strut',[(b.x+sign*14,-11,364,4,5),(b.x+sign*32,-13,353,5,5),(a,-12,337,5,4)],'gold')
        spec=[(337,15),(335,20),(331,21),(325,20),(323,16)]
        lathe('Fork collar',[((BASE-v)*K,r*K) for v,r in spec],b.p['gold'],48,center=((a-b.x)*K,0))
    b.pin('Common fork pivot',b.x,-24,359,9)

def join_parts(parts,name):
    bpy.ops.object.select_all(action='DESELECT')
    parts=sorted(parts,key=lambda o:o.name);obj=parts[0]
    for part in parts:part.select_set(True)
    bpy.context.view_layer.objects.active=obj;bpy.ops.object.join();obj.name=name
    normalise(obj);mod=obj.modifiers.new('Board topology','DECIMATE');mod.ratio=.38
    bpy.ops.object.modifier_apply(modifier=mod.name);return obj

def finish_pair(name,make,p,offset=0,cabinet=None):
    before=set(bpy.context.scene.objects);make()
    parts=set(bpy.context.scene.objects)-before
    if cabinet is not None:
        tray=bpy.data.collections.new(name+' • editable porcelain and fittings');cabinet.children.link(tray)
        role=name.split('-')[0]
        x=(CENTERS[ROLES.index(role)]-700)*K if role in ROLES else -2.6
        for part in sorted(parts,key=lambda obj:obj.name):
            blank=part.copy();blank.data=part.data.copy();blank.name=name+' / '+part.name
            blank.location.x+=x;tray.objects.link(blank)
    light=join_parts(parts,'w_'+name)
    if offset:
        for v in light.data.vertices:v.co.z-=offset
    dark=light.copy();dark.data=light.data.copy();dark.name='b_'+name;bpy.context.collection.objects.link(dark)
    for i,m in enumerate(dark.data.materials):
        if m==p['glaze']:dark.data.materials[i]=p['aubergine']
        if m==p['shade']:dark.data.materials[i]=p['night']
        if m==p['biscuit']:dark.data.materials[i]=p['stoneware']
    return light,dark

def build(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    p={name:clay(name,c,r,m,coat) for name,c,r,m,coat in [('glaze','E7CCAF',.28,.025,.30),('aubergine','443653',.29,.045,.30),
        ('biscuit','9C7D57',.38,0,.12),('stoneware','A38A74',.43,0,.12),
        ('gold','BD944E',.27,.83,.3),('copper','AC6D54',.24,.74,.3),('shade','8D7458',.30,.035,.23),('night','201727',.32,.08,.23),('eye','231D28',.16,.11,.46)]}
    output=ART.parent/'public/assets/chimera/atelier/pieces.glb';output.parent.mkdir(parents=True,exist_ok=True)
    cabinet=bpy.data.collections.new('Editable slip castings') if blend else None
    full=[];soles=list(finish_pair('shoe',lambda:shoe(Bench('pawn',p)),p,cabinet=cabinet))
    for role,make in zip(ROLES,(pawn,knight,bishop,rook,queen,king)):
        b=Bench(role,p)
        pair=finish_pair(role+'-head',lambda:make(b),p,MOUNT,cabinet)
        for side,head,sole in zip('wb',pair,soles):
            root=bpy.data.objects.new(side+'_'+role,None);bpy.context.collection.objects.link(root)
            base=sole.copy();base.name=side+'_'+role+'-shoe';bpy.context.collection.objects.link(base);base.parent=root
            head.parent=root;head.location.z=MOUNT;full.append(root)
    links=finish_pair('bridge',lambda:bridge(Bench('pawn',p)),p,cabinet=cabinet)
    for sole in soles:bpy.data.objects.remove(sole,do_unlink=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True)
    share_army_geometry(output)
    if blend:
        blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.context.scene.collection.children.link(cabinet);cabinet.hide_viewport=True;cabinet.hide_render=True
        for root in full:
            side,role=root.name.split('_');i=ROLES.index(role)
            root.location=((CENTERS[i]-700)*K,0 if side=='wb'[i%2] else 1.6,0)
        for i,obj in enumerate(links):obj.location=(3,i*1.6,0)
        ref=bpy.data.objects.new('Original ImageGen plate',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept.png'));ref.data.pack();ref.empty_display_size=1400*K
        ref.rotation_euler.x=math.pi/2;ref.location=(0,.7,(BASE-233)*K);ref.empty_image_depth='BACK'
        second=ref.copy();second.name='Oblique study of the same porcelain castings'
        second.data=bpy.data.images.load(str(ART/'references/2026-12-12-slipcast/02-oblique.png'));second.data.pack()
        second.location.y=1.1;bpy.context.collection.objects.link(second);second.hide_set(True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(args.blend.resolve() if args.blend else None)
