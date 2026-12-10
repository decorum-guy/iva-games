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
scene.render.engine='CYCLES';scene.cycles.samples=8 if args.quick else 24
scene.cycles.use_denoising=True
scene.world=bpy.data.worlds.new('Amethyst cutting studio');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.49,.40,.48,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.26
def softbox(name,location,size,height,energy,colour):
    bpy.ops.object.light_add(type='AREA',location=location);o=bpy.context.object;o.name=name
    o.data.shape='RECTANGLE';o.data.size=size;o.data.size_y=height;o.data.energy=energy;o.data.color=colour
    aim(o,(0,0,.62))
softbox('Tall left silk',(-2,-3.4,4.2),1.9,3.6,325,(1,.93,.84))
softbox('Warm strip at upper right',(2.5,-1.1,3.8),1.1,3.1,160,(1,.88,.79))
softbox('Broad frontal fill',(.3,-3.7,1.7),2.5,2.4,13,(.88,.93,1))
softbox('Rim card',(-.4,2.4,4.1),3.8,2.1,130,(1,.94,.87))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0005))
floor=bpy.context.object;floor.name='Warm photographic sweep'
mat=bpy.data.materials.new('Putty grey sweep');mat.use_nodes=True
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.098,.055,.106,1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.65;floor.data.materials.append(mat)
# A painted studio cyclorama prevents a black horizon at the four-degree
# camera elevation. It still receives the actual contact shadows of the GLB.
ground=mat.node_tree.nodes.get('Principled BSDF')
ground.inputs['Emission Color'].default_value=(.105,.058,.116,1)
ground.inputs['Emission Strength'].default_value=.32
ground.inputs['Roughness'].default_value=.36
cloud=mat.node_tree.nodes.new('ShaderNodeTexNoise')
cloud.inputs['Scale'].default_value=1.6;cloud.inputs['Detail'].default_value=2.0
coords=mat.node_tree.nodes.new('ShaderNodeTexCoord')
mat.node_tree.links.new(coords.outputs['Object'],cloud.inputs['Vector'])
ramp=mat.node_tree.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color=(.055,.024,.059,1)
ramp.color_ramp.elements[1].color=(.132,.077,.134,1)
mat.node_tree.links.new(cloud.outputs['Fac'],ramp.inputs['Fac'])
mat.node_tree.links.new(ramp.outputs['Color'],ground.inputs['Base Color'])
bpy.ops.object.camera_add();camera=bpy.context.object;scene.camera=camera;camera.data.type='ORTHO'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=95
def photograph(file,scale,pitch,height,transparent=False,center_x=0):
    a=math.radians(pitch);camera.location=(center_x,-8*math.cos(a),height+8*math.sin(a))
    aim(camera,(center_x,0,height));camera.data.ortho_scale=scale
    scene.render.film_transparent=transparent;floor.hide_render=transparent
    scene.render.filepath=str(out/file);bpy.ops.render.render(write_still=True)

if args.portraits:
    scene.render.resolution_x=scene.render.resolution_y=704
    scene.render.image_settings.file_format='WEBP';scene.render.image_settings.color_mode='RGBA'
    for obj in pieces.values(): visible(obj,False)
    for name,obj in pieces.items():
        visible(obj,True);obj.rotation_euler.z=0
        # A common photographic elevation plus an individual crop keeps small
        # features readable at both 42px phone cells and 90px desktop cells.
        pitch = 13
        a = math.radians(pitch)
        vertices = bounds(obj)
        horizontal = [v.x for v in vertices]
        vertical = [v.y * math.sin(a) + v.z * math.cos(a) for v in vertices]
        center_x = (max(horizontal) + min(horizontal)) / 2
        height = (max(vertical) + min(vertical)) / (2 * math.cos(a))
        coverage = {'pawn': .76, 'rook': .85, 'knight': .88, 'bishop': .89, 'queen': .91, 'king': .93}
        role = name.split('_')[1]
        scale = max(max(horizontal)-min(horizontal),max(vertical)-min(vertical)) / coverage[role]
        photograph(name.replace('_','-')+'.webp', scale, pitch, height, True, center_x)
        visible(obj,False)
else:
    for name,obj in pieces.items():visible(obj,False)
    unit=.0049
    selected=[]
    for i,(role,c) in enumerate(zip(ROLES,(65,201,345,497,655,815))):
        obj=pieces[('w' if i%2==0 else 'b')+'_'+role]
        obj.location.x=(c-450)*unit;visible(obj,True);selected.append(obj)
    scene.render.resolution_x=1080 if args.quick else 1800
    scene.render.resolution_y=round(scene.render.resolution_x*333/900)
    for label,yaw,pitch,height in [('front',0,6,127*unit),('back',180,6,127*unit),
                                    ('side',-80,8,.64),('high',14,47,.52)]:
        for obj in selected:obj.rotation_euler.z=math.radians(yaw)
        photograph(label+'.webp',900*unit,pitch,height)
        if args.quick:break
