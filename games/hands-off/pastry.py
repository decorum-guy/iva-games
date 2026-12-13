"""Bake the playable dessert. Blender --background --factory-startup --python-exit-code 1 --python games/hands-off/pastry.py
Export with cwebp -q 94 -m 5 .qa/arts/fraisier.png -o games/hands-off/fraisier.webp
The orthographic cake surface is z=0. One game unit is three pixels on the bake."""
import bpy as b
from math import sin,cos,tau,pi,sqrt,acos
from mathutils import Vector
from pathlib import Path
import random
rng=random.Random(408)
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene
S.render.engine='CYCLES'
S.cycles.samples=21
S.cycles.max_bounces=4
S.cycles.use_denoising=True
S.render.film_transparent=True
S.render.resolution_x=S.render.resolution_y=2040
S.render.resolution_percentage=100
S.view_settings.view_transform='Khronos PBR Neutral'
S.world=b.data.worlds.new('Morning')
S.world.color=(.4,.33,.51)
C=.7
D=sqrt(1-C*C)
b.ops.object.camera_add(location=(0,-32/C-1100*D,1100*C),rotation=(acos(C),0,0))
cam=S.camera=b.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=680
cam.data.clip_end=2450
def area(p,en,sz,col):
    b.ops.object.light_add(type='AREA',location=p)
    a=b.context.object
    a.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler()
    a.data.energy=en
    a.data.size=sz
    a.data.color=col
area((-390,-265,630),3650000,405,(1,.86,.71))
area((315,440,280),3100000,290,(1,.84,.69))
area((530,-420,340),1220000,415,(.68,.78,1))
def mat(name,c,rough=.37,metal=0,grain=0):
    m=b.data.materials.new(name);m.use_nodes=True
    nodes=m.node_tree.nodes
    p=nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if grain:
        link=m.node_tree.links.new
        a=nodes.new('ShaderNodeTexCoord');t=nodes.new('ShaderNodeTexNoise');d=nodes.new('ShaderNodeBump')
        t.inputs['Scale'].default_value=grain
        d.inputs['Strength'].default_value=.44
        d.inputs['Distance'].default_value=.68
        link(a.outputs['Object'],t.inputs['Vector']);link(t.outputs['Fac'],d.inputs['Height'])
        link(d.outputs['Normal'],p.inputs['Normal'])
    return m
milk=mat('Chantilly','fff1cd',grain=.75)
cream=mat('Vanilla silk','ffdfad',grain=.44)
berry=mat('Berry jelly','d91648',.2)
scarlet=mat('Redcurrant glaze','f73339',.15)
blush=mat('Raspberry mousse','ff9c98',grain=.8)
cake=mat('Honey sponge','d87532',grain=1.28)
honey=mat('Crumbs','ffc76c')
jam=mat('Coulis','a30a37',.19)
mint=mat('Mint','149d68')
leaf=mat('Tender leaves','8bcf3c')
blue=mat('Blueberries','442a65',.21)
sea=mat('Jade glaze','188c88',.18)
gold=mat('Gold leaf','ef9a33',.17,.65)
cocoa=mat('Chocolate','642939')
def mesh(name,verts,faces):
    m=b.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
    for f in m.polygons:f.use_smooth=True
    return m
def lathe(name,points,n=96,adjust=lambda a,i,r,z:(r*cos(a),r*sin(a),z)):
    return mesh(name,[adjust(i*tau/n,j,r,z) for j,(r,z) in enumerate(points) for i in range(n)],
        [(i+j*n,(i+1)%n+j*n,(i+1)%n+(j+1)*n,i+(j+1)*n) for j in range(len(points)-1) for i in range(n)])
def put(shape,c,x=0,y=0,z=0,s=(1,1,1),rot=(0,0,0)):
    a=b.data.objects.new(shape.name,shape)
    S.collection.objects.link(a)
    a.location=(x,y,z);a.scale=s;a.rotation_euler=rot
    if not shape.materials:shape.materials.append(c)
    a.material_slots[0].link='OBJECT';a.material_slots[0].material=c
    return a
sphere=lathe('Sugar',[(cos(i*pi/12),sin(i*pi/12)) for i in range(-6,7)],20)
def oval(c,x,y,z,w,h,d,a=0):
    return put(sphere,c,x,y,z,(w,h,d),(0,0,a))
def hoop(r,w,z,c,n=256):
    put(lathe('Piping',[(r+w*cos(i*tau/10),z+w*sin(i*tau/10)) for i in range(11)],n),c)
