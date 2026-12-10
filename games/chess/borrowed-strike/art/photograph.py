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
parser.add_argument('--detail',action='store_true',help='Photograph the knight and queen in four orientations')
parser.add_argument('--views',nargs='+',choices=('front','quarter','side','reverse'),
                    default=('front','quarter','side','reverse'),help='Angles to photograph in detail mode')
parser.add_argument('--sides',nargs='+',choices=('bw','wb'),default=('bw','wb'),
                    help='Choose the knight and queen colours in detail mode')
parser.add_argument('--roles',nargs='+',choices=ROLES,default=ROLES,help='Limit transparent portrait output')
parser.add_argument('--model',type=Path,default=ART/'pieces.glb',help='GLB to re-import')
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
if not args.portraits:
    (out/'seat.json').write_text(json.dumps(measured,indent=2)+'\n')

def aim(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=8 if args.quick else 32
scene.cycles.use_denoising=True
scene.world=bpy.data.worlds.new('Rose porcelain atelier');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.22,.26,.32,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.48
def softbox(name,location,size,height,energy,colour):
    bpy.ops.object.light_add(type='AREA',location=location);o=bpy.context.object;o.name=name
    o.data.shape='RECTANGLE';o.data.size=size;o.data.size_y=height;o.data.energy=energy;o.data.color=colour
    aim(o,(0,0,.62))
softbox('Tall left silk',(-3.2,-2.5,4),.91,4.2,295,(1,.87,.78))
softbox('Warm strip at upper right',(2.5,-1.1,3.8),.7,3.3,165,(1,.84,.68))
softbox('Broad frontal fill',(1.7,-3.9,2.2),2.3,3.8,56,(.83,.90,1))
softbox('Upright reflecting strip',(-2.2,-4,.79),1.25,4.2,128,(.92,.96,1))
softbox('Rim card',(-.4,2.4,4.1),3.8,1.1,320,(1,.87,.75))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0005))
floor=bpy.context.object;floor.name='Warm photographic sweep'
mat=bpy.data.materials.new('Dusty rose ground');mat.use_nodes=True
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.13,.16,.205,1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.32;floor.data.materials.append(mat)
# A painted studio cyclorama prevents a black horizon at the four-degree
# camera elevation. It still receives the actual contact shadows of the GLB.
ground=mat.node_tree.nodes.get('Principled BSDF')
ground.inputs['Emission Color'].default_value=(.061,.079,.114,1)
ground.inputs['Emission Strength'].default_value=.33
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
    scene.render.resolution_x=scene.render.resolution_y=640
    scene.render.image_settings.file_format='WEBP';scene.render.image_settings.color_mode='RGBA'
    for obj in pieces.values(): visible(obj,False)
    for name,obj in pieces.items():
        if name.split('_')[1] not in args.roles:continue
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
elif args.detail:
    scene.render.resolution_x=850 if args.quick else 1400
    scene.render.resolution_y=round(scene.render.resolution_x*.73)
    for obj in pieces.values(): visible(obj,False)
    for sides in args.sides:
        selected=[pieces[sides[0]+'_knight'],pieces[sides[1]+'_queen']]
        for x,obj in zip((-.40,.40),selected):
            obj.location.x=x
            visible(obj,True)
        for label,yaw,pitch in (('front',0,5),('quarter',35,8),('side',90,7),('reverse',180,7)):
            if label not in args.views:continue
            for obj in selected:obj.rotation_euler.z=math.radians(yaw)
            photograph(sides+'-'+label+'.webp',1.72,pitch,.535)
        for obj in selected:visible(obj,False)
else:
    for name,obj in pieces.items():visible(obj,False)
    xy=tuple((u-1086)*.00210 for u in (181,514,850,1197,1557,1947))
    selected=[]
    for i,role in enumerate(ROLES):
        obj=pieces[('w' if i%2==0 else 'b')+'_'+role]
        obj.location.x=xy[i]
        visible(obj,True);selected.append(obj)
    scene.render.resolution_x=996 if args.quick else 1680
    scene.render.resolution_y=scene.render.resolution_x//3
    for label,yaw,pitch,height in (('front',0,4,.578),('reverse',180,6,.60),('side',-90,8,.60),('board',14,48,.46)):
        for obj in selected:obj.rotation_euler.z=math.radians(yaw)
        photograph(label+'.webp',4.60,pitch,height)
        if args.quick:break
