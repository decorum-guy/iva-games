"""The bell, tuning fork, swan lyre and carillon, measured in the front elevation."""
import math

import bmesh
import bpy
from mathutils import Vector

from atelier import ball, lathe, section, skin, smooth_points, stem

# The 1050 px working elevation has its plinth soles on row 369.
UNIT = .00384
SOLE = 369
TAU = math.tau


def pos(x, y, row):
    return Vector((x * UNIT, y * UNIT, (SOLE - row) * UNIT))


def turned(name, profile, material, x=0, y=0, depth=1):
    return lathe(name, [((SOLE - v) * UNIT, r * UNIT) for v, r in profile],
                 material, 72, depth, (x * UNIT, y * UNIT))


def oval(name, x, y, v, size, material):
    return ball(name, pos(x, y, v), tuple(n * UNIT for n in size), material, 40, 20)


def wire(name, points, material):
    return stem(name, [(*pos(x, y, v), r * UNIT) for x, y, v, r in points],
                material, samples=4, sides=18)


def cast(name, path, material, corner=1):
    """A continuous section normal to a hand-drawn front centreline."""
    guide = smooth_points(path, 4)
    rings = []
    for i, (x, y, v, half, depth) in enumerate(guide):
        tangent = guide[min(i + 1, len(guide)-1)] - guide[max(i-1, 0)]
        length = max(.001, math.hypot(tangent.x, tangent.z))
        nx, nv = -tangent.z / length, tangent.x / length
        ring = []
        for j in range(32):
            ax = math.cos(TAU * j / 32)
            ay = math.sin(TAU * j / 32)
            lateral = half * math.copysign(abs(ax) ** corner, ax)
            thickness = depth * math.copysign(abs(ay) ** corner, ay)
            ring.append(pos(x + nx * lateral, y + thickness, v + nv * lateral))
        rings.append(ring)
    return skin(name, rings, material)


def bell(name, axis, crown, mouth, radius, materials):
    x, y = axis
    glaze, brass, interior = (materials[k] for k in ('body', 'metal', 'cavity'))
    h = mouth - crown
    silhouette = [(0,.17),(.024,.27),(.066,.43),(.14,.55),(.24,.62),(.39,.66),
                  (.53,.71),(.68,.77),(.77,.83),(.84,.9),(.9,.95),(.94,1),
                  (.98,1.008),(1,.985),(.99,.939),(.94,.912),(.82,.823),
                  (.65,.707),(.44,.62),(.28,.537),(.18,.405),(.16,.15)]
    shell = turned(name, [(crown+h*t, radius*r) for t,r in silhouette], glaze, x, y)
    shell.data.materials.append(brass)
    shell.data.materials.append(interior)
    for face in shell.data.polygons:
        band = (face.index-1)//72
        if band >= 15:
            face.material_index = 2
        elif band in (10,11,12,13,14):
            face.material_index = 1
    return shell


def pawn(m):
    turned('Foot of the handbell', [(324,39),(323,44),(321.5,47),(318,48),
           (315,46),(313,42),(312,36)], m['body'], depth=.95)
    for sign in (-1, 1):
        cast('Openwork support under the bell', [(sign*35,0,317,8,11),
             (sign*39,0,311,5.4,8),(sign*41,0,302,4.7,7),
             (sign*40,0,294,6,8),(sign*36,0,286,8,11)],m['body'])
    bell('Hollow porcelain handbell',(0,0),216.8,288.6,49,m)
    turned('Pivot cap',[(223,19),(220,21),(216,20),(213,17),(212,11)],m['body'])
    arch=[(26*math.cos(a),0,219-38*math.sin(a),3.25)
          for a in (i*math.pi/30 for i in range(31))]
    wire('Hinged brass handle',arch,m['metal'])
    for sign in (-1,1):
        oval('Handle pivot',sign*26,-.5,217,(5.5,5.3,5.6),m['metal'])
    wire('Suspension through the bell mouth',[(0,1,251,2.5),(0,-5,269,2.6),
         (0,-11,284,2.5),(0,-15,299,2.8)],m['metal'])
    oval('Visible swinging clapper',0,-15,300.6,(11.5,11.5,11.5),m['metal'])


