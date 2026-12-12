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
    def ribbon(self,name,stations,key):
        """A folded, lenticular strip with a real central ridge and soft hems."""
        stations=smooth_points(stations,5)
        rings=[]
        for i,(x,y,v,w,depth) in enumerate(stations):
            tangent=stations[min(i+1,len(stations)-1)]-stations[max(0,i-1)]
            length=max(.001,math.hypot(tangent.x,tangent.z))
            nx,nv=-tangent.z/length,tangent.x/length
            cross=[(-1,0),(-.95,-.31),(-.65,-.69),(-.18,-.97),
                   (0,-1),(.38,-.76),(.85,-.37),(1,0),(.88,.52),
                   (.30,.87),(0,1),(-.45,.84),(-.87,.42)]
            rings.append([self.pos(x+nx*w*u,y+depth*d,v+nv*w*u) for u,d in cross])
        ridge=normals(skin(name,rings,self.p[key]))
        return ridge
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
        # Locate the socket on the polished head. Its two cheeks can differ by
        # a fraction of a millimetre after the voxel remesh.
        hit,point,_,_=cast.ray_cast(b.pos(442,s*118,279),Vector((0,-s,0)))
        surface=abs(point.y)/K if hit else 39
        b.oval('Almond socket beneath the overhanging brow',443,s*(surface-.5),279,18,6.1,13,'groove',tilt=.22)
        b.oval('Eye within the socket',442,s*(surface+1.6),279,13.4,6.6,9.3,'eye',tilt=.22)
        b.cast('Upper lid emerging from the cheek',[(421,s*(surface-7),285,1.3,1.7),
            (431,s*(surface+1),272,4,4.2),(445,s*(surface+3),265,4.8,5.1),
            (457,s*(surface-1),264,4,4.8),(467,s*(surface-7),260,1.1,1.6)])
        b.bead('Lower lid',[(427,s*(surface-2),286,1.1),(439,s*(surface+3),290,2.2),
               (451,s*(surface+1),285,1.5)],'glaze')
        b.oval('Nostril',375,s*31,355,6,4,9,'eye',tilt=-.2)
        b.bead('Mouth line',[(366,s*15,379,2),(383,s*28,381,2),(403,s*30,368,2.4),(418,s*29,361,1)],'groove')
        b.cast('Fluted shoulder',[(415,s*42,566,1.3,2),(431,s*55,524,13,16),(456,s*65,488,20,18),
            (493,s*72,453,19,18),(528,s*66,420,15,12),(550,s*50,383,10,9),(557,s*40,341,3,3)])
        b.cast('Outer storm curl',[(463,s*65,565,1,2),(488,s*80,530,13,12),(533,s*80,496,19,15),
            (576,s*61,460,16,14),(599,s*40,419,6,6),(606,s*29,390,1.4,1.5)])
    b.ribbon('Upper swept brass mane feather',[(480,1,214,3,8),(510,1,223,14,30),
        (547,1,224,20,42),(584,2,239,24,44),(612,3,266,23,40),(632,4,306,20,35),
        (652,4,341,16,27),(673,5,356,12,18),(688,6,358,6,9),(694,6,356,1.4,2)],'gold')
    b.ribbon('Lower overlapping brass mane feather',[(508,2,237,3,7),(542,1,252,13,31),
        (574,1,283,20,37),(594,1,317,23,41),(611,2,356,21,38),(629,2,389,18,32),
        (651,3,415,16,24),(674,4,426,12,17),(686,5,428,5,8),(690,5,425,1.4,2)],'gold')

