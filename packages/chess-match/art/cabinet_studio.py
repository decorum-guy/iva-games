"""Re-import the authored GLB and photograph the exact shipping surfaces, at a common scale."""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from cabinet_workshop import RANKS, channel, finish_material

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('game')
parser.add_argument('--output', type=Path, required=True)
parser.add_argument('--portraits', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
art = HERE.parents[2] / 'games' / 'chess' / args.game / 'art'
config = json.loads((art / 'workshop.json').read_text())
palette = json.loads((HERE / 'palettes' / (args.game + '.json')).read_text())
folder = args.output.resolve()
folder.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(art / (args.game + '-set.glb')))
originals = {obj.name: obj for obj in bpy.context.scene.objects}
assert set(originals) == {*RANKS, 'cabinet'}
kits = {}
for side in ('white', 'black'):
    for surface in palette[side]:
        mat = bpy.data.materials.new(side + ' ' + surface)
        finish_material(mat, surface, palette[side], palette)
        kits[side, surface] = mat

def dye(obj, side):
    for slot in obj.material_slots:
        surface = slot.material.name.rsplit(' ', 1)[-1]
        slot.material = kits[side, surface]

for obj in originals.values():
    obj.hide_render = True
    obj.rotation_mode='XYZ'
scene = bpy.context.scene
scene.world = bpy.data.worlds.new('north light')
scene.world.use_nodes = True
background = scene.world.node_tree.nodes.get('Background')
background.inputs['Color'].default_value = (.58, .62, .60, 1)
background.inputs['Strength'].default_value = .42
def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat('-Z', 'Y').to_euler()
def lamp(name, position, power, size, tint):
    bpy.ops.object.light_add(type='AREA', location=position)
    obj=bpy.context.object
    obj.name=name
    obj.data.energy=power
    obj.data.shape='DISK'
    obj.data.size=size
    obj.data.color=tint
    aim(obj,(0,0,.50))

lamp('broad mint window',(-3.2,-4.4,6.8),440,5.0,(1,.94,.84))
lamp('front fill',(2.4,-3.6,3.8),205,4.2,(.88,.94,1))
lamp('glancing strip',(.5,3.6,4.9),410,3.8,(1,.94,.81))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.00015))
floor=bpy.context.object
floor_mat=bpy.data.materials.new('studio floor')
floor_mat.diffuse_color=(*[channel(config['floor'][i:i+2]) for i in (1,3,5)],1)
floor.data.materials.append(floor_mat)
bpy.ops.object.camera_add()
camera=bpy.context.object
camera.data.type='ORTHO'
scene.camera=camera
scene.render.engine='CYCLES'
scene.cycles.samples=36
scene.cycles.use_denoising=True
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=96
scene.render.resolution_percentage=100
def shot(filename, width, height, scale, pitch, target_z, alpha=False):
    a=math.radians(pitch)
    camera.location=(0,-8*math.cos(a),target_z+8*math.sin(a))
    aim(camera,(0,0,target_z))
    camera.data.ortho_scale=scale
    scene.render.film_transparent=alpha
    scene.render.image_settings.color_mode='RGBA' if alpha else 'RGB'
    scene.render.resolution_x=width
    scene.render.resolution_y=height
    scene.render.filepath=str(folder/filename)
    bpy.ops.render.render(write_still=True)

bounds={}
for rank in RANKS:
    points=[v.co.copy() for v in originals[rank].data.vertices]
    minima=[min(p[i] for p in points) for i in range(3)]
    maxima=[max(p[i] for p in points) for i in range(3)]
    foot=[p for p in points if p.z < minima[2]+.002]
    centre=[(max(p[i] for p in foot)+min(p[i] for p in foot))/2 for i in (0,1)]
    assert max(map(abs,centre)) < .001 and abs(minima[2]) < .001, (rank,centre,minima)
    bounds[rank]={'xyz':[round(b-a,5) for a,b in zip(minima,maxima)],'sole':[round(x,6) for x in (*centre,minima[2])]}
(folder/'seat.json').write_text(json.dumps(bounds,indent=2)+'\n')

if args.portraits:
    floor.hide_render=True
    pitch=54
    a=math.radians(pitch)
    projected={}
    for rank in RANKS:
        points=[v.co for v in originals[rank].data.vertices]
        for reverse in (False,True):
            sign=-1 if reverse else 1
            y=[sign*p.y*math.sin(a)+p.z*math.cos(a) for p in points]
            projected[rank,reverse]=(min(y),max(y),max(abs(p.x) for p in points))
    scale=max(max((hi-lo)/.946,2*x/.95) for lo,hi,x in projected.values())
    for rank in RANKS:
        obj=originals[rank]
        obj.hide_render=False
        for side in ('white','black'):
            dye(obj,side)
            for flipped in (False,True):
                reverse=((side=='black') != flipped) and (not config.get('frontFacing') or rank=='knight')
                obj.rotation_euler.z=math.pi if reverse else 0
                suffix='-reverse' if flipped else ''
                shot(side[0]+'-'+rank+suffix+'.webp',704,704,scale,pitch,
                     (projected[rank,reverse][0]+.469*scale)/math.cos(a),True)
        obj.hide_render=True
else:
    front=config['front']
    unit=front['unitsPerPixel']
    original=bpy.data.images.load(str(art/config['reference']),check_existing=True)
    source_width,source_height=original.size
    for i,rank in enumerate(RANKS):
        obj=originals[rank]
        obj.location.x=(front['centres'][i]-source_width/2)*unit
        dye(obj,'white' if i%2==0 else 'black')
        obj.hide_render=False
    for name,yaw,pitch in [('front',0,front['pitch']),('side',-65,13),('back',180,12),('high',8,54)]:
        for rank in RANKS:
            originals[rank].rotation_euler.z=math.radians(yaw)
        target=(front['baseline']-source_height/2)*unit/math.cos(math.radians(pitch)) if name=='front' else .50
        shot(name+'.webp',1800,round(1800*source_height/source_width),source_width*unit,pitch,target)
