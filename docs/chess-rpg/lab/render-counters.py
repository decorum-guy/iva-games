"""Render cell-sized 2D counters from the same GLBs as the WebGL scene.
Blender 4.3+: blender -b -P docs/chess-rpg/lab/render-counters.py

Sprites occupy an entire transparent cell. Their yaw, pitch and flock offsets
match the rest poses in ewe.js; the vertical margin keeps tall finials visible.
"""
from pathlib import Path
import math
import struct

import bpy
from mathutils import Vector

ASSETS=Path(__file__).resolve().parent/'assets'
SIZE=224
SPECS=[
    ('lika-counter.png','lika.glb',-.67,.89,[(0,.045,.83)]),
    ('dog-counter.png','sheepdog.glb',-.52,.82,[(0,.07,.82)]),
    ('flock-counter.png','lead-ewe.glb',-.60,.90,[(.14,.10,.59),(-.22,-.13,.46),(.18,-.21,.42)])
]


def empty(name):
    obj=bpy.data.objects.new(name,None)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def exact_bounds(parts):
    low=Vector((math.inf,)*3)
    high=Vector((-math.inf,)*3)
    for obj in parts:
        if obj.type!='MESH': continue
        for vertex in obj.data.vertices:
            p=obj.matrix_world @ vertex.co
            for i in range(3):
                low[i]=min(low[i],p[i])
                high[i]=max(high[i],p[i])
    return low,high


def place_model(source,angle,x,z,width,max_height):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(ASSETS/source))
    parts=set(bpy.context.scene.objects)-before
    roots=[o for o in parts if o.parent is None]
    yaw=empty('Local heading')
    for o in roots: o.parent=yaw
    yaw.rotation_euler.z=angle
    pitch=empty('Elevation toward camera')
    yaw.parent=pitch
    pitch.rotation_euler.x=.36
    bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()
    low,high=exact_bounds(parts)
    size=high-low
    scale=min(width/size.x,max_height/size.z)
    center=(high+low)*.5
    depth=-z*.5 if source=='lead-ewe.glb' else 0
    pitch.scale=(scale,scale,scale)
    pitch.location=Vector((x,-depth,z))-scale*center
    return size.z*scale


def shadow(x,z,width):
    bpy.ops.mesh.primitive_plane_add(size=1,location=(x+.015,1.3,z))
    plane=bpy.context.object
    plane.name='Transparent contact shadow'
    plane.rotation_euler.x=math.pi/2
    plane.scale=(width,.094,1)
    mat=bpy.data.materials.new('Umber contact fade')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    nodes.clear()
    link=mat.node_tree.links.new
    coord=nodes.new('ShaderNodeTexCoord')
    dist=nodes.new('ShaderNodeVectorMath')
    dist.operation='DISTANCE'
    dist.inputs[1].default_value=(.5,.5,0)
    link(coord.outputs['UV'],dist.inputs[0])
    ramp=nodes.new('ShaderNodeMapRange')
    ramp.interpolation_type='SMOOTHERSTEP'
    ramp.inputs['From Max'].default_value=.5
    ramp.inputs['To Min'].default_value=.28
    ramp.inputs['To Max'].default_value=0
    link(dist.outputs['Value'],ramp.inputs['Value'])
    transparent=nodes.new('ShaderNodeBsdfTransparent')
    ink=nodes.new('ShaderNodeEmission')
    ink.inputs['Color'].default_value=(.043,.028,.016,1)
    mix=nodes.new('ShaderNodeMixShader')
    link(ramp.outputs['Result'],mix.inputs[0])
    link(transparent.outputs[0],mix.inputs[1])
    link(ink.outputs[0],mix.inputs[2])
    output=nodes.new('ShaderNodeOutputMaterial')
    link(mix.outputs[0],output.inputs['Surface'])
    plane.data.materials.append(mat)


def lamp(pos,color,energy,size):
    bpy.ops.object.light_add(type='AREA',location=pos)
    light=bpy.context.object
    light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.color=color
    light.data.energy=energy
    light.data.shape='DISK'
    light.data.size=size


def strip_render_metadata(path):
    # Blender includes fluctuating timing metadata; retain all image/alpha chunks.
    data=path.read_bytes()
    chunks=[data[:8]]
    offset=8
    while offset<len(data):
        size=struct.unpack_from('>I',data,offset)[0]
        end=offset+12+size
        if data[offset+4:offset+8] not in (b'tEXt',b'tIME'):
            chunks.append(data[offset:end])
        offset=end
    path.write_bytes(b''.join(chunks))


for filename,model,angle,max_height,placements in SPECS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.render.engine='CYCLES'
    s.cycles.samples=48
    s.render.film_transparent=True
    s.render.resolution_x=s.render.resolution_y=SIZE
    s.render.resolution_percentage=100
    s.render.image_settings.color_mode='RGBA'
    s.render.image_settings.color_depth='8'
    s.render.image_settings.compression=100
    s.world=bpy.data.worlds.new('High meadow fill')
    s.world.use_nodes=True
    background=s.world.node_tree.nodes.get('Background')
    background.inputs['Color'].default_value=(.81,.82,.8,1)
    background.inputs['Strength'].default_value=.68
    for x,z,w in placements:
        h=place_model(model,angle,x,z,w,max_height)
        shadow(x,z-.47*h,w*.90)
    lamp((-1.4,-2.9,3.8),(1,.83,.62),100,1.8)
    lamp((2.3,.8,1.8),(.74,.87,1),63,1.35)
    bpy.ops.object.camera_add(location=(0,-6,0))
    camera=bpy.context.object
    camera.rotation_euler=(Vector((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.type='ORTHO'
    camera.data.ortho_scale=1.04
    s.camera=camera
    path=ASSETS/filename
    s.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)
    strip_render_metadata(path)
    print(filename,path.stat().st_size)
