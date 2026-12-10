"""Model the navy and ivory faience pieces against the 2172-pixel studio plate."""
import argparse
import math
import sys
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

ART=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(ART.parents[3]/'packages/chess-table/art'))
from atelier import ball,clay,lathe,mesh,section,skin,smooth_points,stem,share_army_geometry,TAU,C,S

ROLES=('pawn','knight','bishop','rook','queen','king')
CENTERS=(192,533,896,1251,1611,1965)
K=.00209
BASE=671
FOOT=(122,132,137,147,145,146)

def normals(obj):
    b=bmesh.new();b.from_mesh(obj.data);bmesh.ops.recalc_face_normals(b,faces=list(b.faces));b.to_mesh(obj.data);b.free()
    return obj

def bevel(obj,width):
    bpy.context.view_layer.objects.active=obj
    mod=obj.modifiers.new('Soft fired edges','BEVEL');mod.width=width*K;mod.segments=3;mod.limit_method='ANGLE'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=obj.modifiers.new('Face normals','WEIGHTED_NORMAL');mod.keep_sharp=True;bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj

class Bench:
    def __init__(self,role,p):self.x=CENTERS[ROLES.index(role)];self.p=p
    def pos(self,x,y,v):return Vector(((x-self.x)*K,y*K,(BASE-v)*K))
    def turn(self,name,rows,key='glaze',n=72):
        return lathe(name,[((BASE-v)*K,r*K) for v,r in rows],self.p[key],n)
    def oval(self,name,x,y,v,rx,ry,rz,key='glaze',tilt=0):
        return ball(name,self.pos(x,y,v),(rx*K,ry*K,rz*K),self.p[key],40,20,tilt)
    def sections(self,name,rows,key='glaze'):
        return section(name,[((BASE-v)*K,(x-self.x)*K,y*K,rx*K,ry*K) for v,x,y,rx,ry in rows],self.p[key],54,4)
    def cast(self,name,path,key='glaze'):
        """Variable ovoid section swept in the front elevation."""
        rings=[];q=smooth_points(path,4)
        for j,(x,y,v,w,d) in enumerate(q):
            t=q[min(len(q)-1,j+1)]-q[max(j-1,0)];m=max(.001,math.hypot(t[0],t[2]))
            rings.append([self.pos(x-w*t[2]/m*C(a),y+d*S(a),v+w*t[0]/m*C(a)) for a in (i*TAU/32 for i in range(32))])
        return skin(name,rings,self.p[key])
    def bead(self,name,path,key='gold'):
        return stem(name,[(*self.pos(x,y,v),r*K) for x,y,v,r in path],self.p[key],samples=3,sides=12)
    def bezel(self,name,x,y,v,r,thick,key='gold'):
        rings=[]
        for j in range(80):
            a=j*TAU/80
            rings.append([self.pos(x+(r+thick*C(u))*C(a),y+thick*.68*S(u),v+(r+thick*C(u))*S(a)) for u in (i*TAU/12 for i in range(12))])
        rings.append(rings[0]);return skin(name,rings,self.p[key])
    def plate(self,name,outline,y,depth,width,key):
        n=len(outline);v=[self.pos(x,y+h,z) for h in (-depth/2,depth/2) for x,z in outline]
        f=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        return bevel(normals(mesh(name,v,f,self.p[key],False)),width)
    def foot(self,r):
        self.turn('Stable recessed heel',[(671,r-14),(670,r-7),(668,r-2),(664,r),(639,r+.7),(631,r),(626,r-1),
          (622,r-8),(620,r-10),(617,r-10),(615,r-4),(610,r)],'glaze')
        self.turn('Recess behind the connection ring',[(624,r-8),(623,r-5),(619,r-5),(618,r-8)],'groove')

def pawn(b):
    b.foot(122)
    b.turn('Turned buoy',[(616,111),(613,118),(605,121),(595,120),(584,115),(575,105),(566,96),(548,82),
        (530,74),(523,72),(520,70)])
    b.turn('Brushed buoy waist',[(526,65),(525,73),(522,74),(497,74),(494,73),(492,67)],'gold')
    b.turn('Upper collar and pearl',[(492,68),(491,73),(486,76),(478,75),(468,70),(461,60),(453,48),
        (446,43),(437,41),(428,48),(416,56),(399,62),(382,64),(367,62),(351,55),(338,45),(328,32),(322,17),(320,4)])

