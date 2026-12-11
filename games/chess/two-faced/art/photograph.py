"""Re-import the production GLB, measure its seat and photograph its surfaces."""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ART=Path(__file__).resolve().parent
ROLES=('pawn','knight','bishop','rook','queen','king')
parser=argparse.ArgumentParser()
parser.add_argument('--quick',action='store_true')
parser.add_argument('--portraits',action='store_true')
parser.add_argument('--detail', choices=('king','knight'))
parser.add_argument('--registered-knight', action='store_true')
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ART/'pieces.glb'))
pieces={o.name:o for o in bpy.context.scene.objects if o.name in [s+'_'+r for s in 'wb' for r in ROLES]}
assert len(pieces)==12
def parts(obj):
    return [p for p in (obj,*obj.children_recursive) if p.type=='MESH']
def visible(obj,enabled):
    for p in (obj,*obj.children_recursive):
        p.hide_render=not enabled
def bounds(obj):
    return [part.matrix_world @ v.co for part in parts(obj) for v in part.data.vertices]
measured={}
for key,obj in pieces.items():
    vertices=bounds(obj)
    lo=[min(q[i] for q in vertices) for i in range(3)]
    hi=[max(q[i] for q in vertices) for i in range(3)]
    foot=[q for q in vertices if q.z<lo[2]+.03]
    center=[(min(q[i] for q in foot)+max(q[i] for q in foot))*.5 for i in range(2)]
    measured[key]={'width':round(hi[0]-lo[0],4),'depth':round(hi[1]-lo[1],4),'height':round(hi[2]-lo[2],4),
                   'bottom':round(lo[2],4),'foot_xy':[round(n,5) for n in center]}
    assert max(map(abs,center))<.001 and -.001 <= lo[2] <= .002
    obj.rotation_mode='XYZ'
if not args.portraits:
    (out/'seat.json').write_text(json.dumps(measured,indent=2)+'\n')

def aim(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=8 if args.quick else 32
scene.cycles.use_denoising=True
scene.world=bpy.data.worlds.new('Rose porcelain atelier');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.48,.39,.39,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.48
def softbox(name,location,size,height,energy,colour):
    bpy.ops.object.light_add(type='AREA',location=location);o=bpy.context.object;o.name=name
    o.data.shape='RECTANGLE';o.data.size=size;o.data.size_y=height;o.data.energy=energy;o.data.color=colour
    aim(o,(0,0,.62))
softbox('Tall left silk',(-3,-3.3,4),2.25,4.2,350,(1,.87,.78))
softbox('Warm strip at upper right',(2.5,-1.1,3.8),.7,3.3,165,(1,.84,.68))
softbox('Broad frontal fill',(.3,-3.7,1.7),2.1,2.2,48,(.88,.93,1))
softbox('Rim card',(-.4,2.4,4.1),3.8,1.1,320,(1,.87,.75))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0005))
floor=bpy.context.object;floor.name='Warm photographic sweep'
mat=bpy.data.materials.new('Dusty rose ground');mat.use_nodes=True
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.21,.133,.143,1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.65;floor.data.materials.append(mat)
# A painted studio cyclorama prevents a black horizon at the four-degree
# camera elevation. It still receives the actual contact shadows of the GLB.
ground=mat.node_tree.nodes.get('Principled BSDF')
ground.inputs['Emission Color'].default_value=(.23,.14,.15,1)
ground.inputs['Emission Strength'].default_value=.58
bpy.ops.object.camera_add();camera=bpy.context.object;scene.camera=camera;camera.data.type='ORTHO'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=95
def photograph(file,scale,pitch,height,transparent=False,center_x=0):
    a=math.radians(pitch);camera.location=(center_x,-8*math.cos(a),height+8*math.sin(a))
    aim(camera,(center_x,0,height));camera.data.ortho_scale=scale
    scene.render.film_transparent=transparent;floor.hide_render=transparent
    scene.render.filepath=str(out/file);bpy.ops.render.render(write_still=True)