def bishop(m):
    turned('Porcelain foot and waist of the tuning fork',[(324,38),(323,41),(320,42),
           (313,42),(311,40),(308,37),(303,32),(297,26),(293,26),(291,30),
           (288,30),(286,26),(285,22),(277,17),(270,16),(261,17),(254,22),(247,25)],m['body'])
    left=[(-28,0,42.4,7.5,8),(-28,0,44.1,10.6,10.8),(-28,0,48,11.8,12.4),
          (-28,0,65,11.8,12.6),(-28,0,117,11.8,12.6),(-28,0,173,11.8,12.6),
          (-28,0,205,11.8,12.6),(-28,0,216,11.8,12.6)]
    arc=[(28*math.cos(a),0,216+28*math.sin(a),11.8,12.6)
         for a in ((12-i)*math.pi/12 for i in range(1,12))]
    cast('Continuous rounded-square ceramic fork',left+arc+[(-x,y,v,w,d) for x,y,v,w,d in reversed(left)],
         m['body'],.36)
    wire('Brass axle between the tines',[(-24,0,215,3.8),(0,0,215,3.8),(24,0,215,3.8)],m['metal'])
    oval('Striking bead free of the porcelain',0,0,214,(12.1,12.1,13),m['metal'])


def horse(root,m):
    """Carve the horse above the horn hoop. Coordinates follow the same plate."""
    origin=238
    before=set(bpy.context.scene.objects)
    def trace(name,rows,mat):
        return cast(name,[(x-origin,y,v,w,d) for x,y,v,w,d in rows],mat)
    def lobe(name,x,y,v,size):
        return oval(name,x-origin,y,v,size,m['body'])
    neck=[(178,195,3,18,14),(172,204,3,29,18),(164,211,4,36,21),
          (154,214,3,26,20),(140,217,2,20,19),(128,220,1,24,21),
          (114,226,0,27,22),(102,232,0,27,21),(91,238,0,23,19),
          (82,243,0,17,14),(77,247,0,10,9)]
    section('Curved neck enclosing the throat hollow',
            [((SOLE-v)*UNIT,(x-origin)*UNIT,y*UNIT,rx*UNIT,ry*UNIT)
             for v,x,y,rx,ry in neck],m['body'],56,3)
    trace('Planes of the nasal bridge',[(240,0,88,10,12),(247,0,91,16,15),
          (256,0,99,19,17),(265,0,105,19,16.5),(277,0,115,16,14),
          (292,0,126.5,12.7,12.2),(304,0,135,12,11),(311,0,141,10,10),
          (312,0,146,7,8)],m['body'])
    for sign in (-1,1):
        lobe('Masseter muscle',252,sign*10,112,(18,11,19))
        trace('Lower jaw and muzzle',[(256,sign*8,119,10,8),(267,sign*9,124,9.5,8),
              (284,sign*7,135,8.5,7.8),(299,sign*6,145,7.5,7.2),
              (308,sign*5,150,6.1,6.4)],m['body'])
        lobe('Fleshy nostril wing',308,sign*6.7,141,(10,7.0,10.5))
    trace('Crest beneath the mane',[(241,0,80,7,13),(226,0,81,10,18),(213,0,89,12,20),
          (204,0,103,10,20),(197,0,120,10,18),(189,0,137,10,17),
          (184,1,153,9,16),(176,2,170,7,12),(178,3,180,4,8)],m['body'])
    solids=list(set(bpy.context.scene.objects)-before)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in solids:obj.select_set(True)
    body=solids[0];bpy.context.view_layer.objects.active=body;bpy.ops.object.join()
    body.data.remesh_voxel_size=.0037;bpy.ops.object.voxel_remesh()
    polish=body.modifiers.new('Polish the cheek into the jaw','SMOOTH')
    polish.factor=.62;polish.iterations=8;bpy.ops.object.modifier_apply(modifier=polish.name)
    for face in body.data.polygons:face.use_smooth=True
    body.name='Modellé of the cheek, nose and throat'
    bpy.context.view_layer.update()
    def surface(x,v,side,fallback=0):
        hit,p,_,_=body.ray_cast(pos(x-origin,side*90,v),Vector((0,-side,0)))
        return p.y/UNIT if hit else side*fallback
    for side in (-1,1):
        y=surface(269,101,side)
        oval('Raised orbital bone',269-origin,y-side*2.7,101,(7.3,4.2,5.7),m['body'])
        oval('Almond eye',269-origin,y+side*.65,101,(4.25,2.65,3.8),m['eye'])
        for line,mat in [([(259,101,1),(264,96.9,2.4),(270,96,2.3),(274.3,98,1.9),(277,100.2,.7)],m['body']),
                         ([(262.6,103.1,.7),(267,105,1.2),(271.7,104.7,1.0),(274,103,.4)],m['body']),
                         ([(292,138,.5),(298,145,1.2),(306,150,1.25),(312,150,.7)],m['inset'])]:
            trace('Modelled eyelid or lip',[(x,surface(x,v,side)+side*.6,v,w,w) for x,v,w in line],mat)
        x,v=311,139.5;y=surface(x,v,side)
        oval('Soft nostril rim',x-origin,y-side*.5,v,(5.6,3.3,6.3),m['body'])
        oval('Deep oval nostril',x-origin,y+side*1.1,v,(3.7,2.5,4.7),m['eye'])
        # Two separate hollow pinnae. The front rim rolls around a concave bowl.
        shift=7 if side>0 else -6
        rings=[]
        for x,v,width,depth,basin in [(250,87,6.6,4,0),(251,82,8.5,5,3.8),
                (251,76,9.4,5.4,7),(251.7,69,7.8,5,6.9),(253,61,4.9,3.6,5),
                (254,53,2.1,2.2,1.8),(254.6,50,.65,.65,0)]:
            ring=[]
            for i in range(32):
                a=i*TAU/32
                u=width*math.sin(a)
                n=depth*math.cos(a)-basin*max(0,math.cos(a))**2.5
                ring.append(pos(x+shift-origin+.885*u+.465*n,
                                side*(8-.465*u+.885*n),v+(3 if side>0 else 0)))
            rings.append(ring)
        ear=skin('Rolled pinna with a carved inner bowl',rings,m['body'])
        ear.data.materials.append(m['earInset'])
        for face in ear.data.polygons:
            band,index=divmod(face.index-1,32)
            if 1<=band<=4 and math.cos((index+.5)*TAU/32)>.53:
                face.material_index=1
        solid=bmesh.new()
        solid.from_mesh(ear.data)
        bmesh.ops.recalc_face_normals(solid,faces=list(solid.faces))
        solid.to_mesh(ear.data)
        solid.free()
        locks=[
          [(242,77,2),(233,75,5),(222,79,6),(212,85,5),(204,88,1)],
          [(238,79,2),(225,81,5.2),(213,88,7),(202,96,6),(190,99,2.4),(184,102,.6)],
          [(225,85,1.4),(213,91,5.2),(205,103,6.7),(196,110,6.3),(186,115,3.7),(180,121,.7)],
          [(213,99,1),(205,110,4.7),(199,123,6.5),(191,130,6.7),(180,136,4.3),(174,144,.7)],
          [(203,119,1),(198,132,5.4),(190,143,6.4),(180,151,5.8),(172,160,1)],
          [(196,138,1),(191,150,4.4),(184,162,5.8),(176,172,4.5),(175,179,.8)]]
        for lock in locks:
            trace('Overlapping carved mane lock',[(x,surface(x,v,side,10)-side*1.5,v,w,max(.8,w*.67)) for x,v,w in lock],m['mane'])
        trace('Forelock at the poll',[(243,side*8,78,1,2),(253,side*10,78,4.5,4),
             (262,side*9,83,4.4,4.3),(268,side*8,90,2.8,2.5),(271,side*7,94,.6,.9)],m['mane'])
    for obj in set(bpy.context.scene.objects)-before:
        obj.parent=root
        obj.name=root.name+' / '+obj.name


