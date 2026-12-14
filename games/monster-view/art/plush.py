"""Sculpt Plush, the travelling photographer. Authored in walkable tile units.
Run with Blender 5.1 in background, factory startup, two threads. No add-ons or
external assets required. The +Z axis in this script points toward the lens.
"""
import bpy
import math
import random
from math import sin, cos, pi
from mathutils import Vector as V, Euler
from pathlib import Path

here = Path(__file__).resolve().parent
result = here.parent / "media" / "plush.glb"
rng = random.Random(43603)
tau = 2 * pi
scene = bpy.context.scene
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.context.preferences.filepaths.save_version = 0


def axes(p):
    return p[0], -p[2], p[1]


def linear(c):
    if not isinstance(c, str):
        return c
    def tr(b):
        u = int(b, 16) / 255
        return u / 12.92 if u < .04045 else ((u + .055) / 1.055) ** 2.4
    return tuple(tr(c[i:i+2]) for i in [0, 2, 4])


def gradient(a, b, t):
    a, b = linear(a), linear(b)
    return tuple(u * (1 - t) + v * t for u, v in zip(a, b))


def material(name, rough, metal=0, fuzz=0):
    m = bpy.data.materials.new(name)
    if not m.use_nodes:
        m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    vc = m.node_tree.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Paint"
    vc.location = (-340, 250)
    m.node_tree.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if fuzz:
        b.inputs["Sheen Weight"].default_value = fuzz
    return m


fur = material("Peach mohair", .78, 0, .17)
canvas = material("Cotton and straw", .72)
enamel = material("Enamel and brass", .32, .15)
glass = material("Glass eyes", .21)

objects = {}
def node(name, p=(0, 0, 0), parent=None, data=None):
    item = bpy.data.objects.new(name, data)
    scene.collection.objects.link(item)
    pivot = V((0, 0, 0))
    if parent:
        item.parent, pivot = objects[parent]
    item.location = axes(V(p) - pivot)
    if not data:
        item.empty_display_type = "PLAIN_AXES"
        item.empty_display_size = .08
    objects[name] = (item, V(p))
    return item


