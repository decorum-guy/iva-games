"""Re-import the production GLB, measure its seat and photograph its surfaces."""
import argparse
import json
import math
import sys
from contextlib import contextmanager
from pathlib import Path

import bpy
from mathutils import Vector

ART=Path(__file__).resolve().parent
ROLES=('pawn','knight','bishop','rook','queen','king')
FINISH=json.loads((ART/'effect-materials.json').read_text())
parser=argparse.ArgumentParser()
parser.add_argument('--quick',action='store_true')
parser.add_argument('--portraits',action='store_true')
parser.add_argument('--catalogue',action='store_true')
parser.add_argument('--model',type=Path,default=ART.parent/'public/assets/wildcard/atelier/pieces.glb')
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.model.resolve()))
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
if not (args.portraits or args.catalogue):
    (out/'seat.json').write_text(json.dumps(measured,indent=2)+'\n')

def aim(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=8 if args.quick else 32
scene.cycles.use_denoising=True
scene.world=bpy.data.worlds.new('The card engraver’s atelier');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.32,.33,.23,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.55
def softbox(name,location,size,height,energy,colour):
    bpy.ops.object.light_add(type='AREA',location=location);o=bpy.context.object;o.name=name
    o.data.shape='RECTANGLE';o.data.size=size;o.data.size_y=height;o.data.energy=energy;o.data.color=colour
    aim(o,(0,0,.62))
softbox('Tall left silk',(-3,-3.3,4),2.1,3.8,295,(1,.87,.78))
softbox('Warm strip at upper right',(2.5,-1.1,3.8),.7,3.3,165,(1,.84,.68))
softbox('Broad frontal fill',(.3,-3.7,1.7),2.2,2.4,37,(.88,.93,1))
softbox('Rim card',(-.4,2.4,4.1),3.8,1.1,320,(1,.87,.75))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0005))
floor=bpy.context.object;floor.name='Slate sweep'
mat=bpy.data.materials.new('Slate ground');mat.use_nodes=True
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.036,.073,.051,1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.65;floor.data.materials.append(mat)
# A painted studio cyclorama prevents a black horizon at the four-degree
# camera elevation. It still receives the actual contact shadows of the GLB.
ground=mat.node_tree.nodes.get('Principled BSDF')
ground.inputs['Emission Color'].default_value=(.019,.038,.025,1)
ground.inputs['Emission Strength'].default_value=.20
bpy.ops.object.camera_add();camera=bpy.context.object;scene.camera=camera;camera.data.type='ORTHO'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=95
def photograph(file,scale,pitch,height,transparent=False,center_x=0):
    a=math.radians(pitch);camera.location=(center_x,-8*math.cos(a),height+8*math.sin(a))
    aim(camera,(center_x,0,height));camera.data.ortho_scale=scale
    scene.render.film_transparent=transparent;floor.hide_render=transparent
    scene.render.filepath=str(out/file);bpy.ops.render.render(write_still=True)

def linear_rgba(value):
    channels=[int(value[i:i+2],16)/255 for i in (1,3,5)]
    return tuple(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in channels)+(1,)

@contextmanager
def card_finish(obj,side,frost,debt):
    # The glTF importer multiplies the pigment by the carving's vertex colours.
    # Replace the pigment socket to keep that grain in every photographed state.
    changed=[]
    def replace(socket,value):
        old=socket.default_value
        changed.append((socket,tuple(old) if hasattr(old,'__len__') else old))
        socket.default_value=value
    try:
        for mat in {m for obj_part in parts(obj) for m in obj_part.data.materials}:
            name=mat.name.split('.')[0]
            bsdf=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            colour=bsdf.inputs['Base Color']
            while colour.is_linked:
                mix=colour.links[0].from_node
                assert mix.type=='MIX' and mix.blend_type=='MULTIPLY'
                inputs=[s for s in mix.inputs if s.enabled and s.type=='RGBA']
                fixed=next((s for s in inputs if not s.is_linked),None)
                if fixed is not None:
                    colour=fixed
                    break
                colour=next(s for s in inputs if s.links[0].from_node.type!='VERTEX_COLOR')
            if frost and name in ('body','lacquer','edge','mahogany edge'):
                key=side+('Edge' if name in ('edge','mahogany edge') else '')
                replace(colour,linear_rgba(FINISH['frost'][key]))
                replace(bsdf.inputs['Roughness'],FINISH['frost']['roughness'])
            if debt and name in ('copper','gold'):
                replace(colour,linear_rgba(FINISH['debt']['metal']))
                replace(bsdf.inputs['Emission Color'],linear_rgba(FINISH['debt']['emissive']))
                replace(bsdf.inputs['Emission Strength'],FINISH['debt']['strength'])
        yield
    finally:
        for socket,value in reversed(changed):socket.default_value=value

