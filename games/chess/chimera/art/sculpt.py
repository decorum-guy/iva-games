"""Chimera: a porcelain figure has a removable upper module in a brass shoe.

The coordinates in the modelling functions trace a 1,400-pixel-wide view of
the preserved concept.png. Blender Z is height and negative Y faces the camera.
"""
import argparse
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

def split_pear(obj,origin,normal,keep_upper):
    m=bmesh.new();m.from_mesh(obj.data)
    result=bmesh.ops.bisect_plane(m,geom=list(m.verts)+list(m.edges)+list(m.faces),dist=.000001,
        plane_co=origin,plane_no=normal,clear_inner=keep_upper,clear_outer=not keep_upper)
    edges=[e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
    result=bmesh.ops.holes_fill(m,edges=edges)
    for f in result['faces']:f.smooth=False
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
                ring.append(b.pos(b.x+sign*(radius*C(a)+1.08),radius*S(a),v))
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
    for s in (-1,1):
        rings=[]
        for v,y,width in [(379,54,12),(386,57,12),(390,77,11),(395,84.8,10),(401,86,10)]:
            rings.append([b.pos(b.x+dx,s*(y+dy),v) for dx,dy in [(-width,-2),(width,-2),(width,2),(-width,2)]])
        key=normalise(skin('Square brass tongue following the shoulder',rings,b.p['gold'],False));soften(key,1.)
    b.turn('Narrow docking spindle',[(365,25),(363,33),(349,32),(347,27)],'gold')

def pawn(b):
    for upper in (False,True):
        shell=b.oval('Upper pearl' if upper else 'Lower pearl',123,0,284,64,59,71,tilt=-.08)
        normal=Vector((-.55,0,1)).normalized()
        split_pear(shell,b.pos(124,0,291)+normal*((4.8 if upper else -4.8)*K),normal,upper)
    b.turn('Recessed rotary stem',[(317,16),(311,24),(266,24),(263,13)],'gold')
    for s in (-1,1):b.pin('Diagonal axle',126,s*60,291,8.4)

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
        b.oval('Eye',312,s*29,164,10.2,5.1,7.8,'eye',tilt=.25)
        b.cast('Long eyebrow',[(290,s*21,170,1.5,1.7),(301,s*28,157,4,3.8),(315,s*30,152,5,6),(331,s*28,146,3.2,3.3),(340,s*22,141,.8,1)])
        b.line('Lower lid',[(298,s*26,170,1),(310,s*30,171,2),(319,s*29,166,1.5)],'glaze')
        b.oval('Open nostril',248,s*24,222,5.3,3.8,8.2,'shade',tilt=-.29)
        b.line('Lip line',[(238,s*12,246,1),(251,s*18,247,1.2),(264,s*23,239,1.6),(278,s*23,231,.7)],'shade')
        b.pin('Head pivot',362,s*36,181,17)
    for i,(x,v,end,drop) in enumerate([(330,110,400,123),(351,114,425,151),(361,133,437,186),(371,154,439,221),(380,177,433,252),(383,205,421,277)]):
        b.cast('Overlapping curved porcelain lock',[(x,5,v+13,5,8),(x+18,5,v-2,13,20),(end-16,4,v+3,14,20),
            (end-5,3,(v+drop)/2,11,15),(end,3,drop,2,4),(end-3,3,drop+4,.7,1)])
    b.cast('Forelock',[(341,0,129,2,6),(330,0,139,8,15),(312,0,145,8,17),(295,0,156,6,12),(283,0,171,1,2)])

def bishop(b):
    b.section('Ascending left blade',[(322,530,0,9,16),(315,534,0,19,27),(297,536,0,20,29),(276,526,0,23,32),(247,523,0,29,39),
        (220,528,0,37,43),(196,541,0,44,39),(168,548,0,37,32),(141,550,0,23,25),(113,557,0,12,17),(88,565,0,5,8),(81,569,0,1,2)])
    b.section('Rising right blade',[(324,572,0,56,35),(319,573,0,54,34),(303,574,0,41,35),(276,583,0,40,39),(244,602,0,35,41),
        (218,617,0,34,37),(192,622,0,29,33),(164,616,0,23,25),(137,606,0,14,20),(115,596,0,6,9),(109,593,0,1.3,2)])
    b.block('Square brass plug',573,0,344,40,44,40,2,'gold')

def rook(b):
    b.turn('Flaring socket body',[(350,30),(347,52),(339,73),(332,81),(327,82),(321,77),(307,71),(279,65),
        (262,65),(245,69),(229,78),(220,82),(207,85),(196,80)])
    b.block('Horizontal square gallery',796,0,205,179,128,40,9)
    for sx in (-1,1):
        for sy in (-1,1):
            b.block('Rounded square merlon',796+sx*61,sy*44,167 if sy==1 else 185,49,46,87 if sy==1 else 60,8)
    b.block('Front parapet',796,-43,202,130,38,34,4)
    for sx in (-1,1):b.block('Rear gallery shoulders',796+sx*47,43,173,35,38,46,3.8)
    b.block('Lintel over the socket',796,43,152,105,38,11,3.2)
    b.block('Inset floor in the open rear socket',796,45,190,84,38,15,2.4,'shade')
    b.block('Recessed cavity behind the slot',796,59,172,78,6,33,2,'night')
    for sy in (-1,1):
        b.line('Transverse locking pin',[(749,sy*71,262,5.5),(842,sy*71,262,5.5)],'copper',1)
        for x in (751,837):b.pin('Copper pin head',x,sy*71,262,7.5,'copper')

def queen(b):
    b.turn('Gadrooned flower socket',[(350,30),(347,49),(342,61),(336,66),(331,65),(325,58),(321,58),(316,65),
        (312,65),(305,57),(298,53),(280,50),(267,52),(263,57),(256,59),(250,54),(244,45),(237,34)])
    b.turn('Central brass stem',[(249,14),(240,17),(213,17),(208,12),(176,10),(164,13)],'gold')
    b.oval('Polished central bud',1036,0,149,22,22,22,'gold')
    for angle,tipr,top,w in [(0,111,150,37),(math.pi,102,134,37),(math.pi/2,80,81,37),(-.83,91,179,43),(-2.31,93,172,44)]:
        rows=[(251,33,18,8),(top+(251-top)*.80,44,w*.82,14),(top+(251-top)*.57,57,w,16),(top+(251-top)*.33,tipr*.79,w*.94,14),(top+11,tipr*.92,w*.52,8),(top,tipr,1.3,1.2)]
        rings=[]
        for v,r,width,depth in smooth_points(rows,4):
            ring=[]
            for j in range(32):
                phi=j*TAU/32;offset=width*C(phi)
                radial=r+depth*S(phi)-6*(offset/max(1,width))**2
                ring.append(b.pos(b.x+radial*C(angle)-offset*S(angle),radial*S(angle)+offset*C(angle),v))
            rings.append(ring)
        skin('Glazed tulip blade',rings,b.p['glaze'])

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
    b.turn('Broad upper porcelain lip',[(152,45),(149,63),(145,75),(139,82),(135,83),(130,80),(125,69),(122,48),(121,30)])
    for height,radius in [(237,51),(119,32)]:
        b.turn('Machined lock band',[(height+13,radius-3),(height+11,radius),(height+7,radius+1),(height-8,radius+1),(height-12,radius-1)],'gold')
        for s in (-1,1):
            for x in (-.68,.68):
                xx=b.x+x*radius
                b.pin('Removable lock-band fastener',xx,s*radius*.78,height,7)
    b.plate('Cast cross',[(1249,12),(1284,12),(1283,47),(1322,46),(1324,73),(1281,72),(1281,109),
        (1252,109),(1252,73),(1210,75),(1210,47),(1250,47)],0,19,3.8)

def bridge(b):
    shoe(b,87)
    for sign in (-1,1):
        a=b.x+sign*56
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

def finish_pair(name,make,p,offset=0):
    before=set(bpy.context.scene.objects);make()
    light=join_parts(set(bpy.context.scene.objects)-before,'w_'+name)
    if offset:
        for v in light.data.vertices:v.co.z-=offset
    dark=light.copy();dark.data=light.data.copy();dark.name='b_'+name;bpy.context.collection.objects.link(dark)
    for i,m in enumerate(dark.data.materials):
        if m==p['glaze']:dark.data.materials[i]=p['aubergine']
        if m==p['shade']:dark.data.materials[i]=p['night']
    return light,dark

def build(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    p={name:clay(name,c,r,m,coat) for name,c,r,m,coat in [('glaze','F4DFBF',.21,.025,.46),('aubergine','33263F',.21,.045,.48),
        ('gold','BD944E',.27,.83,.3),('copper','AC6D54',.24,.74,.3),('shade','8D7458',.30,.035,.23),('night','201727',.32,.08,.23),('eye','231D28',.16,.11,.46)]}
    output=ART.parent/'public/assets/chimera/atelier/pieces.glb';output.parent.mkdir(parents=True,exist_ok=True)
    full=[];soles=list(finish_pair('shoe',lambda:shoe(Bench('pawn',p)),p))
    for role,make in zip(ROLES,(pawn,knight,bishop,rook,queen,king)):
        b=Bench(role,p)
        pair=finish_pair(role+'-head',lambda:make(b),p,MOUNT)
        for side,head,sole in zip('wb',pair,soles):
            root=bpy.data.objects.new(side+'_'+role,None);bpy.context.collection.objects.link(root)
            base=sole.copy();base.name=side+'_'+role+'-shoe';bpy.context.collection.objects.link(base);base.parent=root
            head.parent=root;head.location.z=MOUNT;full.append(root)
    links=finish_pair('bridge',lambda:bridge(Bench('pawn',p)),p)
    for sole in soles:bpy.data.objects.remove(sole,do_unlink=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True)
    share_army_geometry(output)
    if blend:
        blend.parent.mkdir(parents=True,exist_ok=True)
        for root in full:
            side,role=root.name.split('_');i=ROLES.index(role)
            root.location=((CENTERS[i]-700)*K,0 if side=='wb'[i%2] else 1.6,0)
        for i,obj in enumerate(links):obj.location=(3,i*1.6,0)
        ref=bpy.data.objects.new('Original ImageGen plate',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept.png'));ref.data.pack();ref.empty_display_size=1400*K
        ref.rotation_euler.x=math.pi/2;ref.location=(0,.7,(BASE-233)*K);ref.empty_image_depth='BACK'
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(args.blend.resolve() if args.blend else None)