class Part:
    def __init__(self, name, parent, pivot, mat=fur):
        self.name, self.parent, self.pivot, self.mat = name, parent, V(pivot), mat
        self.v, self.c, self.f = [], [], []

    def vertex(self, p, color):
        self.v.append(axes(V(p) - self.pivot))
        self.c.extend([*linear(color), 1])
        return len(self.v) - 1

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v, [], self.f)
        mesh.update()
        mesh.materials.append(self.mat)
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
        attr.data.foreach_set("color", self.c)
        mesh.color_attributes.active_color_index = 0
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        return node(self.name, self.pivot, self.parent, mesh)

    def skin(self, rings, closed=False):
        for lo, hi in zip(rings, rings[1:] + (rings[:1] if closed else [])):
            for j in range(len(lo)):
                k = (j + 1) % len(lo)
                self.f.append((lo[j], lo[k], hi[k], hi[j]))
        if not closed:
            self.f.append(tuple(reversed(rings[0])))
            self.f.append(tuple(rings[-1]))

    def oval(self, p, size, color, rot=(0, 0, 0), n=16, r=10, base=None):
        center, orient = V(p), Euler(rot).to_matrix()
        rings = []
        for j in range(r + 1):
            t = j / r
            u = (t - .5) * (pi - .012)
            c = gradient(base, color, min(1, t * 1.4)) if base else color
            x, y, z = size[0] * cos(u), size[1] * sin(u), size[2] * cos(u)
            rings.append([self.vertex(center + orient @ V((x * sin(tau * i / n), y, z * cos(tau * i / n))), c) for i in range(n)])
        self.skin(rings)

    def profile(self, levels, n=36, inset=None):
        # Elliptical sections run upward. Each section carries baked dye.
        rings = []
        for y, rx, rz, cx, cz, colour in levels:
            line = []
            for j in range(n):
                a = tau * j / n
                p = (cx + rx * sin(a), y, cz + rz * cos(a))
                if inset:
                    p = inset(p, a)
                line.append(self.vertex(p, colour))
            rings.append(line)
        self.skin(rings)

    def stroke(self, centers, radii, colors, n=9, normal=(1, 0, 0), flat=1, closed=False):
        centers = list(map(V, centers))
        def pick(seq, i):
            return seq[i] if isinstance(seq, list) else seq
        rings = []
        ax = V(normal)
        for k, center in enumerate(centers):
            right = centers[(k + 1) % len(centers)] if closed else centers[min(k + 1, len(centers) - 1)]
            left = centers[k - 1] if k or closed else centers[0]
            axis = (right - left).normalized()
            ax = ax - ax.dot(axis) * axis
            if ax.length < .00001:
                ax = axis.orthogonal()
            ax.normalize()
            b = ax.cross(axis)
            r = pick(radii, k)
            color = pick(colors, k)
            rings.append([self.vertex(center + (sin(i * tau / n) * ax + cos(i * tau / n) * b * flat) * r, color) for i in range(n)])
        self.skin(rings, closed)

    def box(self, p, size, radius, col):
        half = V(size) * .5
        sides = [[-h, -h + radius, h - radius, h] for h in half]
        cache = {}
        def index(x):
            k = tuple(x)
            if k not in cache:
                edge = V([sides[i][u] for i, u in enumerate(x)])
                core = V([sides[i][max(1, min(2, u))] for i, u in enumerate(x)])
                cache[k] = self.vertex(V(p) + core + radius * (edge - core).normalized(), col)
            return cache[k]
        for a in range(3):
            b, c = (a + 1) % 3, (a + 2) % 3
            for f in [0, 3]:
                for j in range(3):
                    for k in range(3):
                        quad = []
                        for x, y in ((j,k),(j+1,k),(j+1,k+1),(j,k+1)):
                            ip = [0, 0, 0]
                            ip[a], ip[b], ip[c] = f, x, y
                            quad.append(index(ip))
                        self.f.append(tuple(quad if f else reversed(quad)))

    def band(self, p, rad, thick, col, n=26, tilt=0):
        self.stroke([(p[0] + sin(i*tau/n)*rad, p[1] + cos(i*tau/n)*rad*cos(tilt), p[2] + cos(i*tau/n)*rad*sin(tilt)) for i in range(n)], thick, col, 7, (0, -sin(tilt), cos(tilt)), 1, True)


# The puppet's large shapes are continuous pear and cheek profiles. Taller locks
# close over the seams between them. The face remains clear in a distant shot.
peach, blush, shade, curl = "ff985a", "ff8062", "c5503b", "ffb36b"
cream, vanilla, lemon, amber = "fff4d0", "ffd288", "ffdd74", "ffab32"
teal, petrol, marine = "29b7a4", "0e747b", "223757"
cocoa, chestnut, coral = "451f31", "933740", "ed4244"
node("PlushRig")
node("Body", parent="PlushRig")
node("Face", (0, 1.055, .029), "Body")

belly = Part("Coat", "Body", (0, 0, 0))
body_rows = [
    (.166,.094,.1,0,0,"ac4231"), (.188,.237,.223,0,-.015,shade), (.235,.359,.326,0,-.023,"db623e"),
    (.316,.452,.399,0,-.022,"e0673b"), (.46,.516,.446,0,-.028,"f18446"), (.631,.541,.461,0,-.032,peach),
    (.78,.525,.435,0,-.033,peach), (.902,.481,.392,0,-.048,peach), (1.002,.409,.349,0,-.042,"e27140"),
    (1.145,.322,.271,0,-.03,"bc4935"), (1.203,.107,.079,0,0,shade)
]
belly.profile(body_rows, 42)
belly.oval((0,.617,.171), (.419,.421,.307), vanilla, (-.098,0,0), 28, 16, "d87340")
# A second smaller cream oval runs up into the chin.
belly.oval((0,.675,.251), (.307,.299,.234), "ffdea5", (-.155,0,0), 22, 14, "ed9951")
belly.oval((.015,.412,.435), (.048,.021,.014), "e58e4c", (.38,.09,.04))
# Three small cinnamon freckles make the rear of the character identifiable.
for a, b, d, r in [(.269,.54,-.411,.063),(.339,.609,-.378,.04),(.371,.526,-.333,.027)]:
    belly.oval((a,b,d),(r,r*1.1,.025), "ffd287", (0,-.79,0), 12, 6)

