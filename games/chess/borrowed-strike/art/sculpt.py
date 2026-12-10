"""Machinist's chess set. Profile stations are measured on the saved 2172px ImageGen plate."""
import argparse, math, sys
from pathlib import Path
import bpy, bmesh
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

def palette(white):
    def make(name,h,r,m,c=.19):
        return bpy.data.materials.get(name) or clay(name,h,r,m,c)
    return dict(body=make('Honed satin ceramic' if white else 'Midnight blue machine enamel','e4d7bf' if white else '202d44',.28 if white else .24,.17 if white else .49),
        shade=make('Muted satin shoulder' if white else 'Blued steel in shadow','c0b9ab' if white else '17263c',.35,.43),
        dark=make('Blackened steel','24272b',.26,.66), copper=make('Turned satin copper','c68b60',.22,.75),
        edge=make('Freshly milled copper','e4ad7e',.17,.78), glass=make('Polished teal optical glass','416a70',.245,.34,.15),
        deep=make('Glass edge in its cell','193b41',.16,.52),line=make('Steel graduations','4d4743',.29,.57))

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
        return mesh(name,verts,[(j*n+i,j*n+(i+1)%n,((j+1)%q)*n+(i+1)%n,((j+1)%q)*n+i)
                   for j in range(q) for i in range(n)],self.p[material],True)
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
            self.axle('Recessed retainer',(x,y,z),(x,y+side*2.7,z),[(0,r*.68),(.48,r*.73),(1,r*.62)],'edge')
            self.line('Cut screwdriver slot',[(x-r*.30,y+side*2.9,z+r*.17),(x+r*.30,y+side*2.9,z-r*.17)],'line',.94)

def pawn(b):
    b.foot(128)
    half=[(181,326),(151,327),(145,343),(135,355),(119,370),(104,381),
          (93,394),(87,406),(85,428),(83,479),(78,506),(69,521),(68,547),(74,562),
          (116,565),(121,548),(120,532),(119,490),(119,430),(123,414),(132,398),(147,385),(164,377),(181,374)]
    for sign in (-1,1):
        outline=[(181+sign*(x-181),z) for x,z in half]
        b.plate('Arched pedestal of the plumb bob',outline,57,'body',5)
        b.pivot(181+sign*99,535,10,67)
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
    jaw=[(376,326),(396,292),(418,253),(443,223),(470,204),(499,205),(522,224),
         (526,252),(518,273),(508,296),(487,307),(468,306),(434,330),(418,343),
         (411,362),(391,365),(383,357)]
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
    for side in (-1,1):
        b.axle('Flanged gemstone socket',(461,side*40,265),(461,side*48,265),
               [(0,13),(.23,15),(.47,15),(1,12)],'copper')
        b.oval('Optical eye',460,side*48,265,10,5.5,10,'deep')
        b.oval('Pupil reflection',458,side*52,262,3,1.6,3,'deep')
        b.oval('Milled nostril',393,side*23.5,335,5,3.8,8,'dark')
        b.plate('Lower lip of the muzzle',[(382,342),(392,348),(414,332),(428,320),(433,322),
            (425,335),(410,352),(399,359),(388,359),(382,354)],16,'body',2.2,side*14)
        b.line('Split muzzle',[(387,side*22.2,351),(394,side*22.6,353),(408,side*22.6,347),(420,side*21.6,335)],'dark',1.25)
        ear=[(445,229),(432,216),(419,170),(425,169),(456,195),(467,213),(467,224)]
        dx=0 if side==-1 else 28
        b.plate('Tapered, notched ear',[(x+dx,z-(5 if dx else 0)) for x,z in ear],15,'body',2.8,side*22)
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
        b.rod('Direct connecting rod',(512,f*38,462),(572,f*38,331),5.7,'copper')
        b.rod('Lower link',(485,f*37,422),(587,f*37,422),4,'copper')
        b.rod('Curved cheek stay',(524,f*35,256),(511,f*35,309),3,'copper')
    for x,z,r in ((524,257,14),(573,330,14),(512,462,15),(486,421,8),(587,422,8)):
        b.pivot(x,z,r,84 if r>8 else 78)