def horse_foot(root,m):
    support=turned('Lacquered socket of the French horn',
                   [(322,44),(321.5,50),(319,51),(308,50),(305,48),
                    (302,42),(301,34),(298,30),(296,27)],m['body'],depth=.84)
    root.data=support.data
    bpy.data.objects.remove(support,do_unlink=True)


def swan(m,sign,body):
    cast('Swan bill',[(sign*75.8,0,70.5,3.8,4.4),(sign*77,0,76,3.2,3.5),
         (sign*79.2,0,83,1.4,1.6),(sign*81,0,88,.48,.55)],m['beak'])
    bpy.context.view_layer.update()
    def surface(x,v,side):
        hit,p,_,_=body.ray_cast(pos(sign*x,side*90,v),Vector((0,-side,0)))
        return p.y/UNIT if hit else 0
    for side in (-1,1):
        y=surface(74,67,side)
        oval('Eye of the swan',sign*74,y,67,(1.9,1.8,2.5),m['eye'])
        feathers=[[(51,117,.8),(58,130,4.3),(65,142,7.1),(75,151,6.6),(81,161,.8)],
                  [(56,128,1),(62,144,5.4),(70,156,7.4),(82,167,6.1),(88,180,.7)],
                  [(59,145,1),(68,160,6.2),(77,176,7.8),(87,188,5.2),(92,199,.7)],
                  [(65,162,1),(72,179,6.4),(82,195,7.6),(87,209,5.1),(87,221,.7)]]
        for feather in reversed(feathers):
            points=[(sign*x,surface(x,v,side)+side*.7,v,w,max(.8,w*.66)) for x,v,w in feather]
            cast('Overlapping feather with lifted shoulder and pointed end',points,m['body'])


