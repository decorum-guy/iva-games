"""Model the six acoustic chessmen from the archived front plate in Blender."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Vector

ART=Path(__file__).resolve().parent
PROJECT=ART.parents[3]
sys.dont_write_bytecode=True
sys.path.insert(0,str(PROJECT/'tools/chess-sculptures'))
from workshop import Bench, rgb

REFERENCE=ART/'references/2026-12-10-revision/01-front.png'
OBLIQUE=ART/'references/2026-12-12-chamber/02-oblique.png'
MODELS=ART.parent/'public/assets/chorus/models'
ROLES='PNBRQK'
TAU=math.tau
S,C=math.sin,math.cos
U=.00305
BASE=380
CENTRES=dict(zip(ROLES,[82,264,449,640,861,1091]))
FOOT_RADII=dict(zip(ROLES,[56,72,67,80,74,75]))
PAINT={
    'porcelain':('#dfbc91',.43,.0), 'foot':('#cfa77d',.41,.0),
    'collar':('#51212b',.23,.04), 'well':('#ae8158',.45,.0),
    'brass':('#a16c43',.34,.47), 'crease':('#98734f',.38,.0),
}
TERRACOTTA=json.loads((ART/'terracotta.json').read_text())

def tint(obj,tones):
    """Fired depth on the export mesh, retained when the game changes army glaze."""
    layer=obj.data.color_attributes.get('Kiln') or obj.data.color_attributes.new(name='Kiln',type='BYTE_COLOR',domain='POINT')
    for cell,tone in zip(layer.data,tones):
        cell.color=(tone,tone**1.10,tone**1.22,1)
    obj.data.color_attributes.active_color=layer

def colour_materials():
    mats={}
    for name,(color,rough,metal) in PAINT.items():
        m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=rgb(color)
        s=m.node_tree.nodes.get('Principled BSDF')
        s.inputs['Base Color'].default_value=rgb(color)
        s.inputs['Roughness'].default_value=rough
        s.inputs['Metallic'].default_value=metal
        s.inputs['Coat Weight'].default_value={'collar':.24,'well':.03}.get(name,.095)
        s.inputs['Coat Roughness'].default_value=.31
        mats[name]=m
    return mats

def smooth_path(pts,steps=4):
    pts=[Vector(p) for p in pts];data=[]
    for i in range(len(pts)-1):
        a,b,c,d=[pts[max(0,min(i+j,len(pts)-1))] for j in (-1,0,1,2)]
        for t in (j/steps for j in range(steps)):
            data.append(.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return data+[pts[-1]]

def radial(b,name,profile,role='porcelain',flutes=0):
    rings=[]
    for z,r,depth in smooth_path(profile,4):
        row=[]
        for i in range(96):
            a=TAU*i/96
            groove=(.5+.5*C(flutes*a))**8 if flutes else 0
            rad=max(.0005,(r-depth*groove)*U)
            row.append((rad*C(a),rad*S(a),z*U))
        rings.append(row)
    o=b.shell(rings,role);o.name=name
    if flutes:
        tint(o,[1-.25*(.5+.5*C(flutes*math.atan2(v.co.y,v.co.x)))**5 for v in o.data.vertices])
    return o

def base(b,role):
    r=FOOT_RADII[role]
    radial(b,'Low unglazed ivory saucer',[(0,r*.78,0),(1.2,r*.81,0),(4,r*.89,0),
           (13,r*.99,0),(17.2,r,0),(19,r*.95,0)],'foot')
    b.turn([(18*U,r*.93*U),(19*U,r*.958*U),(21*U,r*.94*U)],'brass',72)
    if role=='P': return
    top=92 if role=='N' else 99
    radial(b,'Pressed flutes around the foot',[(19,r*.92,1),(24,r*.96,3.7),
           (32,r*.94,5.2),(55,r*.82,5.3),(top-11,r*.63,3.5),(top-2,r*.56,2.1),
           (top,r*.54,0)],'porcelain',9)
    if role not in ('N','R'):
        radial(b,'Oxblood slip collar',[(top-2,r*.53,0),(top,r*.58,0),(top+4,r*.60,0),
               (top+10,r*.57,0),(top+14,r*.50,0)],'collar')

def hollow_pipe(b,name,start,end,r0,r1,wall=4,oblique=(0,0),role='porcelain',rounded=False):
    # Coordinates and radii on the 1180px working tracing of the original.
    start,end=Vector(start),Vector(end)
    axis=(end-start).normalized()
    xaxis=Vector((axis.z,0,-axis.x)).normalized();yaxis=axis.cross(xaxis)
    # Give the inside its own continuous profile. The outer flare must also
    # narrow inside the horn, otherwise its side pierces the outside wall.
    count=72
    def outer(t):
        return r0+(r1-r0)*(.77*t+.23*t*t)
    sections=[]
    for t,f in ((0,.51 if rounded else .88),(.035,.80 if rounded else .98),(.10,.99),(.36,1),(.72,1),(.92,1),(.987,1)):
        sections.append((t,outer(t)*f,1,False))
    sections.extend([(1,r1-.75,.99,False),(1.004,r1-wall*.45,1,False),
                     (1,r1-wall+.60,.98,False),(.991,outer(.991)-wall,.97,False)])
    for t,light in ((.967,.94),(.91,.84),(.81,.68),(.63,.49),(.41,.30),(.19,.16),(.12,.12)):
        sections.append((t,max(2.4,outer(t)-wall),light,True))
    rings=[];tones=[]
    for t,r,light,inside in sections:
        ring=[]
        for i in range(count):
            angle=TAU*i/count
            radial=(xaxis*C(angle)+yaxis*S(angle))*r
            v=start+(end-start)*t+radial
            v.z+=(oblique[0]*radial.x+oblique[1]*radial.y)*t*t
            ring.append(v*U)
            tones.append(light*(.87+.13*S(angle+.7)) if inside else light)
        rings.append(ring)
    o=b.shell(rings,role);o.name=name
    o.data.materials.append(b.materials['well'])
    inner=next(i for i,section in enumerate(sections) if section[3])
    for face in o.data.polygons[inner*count:-2]:face.material_index=1
    o.data.polygons[-1].material_index=1
    for face in o.data.polygons[-2:]:face.use_smooth=False
    tint(o,tones)
    return o

def pawn(b):
    # Build the round hole into the original porcelain skin. All rings share
    # vertices with that skin, including the deep cup at the back of the bore.
    from bisect import bisect_right
    profile=smooth_path([(19,34,1),(21,52,2),(27,58,4),(40,66,5.5),
        (57,69,5.1),(75,64,3.8),(88,55,2.4),(94,43,1),(96,34,0)],7)
    levels=[p.x for p in profile]
    def shell_radius(angle,z):
        j=min(len(profile)-2,max(0,bisect_right(levels,z)-1))
        t=min(1.,max(0.,(z-levels[j])/(levels[j+1]-levels[j])))
        _,radius,depth=profile[j].lerp(profile[j+1],t)
        return radius-depth*(.5+.5*C(10*angle))**7
    def shell_point(angle,z):
        radius=shell_radius(angle,z)
        return Vector((C(angle)*radius,S(angle)*radius,z))*U
    vertices=[];tones=[];faces=[];materials=[]
    def vertex(pt,tone):
        vertices.append(pt);tones.append(tone);return len(vertices)-1
    def face(ring,material=0):
        faces.append(tuple(ring));materials.append(material)
    n=112;ns=40
    zrange=[19+(96-19)*j/ns for j in range(ns+1)]
    grid={}
    for j,z in enumerate(zrange):
        for i in range(n):
            angle=-math.pi/2+TAU*(i-n//2)/n
            grid[i,j]=vertex(shell_point(angle,z),1-.18*(.5+.5*C(10*angle))**6)
    l,r=n//2-13,n//2+13;low,high=7,36
    for j in range(ns):
        for i in range(n):
            if l<=i<r and low<=j<high:continue
            k=(i+1)%n
            face((grid[i,j],grid[k,j],grid[k,j+1],grid[i,j+1]))
    face([grid[i,0] for i in reversed(range(n))]);face([grid[i,ns] for i in range(n)])
    perimeter=([(i,low) for i in range(l,r)]+[(r,j) for j in range(low,high)]
              +[(i,high) for i in range(r,l,-1)]+[(l,j) for j in range(high,low,-1)])
    rim=[grid[ij] for ij in perimeter]
    ring=rim[:];centre=62
    for rr,setback,drop,light,transition,inside in [
            (26.5,0,0,1,.20,False),(26.5,0,0,1,.40,False),
            (26.5,0,0,1,.60,False),(26.5,0,0,1,.80,False),
            (26.5,0,0,1,1.,False),(23.4,-.3,0,.99,1.,False),
            (20.7,-1.1,0,1.,1.,False),(18.3,-1.0,0,1.,1.,False),
            (16.6,.6,0,.95,1.,False),(16.0,3.2,.7,.88,1.,False),
            (15.8,7.2,1.9,.75,1.,True),(15.2,16,4.4,.51,1.,True),
            (13.8,26,7.1,.29,1.,True),(11.8,33,9.2,.13,1.,True)]:
        next_ring=[]
        for old in rim:
            outer=vertices[old]/U
            angle=math.atan2(outer.z-centre,outer.x)
            x=rr*C(angle);z=centre+rr*S(angle)
            az=-math.pi/2
            for _ in range(3):az=-math.pi/2+math.asin(x/shell_radius(az,z))
            az0=math.atan2(outer.y,outer.x)
            az=az0+(az-az0)*transition
            z=outer.z+(z-outer.z)*transition
            pt=shell_point(az,z)
            pt.y+=setback*U;pt.z-=drop*U
            fluting=.18*(.5+.5*C(10*az))**6
            glaze=light*(1-fluting*min(1.,max(0.,(rr-19)/7)))
            next_ring.append(vertex(pt,glaze))
        for i,pt in enumerate(ring):
            j=(i+1)%len(ring);face((pt,ring[j],next_ring[j],next_ring[i]),int(inside))
        ring=next_ring
    face(ring,1)
    orb=b.mesh('Lobed ocarina with a continuous rounded finger bore',vertices,faces,'porcelain',True)
    orb.data.materials.append(b.materials['well'])
    for f,material in zip(orb.data.polygons,materials):f.material_index=material
    tint(orb,tones)
    radial(b,'Red mouthpiece collar',[(95,30,0),(98,35,0),(105,35,0),(110,31,0)],'collar')
    radial(b,'Porcelain button',[(109,28,0),(115,26,0),(121,20,0),(125,9,0),(126,.5,0)])

def knight(b):
    # The profile is registered to the cello scroll in the original. Each
    # station has its own thickness, leaving a true opening below the jaw.
    def p(x,y,d):
        x-=264
        # Sink the scroll and both sides of the neck into the actual
        # fluted top of the foot. Its narrowest radius is 0.54 × 72.
        blend=fade((y-269)/19)
        radius=math.hypot(x,d)
        seat=1-blend*(1-min(1.,37.2/max(radius,.001)))
        return Vector((x*seat*U,d*seat*U,(BASE-y)*U))
    # Trace the unique negative space under the chin and the sweep of the
    # cello neck. Close the skin around the contour, then raise the cheek,
    # nose plane and collar in the round on both flanks.
    from mathutils.geometry import delaunay_2d_cdt
    outline=[(217,300),(215,289),(210,280),(206,267),(204,249),(205,235),
        (210,222),(221,209),(238,198),(252,188),(262,178),(269,166),
        (272,155),(272,147),(259,147),(249,145),(238,147),(228,150),
        (222,156),(218,163),(217,173),(215,180),(207,181),(196,180),
        (187,177),(182,169),(180,158),(181,148),(186,137),(198,121),
        (215,103),(232,88),(245,79),(254,71),(264,67),(281,69),
        (299,75),(315,85),(328,102),(337,123),(341,145),(340,169),
        (335,191),(327,211),(318,227),(321,237),(321,249),(316,260),
        (309,266),(305,270),(305,277),(309,286),(316,300)]
    def curve(points,steps=4,loop=False):
        if loop:return [tuple(v) for v in smooth_path(points[-2:]+points+points[:2],steps)][2*steps:-(2*steps+1)]
        return [tuple(v) for v in smooth_path(points,steps)]
    def distance(x,y,path):
        best=1e6
        for (x1,y1),(x2,y2) in zip(path,path[1:]):
            dx,dy=x2-x1,y2-y1
            u=min(1.,max(0.,((x-x1)*dx+(y-y1)*dy)/max(.00001,dx*dx+dy*dy)))
            best=min(best,(x-x1-u*dx)**2+(y-y1-u*dy)**2)
        return math.sqrt(best)
    def contains(x,y,poly):
        hit=False
        for (x1,y1),(x2,y2) in zip(poly,poly[1:]+poly[:1]):
            if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1:hit=not hit
        return hit
    def fade(v):
        t=min(1.,max(0.,v));return t*t*(3-2*t)
    # Constrain the triangulation on both edges and at the bottom of the
    # carved eyelid. The brow is a single wedge flowing out of the nose plane.
    eye_upper=curve([(226,118),(231,113),(237,111),(243,111),(247,110),(253,107),(260,105)],2)
    eye_lower=curve([(226,118),(231,115),(237,115),(243,115),(248,113),(253,109),(260,105)],2)
    eye_floor=[(.44*x+.56*u,.44*y+.56*v) for (x,y),(u,v) in zip(eye_upper,eye_lower)]
    mane=curve([(256,73),(274,76),(295,87),(309,101),(320,122),(326,146),(326,166),
                (321,187),(312,204),(306,215)],3)
    cheek=curve([(292,111),(294,119),(292,130),(286,139),(276,146),(264,148),(253,146),(243,146)],3)
    nose=curve([(184,153),(193,137),(208,119),(224,104),(239,90),(253,82)],3)
    nostril=curve([(201,178),(206,172),(212,163),(216,159)],3)
    boundary=curve(outline,4,True);closed=boundary+[boundary[0]]
    points=[Vector(v) for v in boundary];n=len(points)
    segments=[(i,(i+1)%n) for i in range(n)]
    def constraint(line):
        prev=None
        for xy in line:
            if not contains(*xy,boundary):
                prev=None;continue
            i=len(points);points.append(Vector(xy))
            if prev is not None:segments.append((prev,i))
            prev=i
    for line in (eye_upper,eye_floor,eye_lower,mane,cheek,nose,nostril):constraint(line)
    for iy,y in enumerate(range(68,301,3)):
        for x0 in range(179,343,3):
            x=x0+(iy%2)*1.5
            if contains(x,y,boundary) and distance(x,y,closed)>1.2:points.append(Vector((x,y)))
    verts2,_,faces2,_,_,_=delaunay_2d_cdt(points,segments,[list(range(n))],1,.00001)
    def trace_at(x,line):
        for (x1,y1),(x2,y2) in zip(line,line[1:]):
            if x1<=x<=x2:return y1+(y2-y1)*(x-x1)/max(.001,x2-x1)
        return line[0][1] if x<line[0][0] else line[-1][1]
    def profile(x,y):
        edge=distance(x,y,closed)
        # Bevel only the silhouette. The carved cheek and the scroll back
        # are broad, gently crowned faces rather than a fully bulbous body.
        bevel=min(1.,edge/8.5);rounding=math.sqrt(max(0.,1-(1-bevel)**2))
        g=lambda xx,yy,rx,ry:math.exp(-((x-xx)/rx)**2-((y-yy)/ry)**2)
        mass=19+6.6*g(263,122,30,27)+4.8*g(297,161,46,57)+2*g(243,252,31,45)
        if 225.9<=x<=260.1:
            upper=trace_at(x,eye_upper);lower=trace_at(x,eye_lower)
            axis=(y-upper)/max(.28,lower-upper)
            inside=max(0.,min(axis/.56,(1-axis)/.44))
            length=fade((x-226)/6)*fade((260-x)/7)
            eye=min(1.,inside)*length
            mass+=2.2*length*math.exp(-((y-upper+2.3)/4.3)**2)-5.8*eye
        else:eye=0
        # The cheek has an undercut below its plane. Section width tapers
        # continuously into the open throat and the swept back of the mane.
        cheekline=distance(x,y,cheek);hairline=distance(x,y,mane)
        nosecut=distance(x,y,nose);mouth=distance(x,y,nostril)
        mass-=4.2*math.exp(-(cheekline/4.5)**2)+3.6*math.exp(-(hairline/3.3)**2)
        mass+=2.0*math.exp(-(nosecut/6.)**2)
        mass-=4.6*math.exp(-(mouth/2.5)**2)
        throat=g(278,159,18,22)+.46*g(254,193,23,11)
        tone=(1-.48*eye-.24*math.exp(-(hairline/3.5)**2)
             -.20*math.exp(-(cheekline/3.1)**2)-.33*math.exp(-(mouth/2.3)**2)
             -.26*min(1.,throat))
        return rounding*mass,tone
    vertices=[];tones=[];front=[];rear=[]
    for x,y in verts2:
        depth,tone=profile(x,y)
        front.append(len(vertices));vertices.append(p(x,y,-depth));tones.append(tone)
        if depth<.04:rear.append(front[-1])
        else:rear.append(len(vertices));vertices.append(p(x,y,depth));tones.append(tone)
    faces=[]
    for face in faces2:
        if len(face)<3:continue
        faces.append(tuple(front[i] for i in face))
        faces.append(tuple(rear[i] for i in reversed(face)))
    head=b.mesh('Carved cheek, outer mane bevel and undercut eye',vertices,faces,'porcelain',True)
    tint(head,tones)
    for flank in (-1,1):
        # A pegbox volute has a broad flat cheek bordered by a bevel. Its
        # root flares into the foot and turns into a small terminating scroll.
        guide=[(252,301,18),(246,289,17.4),(239,272,16.3),(236,253,15.2),
               (240,234,14.4),(250,219,13.3),(266,210,12.5),(282,208,11.8),
               (296,212,11.2),(306,222,10.3),(311,235,9.3),(310,247,8.5),
               (303,256,7.8),(293,260,7.3),(283,256,6.6),(278,248,6.1),
               (279,238,5.6),(286,232,5.0),(295,232,4.4),(301,238,3.8),
               (299,245,3.2),(293,248,2.7),(288,245,2.1),(289,241,1.35),(292,240,.3)]
        curve3=smooth_path(guide,4);rings=[];tones=[]
        for j,(x,y,r) in enumerate(curve3):
            tangent=curve3[min(j+1,len(curve3)-1)]-curve3[max(0,j-1)]
            norm=math.hypot(tangent.x,tangent.y) or 1
            section=[(-.98,.16),(-1,.38),(-.98,.72),(-.88,.90),(-.72,.99),
                     (0,1.02),(.73,1),(.89,.94),(.98,.81),(1,.57),(.94,.24),(.64,.02),(-.73,.02)]
            phase=j/(len(curve3)-1)
            back=13+2*fade((290-y)/20)
            high=23.8+10.0*fade((297-y)/40)+6.0*phase
            row=[]
            for u,v in section:
                xx=x-r*u*tangent.y/norm; yy=y+r*u*tangent.x/norm
                row.append(p(xx,yy,flank*(back+(high-back)*v)))
                tones.append(1-.32*(1-v)-.13*max(0.,u)*max(0.,1-v))
            rings.append(row)
        volute=b.shell(rings,'porcelain');volute.name='Bevelled cello pegbox rising from the foot';tint(volute,tones)
        ear=[]
        for x,y,w,d in [(267,97,9,16),(262,83,9,18),(254,71,7,18),(249,60,2,16),(247,58,.5,14)]:
            if flank>0:x+=8;y+=4
            ear.append([p(x+w*C(i*TAU/32),y+1.6*C(i*TAU/32),
                flank*(d+.60*w*S(i*TAU/32))) for i in range(32)])
        b.shell(ear,'porcelain').name='Cupped ear'

def bishop(b):
    # A flue whistle is squared off at the front. Its two cheeks rise from the
    # floor of the windway to one tall rear corner, like the photographed pipe.
    # Join the bell, mouth and resonator in one skin so the glaze flows across it.
    rings=[];tones=[];steps=96
    def rim(x,y):
        c=(.80*x+.60*y)
        lift=((1+c)*.5)**1.95
        return 229+101*lift
    for level in range(13):
        row=[]
        for i in range(steps):
            a=TAU*i/steps;x=C(a);y=S(a)
            # Round the square mouth of the channel with a ceramic lip.
            xx=math.copysign(abs(x)**.72,x);yy=math.copysign(abs(y)**.72,y)
            high=rim(x,y); flute=(.5+.5*C(8*a))**8
            radius,z=[(34,110),(36-2.7*flute,118),(34-3.1*flute,140),
                (29.8-2.3*flute,171),(26.7-1.1*flute,203),(26.9,.52*high+.48*203),
                (28.2,high-1.7),(27.9,high),(24.5,high+.5),(23.6,high-1.5),
                (23.2,high-8),(22.9,212),(21.2,191)][level]
            # Push the flute's highest corner outward to form the tapered lip.
            bias=max(0.,(z-231)/96)
            row.append(((xx*radius+6.6*bias*bias)*U,yy*radius*U,z*U))
            tones.append((1-.20*flute if level<6 else 1) if level<10 else ( .85,.52,.24 )[level-10])
        rings.append(row)
    shell=b.shell(rings,'porcelain');shell.name='Hollow flue whistle with folded lip'
    shell.data.materials.append(b.materials['well'])
    for face in shell.data.polygons[10*steps:]:face.material_index=1
    tint(shell,tones)
    # An inclined block is captured between the actual side walls, leaving a
    # full-width rectangular opening below the labium.
    tongue=b.box((0,-2.8*U,249*U),(44*U,32*U,11*U),'foot',.0043,tilt=(.20,0,-.045))
    tongue.name='Labium wedged inside the whistle cheeks'

def rook(b):
    for x,z,r,dy in [(-51.5,277,29.3,-1),(1,245,27.0,2.4),(50,216,23.1,-.8)]:
        hollow_pipe(b,'Hollow organ chimney',(x,dy,101),(x,dy,z),r-.8,r,5.1,(0,.15),rounded=True)
    cradle=radial(b,'Single rounded cradle below the clustered pipes',
                 [(96,37,0),(98,43,0),(101,49,0),(105,53,0),(108.5,53.7,0),
                  (111.5,51.8,0),(113.3,48,0),(114,42,0),(114.2,33,0)],'collar')
    cradle.scale.x=1.27

def queen(b):
    radial(b,'Thumbed porcelain fan socket',[(111,37,0),(116,42,0),(127,48,0),(145,54,0),(158,56.5,0),(162,55,0),(164,50,0)])
    for i in range(-2,3):
        x=i*56; h=[336,304,262][abs(i)]
        hollow_pipe(b,'Flared bell of the five-pipe fan',(i*17,abs(i)*.8,157),(x,3.8-abs(i)*4.2,h),
                    9.0,30-1.65*abs(i),5.4,(0,.22))

def king(b):
    # One U-shaped solid with a continuous rounded rectangular section.
    path=[(-46,0,358),(-46,0,347),(-46,0,227),(-46,0,174),(-43,0,156),
          (-34,0,144),(-18,0,135),(0,0,133),(18,0,135),(34,0,144),(43,0,156),
          (46,0,174),(46,0,227),(46,0,347),(46,0,358)]
    points=smooth_path(path,4);rings=[];tones=[]
    for j,pt in enumerate(points):
        tangent=(points[min(j+1,len(points)-1)]-points[max(0,j-1)]).normalized()
        cross=Vector((tangent.z,0,-tangent.x))
        # The fork emerges from the collar as one piece. The crown ends are
        # polished radially to give the tips a soft bevel in a phone-size cell.
        pt=pt.copy()
        pt.z-=11*max(0,min(1,(240-pt.z)/90))
        broad=1+ .22*max(0.,min(1.,(182-pt.z)/48))
        # Roll the edges of the rectangular prongs into a sloping crown.
        tip=max(0.,min(1.,(pt.z-344)/14))
        width=(16.6-3.1*tip)*broad
        ring=[]
        for k in range(40):
            a=k*TAU/40
            u=math.copysign(abs(C(a))**.40,C(a));v=math.copysign(abs(S(a))**.40,S(a))
            point=pt+cross*width*u+Vector((0,(19.3-2.6*tip)*v,0))
            point.z+=tip*(3.6-2.8*abs(v)-2.6*abs(u)+6.8*v)
            ring.append(point*U)
            tones.append(1-.15*max(0.,1-abs(u))*max(0.,-v))
        rings.append(ring)
    # The U itself meets the oxblood collar, with the spindle inside the fork.
    fork=b.shell(rings,'porcelain');fork.name='Sculpted tuning fork'
    for cap in fork.data.polygons[-2:]:cap.use_smooth=False
    tint(fork,tones)
    radial(b,'Tuning weight spindle',[(130,14,0),(144,13,0),(156,9.5,0),(172,8.5,0),(184,13.3,0)],'collar')
    b.orb((0,0,202*U),(22.8*U,20*U,22.8*U),'collar',48)

def export(keep_patterns):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    mats=colour_materials(); records={}
    MODELS.mkdir(parents=True,exist_ok=True)
    if keep_patterns:
        cabinet=bpy.data.collections.new('Editable ceramic forms')
        bpy.context.scene.collection.children.link(cabinet)
        cabinet.hide_viewport=True;cabinet.hide_render=True
    for kind,sculpt in zip(ROLES,[pawn,knight,bishop,rook,queen,king]):
        b=Bench(mats);base(b,kind);sculpt(b)
        edition=Bench(mats)
        if keep_patterns:
            tray=bpy.data.collections.new(kind+' working forms');cabinet.children.link(tray)
        for part in b.parts:
            if not part.data.color_attributes.get('Kiln'):
                tint(part,(1 for _ in part.data.vertices))
            if keep_patterns:
                work=part.copy();work.data=part.data.copy()
                work.name=kind+' / '+part.name;work.location.x+=(CENTRES[kind]-580)*U;tray.objects.link(work)
            cast=part.copy();cast.data=part.data.copy();bpy.context.collection.objects.link(cast)
            # Keep continuous walls and lips as lofted quads. On long tubes the
            # old whole-model collapse produced diagonal slivers in the bore.
            if ('chimney' not in part.name and 'five-pipe' not in part.name and
                    'finger bore' not in part.name and 'flue whistle' not in part.name and
                    len(cast.data.polygons)>1300):
                bpy.context.view_layer.objects.active=cast
                lod=cast.modifiers.new('Tabletop topology','DECIMATE');lod.ratio=.52
                bpy.ops.object.modifier_apply(modifier=lod.name)
            edition.parts.append(cast)
        obj=b.join(kind+' studio master');game=edition.join(kind)
        bm=bmesh.new();bm.from_mesh(game.data)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(game.data);bm.free()
        game.data.name=kind+' acoustic ceramic'
        bpy.ops.object.select_all(action='DESELECT')
        game.select_set(True);bpy.context.view_layer.objects.active=game
        game.data.calc_loop_triangles()
        verts=[v.co for v in game.data.vertices]
        x=[v.x for v in verts];z=[v.z for v in verts];y=[v.y for v in verts]
        ground=[v for v in verts if v.z<.006]
        assert abs(min(z))<.001 and all(abs(max(v[i] for v in ground)+min(v[i] for v in ground))<.002 for i in (0,1))
        file=MODELS/(kind+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(file),use_selection=True,export_format='GLB',export_animations=False,
                                   export_cameras=False,export_lights=False,export_texcoords=False,export_vertex_color='ACTIVE')
        records[kind]=dict(file=file.name,bytes=file.stat().st_size,triangles=len(game.data.loop_triangles),
           sha256=hashlib.sha256(file.read_bytes()).hexdigest(),
           bounds=[[min(x),min(z),-max(y)],[max(x),max(z),-min(y)]])
        bpy.data.objects.remove(game,do_unlink=True);obj.name=kind
    (MODELS/'manifest.json').write_text(json.dumps(dict(source='Original CHORUS acoustic ceramic studies',
        generator='art/sculpt.py',units='one board square = 1',models=records),indent=2)+'\n')
    return records

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    export(bool(args.blend))
    if args.blend:
        for i,kind in enumerate(ROLES):bpy.data.objects[kind].location.x=(CENTRES[kind]-580)*U
        img=bpy.data.images.load(str(REFERENCE));img.pack()
        plate=bpy.data.objects.new('Original ImageGen on modelling plane',None);bpy.context.collection.objects.link(plate)
        plate.empty_display_type='IMAGE';plate.data=img;plate.empty_display_size=1180*U
        plate.rotation_euler.x=math.pi/2;plate.location=(0,.63,(BASE-218)*U)
        plate.color=(1,1,1,.45);plate.empty_image_depth='BACK'
        second=plate.copy();second.name='Oblique ImageGen plate, same six chamber instruments'
        second.data=bpy.data.images.load(str(OBLIQUE));second.data.pack()
        second.location.y=1.2;bpy.context.collection.objects.link(second);second.hide_set(True)
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)