def horse(b):
    b.foot(132)
    b.turn('Figurehead mounting',[(616,124),(612,129),(602,133),(590,132),(580,129),(574,120),(569,105),(569,84)])
    b.sections('Arched neck',[(574,531,0,120,99),(561,531,0,114,97),(532,532,0,109,91),(494,535,0,103,84),
        (452,545,0,91,75),(412,554,0,79,64),(370,553,0,66,55),(334,538,0,57,51),(299,524,0,57,48),
        (265,512,0,51,43),(241,503,0,40,31),(227,489,0,22,18)])
    old=set(bpy.context.scene.objects)
    b.cast('Long naval figurehead',[(365,0,366,9,13),(381,0,365,25,26),(402,0,343,29,30),(426,0,310,30,31),
        (454,0,280,36,36),(478,0,259,40,35),(502,0,252,31,31),(514,0,260,16,19)])
    for sign in (-1,1):
        b.oval('Proud cheek',481,sign*27,306,52,23,44,tilt=.25)
        b.oval('Lower jaw',422,sign*13,349,47,19,23,tilt=.48)
        b.oval('Velvet muzzle',382,sign*18,361,23,17,28,tilt=-.32)
    parts=list(set(bpy.context.scene.objects)-old);bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    cast=parts[0];bpy.context.view_layer.objects.active=cast;bpy.ops.object.join();cast.data.remesh_voxel_size=.0047
    bpy.ops.object.voxel_remesh();mod=cast.modifiers.new('Hand polish','SMOOTH');mod.factor=.62;mod.iterations=9;bpy.ops.object.modifier_apply(modifier=mod.name)
    for f in cast.data.polygons:f.use_smooth=True
    for s in (-1,1):
        b.sections('Splayed ear',[(252,470+s*9,s*18,18,14),(235,467+s*11,s*22,17,12),(214,459+s*12,s*25,11,8),
            (192,451+s*12,s*28,3.8,3),(188,448+s*12,s*28,1,1)])
        b.cast('Recessed inner ear',[(455+s*12,s*34,204,1,1),(463+s*12,s*33,224,4,2),(472+s*12,s*31,238,2,1)],'groove')
        b.oval('Wet dark eye',442,s*37.5,280,12,8,7.5,'eye',tilt=.3)
        b.cast('Glazed eyebrow',[(422,s*23,285,1,3),(430,s*34,272,4,5),(446,s*37,265,5,6),(466,s*38,262,3,3)])
        b.bead('Lower lid',[(431,s*36,287,1),(440,s*40,288,2.1),(450,s*38,283,1)],'glaze')
        b.oval('Nostril',375,s*31,355,6,4,9,'eye',tilt=-.2)
        b.bead('Mouth line',[(366,s*15,379,2),(383,s*28,381,2),(403,s*30,368,2.4),(418,s*29,361,1)],'groove')
        b.cast('Fluted shoulder',[(415,s*42,566,1.3,2),(431,s*55,524,13,16),(456,s*65,488,20,18),
            (493,s*72,453,19,18),(528,s*66,420,15,12),(550,s*50,383,10,9),(557,s*40,341,3,3)])
        b.cast('Outer storm curl',[(463,s*65,565,1,2),(488,s*80,530,13,12),(533,s*80,496,19,15),
            (576,s*61,460,16,14),(599,s*40,419,6,6),(606,s*29,390,1.4,1.5)])
    b.cast('Upper beaten-brass mane',[(487,6,214,3,8),(532,6,224,20,38),(581,6,237,23,36),(615,6,265,18,26),
        (639,6,311,15,21),(662,6,348,14,18),(688,6,358,5,8),(694,6,357,.8,1.4)],'gold')
    b.cast('Lower beaten-brass mane',[(519,8,244,2,5),(558,8,266,14,25),(590,8,302,20,32),(610,8,349,18,31),
        (638,8,398,16,22),(664,8,425,13,17),(684,8,429,4,6),(690,8,426,.8,1.4)],'gold')

