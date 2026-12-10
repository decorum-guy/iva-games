"""Retopology, multi-view pigment baking and physically lit Blender masters."""
import math
import os
import subprocess
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector
from workshop import Bench, KINDS, palette

def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active=o

def map_vertices(mesh,dims,angle):
    count=len(mesh.vertices);positions=np.empty(count*3,'f');normal=np.empty_like(positions)
    mesh.vertices.foreach_get('co',positions);mesh.vertices.foreach_get('normal',normal)
    pos=positions.reshape(-1,3);norm=normal.reshape(-1,3)
    x,y,z=pos.T
    w,d,h=dims
    # Keep one coherent pigment field across the hood and convex glass. A local
    # bevel normal alone can otherwise switch camera mid-fold and print a false stripe.
    radial_x=(2*pos[:,0]/w)
    radial_y=(2*pos[:,1]/d)
    sideward=np.abs(radial_x)/(np.abs(radial_x)+np.abs(radial_y)+.015)
    near_side=np.clip((np.abs(norm[:,0])-.51)/.46,0,1)
    side_weight=np.clip((sideward-.55)/.43,0,1)**1.5*near_side
    front_facing=np.clip((np.abs(norm[:,1])-.24)/.48,0,1)
    top=np.clip((norm[:,2]-.66)/.34,0,1)**2*(1-.86*front_facing)
    first=1.-side_weight
    weights=np.stack((first*(1.-top*.68)+.07,side_weight*(1.-top*.68),top*.68),axis=1)
    weights/=weights.sum(1,keepdims=True)
    raised=z*math.cos(angle)+y*math.sin(angle)
    hi=(raised-raised.min())/(raised.max()-raised.min())
    return np.column_stack((x/w+.5,z/h,y/d+.5,z/h,x/w+.5,hi,weights)).astype('f4')

def unwrap(mesh,obj):
    uv=mesh.uv_layers.new(name='Finish')
    mesh.uv_layers.active=uv
    only(obj);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(65),island_margin=.009,area_weight=.35)
    bpy.ops.object.mode_set(mode='OBJECT');mesh.uv_layers.active=uv;uv.active_render=True

def bake_atlas(kind,mesh,fields,loc):
    mesh.calc_loop_triangles()
    triangles=mesh.loop_triangles
    vertices=np.empty(len(triangles)*3,'i');loops=np.empty_like(vertices)
    triangles.foreach_get('vertices',vertices);triangles.foreach_get('loops',loops)
    atlas=mesh.uv_layers['Finish']
    uv=np.empty(len(atlas.data)*2,'f');atlas.data.foreach_get('uv',uv)
    np.savez(loc/(kind+'-atlas.npz'),atlas=uv.reshape(-1,2)[loops.reshape(-1,3)],
             fields=fields[vertices.reshape(-1,3)])
    interpreter=os.environ.get('ATELIER_PYTHON','python3')
    subprocess.run([interpreter,str(Path(__file__).with_name('bake.py')),str(loc),kind],check=True)