def bishop(b):
    b.foot(137)
    b.turn('Beacon pedestal',[(617,127),(612,134),(598,136),(583,133),(575,125),(568,113),(556,100),
        (531,86),(497,76),(459,68),(438,67),(430,62)])
    b.turn('Bronze lamp-holder',[(438,62),(436,69),(409,69),(405,65)],'gold')
    outer=[(182,1),(188,13),(209,38),(234,57),(264,71),(296,81),(333,88),
           (364,91),(395,92),(400,90),(402,84)]
    inner=[(197,1),(204,12),(219,31),(242,47),(268,61),(300,70),(336,77),
           (366,80),(392,81),(399,78)]
    def radius(profile,v):
        for (z0,r0),(z1,r1) in zip(profile,profile[1:]):
            if v<=z1:
                return r0+(r1-r0)*(v-z0)/(z1-z0)
        return profile[-1][1]
    def edge(profile,a,offset):
        lo,hi=profile[0][0],profile[-1][0]
        for _ in range(20):
            v=(lo+hi)*.5
            if 290-v+(-.85*C(a)+.025*S(a))*radius(profile,v)>offset:
                lo=v
            else:
                hi=v
        return (lo+hi)*.5
    for upper in (False,True):
        offset=(14.5 if upper else -14.5)*math.sqrt(1+.85**2+.025**2)
        angles=[i*TAU/84 for i in range(84)]
        def wall(profile,reverse):
            pole=profile[0 if upper else -1][0]
            edges=[edge(profile,a,offset) for a in angles]
            stations=[i/23 for i in range(24)]
            if reverse:stations.reverse()
            return [[b.pos(b.x+radius(profile,v)*C(a),radius(profile,v)*S(a),v)
                    for a,end in zip(angles,edges) for v in [pole+(end-pole)*t]] for t in stations]
        exterior=wall(outer,False)
        inside=wall(inner,True)
        rolled=[a*.5+c*.5+Vector((0,0,(1 if not upper else -1)*K*1.6))
                for a,c in zip(exterior[-1],inside[0])]
        shell=normals(skin('Hollow upper ceramic shutter' if upper else 'Hollow lower ceramic shutter',
                          [*exterior,rolled,*inside],b.p['glaze']))
        shell.data.materials.append(b.p['biscuit'])
        shell.data.materials.append(b.p['well'])
        for face in shell.data.polygons:
            band=(face.index-1)//len(angles)
            if band>=len(exterior)+1:face.material_index=2
            elif band>=len(exterior)-1:face.material_index=1
        bevel(shell,1.3)
    # The lamp rod holds the upper shutter. Both side windows are left open,
    # so their depth and the stoneware section remain visible on the board.
    b.turn('Spindle inside the two shutters',[(362,19),(354,22),(330,17),(266,14),
           (243,18),(228,13)],'bronze')

def rook(b):
    b.foot(147)
    tower=b.turn('Hollow tower and continuous parapet',[(616,138),(613,143),(603,146),(588,146),(576,143),
        (566,138),(557,128),(551,122),(531,114),(497,106),(453,101),(413,99),(386,100),(372,104),
        (364,110),(359,119),(353,125),(347,128),(342,131),(306,131),(300,130),(296,127),
        (295,120),(295,101),(298,97),(306,95),(337,94),(369,91),(383,86),(389,80),
        (392,70),(394,36),(394,1)],n=96)
    tower.data.materials.append(b.p['well'])
    for face in list(tower.data.polygons)[1+24*96:]:face.material_index=1
    bpy.ops.mesh.primitive_cylinder_add(vertices=72,radius=33.5*K,depth=288*K,
        location=b.pos(b.x,0,445),rotation=(math.pi/2,0,0))
    cutter=bpy.context.object
    bore=tower.modifiers.new('Bore the portholes through the ceramic body','BOOLEAN')
    bore.operation='DIFFERENCE';bore.solver='EXACT';bore.object=cutter
    bpy.context.view_layer.objects.active=tower;bpy.ops.object.modifier_apply(modifier=bore.name)
    bpy.data.objects.remove(cutter,do_unlink=True)
    for i in range(6):
        a=-math.pi/2+i*TAU/6
        profile=[(303,99,127,.285),(296,99,128,.29),(257,98,129,.29),
                 (251,101,127,.27),(248.5,105,124,.249)]
        stations=[]
        for v,inner,outer,half in profile:
            pts=[(outer,a-half+2*half*j/12) for j in range(13)]+[(inner,a+half-2*half*j/12) for j in range(13)]
            stations.append([b.pos(b.x+r*C(t),r*S(t),v) for r,t in pts])
        obj=normals(skin('Radiused sector battlement',stations,b.p['glaze'],False));bevel(obj,2.7)
    for s in (-1,1):
        b.oval('Recessed dark glass behind the port',1251,s*86,445,35,5.2,35,'eye')
        rings=[]
        for rad,depth in [(31,88),(31,106),(32.5,112),(44,112),(46,110),(46,98),(44,95),(32,87)]:
            rings.append([b.pos(1251+rad*C(a),s*(depth-(rad*C(a))**2/205),445+rad*S(a))
                          for a in (k*TAU/72 for k in range(72))])
        rings.append(rings[0]);skin('Machined porthole face',rings,b.p['gold'])
        for i in range(8):
            a=TAU*i/8
            b.oval('Porthole stud',1251+39*C(a),s*(112-(39*C(a))**2/205),445+39*S(a),3.8,2.8,3.8,'stud')

