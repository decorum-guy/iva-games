"""Miniature travelling theatre. Master elevation in pixels of the archived original."""
import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from workshop import bake, cube, ellipse, lathe, mesh, plate, rod, roles, sphere

UNIT=.00212
PITCH=math.radians(13)
RANK_CENTRE={'pawn':216,'knight':563,'bishop':904,'rook':1253,'queen':1604,'king':1964}


def z_at(pixel,depth=0):
    return ((589-pixel)*UNIT-depth*math.sin(PITCH))/math.cos(PITCH)


def drawing(rank,points,depth=0):
    return [((x-RANK_CENTRE[rank])*UNIT,z_at(y,depth)) for x,y in points]


def normals(obj):
    bm=bmesh.new();bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(obj.data);bm.free()


def plinth(rank):
    r=.285 if rank=='pawn' else .308
    lathe('black polished theatre shoe',[(0,r*.91),(.005,r*.95),(.014,r*.989),
          (.028,r),(.058,r),(.064,r*.975)],'inset',n=80,ellipse=(1,.88))
    lathe('turned gilt upper rim',[(.054,r*.975),(.059,r),(.074,r*1.005),
          (.087,r*.992),(.095,r*.964),(.100,r*.91)],'metal',n=80,ellipse=(1,.88))


def cloak(rank,shoulder,half,folds):
    bottom=.096;top=z_at(shoulder)
    if rank=='pawn':
        profile=[(0,.84),(.09,.92),(.21,.98),(.43,1),(.62,.95),(.86,.78),(1,.64)]
    else:
        profile=[(0,.87),(.034,.931),(.092,.983),(.162,1),(.275,.978),(.48,.88),
                 (.70,.745),(.89,.64),(1,.59)]
    return lathe('carved silk with broad radiating folds',
        [(bottom+t*(top-bottom),half*rad) for t,rad in profile],'body',n=120,
        ellipse=(1,.88),folds=folds,amplitude=.064,twist=.6)


def ruff(z,width):
    radius=width*.748
    lathe('pleated collar backing',[(z-.022,width*.46),(z-.012,width*.75),
          (z+.005,width*.89),(z+.026,width*.79),(z+.033,width*.47)],
          'accent',n=72,ellipse=(1,.80),folds=12,amplitude=.055)
    for i in range(12):
        t=math.tau*i/12
        pos=(radius*math.cos(t),radius*.78*math.sin(t),z+.009)
        petal=sphere('carved ruff petal',pos,(width*.278,width*.270,.027),'accent')
        petal.rotation_euler.z=t


def shell_surface(name, outline, thickness, role):
    """A shallow convex casting with real edge faces and a solid back."""
    count=len(outline)
    outer=[(x,y+.004,z) for x,y,z in outline]
    rim=[(x,y-thickness*.50,z) for x,y,z in outline]
    cx=sum(x for x,y,z in rim)/count; cz=sum(z for x,y,z in rim)/count
    front=[(cx+(x-cx)*.82,y-thickness*.32,cz+(z-cz)*.82) for x,y,z in rim]
    tip=(cx,min(p[1] for p in front)-thickness*.18,cz)
    verts=outer+rim+front+[tip]
    faces=[tuple(range(count))]
    for j in range(2):
        for i in range(count):
            nxt=(i+1)%count
            faces.append((j*count+i,j*count+nxt,(j+1)*count+nxt,(j+1)*count+i))
    for i in range(count):
        faces.append((2*count+i,2*count+(i+1)%count,3*count))
    obj=mesh(name,verts,faces,role);normals(obj);return obj


def boolean_hole(obj,name,out,depth=.68):
    tool=bake(plate(name,out,depth,bevel=.0005))
    bpy.context.view_layer.objects.active=obj
    cut=obj.modifiers.new(name,'BOOLEAN')
    cut.object=tool;cut.operation='DIFFERENCE';cut.solver='EXACT'
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(tool,do_unlink=True)


