"""Photograph the shipping GLBs for the catalogue and in-game illustrated guide."""
from pathlib import Path
import math
import bpy
from mathutils import Vector

root=Path(__file__).resolve().parents[3]
colors={
    'market':(('#ffdea1','#ce9852','#186656','#313736'),('#224b40','#dfb771','#80b697','#162a2b'),'#365448','#456859'),
    'seam':(('#f4d9af','#b28253','#5486a1','#463349'),('#3e385b','#6a4846','#e3ae80','#211e32'),'#beb0a1','#ddc9ae'),
    'impostor':(('#f6dbca','#c99b54','#9e4b54','#432e39'),('#42334a','#deba84','#946379','#201b2a'),'#5a3848','#825361'),
}
roles=['body','metal','accent','inset']
cast=['pawn','knight','bishop','rook','queen','king']
feature={'market':['king','pawn','bishop','queen'],'seam':['rook','bishop','pawn','queen'],'impostor':['queen','knight','pawn','king']}
def linear(v):
    c=int(v,16)/255
    return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4
def paint(name,ink,rough=.42,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*[linear(ink[i:i+2]) for i in [1,3,5]],1)
    shader.inputs['Roughness'].default_value=rough;shader.inputs['Metallic'].default_value=metal
    return m
def aim(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def lamp(name,loc,energy,size,color):
    bpy.ops.object.light_add(type='AREA',location=loc);obj=bpy.context.object;obj.name=name
    obj.data.energy=energy;obj.data.shape='DISK';obj.data.size=size;obj.data.color=color;aim(obj,(0,0,.38))
def box(name,loc,dim,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name
    for v in o.data.vertices:
        for i in range(3):v.co[i]*=dim[i]
    o.data.materials.append(mat)
    bevel=o.modifiers.new('cabinetmaker roundover','BEVEL');bevel.width=.033;bevel.segments=3
def photograph(g,mode):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(root/'games'/'chess'/g/'art'/(g+'-set.glb')))
    masters={obj.name:obj for obj in bpy.context.scene.objects}
    for obj in masters.values():
        obj.hide_render=True
    palette=colors[g]
    dyes=[[paint(side+role, v, (.78 if role=='accent' and g!='market' else .40),
                 (.55 if g!='seam' else .07) if role=='metal' else .05)
           for role,v in zip(roles,kit)] for side,kit in zip(['ivory','night'],palette[:2])]
    stage=paint('display table',palette[2],.64)
    highlight=paint('display face',palette[3],.53)
    if mode=='cover':
        pos=[(-1.03,.22,-.28),(-.39,-.27,.23),(.27,.12,-.14),(.97,-.07,.20)]
        lineup=feature[g];sides=[1,0,0,1]
    else:
        pos=[((i-2.5)*.81,0,.11 if i%2 else -.1) for i in range(6)]
        lineup=cast;sides=[0,1,0,1,0,1]
    for name,(x,y,angle),side in zip(lineup,pos,sides):
        obj=masters[name].copy();obj.data=obj.data.copy();bpy.context.collection.objects.link(obj)
        obj.hide_render=False;obj.location=(x,y,.008);obj.rotation_euler.z=angle
        for slot in obj.material_slots:
            role=slot.material.name.split('.')[0];slot.material=dyes[side][roles.index(role)]
    box('infinite backdrop',(0,0,-.71),(200,200,1),stage)
    box('composition block',(0,-.3,-.13),(12,2.38,.26),highlight)
    if mode=='cover':
        if g=='market':
            for y in [-1.40,-1.34]:box('ledger gold filet',(0,y,.003),(16,.014,.006),dyes[0][1])
        if g=='seam':
            for y in [-1.37,-1.30,-1.22]:box('woven selvedge',(0,y,.009),(16,.034,.018),dyes[0][2])
        if g=='impostor':
            for i in range(30):
                bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=.035,location=((i-14)*.23,-1.42,.012))
                bpy.context.object.data.materials.append(dyes[0][1])
    s.world=bpy.data.worlds.new('studio daylight');s.world.use_nodes=True
    s.world.node_tree.nodes['Background'].inputs[0].default_value=(.42,.47,.56,1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value=.45
    lamp('left silk',(-3.8,-4.5,6.8),460,5.0,(1,.91,.77))
    lamp('cool reflector',(3,-2,3.8),250,4,(.79,.87,1))
    lamp('edge strip',(-.4,3.8,4.6),430,3,(1,.85,.67))
    bpy.ops.object.camera_add(location=(1.07 if mode=='cover' else .23,-8.4,3.08))
    cam=bpy.context.object;aim(cam,(0,0,.50));cam.data.type='ORTHO'
    cam.data.ortho_scale=3.12 if mode=='cover' else 5.12
    s.camera=cam;s.render.engine='CYCLES';s.cycles.samples=36;s.cycles.use_denoising=True
    s.render.resolution_x=888 if mode=='cover' else 1120;s.render.resolution_y=390 if mode=='cover' else 325
    s.render.resolution_percentage=100;s.render.image_settings.file_format='WEBP';s.render.image_settings.quality=93
    s.render.threads_mode='FIXED';s.render.threads=5
    output=root/'games'/'chess'/g/'public'/'assets'/g/(mode+'.webp')
    if mode=='cover': output=root/'packages'/'chess-match'/'art'/'portraits'/(g+'.webp')
    output.parent.mkdir(exist_ok=True,parents=True)
    s.render.filepath=str(output);bpy.ops.render.render(write_still=True)
    print('Photographed',g,mode,output.stat().st_size,flush=True)
for cabinet in ['market','seam','impostor']:
    for shot in ['cover','cast']:photograph(cabinet,shot)
