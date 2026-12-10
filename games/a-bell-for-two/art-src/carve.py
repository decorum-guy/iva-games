"""Original models and orthographic sprites. Run: blender -b -t 2 -P art-src/carve.py [-- lida ...]."""
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'pieces'
OUT.mkdir(parents=True, exist_ok=True)
TAU = math.tau
PALETTE = {
    'coal':'23272d','iron':'424b4c','pewter':'84968c','brass':'b17a43','edge':'deb67a',
    'ochre':'df843a','gold':'ffc773','scarlet':'bd5f46','cream':'eee0ba','moss':'52685a',
    'green':'77806a','indigo':'344359','lapel':'52677c','hem':'232c40','wine':'803f46',
    'claret':'a65e5c','flax':'d5c9a5','umber':'5e4439','wood':'98684a','skin':'dca17b',
    'cheek':'b67659','smoke':'acaca3','hair':'322b2f','ice':'96bac0','icebright':'cce4dd',
    'icedark':'506e78','deep':'364f5b','wick':'ffca6c','copper':'987054','patina':'597972',
    'ash':'978a77','black':'252b2c','tawny':'c59660','rope':'bea57b'
}
METAL = {'brass','iron','edge','pewter','copper','patina'}
MATERIALS = {}
groups = {}
roots = {}
active = 'Body'


def linear_channel(c):
    return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4


def material(key):
    if key in MATERIALS:
        return MATERIALS[key]
    h = PALETTE[key]
    rgb = [linear_channel(int(h[i:i+2],16)/255) for i in (0,2,4)]
    mat = bpy.data.materials.new(key.title())
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Metallic'].default_value=.38 if key in METAL else .03
    p.inputs['Roughness'].default_value=.52 if key in METAL else .82
    if key=='wick':
        p.inputs['Emission Color'].default_value=(*rgb,1)
        p.inputs['Emission Strength'].default_value=.65
    mat.diffuse_color=(*rgb,1)
    MATERIALS[key]=mat
    return mat


def part(group, origin=(0,0,0)):
    global active
    active=group
    groups.setdefault(group, [])
    roots[group]=Vector(origin)


def finish(obj, label, color):
    obj.name=label
    obj.data.materials.append(material(color))
    groups[active].append(obj)
    return obj


def mesh(label, vertices, faces, color):
    data=bpy.data.meshes.new(label)
    data.from_pydata(vertices,[],faces)
    data.update()
    obj=bpy.data.objects.new(label,data)
    bpy.context.collection.objects.link(obj)
    return finish(obj,label,color)


def rings(label, layers, color, sides=10, phase=0, pleat=0):
    """Closed hull from (z, rx, ry, cx, cy), with optional alternating ribs."""
    vs=[]
    for z,rx,ry,cx,cy in layers:
        for i in range(sides):
            a=TAU*i/sides+phase
            radius=1+(pleat if i%2 else -pleat)
            vs.append((cx+rx*math.cos(a)*radius,cy+ry*math.sin(a)*radius,z))
    fs=[tuple(reversed(range(sides)))]
    for j in range(len(layers)-1):
        for i in range(sides):
            lo=j*sides
            fs.append((lo+i,lo+(i+1)%sides,lo+sides+(i+1)%sides,lo+sides+i))
    fs.append(tuple(range(len(vs)-sides,len(vs))))
    return mesh(label,vs,fs,color)


def stone(label,center,size,color,rotation=(0,0,0),detail=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail,radius=1,location=center)
    obj=bpy.context.object
    obj.scale=size; obj.rotation_euler=rotation
    return finish(obj,label,color)


def block(label,center,size,color,rotation=(0,0,0),bevel=.015):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    obj=bpy.context.object
    obj.dimensions=size; obj.rotation_euler=rotation
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        m=obj.modifiers.new('Cut edges','BEVEL'); m.width=bevel; m.segments=1
        bpy.ops.object.modifier_apply(modifier=m.name)
    return finish(obj,label,color)


def spar(label,start,end,r0,r1,color,n=8):
    a,b=Vector(start),Vector(end)
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r0,radius2=r1,depth=(b-a).length,location=(a+b)/2)
    obj=bpy.context.object
    obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return finish(obj,label,color)


def sheet(label,rows,color,thickness=.016):
    vs=[v for row in rows for v in row]
    w=len(rows[0]); faces=[]
    for j in range(len(rows)-1):
        for i in range(w-1):
            k=j*w+i
            faces.append((k,k+1,k+w+1,k+w))
    obj=mesh(label,vs,faces,color)
    m=obj.modifiers.new('Woven thickness','SOLIDIFY');m.thickness=thickness
    return obj