def layer(r,lo,hi,c,f=3):
    put(lathe(c.name,[(0,lo),(r-f,lo),(r,lo+f),(r,hi-f),(r-f,hi),(0,hi)],256),c)
# Deep scalloped porcelain platter with a raised gilt lip.
put(lathe('Cake stand',[(0,-153),(260,-153),(292,-146),(319,-113),(320,-107),(312,-105),(292,-121),(275,-128),(0,-128)],300),sea)
hoop(318,3.8,-108,gold);hoop(309,2,-109,milk);hoop(293,2,-121,gold)
for j in range(112):
    a=j*tau/112
    oval(cream,304*cos(a),304*sin(a),-116,5,2,4,a)
for j,(lo,hi,c) in enumerate([(-130,-109,cake),(-111,-96,berry),(-100,-78,milk),(-81,-60,cake),(-62,-42,blush),(-45,-28,jam),(-30,-9,blush)]):
    layer(274+2*(j%3),lo,hi,c)
for j in range(740):
    a=rng.random()*tau;h=rng.choice([-119,-70])+rng.uniform(-7,7);r=rng.uniform(.6,2.4)
    oval(rng.choice([cream,honey,cake]),274.8*cos(a),274.8*sin(a),h,r,r,r*.75)
for j in range(48):
    a=j*tau/48
    oval(scarlet,273*cos(a),273*sin(a),-94,9,13,12,a)
    oval(milk,278*cos(a+.066),278*sin(a+.066),-94,6,9,10,a)
# Downward lobes with round tips, deliberately irregular spacing.
def drip(a,i,r,z):
    t=(.5+.5*cos(31*a+.8*sin(9*a)))**2.5
    h=(23+12*cos(13*a)+6*cos(5*a))*t
    return r*cos(a),r*sin(a),z-h*max(0,1-i*.27)
put(lathe('Glaze',[(274,-27),(282,-32),(285,-22),(284,-11),(281,-5),(276,-3),(0,-3)],620,drip),berry)
layer(257,-13,0,cream,4)
for i in range(11,253,8):hoop(i,.42,-.22,cream)
hoop(255,2.1,0,honey);hoop(251,1.3,0,milk)
# A twisted star nozzle folded into peaks. The same geometry faces the afternoon sun all around the rim.
def flutes(a,i,r,z):
    t=z/37;u=r*(1+.18*cos(7*a-8*t))
    return u*cos(a)+6*t**3,u*sin(a),z
creamTop=lathe('Piped cream',[(.1,-3),(12,-2),(17,0),(18,7),(16,12),(15,15),(13,19),(11,24),(7,28),(4,31),(2,34),(.1,37)],56,flutes)
fruit=lathe('Strawberry',[(0,0),(10,0),(15,5),(16,12),(15,18),(11,26),(6,34),(3,36),(0,37)],44)
for j in range(48):
    a=j*tau/48;x=265*cos(a);y=265*sin(a)
    if j%3==0:
        put(fruit,scarlet,x,y,0,rot=(0,0,a))
        for i in range(4):
            for k in range(8):
                t=k*tau/8+.4*(i%2);r=[15.8,16,13.3,9.1][i]
                oval(honey,x+cos(t)*r,y+sin(t)*r,8+i*7,.95,.95,1.65)
        for k in range(4):
            t=a+.65*k-.98
            oval(leaf if k%2 else mint,x+cos(t)*12,y+sin(t)*12,2.5,15,4,2,t)
    else:
        put(creamTop,milk,x,y,0,rot=(0,0,a))
        if j%3==1:
            oval(blue,x,y,32,8,8,8)
            oval(cocoa,x,y,40,2.8,2.8,.7)
        else:oval(gold,x+5,y,32,4,4,4)
for j in range(174):
    a=rng.random()*tau;r=sqrt(rng.uniform(40**2,242**2))
    oval(rng.choice([honey,blush,milk,berry,mint]),r*cos(a),r*sin(a),.8,3.8,1.4,1.1,rng.random()*pi)
for j in range(20):
    a=j*tau/20;put(creamTop,cream,48*cos(a),48*sin(a),-.3,(.38,.38,.08),(0,0,a))
hoop(40,1.2,.1,honey)
out=Path(__file__).resolve().parents[2]/'.qa'/'arts'
out.mkdir(parents=True,exist_ok=True)
S.render.filepath=str(out/'fraisier.png')
b.ops.render.render(write_still=True)
