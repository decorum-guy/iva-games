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
mode=parser.add_mutually_exclusive_group()
mode.add_argument('--portraits',action='store_true')
mode.add_argument('--catalogue',action='store_true')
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
scene.render.engine='CYCLES';scene.cycles.samples=12 if args.quick else 40
scene.cycles.use_denoising=True
scene.world=bpy.data.worlds.new('Architectural model workshop');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.47,.43,.38,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.34
def softbox(name,location,size,height,energy,colour):
    bpy.ops.object.light_add(type='AREA',location=location);o=bpy.context.object;o.name=name
    o.data.shape='RECTANGLE';o.data.size=size;o.data.size_y=height;o.data.energy=energy;o.data.color=colour
    aim(o,(0,0,.62))
softbox('Tall left silk',(-2,-3.4,4.2),2.9,3.8,265,(1,.93,.84))
softbox('Warm strip at upper right',(2.5,-1.1,3.8),2.7,3.3,78,(1,.88,.79))
softbox('Broad frontal fill',(.3,-3.7,1.7),2.5,2.4,24,(.88,.93,1))
softbox('Rim card',(-.4,2.4,4.1),3.8,2.1,130,(1,.94,.87))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0005))
floor=bpy.context.object;floor.name='Warm photographic sweep'
mat=bpy.data.materials.new('Putty grey sweep');mat.use_nodes=True
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.24,.205,.17,1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.65;floor.data.materials.append(mat)
# A painted studio cyclorama prevents a black horizon at the four-degree
# camera elevation. It still receives the actual contact shadows of the GLB.
ground=mat.node_tree.nodes.get('Principled BSDF')
ground.inputs['Emission Color'].default_value=(.29,.238,.197,1)
ground.inputs['Emission Strength'].default_value=.83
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
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,.70,.505))
    stage=bpy.context.object
    stage.name='Limestone gallery ledge'
    stage.dimensions=(2.91,1.08,1.01)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    stage.data.materials.append(mat)
    bevel=stage.modifiers.new('Soft stone arris','BEVEL')
    bevel.width=.025
    bevel.segments=3
    for name,x,y,z in [('w_pawn',-.91,-.52,0),('b_rook',0,-.52,0),('w_bishop',.91,-.52,0),
                       ('b_knight',-.91,.69,1.01),('w_queen',0,.69,1.01),('b_king',.91,.69,1.01)]:
        obj=pieces[name]
        obj.location=(x,y,z)
        visible(obj,True)
    scene.render.resolution_x=864
    scene.render.resolution_y=640
    photograph('catalogue.webp',3.91,14,1.20)
elif args.portraits:
    scene.render.resolution_x=scene.render.resolution_y=704
    scene.render.image_settings.file_format='WEBP';scene.render.image_settings.color_mode='RGBA'
    pitch=54
    a=math.radians(pitch)
    bounds_2d={}
    for name,obj in pieces.items():
        visible(obj,False)
        vertices=bounds(obj)
        projected=[v.y*math.sin(a)+v.z*math.cos(a) for v in vertices]
        bounds_2d[name]=(min(projected),max(projected),max(abs(v.x) for v in vertices))
    # A pawn and a king photographed through the same lens keep their
    # relative size. Anchor all soles to one line in both printed finishes.
    scale=max(max((hi-lo)/.946,2*extent/.95) for lo,hi,extent in bounds_2d.values())
    for shadow in (False,True):
        if shadow:
            for name,swatch in json.loads((ART/'shadow-glazes.json').read_text()).items():
                material=bpy.data.materials[name]
                srgb=[int(swatch[i:i+2],16)/255 for i in (1,3,5)]
                rgba=(*[c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in srgb],1)
                base=material.node_tree.nodes['Principled BSDF'].inputs['Base Color']
                if base.is_linked:
                    # glTF multiplies its linear base factor by baked COLOR_0.
                    mix=base.links[0].from_node
                    base=next(s for s in mix.inputs if s.name=='B' and s.enabled and s.type=='RGBA')
                base.default_value=rgba
                material.diffuse_color=rgba
        for name,obj in pieces.items():
            height=(bounds_2d[name][0]+.469*scale)/math.cos(a)
            suffix='-shadow.webp' if shadow else '.webp'
            visible(obj,True)
            photograph(name.replace('_','-')+suffix,scale,pitch,height,True)
            visible(obj,False)
else:
    for name,obj in pieces.items():visible(obj,False)
    unit=.00304
    xy=[(x-625)*unit for x in (105,293,479,691,917,1126)]
    selected=[]
    for i,role in enumerate(ROLES):
        obj=pieces[('w' if i%2==0 else 'b')+'_'+role]
        obj.location.x=xy[i]
        visible(obj,True);selected.append(obj)
    scene.render.resolution_x=1250 if args.quick else 1774
    scene.render.resolution_y=scene.render.resolution_x//2
    for label,yaw,pitch,height in (('front',7,4,237.5*unit),('back',180,6,.72),('side',-65,8,.72),
                                  ('oblique',14,32,.61),('high',14,54,.53)):
        for obj in selected:
            # The negative spaces in the manufactured pieces determine the
            # view recorded in the master: the scroll exposes its side, while
            # the symmetric facades photograph very nearly head on.
            registration={'pawn':-1,'knight':7,'bishop':3,'rook':.5,'queen':0,'king':1}
            angle=registration[obj.name.split('_')[1]] if label=='front' else yaw
            obj.rotation_euler.z=math.radians(angle)
        photograph(label+'.webp',1250*unit,pitch,height)
        if args.quick:break