def bishop(b):
    b.foot(137)
    b.turn('Beacon pedestal',[(617,127),(612,134),(598,136),(583,133),(575,125),(568,113),(556,100),
        (531,86),(497,76),(459,68),(438,67),(430,62)])
    b.turn('Bronze lamp-holder',[(438,62),(436,69),(409,69),(405,65)],'gold')
    for upper in (False,True):
        shell=b.turn('Upper beacon shutter' if upper else 'Lower beacon shutter',[(402,84),(400,90),(395,92),(364,91),(333,88),
            (296,81),(264,71),(234,57),(209,37),(188,12),(182,3)],n=84)
        m=bmesh.new();m.from_mesh(shell.data);n=Vector((-.75,0,1)).normalized()
        data=bmesh.ops.bisect_plane(m,geom=list(m.faces)+list(m.edges)+list(m.verts),dist=.000001,
          plane_no=n,plane_co=b.pos(896,0,302)+n*(12 if upper else -12)*K,clear_inner=upper,clear_outer=not upper)
        ed=[e for e in data['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
        res=bmesh.ops.holes_fill(m,edges=ed)
        for f in res['faces']:f.smooth=False
        bmesh.ops.recalc_face_normals(m,faces=list(m.faces));m.to_mesh(shell.data);m.free()
        bevel(shell,2.3)
    # The recess has a solid brown inner shade, visible across the entire cut.
    b.turn('Recessed lamp shade',[(385,48),(380,72),(357,76),(327,73),(300,70),(269,61),
        (242,51),(219,35),(210,16)],'shade')

def rook(b):
    b.foot(147)
    b.turn('Signal tower with a flaring pedestal',[(616,138),(613,143),(603,146),(588,146),(576,143),(566,138),(557,128),(551,122),
      (531,114),(497,106),(453,101),(413,99),(386,100),(372,104),(364,110),(359,119),(352,125),(345,127),(337,123)])
    b.turn('Casing under the six battlements',[(350,111),(348,125),(342,131),(306,131),(299,128),(296,118)])
    for i in range(6):
        a=-math.pi/2+i*TAU/6
        profile=[(303,106,129,.265),(296,106,132,.275),(257,106,131,.273),(251,109,128,.25),(249,113,124,.225)]
        stations=[]
        for v,inner,outer,half in profile:
            pts=[(outer,a-half+2*half*j/12) for j in range(13)]+[(inner,a+half-2*half*j/12) for j in range(13)]
            stations.append([b.pos(b.x+r*C(t),r*S(t),v) for r,t in pts])
        obj=normals(skin('Radiused sector battlement',stations,b.p['glaze'],False));bevel(obj,2.7)
    for s in (-1,1):
        b.oval('Deep porthole',1251,s*103,445,38,5.5,38,'eye')
        rings=[]
        for rad,depth in [(31,103),(31,111),(32.5,113),(44,113),(46,111),(46,103),(44,101),(32,101)]:
            rings.append([b.pos(1251+rad*C(a),s*depth,445+rad*S(a)) for a in (k*TAU/72 for k in range(72))])
        rings.append(rings[0]);skin('Machined porthole face',rings,b.p['gold'])
        b.bezel('Inset porthole rim',1251,s*111.5,445,32.5,1.8)
        for i in range(8):
            a=TAU*i/8
            b.oval('Porthole stud',1251+40*C(a),s*114,445+40*S(a),3.5,2.6,3.5,'stud')

def queen(b):
    b.foot(145)
    b.turn('Compass pedestal',[(616,134),(612,142),(601,145),(582,145),(566,141),(551,134),(542,123),
        (522,111),(485,93),(442,77),(404,69),(374,67),(346,72),(324,80),(313,91),(308,99),
        (301,103),(291,103),(283,98),(278,86),(276,68)])
    b.turn('Base of the compass rose',[(280,82),(276,97),(268,96),(264,85)],'gold')
    for i in range(7):
        a=-math.pi/2+i*TAU/7
        r=151;foot=104
        left=a-TAU/14;right=a+TAU/14
        tipv=141+(1+S(a))*39
        coords=[(foot,left,275),(foot,right,275),(r,a,tipv),(r+9,a,250),(74,a,274),(r-3,a,tipv+6)]
        vs=[b.pos(1611+rad*C(t),rad*S(t),v) for rad,t,v in coords]
        obj=normals(mesh('Folded compass-ray prong',vs,[(0,1,3),(1,2,3),(2,0,3),(0,4,1),(0,5,4),(1,4,5),(2,1,5),(0,2,5)],b.p['gold'],False))
        bevel(obj,1.8)

def king(b):
    b.foot(146)
    b.turn('Long flared ceramic column',[(616,137),(612,143),(604,146),(581,147),(559,142),(544,135),(537,125),(528,119),
        (499,104),(455,85),(416,72),(373,63),(335,62),(302,66),(272,77),(255,88),(251,94),(244,99),
        (234,100),(227,95),(223,85),(221,72)])
    b.turn('Brass antenna mounting',[(224,70),(222,80),(217,82),(212,79),(207,73),(202,66),(197,64),(195,54)],'gold')
    # One crescent machined from brass. Its wide facet and end balls remain
    # visible from above as well as in the source elevation.
    rings=[];start=math.radians(-54);end=math.radians(234)
    for i in range(87):
        t=i/86;a=start+(end-start)*t
        r=97+1.5*C(2*a);w=8+4.3*S(math.pi*t)
        rings.append([b.pos(1959+(r+w*C(q))*C(a),12*S(q),131+(r+w*C(q))*S(a)) for q in (j*TAU/18 for j in range(18))])
    skin('Open brass signal arc',rings,b.p['gold'])
    for a in (start,end):
        r=97+1.5*C(2*a);b.oval('End bead',1959+r*C(a),0,131+r*S(a),17.4,17.4,17.4,'gold')
    b.plate('Ivory signal cross',[(1938,58),(1980,58),(1980,99),(2018,99),(2020,103),(2020,141),(1980,141),(1980,191),
        (1937,191),(1937,140),(1901,140),(1899,136),(1899,101),(1938,101)],0,16,3.6,'ivory')

def build(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    p={name:clay(name,c,r,m,coat) for name,c,r,m,coat in [('glaze','E7D7BE',.22,.025,.54),('navy','141E3C',.21,.035,.61),
        ('gold','BE985D',.26,.80,.27),('shade','816440',.31,.40,.20),('stud','80613A',.28,.67,.23),('groove','827560',.32,.08,.20),('navyGroove','142231',.34,.08,.20),
        ('eye','18212A',.15,.095,.46),('ivory','F4E9D1',.22,.025,.46)]}
    output=ART.parent/'public/assets/signal/atelier/pieces.glb';output.parent.mkdir(parents=True,exist_ok=True)
    master=[]
    for role,make in zip(ROLES,(pawn,horse,bishop,rook,queen,king)):
        old=set(bpy.context.scene.objects);make(Bench(role,p))
        parts=sorted(set(bpy.context.scene.objects)-old,key=lambda o:o.name);bpy.ops.object.select_all(action='DESELECT')
        for o in parts:o.select_set(True)
        obj=parts[0];bpy.context.view_layer.objects.active=obj;bpy.ops.object.join();normals(obj);obj.name='w_'+role
        mod=obj.modifiers.new('Game topology','DECIMATE');mod.ratio=.38;bpy.ops.object.modifier_apply(modifier=mod.name)
        v=obj.data.vertices;bottom=min(q.co.z for q in v);foot=[q.co for q in v if q.co.z<bottom+.03]
        shift=Vector([(max(q[i] for q in foot)+min(q[i] for q in foot))*.5 for i in (0,1)]+[bottom])
        for q in v:q.co-=shift
        twin=obj.copy();twin.data=obj.data.copy();twin.name='b_'+role;bpy.context.collection.objects.link(twin)
        for i,m in enumerate(twin.data.materials):
            if m==p['glaze']:twin.data.materials[i]=p['navy']
            if m==p['groove']:twin.data.materials[i]=p['navyGroove']
        master.extend((obj,twin))
    bpy.ops.object.select_all(action='DESELECT')
    for o in master:o.select_set(True)
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True)
    share_army_geometry(output)
    if blend:
        blend.parent.mkdir(parents=True,exist_ok=True)
        for i,r in enumerate(ROLES):
            for side in 'wb':bpy.data.objects[side+'_'+r].location=((CENTERS[i]-1086)*K,0 if side=='wb'[i%2] else 1.65,0)
        ref=bpy.data.objects.new('Original ImageGen plate, 2172 pixels',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept.png'));ref.data.pack();ref.empty_display_size=2172*K
        ref.rotation_euler.x=math.pi/2;ref.location=(0,.7,(BASE-362)*K);ref.empty_image_depth='BACK'
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(args.blend.resolve() if args.blend else None)
