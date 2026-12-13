"""Riviera on suitcases. Run Blender headlessly with -- court or -- fleet."""
from pathlib import Path
import math, random, sys
from math import sin, cos, pi, tau, sqrt
from mathutils import Vector
import bpy as b

root=Path(__file__).resolve().parent
scene=sys.argv[sys.argv.index('--')+1]
if scene not in ('court','fleet'):
    raise ValueError('Choose -- court or -- fleet')
draft='draft' in sys.argv
rand=random.Random(28)
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene
S.render.engine='CYCLES'
S.cycles.samples=4 if draft else 16
S.cycles.use_denoising=True
S.cycles.max_bounces=4
S.render.film_transparent=True
S.render.resolution_percentage=60 if draft else 100
S.view_settings.view_transform='Khronos PBR Neutral'
S.render.image_settings.file_format='PNG'
S.world=b.data.worlds.new('Blueberry skylight')
S.world.color=(.41,.4,.82)
C=.655
D=sqrt(1-C*C)
cache={}
def make(name,verts,faces):
    m=b.data.meshes.new(name)
    m.from_pydata(verts,[],faces);m.update()
    return m
def mat(name,color,gloss=.33,metal=0,coat=.08):
    m=b.data.materials.new(name);m.use_nodes=True
    v=m.node_tree.nodes.get('Principled BSDF').inputs
    v['Base Color'].default_value=[((int(color[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4]]+[1]
    v['Roughness'].default_value=gloss;v['Metallic'].default_value=metal;v['Coat Weight'].default_value=coat
    return m
cream=mat('Vanilla','fff0c8')
white=mat('Snow','fffdfa')
gold=mat('Lemon gold','ffb42c',.23,.54,.35)
apricot=mat('Apricot','ff882b')
honey=mat('Marmalade','ffbb44')
coral=mat('Flamingo','fc3544',.26,.1,.4)
peach=mat('Peach','ff946b')
pink=mat('Rose','fc437c')
ice=mat('Turquoise','11ced2',.24,.15,.4)
lagoon=mat('Lagoon','0581a2',.24,.1,.3)
indigo=mat('Blueberry','331950')
night=mat('Midnight','221336')
berry=mat('Plum','653582')
blue=mat('Azur','196cef')
red=mat('Cherry','b31c47')
copper=mat('Caramel','ae4526',.3,.25)
glass=mat('Sky glass','1956a3',.15,.42,.6)
sugar=mat('Light glints','fff78b')
leaf=[mat('Mint','08aa83'),mat('Lime','8ada37'),mat('Palm','299853'),mat('Leaf','00cf7d')]
def obj(mesh,pos,material,scale=(1,1,1),rotation=(0,0,0),name=None):
    a=b.data.objects.new(name or material.name,mesh)
    S.collection.objects.link(a)
    a.location=pos;a.rotation_euler=rotation;a.scale=scale
    if not mesh.materials:mesh.materials.append(material)
    a.material_slots[0].link='OBJECT';a.material_slots[0].material=material
    return a
def lathe(profile,n=24,name='Lathe'):
    key=(tuple(profile),n)
    if key not in cache:
        verts=[(r*cos(tau*i/n),r*sin(tau*i/n),z) for r,z in profile for i in range(n)]
        faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(profile)-1) for i in range(n)]
        mesh=make(name,verts,faces)
        for f in mesh.polygons:f.use_smooth=True
        cache[key]=mesh
    return cache[key]
sphere=lathe([(max(.0001,cos(i*pi/16)),sin(i*pi/16)) for i in range(-8,9)],24)
def oval(p,size,m,rot=(0,0,0)):
    return obj(sphere,p,m,size,rot)
def ball(p,r,m):return oval(p,(r,r,r),m)
def rod(p,r,h,m,rot=(0,0,0)):
    return obj(lathe([(.001,-.5),(.93,-.5),(1,-.44),(1,.44),(.93,.5),(.001,.5)],36),p,m,(r,r,h),rot)
def ring(p,r,w,m,rot=(0,0,0),n=48):
    return obj(lathe([(r+w*cos(tau*i/10),w*sin(tau*i/10)) for i in range(11)],n),p,m,rotation=rot)
def box(p,d,m,r=0,rot=(0,0,0)):
    key=('box',d)
    if key not in cache:
        x,y,z=[u/2 for u in d]
        cache[key]=make('Bonbon',[(i*x,j*y,k*z) for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],
         [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    a=obj(cache[key],p,m,rotation=rot)
    if r:
        v=a.modifiers.new('Candy corners','BEVEL');v.width=r;v.segments=5
        a.modifiers.new('Shine','WEIGHTED_NORMAL')
    return a
def path(pts,w,m):
    c=b.data.curves.new('Ribbon','CURVE');c.dimensions='3D';c.bevel_depth=w;c.bevel_resolution=2
    l=c.splines.new('POLY');l.points.add(len(pts)-1)
    for p,q in zip(l.points,pts):p.co=(*q,1)
    return obj(c,(0,0,0),m)
def beam(a,z,w,m):
    axis=Vector(z)-Vector(a)
    return rod((Vector(z)+Vector(a))*.5,w,axis.length,m,axis.to_track_quat('Z','Y').to_euler())
def light(pos,energy,diameter,c):
    data=b.data.lights.new('Softbox','AREA')
    data.energy=energy;data.size=diameter;data.color=c
    a=b.data.objects.new('Softbox',data);S.collection.objects.link(a)
    a.location=pos;a.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
light((-530,-460,820),4800000,660,(1,.79,.61))
light((470,290,670),2600000,320,(.55,.88,1))
b.ops.object.light_add(type='SUN',rotation=(.45,-.58,-.16))
b.context.object.data.energy=2.25;b.context.object.data.angle=.13
def camera(width,x,y,focus=0):
    b.ops.object.camera_add(location=(0,focus-1800*D,1800*C),rotation=(math.acos(C),0,0))
    c=S.camera=b.context.object;c.data.type='ORTHO';c.data.ortho_scale=width;c.data.clip_end=5000
    S.render.resolution_x=x;S.render.resolution_y=y
def render():
    b.context.preferences.filepaths.save_version=0
    if draft:
        S.render.filepath=str(root.parent.parent/'.qa'/'valet'/(scene+'-draft.png'))
    else:
        S.render.filepath='//'+scene+'.png'
        b.ops.wm.save_as_mainfile(filepath=str(root/(scene+'.blend')),compress=True)
    b.ops.render.render(write_still=True)
exec((root/('terrace.py' if scene=='court' else 'toys.py')).read_text(encoding='utf8'))
render()
