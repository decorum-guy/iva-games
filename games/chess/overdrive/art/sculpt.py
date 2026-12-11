"""Overdrive's glazed racing set, sculpted to the preserved 1320px reference plate.

All hand-drawn stations are expressed in the 1320 × 440 working projection of
concept.png. Each foot is separately centered, one unit is one board square.
"""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

ART=Path(__file__).resolve().parent
sys.path.insert(0,str(ART.parents[3]/'packages/chess-table/art'))
from atelier import ball, clay, lathe, mesh, section, skin, smooth_points, stem, TAU, C, S, share_army_geometry

MODELS=ART.parent/'public/assets/overdrive/models'
ROLES=('pawn','knight','bishop','rook','queen','king')
CENTERS=(132,326,528,745,951,1159)
BASE=402
K=.00355
N=80

def finish_normals(obj):
    bm=bmesh.new();bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(obj.data);bm.free()

def bevel(obj,width):
    bpy.context.view_layer.objects.active=obj
    mod=obj.modifiers.new('Radiused machined edges','BEVEL');mod.width=width*K
    mod.segments=3;mod.limit_method='ANGLE';mod.angle_limit=.42
    bpy.ops.object.modifier_apply(modifier=mod.name)
    normal=obj.modifiers.new('Planar face normals','WEIGHTED_NORMAL')
    normal.keep_sharp=True;bpy.ops.object.modifier_apply(modifier=normal.name)

class Workshop:
    def __init__(self,role,palette):
        self.role=role;self.c=CENTERS[ROLES.index(role)];self.p=palette

    def point(self,x,y,v):
        return ((x-self.c)*K,y*K,(BASE-v)*K)

    def turn(self,name,profile,key='body',n=N):
        return lathe(name,[((BASE-z)*K,r*K) for z,r in profile],self.p[key],n)

    def ell(self,name,x,y,v,rx,ry,rz,key='body',tilt=0):
        return ball(name,self.point(x,y,v),(rx*K,ry*K,rz*K),self.p[key],40,20,tilt)

    def tube(self,name,path,key='body'):
        return stem(name,[(*self.point(x,y,v),r*K) for x,y,v,r in path],self.p[key],samples=4,sides=12)

    def shape(self,name,rows,key='body'):
        return section(name,[((BASE-v)*K,(x-self.c)*K,y*K,rx*K,ry*K) for v,x,y,rx,ry in rows],self.p[key],40,3)

    def accumulator(self, v, radius, belt, half_width):
        # Two porcelain shells meet the flush contact. Keep each seam in the
        # silhouette when the board is viewed from above.
        upper = math.asin((belt - half_width - v) / radius)
        lower = math.asin((belt + half_width - v) / radius)
        for name, start, end in [('Upper porcelain hemisphere', -math.pi / 2, upper),
                                 ('Lower porcelain hemisphere', lower, math.pi / 2)]:
            angles = [start + (end - start) * i / 22 for i in range(23)]
            self.turn(name, [(v + radius * S(a), radius * C(a)) for a in angles])
        outer = math.sqrt(radius ** 2 - (belt - v) ** 2)
        self.turn('Rounded copper equator', [
            (belt + half_width + .35, outer - 1.1), (belt + half_width, outer + .25),
            (belt + half_width * .55, outer + .75), (belt - half_width * .55, outer + .75),
            (belt - half_width, outer + .25), (belt - half_width - .35, outer - 1.1),
        ], 'power')

    def foot(self,r):
        self.turn('Ground steel shoe',[(402,r-2),(401.7,r-.7),(400.6,r),(389,r),(387,r-.7),(385.7,r-2),(385.7,r-5)],'steel')
        self.turn('Copper activation collar',[(386.5,r-3),(385.8,r-.1),(384.5,r+.2),(375,r+.2),(373.7,r-.7),(373.4,r-3)],'power')
        self.turn('Recess above copper',[(374,r-2),(373.4,r-1),(372.4,r-1),(372,r-3)],'umber')

def pawn(b):
    b.foot(55)
    b.turn('Bell skirt of the battery',[(374,53.5),(372,55),(369,54),(363,50),(353,43),(338,34),(320,27),(306,23),(303,22),(301,18)])
    b.turn('Seat for the charge bead',[(304,19),(302.5,20.5),(300,20.2),(298.5,18.3)])
    b.accumulator(265, 39.6, 268.6, 2.45)

