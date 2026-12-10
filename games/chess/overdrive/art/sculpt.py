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

    def foot(self,r):
        self.turn('Ground steel shoe',[(402,r-2),(401.7,r-.7),(400.6,r),(389,r),(387,r-.7),(385.7,r-2),(385.7,r-5)],'steel')
        self.turn('Copper activation collar',[(386.5,r-3),(385.8,r-.1),(384.5,r+.2),(375,r+.2),(373.7,r-.7),(373.4,r-3)],'power')
        self.turn('Recess above copper',[(374,r-2),(373.4,r-1),(372.4,r-1),(372,r-3)],'umber')

def pawn(b):
    b.foot(55)
    b.turn('Bell skirt of the battery',[(374,53.5),(372,55),(369,54),(363,50),(353,43),(338,34),(320,27),(306,23),(303,22),(301,18)])
    b.turn('Seat for the charge bead',[(304,19),(302.5,20.5),(300,20.2),(298.5,18.3)])
    b.ell('Porcelain accumulator',132,0,265,39.6,39.6,39.6)
    b.turn('Copper equator on accumulator',[(272,39),(271.1,40.3),(267.4,40.4),(265.6,39.9),(265.3,39.4)],'power')

def horse(b):
    b.foot(66)
    start=set(bpy.context.scene.objects)
    b.shape('Sculpted S curve from shoe to poll',[(374,326,0,63,61),(367,326,0,65,62),(356,326,0,62,57),
        (337,325,0,56,48),(312,327,1,44,37),(285,339,1,34,32),(259,345,0,31,29),(234,343,0,32,28),
        (211,336,0,32,27),(195,325,0,27,24),(181,313,0,16,19),(176,310,0,5,7)])
    # Sections along the bridge of the nose run normal to the sloping facial axis.
    centers=[(237,251,3,7),(242,252,12,13),(251,248,17,15),(261,241,18,17),(275,224,23,19),
             (287,210,28,22),(300,202,34,26),(313,198,33,26),(326,195,25,25),(336,203,13,17),(338,207,3,7)]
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
        b.ell('Satin iris shoulder',287,side*22.6,201,9.0,4.1,7.2,'body',.20)
        b.ell('Dark glass eye',285.8,side*25.8,201.3,6.5,2.8,4.9,'dark',.22)
        b.ell('Copper iris glint',284.3,side*27.2,200.3,2.4,.8,2.5,'steel',.12)
        b.tube('Raised orbital arch',[(277,side*21.6,204,.7),(281,side*25.9,197.7,1.9),(288,side*26.6,195.6,2.4),(294,side*23.9,196.9,1.3),(302,side*21.5,193,.3)])
        b.tube('Cheek ridge',[(260,side*13.8,237,.4),(271,side*16.5,226,1.1),(284,side*17.2,217,.3)])
        b.ell('Nares in the moulded muzzle',245,side*13.4,245,3.8,1.95,5.5,'dark',-.30)
        b.tube('Soft muzzle and mouth seam',[(237.8,side*5,251,.3),(242,side*9.4,256,.8),(251,side*12.7,258,.8),(261,side*13.7,251,.5),(265,side*14.1,246,.2)],'dark')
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
            if face.normal.z < -.12:face.material_index=1

def bishop(b):
    b.foot(64)
    b.turn('Tapered clutch housing',[(374,61),(371,64),(366,63),(361,59),(349,51),(334,43),
          (316,36),(300,32),(282,30),(273,32),(271,36),(269,39),(265,40),(262,38),(260,33)])
    # Each ceramic jaw ends at the *same* sloping cut plane through a continuous
    # ellipsoidal shell. Its copper laminated core remains visible from both faces.
    stations=[(263,28,27,503),(254,36,32,507),(239,49,39,514),(221,55,42,521),
        (200,56,42,529),(178,49,38,536),(157,36,31,543),(140,22,22,549),(126,10,12,554),(120,3,5,556)]
    for sign in (-1,1):
        rows=[]
        for v,r,d,cut in smooth_points(stations,3):
            cx=527+(213-v)*.095
            edge=cut+(11.0 if sign==1 else -11.0)
            a=math.acos(max(-.999,min(.999,(edge-cx)/max(.2,r))))
            if sign==-1: angles=[a+(TAU-2*a)*j/46 for j in range(47)]
            else: angles=[-a+2*a*j/46 for j in range(47)]
            rows.append([b.point(cx+r*C(t),d*S(t),v) for t in angles])
        skin('Split ceramic fin '+str(sign),rows,b.p['body'])
    for j in range(8):
        shift=(j-3.5)*2.8
        b.tube('Copper winding visible in split',[(502+shift,-10,247,1.38),(512+shift,-10,226,1.38),
            (523+shift,-10,198,1.38),(534+shift,-10,171,1.38),(543+shift,-10,151,1.38)],'power')
        # Back of the winding is a real curved cylinder rather than painted stripes.
        b.tube('Return side of the winding',[(502+shift,5,246,1.5),(516+shift,9,215,1.8),(533+shift,8,174,1.7),(543+shift,1,151,1.5)],'copper')

