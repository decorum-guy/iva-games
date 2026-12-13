"""Blender 5.1. Run from repository root. Coordinates below are game X/up/Z.
The magenta enamel swatch becomes the company's livery at load time.
"""
import bpy
import math
from math import sin, cos, pi, tau
from pathlib import Path
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path(__file__).resolve().parents[3]
target = root / 'games/party/src/nightline/models'
target.mkdir(parents=True, exist_ok=True)
studio = root / '.qa/party/studio'
studio.mkdir(parents=True, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0

ink, iron, brass, pearl, white = '101931', '354964', 'ffb64f', 'ffdf94', 'fff6d8'
red, sea, blue, trim, paint = 'c93346', '107779', '194f92', '864442', 'ff00ff'
verts, faces, colors = [], [], []
mat = bpy.data.materials.new('Fired enamel')
mat.use_nodes = True
nodes = mat.node_tree.nodes
att = nodes.new('ShaderNodeVertexColor')
att.layer_name = 'Glaze'
shader = nodes.get('Principled BSDF')
mat.node_tree.links.new(att.outputs[0], shader.inputs['Base Color'])
shader.inputs['Metallic'].default_value = 0.19
shader.inputs['Roughness'].default_value = 0.41

def finish(name, location):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    mesh.update()
    assert not mesh.validate(), name
    attr = mesh.color_attributes.new('Glaze', 'BYTE_COLOR', 'POINT')
    for cell, rgb in zip(attr.data, colors):
        cell.color_srgb = [v / 255 for v in bytes.fromhex(rgb)] + [1]
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    verts.clear()
    colors.clear()
    faces.clear()

def section(points, c):
    ring = list(range(len(verts), len(verts) + len(points)))
    verts.extend(points)
    colors.extend([c] * len(points))
    return ring

def join(a, b):
    for k in range(len(a)):
        faces.append((a[k-1], a[k], b[k], b[k-1]))

def shell(rings, color):
    ids = [section(ring, color) for ring in rings]
    faces.append(tuple(reversed(ids[0])))
    for a,b in zip(ids, ids[1:]):
        join(a, b)
    faces.append(tuple(ids[-1]))

def turn(c, pos, profile, n=12, axis=(0,1,0), phase=0):
    v = Vector(axis).normalized()
    x = Vector((0,0,1) if abs(v.x) > .95 else (1,0,0))
    y = v.cross(x).normalized()
    x = y.cross(v)
    rays = [x*cos(phase+tau*j/n) + y*sin(phase+tau*j/n) for j in range(n)]
    shell([[Vector(pos) + v*h + ray*r for ray in rays] for h,r in profile],c)

def bar(c, a, b, r, n=7):
    v = Vector(b)-Vector(a)
    turn(c, a, [(0, r),(v.length,r)], n, v)

def box(c,x,y,z,w,h,d,bevel=0):
    a,b=w/2,d/2
    pts = [(-a,b),(a,b),(a,-b),(-a,-b)]
    if bevel:
        r=min(bevel,min(a,b)*.8)
        pts=[(-a,b-r),(-a+r,b),(a-r,b),(a,b-r),(a,-b+r),(a-r,-b),(-a+r,-b),(-a,-b+r)]
    shell([[(x+i,y+j,z+k) for i,k in pts] for j in (-h/2,h/2)],c)

def disk(c,x,y,z,r,depth,n=14):
    turn(c,(x,y,z),[(-depth/2,r),(depth/2,r)],n,(0,0,1))

# The Swift, a 0-6-0. Its left-facing lamp and buffers project past the running board.
box(ink,0,.225,0,1.44,.15,.55,.055)
box(red,0,.312,0,1.48,.065,.63,.039)
box(brass,0,.355,0,1.44,.034,.59)
turn(paint,(0,.576,0),[(-.63,.213),(-.58,.247),(.29,.247)],14,(1,0,0))
# Raised iron boiler straps stay distinct even on the brass-coloured train.
for x in [-.58,-.293,.132]:
    turn(ink,(x,.576,0),[(-.013,.253),(.043,.253)],14,(1,0,0))
    turn(brass,(x,.576,0),[(0,.257),(.03,.257)],14,(1,0,0))
turn(ink,(0,.576,0),[(-.708,.14),(-.66,.22),(-.599,.23)],14,(1,0,0))
turn(brass,(0,.576,0),[(-.74,.139),(-.704,.141)],14,(1,0,0))
turn(white,(0,.576,0),[(-.795,.077),(-.739,.103)],12,(1,0,0))
# Tapered pilot and a pair of projecting buffer heads.
box(ink,-.737,.292,0,.07,.092,.606,.026)
for z in (-.212,.212):
    turn(iron,(-.765,.288,z),[(-.055,.046),(.012,.036)],8,(1,0,0))
    turn(brass,(-.818,.288,z),[(-.024,.058),(0,.065)],8,(1,0,0))
for z in [-.24,0,.24]:
    bar(brass,(-.69,.325,z),(-.803,.134,z),.033)
turn(ink,(-.462,0,0),[(.77,.106),(.92,.077),(1.072,.141)],10)
turn(brass,(-.462,0,0),[(1.064,.147),(1.105,.147),(1.105,.109),(1.074,.109)],10)
turn(ink,(-.462,0,0),[(1.075,.108),(1.08,.108)],10)
turn(ink,(-.079,0,0),[(.792,.141),(.845,.132)],10)
turn(brass,(-.079,0,0),[(.766,.132),(.863,.123),(.915,.083),(.94,.042)],10)
box(paint,.46,.611,0,.468,.545,.562,.05)
box(white,.459,.751,0,.392,.211,.581)
for side in [-1,1]:
    # Trim below the two windows. A brass medallion and a warm sidelight.
    box(ink,.458,.625,side*.286,.432,.034,.027)
    disk(ink,.459,.488,side*.288,.099,.026,10)
    disk(brass,.459,.488,side*.309,.069,.021,10)
    disk(white,.459,.488,side*.326,.026,.016,8)
    bar(iron,(-.547,.562,side*.268),(.22,.562,side*.268),.019,6)
    for x in (-.513,.094):
        bar(brass,(x,.554,side*.229),(x,.559,side*.263),.027,6)
for x in [.269,.469,.651]:
    box(iron,x,.762,0,.036,.233,.598)
box(brass,.465,.898,0,.573,.052,.662,.046)
box(ink,.465,.964,0,.589,.103,.681,.052)
box(paint,.465,1.026,0,.517,.028,.534,.029)
# A little cream lozenge on the cab repeats the company's station flag.
shell([[(.465-r,h,0),(.465,h,r),(.465+r,h,0),(.465,h,-r)]
       for r,h in ((.167,1.041),(.135,1.063))],white)
finish('Swift',(0,0,0))

for sign in (-1,1):
    z=.265*sign
    disk(ink,0,0,z,.174,.071)
    disk(red,0,0,z+.036*sign,.14,.026)
    for k in range(6):
        a=k*pi/3
        bar(brass,(0,0,z+.053*sign),(.127*cos(a),.127*sin(a),z+.053*sign),.014,5)
    disk(pearl,0,0,z+.058*sign,.046,.03,8)
finish('Axle',(1.7,0,.2))
for sign in (-1,1):
    box(iron,0,0,sign*.339,1.005,.059,.028)
    for x in (-.446,0,.446):
        disk(brass,x,0,sign*.363,.043,.033,8)
finish('Rod',(1.7,0,.6))

# Through-truss bridge. The railhead is 0.176 above the island datum.
# Leave a dark shoulder outside both enamel rails. At phone scale the
# turquoise viaduct otherwise has almost no edge against the water.
box(ink,0,-.021,0,1,.11,.816,.012)
for k in range(11):
    box(trim,(k-5)/11,.056,0,.045,.054,.612)
for side in [-1,1]:
    box(ink,0,.061,side*.365,1,.058,.081)
    box(paint,0,.123,side*.26,1,.106,.112)
    box(brass,0,-.285,side*.384,.965,.061,.057)
    for k in range(4):
        for t in [-1,1]:
            bar('47668b',((k-1.5)*.24,-.257,side*.382),((k-1.5)*.24+t*.12,-.064,side*.382),.028,6)
    for k in [-.43,.43]:
        box(pearl,k,-.368,side*.266,.089,.604,.17,.022)
        box(iron,k,-.133,side*.266,.112,.12,.197,.018)
finish('Viaduct',(0,2,0))

# Brass departure gate and twin platform clocks.
for x in [-.414,.414]:
    box(ink,x,.451,0,.089,.882,.17)
    box(brass,x,.15,0,.14,.246,.22)
    box(white,x,.662,0,.142,.2,.202)
box(paint,0,.846,0,1.079,.145,.35,.08)
box(ink,0,.941,0,1.14,.067,.412,.09)
# Enamel fascia and a curved canopy with a brass ridge over the clocks.
shell([[(x,y,z) for z,y in ((-.266,.956),(-.266,1.025),(-.09,1.10),(.09,1.10),(.266,1.025),(.266,.956))]
       for x in (-.616,.616)],paint)
box(brass,0,1.098,0,1.23,.035,.157,.028)
for t in [-1,1]:
    box(brass,0,.96,t*.26,1.243,.041,.045)
    box(ink,0,.878,t*.175,.745,.062,.047)
for t in [-1,1]:
    disk(ink,0,.928,.28*t,.205,.13)
    disk(pearl,0,.928,.355*t,.161,.032)
    bar(ink,(0,.928,.378*t),(0,1.064,.378*t),.021)
    bar(ink,(0,.928,.378*t),(.097*t,.887,.378*t),.021)
finish('Platform',(2,2,0))

# The city of China pours the tide from a blue-and-white porcelain pot.
turn(white,(0,0,0),[(.04,.39),(.23,.43),(.49,.709),(.873,.783),(1.2,.642),(1.383,.371)],18)
for h,r in [(.22,.476),(.443,.695),(1.192,.664),(1.374,.456)]:
    turn(blue,(0,h,0),[(0,r),(.07,r)],18)
turn(blue,(0,1.44,0),[(0,.516),(.15,.359),(.205,.063)],18)
turn(brass,(0,1.64,0),[(0,.092),(.097,.154),(.182,.098)],10)
for k in range(10):
    a=k*tau/10
    turn(blue,(.742*sin(a),.84,.742*cos(a)),[(-.21,.04),(0,.155),(.21,.04)],6)
handle=[(.622,.546,0),(.98,.627,0),(1.129,.884,0),(1.134,1.228,0),(.86,1.335,0),(.546,1.155,0)]
for a,b in zip(handle,handle[1:]): bar(brass,a,b,.083)
turn(white,(-.491,.636,0),[(0,.258),(.45,.167),(.988,.123),(1.072,.207)],12,(-.66,.86,0))
turn(blue,(-.491,.636,0),[(1.031,.197),(1.129,.212)],12,(-.66,.86,0))
finish('Porcelain',(-3,0,0))

# Midnight. A brass ring, stars, moon and a clock set two minutes before twelve.
for side in [-1,1]:
    box(blue,side*.627,.574,0,.392,1.118,.524,.058)
    turn(sea,(side*.627,1.113,0),[(0,.354),(.34,.167),(.586,.021)],8)
    for y in [.522,.844]:box(pearl,side*.627,y,.27,.15,.197,.041)
box(ink,0,.76,0,.892,1.442,.754,.115)
box(brass,0,.723,0,.963,.127,.826)
disk(brass,0,1.376,.268,.633,.421,24)
disk(blue,0,1.376,.506,.559,.086,24)
for k in range(12):
    a=k*tau/12
    disk(pearl,.455*sin(a),1.376+.455*cos(a),.566,.044,.038,6)
for a in [-.215,.041]:
    bar(white,(0,1.376,.62),(.395*sin(a),1.376+.395*cos(a),.62),.041)
disk(red,0,1.376,.661,.075,.04,10)
for j in range(14):
    a=1+j*(tau-2)/14
    b=1+(j+1)*(tau-2)/14
    bar(brass,(.407*cos(a),2.21+.336*sin(a),.11),(.407*cos(b),2.21+.336*sin(b),.11),.027+.073*sin(j*pi/14))
disk(pearl,.174,2.184,.113,.124,.088,5)
finish('Midnight',(0,-3,0))

# Mirage flies a striped gas balloon over the wharf.
turn(trim,(0,0,0),[(.06,.213),(.488,.312)],8)
turn(brass,(0,.451,0),[(0,.339),(.088,.343)],8)
for side in (-1,1):
    for z in (-.148,.148):
        bar(ink,(.199*side,.426,z),(.374*side,1.041,z),.033)
def gore(a,r,h): return (r*sin(a),h,r*cos(a))
for k in range(12):
    a,b=tau*k/12,tau*(k+1)/12
    prof=[(.22,.81),(.696,1.29),(.811,1.664),(.682,2.057),(.406,2.296),(.045,2.384)]
    shell([[gore(a,r,h),gore(b,r,h),gore(b,r*.87,h),gore(a,r*.87,h)] for r,h in prof],red if k%2 else white)
turn(brass,(0,1.6,0),[(0,.812),(.104,.823)],12,phase=pi/6)
turn(blue,(0,.737,0),[(0,.23),(.123,.292)],12)
finish('Mirage',(3,-3,0))

# Ice palace, built of staggered tapered hexagonal towers.
for x,z,h,r in [(-.553,.142,1.325,.33),(.554,.216,1.627,.328),(.289,-.334,1.291,.41),(-.156,-.191,1.827,.431),(0,.468,.878,.34)]:
    turn('b9e8ff',(x,0,z),[(.04,r),(h-.162,r*.812),(h,r)],6)
    turn(blue,(x,h,z),[(0,r*1.14),(.48,r*.36),(.646,.021)],6)
    turn(pearl,(x,h-.119,z),[(0,r*1.012),(.073,r*1.026)],6)
    box(blue,x,h-.383,z+r*.74,r*.68,.274,.097,.03)
    box(white,x,h-.388,z+r*.823,r*.454,.202,.084)
finish('Frost',(3,0,0))
# Mist. Stripes wrap a tapered harbour light, with an iron lantern gallery.
mast=(-.14,0,-.055)
turn(ink,mast,[(0,.58),(.17,.58),(.24,.48)],12)
for k in range(4):
    r=.48-k*.048
    turn(white if k%2==0 else red,mast,[(.22+.328*k,r),(.55+.328*k,r-.048)],12)
turn(ink,mast,[(1.52,.32),(1.61,.524),(1.69,.526)],12)
turn(brass,mast,[(1.68,.527),(1.742,.527)],12)
turn(pearl,mast,[(1.745,.314),(2.116,.315)],10)
for k in range(6):
    a=tau*k/6
    x,z=mast[0]+sin(a)*.32,mast[2]+cos(a)*.32
    box(iron,x,1.93,z,.047,.39,.047)
turn(ink,mast,[(2.105,.438),(2.176,.432),(2.385,.106)],12)
turn(brass,mast,[(2.34,.097),(2.5,.091),(2.583,.01)],8)
disk(white,-.14,1.93,.273,.136,.075,10)
for h in [.6,1.174]:
    disk(ink,-.14,h,.385-h*.117,.106,.066,9)
    disk(pearl,-.14,h,.423-h*.117,.058,.048,8)
box(pearl,-.59,.257,.368,.55,.49,.539,.05)
box(red,-.59,.541,.368,.638,.143,.61,.045)
box(blue,-.59,.223,.638,.162,.369,.041)
finish('HarbourLight',(-3,3,0))

# Hotel. Stepped Art Deco wings, illuminated window ribbons and a red awning.
cream='f2cfa0'
jade='0b756f'
for col in [-1,0,1]:
    x=col*.563
    h=1.054 if col else 1.77
    z=-.082 if col else .055
    box(cream,x,h/2,z,.619,h,.75,.07)
    for j in range(2 if col else 4):
        y=.46+.293*j
        box(iron,x,y,z+.37,.506,.19,.039)
        for dx in [-.146,0,.146]:
            box(pearl,x+dx,y,z+.402,.096,.129,.03)
    box(brass,x,h-.034,z,.696,.111,.823,.055)
    box(jade,x,h+.065,z,.696,.098,.827,.048)
    box(jade,x,h+.19,z,.464,.161,.56,.056)
    for sign in [-1,1]:
        box(pearl,x+sign*.262,h/2,z+.37,.047,h,.089)
    if col:
        for dy in [.48,.785]:
            box(blue,x+col*.305,dy,z,.046,.138,.509)
        turn(brass,(x,h+.25,z),[(0,.077),(.32,.021)],6)
box(brass,0,2.073,.04,.293,.123,.36,.065)
turn(brass,(0,2.114,.035),[(0,.077),(.333,.018)],6)
box(ink,0,.23,.481,.346,.46,.115,.016)
for col in range(-2,3):
    box(red if col%2==0 else white,col*.144,.528,.59,.146,.114,.446)
box(brass,0,.064,.713,.762,.127,.247,.067)
finish('GrandHotel',(-3,-3,0))

# Dome. A blue glass planetarium with a tilted brass meridian and a tiny moon.
turn(pearl,(0,0,0),[(0,.834),(.189,.861),(.731,.779)],14)
turn(ink,(0,.172,0),[(0,.865),(.076,.83)],14)
for k in range(10):
    a=k*tau/10
    x,z=sin(a)*.783,cos(a)*.783
    turn(jade,(x,.245,z),[(0,.142),(.413,.128)],6)
turn(brass,(0,.664,0),[(0,.91),(.128,.91)],16)
turn('1674AD',(0,.78,0),[(0,.837),(.375,.748),(.63,.523),(.78,.28),(.821,.046)],16)
for k in range(6):
    a=k*tau/6
    ribs=[(sin(a)*r,h,cos(a)*r) for h,r in [(.793,.842),(1.169,.753),(1.435,.529),(1.587,.236)]]
    for b,c in zip(ribs,ribs[1:]): bar(pearl,b,c,.035,5)
# Elliptical orbit is tilted towards the camera to read at thumbnail scale.
ring=[(.977*cos(a),1.187+.35*cos(a)+.872*sin(a),-.25-.216*cos(a)) for a in [tau*i/20 for i in range(21)]]
for a,b in zip(ring,ring[1:]): bar(brass,a,b,.056,6)
turn('ffc363',ring[3],[(-.244,.081),(-.109,.222),(.09,.226),(.229,.12)],9)
turn(pearl,(0,1.51,0),[(0,.145),(.254,.055)],8)
finish('Planetarium',(3,3,0))

# Whisper. A wind-up gramophone; the mouth is an open, pleated double shell.
# Place the deck to the rear so the record and winding key clear the wharf.
box(ink,0,.135,.015,1.62,.21,1.19,.079)
box('893646',0,.374,.015,1.51,.397,1.075,.055)
box(brass,0,.562,.015,1.69,.105,1.172,.074)
box(trim,0,.638,.015,1.578,.071,1.08,.056)
for x in (-.615,.615):
    box(pearl,x,.374,.54,.146,.352,.104)
box(brass,0,.373,.56,.67,.242,.043,.022)
box(ink,0,.365,.593,.385,.099,.037)
turn(ink,(.253,.67,.013),[(0,.49),(.06,.49)],20)
turn('eb5741',(.253,.73,.013),[(0,.19),(.018,.19)],12)
bar(pearl,(.25,.737,.01),(.25,.82,.01),.059)
bar(brass,(.702,.692,-.356),(.383,.823,.209),.044)
bar(iron,(.383,.821,.209),(.36,.744,.212),.072)
bar(brass,(.743,.38,0),(.953,.38,0),.046)
bar(brass,(.953,.38,0),(.953,.38,.34),.046)
bar(red,(.954,.38,.34),(1.142,.38,.34),.067)
p0=(.451,1.025,-.47)
bar(brass,(.401,.672,-.441),p0,.111,10)
axis=Vector((-.668,.593,.449)).normalized()
side=axis.cross(Vector((0,0,1))).normalized()
up=axis.cross(side)
def bell(h,r):
    return [Vector(p0)+axis*h+(side*cos(a)+up*sin(a))*r*(1 if i%2 else .885)
            for i,a in enumerate(j*tau/20 for j in range(20))]
wall=[]
for h,r,col in [(0,.145,'98502e'),(.48,.225,'e78428'),(.782,.426,brass),
                (1,.847,'ffb840'),(1.055,.851,pearl),(1.059,.764,'ffdc73'),
                (.833,.393,'ec8429'),(.518,.206,'a54120'),(.389,.122,ink)]:
    edge=section(bell(h,r),col)
    if wall: join(wall,edge)
    else: faces.append(tuple(reversed(edge)))
    wall=edge
faces.append(tuple(wall))
for a,b in zip(bell(.782,.435)[1::2],bell(1.02,.852)[1::2]):
    bar(pearl,a,b,.023,4)
finish('Gramophone',(-6,3,0))

# Cape. The compass is tipped toward the game's top-down camera.
for side in (-1,1):
    box(jade,side*.73,.403,-.146,.265,.75,.698,.05)
    box(brass,side*.731,.818,-.145,.338,.141,.796,.044)
box(ink,0,.167,.026,1.91,.298,.87,.115)
box(pearl,0,.348,.03,1.806,.136,.75,.043)
face=Vector((0,.63,.778)).normalized()
origin=Vector((0,1.085,-.055))
sky=Vector((0,face.z,-face.y))
east=Vector((1,0,0))
turn(iron,origin,[(-.20,.88),(-.11,1.012),(.053,1.012)],24,face)
turn(brass,origin,[(.051,1.041),(.172,1.041),(.228,.938)],24,face)
turn('0c3763',origin,[(.221,.891),(.237,.891)],24,face)
for k in range(16):
    direction=east*cos(k*pi/8)+sky*sin(k*pi/8)
    bar(white if k%4==0 else brass,origin+face*.241+direction*(.587 if k%4==0 else .758),
        origin+face*.241+direction*.867,.049 if k%4==0 else .028,5)
north=(sky*.793-east*.61).normalized()
rim=north.cross(face)
for sign,colorset in [(1,('fc3446','be2536')),(-1,('ffe7b0','fffdfa'))]:
    for j in (-1,1):
        inset=origin+face*.26
        points=[inset+north*(.84*sign),inset+rim*(j*.233),inset+face*.168]
        if (points[1]-points[0]).cross(points[2]-points[0]).dot(face)<0: points.reverse()
        faces.append(tuple(section(points,colorset[j>0])))
turn(brass,origin,[(.388,.163),(.49,.143)],12,face)
turn(ink,origin,[(.485,.073),(.505,.065)],8,face)
finish('Compass',(-6,0,0))

# Quartz. Cleaved hexagonal columns with differently coloured prismatic facets.
turn(iron,(0,.02,0),[(0,.934),(.201,.842)],9)
def quartz(base,vec,r,palette):
    v=Vector(vec).normalized()
    x=v.cross(Vector((0,0,1))).normalized()
    y=v.cross(x)
    ray=[x*cos(a)+y*sin(a) for a in [tau*i/6+.19 for i in range(6)]]
    stem=Vector(base)
    a=[stem+q*r*.79 for q in ray]
    b=[stem+Vector(vec)+q*r for q in ray]
    apex=stem+Vector(vec)+v*r*1.48
    for i in range(6):
        faces.append(tuple(section([a[i-1],a[i],b[i],b[i-1]],palette[i%3])))
        faces.append(tuple(section([b[i-1],b[i],apex],palette[3+i%2])))
    faces.append(tuple(section(list(reversed(a)),ink)))
aqua=('008190','23cacb','1395ad','b5fff1','73faff')
lilac=('3958b9','a16bea','697dee','fae6ff','cfb8ff')
quartz((-.15,.08,-.06),(.065,1.675,-.558),.421,aqua)
quartz((.283,.06,-.13),(.466,1.108,-.056),.383,lilac)
quartz((-.371,.054,.03),(-.53,.81,-.386),.297,lilac)
quartz((-.19,.071,.247),(-.302,.655,.206),.283,aqua)
quartz((.252,.068,.297),(.252,.46,.104),.267,aqua)
turn(brass,(0,.072,0),[(0,.926),(.108,.926)],10)
finish('Geode',(-6,-3,0))

for obj in bpy.context.scene.objects:
    print(obj.name,len(obj.data.vertices),len(obj.data.loop_triangles))
bpy.ops.wm.save_as_mainfile(filepath=str(studio/'Nightline.blend'))
bpy.ops.export_scene.gltf(filepath=str(target/'nightline.glb'), export_format='GLB',
    # Flat enamel uses face normals in the fragment shader. Omitting per-corner
    # normals lets the islands, trusses and wheels share their indexed vertices.
    export_yup=True, export_normals=False, export_animations=False, export_texcoords=False, export_vertex_color='ACTIVE',
    export_materials='EXPORT', export_attributes=False, export_cameras=False, export_lights=False)