def locks(part, levels, rules, head=False):
    for row, count, length, width in rules:
        y, rx, rz, cx, cz, _ = levels[row]
        for j in range(count):
            a = (j + (row*.53) + rng.uniform(-.135,.135))*tau/count
            if (cos(a) > (.5 if head else .658) and y < 1.48):
                continue
            u = V((sin(a), 0, cos(a)))
            v = V((cos(a), 0,-sin(a)))
            fall = V((0,-1,0))
            c = V((cx+rx*sin(a), y, cz+rz*cos(a))) - u*.032
            h = length * rng.uniform(.85, 1.36)
            w = width * rng.uniform(.70, 1.17)
            bend = rng.uniform(.02, .059) * (1 if sin(2*a+.2) > 0 else -1)
            tint = rng.choice(["ffac63","ffa260", "ff9651", "ffb06b","ffa15b"]) if y > .48 else "f3894e"
            dark = gradient(tint, "aa3532", .31)
            part.stroke([c-fall*.04, c+u*.026, c+fall*(.29*h)+u*.042+v*bend*.25,
                         c+fall*(.68*h)+u*.031+v*bend, c+fall*(.92*h)+u*.039+v*bend*1.48, c+fall*h+u*.044+v*bend*1.8],
                        [w*.43,w*.97,w,w*.726,w*.32,.002],
                        [dark,tint,tint,tint,gradient(tint,vanilla,.16),gradient(tint,vanilla,.46)], 9, v,.51)

locks(belly,body_rows,[(4,28,.125,.061),(5,31,.166,.067),(6,30,.163,.068),(7,27,.152,.073),(8,24,.169,.071)])
belly.finish()

tail = Part("Tail","Body",(0,.48,-.423))
tail.stroke([(0,.482,-.398), (0,.489,-.52),(-.057,.565,-.605),(-.079,.667,-.627),(-.034,.747,-.624),(.019,.758,-.619),(.046,.729,-.616)],
            [.069,.104,.112,.129,.074,.037,.005],[shade,"ea693f",peach,peach,vanilla,cream,cream], 14)
tail.oval((-.038,.622,-.588),(.144,.127,.097),peach, (0,0,-.25), 14, 8, shade)
tail.finish()

face = Part("Fringe", "Face", (0,1.055,.029))
head_rows = [
    (.847,.127,.128,0,.068,"ba4734"), (.893,.285,.212,0,.077,"ed6b40"),
    (.961,.408,.318,0,.052,"f6834c"), (1.076,.465,.378,0,.019,peach),
    (1.211,.472,.413,0,.016,"ffa963"), (1.36,.428,.382,0,.014,"ffad65"),
    (1.485,.356,.327,0,-.002,"ffb36b"), (1.566,.238,.238,0,-.008,"ffac59"),
    (1.608,.112,.108,0,-.004,peach), (1.614,.025,.024,0,0,peach)
]
face.profile(head_rows,40)
locks(face,head_rows,[(3,23,.098,.069),(4,30,.139,.067),(5,25,.135,.066),(6,28,.132,.068),(7,20,.125,.065)],True)

# Tuft over the right eyebrow.
for k in range(4):
    x = (k-2)*.082-.042
    face.stroke([(x,1.551,.157),(x-.016,1.534,.208),(x-.053,1.512,.264),(x-.081,1.484,.284),(x-.105,1.497,.273)],
        [.034,.064,.053,.022,.003],[peach,curl,curl,vanilla,vanilla],10,(.51,-.42,.22),.64)
for s in [-1,1]:
    face.oval((s*.279,1.224,.276),(.141,.159,.074), "ff9955", (.03,s*.45,0), 16,10,"e96d38")
    # soft curved shapes at the cheek and hairline
    for k in range(3):
        y = 1.168-k*.062
        x = .358-.01*k
        face.stroke([(s*x,y,.163),(s*(x+.035),y-.03,.208),(s*(x+.086),y-.05,.246),(s*(x+.144-k*.013),y-.041,.224)],
                    [.036,.077,.046,.006],[peach,curl,curl,vanilla],8,(0,1,0))
face.finish()