def base(human=True):
    part('Base')
    # Octagonal foot, shallow enough for destination markings around a piece.
    rings('Tarred edge',[(0,.53,.42,0,0),(.05,.56,.45,0,0),(.115,.54,.43,0,0)],
          'hem' if human else 'deep',12,math.pi/12)
    rings('Shoulder of plinth',[(.085,.55,.44,0,0),(.108,.548,.437,0,0),(.147,.50,.396,0,0)],
          'brass' if human else 'pewter',12,math.pi/12)
    rings('Top of plinth',[(.145,.50,.396,0,0),(.167,.475,.38,0,0)],'umber' if human else 'icedark',12,math.pi/12)


def boot(x,y,knee,adult=False):
    bootz=.255
    stone('Boot', (x,y-.068,bootz),(.145,.249,.109),'umber' if adult else 'hem',(0,0,x*.55))
    spar('Gaiter',(x,y,.27),knee,.103,.119,'umber' if adult else 'coal')
    stone('Knee',knee,(.11,.105,.10),'umber' if adult else 'hem')


def arm(name,shoulder,elbow,hand,coat,cuff='flax',hand_color='skin'):
    part(name,shoulder)
    stone('Shoulder',shoulder,(.151,.133,.157),coat)
    spar('Sleeve',shoulder,elbow,.144,.115,coat,9)
    stone('Bent elbow',elbow,(.115,.115,.118),coat)
    c=Vector(hand).lerp(Vector(elbow),.23)
    spar('Forearm',elbow,c,.12,.099,coat,9)
    spar('Rolled cuff',c,Vector(hand).lerp(Vector(elbow),.045),.103,.091,cuff,9)
    x,y,z=hand
    stone('Palm',(x,y,z),(.078,.077,.091),hand_color,(0,-.24,.15))
    # Three incised knuckle planes and the thumb turning across the grip.
    for j in range(3):
        stone('Bent finger',(x+.025,y-.042,z+.038-j*.031),(.047,.048,.023),hand_color,detail=1)
    stone('Folded thumb',(x-.044,y-.045,z+.021),(.028,.057,.048),hand_color,(.3,.35,0),1)


def face(cx,cy,z,age=False):
    # Ring cross-sections form a jaw, cheek plane and temple. Front is -Y.
    rings('Face',[(z-.23,.094,.093,cx,cy-.025),(z-.15,.146,.127,cx,cy-.025),
                  (z+.04,.188,.161,cx,cy),(z+.18,.178,.148,cx,cy+.015),
                  (z+.242,.114,.102,cx,cy+.017)],'skin',12,0)
    for side in (-1,1):
        stone('Ear',(cx+side*.173,cy+.005,z-.005),(.045,.054,.072),'cheek',detail=1)
        x=cx+side*.080
        # Irregular broad eyebrow and a single cut of shadow for the eyelid.
        spar('Brow',(x-side*.045,cy-.154,z+.063),(x+side*.036,cy-.134,z+.071),.017,.020,'ash' if age else 'hair',5)
        stone('Eye',(x,cy-.15,z+.019),(.028,.014,.013),'coal',detail=1)
    mesh('Bridge of nose',[(cx-.041,cy-.146,z+.047),(cx+.037,cy-.147,z+.049),
         (cx+.043,cy-.172,z-.061),(cx-.050,cy-.171,z-.068),(cx+.004,cy-.224,z-.054)],
         [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)],'skin')
    spar('Mouth',(cx-.044,cy-.151,z-.112),(cx+.034,cy-.156,z-.105),.009,.008,'umber',5)


def bell(label,x,y,z,r,h,metal):
    rings(label,[(z,r,.96*r,x,y),(z+h*.08,r*1.03,r,x,y),(z+h*.16,r*.91,r*.88,x,y),
                 (z+h*.45,r*.69,r*.68,x,y),(z+h*.82,r*.61,r*.59,x,y),
                 (z+h,r*.42,r*.40,x,y)],metal,16,math.pi/16)
    rings(label+' lip',[(z-.013,r*.99,r*.96,x,y),(z+.015,r*1.035,r,x,y),(z+.036,r*.99,r*.96,x,y)],'edge',16,math.pi/16)