def queen(m,wood):
    turned('Waisted plinth of the swan lyre',[(323,54),(322,57),(314,57),(311,54),
           (306,49),(299,44),(296,45),(294,48),(291,47),(289,44),(286,39),(282,36)],
           m['body'],depth=.73)
    # A thin walnut soundbox, with a different curvature across its two faces.
    rings=[]
    for depth,scale in [(3,.88),(5,.975),(7,1),(18,1),(21,.975),(23,.9)]:
        rings.append([pos(47*scale*math.cos(a),depth,249+43*scale*math.sin(a))
                      for a in (i*TAU/72 for i in range(72))])
    soundbox=skin('Laminated walnut soundbox',rings,wood)
    uv=soundbox.data.uv_layers.new(name='Walnut across the grain')
    for loop in soundbox.data.loops:
        p=soundbox.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(.5+p.x/(UNIT*98),.5+(p.z/UNIT-(SOLE-249))/90)
    trace=[(0,0,281,18.3,20),(16,0,279.7,18.5,20),(34,0,272,18.8,20),
           (51,0,261,20,20),(64,1,244,20.5,20),
           (72,1,225,19,19),(78,1,200,18.3,19),(78,2,177,17.4,18.3),(72,2,153,16,17),
           (62,2,130,13,14),(51,2,108,9.8,11),(45,2,87,7.3,8.2),(46,2,70,6.8,7.4),
           (52,1,59,6.2,6.8),(60,0,56.5,6.4,6.8),(68,0,59,8.3,7.7),
           (74,0,65,7.7,7.0),(76,0,72,5.6,5.8),(75.8,0,76,3.4,4)]
    both=[(-x,y,v,w,d) for x,y,v,w,d in reversed(trace[1:])]+trace
    body=cast('Single carved cradle rising into two swan necks',both,m['body'])
    for sign in (-1,1):
        swan(m,sign,body)
    wire('Lyre crossbar seated between the necks',[(-47,-3,93,4.5),(0,-3,93,4.5),(47,-3,93,4.5)],m['metal'])
    for x in (-20.7,-6.9,6.9,20.7):
        wire('Round drawn brass string',[(x,-6,91,2),(x,-7,144,2.05),(x,-8,190,2.05),(x,-8,243,2)],
             m['metal'])
        oval('String tuning collar',x,-3,92.5,(3.4,6.7,7.2),m['metal'])
        oval('String bridge pin',x,-6.5,243,(4.9,5.9,6),m['metal'])