# Lower lip pivots beneath the nose.
mouth = Part("Smile","Face",(0,1.058,.429),canvas)
mouth.oval((0,1.049,.425),(.126,.079,.049),cocoa,(.06,0,0),24,14)
mouth.oval((.023,1.011,.461),(.058,.024,.016),"fb6d62",(.242,0,.09))
for x in [-.061,.061]:
    mouth.oval((x,1.084,.472),(.024,.037,.015),cream,(0,0,x*2),12,8)
mouth.finish()
snout = Part("Snout","Face",(0,1.169,.398),glass)
snout.oval((0,1.191,.481), (.103,.063,.071), "7b2e31", (.08,0,0), 22,13,cocoa)
snout.oval((-.026,1.215,.543), (.029,.011,.008),"ffc0ab", (-.285,0,.11),12,6)
snout.finish()

for s, hand in [(-1,"L"),(1,"R")]:
    p = V((.213*s,1.1,.367))
    cheek = Part("Cheek"+hand,"Face",p)
    cheek.oval(p,(.219,.153,.141),"ffcd81",(.12,.218*s,-.135*s),24,14,"f28354")
    cheek.oval((s*.106,1.118,.414),(.115,.087,.089), "ffe3b1",(.2,.15*s,-.2*s),18,10,vanilla)
    cheek.oval((s*.307,1.122,.461),(.069,.033,.014),"ff8667",(-.119,.46*s,.027*s),14,9)
    for x,y,z in [(.174,1.108,.498),(.229,1.129,.499),(.208,1.073,.494)]:
        cheek.oval((x*s,y,z),(.012,.012,.007),"db613a",n=8,r=5)
    cheek.finish()
    pivot = (.164*s,1.323,.367)
    node("Lids"+hand,pivot,"Face")
    eye = Part("Eye"+hand,"Lids"+hand,pivot,glass)
    eye.oval((s*.166,1.32,.322),(.133,.151,.078), "ec9150",(-.26,.315*s,0),24,14,"ce542c")
    eye.oval((s*.164,1.322,.362),(.121,.135,.064), "fff9e3",(-.18,.31*s,0),26,14,"ffcc8c")
    eye.finish()
    pupil = Part("Pupil"+hand, "Lids"+hand,(s*.15,1.324,.45),glass)
    pupil.oval((s*.149,1.33,.409), (.079,.095,.037),"48293b",(-.19,.25*s,.025*s), 24,14,"89312d")
    pupil.oval((s*.148,1.338,.423), (.066,.078,.032),"251929",(-.2,.23*s,0),20,14,"352437")
    pupil.oval((s*.148-.021,1.376,.451),(.021,.021,.011),"fffdf7",n=12,r=8)
    pupil.oval((s*.148+.027,1.327,.453),(.011,.011,.008),"ffe7b0",n=8,r=6)
    pupil.finish()
    brow = Part("Brow"+hand,"Face",(s*.161,1.469,.331))
    brow.stroke([(s*.076,1.471,.345),(s*.108,1.496,.34),(s*.17,1.511,.314),(s*.234,1.482,.29),(s*.266,1.456,.275)],
                [.007,.026,.031,.023,.005],[chestnut,cocoa,cocoa,cocoa,chestnut],10,(0,1,0))
    brow.finish()

    # A bent, broad ear. The left one is long enough to flop over the lens.
    ear = Part("Ear"+hand,"Face",(s*.365,1.375,.021))
    d = .104 if s < 0 else -.057
    ear.stroke([(s*.321,1.387,.018),(s*.43,1.432,.027),(s*.536,1.409,.049),
               (s*.62,1.29,.069),(s*.643,1.159-d*.3,.103),(s*.623,1.039-d*.6,.155),(s*.552,.982-d*.92,.17),(s*.517,1.008-d,.195)],
               [.064,.109,.133,.155,.145,.116,.077,.007],
               [shade,peach,curl,peach,blush,"dc593e","c03c35",shade],18,(0,1,0),.692)
    # Lower inside patch reads as warm coral.
    ear.oval((s*.628,1.166-d*.45,.195),(.083,.159+d*.52,.028),"ed6053",(-.34,.097*s,-.043*s),16,10,"b2353b")
    for j in range(3):
        y = 1.34-j*.091
        ear.stroke([(s*.66,y,.069),(s*.71,y-.018,.064),(s*.747,y-.057,.094),(s*.76,y-.101,.125)],
                   [.026,.052,.035,.002],[peach,peach,"ff9451",curl],7,(0,1,0))
    ear.finish()

    # Mitts and sleeves move in separate spaces. Dynamic elbows and knees are
    # built between these pivots in the renderer so neither paw can detach.
    arm = Part("Sleeve"+hand,"Body",(s*.426,.877,.032))
    arm.oval((s*.497,.736,.095),(.142,.217,.151),peach,(-.325,0,.323*s),18,12,shade)
    for k in range(3):
        x, y = (.527+.037*k)*s, .844-.047*k
        arm.stroke([(x,y,.114),(x+.035*s,y-.04,.119),(x+.052*s,y-.094,.152),(x+.059*s,y-.136,.178)],
                   [.04,.05,.035,.002],[peach,peach,curl,vanilla],8,(1,0,0))
    arm.finish()
    q = V((s*.557,.491,.21))
    fist = Part("Mitts"+hand,"Body",q)
    fist.oval(q,(.114,.129,.113),curl,n=18,r=12,base="e77344")
    for k in range(3):
        fist.oval(q + V(((k-1)*.063,-.061,.059)),(.044,.075,.052),vanilla,(-.295,.04*(k-1),0),12,8,"e87c3d")
    fist.oval(q + V((-.078*s,.015,.068)),(.053,.081,.052), "ffbf78",(-.451,0,.52*s),14,9)
    fist.finish()

    p = V((s*.194,0,.045))
    foot = Part("Paw"+hand,"PlushRig",p)
    foot.oval(p+V((0,.144,-.027)),(.206,.143,.232),peach,(-.07,0,0),22,14,"ca5536")
    foot.oval(p+V((0,.051,-.052)),(.151,.05,.145),"df6946",n=18,r=8,base="af3e33")
    for k in range(-1,2):
        toe = p+V((k*.106,.105,.148-.033*abs(k)))
        foot.oval(toe,(.09,.104-.009*abs(k),.127), "ffbe74",(-.19,.25*k,0),14,10,"e5793f")
        foot.oval(toe+V((0,-.076,.012)),(.052,.028,.074), "ea8265",n=10,r=6,base="cb4a43")
    for k in range(3):
        x = (k-1)*.086
        foot.stroke([p+V((x,.231,.028)),p+V((x,.239,.082)),p+V((x,.212,.139)),p+V((x+.023,.18,.159))],
             [.027,.05,.028,.002],[peach,curl,curl,vanilla],8)
    foot.finish()