def lida():
    base()
    part('Body',(0,0,.79))
    boot(-.145,-.058,(-.112,-.052,.548)); boot(.19,.132,(.141,.083,.63))
    rings('Flared coat skirts',[(.49,.304,.235,.026,.014),(.54,.329,.244,.019,.016),
            (.91,.243,.179,.01,.004),(1.05,.235,.19,0,0)],'indigo',16,.09,.045)
    rings('Herringbone hem',[(.503,.317,.243,.019,.017),(.538,.333,.25,.016,.017)],'lapel',16,.09,.045)
    rings('Fitted jacket',[(.88,.234,.19,.01,0),(1.21,.259,.197,.014,-.008),
          (1.43,.296,.206,-.018,.006),(1.51,.19,.146,-.046,.009)],'indigo',12,.07)
    sheet('Turned lapel',[[(-.23,-.111,1.43),(-.097,-.20,1.50)], [(.012,-.203,1.03),(.058,-.198,1.18)]],'lapel')
    rings('Belt',[(.966,.242,.196,.006,0),(1.028,.24,.198,.006,0)],'umber',12,.07)
    block('Buckle',(.023,-.201,1.0),(.094,.026,.054),'edge')
    for z in (1.13,1.25,1.36):
        stone('Pressed button',(.05,-.2,z),(.023,.011,.022),'brass',detail=1)
    # Twisted wool scarf blowing back towards the river.
    sheet('Trailing scarf',[[(-.248,.124,1.50),(-.116,.166,1.52)],
        [(-.370,.162,1.389),(-.302,.253,1.40)],
        [(-.539,.149,1.379),(-.516,.25,1.406)],
        [(-.766,.225,1.304),(-.694,.279,1.361)]],'ochre',.026)
    rings('Orange collar',[(1.403,.202,.176,-.04,.002),(1.482,.227,.189,-.045,.004),
                (1.565,.163,.147,-.046,.0)],'ochre',12,.15)
    stone('Scarf knot',(-.138,-.17,1.494),(.105,.081,.086),'ochre')
    sheet('Knotted scarf end',[[(-.18,-.193,1.483),(-.088,-.192,1.492)],
            [(-.201,-.217,1.37),(-.106,-.228,1.383)],
            [(-.173,-.234,1.243),(-.085,-.219,1.272)],
            [(-.217,-.221,1.145),(-.135,-.211,1.162)]],'ochre',.026)
    arm('LeftArm',(-.267,-.006,1.385),(-.357,.021,1.13),(-.347,-.012,.967),'indigo','lapel')
    # Short ringing hammer, attached to clenched fingers.
    spar('Hammer haft',(-.36,-.015,1.03),(-.45,-.12,.720),.026,.03,'wood')
    block('Hammer head',(-.45,-.12,.72),(.195,.08,.08),'iron',(0,-.23,-.15))
    arm('RightArm',(.228,-.013,1.396),(.346,-.130,1.197),(.473,-.258,1.31),'indigo','lapel')
    # Lamp cage with handle, luminous lens, crown, foot and four corner stays.
    x,y=.474,-.266
    for side in (-1,1):
        spar('Lamp bail',(x+side*.09,y,1.178),(x+side*.057,y,1.323),.014,.016,'brass')
    spar('Lamp handle',(x-.062,y,1.32),(x+.062,y,1.32),.018,.018,'umber')
    rings('Lamp glass',[(.921,.078,.073,x,y),(.96,.105,.094,x,y),(1.104,.094,.085,x,y),(1.135,.069,.061,x,y)],'wick',8,.392)
    rings('Lamp crown',[(1.111,.118,.10,x,y),(1.139,.12,.104,x,y),(1.185,.063,.056,x,y)],'brass',8,.392)
    rings('Lamp shoe',[(.89,.111,.094,x,y),(.929,.114,.098,x,y)],'iron',8,.392)
    for i in range(4):
        a=TAU*(i+.5)/4
        spar('Cage rib',(x+.106*math.cos(a),y+.096*math.sin(a),.925),
             (x+.107*math.cos(a),y+.095*math.sin(a),1.124),.012,.012,'iron',5)
    part('Head',(-.051,-.015,1.586))
    face(-.054,-.031,1.704)
    # Uneven bob: back volume, two sculpted side silhouettes, raised fringe.
    stone('Bob crown',(-.057,-.014,1.834),(.211,.183,.165),'hair',(0,-.18,.02))
    stone('Nape',(-.072,.097,1.713),(.178,.137,.188),'hair')
    stone('Long side',(-.223,-.030,1.704),(.095,.132,.220),'hair',(0,-.20,-.07))
    stone('Wind-blown bob',(-.238,.012,1.666),(.073,.119,.131),'hair',(0,-.41,-.09),1)
    stone('Tucked side',(.113,-.018,1.759),(.070,.111,.144),'hair',(0,-.19,0))
    sheet('Cut fringe',[[(-.19,-.153,1.903),(-.046,-.189,1.932),(.098,-.15,1.899)],
            [(-.224,-.155,1.663),(-.068,-.213,1.809),(.084,-.182,1.849)]],'hair',.025)
    spar('Copper hairpin',(.085,-.161,1.853),(.135,-.105,1.786),.009,.012,'brass',5)


