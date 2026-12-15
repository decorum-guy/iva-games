"""Blender 5.1. Build the three clockwork houses in metres, one mesh per hinge.
Run blender -b --factory-startup -t 2 --python-exit-code 1 -P games/walking-crowns/art/workshop.py
The editable assembly and an intermediate export go under .qa, only the runtime GLB ships.
"""
import math
from contextlib import contextmanager
from pathlib import Path
import bpy
from mathutils import Vector, Matrix, Euler

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[2] / '.qa' / 'walking-crowns'
LAB.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
PI = math.pi
TAU = math.tau
sin, cos = math.sin, math.cos
verts, faces, pigments = [], [], []
transform = Matrix.Identity(4)
pieces = {}
# Work in camera coordinates (Y up, the fronts look along +Z). Convert once at the lathe.
def xyz(p):
    return p[0], -p[2], p[1]

def shift(p):
    return Matrix.Translation(Vector(p))

@contextmanager
def local(p=(0, 0, 0), r=(0, 0, 0), scale=(1, 1, 1)):
    global transform
    previous = transform
    transform = transform @ shift(p) @ Euler(r).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
    yield
    transform = previous

def pigment(col, k=1):
    return tuple(min(1.0, int(col[i:i+2], 16) * k / 255) for i in (0, 2, 4)) + (1.0,)

def vertex(p, color):
    verts.append(xyz(transform @ Vector(p)))
    pigments.append(color)
    return len(verts)-1

def stitch(a, b):
    # A row goes clockwise as seen from above (+Z towards +X).
    for i, j in enumerate(range(1, len(a)+1)):
        j %= len(a)
        faces.append((a[i], a[j], b[j], b[i]))

def hull(rows, caps=True):
    if caps:
        faces.extend([tuple(reversed(rows[0])), tuple(rows[-1])])
    for a, b in zip(rows, rows[1:]):
        stitch(a, b)

def wheel(c, profile, n=12, arc=0):
    """Pairs (height, radius[, shade]); feet and lower coves have a painted occlusion band."""
    rows = []
    for y, rad, *k in profile:
        color = pigment(c, k[0] if k else 1)
        rows.append([vertex((rad*sin(i*TAU/n+arc), y, rad*cos(i*TAU/n+arc)), color) for i in range(n)])
    hull(rows)

def ball(c, p, a, n=10, m=6, shade=.76):
    if isinstance(a, (int, float)):
        a = (a, a, a)
    with local(p, scale=a):
        angles = [PI*(i/m-.5) for i in range(1, m)]
        rows = [[vertex((cos(b)*sin(i*TAU/n), sin(b), cos(b)*cos(i*TAU/n)),
                        pigment(c, min(1.04, shade+(1-shade)*(sin(b)+1)*.84))) for i in range(n)] for b in angles]
        hull(rows, False)
        top = vertex((0, 1, 0), pigment(c, 1.03))
        bottom = vertex((0, -1, 0), pigment(c, shade))
        for i in range(n):
            faces.extend(((bottom, rows[0][i], rows[0][i-1]), (top, rows[-1][i-1], rows[-1][i])))

def block(c, p, dims, f=.02, r=(0, 0, 0), corners=None, bottom=.82):
    x, y, z = (s / 2 for s in dims)
    f = min(f, min(x, y, z)*.83)
    a = min(corners or f*1.1, x*.86, z*.86)
    rows = []
    with local(p, r):
        rings = [(-y, f*.72, bottom), (-y+f, 0, bottom+.08), (y-f, 0, 1), (y, f*.72, 1.035)]
        for h, off, k in rings:
            u, v, b = x-off, z-off, max(a-off*.42, .0001)
            path = [(u-b,v), (u,v-b), (u,-v+b), (u-b,-v), (-u+b,-v), (-u,-v+b), (-u,v-b), (-u+b,v)]
            rows.append([vertex((dx, h, dz), pigment(c, k)) for dx, dz in path])
    hull(rows)

