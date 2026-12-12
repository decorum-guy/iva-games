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
DOCK=json.loads((ART/'docking.json').read_text())
parser=argparse.ArgumentParser()
parser.add_argument('--quick',action='store_true')
parser.add_argument('--portraits',action='store_true')
parser.add_argument('--catalogue',action='store_true')
parser.add_argument('--hybrids',action='store_true')
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ART.parent/'public/assets/chimera/atelier/pieces.glb'))
pieces={o.name:o for o in bpy.context.scene.objects if o.name in [s+'_'+r for s in 'wb' for r in ROLES]}
assert len(pieces)==12
PAIRS=('bishop-bishop','bishop-knight','bishop-rook','knight-knight','knight-rook','rook-rook')
def copy_tree(original,parent):
    obj=original.copy();bpy.context.collection.objects.link(obj)
    obj.parent=parent
    for child in list(original.children):copy_tree(child,obj)
    return obj
for side in 'wb':
    bridge=bpy.data.objects[side+'_bridge']
    for pair in PAIRS:
        assembly=bpy.data.objects.new(side+'_'+pair,None);bpy.context.collection.objects.link(assembly)
        shoe=copy_tree(bridge,assembly)
        for index,role in enumerate(pair.split('-')):
            original=bpy.data.objects[side+'_'+role+'-head']
            head=copy_tree(original,assembly)
            head.scale=(DOCK['headScale'],)*3
            head.location=((1 if index else -1)*DOCK['headOffset'],0,DOCK['socketHeight'])
        pieces[assembly.name]=assembly
    for obj in (bridge,*bridge.children_recursive):obj.hide_render=True
bpy.context.view_layer.update()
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
if not (args.portraits or args.catalogue or args.hybrids):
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
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.49,.29,.41,1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.65;floor.data.materials.append(mat)
# A painted studio cyclorama prevents a black horizon at the four-degree
# camera elevation. It still receives the actual contact shadows of the GLB.
ground=mat.node_tree.nodes.get('Principled BSDF')
ground.inputs['Emission Color'].default_value=(.50,.29,.39,1)
ground.inputs['Emission Strength'].default_value=.94
bpy.ops.object.camera_add();camera=bpy.context.object;scene.camera=camera;camera.data.type='ORTHO'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=95
def photograph(file,scale,pitch,height,transparent=False,center_x=0):
    a=math.radians(pitch);camera.location=(center_x,-8*math.cos(a),height+8*math.sin(a))
    aim(camera,(center_x,0,height));camera.data.ortho_scale=scale
    scene.render.film_transparent=transparent;floor.hide_render=transparent
    scene.render.filepath=str(out/file);bpy.ops.render.render(write_still=True)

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
        pitch = 19
        a = math.radians(pitch)
        vertices = bounds(obj)
        horizontal = [v.x for v in vertices]
        vertical = [v.y * math.sin(a) + v.z * math.cos(a) for v in vertices]
        center_x = (max(horizontal) + min(horizontal)) / 2
        height = (max(vertical) + min(vertical)) / (2 * math.cos(a))
        coverage = {'pawn': .72, 'rook': .89, 'knight': .91, 'bishop': .93, 'queen': .94, 'king': .97}
        role = name.split('_')[1]
        scale = max(max(horizontal)-min(horizontal),max(vertical)-min(vertical)) / coverage.get(role,.93)
        photograph(name.replace('_','-')+'.webp', scale, pitch, height, True, center_x)
        visible(obj,False)
else:
    for obj in pieces.values():visible(obj,False)
    centers=(124,347,573,796,1032,1271)
    selected=[]
    for i,role in enumerate(PAIRS if args.hybrids else ROLES):
        obj=pieces[('w' if i%2==0 else 'b')+'_'+role]
        obj.location.x=(centers[i]-700)*.00312
        visible(obj,True);selected.append(obj)
    scene.render.resolution_x=1020 if args.quick else 1680
    scene.render.resolution_y=scene.render.resolution_x//3
    if args.hybrids:
        for i,obj in enumerate(selected): obj.location.x=(i-2.5)*.995
        scene.render.resolution_y=scene.render.resolution_x//5
        photograph('hybrids.webp',6.15,6,.50)
    else:
        for label,yaw,pitch,height in (('front',0,4,.65),('oblique',12,23,.59),('reverse',180,6,.62),('side',-90,8,.62),('board',14,48,.48)):
            for obj in selected:obj.rotation_euler.z=math.radians(yaw)
            photograph(label+'.webp',1400*.00312,pitch,height)
            if args.quick:break