def rook(b):
    b.foot(75)
    b.turn('Piston skirt',[(374,72),(371,74),(366,72),(351,63),(330,58),(311,55),(288,56),(268,55),(256,56)])
    for i,(z,r) in enumerate(((310,66),(289,68),(269,72))):
        b.turn('Steel piston ring '+str(i+1),[(z+2,r-4),(z+1,r-1),(z-.4,r),(z-7,r),(z-8.5,r-1),(z-9,r-4)],'steel')
    b.turn('Turned recess under castle',[(260,60),(258,69),(256,72),(252,72),(250,68)],'navy')
    # Square notches have rounded, polished corners. The battlement is a single
    # continuous bored wall, including the edge of each deep slot and the well.
    count=192
    def top(a):
        s=(a/TAU*6 + 1.0)%1-.5
        t=max(0,min(1,(abs(s)-.175)/.068));t=t*t*(3-2*t)
        return 189+35*(1-t)
    profiles=[(252,68),(250,74),(247,76),(0,76),(1,75),(2,72),(3,62),(4,59),(5,59),(241,59),(243,48)]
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

def queen(b):
    b.foot(75)
    b.turn('Long trumpet skirt',[(374,72),(371,75),(366,75),(356,69),(339,58),(321,49),
           (297,39),(271,32),(245,28),(221,27),(205,29),(198,33),(197,37),(194,40),(189,41),(186,37)])
    rows=[];count=144;teeth=6
    pt=lambda angle:(.5+.5*C(teeth*(angle)))**.70
    for v,r,delta_v,delta_r in [(190,32,0,0),(183,34,1,2.5),(169,36,1.5,7),(151,41,3,11),(138,47,10,12),
                    (136,47,17,17),(135,43,15,16),(143,39,9,10),(159,30,3,5),(169,19,0,0)]:
        row=[]
        for i in range(count):
            a=TAU*i/count;t=pt(a);rr=r+delta_r*t
            row.append(b.point(b.c+rr*C(a),rr*S(a),v-delta_v*t))
        rows.append(row)
    skin('Six drawn flutes of the crown cup',rows,b.p['body'])
    for i in range(teeth):
        a=TAU*i/teeth
        b.ell('Copper ball at crown tip',b.c+64*C(a),64*S(a),116.6,8.4,8.4,8.4,'power')
    b.turn('Bearing under floating pearl',[(158,14),(153,20),(146,19),(136,12),(132,16)],'copper')
    b.ell('Central ceramic accumulator',b.c,0,109.5,25,25,25)
    b.turn('Equator on crown accumulator',[(113.1,24.3),(112.6,25.15),(110.8,25.2),(110.3,24.8)],'copper')

def king(b):
    b.foot(74)
    b.turn('Long glazed drive column',[(374,71),(370,74),(365,73),(348,65),(325,54),(299,44),(273,36),(245,29),(220,25),(194,23),(175,23),(171,27)])
    b.turn('Precision collar below cage',[(173,26),(172,30),(170,31),(167,31),(165,28),(165,24)],'steel')
    # The tool cage is open all the way through. Four swept ribs flare and broaden
    # at each joint, leaving three distinct curved windows in the front elevation.
    for i in range(4):
        a=i*TAU/4
        profile=[(167,20,13,4.0),(163,22,10,3.2),(155,25,7,3.2),(143,30,6.2,3.5),
                 (130,36,7.3,4),(118,44,12,4.4),(111,48,17,4.7),(106,50,22,4)]
        rings=[]
        for v,r,w,d in smooth_points(profile,3):
            rings.append([b.point(b.c+(r+d*C(t))*C(a)-w*S(t)*S(a),(r+d*C(t))*S(a)+w*S(t)*C(a),v) for t in [TAU*j/28 for j in range(28)]])
        skin('Curved rib below cross',rings,b.p['body'])
    b.turn('Reinforced circular truss lip',[(114,46),(112,52),(109,54),(106,55),(104,49),(105,43)],'navy')
    b.turn('Bright steel cap',[(108,53),(107.5,58),(106,59),(98,59),(95.5,55),(94,50),(94,1)],'steel')
    b.turn('Cross socket',[(94.2,11),(93.6,14),(91.8,13),(90.8,9)],'umber')
    coords=[(-7,91),(7,91),(7,62),(31,62),(31,47),(7,47),(7,21),(-8,21),(-8,47),(-37,47),(-37,62),(-8,62)]
    verts=[b.point(b.c+x,y,v) for y in (-7.6,7.6) for x,v in coords];n=len(coords)
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    cross=mesh('Single forged copper cross',verts,faces,b.p['copper'],smooth=False);finish_normals(cross);bevel(cross,1.5)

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

def run(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    colors={'body':clay('ceramic_ivory','F4E9CD',.21,.055,.5),'blue':clay('ceramic_cobalt','192C74',.21,.07,.5),
        'steel':clay('brushed_steel','B5BBC3',.22,.84),'copper':clay('brushed_copper','C68150',.23,.73),
        'power':clay('power','C7804D',.26,.68),'navy':clay('recess','26304B',.28,.37),
        'titanium':clay('underside_of_steel','4B515D',.26,.78),'umber':clay('gasket','392D2A',.28,.55),'dark':clay('eye_glass','191E2C',.16,.22,.52)}
    power=colors['power'].node_tree.nodes['Principled BSDF']
    power.inputs['Emission Color'].default_value=(.85,.17,.025,1);power.inputs['Emission Strength'].default_value=.06
    metadata={}
    MODELS.mkdir(parents=True,exist_ok=True)
    for role,model in zip(ROLES,(pawn,horse,bishop,rook,queen,king)):
        initial=set(bpy.context.scene.objects);model(Workshop(role,colors))
        w=assemble(role,set(bpy.context.scene.objects)-initial,'w')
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
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--blend',type=Path);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    run(args.blend.resolve() if args.blend else None)