def mask(rank,top,bottom,half,expression):
    """An embossed, concave-backed mask. Eye sockets pierce the carved shell."""
    base=z_at(bottom,-.095);h=(bottom-top)*UNIT/math.cos(PITCH);w=half*UNIT
    # Relief in units of half the face width. Every control edge follows the
    # carved anatomy in the original: brow, orbit, cheekbone, jaw or lip.
    features={
        'chin':(0,0,.49),'lip':(0,.204,.81),'nose':(0,.455,.78),
        'bridge':(0,.668,.79),'forehead':(0,.867,.70),'part':(0,.963,.66),
        'top':(.415,1,.60),'hair':(.752,.978,.48),'templeTop':(.929,.928,.34),
        'temple':(1,.795,.25),'orbit':(.969,.650,.30),'cheek':(.875,.445,.40),
        'jaw':(.732,.264,.47),'chinSide':(.472,.102,.52),'chinTip':(.19,.018,.49),
        'innerCheek':(.268,.487,.85),'lowerCheek':(.455,.245,.72),'brow':(.438,.864,.72),
    }
    aperture=[(.150,.626,.78),(.292,.689,.76),(.515,.742,.71),(.720,.754,.60),
              (.783,.733,.54),(.654,.665,.64),(.475,.616,.755),(.286,.598,.80)]
    def eye_height(u,v):
        return v+(.5-u)*.065 if expression=='smile' else v
    for i,(u,v,d) in enumerate(aperture):
        features[f'e{i}']=(u,eye_height(u,v),d-.014)
        ru=.472+(u-.472)*1.116
        rv=.67+(v-.67)*1.33
        features[f'r{i}']=(ru,eye_height(ru,rv),d+.022)
    panels=[
        ('bridge','forehead','brow','r2','r1','r0'),
        ('forehead','part','top','hair','brow'),
        ('brow','hair','templeTop','temple','r3','r2'),
        ('r3','temple','orbit','r4'),
        ('r4','orbit','cheek','r5'),
        ('r5','cheek','r6'),('r6','cheek','innerCheek'),('r6','innerCheek','r7'),
        ('r7','innerCheek','nose','bridge','r0'),
        ('innerCheek','cheek','jaw','lowerCheek'),
        ('nose','innerCheek','lowerCheek','lip'),('lowerCheek','jaw','chinSide'),
        ('lip','lowerCheek','chinSide','chinTip','chin'),
    ]
    verts=[];faces=[];indices={};cheek_faces=set();creases=set()
    def vertex(side,key):
        u,v,d=features[key]
        slot=(side if u else 0,key)
        if slot not in indices:
            indices[slot]=len(verts)
            verts.append((side*u*w,-.018-w*d,base+v*h))
        return indices[slot]
    for side in (-1,1):
        for j,region in enumerate(panels):
            if j in (5,6): cheek_faces.add(len(faces))
            faces.append(tuple(vertex(side,key) for key in region))
        for i in range(8):
            k=(i+1)%8
            faces.append(tuple(vertex(side,key) for key in (f'r{i}',f'r{k}',f'e{k}',f'e{i}')))
        for start,end in [('r6','cheek'),('innerCheek','cheek'),('r5','cheek')]:
            creases.add(tuple(sorted((vertex(side,start),vertex(side,end)))))
    front_faces=faces.copy()
    front=len(verts)
    verts += [(x,y+.058+.014*(1-abs(x/w)),z) for x,y,z in verts]
    faces += [tuple(v+front for v in reversed(face)) for face in front_faces]
    perimeter={}
    for polygon in front_faces:
        for i,v in enumerate(polygon):
            edge=tuple(sorted((v,polygon[i-1])))
            perimeter[edge]=perimeter.get(edge,0)+1
    for (a,b),count in perimeter.items():
        if count==1:
            faces.append((a,b,b+front,a+front))
            creases.update(((a,b),(a+front,b+front)))
    face=mesh('one-piece carved mask with orbital rims and malar planes',verts,faces,'body',smooth=True)
    normals(face)
    for polygon in face.data.polygons:
        if polygon.index in cheek_faces: polygon.use_smooth=False
    for edge in face.data.edges:
        if tuple(sorted(edge.vertices)) in creases: edge.use_edge_sharp=True
    graph=bpy.context.evaluated_depsgraph_get();skin=BVHTree.FromObject(face,graph)
    def sample(u,v):
        x,z=u*w,base+v*h
        hit=skin.ray_cast(Vector((x,-.55,z)),Vector((0,1,0)))[0]
        if hit is None: raise ValueError(f'Outside carved face: {rank} {u:.3f} {v:.3f}')
        return x,hit.y,z
    def patch(name,uv,depth,role):
        points=[]
        for u,v in uv:
            x,y,z=sample(u,v)
            points.append((x,y,z))
        return shell_surface(name,points,depth,role)
    for side in (-1,1):
        # A tapered, rounded eyebrow follows the forehead all along its length.
        verts=[];faces=[];samples=21
        section=[(-1,.001),(-.83,-.003),(-.42,-.008),(0,-.011),(.48,-.008),(.89,-.003),(1,.001),(0,.004)]
        for i in range(samples):
            t=i/(samples-1);u=.137+.657*t
            centre=eye_height(u,.721+.158*math.sin(1.76*t)+.004*math.sin(math.pi*t))
            width=.0018+.021*(math.sin(math.pi*t)**.77)
            for across,relief in section:
                x,y,z=sample(side*u,centre+across*width)
                verts.append((x,y+relief*(.15+.85*math.sin(math.pi*t)**.48),z))
        n=len(section);faces.append(tuple(range(n)))
        for i in range(samples-1):
            for j in range(n):
                a=i*n+j;b=i*n+(j+1)%n;faces.append((a,b,b+n,a+n))
        faces.append(tuple(range((samples-1)*n,samples*n)))
        ridge=mesh('tapered arch above the orbital rim',verts,faces,'inset',smooth=True);normals(ridge)
        # Set the convex enamel directly into the carved lid. The eye follows
        # the same facial curvature as the aperture, including at the canthi.
        verts=[];faces=[]
        mean_depth=sum(d for u,v,d in aperture)/len(aperture)
        for size,recess in ((1.09,.020),(1.06,.008),(.89,.0045),(.64,.0028),(.28,.002)):
            for u,v,d in aperture:
                su=.472+(u-.472)*size;sv=.67+(v-.67)*size
                depth=mean_depth+(d-mean_depth)*size
                verts.append((side*su*w,-.018-w*(depth-.014)+recess,base+eye_height(su,sv)*h))
        n=len(aperture);rings=len(verts)//n
        for j in range(rings-1):
            for i in range(n):
                a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n))
        faces.extend([tuple(range(n)),tuple(range((rings-1)*n,rings*n))])
        insert=mesh('inner painted mask lining',verts,faces,'wine' if rank!='king' else 'amber',smooth=True)
        insert.data.materials.append(roles['accent' if rank!='king' else 'metal'])
        # A narrow, polished lower bevel catches light under the darker lacquer.
        for j in (1,2):
            for i in (5,6,7):
                insert.data.polygons[j*n+i].material_index=1
        normals(insert)
    # A low gold wedge projects from the bridge and casts a clear shadow on the cheek.
    nose=[(-.058,.649),(.057,.649),(.184,.371),(.068,.325),(0,.308),(-.183,.371)]
    patch('faceted gilt nose',nose,.065 if rank=='king' else .054,'metal')
    if expression=='smile':
        mouth=[(-.30,.237),(-.18,.208),(0,.186),(.16,.203),(.30,.241),(.19,.178),
               (.065,.152),(-.045,.151),(-.19,.177)]
    else:
        mouth=[(-.27,.190),(-.15,.231),(0,.243),(.15,.229),(.28,.186),(.12,.200),(0,.204),(-.15,.200)]
    patch('cut mouth',mouth,.006,'inset')
    return face