def dora():
    base()
    part('Body',(0,0,.75))
    boot(-.183,-.082,(-.14,-.042,.61),True);boot(.19,.112,(.125,.094,.62),True)
    rings('Full skirt',[(.345,.385,.263,0,.028),(.423,.389,.262,.015,.029),(.80,.30,.226,.003,.018),(1.04,.245,.181,-.017,.004)],'wine',24,.11,.07)
    rings('Skirt edging',[(.365,.394,.27,.005,.028),(.401,.393,.27,.008,.028)],'claret',24,.11,.07)
    rings('Bodice',[(.902,.257,.192,-.017,.008),(1.19,.286,.203,-.015,0),(1.39,.326,.22,-.048,-.008),(1.47,.19,.15,-.064,-.028)],'wine',12,.14)
    # Labourer's apron in broad, uneven carved pleats.
    sheet('Apron',[[(-.199,-.153,1.004),(-.08,-.222,1.009),(.033,-.231,1.010),(.19,-.159,1.01)],
        [(-.242,-.181,.72),(-.08,-.253,.70),(.083,-.257,.72),(.233,-.178,.73)],
        [(-.263,-.208,.428),(-.091,-.297,.379),(.073,-.282,.398),(.266,-.205,.42)]],'flax')
    rings('Woven sash',[(.955,.268,.203,-.01,0),(1.012,.264,.202,-.01,0)],'wood',12,.14)
    # Broad woollen wrap picked up in her portrait; the separate, much lighter
    # square in her raised hand is the wet signal sheet.
    angles=[-math.pi/2+.24+(TAU-.48)*i/22 for i in range(23)]
    rows=[]
    for z,rx,ry in [(1.496,.158,.162),(1.472,.243,.215),(1.414,.354,.269),(1.343,.422,.298)]:
        row=[]
        for i,angle in enumerate(angles):
            drape=(1-abs(math.cos(angle))) * (.048 if z<1.42 else .013)
            row.append((-.038+rx*math.cos(angle),-.01+ry*math.sin(angle),z-drape+.009*math.sin(i*1.6)))
        rows.append(row)
    sheet('Cream wool shoulder wrap',rows,'flax',.027)
    # A short double woven border follows the full curved lower edge.
    seam=[[(x*.993,y*.993,z+.024) for x,y,z in rows[-1]],rows[-1]]
    sheet('Woven wool edge',seam,'rope',.012)
    arm('LeftArm',(-.296,-.015,1.362),(-.415,-.071,1.143),(-.408,-.222,1.019),'wine','claret')
    arm('RightArm',(.223,-.026,1.38),(.383,-.088,1.355),(.449,-.176,1.574),'wine','flax')
    # Folded hanging signal cloth raised in the right hand.
    sheet('Signal sheet',[[(.427,-.165,1.551),(.47,-.15,1.562),(.492,-.151,1.579)],
          [(.416,-.227,1.388),(.578,-.118,1.437),(.623,-.155,1.478)],
          [(.466,-.219,1.089),(.599,-.082,1.202),(.718,-.121,1.289)],
          [(.433,-.254,.861),(.59,-.106,.905),(.782,-.105,1.029)],
          [(.401,-.205,.690),(.516,-.107,.712),(.748,-.034,.837)]],'cream',.023)
    sheet('Cloth woven stripe',[[ (.403,-.219,.727),(.525,-.122,.748),(.758,-.053,.874)],
            [(.401,-.216,.706),(.517,-.12,.722),(.751,-.051,.844)]],'claret',.012)
    part('Head',(-.066,-.025,1.50))
    face(-.061,-.053,1.638,True)
    rings('Rose-dyed kerchief',[(1.724,.207,.185,-.061,-.045),(1.786,.216,.190,-.063,-.043),
        (1.848,.208,.184,-.068,-.032),(1.910,.166,.137,-.083,-.008),(1.928,.109,.092,-.088,.015)],'wine',14,.065)
    # A folded bias strip hugs the hairline, with the loose ends behind her ear.
    rings('Kerchief piping',[(1.728,.210,.190,-.061,-.045),(1.755,.215,.194,-.062,-.045)],
          'claret',14,.065)
    stone('Head scarf knot',(-.204,.126,1.565),(.112,.131,.096),'claret')
    sheet('Scarf edge',[[(-.251,-.103,1.684),(-.181,-.170,1.79),(-.047,-.2,1.826),(.106,-.149,1.774),(.144,-.07,1.68)],
         [(-.244,-.10,1.641),(-.177,-.168,1.755),(-.048,-.215,1.795),(.099,-.158,1.742),(.142,-.071,1.65)]],'claret')
    sheet('Head scarf tail',[[(-.242,.086,1.606),(-.142,.174,1.59)],[(-.385,.106,1.487),(-.309,.188,1.478)],
                 [(-.447,.136,1.348),(-.35,.20,1.392)]],'wine')


