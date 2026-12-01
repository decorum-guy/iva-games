"""Blender 4.3+. Run from any folder with blender -b -P /path/to/make-ewe.py.

Add -- --preview /path/to/image.png to render the export at rest and at three points in the step.
Blender X is the nose, Blender Z is up. The exported figure faces glTF +X.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

TAU = math.tau
RAD = math.radians
HERE = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 1, 25


def material(name, hex_color, metal=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = [int(hex_color[i:i+2], 16) / 255 for i in (0, 2, 4)]
    # sRGB pigment catalogue -> scene linear.
    linear = [(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4) for v in rgb]
    color = (*linear, 1)
    mat.diffuse_color = color
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs['Base Color'].default_value = color
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = .75 if not metal else .44
    return mat


fleece = material("Limewood | honey wash", "d5b785")
lock = material("Limewood | raised cut", "e5cfa4")
cheek = material("Smoked pearwood", "745546")
ear_pink = material("Iron red | ear", "bb856b")
shoe = material("Burnished hoof and nose", "3a342e")
pupil = material("Inlaid ebony", "1e2421")
eye = material("Hazel", "c59a55")
copper = material("Hammered copper", "b56739", .48)
lip = material("Polished copper edge", "e3a662", .4)
leather = material("Madder harness", "8c3e2c")
gouge = material("Wax in carved line", "886c50")


def empty(name, parent=None, loc=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent, obj.location = parent, loc
    return obj


def mesh(name, verts, faces, mat, parent):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.parent = parent
    data.materials.append(mat)
    return obj


def sweep(name, stations, mat, parent, count=12):
    """Closed carving along X, specified by x, centre Z, half width, half height."""
    verts = [(x, w * math.cos(TAU*i/count), z+h*math.sin(TAU*i/count))
             for x, z, w, h in stations for i in range(count)]
    faces = [tuple(reversed(range(count)))]
    for ring in range(len(stations)-1):
        for i in range(count):
            a = ring*count+i
            b = ring*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    faces.append(tuple(range(len(verts)-count,len(verts))))
    return mesh(name, verts, faces, mat, parent)


def pebble(name, pos, dims, mat, parent, tilt=(0,0,0)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    obj = bpy.context.object
    obj.name, obj.parent, obj.location, obj.scale = name, parent, pos, dims
    obj.rotation_euler = tuple(map(RAD, tilt))
    obj.data.materials.append(mat)
    return obj


def shaft(name, a, b, r1, r2, mat, parent, vertices=8):
    p, q = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=(q-p).length)
    obj = bpy.context.object
    obj.name, obj.parent, obj.location = name, parent, (p+q)*.5
    obj.rotation_euler = (q-p).to_track_quat('Z','Y').to_euler()
    obj.data.materials.append(mat)
    return obj


def line(name, points, r, mat, parent):
    for a,b in zip(points,points[1:]):
        shaft(name, a,b,r,r,mat,parent,6)


root = empty("LeadEwe")
body = empty("Sway", root, (0,0,1.04))
sweep("Carved coat",[
    (-.96,.06,.08,.14),(-.87,.06,.31,.38),(-.64,.05,.45,.49),
    (-.24,.04,.50,.54),(.24,.05,.47,.51),(.56,.11,.42,.46),
    (.76,.19,.34,.38),(.83,.27,.20,.28)
], fleece, body, 20)
pebble("Short tail",(-.88,0,-.14),(.15,.16,.30),fleece,body,(0,18,0))
# Raised locks with separate U-shaped cuts. They follow the coat on both sides.
for side in (-1,1):
    for i,(x,surface) in enumerate([(-.69,.39),(-.42,.46),(-.13,.47),(.16,.46),(.43,.42)]):
        pebble("Crest of lock",(x,side*surface,.18),(.251,.065,.19), fleece, body,(0,-24,0))
        line("Gouge under lock",[(x-.108,side*(surface+.051),.16),
                                 (x-.074,side*(surface+.059),.105),
                                 (x-.011,side*(surface+.056),.08)],.012,gouge,body)
    for x,surface in [(-.54,.42),(-.24,.47),(.06,.46),(.34,.42)]:
        pebble("Undercoat",(x,side*(surface-.018),-.075),(.219,.058,.147),fleece,body,(0,-29,0))

legs = []
for fore in (False, True):
    for side in (-1,1):
        sign = 1 if fore else -1
        x = .52 if fore else -.61
        leg = empty(("Fore" if fore else "Hind")+(" near" if side==-1 else " far"),
                    body,(x, side*.275, -.13))
        legs.append((leg,sign*side))
        knee = (sign*-.038,0,-.39)
        heel = (sign*-.008,0,-.76)
        shaft("Upper leg",(0,0,.04),knee,.143,.09,fleece,leg)
        shaft("Pastern",knee,heel,.089,.055,cheek,leg)
        pebble("Fetlock",heel,(.072,.063,.084),cheek,leg)
        for half in (-1,1):
            pebble("Cloven hoof",(.047+heel[0],half*.031,-.839),
                   (.105,.037,.070),shoe,leg,(0,-8,0))

neck = empty("Head and collar", body, (.58,0,.22))
pebble("Neck",(.05,0,.12),(.31,.285,.37),fleece,neck,(0,20,0))
sweep("Face carved across the grain",[
    (.05,.28,.16,.23),(.17,.36,.238,.26),(.36,.345,.225,.20),
    (.49,.278,.158,.175),(.68,.189,.105,.107),(.73,.185,.086,.067)
], cheek, neck)
pebble("Fleece crown",(.19,0,.535),(.247,.24,.097),lock,neck,(0,9,0))
pebble("Nose",(.729,0,.198),(.074,.106,.064),shoe,neck,(0,12,0))
for side in (-1,1):
    ear = empty("Drooping ear",neck,(.12,side*.14,.423))
    ear.rotation_euler = (RAD(side*-18),RAD(-3),RAD(side*110))
    sweep("Ear leaf",[(0,0,.032,.043),(.12,0,.085,.066),(.27,-.012,.067,.047),
                      (.37,-.034,.018,.014)],cheek,ear,8)
    pebble("Ear lining",(.205,0,.024),(.133,.052,.021),ear_pink,ear,(0,8,0))
    pebble("Eye socket",(.342,side*.205,.40),(.065,.026,.048),shoe,neck,(0,10,0))
    pebble("Amber iris",(.35,side*.229,.401),(.037,.013,.028),eye,neck)
    pebble("Horizontal pupil",(.355,side*.239,.403),(.029,.009,.010),pupil,neck)
    pebble("Nostril",(.763,side*.081,.219),(.02,.012,.013),pupil,neck)
    line("Mouth cut",[(.732,side*.085,.15),(.656,side*.115,.128),(.606,side*.12,.132)],
         .008,shoe,neck)
    # A fitted collar wraps the widest part of the neck. Each braided edge
    # traces the same loop through the wooden wool to the bell's suspension.
    strap = [(-.06,side*.03,.49),(-.012,side*.214,.423),(.069,side*.292,.285),
             (.155,side*.307,.151),(.244,side*.241,.01),(.302,side*.115,-.09),
             (.305,0,-.104)]
    line("Harness",strap,.041,leather,neck)
    pebble("Rivet",(.155,side*.341,.15),(.032,.019,.031),lip,neck)
    line("Crown notch",[(.153,side*.173,.585),(.195,side*.186,.573),
                        (.225,side*.185,.562)],.008,gouge,neck)

bell = empty("Cracked bell swinging from throat", neck, (.305,0,-.105))
shaft("Leather hanger",(0,0,0),(0,0,-.082),.029,.022,leather,bell)
# The lip has a missing sliver, cut into the actual surface near the viewer.
# Upper/outer/inner/lip share the same perimeter samples, including crack tip.
ring = [(-.75,-1),(-.20,-1),(-.04,-1),(.11,-1),(.75,-1),(1,-.72),(1,.72),
        (.75,1),(-.75,1),(-1,.72),(-1,-.72)]
verts = []
for width,depth,height in [(.081,.065,-.075),(.122,.103,-.21),(.18,.125,-.32),(.164,.11,-.318),(.09,.071,-.105)]:
    for i,(x,y) in enumerate(ring):
        lift = .078 if i==2 and height < -.3 else 0
        verts.append((x*width,y*depth,height+lift))
N = len(ring)
faces = [tuple(range(N))]
for j in range(4):
    for i in range(N):
        a=j*N+i
        b=j*N+(i+1)%N
        faces.append((a,a+N,b+N,b))
bell_shell=mesh("Bell shell with cut lip",verts,faces,copper,bell)
bell_shell.data.materials.append(lip)
for polygon in list(bell_shell.data.polygons)[1+N*2:1+N*3]:
    polygon.material_index=1
shaft("Clapper shank",(0,0,-.11),(.012,0,-.296),.012,.013,shoe,bell)
pebble("Clapper",(.012,0,-.32),(.033,.032,.042),shoe,bell)

for frame,bob,roll,nod,swing,stride in [
    (1,0,0,0,0,0),(5,-.016,-2,8,-13,.58),(10,.024,1,-9,19,1),
    (15,-.009,2,4,-12,-.53),(20,.012,-1,-3,7,-.65),(25,0,0,0,0,0)
]:
    body.location.z=1.04+bob
    body.rotation_euler.x=RAD(roll)
    body.keyframe_insert(data_path='location',frame=frame)
    body.keyframe_insert(data_path='rotation_euler',frame=frame)
    neck.rotation_euler.y=RAD(nod)
    neck.keyframe_insert(data_path='rotation_euler',frame=frame)
    bell.rotation_euler.y=RAD(swing)
    bell.keyframe_insert(data_path='rotation_euler',frame=frame)
    for leg,direction in legs:
        leg.rotation_euler.y=RAD(12*stride*direction)
        leg.keyframe_insert(data_path='rotation_euler',frame=frame)
# Bake all rigid carving detail into one mesh per joint. Each material is
# batched within that joint, so carved marks do not each cost a draw call.
for joint in [body, neck, bell, *(leg for leg,_ in legs), *[o for o in scene.objects if o.name.startswith("Drooping ear")]]:
    carved = [o for o in joint.children if o.type == "MESH"]
    if len(carved) < 2:
        continue
    bpy.ops.object.select_all(action='DESELECT')
    for chunk in carved:
        chunk.select_set(True)
    bpy.context.view_layer.objects.active = carved[0]
    bpy.ops.object.join()
    carved[0].name = "Carving | " + joint.name

scene.frame_set(1)
target=HERE/'assets'/'lead-ewe.glb'
target.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',
    export_animation_mode='ACTIVE_ACTIONS',export_nla_strips_merged_animation_name='Listen and step',
    export_anim_slide_to_zero=True,export_cameras=False,export_lights=False,export_yup=True)
print('Saved',target,target.stat().st_size)

if '--preview' in sys.argv:
    destination=sys.argv[sys.argv.index('--preview')+1]
    scene.render.engine='CYCLES'
    scene.cycles.samples=7
    scene.world=bpy.data.worlds.new('Overcast')
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.66,.76,.84,1)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.6
    bpy.ops.object.light_add(type='AREA',location=(.8,-3.2,5))
    light=bpy.context.object
    light.rotation_euler=(Vector((0,0,.7))-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.energy, light.data.shape, light.data.size=260,'DISK',3
    bpy.ops.object.camera_add(location=(2,-5,2.25))
    cam=bpy.context.object
    cam.rotation_euler=(Vector((.12,0,.86))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type,cam.data.ortho_scale='ORTHO',3.15
    scene.camera=cam
    scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage=640,460,100
    output = Path(destination)
    for frame in (1,5,10,15):
        scene.frame_set(frame)
        shot = output if frame == 1 else output.with_name(f'{output.stem}-{frame}{output.suffix}')
        scene.render.filepath = str(shot)
        bpy.ops.render.render(write_still=True)