def pawn():
    cloak('pawn',452,.191,8)
    ruff(z_at(444),.198)
    mask('pawn',307,453,82,'smile')
    lower=z_at(319,.025);top=z_at(259,.025)
    lathe('short Pierrot cap',[(lower,.104),(lower+.018,.099),(lower+.060,.075),
          (top-.010,.043),(top,.034)],'accent',n=48,xy=(0,.014),ellipse=(1,.86))
    sphere('single maple pom',(0,.014,top+.018),(.028,.028,.028),'metal')


def knight():
    cloak('knight',413,.235,9);ruff(z_at(408),.253)
    pts=drawing('knight',[(388,362),(391,342),(409,315),(441,279),(462,254),(499,231),
        (511,227),(532,170),(569,190),(622,179),(643,192),(667,225),(680,261),
        (678,283),(667,312),(652,367),(625,390),(603,400),(548,400),(523,393),
        (501,374),(477,357),(483,343),(506,324),(481,324),(455,337),(418,357)],-.095)
    # A broad shoulder and a narrowing beak are solid throughout.
    layers=[(-1,.963),(-.95,.976),(-.80,.990),(-.53,1),(.53,1),(.80,.990),(.95,.976),(1,.963)]
    verts=[];n=len(pts)
    for yf,scale in layers:
        for x,z in pts:
            breadth=.115-.045*max(0,min(1,(-x-.17)/.21))
            verts.append((.018+(x-.018)*scale,yf*breadth,.67+(z-.67)*scale))
    faces=[tuple(range(n))]
    for j in range(len(layers)-1):
        for i in range(n):
            t=(i+1)%n;faces.append((j*n+i,j*n+t,(j+1)*n+t,(j+1)*n+i))
    faces.append(tuple(reversed(range(len(verts)-n,len(verts)))))
    head=mesh('hollow-eyed raven mask',verts,faces,'body');normals(head)
    eye=drawing('knight',[(514,286),(519,278),(528,271),(540,266),(552,265),
        (562,268),(560,274),(554,280),(545,287),(533,291),(521,291)],-.113)
    boolean_hole(head,'herald eye opening',eye)
    mod=head.modifiers.new('carved raven arris','BEVEL');mod.width=.006;mod.segments=3
    # Inset on both cheeks, just under the surface. The flared socket inclines
    # upward so its dark iris clears the near lid at the highest board camera.
    cx=sum(x for x,z in eye)/len(eye);cz=sum(z for x,z in eye)/len(eye)
    for side in (-1,1):
        verts=[];faces=[];n=len(eye)
        rings=[(1.235,.108),(1.18,.119),(1.055,.128),(.925,.126),(.80,.121)]
        for size,y in rings:
            for x,z in eye:
                xx=cx+size*(x-cx);zz=cz+size*(z-cz)
                verts.append((xx,side*(y-.24*(zz-cz)),zz))
        for j in range(len(rings)-1):
            for i in range(n):
                k=j*n+i;m=j*n+(i+1)%n;faces.append((k,m,m+n,k+n))
        for i in range(n):
            j=(i+1)%n;faces.append((i,j,(len(rings)-1)*n+j,(len(rings)-1)*n+i))
        cup=mesh('flared carved herald orbital rim',verts,faces,'body',smooth=True);normals(cup)
        # A flush dark lens fills the inner aperture. Its narrow convexity and
        # polished upper lid remain visible from a seated player's camera.
        outline=[(cx+.865*(x-cx),side*(.119-.24*(z-cz)),cz+.865*(z-cz)) for x,z in eye]
        verts=[(x,y-side*.009,z) for x,y,z in outline]+outline
        verts.append((cx,side*.124,cz))
        faces=[tuple(range(n))]
        for i in range(n):
            j=(i+1)%n;faces.extend([(i,j,j+n,i+n),(i+n,j+n,2*n)])
        lens=mesh('recessed dark glass herald eye',verts,faces,'inset',smooth=True);normals(lens)
        edge=[]
        for i in range(1,7):
            x,z=eye[i];edge.append((cx+1.037*(x-cx),side*(.128-.24*(z-cz)),cz+1.037*(z-cz)))
        rod('gilt upper rim of herald eye',edge,.0039,'metal',curved=True)
    skin=BVHTree.FromObject(head,bpy.context.evaluated_depsgraph_get())
    for side in (-1,1):
        for name,points,rad,finish in [
            ('arched brass eye ridge',[(498,278),(516,261),(537,252),(555,251),(580,259),(604,274)],.0105,'metal'),
            ('painted beak ridge',[(436,324),(456,311),(476,301),(494,295)],.0085,'accent')]:
            strip=[]
            for x,z in drawing('knight',points,-.113):
                hit=skin.ray_cast(Vector((x,side*.44,z)),Vector((0,-side,0)))[0]
                if hit is None: raise ValueError(f'Outside herald: {name} {x} {z}')
                strip.append((x,hit.y+side*.002,z))
            rod(name,strip,rad,finish,curved=True)
    for i,points in enumerate([[(611,194),(625,161),(630,145),(646,158),(668,181),(676,208),(661,227)],
                              [(632,209),(655,175),(672,195),(686,214),(681,236),(671,249)]]):
        plate('folded two-part herald plume',drawing('knight',points),.079-i*.012,role='accent',pos=(0,.028+i*.025,0),bevel=.008)
    lathe('neck tenon',[(.347,.092),(.404,.107),(.442,.080)],'body',n=48)