def ilya():
    base()
    part('Body',(0,0,.75))
    boot(-.21,-.087,(-.171,-.061,.61),True);boot(.205,.092,(.156,.098,.63),True)
    for x,y in [(-.151,-.058),(.158,.072)]:
        spar('Trousers',(x,y,.54),(x*.70,y,1.0),.143,.161,'iron',10)
    rings('Pea coat',[(.68,.321,.241,.001,.02),(.729,.337,.248,.001,.012),(1.07,.277,.223,.018,.006),
          (1.329,.323,.233,.014,-.012),(1.42,.321,.216,-.019,-.02),(1.48,.204,.153,-.031,-.04)],'moss',14,.15)
    sheet('Crossed lapel',[[(-.23,-.14,1.397),(-.077,-.232,1.468)],[(.039,-.244,1.11),(.092,-.234,1.22)]],'green')
    rings('Knit collar',[(1.411,.17,.159,-.037,-.047),(1.497,.161,.143,-.039,-.052)],'umber',12)
    for x in (-.088,.114):
        for z in (.91,1.08,1.244):
            stone('Brass coat button',(x,-.21,z),(.024,.012,.021),'edge',detail=1)
    arm('LeftArm',(-.281,-.017,1.37),(-.408,-.112,1.12),(-.257,-.275,1.041),'moss','green','umber')
    arm('RightArm',(.245,-.033,1.37),(.377,-.141,1.253),(.482,-.201,1.402),'moss','green','umber')
    spar('Boat hook shaft',(.258,-.20,.178),(.608,-.191,2.088),.037,.031,'wood',9)
    spar('Boat hook ferrule',(.595,-.191,2.01),(.619,-.191,2.141),.044,.034,'pewter')
    spar('Boat hook beak',(.615,-.19,2.134),(.518,-.191,2.093),.034,.02,'pewter')
    spar('Boat hook spur',(.518,-.191,2.093),(.492,-.191,2.011),.02,.009,'pewter')
    part('Head',(-.047,-.062,1.526))
    face(-.056,-.073,1.667,True)
    stone('Grey side hair',(-.054,-.002,1.692),(.196,.159,.162),'ash')
    rings('Beard',[(1.398,.041,.046,-.06,-.151),(1.502,.125,.096,-.057,-.145),(1.571,.163,.137,-.055,-.107),
                   (1.604,.168,.126,-.056,-.084)],'smoke',12,.05)
    for x in (-.103,-.012):
        stone('Moustache',(x,-.224,1.586),(.058,.024,.026),'ash',detail=1)
    stone('Woolen cap',(-.045,-.012,1.833),(.232,.211,.125),'coal',(0,.13,.06))
    rings('Cap band',[(1.750,.195,.172,-.058,-.063),(1.805,.205,.181,-.054,-.050)],'iron',14,.12)
    stone('Cap peak',(-.045,-.202,1.757),(.167,.119,.021),'coal',(0,.04,0))


def axle(label,c,r,depth,color):
    x,y,z=c
    return spar(label,(x,y+.5*depth,z),(x,y-.5*depth,z),r,r,color,16)


def support(low,high,width):
    a,b=Vector(low),Vector(high)
    obj=block('Split oak timber',(a+b)/2,(width,width*.82,(b-a).length),'wood',bevel=.014)
    obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return obj