def bishop(b):
    b.foot(137)
    for sign in (-1,1):
        def flip(points):return [(850+sign*(x-850),z) for x,z in points]
        blade=[(843,109),(828,127),(807,159),(790,194),(785,214),(794,225),(805,239),
              (814,259),(817,278),(834,275),(840,250),(833,233),(823,220),(821,207),
              (823,194),(831,183),(842,176)]
        b.plate('Split pen-nib of the mitre',flip(blade),36,'body',3)
        # Each solid compass leg has an enclosed adjustment slot with a darker
        # lower floor, and its own tapering copper point at the base.
        body=[(823,281),(843,294),(827,351),(805,415),(777,505),(769,515),
              (748,510),(758,466),(771,418),(788,366),(802,322)]
        b.plate('Tapered compass leg',flip(body),34,'body',3.3)
        for f in (-1,1):
            b.plate('Inset adjustment slot',flip([(812,350),(816,352),(816,358),(798,412),(794,413),
                (791,410),(808,353)]),2,'dark',1.8,f*17.4)
        x=lambda q:850+sign*(q-850)
        b.axle('Point in a brass collet',(x(761),0,510),(x(748),0,554),[(0,8),(.11,8),(.18,5),(.90,1.3),(1,.40)],'copper')
        b.pivot(x(782),430,11,45)
    b.pivot(850,282,32,49);b.rod('Axial rod through the mitre',(850,0,105),(850,0,253),5.0,'copper')
    b.oval('Knob over the nib',850,0,96,10.5,10.5,10.5,'copper')
    b.axle('Thrust screw',(756,0,431),(947,0,431),[(0,9),(.026,14),(.048,14),(.06,6),(.92,6),(.944,14),(.975,14),(1,10)],'copper')
    b.axle('Central knurled barrel',(836,0,411),(860,0,411),[(0,11),(.16,14),(.84,14),(1,11)],'copper')
    b.rod('Spindle through the barrel',(790,0,411),(902,0,411),5.8,'copper')
    for i in range(13):
        b.axle('Lead-screw thread',(802+i*7,0,411),(804+i*7,0,411),[(0,5),(.48,7.2),(1,5)],'edge')