def tube(c, pts, radii, n=8, shade=.9, caps=True):
    """A transported circular section, including the double knot in the pretzel."""
    path = list(map(Vector, pts))
    rows = []
    normal = None
    for i, p in enumerate(path):
        tangent = (path[min(len(pts)-1, i+1)]-path[max(0, i-1)]).normalized()
        if normal is None:
            normal = tangent.orthogonal().normalized()
        else:
            normal = (normal - tangent*normal.dot(tangent)).normalized()
        axis = tangent.cross(normal)
        radius = radii[i] if isinstance(radii, (tuple, list)) else radii
        col = pigment(c, shade+(1-shade)*min(1, 1.7*i/(len(path)-1)))
        rows.append([vertex(p + radius*(cos(j*TAU/n)*normal + sin(j*TAU/n)*axis), col) for j in range(n)])
    hull(rows, caps)

def rod(c, p, q, r, n=8):
    tube(c, [p, q], r, n)

def button(c, p, radius, depth=.08, n=12):
    x, y, z = p
    rod(c, (x, y, z-depth/2), (x, y, z+depth/2), radius, n)

def plate(c, shape, z, depth, shade=.9):
    # Concave silhouette in the XY plane. Front must wind counterclockwise.
    if sum(p[0]*q[1]-p[1]*q[0] for p, q in zip(shape, shape[1:]+shape[:1])) < 0:
        shape = shape[::-1]
    hull([[vertex((x, y, z+o), pigment(c, k)) for x, y in shape] for o, k in ((-depth*.5, shade), (depth*.5, 1))])

def arc(c, p, a, b, rx, ry, radius, n=10):
    x, y, z = p
    tube(c, [(x+rx*cos(a+(b-a)*i/n),y+ry*sin(a+(b-a)*i/n),z) for i in range(n+1)], radius, 6)

def star(c, p, r, n=4):
    a = [j*PI/n for j in range(2*n)]
    x, y, z = p
    plate(c, [(x+sin(t)*r*(.43 if j%2 else 1),y+cos(t)*r*(.43 if j%2 else 1)) for j,t in enumerate(a)], z, r*.28)

