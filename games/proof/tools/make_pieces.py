"""Run with Blender -b -P games/proof/tools/make_pieces.py from the repository root."""
import math
from pathlib import Path
import bpy

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
def mat(name, rgb, metal):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = .37
    return m

bronze = mat('Octagonal brass', (.59,.30,.065), .64)
brass = mat('Worn brass edges', (.95,.68,.26), .52)
ink = mat('Blue black enamel', (.019,.055,.061), .32)
nickel = mat('Tin silver', (.57,.70,.70), .55)
vermilion = mat('Sealing wax', (.63,.09,.04), .28)
def empty(name):
    o=bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    return o

def finish(obj, parent, material, bevel=.016):
    obj.parent=parent
    obj.data.materials.append(material)
    if bevel:
        b=obj.modifiers.new('Caught light','BEVEL')
        b.width=bevel
        b.segments=2
        n=obj.modifiers.new('Polished flats','WEIGHTED_NORMAL')
        n.keep_sharp=True
    return obj

def disc(parent,z,r,depth,material,n=12,top=None):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if top is None else top,
                                   depth=depth,location=(0,0,z))
    return finish(bpy.context.object,parent,material)
def cube(parent,xyz,size,material,bevel=.014):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    ob=bpy.context.object
    ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(ob,parent,material,bevel)
def silhouette(parent,profile,thick,material):
    count=len(profile)
    vs=[(x,y,z) for y in (-thick/2,thick/2) for x,z in profile]
    faces=[tuple(range(count)),tuple(reversed(range(count,2*count)))]
    for i in range(count):
        j=(i+1)%count
        faces.append((i,i+count,j+count,j))
    mesh=bpy.data.meshes.new('Carved metal');mesh.from_pydata(vs,[],faces);mesh.update()
    ob=bpy.data.objects.new('Horse cut',mesh);bpy.context.collection.objects.link(ob)
    return finish(ob,parent,material,.027)

def base(parent,side):
    disc(parent,.09,.45,.16,ink,16,.47)
    disc(parent,.19,.46,.075,side,16,.42)
    disc(parent,.26,.39,.09,side,16,.30)
    disc(parent,.32,.30,.05,ink,16)
ruta=empty('Ruta')
base(ruta,bronze)
disc(ruta,.49,.30,.34,bronze,12,.215)
disc(ruta,.65,.25,.07,brass)
head=empty('TampingHead')
head.parent=ruta
disc(head,.77,.24,.21,bronze,12,.37)
disc(head,.89,.37,.09,brass)
disc(head,.945,.30,.05,ink)
for i in range(6):
    a=math.tau*i/6
    tooth=cube(head,(.27*math.cos(a),.27*math.sin(a),1.00),(.20,.15,.17),bronze)
    tooth.rotation_euler.z=a+math.pi/2
for frame,height in ((1,0),(6,-.13),(10,.016),(15,0)):
    head.location.z=height
    head.keyframe_insert(data_path='location',frame=frame)
head.animation_data.action.name='Impression'
bpy.context.scene.frame_set(1)
lev=empty('Lev')
base(lev,nickel)
silhouette(lev,[(-.29,.34),(.30,.34),(.25,.55),(.19,.75),(.14,.93),(.06,1.10),(-.02,1.22),(-.08,1.05),(-.20,1.14),(-.21,.98),(-.41,.84),(-.51,.71),(-.42,.61),(-.27,.64),(-.12,.73),(-.06,.68),(-.16,.52)],.27,nickel)
for x,z in ((-.17,.91),):
    for y in (-.148,.148):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10,ring_count=6,radius=.037,location=(x,y,z))
        finish(bpy.context.object,lev,ink,0)
for i in range(4):
    rib=cube(lev,(.12+.043*i,0,.98-i*.089),(.095,.33,.054),ink,.012)
    rib.rotation_euler.y=.43
disc(lev,.365,.32,.055,vermilion)
path=Path.cwd()/'games/proof/src/art/pieces.glb'
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_apply=True,export_animations=True,
                          export_cameras=False,export_lights=False)
print('Exported',path)
