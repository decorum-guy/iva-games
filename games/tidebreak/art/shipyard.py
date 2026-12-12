"""Common, local hull modelling tools. Coordinates in metres, bow along -Z."""
import bpy
import math
from math import sin, cos, pi, tau
from mathutils import Vector
from pathlib import Path
from collections import defaultdict

bpy.ops.wm.read_factory_settings(use_empty=True)
groups=defaultdict(list)
mats={}
def metal(name, rgb, rough, metallic):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.metallic=metallic
    m.roughness=rough
    mats[name]=m
for args in [
 ('rosso',(.72,.027,.009),.22,.58), ('porcelain',(.84,.84,.82),.25,.38),
 ('basalt',(.012,.017,.024),.34,.62),('ceramic',(.018,.021,.028),.18,.48),
 ('burnished',(.17,.18,.21),.32,.89), ('alloy',(.53,.56,.61),.22,.91),
 ('titanium',(.154,.122,.103),.31,.84), ('glass',(.014,.054,.084),.095,.7),
 ('seat',(.027,.03,.044),.67,.04),('black',(.002,.003,.006),.58,.22),
 ('brass',(.92,.398,.048),.3,.82), ('ice',(.14,.86,1),.16,.0),
 ('stop',(1,.01,.004),.2,.0),('amber',(1,.29,.01),.2,.0)
]:metal(*args)
def vec(p):return Vector((p[0],-p[2],p[1]))
def new(name, mat, verts, faces, smooth=False, bevel=0):
    data=bpy.data.meshes.new(name)
    data.from_pydata([vec(p) for p in verts],[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(mats[mat])
    if bevel:
        b=obj.modifiers.new('rolled edges','BEVEL')
        b.width=bevel;b.segments=3;b.use_clamp_overlap=True;b.harden_normals=True
        b.limit_method='ANGLE';b.angle_limit=.46
        w=obj.modifiers.new('weighted','WEIGHTED_NORMAL')
        w.keep_sharp=True
    if smooth:
        for poly in data.polygons:poly.use_smooth=True
    groups[mat].append(obj)
    return obj

def loft(name,mat,rows,power=.67,n=24,steps=4,bevel=0):
    # z, x, height, half-width, half-height, optional shear
    def interp(i,t):
        out=[]
        for a,b,c,d in zip(rows[max(0,i-1)],rows[i],rows[i+1],rows[min(i+2,len(rows)-1)]):
            out.append(b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))))
        return out
    path=[interp(i,k/steps) for i in range(len(rows)-1) for k in range(steps)]+[rows[-1]]
    def sp(x):return math.copysign(abs(x)**power,x)
    v=[];f=[]
    for i,r in enumerate(path):
        z,x,y,rx,ry=r[:5]; slope=r[5] if len(r)>5 else 0
        for j in range(n):
            angle=tau*j/n
            v.append((x+sp(cos(angle))*rx,y+sp(sin(angle))*ry+sp(cos(angle))*slope,z))
            if i:
                a=(i-1)*n+j;b=(i-1)*n+(j+1)%n
                f.append([a,b,b+n,a+n])
    f += [list(reversed(range(n))),list(range(len(v)-n,len(v)))]
    return new(name,mat,v,f,True,bevel)
def prism(name,mat,outline,shift,b=.012):
    pts=[Vector(p) for p in outline]
    n=len(pts)
    if (pts[1]-pts[0]).cross(pts[2]-pts[0]).dot(Vector(shift))<0:pts.reverse()
    f=[list(reversed(range(n))),list(range(n,n*2))]
    for j in range(n):
        k=(j+1)%n;f.append([j,k,k+n,j+n])
    return new(name,mat,pts+[p+Vector(shift) for p in pts],f,False,b)