if args.registered_knight:
    # Study the two gazes at identical size and altitude to the 404px-wide
    # portion of the original plate (x=304, y=149; 1.6 display samples/px).
    for obj in pieces.values(): visible(obj,False)
    visible(pieces['b_knight'],True)
    for obj in scene.objects:
        if obj.type=='LIGHT': obj.hide_render=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.235,.133,.137,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.69
    softbox('Slender key on the eyebrow',(-2.7,-3.3,4.2),1.2,3.8,235,(1,.91,.86))
    softbox('Satin along the nasal bone',(3.6,-1.45,3.3),.52,3.7,186,(.97,.91,1))
    softbox('Back of the ear',(-1.3,1.9,3.65),1.43,2.1,220,(1,.80,.69))
    softbox('Diffused frontal bounce',(-.4,-3.7,2.2),3.7,4.1,45,(1,.90,.87))
    scene.render.resolution_x=646; scene.render.resolution_y=480; scene.cycles.samples=64
    photo_x=(323-316)*.00148
    photo_z=.40+(445-240)*.00148
    photograph('aligned.webp',.00148*646,0,photo_z,center_x=photo_x)
elif args.detail:
    scene.render.resolution_x=900
    scene.render.resolution_y=720
    scene.cycles.samples=48
    for obj in pieces.values(): visible(obj,False)
    model=pieces['b_'+args.detail]
    visible(model,True)
    level=.931 if args.detail=='king' else .732
    span=.72 if args.detail=='king' else .995
    for name,yaw in [('front',0),('three-quarter',32),('side',82)]:
        model.rotation_euler.z=math.radians(yaw)
        photograph(args.detail+'-'+name+'.webp',span,4,level,center_x=.015 if args.detail=='knight' else 0)
elif args.portraits:
    scene.render.resolution_x=scene.render.resolution_y=640
    scene.render.image_settings.file_format='WEBP';scene.render.image_settings.color_mode='RGBA'
    for obj in pieces.values(): visible(obj,False)
    pitch = 13
    a = math.radians(pitch)
    # The pawn's starting frame matches its footprint at the middle board
    # height. The paired review then called for 6% less pawn and 4% more bishop.
    widths = {}
    heights = {}
    for name,obj in pieces.items():
        vertices = bounds(obj)
        widths[name] = [v.x for v in vertices]
        heights[name] = [v.y * math.sin(a) + v.z * math.cos(a) for v in vertices]
    largest = max(max(axis)-min(axis) for axis in (*widths.values(), *heights.values()))
    scale = largest / .93
    for name,obj in pieces.items():
        visible(obj,True);obj.rotation_euler.z=0
        horizontal, vertical = widths[name], heights[name]
        center_x = (max(horizontal) + min(horizontal)) / 2
        height = (max(vertical) + min(vertical)) / (2 * math.cos(a))
        role = name.split('_')[1]
        portrait_scale = {'pawn': 1.06 / .94, 'bishop': scale / 1.04}.get(role, scale)
        photograph(name.replace('_','-')+'.webp', portrait_scale, pitch, height, True, center_x)
        visible(obj,False)
else:
    for name,obj in pieces.items():visible(obj,False)
    xy=(-1.965,-1.236,-.467,.288,1.090,1.885)
    selected=[]
    for i,role in enumerate(ROLES):
        obj=pieces[('w' if i%2==0 else 'b')+'_'+role]
        obj.location.x=xy[i]
        visible(obj,True);selected.append(obj)
    scene.render.resolution_x=996 if args.quick else 1680
    scene.render.resolution_y=scene.render.resolution_x//3
    for label,yaw,pitch,height in (('front',0,4,.593),('reverse',180,6,.60),('side',-90,8,.60),('board',14,48,.46)):
        for obj in selected:obj.rotation_euler.z=math.radians(yaw)
        photograph(label+'.webp',4.60,pitch,height)
        if args.quick:break