if args.catalogue:
    for obj in pieces.values(): visible(obj,False)
    # A two-tier plinth keeps all six silhouettes large inside the 4:3 mobile
    # cover. Its upper deck is visible through the gaps between the front pieces.
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,.48,.21))
    tier=bpy.context.object;tier.name='Patinated studio riser'
    tier.dimensions=(2.18,1.04,.42);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    tier.data.materials.append(mat)
    bevel=tier.modifiers.new('Radiused studio riser','BEVEL');bevel.width=.035;bevel.segments=4
    for name,x,y,z in [('w_pawn',-.74,-.45,0),('b_rook',0,-.45,0),('w_bishop',.68,-.45,0),
                       ('b_knight',-.74,.54,.42),('w_queen',0,.54,.42),('b_king',.69,.54,.42)]:
        obj=pieces[name];obj.location=(x,y,z);visible(obj,True)
    scene.render.resolution_x=800;scene.render.resolution_y=600
    photograph('catalogue.webp',2.96,10,.89)
elif args.portraits:
    scene.render.resolution_x=scene.render.resolution_y=640
    scene.render.image_settings.file_format='WEBP';scene.render.image_settings.color_mode='RGBA'
    for obj in pieces.values(): visible(obj,False)
    for name,obj in pieces.items():
        visible(obj,True);obj.rotation_euler.z=0
        # A common photographic elevation plus an individual crop keeps small
        # features readable at both 42px phone cells and 90px desktop cells.
        pitch = 21
        a = math.radians(pitch)
        vertices = bounds(obj)
        horizontal = [v.x for v in vertices]
        vertical = [v.y * math.sin(a) + v.z * math.cos(a) for v in vertices]
        center_x = (max(horizontal) + min(horizontal)) / 2
        height = (max(vertical) + min(vertical)) / (2 * math.cos(a))
        coverage = {'pawn': .71, 'rook': .90, 'knight': .92, 'bishop': .92, 'queen': .95, 'king': .96}
        role = name.split('_')[1]
        scale = max(max(horizontal)-min(horizontal),max(vertical)-min(vertical)) / coverage[role]
        portrait=name.replace('_','-')
        photograph(portrait+'.webp', scale, pitch, height, True, center_x)
        if role!='king':
            for frost,debt in ((True,False),(False,True),(True,True)):
                suffix=('-frost' if frost else '')+('-debt' if debt else '')
                with card_finish(obj,'white' if name.startswith('w_') else 'black',frost,debt):
                    photograph(portrait+suffix+'.webp',scale,pitch,height,True,center_x)
        visible(obj,False)
else:
    for name,obj in pieces.items():visible(obj,False)
    xy=tuple((x-660)*.00338 for x in (105,300,509,722,954,1183))
    selected=[]
    for i,role in enumerate(ROLES):
        obj=pieces[('w' if i%2==0 else 'b')+'_'+role]
        obj.location.x=xy[i]
        visible(obj,True);selected.append(obj)
    scene.render.resolution_x=996 if args.quick else 1680
    scene.render.resolution_y=scene.render.resolution_x//3
    for label,yaw,pitch,height in (('front',0,6,.626),('second-angle',-8,11,.634),('reverse',180,6,.60),('side',-90,8,.60),('board',14,48,.46)):
        for obj in selected:obj.rotation_euler.z=math.radians(yaw)
        photograph(label+'.webp',1320*.00338,pitch,height)
        if args.quick:break
