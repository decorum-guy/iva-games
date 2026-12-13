"""Original Riviera maquettes. blender -b -P games/valet/art.py -- court|fleet|poster"""
import bpy as b, sys, os, math, random
from math import sin,cos,pi,radians as rad
from mathutils import Vector
from pathlib import Path
base=Path(__file__).parent
kind=sys.argv[-1]
if kind not in ('court','fleet','poster'):
    raise ValueError('Choose -- court, -- fleet or -- poster')
random.seed(173)
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene
S.render.engine='CYCLES'
S.cycles.samples=10
S.cycles.max_bounces=4
S.cycles.use_denoising=True
S.render.film_transparent=True
S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG'
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
S.world=b.data.worlds.new('Mediterranean')
S.world.color=(.55,.72,.95)
def rgb(code):
    return [((int(code[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4]]+[1.]
def mat(code,metal=0,rough=.34,coat=0):
    m=b.data.materials.new(code);m.use_nodes=True
    v=m.node_tree.nodes.get('Principled BSDF').inputs
    for key,val in [('Base Color',rgb(code)),('Metallic',metal),('Roughness',rough),('Coat Weight',coat)]:
        v[key].default_value=val
    return m
gold=mat('f6ae45',.72,.23); brass=mat('a26630',.65)
ivory=mat('fff1cc'); ruby=mat('c7282a',.1,.24,.5)
night=mat('092831'); jade=mat('11605e'); black=mat('181421',0,.6)
chrome=mat('d6eeff',.91,.15);leather=mat('8d3825');pool=mat('3bb5c3',.52,.16,.6)
lemon=mat('ffbb28'); bloom=mat('ff5576')
leaf=[mat(c) for c in ['0d6341','37933b','77af44','145346']]
def finish(m,rot=(0,0,0),bevel=0,smooth=False):
    a=b.context.object
    a.rotation_euler=rot
    if m:a.data.materials.append(m)
    if bevel:
        b.ops.object.transform_apply(location=False,rotation=False,scale=True)
        mod=a.modifiers.new('Coachwork','BEVEL');mod.width=bevel;mod.segments=5
        a.modifiers.new('Highlight','WEIGHTED_NORMAL')
    if smooth:
        for p in a.data.polygons:p.use_smooth=True
    return a
def box(pos,size,m,r=0,rot=(0,0,0)):
    b.ops.mesh.primitive_cube_add(size=1,location=pos)
    b.context.object.dimensions=size
    return finish(m,rot,r)
def oval(pos,size,m,rot=(0,0,0)):
    b.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=14,location=pos)
    b.context.object.scale=size
    return finish(m,rot,0,True)
def rod(pos,r,h,m,rot=(0,0,0)):
    b.ops.mesh.primitive_cylinder_add(vertices=36,radius=r,depth=h,location=pos)
    return finish(m,rot,min(h/5,r/5))
def ring(pos,r,d,m,rot=(0,0,0)):
    b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=d,location=pos)
    return finish(m,rot,0,True)
def path(pts,w,m):
    c=b.data.curves.new('Fillet','CURVE');c.dimensions='3D';c.bevel_depth=w;c.bevel_resolution=2
    l=c.splines.new('POLY');l.points.add(len(pts)-1)
    for p,q in zip(l.points,pts):p.co=(*q,1)
    c.materials.append(m);a=b.data.objects.new('Inlay',c);S.collection.objects.link(a)
def light(pos,power,size,color):
    b.ops.object.light_add(type='AREA',location=pos)
    l=b.context.object;l.data.shape='DISK';l.data.size=size;l.data.energy=power;l.data.color=color
    l.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
light((-350,-250,530),5500000,420,(1,.82,.59))
light((240,520,380),4000000,230,(.63,.88,1))
b.ops.object.light_add(type='SUN',rotation=(.45,-.58,-.5))
b.context.object.data.energy=2.3;b.context.object.data.angle=.11
tilt=math.acos(.925)
def camera(width,x,y,angle=tilt,focus=(0,0,0)):
    b.ops.object.camera_add(location=Vector(focus)+Vector((0,-1600*sin(angle),1600*cos(angle))),rotation=(angle,0,0))
    c=S.camera=b.context.object
    c.data.type='ORTHO';c.data.ortho_scale=width;c.data.clip_end=4000
    S.render.resolution_x=x;S.render.resolution_y=y
def court():
    floor=mat('197273',.14,.28,.45)
    nt=floor.node_tree;v=nt.nodes.get('Principled BSDF')
    tex=nt.nodes.new('ShaderNodeTexVoronoi');tex.inputs['Scale'].default_value=330
    pal=nt.nodes.new('ShaderNodeValToRGB');cr=pal.color_ramp
    cr.elements[0].color=rgb('96bfad');cr.elements[1].color=rgb('195c62')
    for pos,c in [(.10,'448786'),(.17,'317a78'),(.35,'276e70'),(.68,'23686b')]:cr.elements.new(pos).color=rgb(c)
    nt.links.new(tex.outputs[0],pal.inputs[0]);nt.links.new(pal.outputs[0],v.inputs['Base Color'])
    box((0,0,-6),(1200,900,12),floor)
    for s in [-1,1]:
        for i in range(-9,10):path([(i*96+s*y,y,.05) for y in [-330,330]],.32,jade)
    for radius in (118,121,242):
        ring((0,0,0),radius,.65,brass if radius<130 else jade)
    for a in range(0,360,15):
        u=rad(a)
        path([(d*cos(u+x),d*sin(u+x),.25) for d,x in [(79,-.08),(110,0),(79,.08)]],.55,brass)
    for w,h,m,d in [(431,281,gold,.9),(424,274,brass,.55),(395,245,jade,1)]:
        path([(w-32,h,0),(w,h-32,0),(w,32-h,0),(w-32,-h,0),(32-w,-h,0),(-w,32-h,0),(-w,h-32,0),(32-w,h,0),(w-32,h,0)],d,m)
    for s in [-1,1]:
        for size,z,m in [(31,1,night),(27,5,brass),(24,7,gold),(18,9,leather),(12,11,gold)]:
            box((0,s*316,z),(950,size,5),m,2)
            box((s*466,0,z),(size,620,5),m,2)
        for x in range(-400,401,100):
            box((x,s*316,14),(7,28,5),gold,1)
        for y in range(-250,251,100):
            box((s*466,y,14),(28,7,5),gold,1)
        for x in [-199,199]:
            box((x,s*355,16),(276,59,23),ivory,9)
            box((x,s*354,28),(266,51,13),leaf[0],6)
            # Flower rosettes, linked geometry across both parterres.
            for j in range(39):
                plant(x+random.uniform(-122,122),s*355+random.uniform(-14,14),36)
        for y in [-200,200]:
            for j in range(25):plant(s*500+random.uniform(-10,10),y+random.uniform(-120,120),19)
        for y in [-295,295]:
            x=494*s
            rod((x,y,18),32,35,ivory);ring((x,y,36),30,3,gold)
            for i in range(12):
                a=i*2.4
                oval((x+18*cos(a),y+18*sin(a),47+i),(36,7,4),leaf[i%4],(0,.15,a))
            for j in range(5):plant(x+random.uniform(-12,12),y+random.uniform(-14,14),62)
        for y in range(-5,6):
            box((s*512,y*17,22),(55,17,14),ruby if y%2 else ivory,3,(0,-s*.2,0))
        for x in [-64,64]:
            rod((x,s*348,15),13,27,night);rod((x,s*348,30),12,5,gold)
            oval((x,s*348,38),(11,11,11),ivory)
        box((0,s*357,.5),(109,54,1),ruby)
        for x in [-49,49]:box((x,s*357,1),(2,54,1),gold)
    camera(1000,2200,1452)
templates=[]
def plant(x,y,z):
    if len(templates)<3:
        tmpl=[]
        for j in range(5):
            a=j*1.257
            tmpl.append(oval((5*cos(a),5*sin(a),0),(6,4,3),[ruby,bloom,ivory][len(templates)],(0,-.3,a)))
        tmpl.append(oval((0,0,2),(4,4,3),lemon))
        templates.append([(p,p.location.copy()) for p in tmpl])
    for src,offset in random.choice(templates):
        p=src.copy();S.collection.objects.link(p);p.location=Vector((x,y,z))+offset
def save():
    for t in templates:
        for p,_ in t:b.data.objects.remove(p,do_unlink=True)
    b.context.preferences.filepaths.save_version=0
    # Keep the original maquettes reproducible without overwriting the new Riviera assets.
    S.render.filepath='//'+kind+'-maquette.png'
    b.ops.wm.save_as_mainfile(filepath=str(base/(kind+'-maquette.blend')),compress=True)
    b.ops.render.render(write_still=True)
if kind=='court':
    court();save()
else:
    exec((base/'coach.py').read_text(encoding='utf8'))
