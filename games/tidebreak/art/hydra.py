"""TIDEBREAK / HYDRA-07. Run with Blender 4.3 --background --factory-startup --python hydra.py.
Coordinates in metres, Y up, bow along -Z. No external files or texture maps.
"""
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

# Carbon monocoque, pearl deck and flush smoked canopy.
loft('keel','basalt',[
 (-4.65,0,.4,.06,.05),(-4.18,0,.34,.48,.13),(-3.18,0,.235,.81,.235),
 (-.94,0,.13,1.055,.33),(.69,0,.15,1.071,.39),(2.21,0,.234,.89,.385),(2.82,0,.34,.77,.24)],.54,28)
loft('bonnet','rosso',[
 (-4.69,0,.432,.057,.032),(-4.35,0,.447,.42,.092),(-3.07,0,.44,.856,.229),
 (-1.88,0,.51,1.02,.277),(-.28,0,.507,1.034,.3),(1.54,0,.56,.93,.287),
 (2.43,0,.578,.813,.185),(2.86,0,.586,.727,.062)],.58,32)
for mat,dy,width in [('ceramic',.0,.883),('alloy',.034,.854),('glass',.062,.835)]:
    rows=[(-2.87,0,.58,.178,.059),(-2.53,0,.641,width*.66,.183),(-1.6,0,.72,width*.937,.465),
          (-.61,0,.757,width,.592),(.021,0,.778,width*.935,.573),(.68,0,.758,width*.832,.453),
          (1.33,0,.766,width*.668,.257),(1.96,0,.737,.247,.089)]
    loft('windscreen',mat,[(z,x,y+dy,w,h) for z,x,y,w,h in rows],.9,32,5)
loft('roof','ceramic',[(-1.28,0,1.275,.153,.008),(-.855,0,1.365,.394,.021),
 (-.29,0,1.387,.48,.022),(.134,0,1.355,.466,.023),(.68,0,1.245,.439,.017),(1.25,0,1.04,.346,.012)],.88)
loft('spine','rosso',[(-.92,0,1.38,.074,.012),(-.31,0,1.422,.144,.029),
 (.065,0,1.393,.162,.04),(.78,0,1.269,.189,.078),(1.85,0,.899,.329,.099),(2.565,0,.717,.476,.057)],.58)
box('black',(0,.391,2.788),(1.62,.46,.106),.046)
for i in range(6):box('burnished',(0,.201+i*.067,2.852),(1.402,.026,.13),.006,.4)
box('stop',(0,.58,2.91),(1.43,.045,.036),.01)
for j in range(-4,5):box('basalt',(j*.151,.128,2.72),(.039,.263,.645),.012,-.11)