def machine(kind):
    base(False)
    part('Body',(0,0,.52))
    low=.17
    rings('Fixed drum',[(low,.335,.25,0,.014),(.21,.36,.25,0,0),(.34,.274,.204,0,0)],'iron',12,.12)
    support((-.23,.059,.239),(-.132,.001,1.255),.139)
    support((.244,.065,.24),(.088,.025,1.254),.144)
    for z in (.506,.872,1.12):
        block('Cross brace',(-.015,.035,z),(.374,.106,.066),'umber',(0,.05,0))
    block('Gilt cleat',(-.009,-.058,1.223),(.44,.168,.104),'brass')
    axle('Drive wheel',(0,-.116,.400),.177,.074,'brass')
    axle('Drive hub',(0,-.153,.4),.117,.04,'coal')
    for i in range(6):
        ang=i*TAU/6
        spar('Spoke',(0,-.182,.40),(.121*math.sin(ang),-.182,.4+.121*math.cos(ang)),.013,.018,'edge',5)
    spar('Draw rod',(-.112,-.2,.397),(-.094,-.14,1.25),.025,.018,'iron')
    part('Head',(-.014,-.02,1.257))
    if kind=='watcher':
        # Hinged straight-away paddle with salt-bleached identification bar.
        block('Paddle arm',(-.144,-.118,1.322),(.818,.087,.168),'scarlet',(0,.035,0),.024)
        block('Paddle sign',(-.436,-.171,1.335),(.083,.013,.162),'cream',(0,.035,0),.007)
        block('Paddle sign',(-.319,-.171,1.329),(.045,.013,.161),'cream',(0,.035,0),.007)
        block('Counterweight',(.302,-.115,1.429),(.146,.125,.325),'iron',(0,-.34,0),.02)
        # Eye shaped bell housing at the centre.
        bell('Watcher bell',.025,.022,1.317,.193,.31,'patina')
        stone('Acorn finial',(.026,.023,1.672),(.063,.06,.081),'edge',detail=1)
    else:
        for i in (-1,1):
            # Two opposing crossing paddles; a longer pale stripe follows each bevel.
            lower=(.005,-.11,1.261); tip=(i*.447,-.108,1.66)
            obj=block('Shear paddle',((tip[0]+lower[0])/2,-.12,(tip[2]+lower[2])/2),(.155,.085,.625),'scarlet',(0,i*.835,0),.026)
            obj=block('Salt mark',(i*.344,-.17,1.568),(.151,.013,.092),'cream',(0,i*.835,0),.006)
        axle('Scissor hinge',(-.002,-.16,1.25),.138,.118,'iron')
        stone('Ice counterweight',(.091,.018,.916),(.127,.118,.181),'ice',(.28,0,-.12),1)
    axle('Signal lamp casing',(-.014,-.179,1.265),.117,.136,'brass')
    axle('Signal lamp',(-.014,-.249,1.265),.074,.020,'wick')



def chain_link(label,c,rx,rz,radius,alternate=False):
    x,y,z=c
    count=10
    for i in range(count):
        theta=TAU*i/count
        phi=TAU*(i+1)/count
        def at(a):
            u=rx*math.cos(a)
            return (x+u*(.5 if alternate else 1),y+u*(.85 if alternate else .08),z+rz*math.sin(a))
        spar(label,at(theta),at(phi),radius,radius,'pewter',6)


def hook():
    base(False)
    part('Body',(0,0,.49))
    rings('Quayside foot',[(.152,.325,.251,.015,.02),(.201,.346,.263,.015,.02),(.32,.276,.218,.015,.02)],'iron',12,.12)
    support((.171,.051,.23),(.278,.067,1.551),.165)
    support((.146,.053,.823),(-.281,.061,1.434),.094)
    support((-.371,.043,1.429),(.410,.067,1.554),.155)
    for x,z in ((.194,.591),(.22,.96),(.247,1.26)):
        block('Iron strap',(x,.057,z),(.179,.149,.061),'iron',(0,-.075,0))
    axle('Windlass',(.091,-.07,.407),.187,.201,'iron')
    axle('Winding drum',(.09,-.18,.407),.13,.052,'brass')
    for i in range(6):
        a=TAU*i/6
        spar('Windlass flange',(.091,-.219,.407),(.09+.143*math.cos(a),-.219,.407+.143*math.sin(a)),.016,.009,'edge',5)
    spar('Winding rope',(-.048,.047,.42),(-.287,.05,1.397),.023,.024,'rope')
    part('Head',(-.311,-.015,1.423))
    axle('Sheave',(-.307,-.011,1.405),.17,.15,'scarlet')
    axle('Sheave pin',(-.307,-.094,1.405),.054,.031,'edge')
    chain_link('Lift chain',(-.335,-.054,1.202),.045,.090,.016)
    chain_link('Lift chain',(-.335,-.061,1.074),.050,.086,.017,True)
    # Thick square-section forged hook. A tapered open point differentiates it
    # from the diagonal breaker's two crossed red blades.
    line=[(-.331,.994,.052),(-.350,.882,.060),(-.400,.787,.069),
          (-.407,.687,.076),(-.364,.603,.075),(-.271,.561,.070),
          (-.170,.589,.062),(-.101,.666,.048),(-.095,.755,.021),(-.132,.798,.004)]
    verts=[]
    for i,(x,z,r) in enumerate(line):
        prev=line[max(0,i-1)]; nex=line[min(len(line)-1,i+1)]
        dx,dz=nex[0]-prev[0],nex[1]-prev[1]; norm=math.hypot(dx,dz)
        nx,nz=-dz/norm,dx/norm
        for j in range(8):
            a=TAU*(j+.5)/8
            verts.append((x+nx*r*math.cos(a),-.077+r*.84*math.sin(a),z+nz*r*math.cos(a)))
    faces=[tuple(reversed(range(8)))]
    for i in range(len(line)-1):
        for j in range(8):
            k=(j+1)%8
            faces.append((8*i+j,8*i+k,8*(i+1)+k,8*(i+1)+j))
    faces.append(tuple(range(len(verts)-8,len(verts))))
    mesh('Forged hook',verts,faces,'scarlet')