def bishop():
    cloak('bishop',366,.226,9);ruff(z_at(364),.238)
    hood=drawing('bishop',[(799,356),(797,322),(801,273),(814,226),(839,183),
        (878,139),(894,132),(966,116),(969,131),(957,175),(948,189),(969,226),
        (991,262),(1002,294),(998,349),(985,366),(960,353),(970,312),(965,271),
        (945,252),(913,266),(891,263),(866,258),(845,277),(836,306),(838,343),(846,363)],-.045)
    plate('swept red theatrical hood',hood,.168,role='accent',pos=(0,.018,0),bevel=.011)
    fold=drawing('bishop',[(809,312),(820,249),(842,189),(884,139),(965,117),
        (956,157),(913,178),(875,202),(846,245),(823,302)],-.061)
    shell_surface('carved diagonal fold in hood',[(x,-.075,z) for x,z in fold],.014,'accent')
    mask('bishop',246,364,71,'frown')
    diagonal=drawing('bishop',[(833,293),(849,268),(871,241),(903,215),(932,192)],-.094)
    rod('gilt seam on folded hood',[(x,-.080,z) for x,z in diagonal],.0125,'metal',curved=True)


def rook():
    profile=drawing('rook',[(1131,546),(1131,296),(1110,276),(1110,232),(1116,218),
        (1158,217),(1161,225),(1160,258),(1182,258),(1182,218),(1191,213),(1237,214),
        (1240,223),(1239,256),(1264,256),(1265,219),(1272,213),(1317,215),(1321,223),
        (1320,258),(1343,259),(1345,222),(1353,218),(1386,220),(1393,228),
        (1394,274),(1373,298),(1373,546)],-.101)
    portal=drawing('rook',[(1153,493),(1351,493),(1351,305),(1153,305)],-.101)
    plate('proscenium and four merlons',profile,.169,[portal],bevel=.009)
    cube('stage threshold',(0,-.013,.152),(.462,.320,.111),'body',.014)
    # Narrow the two hanging drapes above the tie, and flare the hem. Model the
    # actual folds into both faces so raking light reveals the material at playing size.
    stations=[(298,1141,1253),(310,1141,1244),(332,1141,1226),(349,1141,1206),
        (367,1141,1193),(385,1142,1186),(404,1141,1189),(437,1141,1193),
        (469,1140,1198),(484,1142,1196)]
    columns=19
    for side in (-1,1):
        verts=[]
        for back in (False,True):
            for j,(py,left,right) in enumerate(stations):
                phase=.12*j/(len(stations)-1)
                for k in range(columns):
                    u=k/(columns-1)
                    x=(left+(right-left)*u-1253)*UNIT*(-side)
                    fall=(1-math.cos((u*2.15+phase)*math.tau))*.5
                    depth=-.113-.038*fall
                    if back:depth+=.039
                    drop=(5*math.sin(math.pi*u)-3*math.sin(math.tau*u)) if j==len(stations)-1 else 0
                    verts.append((x,depth,z_at(py+drop,-.123)))
        slab=columns*len(stations);faces=[]
        for offset in (0,slab):
            for j in range(len(stations)-1):
                for i in range(columns-1):
                    k=offset+j*columns+i
                    faces.append((k,k+1,k+columns+1,k+columns))
        boundary=[*range(columns),*[j*columns+columns-1 for j in range(1,len(stations))],
            *range(slab-2,slab-columns-1,-1),*[j*columns for j in range(len(stations)-2,0,-1)]]
        for i,k in enumerate(boundary):
            nxt=boundary[(i+1)%len(boundary)]
            faces.append((k,nxt,nxt+slab,k+slab))
        drape=mesh('parted fluted curtain',verts,faces,'accent',smooth=True);normals(drape)
        cube('gilt curtain tie',(side*.185,-.133,z_at(390,-.135)),(.085,.085,.043),'metal',.011)