for side in [-1,1]:
    def X(x):return side*x
    # Deep undercuts between two planing shoes and the central pod.
    for z in [-1.48,.65,1.86]:
        prism('spar','basalt',[(X(.67),.4,z-.52),(X(1.81),.24,z-.26),(X(1.82),.24,z+.25),(X(.62),.44,z+.43)],(0,-.165,0),.04)
        shaft('alloy',(X(.81),.494,z-.28),(X(1.52),.294,z+.132),.057)
        shaft('titanium',(X(.85),.485,z-.26),(X(1.31),.35,z+.01),.088)
    def side_loft(name,mat,rs,power=.63,n=20):
        return loft(name,mat,[(z,X(x),y,w,h,X(s)) for z,x,y,w,h,s in rs],power,n)
    side_loft('runner','ceramic',[
      (-3.82,1.524,.36,.078,.073,.0),(-3.261,1.602,.235,.286,.179,.01),
      (-1.75,1.634,.079,.394,.24,.046),(-.334,1.69,.041,.472,.261,.052),
      (1.19,1.704,.092,.491,.303,.065),(2.6,1.73,.145,.466,.27,.078),(3.189,1.754,.219,.427,.212,.064)],.54)
    side_loft('chamfer','porcelain',[
      (-3.9,1.47,.391,.019,.012,.0),(-3.265,1.591,.4,.27,.043,.0),(-1.61,1.62,.345,.455,.075,.015),
      (.311,1.688,.347,.521,.092,.041),(1.35,1.714,.411,.536,.083,.061),(2.98,1.74,.424,.469,.074,.077)],.46)
    side_loft('sponson','rosso',[
      (-3.968,1.484,.46,.025,.02,.0),(-3.514,1.538,.484,.212,.084,.014),
      (-2.02,1.61,.51,.391,.177,.024),(-.518,1.645,.536,.488,.237,.035),
      (.342,1.675,.592,.519,.246,.045),(1.354,1.71,.603,.549,.276,.061),
      (2.453,1.738,.629,.527,.277,.024),(2.9,1.749,.621,.478,.222,.008)],.48)
    # Forward blade, headlight pocket, overhanging rail.
    side_loft('chine','basalt',[
      (-3.93,1.47,.342,.085,.043,0),(-3.12,1.605,.205,.356,.049,.015),
      (-1.2,1.711,.138,.509,.047,.03),(.911,1.739,.19,.536,.038,.031),(3.06,1.757,.291,.512,.039,.023)],.42,12)
    pipe('black',[(X(1.334),.454,-3.513),(X(1.592),.472,-3.622),(X(1.802),.49,-3.26),(X(1.918),.493,-2.712)],.062)
    pipe('ice',[(X(1.334),.463,-3.559),(X(1.59),.494,-3.674),(X(1.842),.517,-3.292),(X(1.963),.53,-2.697)],.022)
    pipe('ice',[(X(.159),.484,-4.58),(X(.54),.526,-4.06),(X(.711),.522,-3.55)],.017)
    side_loft('waist','porcelain',[(-2.36,.827,.614,.049,.051,.0),(-1.56,.884,.678,.116,.084,.032),
      (-.318,.898,.763,.182,.097,.022),(.934,.816,.772,.181,.101,.034),(2.241,.697,.714,.106,.067,.012)],.63)
    side_loft('intake','black',[(-1.62,1.603,.643,.183,.027,.0),(-1.29,1.636,.701,.234,.042,.0),(-.42,1.667,.766,.302,.044,.008),(-.352,1.678,.767,.286,.018,.009)],.47,12)
    for k in range(7):
        box('burnished',(X(1.642),.702+k*.014,-1.429+k*.143),(.378+k*.017,.036,.086),.012,.29)
    # Freestanding hardware, rocker panel and side markings
    box('ceramic',(X(2.252),.601,1.479),(.174,.236,1.55),.024)
    for j in range(10):
        box('alloy',(X(2.348),.607,.884+j*.122),(.043,.165,.025),.006,.24)
    for j in range(3):box('amber',(X(2.212),.56,.12+j*.111),(.039,.094,.056),.006,-.36)
    shaft('basalt',(X(.84),.687,-1.455),(X(1.239),.93,-1.5),.03)
    box('rosso',(X(1.272),.966,-1.539),(.238,.112,.317),.04)
    box('glass',(X(1.272),.967,-1.387),(.196,.081,.026),.019)
    for j in range(3):
        pipe('brass' if j==0 else 'burnished',[(X(.737),.707-j*.064,.44),(X(1.113),.669-j*.067,.81),
            (X(1.125),.555-j*.055,1.511),(X(1.437),.524-j*.054,2.034)],.034)
    # Turbine exhausts. Layered concentric rings, radial vanes, hot throat.
    x=X(1.71);y=.58
    loft('nozzle','titanium',[(2.35,x,y,.438,.437),(2.761,x,y,.551,.551),(3.13,x,y,.524,.524),(3.424,x,y,.43,.43)],1,36,2)
    for z,r,w,d,mat in [(2.952,.586,.1,.132,'ceramic'),(3.028,.573,.067,.074,'alloy'),
      (3.085,.572,.034,.049,'stop'),(3.143,.56,.043,.065,'ceramic'),(3.455,.46,.048,.207,'burnished'),
      (3.469,.428,.02,.062,'alloy'),(3.491,.393,.074,.088,'black'),(3.502,.365,.039,.068,'ice'),
      (3.512,.302,.065,.036,'burnished'),(3.521,.251,.075,.048,'ice')]:
        rim(mat,x,y,z,r,w,d)
    for j in range(20):
        a=j*tau/20;A=cos(a);B=sin(a)
        shaft('alloy' if j%2==0 else 'titanium',(x+A*.54,y+B*.54,3.126),(x+A*.436,y+B*.436,3.44),.033,.026,n=6)
        shaft('basalt',(x+A*.24,y+B*.24,3.52),(x+cos(a+.56)*.102,y+sin(a+.56)*.102,3.568),.014,n=5)
    shaft('black',(x,y,3.423),(x,y,3.515),.18,n=24)
    shaft('alloy',(x,y,3.517),(x,y,3.66),.106,.037,n=18)
    # Carbon-plane tail with slanting supports and red rudder tips
    for px in [.718,1.274]:
        prism('strut','ceramic',[(X(px),.54,1.895),(X(px),.58,2.31),(X(px),1.201,2.925),(X(px),1.219,2.676)],(.069,0,0),.015)
    prism('rudder','rosso',[(X(2.286),.64,1.83),(X(2.286),1.426,2.603),(X(2.286),1.535,3.399),(X(2.286),.78,3.024)],(X(.088),0,0),.032)
    pipe('stop',[(X(2.332),.81,3.039),(X(2.332),1.487,3.397)],.022)
    for j in range(3):
        shaft('alloy',(X(2.361),1.18,2.607+j*.17),(X(2.397),1.18,2.607+j*.17),.025,n=8)
    for j in range(7):box('ceramic',(X(.472),1.155-.064*j,1.065+j*.159),(.347,.051,.127),.012,.282)
box('ceramic',(0,1.226,2.817),(4.617,.102,.479),.041,-.133)
box('rosso',(0,1.274,3.027),(4.54,.073,.097),.023)
box('stop',(0,1.257,3.083),(3.767,.028,.021),.008)
box('porcelain',(0,1.287,2.811),(.387,.029,.447),.009,-.133)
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
bpy.ops.export_scene.gltf(filepath=str(project/'src'/'hydra.glb'),export_format='GLB',export_yup=True,export_extras=False,export_materials='EXPORT',export_animations=False)
print('Hydra 07:',len(bpy.context.scene.objects),'draw batches')