def fired_finish(kind,side,loc):
    texture=bpy.data.images.load(str(loc/(kind+'-'+side+'-enamel.jpg')),check_existing=True)
    finish=bpy.data.materials.new(kind+' '+side+' enamel, stone and metal')
    finish.use_nodes=True;nt=finish.node_tree
    image=nt.nodes.new('ShaderNodeTexImage');image.image=texture
    shader=nt.nodes.get('Principled BSDF')
    nt.links.new(image.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value=.54
    shader.inputs['Specular IOR Level'].default_value=.29
    nt.links.new(image.outputs['Color'],shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value=.16
    shader.inputs['Metallic'].default_value=.075
    return finish

def interior_stair(game,kind,dims,obj,side):
    if (game,kind)!=('veil','rook'):return
    w,d,h=dims
    finish=palette('stair'+side,[('#cdbb92' if side=='w' else '#273e41',.5,.12),('#b18b49',.34,.52)])
    rail=Bench(finish)
    for i in range(6):
        x=w*(-.206+.073*i)
        level=h*(.248+i*.027);base=level-h*.018
        rail.box((x,-d*.10,(level+base)/2),(.075*w,.250*d,level-base),'body',.002)
        rail.box((x,-d*.10,level),(.077*w,.256*d,.005),'metal',.002)
        if i in (0,2,5):rail.rod((x,-d*.229,level),(x,-d*.229,level+h*.096),.0035,role='metal',sides=10)
    rail.rod((w*-.206,-d*.229,h*.344),(w*.159,-d*.229,h*.479),.0055,role='metal',sides=12)
    for y in (-d*.20,d*.004):
        rail.rod((-w*.24,y,h*.221),(w*.196,y,h*.377),.008,role='body',sides=6)
    stairs=rail.join(side+'_internal_stairs')
    stairs.parent=obj

def optical_details(game,kind,dims,obj,side):
    if game!='veil' or kind not in ('queen','king'):return
    w,d,h=dims
    finishes=palette('optics'+side,[('#d9c18d',.35,.20),('#ae813e',.27,.62),
                                   ('#23434b',.37,.19),('#e6dfc7' if side=='w' else '#9ac2c1',.20,.12)])
    bench=Bench(finishes)
    if kind=='queen':
        bench.orb((.012*w,-.328*d,.688*h),(.104*h,.100*h,.112*h),'light',48)
    else:
        z=.917*h;r=.060*h
        bench.rod((0,0,.808*h),(0,0,z),.013,.009,'metal',20)
        bench.ring((0,0,z),r,.0068,'metal',normal=(0,-1,.08))
        # Eight held bearings; the four long compass rays are chiselled pyramids,
        # with their own side profile and a central hub visible from above.
        for i in range(8):
            angle=math.pi/2+i*math.pi/4
            length=h*(.081 if i%2==0 else .051)
            dx,dz=math.cos(angle),math.sin(angle);base=.014*h
            verts=[(-dz*base,0,z+dx*base),(0,-.013*h,z),(dz*base,0,z-dx*base),
                   (0,.013*h,z),(length*dx,0,z+length*dz)]
            bench.mesh('Compass ray',verts,[(j,(j+1)%4,4) for j in range(4)],'metal')
        bench.orb((0,0,z),(.017*h,.019*h,.017*h),'metal',30)
    detail=bench.join(side+'_'+kind+'_fitting')
    detail.parent=obj

def balance_wheel(game,kind,dims,obj,side):
    if (game,kind)!=('synchro','queen'):return
    w,d,h=dims
    b=Bench(palette('balance'+side,[('#5a3b2b',.52,.15),('#ac804f',.36,.55)]))
    # The bearing runs through the two pillars and is visible beyond each cheek.
    z=.608*h
    for direction in (-1,1):
        for start,end,radius,role in ((.394,.452,.057,'body'),(.447,.478,.049,'metal'),(.475,.494,.032,'metal')):
            b.rod((direction*w*start,0,z),(direction*w*end,0,z),radius*h,role=role,sides=32)
    part=b.join(side+'_bearing_caps');part.parent=obj

def lyre_strings(game,kind,dims,obj,side):
    if (game,kind)!=('echo','queen'):return
    w,d,h=dims
    b=Bench(palette('lyre'+side,[('#774425',.56,.10),('#c49a56',.36,.54)]))
    y=-d*.164
    b.rod((-.184*w,y,.862*h),(.184*w,y,.862*h),h*.010,role='metal',sides=24)
    for i in range(4):
        x=(i-1.5)*.0715*w
        b.rod((x,y,.396*h),(x,y,.864*h),h*.0035,role='metal',sides=12)
        b.orb((x,y-.006,.396*h),(.010*h,.010*h,.013*h),'metal',20)
    part=b.join(side+'_four_strings');part.parent=obj

def portal_pins(game,kind,dims,obj,side):
    if (game,kind)!=('paradox','rook'):return
    w,d,h=dims
    b=Bench(palette('portal'+side,[('#cba06c',.35,.48)]))
    for center,lo,hi in ((-.352,.365,.552),(.299,.60,.797)):
        b.rod((center*w,0,lo*h),(center*w,0,hi*h),.039*w,role='body',sides=28)
    part=b.join(side+'_two_pins');part.parent=obj

def organ_pipes(game,kind,dims,obj,side):
    if (game,kind)!=('echo','rook'):return
    w,d,h=dims
    b=Bench(palette('organ'+side,[('#6c431e',.60,.14),('#be914a',.36,.51)]))
    for x,high in ((-.194,.72),(0,.788),(.197,.86)):
        r=.064*w;y=-.058*d
        # Tapered foot, speaking mouth, rolled pipe rim and deep dark bore.
        p=[(.389*h,.014*w),(.40*h,.025*w),(.502*h,.056*w),
           (.527*h,r),((high-.012)*h,r),(high*h,r*1.04),(high*h,r*.82),((high-.055)*h,r*.82)]
        b.turn(p,'metal',36,center=(x*w,y))
        b.turn([((high-.056)*h,0),((high-.056)*h,r*.84)],'body',36,center=(x*w,y))
        b.box((x*w,y-r*.974,.538*h),(.085*w,.004,.021*h),'body',.003)
    part=b.join(side+'_three_open_pipes');part.parent=obj

def flywheel(game,kind,dims,obj,side):
    if (game,kind)!=('synchro','knight'):return
    w,d,h=dims
    b=Bench(palette('train'+side,[('#734b30',.52,.23),('#bf9254',.36,.54)]))
    x,z=.133*w,.419*h;y=-.321*d;r=.172*h
    b.ring((x,y,z),r,.013*h,'metal',normal=(0,-1,0))
    b.ring((x,y+.018*h,z),r,.014*h,'body',normal=(0,-1,0))
    b.rod((x,-d*.39,z),(x,.105*d,z),h*.026,role='metal',sides=32)
    b.rod((x,y-.020*h,z),(x,y+.024*h,z),h*.037,role='metal',sides=32)
    for i in range(6):
        a=.18+i*math.tau/6
        dx,dz=math.cos(a),math.sin(a)
        b.rod((x+dx*.022*h,y,z+dz*.022*h),(x+dx*r,y,z+dz*r),h*.012,h*.009,role='metal',sides=12)
    part=b.join(side+'_six_spoke_flywheel');part.parent=obj

def clock_key(game,kind,dims,obj,side):
    if (game,kind)!=('synchro','king'):return
    w,d,h=dims
    finish=palette('regulator'+side,[('#803f31',.36,.18),('#b1834a',.30,.59)])
    b=Bench(finish)
    b.rod((0,0,h*.844),(0,0,h*.938),.020,role='metal',sides=24)
    b.turn([(h*.860,.044),(h*.870,.050),(h*.887,.044)],'metal',24)
    cz=h*.944
    for x in (-.058*h,.058*h):
        b.ring((x,0,cz),h*.034,h*.0125,role='metal',normal=(0,-1,0))
    b.box((0,0,cz),(.059*h,.026,.028*h),'metal',.010)
    part=b.join(side+'_perforated_key');part.parent=obj

def make_models(game,config,folder):
    loc=folder/'.qa/atelier'/game/'meshes'
    sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=1
    sc.render.threads_mode='FIXED';sc.render.threads=5
    sc.render.image_settings.quality=93
    pieces={}
    for kind in KINDS:
        data=np.load(loc/(kind+'.npz'));dims=data['dims']
        mesh=bpy.data.meshes.new(kind+' carved solid')
        mesh.from_pydata(data['v'].tolist(),[],data['f'].tolist());mesh.update()
        obj=bpy.data.objects.new('w_'+kind,mesh);bpy.context.collection.objects.link(obj)
        only(obj);modifier=obj.modifiers.new('Preserve profile and remove flat samples','DECIMATE')
        modifier.ratio=min(1.,5200./len(mesh.polygons));modifier.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        mesh=obj.data
        for f in mesh.polygons:f.use_smooth=True
        mesh.update()
        fields=map_vertices(mesh,dims,math.radians(config['elevation']))
        unwrap(mesh,obj)
        bake_atlas(kind,mesh,fields,loc)
        original=fired_finish(kind,'w',loc)
        alternate=fired_finish(kind,'b',loc)
        mesh.materials.clear();mesh.materials.append(original)
        dark=obj.copy();dark.name='b_'+kind;bpy.context.collection.objects.link(dark)
        dark.material_slots[0].link='OBJECT';dark.material_slots[0].material=alternate
        for side,owner in [('w',obj),('b',dark)]:
            pieces[side,kind]=owner
            interior_stair(game,kind,dims,owner,side)
            optical_details(game,kind,dims,owner,side)
            clock_key(game,kind,dims,owner,side)
            balance_wheel(game,kind,dims,owner,side)
            lyre_strings(game,kind,dims,owner,side)
            portal_pins(game,kind,dims,owner,side)
            organ_pipes(game,kind,dims,owner,side)
            flywheel(game,kind,dims,owner,side)
        # Calibrate the joined sculpt after bevels, cutouts, custom fittings and
        # decimation. Preserve the master's front aspect and the approved side's depth.
        bpy.context.view_layer.update()
        points=[part.matrix_world @ v.co for part in (obj,*obj.children_recursive)
                if part.type=='MESH' for v in part.data.vertices]
        spans=np.ptp(np.asarray(points),axis=0)
        factors=np.asarray(dims)/spans
        if np.any((factors<.85)|(factors>1.18)):
            raise ValueError(f'{game}/{kind}: inspect reference masks and missing geometry before calibration: {factors}')
        scale=Matrix.Diagonal(Vector((*factors,1.)))
        sole=[v.co for v in mesh.vertices if v.co.z<dims[2]*.115]
        centre=Vector(tuple((max(v[axis] for v in sole)+min(v[axis] for v in sole))/2 for axis in (0,1))
                      +(min(v.z for v in points),))
        fit=scale @ Matrix.Translation(-centre)
        mesh.transform(fit)
        for owner in (obj,dark):
            for part in owner.children:
                # The detail geometry is unique to each finish, the body mesh is shared.
                part.data.transform(part.matrix_local.inverted() @ fit @ part.matrix_local)
        print('FINISHED',game,kind,len(mesh.vertices),len(mesh.polygons),flush=True)
    bpy.context.view_layer.update()
    return pieces