def queen():
    cloak('queen',361,.246,10);ruff(z_at(360),.289)
    for i in (-2,-1,0,1,2):
        top=[.898,.937,1.022,.937,.898][i+2]
        x=i*.117;root=i*.040
        leaf=[(root-.041,.566),(root+.040,.564),(x+.065,top-.125),(x+.054,top-.082),
              (x,top-.008),(x-.048,top-.070),(x-.070,top-.125)]
        plate('carved petal of opera crown',leaf,.092,role='body' if i%2==0 else 'accent',
              pos=(0,.035+abs(i)*.005,0),bevel=.0085)
        sphere('single gilt petal finial',(x,.014+abs(i)*.005,top+.006),(.027,.027,.027),'metal')
    mask('queen',203,358,88,'smile')


def king():
    gown=cloak('king',338,.260,9)
    ruff(z_at(340),.264)
    mask('king',166,337,97,'frown')
    crown=drawing('king',[(1855,218),(1853,130),(1858,125),(1905,146),(1934,98),(1965,74),
         (1996,104),(2021,146),(2068,127),(2074,131),(2074,217),(2051,237),(2035,199),
         (1989,181),(1960,177),(1912,189),(1873,218)],.015)
    plate('Doge three-pointed headpiece',crown,.151,role='body',pos=(0,.025,0),bevel=.0085)
    jewel=drawing('king',[(1939,165),(1965,128),(1989,162),(1966,173)],-.073)
    plate('violet forehead lozenge',jewel,.030,role='accent',pos=(0,-.068,0),bevel=.005)
    # Fit the bottom, top and both edges of each gilded tape to the *actual* folds.
    skin=BVHTree.FromObject(gown,bpy.context.evaluated_depsgraph_get())
    for side in (-1,1):
        verts=[]
        n=37
        for i in range(n):
            t=i/(n-1)
            x=side*(.157*(1-t)+.043*t)
            z=.132*(1-t)+(z_at(338)-.014)*t
            profile=[(-.017,.005),(-.019,-.003),(-.015,-.010),(-.008,-.013),
                     (0,-.013),(.008,-.013),(.015,-.010),(.019,-.003),(.017,.005)]
            for off,depth_offset in profile:
                hit=skin.ray_cast(Vector((x+off,-.55,z)),Vector((0,1,0)))[0]
                if hit is None: raise ValueError(f'Gilt tape outside cloak {x}, {z}')
                verts.append((x+off,hit.y+depth_offset,z))
        section=len(profile);faces=[tuple(range(section))]
        for i in range(n-1):
            for j in range(section):
                k=i*section+j;m=i*section+(j+1)%section;faces.append((k,m,m+section,k+section))
        faces.append(tuple(range((n-1)*section,n*section)))
        trim=mesh('fitted gilt mantle band',verts,faces,'metal');normals(trim)