hat = Part("Panama","Face",(.059,1.552,-.019),canvas)
hat.profile([
    (1.552,.107,.099,.059,-.019,"ac4f2c"),
    (1.558,.224,.205,.059,-.019,"e2953a"),(1.562,.262,.245,.059,-.019,amber),
    (1.574,.271,.251,.059,-.019,lemon),(1.59,.257,.244,.059,-.019,"ffef9d"),
    (1.61,.189,.178,.059,-.019,lemon),(1.648,.177,.167,.059,-.019,"d9902d"),
    (1.712,.148,.142,.059,-.019,lemon),(1.737,.142,.135,.059,-.019,cream),
    (1.751,.131,.126,.059,-.019,lemon),(1.745,.089,.092,.059,-.019,amber),
    (1.717,.063,.071,.059,-.019,"e99733"),(1.717,.013,.012,.059,-.019,amber)
],36,lambda p,a:(p[0],p[1]+.015*sin(2*a+.73),p[2]))
hat.profile([
    (1.59,.202,.193,.059,-.019,petrol),(1.613,.191,.185,.059,-.019,teal),
    (1.635,.186,.174,.059,-.019,teal),(1.644,.18,.171,.059,-.019,cream),
    (1.655,.178,.169,.059,-.019,petrol)
],36,lambda p,a:(p[0],p[1]+.011*sin(2*a+.73),p[2]))
for j in range(22):
    a=j*tau/22
    hat.oval((.059+.224*sin(a),1.6+.014*sin(2*a+.73),-.019+.206*cos(a)),(.012,.004,.004),"e59d37",(0,a,0),7,4)
