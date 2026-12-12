"""Original miniatures. Run blender -b --factory-startup --python props.py."""
import bpy, math, mathutils
from math import sin, cos, pi, sqrt
from pathlib import Path
out=Path(__file__).resolve().parent.parent/'src'
materials={}
def pigment(name,hex,metal=0.,rough=.52):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    v=m.node_tree.nodes.get('Principled BSDF').inputs
    v['Metallic'].default_value=metal
    v['Roughness'].default_value=rough
    v['Base Color'].default_value=tuple((int(hex[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1.,)
    materials[name]=m
pigment('gold','dba058',.78,.26)
pigment('lemon','ffd787',.6,.19)
pigment('bronze','744118',.65,.36)
pigment('walnut','52281d',.12,.29)
pigment('ruby','8f162d',.04,.8)
pigment('silk','d83e3f',0,.6)
pigment('cream','ffe1a3',.08,.32)
pigment('ebony','20182a',.19,.25)
pigment('iron','3c4855',.68,.22)
pigment('silver','b1bfcb',.87,.2)
pigment('slate','1d3943',.1,.37)
pigment('teal','046562',.2,.3)
pigment('hide','b85924',.03,.63)
pigment('wine','461832',.14,.28)
def start():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
def shape(m,location,bevel=0,smooth=True):
    o=bpy.context.object
    o.name=m
    o.location=location
    o.data.materials.append(materials[m])
    if bevel:
        v=o.modifiers.new(name='roundover',type='BEVEL')
        v.width=bevel
        v.segments=3 if bevel>.03 else 2
        v.harden_normals=True
        v=o.modifiers.new(name='weights',type='WEIGHTED_NORMAL')
        v.keep_sharp=True
    if smooth:
        for poly in o.data.polygons:poly.use_smooth=True
    return o
def cube(m,x,y,z,w,d,h,b=.02):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o=bpy.context.object
    o.data.transform(mathutils.Matrix.Diagonal((w,d,h,1)))
    return shape(m,(x,y,z),b,False)
def ell(m,x,y,z,a,b,c,n=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n,ring_count=max(5,n//2),radius=1)
    o=bpy.context.object
    o.data.transform(mathutils.Matrix.Diagonal((a,b,c,1)))
    return shape(m,(x,y,z))
def pattern(m,vs,fs):
    me=bpy.data.meshes.new(m);me.from_pydata(vs,[],fs);me.update()
    o=bpy.data.objects.new(m,me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(materials[m])
    for f in me.polygons:f.use_smooth=True
    return o
def turn(m,x,y,z,profile,n=28,reed=0):
    vs=[];fs=[]
    for j,(r,h) in enumerate(profile):
        for i in range(n):
            t=2*pi*i/n
            rr=r*(1+reed*cos(t*12))
            vs.append((x+cos(t)*rr,y+sin(t)*rr,z+h))
            k=j*n+i;q=j*n+(i+1)%n
            if j:fs.append((k-n,q-n,q,k))
    return pattern(m,vs,fs)
def rail(m,points,r):
    cr=bpy.data.curves.new('carved','CURVE');cr.dimensions='3D';cr.bevel_depth=r;cr.bevel_resolution=1;cr.resolution_u=5
    s=cr.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
    for p,v in zip(s.bezier_points,points):
        p.co=v;p.handle_left_type=p.handle_right_type='AUTO'
    ob=bpy.data.objects.new('fillet',cr);bpy.context.collection.objects.link(ob)
    ob.data.materials.append(materials[m])
    return ob
def screw(x,y,z,m='lemon',size=.024):ell(m,x,y,z,size,.55*size,size,8)
def save(id,name):
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    o=bpy.context.object
    o.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.context.scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.ops.export_scene.gltf(filepath=str(out/id/(name+'.glb')),export_format='GLB',export_yup=True,export_texcoords=False,export_animations=False,export_cameras=False,export_lights=False)
    print(id,name,len(o.data.vertices),len(o.data.polygons),flush=True)

start()
cube('walnut',0,0,1.04,2.1,1.64,.24,.082)
cube('gold',0,0,1.09,2.13,1.67,.055,.022)
cube('ruby',0,-.055,1.25,2.07,1.57,.29,.135)
cube('walnut',0,.693,2.62,2.02,.18,2.98,.08)
cube('gold',0,.579,2.66,1.91,.068,2.69,.035)
cube('ruby',0,.5,2.65,1.81,.11,2.61,.045)
vs=[];fs=[]
for j in range(75):
    for i in range(49):
        x=(i/48-.5)*1.76
        z=1.38+j/74*2.50
        u=x/.44+(z-1.6)/.49
        v=x/.44-(z-1.6)/.49
        y=.438-.09*abs(sin(pi*u)*sin(pi*v))**.45
        vs.append((x,y,z))
        k=len(vs)-1
        if i*j:fs.append((k-50,k-49,k,k-1))
pattern('ruby',vs,fs)
for j in range(10):
    for i in range(4-j%2):
        screw((i-1.5+j%2*.5)*.44,.414,1.6+j*.245,'gold',.03)
for side in [-1,1]:
    x=side*1.01
    for y in [-.63,.65]:
        turn('walnut',x,y,0,[(.01,0),(.09,.02),(.12,.08),(.07,.17),(.075,.52),(.132,.67),(.079,.78),(.135,.9),(.14,1.05)],16)
        for z in [.12,.66,.85]:
            turn('gold',x,y,z,[(.01,0),(.135,0),(.136,.04),(.01,.04)],16)
    turn('walnut',x,.64,1.14,[(.138,0),(.12,1.2),(.087,2.55),(.15,2.69),(.1,2.89),(.06,3.05)],28)
    turn('gold',x,.64,4.14,[(.13,0),(.16,.05),(.06,.13),(.15,.26),(.01,.51)],20)
    turn('gold',x,-.62,1.17,[(.08,0),(.12,.08),(.07,.2),(.09,.41),(.135,.54),(.01,.56)],14)
    cube('walnut',x,-.014,1.81,.28,1.63,.19,.085)
    cube('ruby',x,.085,1.932,.26,1.37,.158,.075)
    ell('gold',x,-.825,1.825,.135,.06,.113)
    for z in [1.32,1.98,3.72,4.04]:
        turn('lemon',x,.64,z,[(.1,0),(.156,.02),(.156,.064),(.08,.069)],18)
    for r,m,y in [(.144,'walnut',.65),(.039,'gold',.493)]:
        rail(m,[(x,.61,3.61),(.89*side,y,4.09),(.32*side,y,4.32),(0,y,4.65)],r)
    for i in range(4):
        t=i*.135
        rail('gold',[(0,.4,4.10),(side*(.14+t),.4,4.20),(side*(.17+t),.41,4.37-t*.48)],.022)
ell('gold',0,.49,4.41,.2,.08,.238)
ell('teal',0,.407,4.41,.125,.061,.16)
for j in range(15):screw((j-7)*.129,-.801,1.22)
save('hungry-house','throne')

start()
cube('slate',0,0,.78,2.24,.86,1.55,.14)
cube('hide',0,-.29,.78,2.25,.354,1.53,.125)
cube('bronze',0,-.103,.78,2.256,.055,1.554,.027)
for side in [-1,1]:
    x=.687*side
    cube('walnut',x,0,.78,.173,.98,1.578,.046)
    for i in [-1,1]:cube('bronze',x+i*.072,-.495,.775,.014,.021,1.44,.005)
    for j in range(13):screw(x-.048,-.496,.1+j*.112,'cream',.011)
    cube('gold',x,-.504,.86,.216,.072,.228,.027)
    cube('walnut',x,-.543,.86,.135,.03,.143,.015)
    cube('lemon',x,-.56,.86,.04,.039,.096,.009)
    for z in [.134,1.43]:
        cube('gold',side*.997,-.01,z,.282,.945,.26,.081)
        screw(side*.978,-.482,z,'bronze',.039)
    cube('lemon',.39*side,-.11,1.558,.25,.24,.068,.025)
    cube('gold',side*.4,-.115,1.65,.083,.086,.19,.031)
    cube('bronze',side*.42,-.49,1.33,.183,.105,.254,.039)
    cube('lemon',side*.42,-.54,1.29,.114,.044,.123,.02)
cube('walnut',0,-.115,1.77,.91,.168,.135,.068)
cube('cream',0,-.478,.82,.83,.03,.55,.013)
cube('teal',0,-.5,.82,.77,.03,.49,.013)
ell('cream',0,-.53,.82,.19,.04,.19)
rail('gold',[(-.34,-.53,.72),(-.21,-.57,.75),(.16,-.58,.857),(.37,-.53,.97)],.03)
for i in [-1,1]:screw(i*.273,-.53,.925,'lemon')
save('carry-on','suitcase')

start()
turn('gold',0,0,0,[(0,0),(.61,0),(.62,.097),(.584,.15),(.56,.18),(.575,.22),(.44,.26),(.25,.45),(.2,.48),(.18,.68),(.242,.736),(.195,.81),(0,.81)],48)
turn('ebony',0,0,.745,[(.217,0),(.258,.051),(.24,.18),(.225,.26),(.29,.64),(.49,1.06),(.53,1.28),(.523,1.42),(.47,1.56),(.31,1.676),(.18,1.72),(0,1.72)],60,.02)
for z,r in [(.12,.617),(.325,.386),(.54,.21),(.817,.272),(1.05,.252),(1.89,.529),(2.21,.519),(2.432,.291)]:
    turn('lemon',0,0,z,[(r-.06,0),(r,.015),(r+.008,.03),(r,.044),(r-.06,.06)],48)
for j in range(18):
    a=j*pi/9
    ell('gold',.53*sin(a),.53*cos(a),2.07,.037,.036,.08,10)
ell('ruby',0,0,2.503,.201,.201,.112,20)
save('fine-print','seal')

start()
turn('ebony',0,0,0,[(0,0),(.42,0),(.44,.06),(.4,.108),(.24,.161),(.115,.187)],36)
turn('silver',0,0,.103,[(.33,0),(.345,.023),(.13,.062),(.072,.24),(.068,.84),(.117,.91),(.01,.911)],22)
rail('gold',[(-.499,0,1.69),(-.507,0,1.01),(-.36,0,.86),(0,0,.78),(.36,0,.86),(.507,0,1.01),(.499,0,1.69)],.057)
cube('iron',0,0,1.59,.817,.521,1.159,.216)
cube('ebony',0,-.117,1.64,.728,.37,.998,.184)
for i in range(10):
    z=1.237+i*.087
    cube('silver',0,-.231,z,.768-abs(4-i)**2*.006,.19,.041,.016)
cube('gold',0,-.31,1.64,.085,.057,.96,.027)
for i in [-1,1]:
    ell('gold',i*.51,0,1.53,.087,.132,.132)
cube('gold',0,-.347,1.53,.28,.044,.193,.022)
cube('ruby',0,-.375,1.53,.18,.034,.095,.013)
save('on-air','ribbon')