def queen(b):
    b.foot(145)
    b.turn('Compass pedestal',[(616,134),(612,142),(601,145),(582,145),(566,141),(551,134),(542,123),
        (522,111),(485,93),(442,77),(404,69),(374,67),(346,72),(324,80),(313,91),(308,99),
        (301,103),(291,103),(283,98),(278,86),(276,68)])
    b.turn('Base of the compass rose',[(280,82),(276,97),(268,96),(264,85)],'gold')
    # The master plate fixes the skyline in front elevation. Each blade has
    # a ridge from the ceramic seat to its apex and a second fold on its back.
    # The tall central spear leans inwards. It stays centred in the raised view.
    def blade(name,base,shoulder,tip):
        def station(xs):
            return [b.pos(b.x+x,y,v) for x,y,v in xs]
        top=b.pos(b.x+tip[0],tip[1],tip[2])
        rings=[station(base),station(shoulder)]
        rings.append([top*.992+v*.008 for v in rings[-1]])
        bevel(normals(skin(name,rings,b.p['gold'],False)),1.18)

    blade('Central folded needle', [(-25,-83,275),(0,-102,275),(25,-83,275),(0,-53,275)],
          [(-35,-62,233),(0,-87,234),(35,-62,233),(0,-35,234)],(0,-4,145))
    for sign in (-1,1):
        def mirror(row):
            return [(sign*x,y,v) for x,y,v in row]
        blade('Forward raking point',mirror([(23,-81,275),(54,-84,275),(77,-60,275),(56,-46,275)]),
              mirror([(35,-62,233),(70,-68,230),(85,-48,230),(66,-39,234)]),(sign*110,-33,179))
        blade('Outward lateral point',mirror([(75,-58,275),(93,-40,275),(93,-12,275),(69,-31,275)]),
              mirror([(86,-49,235),(101,-33,237),(113,-8,227),(85,-19,239)]),(sign*145,6,208))
        blade('Rear quarter point',mirror([(65,31,275),(77,62,275),(42,80,275),(40,47,275)]),
              mirror([(76,38,235),(81,65,231),(44,77,244),(49,49,245)]),(sign*99,80,198))
    blade('Rear axial point',[(-34,76,275),(0,95,275),(34,76,275),(0,51,275)],
          [(-29,72,245),(0,93,241),(29,72,245),(0,53,246)],(0,84,189))
    # A shallow hammered star supports the blades. Its ridges meet in the
    # middle, so the small areas visible between petals continue the same folds.
    rings=[]
    for r,high,low in [(88,275,275),(87,251,265),(43,234,258),(1.2,229,229)]:
        rings.append([b.pos(b.x+r*C(i*TAU/16),r*S(i*TAU/16),low if i%2 else high)
                      for i in range(16)])
    bevel(normals(skin('Folded bed of the wind rose',rings,b.p['gold'],False)),1.1)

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
        r=97+1.5*C(2*a);w=9.6+4.5*S(math.pi*t)
        rings.append([b.pos(1959+1.045*(r+w*C(q))*C(a),4+17*S(q),
                            131+(r+w*C(q))*S(a)) for q in (j*TAU/24 for j in range(24))])
    skin('Open brass signal arc',rings,b.p['gold'])
    for a in (start,end):
        r=97+1.5*C(2*a);b.oval('End bead',1959+1.045*r*C(a),4,131+r*S(a),17.4,17.4,17.4,'gold')
    b.plate('Ivory signal cross',[(1938,58),(1980,58),(1980,99),(2018,99),(2020,103),(2020,141),(1980,141),(1980,191),
        (1978,202),(1940,202),(1937,191),(1937,140),(1901,140),(1899,136),(1899,101),(1938,101)],
        0,34,4.2,'ivory')