def save(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    mesh.update()
    # Hard edges at the ends of rods and on joinery. Round shoulders keep interpolated normals.
    mesh.set_sharp_from_angle(angle=math.radians(53))
    for poly in mesh.polygons:
        poly.use_smooth = True
    layer = mesh.color_attributes.new(name="Enamel", type="BYTE_COLOR", domain="POINT")
    assert len(layer.data) == len(pigments)
    for v, c in zip(layer.data, pigments):
        v.color_srgb = c
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    pieces[name] = obj
    verts.clear()
    faces.clear()
    pigments.clear()
    return obj

# Enamels and woods. Deepest recesses have a purple, rather than black, wash.
gold, brass, honey, pearl = 'ffce50', 'b66624', 'f6942c', 'fff3d4'
milk, shell, toast, dark, soot = 'fff9db', 'ffd993', 'a65332', '51253c', '211939'
red, clay, wine, berry = 'f23836', 'd52c32', '972138', 'f87c54'
mint, fern, pool, pine = '6bf1c1', '16b995', '0f9898', '13556a'
iris, lapis, sky, haze = '433ec3', '28267c', '62c9ff', 'c5abfc'

def foot():
    with local((0, 0, .068), scale=(.92, 1, 1.25)):
        wheel(soot, [(0, .157), (.02,.201), (.076,.2), (.09,.18)], 10)
        wheel(brass, [(.063,.2), (.078,.207), (.10,.19)], 10)
        wheel(dark, [(.087,.19), (.107,.199), (.196,.185), (.235,.138)], 10)
    ball('963845', (0,.158,.185), (.186,.112,.166), 10, 5)
    with local((0,0,-.045)):
        wheel(wine, [(.12,.148),(.259,.15),(.298,.174)], 9)
        wheel(toast, [(.274,.17),(.301,.186),(.327,.166)], 9)
    block(gold, (0,.233,.15), (.136,.069,.056), .012)
    save('Shoe')
    # One strand from hip to knee, and one from knee to boot. Y = 0 .. 1.
    wheel('e89044', [(0,.072),(.13,.1),(.38,.095),(.78,.074),(1,.072)], 7)
    wheel(dark, [(.57,.085),(.74,.085)], 7)
    save('Link')
    rod(soot, (-.109,0,0),(.109,0,0), .118, 10)
    rod(gold, (-.119,0,0),(.119,0,0), .087, 10)
    rod(toast,(-.126,0,0),(.126,0,0), .039, 7)
    save('Pin')

def arm():
    rod(brass, (0,.01,0), (.136,-.222,.038), .072)
    ball(dark,(0,.02,0),.102,8,4)
    rod(gold, (.092,-.139,.03),(.147,-.228,.05),.102)
    ball(pearl, (.15,-.282,.06), (.121,.14,.136), 8, 5)
    ball(shell, (.12,-.257,.161), (.06,.078,.069), 7, 4)
    save('Mitten')

def eyes():
    for side in (-1,1):
        x = .216*side
        ball(dark, (x,0,0), (.111,.152,.069), 10, 6)
        ball(soot, (x,.023,.022), (.094,.119,.06), 9, 5)
        ball('ffffff', (x-.028,.065,.074), .038, 7, 4)
        ball('ffa56c', (x+.023,-.067,.056), .019, 6, 4)
    save('Eyes')
    arc(dark, (0,0,0), -PI+.22, -.22, .095, .063, .021, 7)
    save('Smile')
    ball(soot,(0,0,0),(.071,.083,.045), 9, 6)
    ball('f36368',(0,-.036,.025),(.045,.03,.021), 7, 4)
    save('Gasp')

def pretzel():
    # Path overlaps at two different depths like a twisted lye roll.
    path = [(-.22,-.12,.01),(-.17,-.079,.054),(-.069,.026,.067),(.042,.132,.066),(.135,.193,.026),
            (.231,.202,0),(.314,.153,-.001),(.345,.06,0),(.329,-.039,0),(.266,-.117,0),
            (.141,-.169,.012),(0,-.179,.012),(-.141,-.169,.012),(-.266,-.117,0),(-.329,-.039,0),
            (-.345,.06,0),(-.314,.153,0),(-.231,.202,0),(-.135,.193,-.014),(-.042,.132,-.029),
            (.069,.026,-.036),(.17,-.079,.031),(.22,-.12,.055)]
    tube('903321',path,.076,8)
    tube('ff9b27',[(x,y+.016,z+.014) for x,y,z in path],.072,9)
    tube('ffc446',[(x,y+.042,z+.053) for x,y,z in path],.034,6)
    for i in [3,5,7,10,12,15,17,20]:
        x,y,z = path[i]
        ball(milk, (x-.012,y+.027,z+.083), (.024,.03,.021), 5, 4)

def bakery():
    # Swept loaf-shaped sill, striped shop blinds and glazed side windows.
    block(wine,(0,.57,0),(1.05,.18,.84),.052,corners=.156)
    block(toast,(0,.684,0),(1.193,.168,.939),.048,corners=.125)
    block(shell,(0,.981,0),(1.102,.662,.86),.074,corners=.104)
    block(honey,(0,.692,0),(1.152,.107,.899),.032,corners=.116)
    with local((0,.99,.408),(-.323,0,0)):
        block(milk,(0,0,.026),(.961,.534,.162),.073,corners=.082)
        for side in (-1, 1):
            ball('ff8857',(side*.338,-.082,.103),(.092,.047,.015),8,4)
        ball('ffa445',(0,-.017,.13),(.088,.063,.071),8,5)
    for side in (-1,1):
        block(red,(side*.498,.981,.391),(.096,.571,.135),.025)
        with local((side*.55,.981,-.07), (0,side*PI/2,0)):
            block(toast,(0,0,.017),(.479,.462,.086),.047)
            block('ffea7d',(0,0,.063),(.374,.355,.062),.026)
            block(red,(0,.158,.092),(.419,.084,.085))
            for s in (-1,1):
                block(berry,(s*.185,.013,.089),(.087,.268,.086),.02,(0,0,-s*.145))
            block(toast,(0,-.027,.1),(.039,.35,.056),.013)
    save('Bakery')
    # The roof is sprung at the lower edge of the tiles.
    with local((0,-1.262,0)):
        block(wine,(0,1.291,0),(1.277,.129,1.031),.041)
        plate('ffb837',[(-.573,1.315),(.573,1.315),(0,1.828)],0,.88)
        for s in (-1,1):
            with local((s*.346,1.586,0),(0,0,-s*.655)):
                block(red,(0,0,0),(.91,.135,1.15),.049)
                for j in range(3):
                    for i in range(4):
                        block([clay, 'ed332c', 'ff5441', red][(i+j)%4], ((j-1)*s*.275,.071,-.414+i*.276),
                              (.348,.111,.285),.048,(0,0,-s*.117),.054)
                block(berry,(0,.06,.561),(.947,.116,.087),.035)
        block(berry,(0,1.89,0),(.17,.13,1.216),.061)
        # Red brick stack on the left slope, with a hollow top.
        block(wine,(-.367,1.791,-.314),(.253,.55,.238),.035)
        block(berry,(-.367,2.035,-.314),(.296,.128,.291),.041)
        block(dark,(-.367,2.091,-.314),(.21,.02,.192),.009)
        for i in range(7):
            x = (i-3)*.153
            with local((x,1.351,.536),(.185,0,0)):
                block(red if i%2 else milk,(0,0,.015),(.157,.105,.25),.027)
                ball(clay if i%2 else pearl,(0,-.058,.114),(.078,.082,.043),8,4)
        with local((.014,1.675,.612),(-.377,0,.028)):
            pretzel()
    save('Loaf')

def mill():
    with local(scale=(1,1,.87)):
        wheel(pine,[(.489,.445),(.553,.589),(.722,.577)],12)
        wheel(fern,[(.647,.597),(.691,.632),(.742,.629),(.762,.574)],12)
        wheel(pearl,[(.733,.572),(.79,.581),(1.325,.43),(1.389,.447)],12)
        wheel(brass,[(1.286,.473),(1.33,.508),(1.388,.492)],12)
        for i in range(1,8):
            with local(r=(0,i*PI/4,0)):
                rod('cd8252',(0,.733,.57),(0,1.343,.431),.044,6)
                if i%2==0:
                    with local((0,1.053,.521),(-.222,0,0)):
                        block(pine,(0,0,.011),(.267,.331,.056),.024)
                        block('ffce66',(0,0,.042),(.179,.239,.047),.021)
                        block(fern,(0,.04,.06),(.195,.058,.031),.014)
    with local((0,.99,.433),(-.368,0,0)):
        block(milk,(0,0,0),(.933,.55,.211),.081,corners=.096)
        for s in (-1,1):
            ball('ff9784',(s*.338,-.08,.099),(.084,.051,.018),8,4)
        ball(honey,(0,-.027,.111),(.062,.065,.037),8,4)
    for s in (-1,1):
        block(mint,(s*.462,1.119,.36),(.11,.348,.12),.046,(0,0,s*.164))
    save('Mill')
    with local((0,-1.307,0)):
        wheel(pine,[(1.308,.473),(1.349,.595),(1.441,.642),(1.507,.522)],14)
        wheel(fern,[(1.429,.629),(1.532,.551),(1.721,.27),(1.913,.053)],14)
        wheel(mint,[(1.421,.618),(1.444,.655),(1.48,.611)],14)
        for i in range(7):
            with local(r=(0,TAU*i/7,0)):
                tube('3fd1aa',[(0,1.47,.601),(0,1.541,.543),(0,1.731,.262),(0,1.907,.054)],.026,5)
        ball(gold,(0,1.899,0),.087,8,4)
        rod(brass,(0,1.664,.17),(0,1.676,.536),.083,10)
    save('Cap')
    for s in range(4):
        with local(r=(0,0,PI*s/2)):
            block(toast,(0,.36,0),(.058,.756,.063),.019)
            block(brass,(.099,.461,0),(.22,.531,.052),.016)
            block(milk,(.099,.461,.022),(.182,.486,.053),.018)
            block(fern,(.099,.676,.048),(.218,.11,.056),.015)
            for i in range(2):
                block('dc9855',(.109,.324+i*.15,.039),(.181,.032,.039),.009)
    button(pine,(0,0,.013),.161,.17)
    ball(gold,(0,0,.089),(.136,.136,.102))
    button(brass,(0,0,.179),.052,.04,8)
    save('Sails')

def observatory():
    wheel(lapis,[(.488,.392),(.561,.541),(.723,.616),(.965,.599),(1.307,.502)],14)
    wheel(iris,[(.601,.567),(.703,.633),(1.02,.593),(1.307,.545)],14)
    wheel(gold,[(.614,.591),(.662,.634),(.721,.637)],14)
    for i in range(1,8):
        with local(r=(0,i*PI/4,0)):
            if i%2:
                star(haze,(0,.975,.58),.093)
            else:
                button(brass, (0,.994,.568),.164,.106,10)
                button(gold, (0,.994,.61),.138,.061,10)
                button(sky, (0,.994,.637),.113,.036,10)
                ball(milk,(-.042,1.038,.655),.035,6,4)
    # A canted socket keeps the mechanical eye facing above the horizon.
    with local((0,1.035,.488),(-.455,0,0)):
        ball(pine,(0,0,0),(.438,.411,.205),14,7)
        button(brass,(0,0,.077),.395,.142,18)
        button(gold,(0,0,.137),.367,.129,18)
        button(lapis,(0,0,.18),.314,.092,18)
        ball('fffeeb',(0,0,.204),(.282,.281,.124),14,7)
        for i in range(8):
            ball(pearl,(.338*cos(i*PI/4),.338*sin(i*PI/4),.207),.024,6,4)
    save('Tower')
    ball('288ed9',(0,0,0),(.183,.191,.069),12,6)
    ball('21133e',(0,.01,.042),(.147,.153,.064),12,6)
    ball(milk,(-.05,.072,.097),.053,7,4)
    star('b8fcff',(.065,-.047,.098),.045)
    save('Pupil')
    with local((0,-1.285,0)):
        wheel(brass,[(1.257,.54),(1.305,.642),(1.411,.648)],16)
        wheel(gold,[(1.319,.65),(1.351,.682),(1.39,.651)],16)
        wheel(lapis,[(1.383,.641),(1.585,.591),(1.773,.431),(1.852,.288),(1.904,.065)],16)
        wheel(iris,[(1.403,.65,.83),(1.573,.603),(1.745,.456),(1.843,.284),(1.903,.066)],16)
        for i in range(8):
            with local(r=(0,TAU*i/8,0)):
                tube('ed9965',[(0,1.399,.64),(0,1.569,.592),(0,1.742,.453),
                               (0,1.844,.287),(0,1.896,.071)],.028,6)
                if i in (0,1,7):
                    with local((.195,1.601,.559),(-.59,0,0)):
                        star('fff4a8',(0,0,0),.073)
        button(iris,(0,1.714,.432),.264,.092)
        # Crescent cut through a plaque. The inner arc reaches the two precise tips.
        with local((-.012,1.758,.504),(-.694,0,-.31)):
            silhouette = [(.261*cos(.865+i*(TAU-1.73)/16),.261*sin(.865+i*(TAU-1.73)/16)) for i in range(17)]
            silhouette += [(.172+.211*cos(-PI/2-i*PI/11),.199*sin(-PI/2-i*PI/11)) for i in range(1,11)]
            plate('ffe563',silhouette,.019,.079)
            star(milk,(.172,.019,.078),.104)
        ball(gold,(0,1.887,0),.097,9,4)
    save('Dome')

def regalia():
    wheel(brass,[(-.076,.234),(-.052,.343),(.026,.364),(.138,.393)],18)
    wheel(gold,[(-.051,.358),(-.018,.391),(.007,.392),(.052,.37),(.144,.414),(.17,.398)],18)
    ball('f42348',(0,.124,0),(.329,.183,.329),16,6)
    for i in range(6):
        with local(r=(0,i*TAU/6,0)):
            plate('ffe566',[(-.203,.123),(-.116,.268),(-.07,.229),(0,.437),
                            (.07,.229),(.116,.268),(.203,.123)],.344,.062)
            plate(honey,[(-.105,.169),(0,.343),(.105,.169)],.38,.023)
            ball('ffe573',(0,.442,.346),.069,8,5)
            ball('fffaad',(-.02,.468,.376),.032,6,4)
            plate('ec2443' if i%2==0 else sky,[(0,.021),(.069,.103),(0,.209),(-.069,.103)],.405,.045)
            rod(gold,(0,.37,0),(0,.204,.31),.033,6)
    ball(gold,(0,.39,0),.087,8,4)
    star('fff5a8',(0,.521,0),.114)
    save('Carousel')

def build():
    foot()
    arm()
    eyes()
    bakery()
    mill()
    observatory()
    regalia()

def assembly():
    # A companion file for the sculptor. The runtime shares the same pivots.
    material = bpy.data.materials.new('Fired enamel')
    material.use_nodes = True
    nodes = material.node_tree.nodes
    node = nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Enamel'
    node.location = (-490, 180)
    material.node_tree.links.new(node.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])
    for obj in pieces.values():
        obj.data.materials.append(material)

    def put(name, x, y, z, rot=(0,0,0), scale=(1,1,1)):
        obj = pieces[name].copy()
        bpy.context.collection.objects.link(obj)
        obj.location = xyz((x,y,z))
        obj.rotation_euler = xyz(rot)
        obj.scale = scale[0],scale[2],scale[1]

    for i, x in enumerate((-2.08,0,2.08)):
        put(['Bakery','Mill','Tower'][i],x,0,0)
        put(['Loaf','Cap','Dome'][i],x,[1.262,1.307,1.285][i],0)
        if i==1:
            put('Sails',x,1.676,.614,(0,0,.715))
        if i==2:
            put('Pupil',x,1.179,.774,(-.455,0,0))
        else:
            put('Eyes',x,1.04,.569,(-.345,0,0))
            put('Smile',x,.898,.565,(-.345,0,0))
        for s in (-1,1):
            put('Mitten',x+s*.551,.937,0,scale=(s,1,1))
            put('Shoe',x+s*.304,0,0)
            put('Link',x+s*.304,.146,.069,scale=(1,.443,1))
            put('Pin',x+s*.304,.379,.071)
    put('Carousel',0,2.126,-.08)
    for obj in pieces.values():
        obj.hide_set(True)
        obj.hide_render = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.color_type = 'VERTEX'
                area.spaces.active.region_3d.view_distance = 7
                area.spaces.active.region_3d.view_location = (0,0,1.15)
    bpy.ops.wm.save_as_mainfile(filepath=str(LAB / 'Clockwork.blend'),compress=True)

build()
print('Parts', [(key,len(obj.data.vertices)) for key,obj in pieces.items()])
bpy.ops.export_scene.gltf(
    filepath=str(HERE/'clockwork.glb'), export_format='GLB', export_yup=True,
    export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
    export_texcoords=False, export_animations=False, export_skins=False,
    export_copyright="Iva Games / Crowns on the Run"
)
assembly()
