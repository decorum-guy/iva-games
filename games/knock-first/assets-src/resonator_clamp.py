"""Original split-cast strike saddle; fixed Y-up contact (0,1.30,-.137).
Industrial reference is construction logic only; no imported mesh or image.
"""
import math
import bpy
import bmesh
import numpy as np


def build_strike_clamp(api):
    V,finish,box,cylinder=(api[k] for k in ('V','finish','box','cylinder'))
    mats,tex=api['MATS'],api['TEX']
    for name,color,rough,metal in [
        ('cast',(.055,.085,.080,1),.64,.62),
        ('edge',(.14,.17,.15,1),.55,.75),
        ('strike',(.075,.09,.085,1),.59,.78),
        ('fastener',(.20,.23,.22,1),.43,.82),
        ('scar',(.095,.105,.090,1),.76,.45)]:
        mat=bpy.data.materials.new('Resonator_'+name);mat.use_nodes=True
        tree=mat.node_tree;p=tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=color;p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
        normal=tree.nodes.new('ShaderNodeTexImage');normal.image=bpy.data.images.load(str(tex/'metal-normal.png'),check_existing=True);normal.image.colorspace_settings.name='Non-Color'
        n=tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.12 if name=='strike' else .24
        tree.links.new(normal.outputs['Color'],n.inputs['Color']);tree.links.new(n.outputs['Normal'],p.inputs['Normal'])
        mats['resonator_'+name]=mat

    # Original microstructure, exported as three local resonator-only PNGs. No painted target dots.
    rng=np.random.default_rng(4182);size=512
    yy,xx=np.mgrid[0:size,0:size];grain=rng.normal(0,1,(size,size))
    wear=np.zeros((size,size))
    for _ in range(120):
        cx,cy=rng.uniform(80,432,2);length=rng.uniform(2,17)
        wear+=np.exp(-((xx-cx)/length)**2-((yy-cy)/.65)**2)*rng.uniform(.04,.2)
    height=grain*.0009+wear*.012
    dy,dx=np.gradient(height)
    normal=np.stack((-dx*7,-dy*7,np.ones_like(dx)),axis=-1)
    normal/=np.linalg.norm(normal,axis=-1)[...,None]
    folder=api['QA']/'resonator-textures';folder.mkdir(exist_ok=True)
    def texture(name,rgb,noncolor=False):
        image=bpy.data.images.new('resonator-'+name,width=size,height=size,alpha=True)
        if noncolor:image.colorspace_settings.name='Non-Color'
        rgba=np.concatenate((np.clip(rgb,0,1),np.ones((size,size,1))),axis=-1).astype(np.float32)
        image.pixels.foreach_set(rgba.ravel());image.filepath_raw=str(folder/('resonator-'+name+'.png'));image.file_format='PNG';image.save()
        return image
    base=np.array([.18,.21,.20])[None,None,:]*(1+grain[...,None]*.055+wear[...,None]*.8)
    mat=mats['resonator_strike'];tree=mat.node_tree;p=tree.nodes.get('Principled BSDF')
    color=tree.nodes.new('ShaderNodeTexImage');color.image=texture('face-color',base)
    tree.links.new(color.outputs['Color'],p.inputs['Base Color'])
    p.inputs['Base Color'].default_value=(1,1,1,1)
    nm=tree.nodes.new('ShaderNodeTexImage');nm.image=texture('face-normal',normal*.5+.5,True)
    n=tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.65
    tree.links.new(nm.outputs['Color'],n.inputs['Color']);tree.links.new(n.outputs['Normal'],p.inputs['Normal'])
    orm=np.stack((np.ones_like(grain),.52+grain*.04-wear*.16,np.full_like(grain,.62)),axis=-1)
    packed=tree.nodes.new('ShaderNodeTexImage');packed.image=texture('face-orm',orm,True)
    split=tree.nodes.new('ShaderNodeSeparateColor');tree.links.new(packed.outputs['Color'],split.inputs['Color'])
    tree.links.new(split.outputs['Green'],p.inputs['Roughness']);tree.links.new(split.outputs['Blue'],p.inputs['Metallic'])

    def mesh(name,points,faces,uvs,material,bevel=.0015):
        data=bpy.data.meshes.new(name);data.from_pydata([V(p) for p in points],[],faces);data.update()
        if len(faces)>1:
            bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
        obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
        layer=data.uv_layers.new(name='UVMap')
        for poly in data.polygons:
            for li in poly.loop_indices:layer.data[li].uv=uvs[data.loops[li].vertex_index]
        return finish(obj,bevel=bevel,smooth=True,material='resonator_'+material)

    # Two solid half-shells, 13 mm cast wall, seated directly on the 105 mm pipe.
    # The split and four bolted ears describe how the saddle is actually fitted.
    for half in range(2):
        points=[];uvs=[];faces=[];segments=48
        for radius,y in [(.105,1.182),(.118,1.182),(.118,1.418),(.105,1.418)]:
            for i in range(segments+1):
                a=-math.pi/2+.035+half*math.pi+(math.pi-.07)*i/segments
                points.append((math.sin(a)*radius,y,-math.cos(a)*radius));uvs.append((i/segments,(y-1.182)/.236))
        stride=segments+1
        for ring in range(4):
            nxt=(ring+1)%4
            for i in range(segments):faces.append((ring*stride+i,ring*stride+i+1,nxt*stride+i+1,nxt*stride+i))
        faces.extend([(0,stride,2*stride,3*stride),(segments,3*stride+segments,2*stride+segments,stride+segments)])
        mesh('Split_cast_saddle_'+str(half),points,faces,uvs,'cast')
    for x in (-.129,.129):
        for y in (1.215,1.385):
            for z in (-.024,.024):box('Cast_bolt_ear',(x,y,z),(.044,.038,.034),bevel=.004,material='resonator_cast')
            cylinder('Clamp_stud',(x,y,-.055),(x,y,.059),.008,vertices=20,material='resonator_fastener')
            for z in (-.047,.047):
                cylinder('Stud_washer',(x,y,z-.002),(x,y,z+.002),.014,vertices=32,material='resonator_edge')
                cylinder('Hex_nut',(x,y,z-.007),(x,y,z+.007),.012,vertices=6,material='resonator_fastener')

    # Solid integral boss: the rear intersects the saddle, the machined face is
    # exactly the unchanged KnockPoint plane. No wire ring or detached board.
    rings=[(-.090,.074),(-.113,.087),(-.126,.084),(-.133,.078),(-.137,.075)]
    points=[];uvs=[];faces=[];segments=64
    for z,r in rings:
        for i in range(segments):
            a=math.tau*i/segments;points.append((math.cos(a)*r,1.30+math.sin(a)*r,z));uvs.append((.5+math.cos(a)*r*5,.5+math.sin(a)*r*5))
    for j in range(len(rings)-1):
        for i in range(segments):faces.append((j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i))
    faces.append(tuple(reversed(range(segments))))
    faces.append(tuple((len(rings)-1)*segments+i for i in range(segments)))
    boss=mesh('Integral_strike_boss',points,faces,uvs,'edge',0)
    boss.data.materials.append(mats['resonator_strike'])
    boss.data.polygons[-1].material_index=1;boss.data.polygons[-1].use_smooth=False
    boss.data.polygons[-2].use_smooth=False

