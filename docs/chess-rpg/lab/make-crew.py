"""Rebuild two original painted limewood counters with Blender 4.3+.
blender -b -P docs/chess-rpg/lab/make-crew.py
Append -- --preview .qa/crew for stills at the opening and midpoint of both clips.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'assets'
OUT.mkdir(exist_ok=True)
PREVIEW = Path(sys.argv[sys.argv.index('--preview') + 1]).resolve() if '--preview' in sys.argv else None
deg = math.radians
TAU = math.tau


def lacquer(name, hexval, metal=0):
    channels = [int(hexval[i:i+2],16)/255 for i in (0,2,4)]
    color = (*[(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c in channels], 1)
    m = bpy.data.materials.new(name)
    m.diffuse_color = color
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = color
    b.inputs['Roughness'].default_value = .7
    b.inputs['Metallic'].default_value = metal
    return m


def joint(name, parent=None, pos=(0,0,0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent, obj.location = parent,pos
    return obj


def shell(name, verts, faces, mat, parent):
    geo = bpy.data.meshes.new(name)
    geo.from_pydata(verts, [], faces)
    geo.update()
    obj = bpy.data.objects.new(name, geo)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    geo.materials.append(mat)
    return obj


def loft(name, axis, rings, mat, parent, n=14):
    """Station = coordinate along axis, two offsets and two radii."""
    verts=[]
    for a,b,c,u,v in rings:
        for i in range(n):
            angle=TAU*i/n
            p=b+u*math.cos(angle)
            q=c+v*math.sin(angle)
            verts.append((a,p,q) if axis=='x' else (p,q,a))
    faces=[tuple(reversed(range(n)))]
    for r in range(len(rings)-1):
        for i in range(n):
            a=r*n+i
            b=r*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(tuple(range(len(verts)-n,len(verts))))
    return shell(name,verts,faces,mat,parent)


def stone(name, center, radii, mat, parent, turn=(0,0,0),sub=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1)
    o=bpy.context.object
    o.name, o.parent, o.location, o.scale = name,parent,center,radii
    o.rotation_euler=tuple(map(deg,turn))
    o.data.materials.append(mat)
    return o


def link(name,a,b,r1,r2,mat,parent,sides=10):
    a,b=Vector(a),Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=sides,radius1=r1,radius2=r2,depth=(b-a).length)
    o=bpy.context.object
    o.name,o.parent,o.location=name,parent,(a+b)*.5
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    o.data.materials.append(mat)
    return o


def cut(name,points,r,mat,parent):
    for a,b in zip(points,points[1:]):
        link(name,a,b,r,r,mat,parent,7)


def plate(name,points,mat,parent):
    # A tapered raised panel with both surfaces, bevelled outer silhouette.
    center=sum((Vector(p) for p in points),Vector())/len(points)
    normal=(Vector(points[1])-Vector(points[0])).cross(Vector(points[2])-Vector(points[0])).normalized()
    verts=points+[tuple(center+normal*.013)]
    mesh=shell(name,verts,[(i,(i+1)%len(points),len(points)) for i in range(len(points))],mat,parent)
    surface=mesh.modifiers.new('Thickness','SOLIDIFY')
    surface.thickness=.025
    return mesh


def wedge(name,a,b,wide,mat,parent):
    """A faceted teardrop, following the direction of growth of a fur lock or braid."""
    v=Vector(b)-Vector(a)
    up=v.normalized()
    direction=up.cross(Vector((0,1,0)))
    if direction.length<.05:
        direction=up.cross(Vector((0,0,1)))
    u=direction.normalized()*wide
    w=up.cross(u)*.6
    verts=[tuple(Vector(a)+p) for p in (u,w,-u,-w)]
    verts.append(tuple(b))
    return shell(name,verts,[(3,2,1,0),(0,1,4),(1,2,4),(2,3,4),(3,0,4)],mat,parent)


def key_rot(obj, frame, xyz):
    obj.rotation_euler=tuple(map(deg,xyz))
    obj.keyframe_insert(data_path='rotation_euler',frame=frame)


def edged_base(name, outline, layers, mat, parent):
    rings = [[(x*scale, y*scale, z) for x,y in outline] for z,scale in layers]
    n = len(outline)
    faces = [tuple(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    faces.append(tuple(range((len(rings)-1)*n, len(rings)*n)))
    return shell(name, sum(rings,[]),faces,mat,parent)


def rook_plinth(parent, oak, brass):
    seat = joint('Rook | four corner posts',parent,(.11,0,0))
    outline=[(.68,.48),(.58,.58),(-.58,.58),(-.68,.48),
             (-.68,-.48),(-.58,-.58),(.58,-.58),(.68,-.48)]
    edged_base('Octagonal arrises on oak block',outline,
               [(-.153,.94),(-.119,1),(-.088,1),(-.058,.959),(-.031,.957),(.001,.925)],
               oak,seat)
    edged_base('Continuous inlaid brass band',outline,[(-.09,1.003),(-.076,.987)],brass,seat)
    for sx in (-1,1):
        for sy in (-1,1):
            tooth=joint('Rook merlon',seat,(sx*.48,sy*.392,0))
            scarf=[(.114,.064),(.082,.091),(-.095,.091),(-.116,.061),
                   (-.116,-.061),(-.095,-.091),(.082,-.091),(.114,-.065)]
            edged_base('Shallow chamfered corner post',scarf,[(-.005,1),(.101,.96),(.119,.83)],oak,tooth)


def knight_plinth(parent, walnut, copper):
    seat=joint('Knight | saddle seat',parent,(-.05,0,0))
    outline=[(.887*math.cos(TAU*i/32),.399*math.sin(TAU*i/32)) for i in range(32)]
    edged_base('Long walnut sole',outline,[(-.15,.88),(-.122,.965),(-.087,1),
               (-.046,.991),(-.014,.947),(.001,.905)],walnut,seat)
    edged_base('Narrow copper undercut',outline,[(-.095,.996),(-.081,1.004)],copper,seat)
    for s in (-1,1):
        # A low raised saddle tree at the rim leaves the paws and toes unobstructed.
        stations=[(-.78,.149,.063),(-.66,.238,.10),(-.46,.304,.053),(-.22,.35,.017),
                  (0,.356,.009),(.25,.342,.022),(.51,.28,.064),(.69,.209,.113),(.78,.149,.071)]
        vertices=[]
        for x,y,z in stations:
            vertices.extend([(x,s*(y-.025),-.008),(x,s*(y+.032),-.008),
                             (x,s*(y+.008),z)])
        faces=[]
        for i in range(len(stations)-1):
            for k in range(3):
                a=3*i+k; b=3*i+(k+1)%3
                faces.append((a,b,b+3,a+3))
        faces += [(0,2,1),tuple(range(len(vertices)-3,len(vertices)))]
        shell('Carved saddle arc',vertices,faces,walnut,seat)


def keep_paw_planted(body,paws):
    # The board renderer owns the knight's flight. Rigid animals on physical
    # counters transfer support on the same board surface throughout the clip.
    scene=bpy.context.scene
    contacts=[]
    for f in range(scene.frame_start,scene.frame_end+1):
        scene.frame_set(f)
        lower=min((o.matrix_world @ v.co).z for o in paws for v in o.data.vertices)
        contacts.append(body.location.z + .002 - lower)
    for f,height in zip(range(scene.frame_start,scene.frame_end+1),contacts):
        scene.frame_set(f)
        body.location.z=height
        body.keyframe_insert(data_path='location',frame=f)


def make_lika():
    root=joint('Lika')
    body=joint('Shoulders in wind', root, (0,0,1.10))
    red=lacquer('Vermilion wool','ae4430')
    midred=lacquer('Sunlit seam','d2754e')
    scarf=lacquer('Burnt sienna | kerchief','8e362a')
    stripe=lacquer('Flax stitching','e6c796')
    hair=lacquer('Smoked elder | hair','43332c')
    skin=lacquer('Polished alder | face','c68e67')
    lip=lacquer('Rosewood cut','905742')
    blue=lacquer('Overdyed indigo','384c58')
    boots=lacquer('Waxed walnut','503b30')
    ochre=lacquer('Hazel staff','966942')
    ferrule=lacquer('Brass ferrule','bd8b52',.28)
    eye=lacquer('Eye inlay','302a27')
    rook_plinth(root,lacquer('Oak heartwood','735039'),ferrule)
    # Feet separated in both depth and silhouette. A planted rear heel and
    # turned front foot make the pose readable even above board coordinates.
    for side in (-1,1):
        x=-.18 if side==-1 else .185
        hip=(0,side*.138,1.15)
        knee=(x*.5,side*.155,.66)
        foot=(x,side*.19,.14)
        link('Loose breeches',hip,knee,.16,.12,blue,root)
        link('Rolled gaiter',knee,foot,.119,.076,blue,root)
        link('Boot shaft',(x*.67,side*.17,.46),foot,.108,.093,boots,root)
        link('Boot turnback',(x*.65,side*.17,.47),(x*.70,side*.17,.38),.117,.106,ochre,root)
        stone('Heel and pointed toe',(x+.062,side*.19,.105),(.205,.111,.108),boots,root,(0,-5,0))
    # A coat cut in six panels. Flared hem, belted waist and sloping shoulders.
    loft('Work coat','z',[(-.18,-.012,0,.255,.355),(-.10,-.01,0,.265,.352),
         (.125,0,0,.225,.282),(.40,.004,0,.228,.292),(.69,0,0,.24,.355),
         (.79,-.015,0,.215,.324),(.88,-.012,0,.123,.143)],red,body,20)
    loft('Hand bound hem','z',[(-.18,-.012,0,.26,.36),(-.143,-.012,0,.266,.357)],midred,body,20)
    loft('Woven sash','z',[(.20,0,0,.230,.289),(.29,.006,0,.239,.296)],blue,body,20)
    for side in (-1,1):
        cut('Flat-felled side seam',[(.095,side*.33,-.13),(.089,side*.277,.18),
                                    (.096,side*.273,.38),(.102,side*.322,.65)],.011,midred,body)
    collar_path=[]
    for z,y,rx,ry in [(.854,-.075,.149,.202),(.821,-.127,.184,.259),
            (.785,-.148,.215,.324),(.73,-.140,.233,.343),(.67,-.116,.24,.352),
            (.58,-.079,.238,.323),(.51,-.045,.24,.322),(.42,-.040,.232,.298),
            (.30,-.016,.232,.29)]:
        x=rx*math.sqrt(1-(y/ry)**2)+.012
        collar_path.append((x,y,z))
    cut('Bound diagonal of wool',collar_path,.016,stripe,body)
    for z,rx,ry in [(-.095,.272,.358),(-.065,.266,.35)]:
        hem=[(.001+rx*math.cos(TAU*i/40),ry*math.sin(TAU*i/40),z) for i in range(41)]
        cut('Woven skirt band',hem,.0085,stripe,body)
    for z in (.37,.48,.59):
        stone('Thread toggle',(.24,-.049,z),(.017,.036,.014),ochre,body)
    # Pouch and a triangular embroidered corner follow the rear hip.
    stone('Wallet',(-.045,-.30,.09),(.12,.068,.135),boots,body,(0,-8,0))
    plate('Wallet flap',[(.072,-.35,.17),(-.155,-.34,.16),(-.085,-.366,.05)],
          ochre,body)
    for n in range(3):
        y=-.2+.08*n
        cut('Small stepped stitch',[(.200+.015*n,y,-.09),(.215+.015*n,y+.026,-.058),
                                    (.213+.014*n,y+.052,-.09)],.009,stripe,body)
    # The far hand holds an ash crook. Rooted staff remains planted during the signal.
    upper=(.00,.31,.72)
    elbow=(.175,.42,.46)
    palm=(.40,.376,.64)
    stone('Far cap sleeve',(.005,.296,.688),(.154,.153,.151),red,body)
    link('Far sleeve',upper,elbow,.152,.108,red,body)
    link('Bent sleeve',elbow,palm,.117,.077,red,body)
    link('Turned cuff',(.33,.391,.59),palm,.084,.085,midred,body)
    stone('Fingers on wood',(.415,.372,.646),(.096,.081,.082),skin,body)
    cut('Ash staff',[(.65,.42,-1.088),(.53,.392,-.25),(.412,.367,.66),
                    (.35,.353,1.30),(.33,.35,1.47)],.043,ochre,body)
    hook=[(.33,.35,1.47),(.313,.35,1.527),(.28,.35,1.575),(.22,.35,1.60),
          (.167,.35,1.590),(.13,.35,1.56),(.107,.35,1.51)]
    cut('Steam-bent crook',hook,.042,ochre,body)
    for p in hook: stone('Polished crook join',p,(.042,.042,.042),ochre,body,sub=1)
    link('Staff tip',(.65,.42,-1.088),(.642,.417,-1.032),.041,.047,ferrule,body)
    for z in (.58,.61,.695,.726):
        x=.412+(z-.66)*-.125
        link('Staff wrap',(x,.367,z),(x-.002,.367,z+.014),.049,.049,boots,body)
    # The free sleeve pivots at the shoulder; finger and thumb are integrated in the palm.
    arm=joint('Near arm directs the flock',body,(.012,-.31,.72))
    e=(.08,-.159,-.285)
    wrist=(.302,-.223,-.30)
    stone('Inset shoulder',(.013,0,-.014),(.156,.148,.137),red,arm)
    link('Near sleeve', (0,0,0),e,.153,.103,red,arm)
    stone('Rounded elbow',e,(.11,.105,.113),red,arm)
    link('Forearm',e,wrist,.109,.071,red,arm)
    link('Cuff',(.25,-.208,-.299),wrist,.081,.080,midred,arm)
    stone('Palm',(.366,-.229,-.281),(.101,.064,.043),skin,arm,(0,-12,0))
    stone('Guiding finger',(.448,-.253,-.249),(.085,.028,.029),skin,arm,(0,-14,0))
    stone('Folded fingers',(.420,-.198,-.283),(.065,.037,.026),skin,arm)
    stone('Gesture thumb',(.352,-.272,-.211),(.056,.026,.031),skin,arm,(0,-45,0))
    # Dark triangular scarf ends stand away from the back and break up the silhouette.
    head=joint('Lika looks toward lambs',body,(.02,0,.86))
    link('Neck',(-.028,0,-.055),(.00,0,.161),.108,.116,skin,head)
    loft('Face planes','z',[(.025,.049,0,.100,.105),(.077,.035,0,.146,.138),
        (.16,.00,0,.181,.172),(.265,-.006,0,.200,.191),
        (.362,-.013,0,.201,.194),(.46,-.027,0,.174,.165),
        (.52,-.036,0,.089,.10)],skin,head,20)
    stone('Bridge of nose',(.184,0,.246),(.047,.040,.093),skin,head,(0,-10,0))
    stone('Tip of nose',(.218,0,.196),(.048,.049,.036),skin,head)
    for s in (-1,1):
        stone('Warm cheek',(.116,s*.114,.168),(.040,.034,.014),skin,head,(0,-5,0))
        wedge('Side sweep of hair',(.081,s*.170,.321),(.108,s*.153,.224),.042,hair,head)
        stone('Dark slit under brow',(.162,s*.100,.284),(.020,.042,.016),eye,head,
              (3,1,s*-28))
        stone('Lower lid',(.162,s*.100,.266),(.017,.041,.013),skin,head,(1,1,s*-28))
        stone('Light at eye',(.180,s*.108,.288),(.006,.010,.005),stripe,head)
        cut('Brow',[(.19,s*.057,.321),(.172,s*.101,.331),(.145,s*.134,.323)],.013,hair,head)
    cut('Gently closed lips',[(.180,-.046,.129),(.188,-.012,.121),(.188,.016,.121),(.178,.045,.129)],.008,lip,head)
    # Hairline and scalp made with a custom-cap ring dipping at the nape.
    rings=[]
    n=24
    for radius,z,down in [(1,.34,.15),(1.04,.398,.125),(.89,.493,.06),(.56,.55,.014),(.07,.578,0)]:
        row=[]
        for i in range(n):
            t=TAU*i/n
            rear=(1-math.cos(t))*.5
            row.append((-.019+.211*radius*math.cos(t),.203*radius*math.sin(t),z-down*rear))
        rings.append(row)
    cap=shell('Tied head cloth',sum(rings,[]),
              [(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i)
               for j in range(len(rings)-1) for i in range(n)],scarf,head)
    shell('Closed crown',rings[-1], [tuple(range(n))],scarf,head)
    for angle in (112,172,226,257):
        k=round(n*angle/360)%n
        pleat=[(p[0]-.003,p[1]*1.019,p[2]+.002) for p in (rings[1][k],rings[2][k],rings[3][k])]
        cut('Fine folds in cloth',pleat,.0085,red,head)
    cut('Embroidered face edge',rings[0]+[rings[0][0]],.014,stripe,head)
    for k in (3,5,7,9,13,16,19,21):
        # Short gold stitches sit immediately above the binding of the cloth.
        angle=TAU*k/n
        rear=(1-math.cos(angle))*.5
        a=(-.019+.220*math.cos(angle),.213*math.sin(angle),.381-.136*rear)
        b=(-.019+.220*math.cos(angle+.075),.213*math.sin(angle+.075),.397-.136*rear)
        cut('Seed stitch on kerchief',[a,b],.008,stripe,head)
    for side in (-1,1):
        wedge('Side lock',(-.075,side*.170,.28),(-.061,side*.162,.045),.068,hair,head)
    stone('Scarf knot',(-.218,0,.215),(.09,.097,.09),scarf,head)
    plate('Windward kerchief tail',[(-.232,-.014,.23),(-.219,-.103,.23),
          (-.395,-.191,-.123),(-.331,-.105,-.023)],red,head)
    plate('Leeward kerchief tail',[(-.239,.04,.235),(-.224,.117,.20),
          (-.318,.116,-.14),(-.312,.051,-.04)],scarf,head)
    for i in range(4):
        stone('Braided hair',(-.173-i*.012,-.124+(i%2)*.025,.124-i*.059),
              (.059-.006*i,.053-.004*i,.065),hair,head,(0,11-7*i,0))
    for f,raise_arm,look in [(1,0,0),(6,12,4),(13,-24,-10),(19,-14,-6),(25,0,0)]:
        key_rot(arm,f,(raise_arm*.2,raise_arm,0))
        key_rot(head,f,(0,look*.25,-31+look))
    return 'lika','Show the gate'


def make_dog():
    root=joint('Sheepdog')
    body=joint('Leap and tuck',root,(0,0,.67))
    coat=lacquer('Night indigo | saddle','344954')
    dark=lacquer('Blued walnut | outer fur','273942')
    brown=lacquer('Tawny cheek and feet','a76c47')
    bib=lacquer('Cream throat and socks','decea9')
    brow=lacquer('Flax muzzle glint','ceb68c')
    nose=lacquer('Nose and pupils','272a27')
    iris=lacquer('Amber eyes','b68d53')
    knight_plinth(root,lacquer('Blue-black walnut','3c4548'),lacquer('Aged copper','a27246',.32))
    loft('Athletic torso','x',[(-.69,0,.025,.113,.144),(-.59,0,.005,.215,.243),
        (-.39,0,.01,.262,.256),(-.16,0,.045,.211,.202),(.075,0,.057,.225,.233),
        (.30,0,.071,.255,.305),(.46,0,.11,.203,.27),(.51,0,.15,.13,.195)],coat,body,16)
    # Flank angles and thigh fringe lead towards the swept profile of the tail.
    for side in (-1,1):
        for i in range(3):
            x=-.40+i*.083
            wedge('Hind fringe',(x,side*(.21+i*.006),.115),
                  (x-.15,side*(.214+i*.002),-.145+i*.033),.107-i*.012,coat,body)
    tail=joint('Brush tail',body,(-.59,0,.13))
    loft('Sweeping plume','x',[(-.86,.045,-.003,.026,.025),(-.73,.035,-.047,.07,.07),
         (-.56,.022,-.098,.097,.137),(-.36,.017,-.094,.109,.145),
         (-.12,0,-.032,.094,.108),(.045,0,.00,.081,.103)],dark,tail)
    loft('Cream tail flag','x',[(-.89,.046,.023,.013,.012),(-.83,.043,.00,.04,.047),
                              (-.73,.035,-.045,.071,.079)],bib,tail)
    for x,z in [(-.24,-.064),(-.40,-.095),(-.53,-.115)]:
        wedge('Brush fringe',(x,-.05,z),(x-.22,-.058,z-.14),.07,coat,tail)
    feet=[]
    for fore in (False,True):
        for side in (-1,1):
            gait = -1 if side==-1 else 1
            base_x=(.34 if fore else -.49)+gait*.100
            leg=joint(('Fore' if fore else 'Hind')+(' near' if side==-1 else ' far'),body,
                      (base_x,side*(.163 if fore else .174),-.047))
            knee=(-.052 if fore else .130,0,-.242)
            hock=(-.085 if fore else -.10, 0,-.448)
            toe=(.014 if fore else -.09,0,-.544)
            link('Thigh',(.0,0,.10),knee,.103 if fore else .138,.074,coat,leg)
            stone('Knee',knee,(.079,.070,.071),coat,leg)
            link('Shin',knee,hock,.075,.05,brown,leg)
            link('White sock',hock,toe,.055,.05,bib,leg)
            stone('Paw',(toe[0]+.033,0,-.573),(.113,.066,.049),bib,leg)
            feet.append((leg,fore,gait))
    head=joint('Watchful head',body,(.32,0,.21))
    loft('Raised ruff','z',[(-.15,.048,0,.176,.183),(-.019,.039,0,.239,.246),
         (.14,.032,0,.248,.232),(.28,.067,0,.202,.193),
         (.387,.101,0,.136,.152)],coat,head)
    for side in (-1,1):
        wedge('Ruff guard hair',(.012,side*.193,.207),(-.132,side*.233,-.03),.105,dark,head)
        wedge('Ruff point',(-.092,side*.123,.142),(-.26,side*.15,-.013),.093,coat,head)
    # Fit the cream breast to the neck cross-sections. Its width narrows
    # to a single lock just above the forelegs; it is visible from both sides.
    rows=[]
    for z,cx,rx,ry,angle in [(-.145,.048,.183,.190,10),(-.019,.039,.249,.257,48),
                (.14,.032,.257,.244,79),(.28,.067,.214,.205,71),(.365,.095,.154,.172,37)]:
        rows.append([(cx+rx*math.cos(deg(-angle+angle*i/4)),
                  ry*math.sin(deg(-angle+angle*i/4)),z) for i in range(9)])
    shell('Cream chest blaze',sum(rows,[]),
          [(j*9+i,j*9+i+1,(j+1)*9+i+1,(j+1)*9+i) for j in range(4) for i in range(8)],bib,head)
    for side in (-1,1):
        wedge('Side point of bib',(.233,side*.135,.065),(.192,side*.179,-.083),.056,bib,head)
    loft('Foxlike skull','x',[(-.04,0,.329,.128,.145),(.055,0,.398,.181,.189),
        (.212,0,.402,.180,.171),(.324,0,.359,.147,.122),(.444,0,.33,.109,.083),
        (.540,0,.326,.065,.057)],dark,head,16)
    loft('Warm muzzle','x',[(.295,0,.305,.132,.066),(.42,0,.304,.106,.064),
                            (.54,0,.313,.068,.041)],brown,head)
    stone('Black nose',(.54,0,.344),(.063,.074,.042),nose,head)
    cut('Smile crease',[(.507,-.071,.299),(.443,-.105,.287),(.387,-.121,.295)],
        .009,nose,head)
    # Both triangular ears have a bent tip and a lighter inset on the front plane.
    ears=[]
    for side in (-1,1):
        ear=joint('Listening ear',head,(.062,side*.115,.505))
        tip=(-.033,side*.063,.264 if side==-1 else .32)
        shell('Pricked ear',[(.049,side*-.090,0),(.040,side*.095,.002),(-.077,side*.078,.03),
                (-.086,side*-.072,.02),(.052,side*.012,.113),tip],
                [(0,3,2,1),(0,1,4),(1,5,4),(0,4,5),(0,5,3),(3,5,2),(2,5,1)],dark,ear)
        plate('Russet ear lining',[(.054,side*-.057,.038),(.051,side*.071,.036),
                (.037,side*.044,.142),(-.010,side*.052,.226),(.042,side*-.021,.132)],
                brown,ear)
        eyeside=side*.144
        stone('Almond eye',(.265,eyeside,.430),(.056,.026,.031),nose,head,(0,7,side*16))
        stone('Amber iris',(.272,side*.165,.432),(.030,.012,.022),iris,head)
        stone('Pupil',(.281,side*.174,.432),(.015,.008,.019),nose,head)
        stone('Sky glint',(.284,side*.181,.439),(.007,.005,.006),bib,head)
        wedge('Tan eyebrow',(.245,side*.150,.488),(.324,side*.124,.472),.026,brown,head)
        wedge('Cheek tuft',(.142,side*.153,.345),(.044,side*.20,.215),.05,brown,head)
        ears.append((ear,side))
    plate('Forehead blaze',[(.105,0,.574),(.18,-.023,.565),(.294,-.026,.498),
          (.356,-.052,.427),(.429,-.014,.392),(.352,.021,.445),(.25,.023,.528)],
          bib,head)
    for f,z,tilt,front,hind,wag,focus in [(1,0,0,0,0,0,0),(5,-.032,5,10,-16,-7,4),
            (10,.14,-7,-24,24,12,-6),(14,.22,-3,-35,31,16,-11),
            (19,.075,8,-11,-6,-2,7),(22,-.027,4,12,-14,-12,3),(25,0,0,0,0,0,0)]:
        body.location.z=.67+z
        body.keyframe_insert(data_path='location',frame=f)
        key_rot(body,f,(0,tilt,0))
        key_rot(head,f,(0,focus*.46,-12+focus))
        key_rot(tail,f,(0,-8+wag*.6,5+wag))
        for leg,fore,gait in feet:
            key_rot(leg,f,(0,(front if fore else hind)*(1+.17*gait),0))
        for ear,side in ears:
            key_rot(ear,f,(side*(9 if side==1 else 0)+side*abs(focus)*.55,
                           -3 if side==1 else 10,side*5))
    keep_paw_planted(body,[o for o in bpy.context.scene.objects if o.name.startswith('Paw')])
    return 'sheepdog','Gather and leap'


def pack_meshes():
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH' or not len(o.modifiers):
            continue
        bpy.context.view_layer.objects.active=o
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    joints = [o for o in bpy.context.scene.objects if o.type=='EMPTY']
    for node in joints:
        parts=[o for o in node.children if o.type=='MESH']
        if len(parts)<2:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for piece in parts:
            piece.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        bpy.ops.object.join()
        parts[0].name='Carving | '+node.name


def render_sheet(name):
    if PREVIEW: PREVIEW.mkdir(exist_ok=True,parents=True)
    s=bpy.context.scene
    s.render.engine='CYCLES'
    s.cycles.samples=10
    s.world=bpy.data.worlds.new('North light')
    s.world.use_nodes=True
    s.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.78,.78,.74,1)
    s.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.60
    bpy.ops.object.light_add(type='AREA',location=(1.25,-3.3,5))
    lamp=bpy.context.object
    lamp.rotation_euler=(Vector((0,0,.8))-lamp.location).to_track_quat('-Z','Y').to_euler()
    lamp.data.energy,lamp.data.shape,lamp.data.size=295,'DISK',3.3
    target=Vector((.03,0,1.34) if name=='lika' else (-.22,0,.80))
    bpy.ops.object.camera_add()
    cam=bpy.context.object
    cam.data.type='ORTHO'
    cam.data.ortho_scale=3.45 if name=='lika' else 2.92
    s.camera=cam
    s.render.resolution_x,s.render.resolution_y,s.render.resolution_percentage=540,540,100
    # Transparent roster portrait with eye, hand and collar kept in the safe area.
    s.render.film_transparent=True
    s.render.image_settings.color_mode='RGBA'
    portrait=Vector((.09,0,2.24) if name=='lika' else (.52,0,1.17))
    cam.location=portrait+Vector((2.3,-4.8,1.50))
    cam.rotation_euler=(portrait-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=1.22 if name=='lika' else 1.30
    s.frame_set(1)
    s.render.resolution_x,s.render.resolution_y=192,192
    s.cycles.samples=32
    lamp.data.color=(1,.85,.66)
    s.render.filepath=str(OUT/('lika-bust.png' if name=='lika' else 'dog-bust.png'))
    bpy.ops.render.render(write_still=True)
    if not PREVIEW: return
    lamp.data.color=(1,1,1)
    s.render.film_transparent=False
    cam.data.ortho_scale=3.45 if name=='lika' else 2.92
    s.render.resolution_x,s.render.resolution_y=540,540
    s.cycles.samples=10
    for label,offset,frame in [('front',(2.8,-4.8,1.7),1),('step',(2.8,-4.8,1.7),13),
                               ('board',(2.3,-4.6,3.8),1)]:
        cam.location=target+Vector(offset)
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        s.frame_set(frame)
        s.render.filepath=str(PREVIEW/(name+'-'+label+'.png'))
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    for builder in (make_lika,make_dog):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene=bpy.context.scene
        scene.render.fps=24
        scene.frame_start,scene.frame_end=1,25
        filename,clip=builder()
        scene.frame_set(1)
        pack_meshes()
        bpy.ops.export_scene.gltf(filepath=str(OUT/(filename+'.glb')),export_format='GLB',
            export_animation_mode='ACTIVE_ACTIONS',export_nla_strips_merged_animation_name=clip,
            export_anim_slide_to_zero=True,export_yup=True,export_lights=False,export_cameras=False)
        render_sheet(filename)