def horse(b):
    b.foot(66)
    start=set(bpy.context.scene.objects)
    b.shape('Sculpted S curve from shoe to poll',[(374,326,0,63,61),(367,326,0,65,62),(356,326,0,62,57),
        (337,325,0,56,48),(312,327,1,44,37),(285,339,1,34,32),(259,345,0,31,29),(234,343,0,32,28),
        (211,336,0,32,27),(195,325,0,27,24),(181,313,0,16,19),(176,310,0,5,7)])
    # Sections along the bridge of the nose run normal to the sloping facial axis.
    centers=[(233,250,4,7),(240,253,13.2,14),(250,250,18.3,16),(261,242,19.5,18),(275,226,24,20),
             (287,212,29,23),(300,203,34.8,27),(313,198,34,27),(326,195,25,25),(336,203,13,17),(338,207,3,7)]
    rows=[]
    for x,v,rad,depth in smooth_points(centers,4):
        rows.append([b.point(x+.53*rad*C(i*TAU/40),depth*S(i*TAU/40),v+.85*rad*C(i*TAU/40)) for i in range(40)])
    skin('Continuous sculpt of poll, forehead and muzzle',rows,b.p['body'])
    for side in (-1,1):
        b.ell('Masseter and cheek',306.5,side*15.0,212,29,13,28,'body',-.46)
    # Fuse the cheek into the jaw and poll while those large sculpted planes
    # are still isolated. Polishing removes the sphere-to-sphere seam.
    solids=sorted(set(bpy.context.scene.objects)-start,key=lambda o:o.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in solids:o.select_set(True)
    cast=solids[0];bpy.context.view_layer.objects.active=cast;bpy.ops.object.join()
    cast.name='Cast horse head, cheek and drive column'
    finish_normals(cast)
    cast.data.remesh_voxel_size=1.42*K;bpy.ops.object.voxel_remesh()
    polish=cast.modifiers.new('Polish the fused jaw line','SMOOTH');polish.factor=.72;polish.iterations=13
    bpy.ops.object.modifier_apply(modifier=polish.name)
    for poly in cast.data.polygons:poly.use_smooth=True
    reduce=cast.modifiers.new('Continuous porcelain shell','DECIMATE');reduce.ratio=.22
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    for side in (-1,1):
        def surface(x,v):
            hit,point,_,_ = cast.ray_cast(Vector(b.point(x,side*95,v)),Vector((0,-side,0)))
            if not hit: raise ValueError(f'Facial detail outside casting at {x}, {v}')
            return point.y / K

        def relief(name, line, material='body'):
            b.tube(name,[(x,surface(x,v)+side*rise,v,r) for x,v,rise,r in line],material)

        orbit = []
        for i in range(25):
            t=i/24
            x=277+20*t
            middle=204-5.8*t
            half=max(.16,4.9*S(math.pi*t)**.8)
            ring=[]
            for j in range(24):
                angle=TAU*j/24
                v=middle+half*S(angle)
                ring.append(b.point(x,surface(x,v)+side*(.35+2.55*C(angle)),v))
            orbit.append(ring)
        skin('Smoky almond eye opening',orbit,b.p['dark'])
        iris=surface(286.6,201.2)
        b.ell('Metallic grey iris',286.6,iris+side*2.7,201.2,4.1,1.5,4.15,'steel')
        b.ell('Pupil',286.3,iris+side*4.0,201.2,2.25,.62,2.85,'dark')
        b.ell('Silver catchlight',285.2,iris+side*4.6,199.7,.98,.44,1.1,'steel')
        relief('Swept supraorbital brow',[(275,206,-.25,1.0),(279,198.8,-.4,2.55),(285,195.8,-.65,3.65),
                (293,195,-.80,3.3),(299,193.7,-.85,2.55),(307,190.5,-.4,.4)])
        relief('Lower eyelid',[(278,205,.0,.55),(284,206,.3,1.4),(290,204.2,.3,1.25),(296,199.2,.0,.5)])
        relief('Cheek crest around masseter',[(326,191,-.5,.8),(331,204,-1.3,2.9),(328,219,-1.3,3.2),
               (317,230,-.8,1.8),(308,232,-.3,.65)])
        relief('Plane of the nose',[(245,237,-.4,.8),(255,230,-.9,1.9),(268,216,-.9,2.0),(276,207,-.5,.6)])
        nose=surface(244.2,245.9)
        b.ell('Deep nostril',244.2,nose+side*1.1,245.9,3.8,2.15,5.0,'navy',.22)
        relief('Turned nostril lip',[(241,250,.1,.65),(240.7,246.3,.35,1.3),(242.9,241.5,.38,1.6),
               (246,240.2,.25,1.4),(248,242,.12,.55)])
        relief('Soft muzzle and mouth seam',[(240,258,.1,.55),(246,261.3,.25,.95),(252,261.0,.25,1.05),
               (260,254.5,.25,.8),(265,250,.15,.4)],'navy')
        ox=0 if side==-1 else -24
        b.shape('Folded lance ear',[(179,313+ox,side*13,8.5,6.8),(171,310+ox,side*14.5,10,6),
                (157,304+ox,side*15.5,7.6,4.8),(145,299+ox,side*16.5,4.4,3.2),(137,295+ox,side*17,.6,.5)])
        b.tube('Fluted ear cavity',[(307+ox,side*17,173,1),(307+ox,side*20,165,2.6),(303+ox,side*20,154,2.1),(297+ox,side*17.5,142,.3)],'navy')
    # Four steel-backed curved fairings overlap like a sectioned turbine.
    strokes=[[(306,161,22,3),(329,161,25,6),(350,167,23,9),(369,177,20,10),(390,191,12,8),(404,206,.5,.5)],
        [(329,184,23,3),(347,187,26,6),(368,199,25,10),(390,216,17,12),(405,235,8,7),(410,246,.6,.5)],
        [(349,216,23,3),(367,226,25,9),(384,240,23,12),(398,259,16,12),(405,277,7,8),(407,287,.7,.5)],
        [(357,252,20,2),(373,261,23,7),(388,276,22,11),(396,293,15,10),(398,309,6,6),(396,320,.5,.5)]]
    for n,stroke in enumerate(strokes):
        row=[]
        samples=smooth_points(stroke,4)
        for j,(x,v,w,d) in enumerate(samples):
            before=samples[max(0,j-1)];after=samples[min(len(samples)-1,j+1)]
            tangent=Vector((after[0]-before[0],after[1]-before[1])).normalized()
            row.append([b.point(x-tangent.y*d*C(TAU*i/36),w*S(TAU*i/36),v+tangent.x*d*C(TAU*i/36)) for i in range(36)])
        blade=skin('Swept steel mane fairing '+str(n+1),row,b.p['steel'])
        finish_normals(blade);blade.data.materials.append(b.p['titanium'])
        for face in blade.data.polygons:
            if len(face.vertices) == 4 and C(TAU*((face.index-1)%36+.5)/36) > -.04:
                face.material_index=1

def bishop(b):
    b.foot(64)
    b.turn('Tapered clutch housing',[(374,61),(371,64),(366,63),(361,59),(349,51),(334,43),
          (316,36),(300,32),(282,30),(273,32),(271,36),(269,39),(265,40),(262,38),(260,33)])
    # Each lobe has its own traced outer edge, contact face and tip. The taller
    # left tip ends above the winding, the shorter right tip exposes its return.
    left = [(258,490,491,1),(249,482,495,18),(233,475,501,31),(213,472,509,40),
            (195,475,516,42),(177,483,522,38),(156,499,530,29),(139,518,536,17),
            (126,534,541,7),(120,541,542,.8)]
    right = [(263,505,545,21),(255,508,556,32),(238,515,570,39),(217,523,581,43),
             (198,530,585,43),(179,537,582,38),(160,544,574,29),(146,550,566,17),
             (137,556,558,2)]
    for sign, stations in ((-1,left),(1,right)):
        rows = []
        for v, low, high, depth in smooth_points(stations, 3):
            edge = high if sign < 0 else low
            span = max(.5, high - low)
            lip = min(3.0, span * .23)
            angles = [-math.pi / 2 + math.pi * i / 36 for i in range(37)]
            contour = [(edge + sign * (lip + (span-lip) * C(a)), depth * S(a)) for a in angles]
            for i in range(1,18):
                a = math.pi * i / 18
                contour.append((edge + sign * lip * (1-S(a)),depth * C(a)))
            rows.append([b.point(x,y,v) for x,y in contour])
        skin('Left porcelain jaw' if sign < 0 else 'Right porcelain jaw', rows, b.p['body'])

    def bobbin(along, across, y):
        return (521.8 + .364 * along + .931 * across, y, 201.5 - .931 * along + .364 * across)

    # The long axis follows the diagonal in the photograph. Keeping real front
    # and rear bends makes the winding readable from the elevated board cameras.
    core = []
    for along, half_width, depth in [(-55,4,8),(-51,8,18),(-43,8.5,24),
                                    (40,8.5,24),(49,8,21),(55,4,10)]:
        core.append([b.point(*bobbin(along,half_width*C(TAU*i/32),depth*S(TAU*i/32))) for i in range(32)])
    skin('Oxidised spindle inside the jaws',core,b.p['umber'])
    circuit = [(-43,-25),(26,-26),(44,-24),(52,-18),(56,-8),(56,7),(52,18),
               (44,24),(29,26),(-40,25),(-49,21),(-54,12),(-55,0),(-53,-12),(-49,-21)]
    turns = 6
    wire = []
    for i in range(turns * len(circuit) + 1):
        along,y = circuit[i % len(circuit)]
        across = -8.7 + 17.4 * i / (turns * len(circuit))
        wire.append((*bobbin(along,across,y),1.48))
    x,y,v,_ = wire[0]
    wire.insert(0,(x+1.4,-12,v+4,1.5))
    x,y,v,_ = wire[-1]
    wire.append((x-1.6,-12,v+4,1.5))
    b.tube('Continuous six-turn copper winding with both leads',wire,'power')

def rook(b):
    b.foot(75)
    b.turn('Piston skirt',[(374,72),(371,74),(366,72),(351,63),(330,58),(311,55),(288,56),(268,55),(256,56)])
    for i,(z,r) in enumerate(((310,66),(289,68),(269,72))):
        b.turn('Steel piston ring '+str(i+1),[(z+2,r-4),(z+1,r-1),(z-.4,r),(z-7,r),(z-8.5,r-1),(z-9,r-4)],'steel')
    b.turn('Turned recess under castle',[(260,60),(258,69),(256,72),(252,72),(250,68)],'navy')
    # Square notches have rounded, polished corners. The battlement is a single
    # continuous bored wall, including the edge of each deep slot and the well.
    count=240
    def top(a):
        s=(a/TAU*6 + 1.0)%1-.5
        t=max(0,min(1,(abs(s)-.16)/.108));t=t*t*(3-2*t)
        return 189+35*(1-t)
    profiles=[(252,68),(250,74),(247,76),(0,76),(1,75.3),(2,72.8),(3,62.2),(4,59.4),(5,58.8),(239,58.8),(243,54)]
    rings=[]
    for ix,(v,r) in enumerate(profiles):
        row=[]
        for i in range(count):
            a=TAU*i/count
            if ix in (3,4,5,6,7,8):v=top(a)+[4,1.5,.1,.1,1.4,4][ix-3]
            row.append(b.point(b.c+r*C(a),r*S(a),v))
        rings.append(row)
    cap=skin('Cast crenellated cylinder',rings,b.p['body'])
    cap.data.materials.append(b.p['steel'])
    for polygon in cap.data.polygons:
        if polygon.index>0 and (polygon.index-1)//count in (4,5,6):polygon.material_index=1
    b.turn('Recessed crown floor',[(245,57),(243,57),(241,55),(241,1)],'navy')
    b.turn('Inset contact at the bottom of the piston bore',[(241.1,21),(240.4,22),(239.7,21.5),(239.6,18.3),(241,17.8)],'power')

def queen(b):
    b.foot(75)
    b.turn('Long trumpet skirt',[(374,72),(371,75),(366,75),(356,69),(339,58),(321,49),
           (297,39),(271,32),(245,28),(221,27),(205,29),(198,33),(197,37),(194,40),(189,41),(186,37)])
    rows=[];count=144;teeth=6
    pt=lambda angle:(.5+.5*C(teeth*(angle)))**.70
    for v,r,delta_v,delta_r in [(190,32,0,0),(183,34,1,2.5),(169,36,2,7),(153,40,4,12),(141,45,11,15),
                    (139,46,19,18),(137.8,44,17.5,18),(146,38,10,13),(162,28,4,6),(176,16,0,0)]:
        row=[]
        for i in range(count):
            a=TAU*i/count;t=pt(a);rr=r+delta_r*t
            row.append(b.point(b.c+rr*C(a),rr*S(a),v-delta_v*t))
        rows.append(row)
    skin('Six drawn flutes of the crown cup',rows,b.p['body'])
    for i in range(teeth):
        a=TAU*i/teeth
        b.ell('Copper ball at crown tip',b.c+63*C(a),63*S(a),117.8,8.4,8.4,8.4,'power')
    b.turn('Porcelain support beneath pearl',[(176,12),(166,14),(153,15),(146,15),(137,11),(132,11)])
    b.turn('Copper pearl contact',[(134,10),(133,12),(131.5,12),(131,10)],'copper')
    b.accumulator(109.5,25,111.2,1.1)

def king(b):
    b.foot(74)
    b.turn('Long glazed drive column',[(374,71),(370,74),(365,73),(348,65),(325,54),(299,44),(273,36),(245,29),(220,25),(194,23),(175,23),(171,27)])
    b.turn('Precision collar below cage',[(173,26),(172,30),(170,31),(167,31),(165,28),(165,24)],'steel')
    # The tool cage is open all the way through. Four swept ribs flare and broaden
    # at each joint, leaving three distinct curved windows in the front elevation.
    for i in range(4):
        a=i*TAU/4
        profile=[(167,20,18,6.8),(163,22,14.4,5.7),(155,25,10,4.8),(143,30,8.6,4.9),
                 (130,36,10.3,5.6),(118,43,16.3,6.3),(111,47,24,6.3),(106,49,31,5.4)]
        rings=[]
        for v,r,w,d in smooth_points(profile,3):
            rings.append([b.point(b.c+(r+d*C(t))*C(a)-w*S(t)*S(a),(r+d*C(t))*S(a)+w*S(t)*C(a),v) for t in [TAU*j/28 for j in range(28)]])
        skin('Curved rib below cross',rings,b.p['body'])
    b.turn('Reinforced circular truss lip',[(114,46),(112,52),(109,54),(106,55),(104,49),(105,43)],'navy')
    b.turn('Bright steel cap',[(108,53),(107.5,58),(106,59),(98,59),(95.5,55),(94.5,49),(94.5,42),(95.7,39),(98,39)],'steel')
    b.turn('Glazed inset in the steel cap',[(98,42),(97.2,42),(96.4,39),(96,31),(96,1)])
    b.turn('Cross socket',[(96.5,11),(95,14),(92,13),(90.8,9)],'umber')
    b.turn('Rounded seat of the copper cross',[(92,10),(91,10.6),(89.5,10.2),(89.2,8)],'copper')
    coords=[(-7.8,91),(7.8,91),(7.8,62.5),(35,62.5),(35,47.5),(7.8,47.5),(7.8,21),(-7.8,21),(-7.8,47.5),(-35,47.5),(-35,62.5),(-7.8,62.5)]
    verts=[b.point(b.c+x,y,v) for y in (-9.1,9.1) for x,v in coords];n=len(coords)
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    cross=mesh('Single forged copper cross',verts,faces,b.p['power'],smooth=False);finish_normals(cross);bevel(cross,2.2)

def assemble(role,group,side):
    bpy.ops.object.select_all(action='DESELECT')
    parts=sorted((o for o in group if o.name!='Copper activation collar'),key=lambda o:o.name)
    collar=next(o for o in group if o.name=='Copper activation collar')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join()
    body=bpy.context.object;body.name=side+'_'+role+'_surface'
    collar.name=side+'_'+role+'_power_collar'
    for piece in (body,collar):
        finish_normals(piece)
        if len(piece.data.polygons)>1600:
            bpy.context.view_layer.objects.active=piece
            mod=piece.modifiers.new('Board topology','DECIMATE');mod.ratio=.52
            bpy.ops.object.modifier_apply(modifier=mod.name)
    root=bpy.data.objects.new(side+'_'+role,None);bpy.context.collection.objects.link(root)
    body.parent=root;collar.parent=root
    return root

def keep_casting_patterns(collection, role, solids):
    tray = bpy.data.collections.new(role.title() + ' casting patterns')
    collection.children.link(tray)
    for solid in solids:
        pattern = solid.copy()
        pattern.data = solid.data.copy()
        pattern.name = role.title() + ' / ' + solid.name
        tray.objects.link(pattern)
        pattern.location.x += (CENTERS[ROLES.index(role)]-660)*K

def run(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    colors={'body':clay('ceramic_ivory','F4E9CD',.155,.035,.5),'blue':clay('ceramic_cobalt','182971',.15,.055,.55),
        'steel':clay('brushed_steel','B5BBC3',.215,.88),'copper':clay('brushed_copper','C68150',.20,.85),
        'power':clay('power','C7804D',.19,.84),'navy':clay('recess','26304B',.28,.37),
        'titanium':clay('underside_of_steel','353B46',.31,.69),'umber':clay('gasket','392D2A',.28,.55),'dark':clay('eye_glass','191E2C',.16,.22,.52)}
    for finish in ('body','blue'):
        colors[finish].node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value=.095
    power=colors['power'].node_tree.nodes['Principled BSDF']
    power.inputs['Emission Color'].default_value=(.85,.17,.025,1);power.inputs['Emission Strength'].default_value=.06
    metadata={}
    MODELS.mkdir(parents=True,exist_ok=True)
    if blend:
        patterns = bpy.data.collections.new('Casting patterns · enable to edit individual components')
        bpy.context.scene.collection.children.link(patterns)
        patterns.hide_render = True
        patterns.hide_viewport = True
    for role,model in zip(ROLES,(pawn,horse,bishop,rook,queen,king)):
        initial=set(bpy.context.scene.objects);model(Workshop(role,colors))
        solids = set(bpy.context.scene.objects)-initial
        if blend:
            keep_casting_patterns(patterns, role, solids)
        w=assemble(role,solids,'w')
        b=bpy.data.objects.new('b_'+role,None);bpy.context.collection.objects.link(b)
        for obj in w.children:
            twin=obj.copy();twin.data=obj.data.copy();twin.parent=b;twin.name=obj.name.replace('w_','b_',1)
            bpy.context.collection.objects.link(twin)
            for idx,material in enumerate(twin.data.materials):
                if material==colors['body']:twin.data.materials[idx]=colors['blue']
        bpy.ops.object.select_all(action='DESELECT')
        for o in (w,b,*w.children,*b.children):o.select_set(True)
        filepath=MODELS/(role+'.glb')
        bpy.ops.export_scene.gltf(use_selection=True,filepath=str(filepath),export_format='GLB',export_animations=False,
            export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True)
        share_army_geometry(filepath)
        vertices=[(o.matrix_world @ v.co) for o in w.children for v in o.data.vertices]
        coords=[(v.x,v.z,-v.y) for v in vertices]
        lo=[round(min(q[i] for q in coords),6) for i in range(3)]
        hi=[round(max(q[i] for q in coords),6) for i in range(3)]
        triangles=sum(len(p.vertices)-2 for o in w.children for p in o.data.polygons)
        data=filepath.read_bytes()
        metadata[role]={'file':filepath.name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),
                'triangles':triangles,'bounds':{'min':lo,'max':hi,'size':[round(v-u,6) for v,u in zip(hi,lo)]}}
    (MODELS/'manifest.json').write_text(json.dumps({'generator':'art/sculpt.py','source':'Original ImageGen plate, sculpted in Blender',
        'units':'cell=1','triangles':'one deployed figure','models':metadata},indent=2)+'\n')
    if blend:
        blend.parent.mkdir(parents=True,exist_ok=True)
        for j,role in enumerate(ROLES):
            for side in 'wb':
                obj=bpy.data.objects[side+'_'+role];obj.location=((CENTERS[j]-660)*K,0 if side==('wb'[j%2]) else 1.65,0)
        ref=bpy.data.objects.new('Original ImageGen photograph',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept.png'));ref.data.pack();ref.empty_display_size=1320*K
        ref.rotation_euler.x=math.pi/2;ref.location=(0,.7,(BASE-220)*K);ref.empty_image_depth='BACK'
        second = bpy.data.objects.new('Original ImageGen photograph · second angle',None)
        bpy.context.collection.objects.link(second)
        second.empty_display_type='IMAGE'
        second.data=bpy.data.images.load(str(ART/'concept-induction-v2.png'))
        second.data.pack()
        second.empty_display_size=1320*K
        second.rotation_euler=ref.rotation_euler.copy()
        second.location=(0,2.4,ref.location.z)
        second.empty_image_depth='BACK'
        second.hide_set(True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--blend',type=Path);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    run(args.blend.resolve() if args.blend else None)