def build(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    p={name:clay(name,c,r,m,coat) for name,c,r,m,coat in [('glaze','E6D6C1',.27,.025,.45),('navy','202C48',.28,.035,.39),
        ('gold','BD9656',.29,.78,.26),('biscuit','BFAD90',.54,0,.04),('blueBisque','685D56',.56,0,.035),
        ('bronze','594330',.48,.46,.075),('well','867762',.69,0,.035),('navyWell','151F35',.66,0,.035),
        ('stud','80613A',.28,.67,.23),('groove','827560',.32,.08,.20),('navyGroove','142231',.34,.08,.20),
        ('eye','18212A',.15,.095,.46),('ivory','F4E9D1',.22,.025,.46)]}
    output=ART.parent/'public/assets/signal/atelier/pieces.glb';output.parent.mkdir(parents=True,exist_ok=True)
    master=[]
    cabinet=bpy.data.collections.new('Workshop • separate castings and brasswork')
    bpy.context.scene.collection.children.link(cabinet)
    cabinet.hide_viewport=True;cabinet.hide_render=True
    for role,make in zip(ROLES,(pawn,horse,bishop,rook,queen,king)):
        old=set(bpy.context.scene.objects);make(Bench(role,p))
        parts=sorted(set(bpy.context.scene.objects)-old,key=lambda o:o.name);bpy.ops.object.select_all(action='DESELECT')
        tray=bpy.data.collections.new(role+' • editable castings');cabinet.children.link(tray)
        for o in parts:
            editable=o.copy();editable.data=o.data.copy();editable.name=role+' / '+o.name
            editable.location.x+=(CENTERS[ROLES.index(role)]-1086)*K
            tray.objects.link(editable)
            o.select_set(True)
        obj=parts[0];bpy.context.view_layer.objects.active=obj;bpy.ops.object.join();normals(obj);obj.name='w_'+role
        mod=obj.modifiers.new('Game topology','DECIMATE');mod.ratio=.38;bpy.ops.object.modifier_apply(modifier=mod.name)
        v=obj.data.vertices;bottom=min(q.co.z for q in v);foot=[q.co for q in v if q.co.z<bottom+.03]
        shift=Vector([(max(q[i] for q in foot)+min(q[i] for q in foot))*.5 for i in (0,1)]+[bottom])
        for q in v:q.co-=shift
        twin=obj.copy();twin.data=obj.data.copy();twin.name='b_'+role;bpy.context.collection.objects.link(twin)
        for i,m in enumerate(twin.data.materials):
            if m==p['glaze']:twin.data.materials[i]=p['navy']
            if m==p['groove']:twin.data.materials[i]=p['navyGroove']
            if m==p['biscuit']:twin.data.materials[i]=p['blueBisque']
            if m==p['well']:twin.data.materials[i]=p['navyWell']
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
        oblique=ref.copy();oblique.name='Raised view of the same original set'
        oblique.data=bpy.data.images.load(str(ART/'references/2026-12-12-beacon/02-oblique.png'))
        oblique.data.pack();oblique.location.x+=4.75;bpy.context.collection.objects.link(oblique)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(args.blend.resolve() if args.blend else None)
