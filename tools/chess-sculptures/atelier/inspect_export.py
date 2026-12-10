"""Photograph front, side, reverse and board views of the exact GLB shipped by Vite."""
import bpy
import numpy as np
import math
import sys
import json
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import KINDS,rgb
game=sys.argv[sys.argv.index('--')+1]
art=ROOT/'games/chess'/game/'art'
output=ROOT/'.qa/atelier'/game/'views';output.mkdir(exist_ok=True,parents=True)
config=json.loads((art/'studies.json').read_text())
if config.get('workshop'):
    import runpy
    script=art/'photograph.py'
    sys.argv=[str(script),'--','--output',str(output)]
    runpy.run_path(str(script),run_name='__main__')
    raise SystemExit(0)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(art/'pieces.glb'))
show=[]
for i,kind in enumerate(KINDS):
    for side in ('w','b'):
        obj=bpy.data.objects[side+'_'+kind]
        enabled=(i%2==0)==(side=='w')
        for part in [obj,*obj.children_recursive]:
            part.hide_render=not enabled
        if enabled:
            obj.rotation_mode='XYZ'
            show.append(obj)
def occupied(obj):
    return [part.matrix_world @ Vector(vertex) for part in [obj,*obj.children_recursive] if part.type=='MESH' for vertex in part.bound_box]
# Measure the re-imported production GLB, including its accessory meshes,
# against the archived masks. A repeated room move or camera angle cannot affect this.
root=ROOT/'.qa/atelier'/game
report=[]
for name in KINDS:
    def reference_ratio(view):
        im=bpy.data.images.load(str(root/view/(name+'.png')))
        w,h=im.size[:];bpy.data.images.remove(im)
        return w/h
    ratios=[reference_ratio('front'),reference_ratio('side')]
    for side in ('w','b'):
        obj=bpy.data.objects[side+'_'+name]
        points=np.asarray([part.matrix_world @ v.co for part in (obj,*obj.children_recursive)
                           if part.type=='MESH' for v in part.data.vertices])
        w,d,h=np.ptp(points,axis=0)
        errors=np.abs(np.array([w/h,d/h])/ratios-1)*100
        sole=points[points[:,2]<np.min(points[:,2])+h*.115,:2]
        centre=(sole.max(0)+sole.min(0))/2
        report.append({'piece':side+'_'+name,'front_ratio':round(w/h,4),'side_ratio':round(d/h,4),
                       'reference_ratios':[round(n,4) for n in ratios],
                       'error_percent':np.round(errors,2).tolist(),'foot_offset_in_squares':round(float(np.linalg.norm(centre)),4)})
        if errors.max()>4 or np.linalg.norm(centre)>.025:
            raise ValueError(f'Exported proportions or foot differ: {report[-1]}')
(output/'dimensions.json').write_text(json.dumps(report,indent=2))
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=5
scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.48
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
for pos,energy,size,color in [((-3.2,-4.1,5.4),410,4.6,(1,.91,.80)),((3.1,-3,2.9),225,3.8,(.78,.89,1)),((1.2,2.8,4.1),340,3.8,(1,.95,.87))]:
    bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.energy=energy;o.data.shape='DISK';o.data.size=size;o.data.color=color;aim(o,(0,0,.50))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.004))
floor=bpy.context.object;mat=bpy.data.materials.new('Ground');mat.use_nodes=True
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=rgb(json.loads((art/'studies.json').read_text())['backdrop'])
floor.data.materials.append(mat)
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
scene.render.resolution_percentage=100;scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=94
widths=[]
for obj in show:
    bounds=occupied(obj);widths.append(max(p.x for p in bounds)-min(p.x for p in bounds))
gap=.07;width=sum(widths)+gap*5;cam.data.ortho_scale=width*1.065
scene.render.resolution_x=1440;scene.render.resolution_y=round(1440*1.65/cam.data.ortho_scale)
edge=-width/2
for w,obj in zip(widths,show):obj.location.x=edge+w/2;edge+=w+gap
for label,yaw,pitch in [('front',0,2),('side',-90,3),('back',180,6),('high',0,50)]:
    for obj in show:obj.rotation_euler.z=math.radians(yaw)
    ang=math.radians(pitch);target=(0,0,.688 if pitch<30 else .54)
    cam.location=(0,-8*math.cos(ang),target[2]+8*math.sin(ang));aim(cam,target)
    scene.render.filepath=str(output/(label+'.webp'));bpy.ops.render.render(write_still=True)
