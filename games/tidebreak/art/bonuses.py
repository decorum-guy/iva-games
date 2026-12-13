"""TIDEBREAK collectibles. Run from the repository root with Blender 5.1.
+Z is up, -Y faces the camera. All geometry and pigments are local.
"""
import bpy
import bmesh
import math
from math import cos, sin, pi, tau
from mathutils import Vector, Matrix
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[1] / 'src'
scene = bpy.context.scene
palette = {}
models = []
active = None

def pigment(name, rgb, rough=.25, metal=.28, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    color = tuple(int(rgb[i:i+2],16)/255 for i in (0,2,4))
    rgba = (*[v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in color],1)
    m.diffuse_color = rgba
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if glow:
        b.inputs['Emission Color'].default_value = rgba
        b.inputs['Emission Strength'].default_value = glow
    palette[name] = m

for p in [
    ('dark','142441',.28,.6),('rubber','070e20',.4,.15),('chrome','b5d3e2',.21,.86),
    ('ivory','fcffff',.21,.25),('gold','ffac12',.22,.58),('lemon','ffbf03',.27,.1),
    ('pulp','ffdf54',.35,.04),('lime','a4db15',.32,.08),('tip','692e16',.46,.06),
    ('ice','48eeff',.19,.25,1.35),('hot','fff7c0',.2,.15,1.22),('white','fffefe',.16,.24,1.95),
    ('cobalt','0a54da',.21,.5),('blue','00caff',.17,.37,.31),
    ('flame','ff5209',.23,.38),('amber','ff9122',.21,.38),('fire','ffb51a',.19,.2,1.28),
    ('cloud','8542ed',.25,.25),('fog','bd85ff',.19,.24),('electric','945aff',.16,.27,.87),
    ('teal','03665c',.19,.54),('jade','00db92',.17,.43),('mint','4affcb',.17,.25,1.24),
    ('wine','a30655',.23,.48),('pink','ff167a',.2,.37,.27),('rose','ff73d5',.19,.3,1.07),
]: pigment(*p)

def start(name):
    global active
    active=bpy.data.objects.new(name,None)
    scene.collection.objects.link(active)
    models.append(active)

def part(o,mat,bevel=0,smooth=False):
    o.parent=active
    o.data.materials.append(palette[mat])
    if bevel:
        b=o.modifiers.new('Fillet','BEVEL')
        b.width=bevel
        b.segments=3
        b.limit_method='ANGLE'
        b.angle_limit=.38
        b.harden_normals=True
        w=o.modifiers.new('Highlights','WEIGHTED_NORMAL')
        w.keep_sharp=True
    if smooth:
        for f in o.data.polygons: f.use_smooth=True
    return o

def raw(mat,v,f,b=0,smooth=False):
    geo=bpy.data.meshes.new(mat)
    geo.from_pydata(v,[],f)
    bm=bmesh.new()
    bm.from_mesh(geo)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(geo)
    bm.free()
    o=bpy.data.objects.new(mat,geo)
    scene.collection.objects.link(o)
    return part(o,mat,b,smooth)

def poly(mat,coords,y,depth,b=0):
    # Closed silhouette extruded in the viewing direction.
    n=len(coords)
    v=[(x,y+d,z) for d in (-depth/2,depth/2) for x,z in coords]
    return raw(mat,v,[list(range(n)),list(reversed(range(n,n*2)))]+
               [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],b)

def scaled(points,s,x=0,z=0):
    return [(x+u*s,z+v*s) for u,v in points]

def box(mat,pos,dims,b=.035,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
    o=bpy.context.object
    o.data.transform(Matrix.Diagonal((*dims,1)))
    o.rotation_euler.y=angle
    return part(o,mat,b)

def ball(mat,pos,r,w=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=w,ring_count=w//2+2,radius=1,location=pos)
    o=bpy.context.object
    if type(r) in (float,int): r=(r,r,r)
    o.data.transform(Matrix.Diagonal((*r,1)))
    return part(o,mat,smooth=True)

def cylinder(mat,pos,r,d,top=None,axis=(0,0,1),b=.016,n=28):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if top is None else top,depth=d,location=pos)
    o=bpy.context.object
    o.rotation_mode='QUATERNION'
    o.rotation_quaternion=Vector(axis).to_track_quat('Z','Y')
    return part(o,mat,min(b,d*.29))

def ring(mat,pos,r,thick,axis=(0,0,1),n=40):
    bpy.ops.mesh.primitive_torus_add(major_segments=n,minor_segments=8,major_radius=r,minor_radius=thick,location=pos)
    o=bpy.context.object
    o.rotation_mode='QUATERNION'
    o.rotation_quaternion=Vector(axis).to_track_quat('Z','Y')
    return part(o,mat,smooth=True)

face=(0,-1,0)
def stud(pos,r=.054):
    cylinder('chrome',pos,r,.032,axis=face,b=.005,n=12)
    cylinder('dark',(pos[0],pos[1]-.02,pos[2]),r*.52,.012,axis=face,b=.002,n=6)

# Four curled, thick-skinned lobes with a pale lining and darker ribs.
start('peel')
for k in range(4):
    a=k*pi/2+.24
    v=[];f=[]
    for i in range(25):
        t=i/24
        r=.095+.86*t**1.72
        h=.93*(1-t)**3+.105+.36*t**6
        width=.041*(1-t)+.233*sin(pi*t)**.68+.021
        dr=.86*1.72*t**.72
        dh=-2.79*(1-t)**2+2.16*t**5
        norm=math.hypot(dr,dh)
        for j in range(12):
            u=tau*j/12
            offset=(.043+.045*sin(t*pi))*sin(u)+.054*cos(u)**2
            x=r+offset*dh/norm
            y=width*cos(u)+.105*t*t
            z=h-offset*dr/norm
            v.append((x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z))
            if i:
                q=(j+1)%12
                f.append(((i-1)*12+j,(i-1)*12+q,i*12+q,i*12+j))
    f.extend([tuple(range(12)),tuple(range(288,300))])
    o=raw('lemon',v,f,smooth=True)
    for name in ['pulp','gold','tip']:o.data.materials.append(palette[name])
    for i,p in enumerate(o.data.polygons):
        p.material_index=3 if i>=276 and i!=288 else 1 if i%12>=6 else 2 if i%12 in (0,5) else 0
ball('lemon',(0,0,.83),(.225,.216,.331))
cylinder('lemon',(.046,0,1.176),.161,.377,.112,axis=(.31,0,1),b=.034)
cylinder('lime',(.116,0,1.36),.128,.148,.157,axis=(.48,0,1),b=.027)
cylinder('tip',(.154,0,1.435),.137,.062,.133,axis=(.48,0,1),b=.024)
for side in [-1,1]:
    for j in range(3):
        ball('tip',(side*(.14-.044*j),-.156-.023*j,.879-.058*j),.015+.01*(j%2),10)

start('pulse')
for mat,z,r,d,rt in [
    ('dark',0,.374,1.095,.374),('cobalt',.07,.407,.74,.407),
    ('chrome',.475,.44,.105,.436),('ice',.559,.395,.077,.395),
    ('blue',.713,.416,.258,.28),('chrome',.89,.291,.132,.231),
    ('ice',.984,.21,.115,.152),('dark',-.38,.463,.193,.446),
    ('ice',-.484,.423,.067,.407),('chrome',-.602,.457,.183,.343),
    ('dark',-.713,.393,.07,.421),('blue',-.828,.268,.206,.348),
    ('ice',-1.026,.091,.341,.265),('white',-1.238,.01,.198,.126)
]:cylinder(mat,(0,0,z),r,d,rt)
for side in [-1,1]:
    fin=[(.305,.14),(.719,-.293),(.784,-.814),(.674,-.776),(.352,-.505)]
    poly('cobalt',[(side*x,z) for x,z in fin],0,.232,.045)
    poly('blue',[(side*x,z) for x,z in [(.42,-.084),(.657,-.34),(.696,-.631),(.42,-.39)]],-.117,.045,.02)
    box('ice',(side*.305,-.275,.064),(.056,.067,.61),.02)
for j in range(2):
    chevron=[(-.236,-.14),(0,.035),(.236,-.14),(.236,.005),(0,.19),(-.236,.005)]
    poly('white' if j else 'ice',scaled(chevron,1,0,.185-j*.258),-.406,.071,.021)
for i in range(12):
    a=tau*i/12
    cylinder('chrome',(.457*cos(a),.457*sin(a),-.381),.027,.073,axis=(cos(a),sin(a),0),b=.005,n=8)

start('mega')
box('dark',(0,0,.21),(1.32,.716,1.01),.2)
box('flame',(0,.129,.15),(1.454,.596,.894),.154)
for i in range(4):
    x=(i-1.5)*.371
    z=.608+[.015,.113,.08,-.028][i]
    box('dark',(x,0,z-.071),(.367,.755,.68),.113)
    box('amber',(x,-.068,z),(.36,.749,.601),.113)
    box('flame',(x,-.362,z-.142),(.348,.247,.322),.083)
    box('chrome',(x,-.463,z-.092),(.243,.07,.071),.021)
    box('rubber',(x,-.274,z-.436),(.332,.29,.263),.069)
    box('flame',(x,-.356,z-.45),(.294,.235,.226),.061)
box('flame',(-.576,-.414,-.008),(.499,.516,.7),.134,-.46)
box('amber',(-.321,-.555,.041),(.762,.41,.391),.12,-.16)
box('ivory',(-.088,-.738,.08),(.175,.056,.205),.024,-.15)
for mat,z,w,h,d in [('chrome',-.365,1.152,.174,.866),('rubber',-.607,1.241,.383,.908),
                    ('fire',-.738,1.28,.135,.921),('dark',-.86,1.35,.154,.999)]:
    box(mat,(0,0,z),(w,d,h),.064)
box('gold',(0,-.496,-.61),(.798,.178,.509),.073)
box('dark',(0,-.582,-.61),(.674,.094,.418),.047)
poly('fire',[(-.245,-.68),(0,-.468),(.245,-.68),(.127,-.732),(0,-.62),(-.127,-.732)],-.637,.041,.013)
for x in [-.52,.52]:stud((x,-.459,-.554),.079)

# Armoured dorsal plate, ribs and running lights on the reverse.
box('dark',(0,.43,.132),(1.04,.144,.619),.072)
for j in range(3):
    poly('amber' if j!=1 else 'fire',scaled([(-.376,-.119),(0,-.008),(.376,-.119),(.376,-.005),(0,.105),(-.376,-.005)],1,0,.307-.166*j),.519,.047,.015)
for j in range(4):
    x=(j-1.5)*.371
    box('amber',(x,.293,.693+[.015,.113,.08,-.028][j]),(.241,.135,.289),.052)
start('storm')
for pos,r in [((-.57,.032,.289),.407),((.55,.02,.302),.463),
              ((-.117,.028,.534),.559),((.273,.004,.58),.367),
              ((.068,-.04,.246),(.721,.461,.436))]:
    ball('cloud',pos,r,26)
for x,z,r in [(-.626,.26,.23),(-.346,.211,.258),(.389,.274,.32),(.712,.285,.188)]:
    ball('fog',(x,-.299,z-.13),(r,.214,r*.86),22)
bolt=[(.026,.594),(-.465,-.24),(-.119,-.24),(-.26,-1.036),(.514,.078),(.134,.078),(.363,.594)]
poly('dark',scaled(bolt,1.08),-.483,.177,.034)
poly('gold',bolt,-.573,.146,.039)
poly('hot',scaled(bolt,.78,.014,.028),-.65,.046,.017)
poly('electric',scaled(bolt,.783,.014,.028),-.389,.029,.012)
for side in [-1,1]:
    poly('electric',scaled(bolt,.331,side*.659,-.259),-.253,.139,.014)
    ball('ice',(side*.474,-.221,-.716),.062,12)

start('shield')
crest=[(0,1.025),(.907,.645),(.831,-.094),(.682,-.513),(.358,-.823),
       (0,-1.075),(-.358,-.823),(-.682,-.513),(-.831,-.094),(-.907,.645)]
for mat,scale,y,d,b in [('dark',1,.063,.382,.083),('chrome',1,-.068,.183,.056),
                       ('teal',.916,-.155,.145,.048),('mint',.837,-.226,.099,.034),
                       ('jade',.778,-.276,.091,.031)]:
    poly(mat,scaled(crest,scale),y,d,b)
for side in [-1,1]:
    poly('teal',[(side*x,z) for x,z in [(0,.715),(.607,.46),(.541,-.19),(.373,-.462),(0,-.726)]],-.307,.072,.028)
    for x,z in [(.74,.558),(.54,-.46)]:stud((x*side,-.242,z),.051)
    for k in range(2):
        poly('ivory',[(side*x,z-.169*k) for x,z in [(.18,.15),(.545,.404),(.505,.264),(.185,-.013)]],-.358,.05,.012)
for mat,r,y,d in [('chrome',.369,-.35,.112),('teal',.302,-.427,.105),('mint',.224,-.497,.105)]:
    cylinder(mat,(0,y,-.066),r,d,axis=face,n=6,b=.023)
poly('white',[(0,.06),(.081,-.048),(0,-.19),(-.081,-.048)],-.562,.042,.01)
for side in [-1,1]:
    ring('rubber',(side*.34,.279,.013),.212,.064,(1,0,0),24)

cylinder('chrome',(0,.28,-.056),.226,.09,axis=face,n=6)
cylinder('mint',(0,.33,-.056),.151,.04,axis=face,n=6)
start('nova')
for k in range(8):
    a=pi*k/4+.14
    r=.776 if k%2 else 1.072
    def spike(u,v,y):
        return (u*cos(a)-v*sin(a),y,u*sin(a)+v*cos(a))
    v=[spike(.244,-.291,0),spike(.244,.291,0),spike(r,0,0),spike(.41,0,-.236),spike(.41,0,.236)]
    m=raw('rose' if k%2 else 'pink',v,[(0,2,3),(1,3,2),(4,2,0),(1,2,4),(1,0,3),(0,1,4)],.023)
    m.data.materials.append(palette['wine' if k%2 else 'rose'])
    for j in [1,3]:m.data.polygons[j].material_index=1
ball('wine',(0,0,0),.445,24)
ring('gold',(0,-.238,0),.386,.052,face)
ring('rose',(0,-.308,0),.331,.038,face)
ball('pink',(0,-.352,0),(.288,.215,.288),20)
poly('white',[(0,.253),(.06,.069),(.227,0),(.062,-.06),(0,-.248),(-.065,-.063),(-.219,0),(-.059,.063)],-.562,.046,.018)
axis=Vector((.341,.52,.78)).normalized()
ring('gold',(0,0,0),.955,.028,axis,64)
ring('rose',(0,.336,0),.318,.032,face)
ball('pink',(0,.358,0),(.287,.176,.287))
ball('hot',(0,.509,0),.109)
for j in range(3):
    a=tau*j/3+.21
    p=axis.to_track_quat('Z','Y')@Vector((.955*cos(a),.955*sin(a),0))
    ball('hot' if j==1 else 'rose',p,.087,16)

# The closed pickup is independent of the reward, even in online play.
start('mystery')
for mat,r,y,d,n in [('dark',.928,0,.546,8),('electric',.961,0,.147,8),('cobalt',.94,-.224,.248,8),
                    ('ice',.894,-.358,.085,8),('cloud',.82,-.411,.149,8),('dark',.722,-.475,.067,8),
                    ('cloud',.668,-.514,.044,8)]:
    cylinder(mat,(0,y,0),r,d,axis=face,n=n,b=.035)
question=[(-.346,.198),(-.318,.35),(-.198,.476),(.019,.507),(.231,.464),(.335,.351),
          (.352,.144),(.285,.034),(.119,-.094),(.103,-.203),(-.107,-.203),(-.107,-.046),
          (-.059,.022),(.117,.162),(.115,.262),(.051,.317),(-.071,.306),(-.128,.198)]
poly('white',question,-.591,.131,.021)
box('hot',(0,-.604,-.392),(.218,.131,.201),.038)
for k in range(8):
    a=(k+.5)*pi/4
    box('pink' if k%2 else 'ice',(.93*cos(a),0,.93*sin(a)),(.121,.258,.325),.045,-a)

# Normalize to a unit display radius while retaining editable parts in the .blend.
bpy.context.view_layer.update()
for i,root in enumerate(models):
    if i==1:root.rotation_euler.y=.617
    if i==0:root.rotation_euler.x=.41
    bpy.context.view_layer.update()
    pts=[o.matrix_world@v.co for o in root.children for v in o.data.vertices]
    lo=Vector([min(p[j] for p in pts) for j in range(3)])
    hi=Vector([max(p[j] for p in pts) for j in range(3)])
    center=(lo+hi)*.5
    scale=2/max(hi-lo)
    root.scale=(scale,)*3
    root.location=Vector((i*2.7,0,0))-center*scale
bpy.context.view_layer.update()
qa=out.parents[2]/'.qa'
qa.mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(qa/'TIDEBREAK-Bonuses.blend'),compress=True,copy=True)

# Collapse modifiers and join the same pigments within each asset.
bpy.context.view_layer.update()
for i,root in enumerate(models):
    name=root.name
    bpy.ops.object.select_all(action='DESELECT')
    parts=list(root.children)
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    o=bpy.context.object
    matrix=o.matrix_world.copy()
    o.parent=None
    o.matrix_world=Matrix.Identity(4)
    o.data.transform(Matrix.Translation((-i*2.7,0,0)) @ matrix)
    bpy.data.objects.remove(root,do_unlink=True)
    o.name=name
    o.data.name=name
    models[i]=o
    print(name,len(o.data.vertices),'vertices')

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(out/'bonuses.glb'),export_format='GLB',use_selection=True,
    export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_texcoords=False)