def optics(b,x,z,r,depth):
    # The milled cell and glass are double sided, with an actual convex lens at
    # either entrance. The angled iris leaves sit between glass and black barrel.
    frame=((1,0,0),(0,0,1))
    b.hoop('Copper optical cell',(x,0,z),r,frame,[(0,-depth),(.035*r,-depth+.06*r),
        (.035*r,depth-.08*r),(0,depth),(-.21*r,depth),(-.24*r,depth-.08*r),
        (-.24*r,-depth+.08*r),(-.21*r,-depth)],'copper')
    for f in (-1,1):
        y=f*depth
        b.hoop('Black lens mount',(x,y-f*2,z),r*.76,frame,[(0,-3),(0,3.8),(-r*.06,3.8),(-r*.06,-3)],'dark')
        # Subtle colour in the glass retains the recessed iris seen through it.
        # All optical colour is baked into the curved mesh, whose highlights
        # and metallic rim still move with the lighting in the game.
        rows=22;n=64;vertices=[];colours=[];faces=[]
        for j in range(rows+1):
            t=max(.0001,j/rows);rho=r*.705*t
            sag=r*(.068+.133*(1-t*t))
            for i in range(n):
                a=TAU*i/n
                vertices.append(b.point(x+rho*C(a),y+f*(sag-r*.060),z+rho*S(a)))
                # Nine faint sectors imply an underlying iris. A continuous
                # polished surface covers their boundaries right to the bezel.
                flare=.44+.26*C(a-.65)-.19*S(a*2.0+1)
                q=((a+.70*t)%TAU)/(TAU/9)
                shade=.13+.33*(1-t*t)+.38*flare+.095*(q-math.floor(q))
                if .93<t: shade*=.61
                if t<.19: shade*=.54+.12*t/.19
                colours.append((.17*shade**1.35,.47*shade,.50*shade,1))
        for j in range(rows):
            for i in range(n):faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
        lens=mesh('Polished biconvex glass with recessed iris',vertices,faces,b.p['glass'])
        layer=lens.data.color_attributes.new(name='Optical tint',type='BYTE_COLOR',domain='POINT')
        for entry,color in zip(layer.data,colours):entry.color=color
        if not b.p['glass'].node_tree.nodes.get('Polished glass tint'):
            attr=b.p['glass'].node_tree.nodes.new('ShaderNodeVertexColor');attr.name='Polished glass tint'
            attr.layer_name='Optical tint'
            b.p['glass'].node_tree.links.new(attr.outputs[0],b.p['glass'].node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
        for i in range(4):
            a=i*math.pi/2
            xx=x+r*.891*C(a);zz=z+r*.891*S(a)
            b.axle('Slotted retaining screw',(xx,y,zz),(xx,y+f*2.7,zz),
                   [(0,r*.063),(.35,r*.074),(1,r*.057)],'edge',n=20)
            b.line('Slots in lens collar',[(xx-r*.033,y+f*2.9,zz+r*.021),(xx+r*.033,y+f*2.9,zz-r*.021)],'line',.55)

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
    profiles=[
        # Boundary of the frontal pair, from the left lower pier across the
        # sight and back up to the right-hand copper joint.
        [(1485,551,20,20),(1502,522,23,19),(1524,480,22,18),(1538,440,22,18),
         (1548,401,21,17),(1566,360,22,16),(1595,325,24,15),(1625,293,23,14),
         (1647,272,18,12),(1651,268,4,5)],
        # Wide central arch, narrowing to the peak. The front opening below
        # its point remains large enough to expose the circular optic.
        [(1540,550,19,17),(1535,512,24,16),(1525,464,22,15),(1511,418,23,14),
         (1490,366,24,15),(1467,322,23,15),(1457,276,24,15),(1469,232,26,15),
         (1492,195,26,13),(1523,163,24,13),(1559,138,7,9)],
        [(1627,552,20,18),(1607,522,22,18),(1592,478,21,17),(1596,434,16,15),
         (1610,388,17,15),(1636,342,19,16),(1663,299,22,15),(1682,255,16,13),
         (1687,217,14,12),(1680,186,10,9),(1646,151,3,4)]]
    for side in (-1,1):
        for k,stations in enumerate(profiles):
            rows=[]
            for j,(xx,z,w,d) in enumerate(smooth_points(stations,4)):
                t=j/(4*(len(stations)-1)); x=1557+side*(xx-1557)
                base_y=((-43+62*t) if k==0 else (24-17*t if k==1 else 7+27*S(math.pi*t)))
                y=base_y*side
                # The broad vane twists from edge-on at the foot to face-on
                # around the iris, reflecting a ribbon of light across its full surface.
                yaw=side*(.35+.64*S(math.pi*t+.26))
                ring=[]
                for l in range(32):
                    a=l*TAU/32;dx=w*C(a);dy=d*S(a)
                    ring.append(b.point(x+dx*C(yaw)-dy*S(yaw),y+dx*S(yaw)+dy*C(yaw),z))
                rows.append(ring)
            skin('Forged petal of measuring iris',rows,b.p['body'])
            xx,z,_,_=stations[-1];x=1557+side*(xx-1557)
            y=(19 if k==0 else 7)*side
            if k!=1 or side>0:b.oval('Copper fastener at tip',x,y,z,9,10,9,'copper')
    b.turn('Bridging collar under the rotor',[(488,81),(485,85),(474,85),(469,81),(470,72),(480,73)],'body')
    b.axle('Support for iris',(1472,0,269),(1645,0,269),[(0,10),(.1,10),(.12,6),(.88,6),(.90,10),(1,10)],'copper')
    optics(b,1557,269,51,13)

def king(b):
    b.foot(156)
    # Raised pierced drum with three relief windows underneath the stand.
    b.turn('Drum top',[(509,85),(505,91),(498,89),(491,85),(485,82)],'body')
    for i in range(4):
        a=TAU*i/4+math.pi/4
        profile=[(579,126,37),(567,113,36),(551,100,29),(533,90,21),(517,85,19),(501,81,18)]
        rows=[]
        for z,r,w in profile:
            ring=[]
            for j in range(24):
                u=j*TAU/24
                rr=r+10*C(u); tang=w*S(u)
                ring.append(b.point(1947+rr*C(a)-tang*S(a),rr*S(a)+tang*C(a),z))
            rows.append(ring)
        skin('Sloping pillar of pierced drum',rows,b.p['body'])
    # Two upright Y-shaped supports end at the actual horizontal trunnions.
    for sign in (-1,1):
        outline=[(1947,487),(1906,487),(1897,459),(1888,440),(1863,418),(1838,384),(1820,351),
                 (1808,308),(1804,267),(1804,241),(1812,229),(1829,235),(1827,258),(1829,287),
                 (1840,329),(1858,360),(1883,389),(1911,409),(1947,424)]
        b.plate('Fork of the gimballed sight',[(1947+sign*(x-1947),z) for x,z in outline],43,'body',4.4,rounded=True)
    b.turn('Vertical lower bearing',[(426,29),(420,31),(416,24),(410,17),(369,12),(366,24),(354,23)],'copper')
    frame=((1,0,0),(0,0,1))
    b.hoop('Outer blue gimbal',(1947,0,240),123,frame,[(-7,-8),(4,-8),(6,-6),(6,6),(4,8),(-7,8),(-10,6),(-10,-5)],'body')
    y=math.radians(47);tilt=math.radians(-38)
    u=Vector((C(y),S(y),0));v=Vector((0,0,1))
    # Rotate the vertical hoop in its face plane *after* tilting in depth.
    # This gives the diagonal ellipse in the reference through every view.
    def around_view(vec):
        return (vec.x*C(tilt)-vec.z*S(tilt),vec.y,vec.x*S(tilt)+vec.z*C(tilt))
    b.hoop('Tilted bronze ocular ring',(1947,0,240),108,(around_view(u),around_view(v)),
           [(-9,-7),(3,-7),(7,-4),(7,6),(3,9),(-9,9),(-12,5),(-12,-4)],'copper')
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
            layer=obj.data.color_attributes.get('Optical tint')
            if layer:
                glass_slots={idx for idx,m in enumerate(obj.data.materials) if m==p['glass']}
                glass_verts={v for poly in obj.data.polygons if poly.material_index in glass_slots for v in poly.vertices}
                for v in obj.data.vertices:
                    if v.index not in glass_verts:layer.data[v.index].color=(1,1,1,1)
            bb=bmesh.new();bb.from_mesh(obj.data);bmesh.ops.recalc_face_normals(bb,faces=bb.faces);bb.to_mesh(obj.data);bb.free()
            # Preserve the precision of small bores and shoulders. The studio
            # source stays untouched; only the runtime copy is simplified.
            master=obj.copy();master.data=obj.data.copy();master.name='Master '+obj.name
            bpy.context.collection.objects.link(master);master.hide_render=True;master.hide_viewport=True
            mod=obj.modifiers.new('Playing scale','DECIMATE');mod.ratio=.50;bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action='DESELECT')
    for role in ROLES:
        for side in ('w','b'):bpy.data.objects[side+'_'+role].select_set(True)
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True)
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