def ice_shard(x,y,z,rx,ry,h,dx,dy,color,n=5):
    verts=[]
    for height,scale,ox,oy in ((0,.84,0,0),(.54,1,.32,.32)):
        for i in range(n):
            angle=TAU*i/n
            verts.append((x+dx*ox+rx*scale*math.cos(angle),y+dy*oy+ry*scale*math.sin(angle),z+h*height))
    verts.append((x+dx,y+dy,z+h))
    faces=[tuple(reversed(range(n)))]
    for i in range(n):
        k=(i+1)%n;faces.extend([(i,k,k+n,i+n),(i+n,k+n,2*n)])
    o=mesh('Cleaved ice',verts,faces,color)
    o.data.materials.append(material('icebright' if color=='ice' else 'ice'))
    for i,p in enumerate(o.data.polygons):
        if i%5==1:p.material_index=1
    return o


def ice():
    base(False)
    part('Body',(0,0,.43))
    ice_shard(-.25,.126,.118,.34,.228,1.34,-.23,.12,'icedark',6)
    ice_shard(.336,.105,.13,.224,.252,1.15,.10,.01,'ice',6)
    ice_shard(.03,.19,.132,.243,.189,1.13,.14,.12,'ice',5)
    support((-.25,-.06,.22),(-.21,.06,1.56),.118)
    support((.255,.067,.34),(.144,.108,1.478),.119)
    support((-.303,.055,1.53),(.323,.098,1.45),.169)
    block('Snow crust',(-.012,.059,1.59),(.699,.159,.059),'icebright',(0,.117,.075),.022)
    spar('Broken cross brace',(.229,.006,.56),(-.248,.021,1.28),.056,.059,'umber',6)
    part('Head',(0,-.071,1.48))
    bell('Stranded bell',-.038,-.092,.792,.295,.578,'copper')
    rings('Foundry band',[(1.04,.216,.213,-.038,-.092),(1.075,.214,.210,-.038,-.092)],'patina',16,math.pi/16)
    spar('Bell crown',(-.039,-.093,1.32),(-.039,-.083,1.51),.056,.049,'edge')
    spar('Clapper pivot',(-.038,-.091,.885),(-.074,-.162,.709),.025,.042,'umber')
    stone('Clapper',(-.073,-.164,.697),(.058,.055,.064),'edge',detail=1)
    part('Body',(0,0,.43))
    ice_shard(-.375,-.089,.117,.193,.136,.769,-.13,-.11,'ice',6)
    ice_shard(.277,-.074,.143,.178,.14,.64,.206,-.112,'ice',5)
    ice_shard(-.105,-.206,.14,.228,.147,.48,-.035,-.157,'ice',6)
    ice_shard(.134,-.235,.141,.161,.125,.51,.148,-.124,'icedark',5)


def combine_group(name):
    """Combine static carvings into one mesh per articulated pivot; preserve material draws."""
    objs=groups[name]
    if not objs:return None
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objs:
        obj.select_set(True)
        bpy.context.view_layer.objects.active=obj
        if obj.modifiers:bpy.ops.object.convert(target='MESH')
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.join()
    obj=bpy.context.object
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.context.scene.cursor.location=roots[name]
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR',center='MEDIAN')
    obj.name=name
    obj.data.name=name+' carving'
    return obj


