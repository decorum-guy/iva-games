"""Blender 4.3+, three ivory game pieces in one orthographic pass.
blender -b --factory-startup --python-exit-code 1 -P games/blind-fairway/shoal.py
cwebp -m 5 -q 93 .qa/arts/shoal.png -o games/blind-fairway/src/shoal.webp
"""
import bpy as b
from mathutils import Vector
from math import sin,cos,tau,pi,sqrt,acos
import random
from pathlib import Path
rng=random.Random(67)
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene;S.render.engine='CYCLES';S.cycles.samples=22
S.cycles.max_bounces=4;S.cycles.use_denoising=True
S.render.resolution_x=2304;S.render.resolution_y=768;S.render.resolution_percentage=100
S.render.film_transparent=True
S.view_settings.view_transform='Khronos PBR Neutral'
S.world=b.data.worlds.new('After twilight')
S.world.color=(.087,.24,.31)
c=.48;d=sqrt(1-c*c)
b.ops.object.camera_add(location=(0,-36*d,36*c),rotation=(acos(c),0,0))
cam=S.camera=b.context.object
cam.data.type='ORTHO';cam.data.ortho_scale=36
def light(pos,rgb,en,size):
    b.ops.object.light_add(type='AREA',location=pos)
    q=b.context.object;q.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    q.data.energy=en;q.data.color=rgb;q.data.size=size