# Render a single transparent contact strip for the HUD; no readback during races.
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=10
scene.cycles.max_bounces=3
scene.cycles.use_denoising=True
scene.render.film_transparent=True
scene.render.resolution_percentage=100
scene.render.resolution_x=6*256
scene.render.resolution_y=256
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=-.25
world=bpy.data.worlds.new('Studio')
world.color=(.38,.46,.61)
scene.world=world
models[-1].hide_render=True
for i,o in enumerate(models[:-1]):
    x=(i-2.5)*2.46
    o.location.x=x
    o.rotation_euler=(.19 if i!=0 else .084,-.075,[.47,-.29,.34,.23,-.32,.16][i])
    for dx,y,z,power,color,rad in [(-2,-4,4,225,(1,.93,.8),2.6),(1,1,3,155,(.49,.77,1),2.1),(2,-3,-1,70,(.67,.75,1),1.6)]:
        data=bpy.data.lights.new('Softbox','AREA')
        data.energy=power
        data.color=color
        data.shape='DISK'
        data.size=rad
        l=bpy.data.objects.new('Softbox',data)
        scene.collection.objects.link(l)
        l.location=(x+dx,y,z)
        l.rotation_euler=Vector((-dx,-y,-z)).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-12,0),rotation=(pi/2,0,0))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=2.46*6
scene.camera=cam
scene.render.filepath=str(out/'bonuses.png')
bpy.ops.render.render(write_still=True)