def poses(obj,kind,axis,angles,times):
    name=obj.name+' '+kind
    action=bpy.data.actions.new(name)
    ad=obj.animation_data_create()
    ad.action=action
    for frame,angle in zip(times,angles):
        obj.rotation_euler[axis]=math.radians(angle)
        obj.keyframe_insert(data_path='rotation_euler',frame=frame,group='Carved pivot')
    track=ad.nla_tracks.new()
    track.name=kind
    track.strips.new(name,1,action)
    track.mute=True
    ad.action=None
    obj.rotation_euler=(0,0,0)


def assemble(human):
    pieces={name:combine_group(name) for name in groups}
    root=bpy.data.objects.new('Miniature', None)
    bpy.context.collection.objects.link(root)
    for name,obj in pieces.items():
        parent=pieces['Body'] if name not in ('Body','Base') else root
        # Both objects have translation only; inverse-bind the rest position.
        delta=obj.location.copy()-parent.location
        obj.parent=parent; obj.location=delta
    poses(pieces['Head'],'idle',2,[0,-3,1,0],[1,30,69,96])
    poses(pieces['Body'],'stride',1,[0,-4,3,0],[1,5,11,17])
    poses(pieces['Head'],'signal',1,[0,-9,4,0],[1,8,13,22])
    poses(pieces['Body'],'flinch',0,[0,-13,4,0],[1,5,11,19])
    if human:
        poses(pieces['RightArm'],'signal',0,[0,16,-7,0],[1,7,13,22])
        poses(pieces['LeftArm'],'stride',0,[0,-10,5,0],[1,5,11,17])
    return root,pieces


def add_light(name,loc,at,energy,size,rgb):
    bpy.ops.object.light_add(type='AREA',location=loc)
    obj=bpy.context.object;obj.name=name
    obj.rotation_euler=(Vector(at)-obj.location).to_track_quat('-Z','Y').to_euler()
    obj.data.energy=energy;obj.data.shape='DISK';obj.data.size=size;obj.data.color=rgb


def render(kind,pieces):
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.samples=80;scene.cycles.use_denoising=False
    scene.render.film_transparent=True
    scene.render.resolution_x=scene.render.resolution_y=320
    scene.render.resolution_percentage=100
    scene.render.image_settings.color_mode='RGBA'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.world.color=(.21,.22,.25)
    add_light('Low autumn sun',(-3.3,-4.5,5.6),(0,0,1),590,3.8,(1,.84,.64))
    add_light('Open river sky',(3,-2.5,3.7),(0,0,1),365,4.,(.66,.83,1))
    add_light('Winter rim',(-.1,2.4,4),(0,0,.9),550,2.2,(.93,.89,.73))
    bpy.ops.object.camera_add()
    cam=bpy.context.object
    cam.data.type='ORTHO'
    # Shared 3/4 front view. Vertically centre the projected silhouette; keep
    # the plinth origin on the horizontal centreline for overlay alignment.
    target=Vector((0,0,1))
    offset=Vector((2.3,-8,3.4)).normalized()*8
    cam.location=target+offset;cam.rotation_euler=(-offset).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()
    inv=cam.matrix_world.inverted()
    pts=[inv @ (ob.matrix_world @ v.co) for ob in pieces.values() for v in ob.data.vertices]
    xmin,xmax=min(p.x for p in pts),max(p.x for p in pts)
    ymin,ymax=min(p.y for p in pts),max(p.y for p in pts)
    cam.data.ortho_scale=max((ymax-ymin)/.91,2*max(abs(xmin),abs(xmax))/.94)
    cam.location+=cam.rotation_euler.to_quaternion() @ Vector((0,(ymax+ymin)/2,0))
    scene.camera=cam;scene.render.filepath=str(OUT/(kind+'.png'))
    bpy.ops.render.render(write_still=True)


def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global active
    MATERIALS.clear();groups.clear();roots.clear();active='Body'
    scene=bpy.context.scene
    scene.world=bpy.data.worlds.new('Overcast')
    scene.render.fps=24
    if kind in ('watcher','shear'):machine(kind)
    elif kind=='hook':hook()
    else:{'lida':lida,'dora':dora,'ilya':ilya,'ice':ice}[kind]()
    root,pieces=assemble(kind in ('lida','dora','ilya'))
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    root.select_set(True)
    for obj in pieces.values():obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(kind+'.glb')),use_selection=True,
                              export_animation_mode='NLA_TRACKS',export_yup=True)
    render(kind,pieces)

if __name__=='__main__':
    kinds=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['lida','dora','ilya','watcher','shear','hook','ice']
    for kind in kinds:
        build(kind)