light((0,-15,21),(1,.81,.56),7200,10)
light((-13,4,11),(.14,.72,1),5300,7)
light((14,6,9),(.27,.88,1),5400,8)
def paint(name,color,m=0,glow=0):
    a=b.data.materials.new(name);a.use_nodes=True
    v=a.node_tree.nodes.get('Principled BSDF').inputs
    rgb=tuple((int(color[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
    v['Base Color'].default_value=rgb;v['Metallic'].default_value=m
    v['Roughness'].default_value=.31
    v['Emission Color'].default_value=rgb;v['Emission Strength'].default_value=glow
    return a
gold=paint('Clockwork','e49832',.68)
stone=paint('Basalt','223e52')
sea=paint('Porcelain sea','126c75',.13)
foam=paint('Sea spray','93e6cb',.12,.18)
ivory=paint('Ivory','ffdf9a')
red=paint('Red lead','b5331c',.19)
ink=paint('Squid ink','101329')
amber=paint('Flame','ff9326',0,4)
pearl=paint('Pearl','ffe76c',0,3)
plum=paint('Octopus','a33645',.18)
rose=paint('Suction cups','ff9461')
eye=paint('Eye','fcb622',.21,.45)
def piece(material,pos,rotate=(0,0,0)):
    q=b.context.object;q.data.materials.append(material)
    q.location=(pos[0]+ox,pos[1],pos[2]-shelf)
    q.rotation_euler=rotate
    return q
def orb(m,x,y,z,r,h=None,d=None,rot=(0,0,0)):
    b.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10)
    q=piece(m,(x,y,z),rot);q.scale=(r,h or r,d or r)
    for t in q.data.polygons:t.use_smooth=True
def drum(m,x,y,z,r,h,r2=None):
    b.ops.mesh.primitive_cone_add(vertices=32,radius1=r,radius2=r if r2 is None else r2,depth=h)
    q=piece(m,(x,y,z))
    a=q.modifiers.new('Turned lip','BEVEL');a.segments=2;a.width=min(.052,h*.22)
def cord(m,points,width):
    shape=b.data.curves.new('Cord','CURVE');shape.dimensions='3D';shape.bevel_depth=width;shape.bevel_resolution=2
    spline=shape.splines.new('POLY');spline.points.add(len(points)-1)
    for p,(x,y,z) in zip(spline.points,points):p.co=(x+ox,y,z-shelf,1)
    a=b.data.objects.new('Line',shape);S.collection.objects.link(a);a.data.materials.append(m)
def base(r):
    drum(stone,0,0,-.52,r,.72,r+.09)
    drum(gold,0,0,-.32,r+.14,.105)
    drum(sea,0,0,-.114,r+.2,.24)
    for j in range(28):
        t=tau*j/28;w=.16+.18*rng.random()
        orb(sea,r*cos(t),r*sin(t),0,w,r*.162,w*.87,(0,.24,t))
        orb(foam,(r-.04)*cos(t),(r-.04)*sin(t),.21,w*.61,r*.12,w*.48,(0,-.55,t))
ox=-12;shelf=3.15
base(3.35)
for j in range(17):
    t=j*tau/17
    b.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
    q=piece(stone,(2.25*cos(t),2.25*sin(t),.41),(t,.52,t))
    q.scale=(.73,.8,rng.uniform(.61,1.15))
drum(stone,0,0,.7,2.38,1.6,1.52)
for j in range(5):drum(ivory if j%2==0 else red,0,0,1.9+j*.88,1.53-.145*j,.907,1.385-.145*j)
for j in range(3):
    y=-1.52+.29*j
    orb(stone,0,y,1.9+j*1.76,.41,.13,.61)
    orb(amber,0,y-.06,1.89+j*1.76,.266,.104,.43)
for z,r,m in [(1.37,1.75,gold),(5.89,1.23,stone),(6.1,1.57,gold),(6.34,1.45,stone)]:drum(m,0,0,z,r,.23)
drum(amber,0,0,7.14,.86,1.46)
orb(pearl,0,-.81,7.1,.58,.35,.64)
for j in range(8):
    a=tau*(j+.5)/8
    drum(gold,cos(a),sin(a),7.18,.063,1.63)
drum(gold,0,0,7.91,1.47,.178)
drum(red,0,0,8.52,1.39,1.13,.14);orb(gold,0,0,9.12,.246)
for j in range(6):
    a=-1.31-.28*j;r=1.94
    drum(gold,cos(a)*r,sin(a)*r,1.2,.11,.81);orb(amber,cos(a)*r,sin(a)*r,1.69,.13)
ox=0;shelf=2.1
base(4.12)
orb(plum,0,.51,3.55,2.32,2.17,2.66)
for j in range(8):
    a=j*tau/8+.15
    for i in range(21):
        u=i/20;t=a+.27*sin(u*4.92)
        z=2.22-1.6*sin(pi*u)+(.9+sin(j*3.1))*u*u
        r=1.34+2.99*u+.46*sin(pi*u)
        x,y=r*cos(t),r*sin(t)
        orb(plum,x,y,z,.77-u*.57)
        if i%2==0:orb(rose,x+.21,y-.64+.45*u,z,.17-.064*u)
for j in [-1,1]:
    orb(ink,j*1.14,-1.47,3.41,1.025,.66,1.075)
    orb(eye,j*1.14,-1.8,3.39,.773,.54,.832)
    orb(ink,j*1.04,-2.25,3.4,.28,.21,.6)
    orb(ivory,j*1.04-.14,-2.42,3.73,.143)
    orb(plum,j*1.13,-1.95,4.22,1.32,.37,.31,(0,-j*.42,0))
drum(stone,0,.51,5.89,1.83,.21)
drum(ink,0,.53,6.32,1.28,.72,1.71)
drum(gold,0,.53,6.63,1.73,.15)
orb(stone,0,.53,6.72,1.73,1.73,.36)
orb(ink,0,-.8,6.08,1.49,.89,.12)
orb(gold,0,-.99,6.28,.35,.25,.35)
ox=12;shelf=2.65
orb(stone,0,0,.54,4.39,1.71,1.19)
orb(red,0,0,1,4.83,1.85,.99)
orb(gold,0,0,1.25,4.92,1.91,.54)
orb(stone,0,0,1.53,4.93,1.92,.51)
for i in [-2,-1,0,1,2]:orb(amber,i*1.17,-1.77+i*i*.066,1.41,.2)
for x,z,n in [(-1.5,6.4,1.4),(1.39,7.32,1.47)]:
    drum(gold,x,0,z*.5,.098,z)
    for y in (0,1):
        a=z-.6-y*1.95
        cord(gold,[(x-n-.22,0,a),(x+n+.22,0,a)],.101)
        def silk(i,j):
            u=i/24;v=j/12
            return (x+ox+(2*u-1)*n*(1-.18*v)+.14*sin(v*pi),
                    -.23-.59*sin(pi*v)*sin(.28+u*2.58)+.054*sin(5*u*pi)*v,
                    a-shelf-1.82*v+.14*sin(pi*u)*v)
        surface=b.data.meshes.new('Silk')
        surface.from_pydata([silk(i,j) for i in range(25) for j in range(13)],[],
            [(p,p+1,p+14,p+13) for i in range(24) for j in range(12) for p in (13*i+j,)])
        surface.materials.append(ivory);surface.materials.append(red)
        for face in surface.polygons:
            face.material_index=int((face.index//48)%2==1 and x>0)
            face.use_smooth=True
        S.collection.objects.link(b.data.objects.new('Canvas',surface))
    cord(red,[(x,0,z),(x-1,.21,z+.28),(x-1.63,.32,z+.03)],.22)
    cord(ivory,[(x,0,z),(-4.3 if x<0 else 4.3,0,1.58)],.052)
S.render.filepath=str(Path(__file__).resolve().parents[2]/'.qa'/'arts'/'shoal.png')
b.ops.render.render(write_still=True)
