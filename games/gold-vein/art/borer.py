"""Blender 4.3, background. Coordinates in metres, origin on spindle axis."""
import bpy, math, os
from math import sin,cos,pi
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(key,color,metal,rough):
    m=bpy.data.materials.new(key)
    m.use_nodes=True
    b=m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*color,1)
    b.inputs['Metallic'].default_value=metal
    b.inputs['Roughness'].default_value=rough
    return m
yellow=material('Ochre',(.96,.35,.024),.34,.32)
steel=material('Milled',(.32,.33,.32),.93,.31)
rim=material('Piston',(.68,.66,.57),.88,.18)
black=material('Treads',(.032,.036,.042),.38,.67)
gun=material('Gunmetal',(.09,.109,.115),.78,.41)
glass=material('Glazing',(.025,.098,.136),.51,.115)
fire=material('Tail',(1,.03,.004),.2,.34)
bulb=material('Lamp',(1,.93,.8),.05,.08)
def finish(mat,bev=0):
    ob=bpy.context.object
    ob.data.materials.append(mat)
    if bev:
        b=ob.modifiers.new('Radius','BEVEL')
        b.width=bev
        b.segments=2
        b.harden_normals=True
        ob.modifiers.new('Smooth','WEIGHTED_NORMAL')
    return ob
def block(x,y,z,w,d,h,mat,bev=.016,r=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    ob=bpy.context.object
    ob.scale=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.rotation_euler[1]=r
    return finish(mat,bev)
def pin(x,y,z,r,d,mat,axis='x',taper=None,n=20,bev=.009):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=taper if taper is not None else r,depth=d,location=(x,y,z),rotation={'x':(0,pi/2,0),'y':(pi/2,0,0),'z':(0,0,0)}[axis])
    return finish(mat,bev)
def hose(pts,r,mat):
    for p,q in zip(pts,pts[1:]):
        a,b=Vector(p),Vector(q)
        ob=pin(*((a+b)*.5),r,(b-a).length+.02,mat,'z',n=10,bev=0)
        ob.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
def merge(name):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    ob=bpy.context.object
    bpy.context.scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    ob.name=name
    ob.hide_set(True)
    return ob

block(-.49,0,-.17,2.96,1.28,.97,gun,.13)
block(-1.3,0,.24,1.36,1.33,.79,yellow,.13)
block(-.35,0,-.13,2.24,1.43,.39,yellow,.05)
block(.01,0,.37,1.16,1.14,.91,black,.102)
block(.025,0,.437,1.16,1.185,.68,glass,.066)
block(-.05,0,.85,1.4,1.4,.15,yellow,.043)
block(-.14,0,.96,.53,.97,.087,gun)
block(-1.27,0,.66,1,.95,.1,gun,.035)
for j in range(10):
    block(-1.7+j*.095,0,.726,.04,.89,.032,steel,.004)
for s in [-1,1]:
    def B(x,y,z,w,d,h,*a):return block(x,s*y,z,w,d,h,*a)
    B(-.57,.685,-.3,3.04,.5,.135,yellow,.03)
    B(-.56,.74,-.695,2.88,.367,.64,black,.15)
    for k in range(6):
        x=-1.69+k*.452
        for rad,y,ma in [(.218,.93,steel),(.166,.952,gun),(.106,.975,yellow),(.046,1.008,rim)]:
            pin(x,s*y,-.68,rad,.041,ma,'y',n=14,bev=.006)
    for k in range(18):
        x=-1.83+k*.15
        B(x,.74,-1.013,.111,.46,.085,gun,.01)
    B(-1.28,.677,.22,1.05,.037,.52,black)
    for k in range(9):B(-1.69+k*.103,.715,.21,.045,.073,.45,steel,.004,-.18)
    B(-1.9,.682,.14,.12,.08,.51,fire)
    for x in (-.533,.09,.553):B(x,.61,.41,.054,.08,.752,yellow,.012)
    B(.61,.355,.41,.052,.045,.71,steel)
    B(.14,.66,.01,.17,.078,.044,steel)
    B(.80,.508,.1,.4,.195,.64,gun,.047)
    B(.65,.45,.812,.21,.36,.19,black,.045)
    B(.764,.45,.812,.043,.295,.13,bulb,.017)
    for k in range(7):
        B(-.56+k*.165,.736,-.117,.072,.036,.24,black,.002,-.47)
    for z in [-.19,.25]:
        pin(.95,s*.483,z,.094,.72,steel)
        pin(1.34,s*.483,z,.057,.21,rim)
    hose([(-1.86,s*.75,-.22),(-1.86,s*.77,.66),(-1.70,s*.77,.826),(-1.03,s*.77,.826),(-.83,s*.77,.65),(-.83,s*.75,-.22)],.031,rim)
    hose([(-.45,s*.748,-.05),(-.34,s*.79,.09),(.15,s*.79,.11),(.56,s*.79,.28),(.97,s*.68,.26)],.042,black)
    pin(-.751,s*.423,.811,.10,.53,gun,'z')
    pin(-.751,s*.423,1.084,.119,.052,rim,'z')
    pin(-.751,s*.423,1.113,.081,.012,black,'z')
for x,r,w,m in [(.9,.48,.7,gun),(1.17,.54,.16,yellow),(1.36,.32,.27,rim),(1.42,.39,.09,black)]:
    pin(x,0,0,r,w,m)
body=merge('Mole')
pin(1.92,0,0,.704,.96,gun,taper=.058,n=28)
for j in range(6):
    x=1.55+j*.147
    radius=.70-j*.103
    pin(x,0,0,radius,.126,steel,taper=radius-.058,n=24)
    for i in range(11-j):
        a=i*2*pi/(11-j)+j*.34
        ob=block(x+.033,radius*cos(a),radius*sin(a),.128,.128,.116,rim if j%2==0 else gun,.012,-.29)
        ob.rotation_euler[0]=a
pin(2.4,0,0,.133,.28,rim,taper=.014,n=10)
head=merge('Cutter')
body.hide_set(False);head.hide_set(False)
bpy.ops.export_scene.gltf(filepath=os.path.join(os.path.dirname(__file__),'mole.glb'),export_format='GLB',export_yup=True,export_animations=False)