def king(m):
    for sign in (-1,1):
        turned('Carillon pillar with turned collars',[(322,15),(320,16),(306,16),(304,13),
            (301,13),(299,10),(292,8),(290,10),(285,9.8),(283,6),(211,5.2),(208,7.6),
            (204,8.3),(201,7.7),(199,5.3),(132,5.1),(128,8),(124,8.8),(121,8.2),(118,5.8)],
            m['metal'],x=sign*61)
    arch=[(61*math.cos(a),0,120-62*math.sin(a),5.5) for a in (i*math.pi/40 for i in range(41))]
    wire('One bent brass arch',arch,m['metal'])
    turned('Crown ferrule',[(69,7),(66,10),(62,8),(57,10),(54,16),(50,19),
           (47.5,18.5),(46,12)],m['metal'])
    for sign in (-1,1):
        wire('Open trefoil lobe',[(sign*5,0,48,3.5),(sign*13,0,40,4.2),(sign*21,0,34,4),
             (sign*22,0,26,3.7),(sign*18,0,23,4),(sign*12,0,25,4.2),(sign*9,0,33,3.6)],m['metal'])
    wire('Central loop of the crown',[(0,1.4,49,3.7),(-4.3,1.4,35,3.7),(-8.1,1.4,22,3.7),
         (-7.1,1.4,14,3.7),(-1,1.4,9,3.8),(5.5,1.4,12,3.7),(8,1.4,18,3.7),
         (6.6,1.4,28,3.7),(.6,1.4,43,3.6)],m['metal'])
    oval('Central polished orb over the two pierced lobes',0,1,16.5,(9.8,9.8,10.7),m['metal'])
    wire('Fixed upper suspension',[(0,0,58,3.5),(0,0,74,3.2),(0,0,91,3.9)],m['metal'])
    wire('Cantilever for the lower bell',[(60,1,197,4.2),(48,1,195,4.6),(36,1,180,4.5),
         (23,1,181,4.3),(4,1,186,4.5),(-6,1,187,4.8)],m['metal'])
    for x,y,v,r in [(36,1,180,6.6),(-6,1,186.5,7.7),(0,0,76,6.2)]:
        oval('Pivot at the suspension',x,y,v,(r,r,r),m['metal'])
    for crown,mouth,r in [(87,155,44.5),(202,279,51)]:
        turned('Bell headstock',[(crown+4,11),(crown,12),(crown-3,9),(crown-5,6)],m['metal'])
        if crown==202:
            wire('Lower suspension',[(-6,1,186,3.6),(-4,1,192,3.3),(0,1,200,3.6)],m['metal'])
        bell('Hollow carillon bell',(0,0),crown,mouth,r,m)
        wire('Clapper pivot inside bell',[(0,0,crown+10,2.1),(0,-2,mouth-14,2.3),(0,-4,mouth+3,2.9)],m['metal'])
        oval('Separate bell tongue',0,-4,mouth+4,(7,7,8.2),m['metal'])


def mount(root,kind,materials,wood):
    """Keep the original root and fitted walnut sole; install actual cast bodies."""
    for child in list(root.children):
        if not child.name.endswith('_walnut_plinth'):
            bpy.data.objects.remove(child,do_unlink=True)
    before=set(bpy.context.scene.objects)
    if kind=='queen':queen(materials,wood)
    else:{'pawn':pawn,'bishop':bishop,'king':king}[kind](materials)
    bodies=sorted(set(bpy.context.scene.objects)-before,key=lambda obj:obj.name)
    for body in bodies:
        solid=bmesh.new()
        solid.from_mesh(body.data)
        bmesh.ops.recalc_face_normals(solid,faces=list(solid.faces))
        solid.to_mesh(body.data)
        solid.free()
    anchor=next((part for part in bodies if part.location.length==0 and part.scale[:]==(1,1,1)),bodies[0])
    root.data=anchor.data
    bpy.data.objects.remove(anchor,do_unlink=True)
    for part in bodies:
        if part is anchor:continue
        part.parent=root
        part.name=root.name+' / '+part.name