def box(mat,p,scale,b=.01,tilt=0):
    x,y,z=p;w,h,d=[s*.5 for s in scale]
    pts=[(x+i*w,y+j*h*cos(tilt),z+j*h*sin(tilt)) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    offset=Vector((0,-d*sin(tilt),d*cos(tilt)))
    return prism('machined',mat,[Vector(a)-offset for a in pts],offset*2,b)
def shaft(mat,a,b,r,r2=None,n=12):
    a=Vector(a);b=Vector(b);r2=r if r2 is None else r2
    axis=(b-a).normalized()
    x=axis.orthogonal().normalized()
    y=axis.cross(x).normalized()
    v=[c+(cos(tau*i/n)*x+sin(tau*i/n)*y)*w for c,w in [(a,r),(b,r2)] for i in range(n)]
    f=[[j,(j+1)%n,(j+1)%n+n,j+n] for j in range(n)]
    f+=[list(reversed(range(n))),list(range(n,2*n))]
    return new('hydraulics',mat,v,f,True)
def rim(mat,x,y,z,r,w,d,n=36):
    v=[];f=[]
    for i in range(n):
        a=tau*i/n
        for k,(rr,dz) in enumerate([(r,-d),(r,0),(r-w,0),(r-w,-d)]):
            v.append((x+cos(a)*rr,y+sin(a)*rr,z+dz))
            j=i*4+k;h=i*4+(k+1)%4
            f.append([j,(j+4)%(4*n),(h+4)%(4*n),h])
    return new('ring',mat,v,f,True,.002)
def pipe(mat,coords,r):
    for a,b in zip(coords,coords[1:]):shaft(mat,a,b,r,n=9)

def export(name):
    # Consolidation after modelling keeps draw count independent of the detail count.
    bpy.context.view_layer.update()
    for mat,parts in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in parts:o.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        bpy.ops.object.convert(target='MESH')
        if len(parts)>1:bpy.ops.object.join()
        obj=bpy.context.object
        obj.name=mat
        obj.data.name=mat
    project=Path(__file__).resolve().parents[1]
    bpy.ops.export_scene.gltf(filepath=str(project/'src'/(name+'.glb')),export_format='GLB',export_yup=True,export_extras=False,export_materials='EXPORT',export_animations=False)
    print(name,len(bpy.context.scene.objects),'draw batches')

def jet(x,y,end,r,blades):
    def p(a,h,z):return (x+r*h*cos(a),y+r*h*sin(a),end+z*r)
    loft('pump','titanium',[(end+r*z,x,y,r*w,r*w) for z,w in [(-2.2,.77),(-1.43,1.04),(-.74,1),(-.135,.85)]],1,32,3)
    for mat,z,R,w,d in [('black',-1,1.09,.12,.43),('alloy',-.93,1.065,.07,.092),
      ('stop',-.85,1.06,.062,.1),('ceramic',-.79,1.04,.062,.06),('alloy',-.18,.94,.06,.33),
      ('black',-.07,.891,.16,.25),('ice',-.031,.775,.074,.11),('burnished',0,.691,.184,.076),
      ('ice',.022,.524,.255,.063)]:
        rim(mat,x,y,end+r*z,r*R,r*w,r*d)
    for j in range(blades):
        a=j*tau/blades
        shaft('alloy' if j%2 else 'titanium',p(a,1,-.82),p(a,.911,-.156),r*.087,r*.062,6)
        shaft('ceramic',p(a,.54,.007),p(a+.56,.173,.11),r*.04,n=5)
    shaft('basalt',p(0,0,-.17),p(0,0,.07),.33*r,n=24)
    shaft('alloy',p(0,0,.078),p(0,0,.33),.23*r,.053*r,18)

def canopy(z0,offset,w,stretch,h):
    def shell(mat,d,width):
        data=[(-2.4,.04,.16,.056),(-1.97,.081,.67,.23),(-.99,.14,.945,.583),
          (-.12,.166,1,.684),(.56,.174,.913,.612),(1.2,.108,.78,.462),(1.86,.084,.61,.236),(2.18,.066,.32,.073)]
        loft('bubble',mat,[(z0+z*stretch,0,offset+y*h+d,k*w*width,v*h) for z,y,k,v in data],.87,32,5)
    shell('basalt',-.043,1.081)
    shell('alloy',.002,1.034)
    shell('glass',.026,1)
    for side in (-1,1):
        for mat,dx,r in [('ceramic',.011,.052),('alloy',.023,.018)]:
            pipe(mat,[(side*(x*w+dx),offset+h*y,z0+z*stretch) for z,x,y in [
                (-1.88,.69,.27),(-1.19,.942,.311),(-.3,1,.375),(.61,.882,.45),(1.4,.69,.372),(1.87,.52,.248)]],r)
        box('ceramic',(side*w*.84,offset+.244,z0-.21),(.31,.142,.54),.061,-.075)
        box('glass',(side*w*.856,offset+.251,z0+.05),(.263,.093,.042),.021,-.08)
