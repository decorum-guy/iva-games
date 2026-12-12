"""Reopen the six runtime models and photograph the actual glazes of both armies."""
from pathlib import Path
import argparse
import math
import sys
import bpy
from mathutils import Vector

ART=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(ART))
from sculpt import CENTRES, MODELS, PAINT, TERRACOTTA, U, ROLES, rgb

args=argparse.ArgumentParser()
args.add_argument('--output',type=Path,required=True)
mode=args.add_mutually_exclusive_group()
mode.add_argument('--portraits',action='store_true')
mode.add_argument('--catalogue',action='store_true')
args.add_argument('--quick',action='store_true')
args.add_argument('--models',type=Path,default=MODELS)
options=args.parse_args(sys.argv[sys.argv.index('--')+1:])
out=options.output.resolve();out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
masters={}
for role in ROLES:
    bpy.ops.import_scene.gltf(filepath=str(options.models.resolve()/(role+'.glb')))
    masters[role]=next(o for o in bpy.context.selected_objects if o.type=='MESH')
    masters[role].rotation_mode='XYZ'

def glaze(obj,white):
    for mat in obj.data.materials:
        name=mat.name.split('.')[0]
        color=PAINT[name][0] if white else TERRACOTTA.get(name,PAINT[name][0])
        nodes=mat.node_tree.nodes
        base=nodes.get('Principled BSDF').inputs['Base Color']
        if obj.data.color_attributes:
            mix=nodes.get('Chamber glaze')
            if not mix:
                grain=nodes.new('ShaderNodeVertexColor');grain.layer_name=obj.data.color_attributes.active_color.name
                mix=nodes.new('ShaderNodeMixRGB');mix.name='Chamber glaze';mix.blend_type='MULTIPLY'
                mix.inputs[0].default_value=1
                mat.node_tree.links.new(grain.outputs['Color'],mix.inputs[1])
                mat.node_tree.links.new(mix.outputs['Color'],base)
            mix.inputs[2].default_value=rgb(color)
        else:
            base.default_value=rgb(color)

def aim(obj,p):
    obj.rotation_euler=(Vector(p)-obj.location).to_track_quat('-Z','Y').to_euler()
sc=bpy.context.scene
sc.render.engine='CYCLES';sc.cycles.samples=6 if options.quick else 28
sc.cycles.use_denoising=True
sc.world=bpy.data.worlds.new('Studio');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.37,.32,.29,1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.48
for position,power,w,h,col in [((-3.2,-4,4.2),280,3.8,4.2,(1,.88,.79)),
        ((3,-1.7,4.3),165,1.4,3.1,(1,.92,.78)),((-.5,3.1,3.4),320,2.4,1.3,(1,.83,.68))]:
    bpy.ops.object.light_add(type='AREA',location=position);o=bpy.context.object
    o.data.shape='RECTANGLE';o.data.size=w;o.data.size_y=h;o.data.energy=power;o.data.color=col
    aim(o,(0,0,.54))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.00015));floor=bpy.context.object
floor_mat=bpy.data.materials.new('Grey pottery table');floor_mat.use_nodes=True
surf=floor_mat.node_tree.nodes.get('Principled BSDF')
surf.inputs['Base Color'].default_value=(.28,.25,.23,1)
surf.inputs['Emission Color'].default_value=(.19,.17,.16,1);surf.inputs['Emission Strength'].default_value=.48
floor.data.materials.append(floor_mat)
bpy.ops.object.camera_add();camera=bpy.context.object;camera.data.type='ORTHO';sc.camera=camera
sc.view_settings.look='AgX - Medium High Contrast'
sc.render.image_settings.file_format='WEBP';sc.render.image_settings.quality=95;sc.render.resolution_percentage=100
def photo(name,scale,pitch,centre,alpha):
    angle=math.radians(pitch);cx,cy,cz=centre
    camera.location=(cx,cy-7*math.cos(angle),cz+7*math.sin(angle));aim(camera,centre)
    camera.data.ortho_scale=scale;sc.render.film_transparent=alpha;floor.hide_render=alpha
    sc.render.filepath=str(out/name);bpy.ops.render.render(write_still=True)
if options.catalogue:
    # The mobile catalogue allocates a 1.35:1 photograph. Put three complete
    # feet on each shelf and fit their actual projected bounds inside the card.
    layout={'P':(-.75,-.53,0),'N':(.01,-.53,0),'R':(.80,-.53,0),
            'B':(-.83,.69,.78),'Q':(-.01,.69,.78),'K':(.84,.69,.78)}
    for role,model in masters.items():
        model.location=layout[role];glaze(model,role in ('P','B','Q'))
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,1.38,.387))
    shelf=bpy.context.object;shelf.dimensions=(6,2.4,.78)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bevel=shelf.modifiers.new('Ceramic display shelf edge','BEVEL');bevel.width=.025;bevel.segments=4
    shelf.data.materials.append(floor_mat)
    bpy.context.view_layer.update()
    pitch=14;a=math.radians(pitch)
    points=[model.matrix_world@v.co for model in masters.values() for v in model.data.vertices]
    xs=[v.x for v in points];ys=[v.y*math.sin(a)+v.z*math.cos(a) for v in points]
    aspect=864/640
    scale=max((max(xs)-min(xs))/.91,aspect*(max(ys)-min(ys))/.90)
    centre=((min(xs)+max(xs))*.5,0,(min(ys)+max(ys))*.5/math.cos(a))
    sc.render.resolution_x=864;sc.render.resolution_y=640
    photo('chorus.webp',scale,pitch,centre,False)
elif options.portraits:
    sc.render.resolution_x=sc.render.resolution_y=640
    sc.render.image_settings.color_mode='RGBA'
    for m in masters.values():m.hide_render=True
    for role,model in masters.items():
        model.hide_render=False;vs=[v.co for v in model.data.vertices]
        # GLTF importer may place the axis conversion on the object.
        vs=[model.matrix_world@v for v in vs]
        pitch=22;a=math.radians(pitch);x=[v.x for v in vs];y=[v.z*math.cos(a)+v.y*math.sin(a) for v in vs]
        coverage={'P':.52,'N':.88,'B':.88,'R':.84,'Q':.94,'K':.96}[role]
        span=max(max(x)-min(x),max(y)-min(y))/coverage
        for color in ('w','b'):
            glaze(model,color=='w')
            photo(color+'-'+role+'.webp',span,pitch,((max(x)+min(x))/2,0,(max(y)+min(y))/2/math.cos(a)),True)
        model.hide_render=True
else:
    sc.render.resolution_x=1770;sc.render.resolution_y=654
    for i,role in enumerate(ROLES):
        o=masters[role];o.location.x=(CENTRES[role]-590)*U
        glaze(o,i%2==0)
    for name,yaw,pitch in [('front',0,7),('oblique',12,15),('reverse',180,7),('profile',80,8),('board',14,44)]:
        for obj in masters.values(): obj.rotation_euler.z=math.radians(yaw)
        photo(name+'.webp',1180*U,pitch,(0,0,(380-218)*U),False)