for i in range(5):
    ang=i*tau/5
    hat.oval((.157+.031*sin(ang),1.625+.029*cos(ang),.143-.019*sin(ang)),(.019,.032,.011),coral,(.2,.62,-ang),10,6)
hat.oval((.161,1.626,.152),(.022,.021,.012),amber,n=10,r=6)
hat.finish()

camera = Part("CameraRig", "Body", (0,.66,.509),enamel)
camera.box((0,.66,.509),(.405,.235,.133),.034,"192339")
camera.box((0,.707,.51),(.417,.125,.139),.027,"fff2da")
camera.box((-.118,.784,.488),(.089,.043,.088),.012,marine)
camera.box((-.12,.776,.541),(.103,.058,.071),.011,"efc682")
camera.box((-.12,.778,.577),(.063,.035,.012),.005,"19374e")
camera.box((.126,.78,.502),(.084,.035,.078),.012,coral)
camera.box((.141,.732,.585),(.069,.048,.022),.008,"ec5541")
camera.box((0,.61,.579),(.397,.114,.019),.008,petrol)
for z,r,c in [(.596,.112,marine),(.619,.098,"ffd895"),(.638,.084,"16334c"),(.655,.069,teal)]:
    camera.stroke([(0,.656,z-.028),(0,.656,z)],r,c,26)
camera.band((0,.656,.65),.082,.009,"adcdd0")
camera.oval((0,.656,.653),(.061,.061,.022),"182844",n=20,r=10,base="2578a4")
camera.oval((-.019,.675,.673),(.014,.019,.009),"fffbea",(0,0,-.57),10,6)
for s in [-1,1]:
    camera.band((s*.209,.727,.513),.026,.007,amber,14)
camera.finish()

case = Part("Weekend","Body",(.558,.426,.21),enamel)
case.box((.558,.218,.204),(.362,.306,.203),.042,"114452")
case.box((.558,.216,.224),(.36,.306,.196),.048,teal)
case.box((.558,.221,.252),(.37,.314,.055),.026,petrol)
case.box((.558,.218,.29),(.357,.296,.091),.031,"30b4a1")
for s in [-1,1]:
    case.box((.558+s*.105,.222,.217),(.038,.316,.251),.017,"843e2e")
    case.box((.558+s*.105,.374,.219),(.053,.018,.055),.006,lemon)
    for t in [-1,1]:
        case.oval((.558+s*.15,.224+t*.119,.312),(.036,.039,.032),"ffb949",n=9,r=6)
        case.oval((.558+s*.15,.224+t*.119,.13),(.036,.039,.032),"ffb949",n=9,r=6)
    case.stroke([(.558+s*.062,.362,.21),(.558+s*.066,.413,.21),(.558+s*.039,.429,.21),(.558,.432,.21)],
                .013,amber,8)
case.oval((.55,.235,.342),(.076,.056,.005),cream,(0,0,-.227),14,8)
case.oval((.539,.24,.347),(.044,.04,.003),coral,(0,0,-.227),12,7)
case.oval((.598,.158,.345),(.044,.038,.004),"ffbe54",n=10,r=6)
case.finish()

# Save the rig in a neutral pose. Action timing and foot constraints live in
# src/art, which can reconstruct the exact pose after a tab wakes up.
bpy.context.view_layer.objects.active = objects["PlushRig"][0]
bpy.ops.object.select_all(action="DESELECT")
objects["PlushRig"][0].select_set(True)
scene.view_settings.view_transform = "Standard"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_distance = 3.25
            area.spaces.active.region_3d.view_location = (0,0,.89)
            area.spaces.active.shading.color_type = "VERTEX"
scene["Project"] = "Monster View • Plush | Backpacking by the bay"
scene["Unit"] = "1 tile"
bpy.ops.wm.save_as_mainfile(filepath=str(here / "plush.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(result),export_format="GLB",export_animations=False,
                          export_yup=True,export_materials="EXPORT",export_vertex_color="ACTIVE",
                          export_normals=True,export_texcoords=False,export_tangents=False,
                          export_image_format="NONE",export_cameras=False,export_lights=False)
print("PLUSH",len(objects),"objects",sum(len(m.vertices) for m in bpy.data.meshes if m.users),"vertices",result.stat().st_size,"bytes")
