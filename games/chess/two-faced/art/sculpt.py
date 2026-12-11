"""Model the paired porcelain cameos of Janus. Run inside Blender 4.3 or later.

Axes in the workshop: Z is up and the concept camera looks from −Y. All
measurements are in board-cell units. Every rank is modelled on its own foot.
"""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True

TAU = math.tau
C, S = math.cos, math.sin
ART = Path(__file__).resolve().parent
ROLES = ('pawn', 'knight', 'bishop', 'rook', 'queen', 'king')


def clay(name, hex_colour, roughness, metallic=0, coat=.22):
    rgb = [int(hex_colour[i:i+2], 16)/255 for i in (0, 2, 4)]
    linear = [(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4) for v in rgb]
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*linear, 1)
    material.use_nodes = True
    surface = material.node_tree.nodes.get('Principled BSDF')
    for setting, value in (('Base Color', (*linear, 1)), ('Roughness', roughness),
                           ('Metallic', metallic), ('Coat Weight', coat), ('Coat Roughness', .20)):
        surface.inputs[setting].default_value = value
    return material


def smooth_points(points, count=3):
    """Catmull-Rom interpolation; preserve hand-drawn end and corner stations."""
    samples = []
    for i, current in enumerate(points[:-1]):
        p0, p1, p2, p3 = (Vector(points[j]) for j in (max(0,i-1), i, i+1, min(len(points)-1,i+2)))
        for j in range(count):
            t = j/count
            samples.append((2*p1 + (-p0+p2)*t + (2*p0-5*p1+4*p2-p3)*t*t + (-p0+3*p1-3*p2+p3)*t**3)*.5)
    return samples + [Vector(points[-1])]


def mesh(name, verts, faces, mat, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for p in data.polygons:
        p.use_smooth = smooth
    return obj


def skin(name, rings, mat, smooth=True, closed=False):
    """Join successive sections. A closed profile surrounds a genuine hollow."""
    n = len(rings[0])
    faces = [] if closed else [tuple(reversed(range(n)))]
    for j in range(len(rings) if closed else len(rings) - 1):
        next_ring = (j + 1) % len(rings)
        for i in range(n):
            following = (i + 1) % n
            faces.append((j*n+i, j*n+following, next_ring*n+following, next_ring*n+i))
    if not closed:
        faces.append(tuple(range((len(rings)-1)*n, len(rings)*n)))
    return mesh(name, [v for ring in rings for v in ring], faces, mat, smooth)


def lathe(name, profile, mat, n=52, yscale=1, center=(0,0), closed=False):
    rings = [[(center[0]+max(.0003,r)*C(i*TAU/n), center[1]+max(.0003,r)*S(i*TAU/n)*yscale,z)
              for i in range(n)] for z,r in profile]
    return skin(name,rings,mat,closed=closed)


def ball(name, center, radii, mat, n=28, bands=14, tilt=0):
    rings=[]
    for j in range(bands+1):
        a = -.5*math.pi+math.pi*(j+.005)/(bands+.01)
        ring=[]
        for i in range(n):
            u,v,w = C(a)*C(i*TAU/n)*radii[0], C(a)*S(i*TAU/n)*radii[1], S(a)*radii[2]
            ring.append((center[0]+u*C(tilt)-w*S(tilt),center[1]+v,center[2]+u*S(tilt)+w*C(tilt)))
        rings.append(ring)
    return skin(name,rings,mat)


def stem(name, path, mat, radius=.008, samples=4, sides=8):
    """Variable-width lost-wax wire or tapered relief bead."""
    points = [(*q, radius) if len(q)==3 else q for q in path]
    curve=smooth_points(points,samples)
    rings=[]
    for j,p in enumerate(curve):
        tangent=Vector(curve[min(j+1,len(curve)-1)][:3])-Vector(curve[max(0,j-1)][:3])
        tangent.normalize()
        guide=Vector((0,1,0)) if abs(tangent.y)<.85 else Vector((1,0,0))
        side=tangent.cross(guide).normalized()
        normal=tangent.cross(side).normalized()
        v=Vector(p[:3]);r=max(.0004,p[3])
        rings.append([v+r*(C(i*TAU/sides)*side+S(i*TAU/sides)*normal) for i in range(sides)])
    return skin(name,rings,mat)


def section(name,stations, mat, n=36, interp=3):
    """Horizontal oval sections (z, x, y, x-radius, y-radius)."""
    return skin(name,[[(x+max(.0004,rx)*C(i*TAU/n),y+max(.0004,ry)*S(i*TAU/n),z)
                       for i in range(n)] for z,x,y,rx,ry in stations] if interp==1 else
        [[(x+max(.0004,rx)*C(i*TAU/n),y+max(.0004,ry)*S(i*TAU/n),z) for i in range(n)]
         for (z,x,y),(rx,ry) in zip(smooth_points([row[:3] for row in stations],interp),
                                    smooth_points([row[3:] for row in stations],interp))],mat)


def foot(r,p):
    body,gold,shade=p['body'],p['gold'],p['shade']
    lower=[(.000,.88),(.004,.95),(.009,.98),(.015,1),(.021,1),(.028,.985),(.032,.965),
           (.038,.952),(.043,.929),(.048,.919),(.056,.92),(.060,.935),(.066,.948),
           (.080,.955),(.100,.946),(.120,.921),(.136,.878),(.146,.817),(.149,.746)]
    lathe('Low wheel-thrown plinth',[(z,r*k) for z,k in lower],body)
    lathe('Lower champagne foot rail',[(.012,r*.986),(.015,r),(.020,r*1.004),(.025,r*.996),(.028,r*.98)],gold)
    lathe('Incised plum slip',[(.033,r*.967),(.034,r*.973),(.040,r*.961),(.045,r*.933)],shade)
    lathe('Upper gilded rail around the porcelain seat',
          [(.141,r*.80),(.147,r*.846),(.153,r*.839),(.158,r*.76),
           (.157,r*.727),(.149,r*.711),(.143,r*.726)],gold,closed=True)


def mantle(p, radius, height, shoulder=0, inlay=False):
    """Four repoussé panels flowing out of a cusped foot into a standing collar."""
    profile=[(0,.99),(.05,.94),(.17,.70),(.31,.53),(.47,.45),
             (.60,.44),(.73,.48),(.85,.58),(.94,.73),(1,.87)]
    curve=smooth_points(profile,4)
    def surface(t,r,a):
        # The side elevations rise to the two shoulders; the split in front
        # and behind exposes the central colour of the lining.
        side=abs(C(a))
        ridge=(.5+.5*C(4*(a+.19*S(t*math.pi))))**2
        rr=radius*r*(.91+.09*ridge)
        return rr*C(a),rr*S(a)*.90,.153+height*t+shoulder*(t**2.2)*side**1.4
    n=72
    skin('Swept fluted porcelain core',[[surface(t,r,i*TAU/n) for i in range(n)] for t,r in curve],p['body'])
    for side in (-1,1):
        for face in (-1,1):
            # Each outside raised lamina turns inward at the waist, then rolls
            # out again under its shoulder. Width and relief diminish at its end.
            field=[];left=[];right=[]
            for t,r in curve:
                start=(.045 + .90*S(math.pi*t)**.86 + .15*t)
                end=1.53-.09*S(math.pi*t)
                row=[]
                for i in range(19):
                    u=i/18
                    a=start+(end-start)*u
                    x,y,z=surface(t,r,math.atan2(face*C(a),side*S(a)))
                    bulge=1+.095*S(math.pi*u)**.7*(.6+.4*S(math.pi*t))
                    z+=.018*S(math.pi*u)**.75
                    row.append((x*bulge,y*bulge,z))
                field.append(row)
                left.append((*row[0],.005+.002*S(t*math.pi)))
                right.append((*row[-1],.0018))
            # A rolled edge, the slightly raised middle and the shadow at its
            # foot remain visible as the real-time camera passes the profile.
            verts=[v for row in field for v in row]
            faces=[(j*19+i,j*19+i+1,(j+1)*19+i+1,(j+1)*19+i) for j in range(len(field)-1) for i in range(18)]
            mesh('Double-curved acanthus panel',verts,faces,p['accent'] if inlay else p['body'])
            stem('Gilt fold along panel',left,p['gold'],samples=1)
            for k in range(3):
                path=[]
                for i in range(22):
                    t=i/21
                    # shell-like acanthus lobes stand directly on the plinth
                    u=.11+.85*t; a= u*math.pi/2
                    rad=radius*(.94-.25*S(math.pi*t))*(1-.055*k)
                    x=side*rad*S(a);y=face*rad*C(a)*.93
                    z=.157 + (.029+.024*k)*S(math.pi*t) + .008*k
                    path.append((x,y,z,.0025+.002*S(math.pi*t)))
                stem('Chased fan at foot',path,p['gold'] if k==0 else p['soft'],samples=1)
    return .153+height


def double_scroll(p,r,height):
    """Joined baroque volutes; each hollow runs through the mantle front to back."""
    # The outer edge folds back downward at the shoulder. The inner edge
    # returns to the central axis, enclosing a real narrow lancet of air.
    rows=[(.15,.024,.84,.64),(.18,.034,.95,.62),(.23,.044,.74,.57),
          (.31,.063,.57,.45),(.38,.071,.56,.39),(.43,.076,.63,.40),
          (.48,.082,.75,.44),(.53,.095,.85,.48),(.56,.112,.88,.48),
          (.585,.146,.83,.44),(.61,.204,.72,.37),(.642,.283,.53,.27),
          (.665,.348,.365,.13)]
    hh=height/.515
    def station(row):
        z,inner,outer,depth=row
        return (.15+(z-.15)*hh,inner*r,outer*r,depth*r)
    for sign in (-1,1):
        for face in (-1,1):
            # Paired leaves have a convex broad face with chased arrises.
            verts=[];edgel=[];edger=[]
            for z,inner,outer,depth in (station(row) for row in smooth_points(rows,4)):
                width=(outer-inner)*.5;x0=(inner+outer)*.5
                t=(z-.15)/height
                y0=.095*math.sin(math.pi*t)
                ring=[]
                for j in range(32):
                    a=j*TAU/32;u=C(a)
                    x=x0+width*u
                    y=y0 + depth*(.27+.68*S(a)) + .014*math.cos(3*a)*math.sin(t*math.pi)
                    ring.append((sign*x,face*y,z))
                verts.append(ring)
                edgel.append((sign*(x0+width*.73),face*(y0+depth*.75),z,.002+.003*math.sin(math.pi*t)**2))
                edger.append((sign*(x0-width*.74),face*(y0+depth*.75),z,.002+.002*math.sin(math.pi*t)**2))
            skin('Rolled Janus shoulder leaf',verts,p['body'])
            stem('Gilt arris of outer shoulder',edgel,p['gold'],samples=1)
            stem('Gilt arris around open fold',edger,p['gold'],samples=1)
    # Centre of the double scroll joins at either end of the opening. Use
    # sculpted radial flutes to carry the light into the lower acanthus fan.
    section('Narrow hollow-backed pleat',[(.145,0,0,r*.91,r*.77),(.168,0,0,r*.82,r*.74),
        (.22,0,0,r*.48,r*.57),(.30,0,0,r*.18,r*.42),(.38,0,0,r*.10,r*.36),
        (.15+.57*height,0,0,r*.08,r*.34),(.15+.81*height,0,0,r*.16,r*.37),
        (.15+height,0,0,r*.34,r*.43)],p['body'])
    for face in (-1,1):
        for sign in (-1,1):
            for i in range(3):
                path=[]
                for j in range(23):
                    t=j/22;u=t*math.pi/2
                    reach=r*(.94-.19*i)
                    x=sign*reach*S(u); y=face*r*(.84*C(u)+.03)
                    z=.151+.012*i+.054*S(math.pi*t)*(1+.18*i)
                    path.append((x,y,z,.003+.003*S(math.pi*t)))
                stem('Gilded basal shell fan',path,p['gold'] if i!=1 else p['soft'],samples=1)

def pawn(p):
    foot(.253,p)
    stations=[(.147,.01,.092),(.163,.005,.108),(.211,.005,.134),(.279,0,.172),
              (.345,-.002,.182),(.408,-.003,.168),(.466,-.006,.139),(.527,-.004,.095),
              (.573,.002,.058),(.608,.012,.030),(.631,.026,.008),(.637,.031,.001)]
    curve=smooth_points(stations,4);n=64
    def bud(t,a):
        z,x,r=t
        f=(z-.147)/.49
        phase=(-.85+1.49*S(math.pi*f-.61))
        angle=a+phase
        d=1-.142*math.exp(-((C(a)/.27)**2))+.071*S(2*a+.55)
        return x+r*d*C(angle),r*.89*d*S(angle),z
    ob=skin('Two interlocking porcelain cotyledons',[[bud(q,i*TAU/n) for i in range(n)] for q in curve],p['body'])
    ob.data.materials.append(p['accent'])
    # Build actual raised seams at the two joins in the sculpt, front and reverse.
    for j in range(len(curve)-1):
        for i in range(n):
            if i>=3*n//4 or i<n//4:
                ob.data.polygons[1+j*n+i].material_index=1
    for a in (-math.pi/2,math.pi/2):
        pts=[(*bud(q,a), .006+.006*S(max(0,(q[0]-.147)/.49)*math.pi)**2) for q in curve]
        stem('Folded gilt bud edge',pts,p['gold'],samples=1)
    lathe('Bud collar',[(.145,.116),(.152,.128),(.158,.129),(.163,.123)],p['gold'])


def folded_mitre_stem(p):
    """Raised side leaves climb from the plinth to the two porcelain flames."""
    def surface(t, angle):
        c, sn=C(angle), S(angle)
        pull=S(math.pi*t)
        rx=.260*(1-t)+.218*t-.128*pull
        ry=.226*(1-t)+.116*t-.074*pull
        shoulder=abs(c)**2.1
        z=.152+.180*t+.303*t**1.65*shoulder
        convex=1+.026*pull*C(4*angle)
        return (rx*c*convex,ry*sn*convex,z)

    n=72
    rings=[[surface(j/28,i*TAU/n) for i in range(n)] for j in range(29)]
    for scale,depth in ((.965,.005),(.91,.017),(.62,.10),(.25,.235),(.015,.31)):
        ring=[]
        for i in range(n):
            angle=i*TAU/n
            x,y,z=surface(1,angle)
            ring.append((x*scale,y*scale,z-depth*(.31+.69*abs(C(angle))**2)))
        rings.append(ring)
    skin('Continuous rising mandorla stem',rings,p['body'])
    for side in (-1,1):
        for face in (-1,1):
            patch=[]
            edge=[]
            for j in range(31):
                u=j/30
                angle=math.atan2(face*S(u*math.pi/2),side*C(u*math.pi/2))
                tip=.05+.94*(1-u)**1.50
                row=[]
                for k in range(12):
                    t=.01+(tip-.01)*k/11
                    x,y,z=surface(t,angle)
                    swell=1.008+.035*S(math.pi*k/11)*S(math.pi*u)
                    row.append((x*swell,y*swell,z+.0015))
                patch.append(row)
                x,y,z=row[-1]
                edge.append((x*1.012,y*1.012,z+.002,.003+.003*S(math.pi*u)))
            mesh('Sage porcelain folded into the lower mitre',[v for row in patch for v in row],
                 [(j*12+k,j*12+k+1,(j+1)*12+k+1,(j+1)*12+k)
                  for j in range(30) for k in range(11)],p['accent'])
            stem('Gilt seam tracing the whole rising fold',edge,p['gold'],samples=1)
    lip=[(*surface(1,i*TAU/n),.0045) for i in range(n+1)]
    stem('Fine rim around the folded collar',lip,p['gold'],samples=1)


def fired_mitre_inlay(p, surfaces):
    """Raise the four glazed leaves directly from the surface of the fired body."""
    from mathutils.bvhtree import BVHTree
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    trees=[BVHTree.FromObject(obj,deps) for obj in surfaces if obj.type=='MESH']
    outline=smooth_points([(.158,.228,.247),(.184,.180,.222),(.238,.124,.180),
                           (.304,.080,.141),(.380,.060,.113),(.440,.077,.124),
                           (.506,.117,.158),(.560,.165,.191),(.607,.200,.216),
                           (.632,.218,.221)],4)
    for side in (-1,1):
        for face in (-1,1):
            rows=[]
            for j,(z,inner,outer) in enumerate(outline):
                t=j/(len(outline)-1)
                row=[]
                for k in range(13):
                    u=k/12
                    x=side*(inner+(outer-inner)*u)
                    origin=Vector((x,face,z))
                    hits=[tree.ray_cast(origin,(0,-face,0),1) for tree in trees]
                    depths=[face*point.y for point,_,_,_ in hits if point is not None]
                    y=max(depths,default=.034)+.0025+.007*S(math.pi*u)*S(math.pi*t)
                    row.append((x,face*y,z))
                rows.append(row)
            mesh('Embossed celadon flame in the mitre stem',[v for row in rows for v in row],
                 [(j*13+k,j*13+k+1,(j+1)*13+k+1,(j+1)*13+k)
                  for j in range(len(rows)-1) for k in range(12)],p['accent'])
            for k in (0,-1):
                line=[(x,face*(abs(y)+.002),z,.0051 if k==0 else .0027)
                      for x,y,z in (row[k] for row in rows)]
                stem('Gilt arris fired into the mitre leaf',line,p['gold'],samples=1)


def bishop(p):
    previous=set(bpy.context.collection.objects)
    foot(.301,p)
    folded_mitre_stem(p)
    # Opposing flame-shaped leaves. Their centre gap is a true through opening.
    shape=[(.167,.140,.107,.116),(.207,.114,.091,.102),(.30,.091,.060,.094),
           (.405,.086,.041,.086),(.49,.103,.038,.086),(.56,.145,.039,.096),
           (.64,.177,.042,.101),(.70,.178,.043,.098),(.77,.164,.043,.086),
           (.849,.134,.045,.080),(.929,.095,.041,.065),(1.003,.052,.033,.052),
           (1.061,.026,.022,.034),(1.092,.014,.013,.024),(1.106,.006,.003,.008)]
    # Teardrop-shaped aperture: broader cheeks at the equator and a pinched,
    # heavy summit. Keep real thickness in both side elevations.
    # The broad lens leaves two narrow daylight windows on either side.
    shape=[(z,x+.030*S(math.pi*min(1,max(0,(z-.36)/.75))),
            w*(1.64 if z>.53 else 1.10),d*1.37) for z,x,w,d in shape]
    # Stem ends at the lower point of the mandorla; trim artistically left and right.
    for side in (-1,1):
        section('Split ivory leaf of the mitre',[(z,side*x,0,w,d) for z,x,w,d in shape],p['body'])
        for face in (-1,1):
            path=[(side*(x-.77*w),face*d*.64,z,.0090 if z<1.0 else .0057) for z,x,w,d in shape[3:]]
            stem('Burnished inner leaf edge',path,p['gold'])
    fired_mitre_inlay(p,set(bpy.context.collection.objects)-previous)
    ball('Suspended celadon lens',(0,0,.642),(.108,.076,.113),p['gem'],48,28)
    for face in (-1,1):
        # The thin bezel follows the equator of the biconvex glaze, leaving the glass exposed.
        rim=[(.106*C(a*TAU/64),face*.021,.642+.110*S(a*TAU/64)) for a in range(65)]
        stem('Champagne bezel around the celadon lens',rim,p['gold'],.0035,samples=1)
    for side in (-1,1):
        stem('Concealed lens seating',[(side*.086,0,.642),(side*.132,0,.642),(side*.162,0,.65)],p['gold'],.014)


def knight(p):
    """Janus horses, traced on the original at its measured plinth diameter."""
    import bmesh
    from mathutils.bvhtree import BVHTree

    foot(.324,p)
    double_scroll(p,.30,.298)
    sys.path.insert(0,str(ART))
    from equine_glaze import slip
    def equine(small, porcelain, hair):
        # The study coordinates are measured on the enlarged crop of concept.png
        # (404 × 506 px at original offset 304,149, enlarged to 646 × 810).
        # A satin ground preserves small concavities beneath the glossy glaze.
        porcelain=porcelain.copy()
        porcelain.name += ' · hand-burnished horse'
        surface_node=porcelain.node_tree.nodes.get('Principled BSDF')
        surface_node.inputs['Roughness'].default_value=.30 if small else .29
        surface_node.inputs['Coat Weight'].default_value=.22
        # Match the oxide glaze on the adjoining small eyelids, pinnae and
        # nasal folds. Preserve the same two ceramic editions at playing size.
        local_parts=set(bpy.context.scene.objects)
        unit=.00148
        sx,sy,sz=(-.675,.74,.735) if small else (1.,1.,1.)
        ox,oy,oz=(449.,149.,-21.) if small else (0.,0.,0.)
        def point(x,y,d):
            if small:
                # The foreground horse bows from the poll; the large horse
                # carries its forehead more upright. Keep the footing fixed.
                turn=max(0.,min(1.,(x-380.)/126.))
                y+=17.*turn*turn*(3.-2.*turn)*max(0.,min(1.,(445.-y)/90.))
            return Vector(((ox+sx*x-316)*unit,(oz+sy*d)*unit,.40+(445-oy-sz*y)*unit))
        def bell(u):
            return math.exp(-u*u)
        def field(x,y,cx,cy,dx,dy):
            return bell((x-cx)/dx)*bell((y-cy)/dy)
        def chain(keys):
            return smooth_points(keys,4)
        neck=[
            (514,347,380,28),(494,315,411,45),(473,290,451,65),(454,271,476,76),
            (438,267,490,83),(421,268,495,87),(400,288,480,88),
            (374,288,460,85),(343,269,440,79),(315,260,425,75),
            (285,255,424,75),(252,259,437,78),(218,267,448,79),
            (185,281,461,74),(153,303,472,67),(125,326,478,62),
            (102,354,480,55),(85,381,473,42),(79,408,455,22),
        ]
        def neck_relief(x,y):
            t=(y-258)/168
            outer=305-26*C(t*2.7)+33*t
            deep=371-31*C((t-.05)*2.5)+41*t
            return (17.3*bell((x-outer)/22)*bell((y-280)/140)
                - 10.3*bell((x-(outer+28))/14)*bell((y-278)/121)
                + 19.6*bell((x-deep)/23)*bell((y-324)/111)
                - 9.0*bell((x-(deep+29))/13)*bell((y-332)/82)
                + 17.5*field(x,y,424,419,46,32))
        rings=[]
        if small:
            # Tuck the smaller shoulder under the near-side gilded volute.
            neck=[(y-(max(0.,y-380.)*.26),l+(max(0.,y-390.)*.12),
                   r-(max(0.,y-390.)*.40),width) for y,l,r,width in neck]
        for y,left,right,depth in chain(neck):
            row=[]
            for k in range(84):
                a=k*TAU/84; x=(left+right)*.5+(right-left)*.5*C(a)
                breadth=depth+neck_relief(x,y)*abs(S(a))**2
                row.append(point(x,y,breadth*S(a)))
            rings.append(row)
        base=skin('Sternomandibular, splenius and shoulder',rings,porcelain)
        # Each station records the actual brow and jaw outline, down to the
        # chin. Breadth varies independently from the height seen in profile.
        skull=[
            (334,144,191,28),(350,116,216,49),(371,102,230,62),
            (395,91,246,74),(423,82,256,80),(445,75,260,80),
            (464,73,257,73),(480,76,254,66),(495,82,260,61),
            (511,96,272,60),(523,110,282,58),(540,131,292,56),
            (551,147,307,56),(559,160,322,59),(569,173,328,61),(578,189,328,61),(586,199,319,56),
            (595,210,320,58),(608,232,309,55),(618,250,302,46),
            (624,263,293,33),(626,275,285,15),
        ]
        eye_x,eye_y=(524.,161.) if small else (513.,161.)
        def facial_relief(x,y):
            rod=199.+.98*(x-528.)
            def along(ax,ay,bx,by,length,width):
                u=max(0.,min(1.,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2)))
                dist=math.hypot(x-ax-(bx-ax)*u,y-ay-(by-ay)*u)
                return S(math.pi*u)**.65*bell(dist/width)*length
            planes=(along(389,160,452,245,12,23)
                    +along(466,168,526,249,10,12)-along(470,182,511,239,9,10)
                    +along(506,245,578,308,13,13)-along(513,259,573,310,9,7)
                    +along(522,240,605,275,9,10))
            return (planes+30*field(x,y,423,199,54,49) + 10*field(x,y,428,230,41,23)
                - 22*field(x,y,482,209,22,32)
                + 12*field(x,y,478,177,22,12) - 6*field(x,y,464,245,21,17)
                + 11*bell((y-rod)/10)*bell((x-539)/42)
                + 19*field(x,y,eye_x-17,eye_y-21,35,13)
                + 9*field(x,y,eye_x+12,eye_y-7,17,13)
                - 13*field(x,y,eye_x,eye_y,23,14)
                + 9*bell((x-eye_x-8-.62*(y-eye_y))/8)*bell((y-eye_y-36)/34)
                - 8*field(x,y,559,242,22,18)
                + 14*field(x,y,576,271,26,23) + 10*field(x,y,557,309,16,16)
                - 17*field(x,y,598,281,11,15)
                - 12*bell((y-(305+.55*(x-561)))/5.5)*bell((x-563)/29))
        rings=[]
        for x,top,bottom,depth in chain(skull):
            row=[]
            for k in range(96):
                a=k*TAU/96; y=(top+bottom)*.5+(bottom-top)*.5*S(a)
                v=C(a); breadth=depth+facial_relief(x,y)*abs(v)**2
                row.append(point(x,y,math.copysign(abs(v)**.83,v)*breadth))
            rings.append(row)
        head=skin('Masseter and facial planes wrapping the muzzle',rings,porcelain)
        bpy.ops.object.select_all(action='DESELECT')
        for shell in (base,head):
            bm=bmesh.new();bm.from_mesh(shell.data)
            bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(shell.data);bm.free()
            shell.select_set(True)
        bpy.context.view_layer.objects.active=base
        bpy.ops.object.join()
        bust=bpy.context.object
        bust.name='Hand-modelled cheek, head and neck'
        bust.data.remesh_voxel_size=.0047*sy
        bpy.ops.object.voxel_remesh()
        for mod,kind,factor in [('Join neck and cheek glaze','SMOOTH',.69),('Retain the cheek and orbit planes','DECIMATE',.27)]:
            m=bust.modifiers.new(mod,kind)
            if kind=='SMOOTH':m.factor=factor;m.iterations=5
            else:m.ratio=factor
            bpy.ops.object.modifier_apply(modifier=m.name)
        for f in bust.data.polygons:f.use_smooth=True
        surface=BVHTree.FromObject(bust,bpy.context.evaluated_depsgraph_get())
        def depth_at(x,y,side,default=5.):
            start=point(x,y,side*320)
            hit,_,_,_=surface.ray_cast(start,Vector((0,-side,0)),2.)
            return default if hit is None else side*(hit.y/unit-oz)/sy

        # Bore the nasal vestibulum into each profiled flank. The concave
        # interior is the actual game mesh and remains visible edge-on.
        for side in (-1,1):
            cx,cy=598.5,277.5
            centre=depth_at(cx,cy,side)-1.
            radii=(14.8,16.,8.1);rotation=1.04
            cutter_rings=[]
            for j in range(19):
                lat=-math.pi*.5+math.pi*(j+.008)/18.016
                row=[]
                for k in range(36):
                    lon=k*TAU/36
                    a=radii[0]*C(lat)*C(lon)
                    b=radii[2]*S(lat)
                    d=radii[1]*C(lat)*S(lon)
                    row.append(point(cx+a*C(rotation)-b*S(rotation),cy+a*S(rotation)+b*C(rotation),
                                     side*(centre+d)))
                cutter_rings.append(row)
            cutter=skin('Nasal vestibule cutting volume',cutter_rings,p['eye'])
            bm=bmesh.new();bm.from_mesh(cutter.data)
            bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(cutter.data);bm.free()
            hollow=bust.modifiers.new('Recess the nostril','BOOLEAN')
            hollow.operation='DIFFERENCE';hollow.object=cutter;hollow.solver='EXACT'
            bpy.context.view_layer.objects.active=bust
            bpy.ops.object.modifier_apply(modifier=hollow.name)
            bpy.data.objects.remove(cutter,do_unlink=True)
            surface=BVHTree.FromObject(bust,bpy.context.evaluated_depsgraph_get())
        def leaf(label,path,width,height,material,side,flutes=(),fallback=10.):
            # Centreline stations contain a source pixel, fullness and lift
            # from the real clay. A closed asymmetrical section makes the
            # strands distinct shells from either side or above the board.
            rows=[];path=smooth_points(path,4)
            for i,(x,y,full,lift) in enumerate(path):
                d=path[min(len(path)-1,i+1)]-path[max(0,i-1)]
                size=math.hypot(d.x,d.y);nx,ny=-d.y/size,d.x/size
                v=i/(len(path)-1);row=[]
                for k in range(30):
                    a=math.pi*(k/20 if k<=20 else 1+(k-20)/10)
                    across=C(a);outward=S(a);w=max(.008,full)
                    X=x+width*w*nx*across;Y=y+width*w*ny*across
                    ribs=sum(power*bell((across-u-.06*S(4*v+u))/.12) for u,power in flutes)
                    depth=depth_at(X,Y,side,0.)
                    if fallback>20.:
                        # Smooth the join between skin and a raised crest.
                        # A ray grazing a silhouette must not produce a step.
                        depth=.5*(depth+fallback+math.sqrt((depth-fallback)**2+36.))
                    d=depth+lift+w*height*(outward*(1+ribs) if outward>0 else 1.5*outward)
                    row.append(point(X,Y,side*d))
                rows.append(row)
            skin(label,rows,material)

        def inset(label,cx,cy,rx,ry,angle,side,material,depth_profile,sharpness=0.):
            # A glazed bowl or cornea follows the curvature of this head. Its
            # heavy turned rim, recessed centre and oblique axis are all 3D.
            ux,uy=C(angle),S(angle);vx,vy=-uy,ux
            rings=[]
            for radius,relief in depth_profile:
                ring=[]
                for k in range(40):
                    a=k*TAU/40; ex=rx*radius*C(a);ey=ry*radius*S(a)*(1.-sharpness*abs(C(a)))
                    X=cx+ux*ex+vx*ey;Y=cy+uy*ex+vy*ey
                    ring.append(point(X,Y,side*(depth_at(X,Y,side)+relief)))
                rings.append(ring)
            skin(label,rings,material)

        # Equine eyes are lateral; the upper lid hood drops over the inner
        # canthus and the iris follows the convex cornea. Use the actual lid
        # aperture to trim the globe instead of stacking two shiny flat badges.
        dark='Aubergine' in p['body'].name
        glazed_body=porcelain.copy()
        glazed_body.name+=' with registered underglaze'
        bust.data.materials[0]=glazed_body
        slip(bust,glazed_body,small,dark)
        rusk=('73464b' if small else '492534') if dark else '80685e'
        orbital=clay('Rich slip under the hooded eyelid',rusk,.41,coat=.09)
        glass=clay('Convex fired equine iris','785956',.45,coat=.025)
        glass.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.17
        eye_colors=glass.node_tree.nodes.new('ShaderNodeVertexColor');eye_colors.layer_name='Equine underglaze'
        glass.node_tree.links.new(eye_colors.outputs['Color'],glass.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        def tint(hexcode):
            vals=[int(hexcode[k:k+2],16)/255 for k in (0,2,4)]
            return [n/12.92 if n<=.04045 else ((n+.055)/1.055)**2.4 for n in vals]
        colours=['644249','745053','472d34'] if small else ['39212c','56343a','24131b']
        if not dark:colours=['8d766c','a78f7c','59483c']
        sclera,tawny,centre=map(tint,colours)
        for side in (-1,1):
            angle=.31 if small else .21
            cs,sn=C(angle),S(angle)
            def eye_uv(u,v):
                return eye_x+u*cs-v*sn, eye_y+u*sn+v*cs
            def eyelid(u,t):
                k=(u+1)*.5
                opening=max(0.,1-u*u)**.82
                centreline=-1.1+2.2*k
                upper=centreline-(5.4 if small else 8.5)*opening
                lower=centreline+(6.4 if small else 9.5)*opening
                x,y=eye_uv(17.6*u,upper+(lower-upper)*t)
                return x,y,opening
            def dome(u,t):
                x,y,o=eyelid(u,t)
                x0,y0,_=eyelid(u,0);x1,y1,_=eyelid(u,1)
                d0=depth_at(x0,y0,side);d1=depth_at(x1,y1,side)
                depth=(1-t)*d0+t*d1+1.3+4.0*o*S(math.pi*t)
                depth+=3.8*math.exp(-((u-.09)/.50)**2)*S(math.pi*t)
                return point(x,y,side*depth)
            n=52;rows=29;vertices=[];tones=[];faces=[]
            for j in range(rows):
                t=j/(rows-1)
                for i in range(n+1):
                    u=-1+2*i/n;x,y,o=eyelid(u,t)
                    vertices.append(dome(u,t))
                    # A bisque iris is a rounded disk behind the eyelids. Its
                    # limbal ring and pupil must survive both the GLB and the
                    # grazing studio highlight without baking light onto the cornea.
                    dx=(u-.06)*17.6
                    dy=(t-(.34 if small else .42))*(13 if small else 19.6)*o
                    radius=6.9 if small else 9.2
                    r=math.hypot(dx,dy)/radius
                    disk=max(0.,min(1.,(1.03-r)*13))
                    pupil=max(0.,min(1.,(1-math.hypot(dx/(radius*.72),dy/(radius*.64)))*7))
                    ring=1-.52*math.exp(-((r-.91)/.105)**2)
                    shadow=1-.17*math.exp(-t*t/.045)
                    colour=[(a+(b*ring-a)*disk)*(1-pupil)+c*pupil for a,b,c in zip(sclera,tawny,centre)]
                    tones.append((*[v*shadow for v in colour],1))
            for j in range(rows-1):
                for i in range(n):
                    a=j*(n+1)+i;faces.append((a,a+1,a+n+2,a+n+1))
            eye=mesh('Single convex iris, pupil and underglazed eye',vertices,faces,glass)
            layer=eye.data.color_attributes.new(name='Equine underglaze',type='BYTE_COLOR',domain='POINT')
            for index,colour in enumerate(tones):layer.data[index].color=colour
            for upper in (True,False):
                loops=[]
                for j in range(14):
                    w=j/13;loop=[]
                    for i in range(n+1):
                        u=-1+2*i/n;x,y,o=eyelid(u,0 if upper else 1)
                        width=(9.0 if upper else 6.7)*o
                        offset=(-1 if upper else 1)*width*w
                        X=x-sn*offset;Y=y+cs*offset
                        # The outer edge blends into the same cheek mesh.
                        d=depth_at(X,Y,side)+(1-w)*1.46+o*(4.4 if upper else 3.2)*S(math.pi*w)-.44*w
                        loop.append(point(X,Y,side*d))
                    loops.append(loop)
                vv=[v for loop in loops for v in loop]
                plates=[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i)
                        for j in range(13) for i in range(n)]
                lid=mesh('Full upper palpebral fold' if upper else 'Rounded lower palpebral fold',vv,plates,porcelain)
                # The upper and lower lid margins are rolled porcelain.
                # They meet in a tear caruncle at the nasal end of the eye.
                margin=[]
                for i in range(41):
                    u=-1+2*i/40;x,y,o=eyelid(u,0 if upper else 1)
                    margin.append((x,y,.015+.985*o,2.1 if upper else 1.65))
                leaf('Rolled upper eyelid' if upper else 'Rolled lower eyelid',
                     margin,2.35 if upper else 1.7,1.95 if upper else 1.4,porcelain,side)
                if upper:
                    line=[]
                    for i in range(33):
                        u=-1+2*i/32;x,y,o=eyelid(u,.035)
                        line.append((x,y,.01+.99*o,2.0))
                    leaf('Tapered wine-coloured upper lash',line,.80,.62,orbital,side)
            tx,ty=eye_uv(17,1)
            leaf('Soft teardrop at the nasal corner',[(tx-1,ty-1,.04,.5),(tx+1.7,ty+1.6,.95,1.),
                 (tx+3.1,ty+3.4,.74,.5),(tx+4.4,ty+4.3,.03,-.35)],1.9,1.4,porcelain,side)
            brow=[]
            for u,v,full,lift in [(-50,-6,.05,-2),(-39,-12,.56,-1),(-24,-15,.94,0),
                                   (-10,-16,1,1),(3,-15,.83,1),(12,-11,.54,.2),
                                   (18,-6,.27,-.8),(21,-.5,.04,-1.2)]:
                x,y=eye_uv(u,v);brow.append((x,y,full,lift))
            leaf('Long supraorbital arch flowing into bridge',brow,9.0,3.8,porcelain,side)
            # The tear channel sinks at the medial corner, then traces the
            # side of the nasal bone. Its twin ridges bound a genuine valley.
            x0,y0=eye_uv(17.,1.)
            leaf('Tear duct into nasal plane',[(x0,y0,.03,0),(x0+2,y0+6,.68,.0),
                (x0+5,y0+16,.83,.3),(x0+12,y0+27,.62,.2),(x0+22,y0+39,.04,-1)],
                 4.1,2.4,porcelain,side)
            # Deep dark glaze inside the nostril ends below the projecting
            # ala. A full-size nostril should survive even at chessboard scale.
            inset('Recessed nostril',598.5,277.5,8.4,4.2,1.04,side,p['eye'],
                  [(1.,-.25),(.81,.40),(.47,.42),(.001,.42)],.18)
            leaf('Wing of nostril',[(586,290,.09,0),(584,278,.52,.7),(585,266,1.0,.9),
                  (591,261,.91,1),(599,263,.78,2),(607,274,.69,1.6),(609,285,.31,.2),(607,293,.04,-1)],
                 5.5,4.8,porcelain,side)
            leaf('Slit between upper and lower lip',
                 [(534,284,.05,-1),(546,290,.48,-.5),(557,301,.96,0),(567,309,1,.2),
                  (577,316,.42,-.2),(583,317,.04,-1)],2.0,1.3,p['eye'],side)
            leaf('Fleshy lip descending from chamfron',
                 [(536,283,.02,-1),(549,287,.46,.3),(560,296,.83,1),(573,307,1,1.2),
                  (581,314,.57,.45),(584,316,.05,-1)],5.4,3.8,porcelain,side)
            # Downward ramus of the masseter, cast into the cheek and rising
            # toward the cheekbone, disappears before the lips.
            leaf('Rolled lower border of cheek',[(396,217,.03,-2),(407,231,.48,-.6),
                 (428,244,.72,.3),(451,247,.72,-.3),(472,239,.46,-1),(481,232,.02,-1)],
                 9.5,2.1,porcelain,side)

        # Cupped pinnae: the inner lining recedes into the wide ear, with a
        # narrow rolled lip. Far and near ears are raked independently.
        for side in (-1,1):
            cx,cy=((445,86) if side<0 else (482,89))
            blade=[(0,20,10.,19.),(0,10,14.,29.),(3,-1,16.,49.),(8,-16,13.7,56.),
                   (16,-37,9.3,53.),(25,-57,4.4,49.),(30,-66,.8,45.)]
            earrows=[];lining=[]
            for dx,dy,w,base_depth in chain(blade):
                if side>0:dy*=.80
                if small and side<0:
                    t=max(0.,min(1.,-dy/66.))
                    dx+=25.+42.*t;dy+=7.+6.*t
                if small and side>0:dx-=7.5
                dx+=3.*max(0.,-dy/66.)**1.5
                if small and side<0:
                    t=max(0.,min(1.,-dy/62.))
                    dx-=12*t
                    dy+=7*t
                w*=1.75 if small else 1.91
                row=[];inside=[]
                for k in range(32):
                    a=k*TAU/32; u=C(a);v=S(a)
                    X=cx+dx+w*u;Y=cy+dy-2.6*u
                    proud=base_depth+(w*.48*v if v<0 else w*(.7*v-1.23*v**3))
                    row.append(point(X,Y,side*proud))
                for k in range(13):
                    u=(k/12-.5)*1.44
                    v=math.sqrt(max(0,1-u*u))
                    inside.append(point(cx+dx+w*u,cy+dy-2.6*u,
                        side*(base_depth+w*(.7*v-1.23*v**3)+.47)))
                earrows.append(row);lining.append(inside)
            skin('Cupped tapered pinna',earrows,porcelain)
            mesh('Warm porcelain in the ear', [v for ring in lining[4:-3] for v in ring],
                 [(i*13+j,i*13+j+1,(i+1)*13+j+1,(i+1)*13+j) for i in range(len(lining)-8) for j in range(12)],hair)

        # The folds and the skin were fired in one body. Apply the same
        # registered pigment on the eyelids, cheeks, ear backs and nasal rim
        # so a change of viewing angle never reveals a cut-out outline.
        for detail in set(bpy.context.scene.objects)-local_parts:
            if detail==bust or detail.type!='MESH': continue
            if len(detail.data.materials)!=1 or detail.data.materials[0]!=porcelain: continue
            detail.data.materials[0]=glazed_body
            slip(detail,glazed_body,small,dark,connect=False)

        # A continuous curved crest supports the staggered tresses. Follow
        # the rising tips at the poll and carry the last layer into the shoulder.
        crest=[(444,88,9,25),(413,78,17,36),(379,75,20,39),(339,88,20,42),
               (301,114,19,45),(268,150,18,44),(247,194,17,43),(246,247,17,41),
               (259,290,16,43),(279,327,16,45),(302,354,15,44),(335,377,12,43),
               (365,395,9,34),(379,403,2,23)]
        spine=chain(crest);rings=[]
        for i,(x,y,w,b) in enumerate(spine):
            d=spine[min(len(spine)-1,i+1)]-spine[max(0,i-1)];n=math.hypot(d.x,d.y)
            rings.append([point(x-d.y/n*w*C(k*TAU/32),y+d.x/n*w*C(k*TAU/32),b*S(k*TAU/32)) for k in range(32)])
        skin('Glazed crest travelling the full withers',rings,hair)
        locks=[
            (13.5,8,[(436,87,.03,-2),(416,79,.62,1),(394,70,1,3),(370,69,.92,4),(345,75,.73,3),(329,68,.10,1)]),
            (14.,9,[(415,91,.12,-2),(387,84,.58,2),(352,91,1,5),(326,105,.90,6),(294,122,.78,5),(267,124,.50,2),(260,115,.04,-1)]),
            (16.,10,[(386,97,.06,-2),(356,103,.73,3),(327,118,.96,6),(303,134,1,6),(278,150,.71,5),(248,173,.61,2),(242,191,.05,-1)]),
            (15.5,10,[(355,116,.04,-1),(319,143,.71,3),(291,161,1,7),(272,178,.88,7),(248,205,.76,5),(240,233,.50,3),(245,252,.03,-1)]),
            (13.,9,[(317,153,.04,-2),(290,178,.62,3),(274,203,.88,5),(259,230,1,6),(257,260,.84,7),(263,285,.62,3),(280,308,.05,-1)]),
            (14.,9,[(278,196,.05,-1),(263,225,.70,4),(256,258,.98,8),(264,288,1,7),(282,315,.78,5),(302,335,.41,3),(316,340,.04,-1)]),
            (16.,11,[(266,250,.03,-2),(266,281,.55,2),(280,309,.96,5),(301,335,1,6),(327,351,.67,4),(348,359,.31,2),(358,360,.05,-1)]),
            (13.,8.5,[(280,299,.03,-1),(296,324,.62,2),(318,345,1,6),(344,364,.98,7),(364,376,.55,5),(385,382,.05,-1)]),
            (10.5,7,[(307,342,.05,-1),(330,362,.74,3),(354,376,1,5),(380,392,.74,6),(399,403,.42,3),(409,404,.04,-2)])]
        for j,(width,height,path) in enumerate(locks):
            if small and j in (3,6):continue
            for side in (-1,1):
                wave=path
                if small and side<0 and j>1:
                    wave=[(x,y,f,l+5.0*f) for x,y,f,l in path]
                leaf('Shell-carved flowing lock %02d'%(j+1),wave,width*(.82 if small else 1.15),
                     height,hair if not small else porcelain,side,((-.61,.39),(-.13,.33),(.44,.46)),fallback=39.)
        for side in (-1,1):
            leaf('Parted forelock',[(453,85,.05,-2),(470,88,.66,-1),(485,96,.86,0),
                 (492,107,.60,-1),(492,119,.05,-2)],7.2,5,hair,side,((-.3,.38),(.4,.27)),fallback=34.)

    equine(False,p['body'],p['hair'])
    equine(True,p['soft'],p['hair2'])


def rook(p):
    foot(.351,p)
    lathe('Porcelain pavement through the gate',[(.144,.245),(.149,.255),(.156,.235),
          (.158,.195),(.160,.114),(.160,.005)],p['body'],yscale=.90)
    # A lancet arch bored through both elevations. The reverse has matching
    # piers. The vault is solid at the roof and open all the way through at foot.
    arch=[(0,.801),(.041,.752),(.081,.701),(.109,.637),(.115,.570),(.115,.159),(.261,.159),
          (.268,.839),(.289,.889),(0,.889)]
    for sign in (-1,1):
        outline=[(x*sign,z) for x,z in arch];d=.161
        verts=[(x,y,z) for y in (-d,d) for x,z in outline];n=len(outline)
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        ob=mesh('Double-depth open lancet vault',verts,faces,p['body'],False)
        bevel=ob.modifiers.new('Soft fired edges','BEVEL');bevel.width=.007;bevel.segments=3
        bevel.harden_normals=True
    for face in (-1,1):
        for side in (-1,1):
            path=[(side*x,face*.169,z) for x,z in arch[:6]]
            stem('Moulded continuous archivolt',path,p['body'],.022)
            stem('Champagne inner arris on the face of the archivolt',
                 [(side*x,face*.194,z) for x,z in arch[:6]],p['gold'],.0068)
            stem('Outer returned moulding above the vault',
                 [(side*(x+.030),face*.170,z+.012) for x,z in arch[:6]],p['body'],.017)
            stem('Rose glaze along the outer archivolt',
                 [(side*(x+.031),face*.186,z+.014) for x,z in arch[:6]],p['soft'],.0045)
            for x in (.189,.244):
                column=[(.15,.040),(.167,.040),(.173,.046),(.184,.047),(.192,.037),(.224,.028),
                        (.244,.036),(.251,.038),(.259,.033),(.267,.020),(.728,.020),(.741,.031),(.752,.029)]
                lathe('Clustered engaged pier',column,p['body'],n=24,center=(side*x,face*.162))
                for z in (.176,.252,.737):
                    r=.046 if z==.176 else .036 if z==.252 else .027
                    lathe('Turned capital bead',[(z,r*.93),(z+.003,r),(z+.006,r*.98)],p['gold'],n=24,center=(side*x,face*.162))
            # Blind ribs spring from each capital and fill the spandrel under
            # the parapet. The load-bearing side wall continues behind them.
            for k,reach in enumerate((.072,.128,.187)):
                stem('Rib of upper palace vault',[
                    (side*.196,face*.169,.735,.005),(side*.186,face*.18,.772,.012),
                    (side*(.172-.23*reach),face*.183,.815,.013),
                    (side*(.171-.62*reach),face*.178,.852,.011),
                    (side*(.170-.88*reach),face*.167,.876,.003)],p['body'])
            for x in (.186,.244):
                stem('Pointed blind tracery',[(side*(x-.022),face*.177,.74),(side*(x-.019),face*.177,.775),
                     (side*x,face*.178,.81),(side*(x+.018),face*.177,.777),(side*(x+.020),face*.177,.74)],p['body'],.0085)
        section('Champagne keystone',[(.745,0,face*.196,.003,.006),(.797,0,face*.201,.025,.014),
             (.847,0,face*.203,.037,.023),(.902,0,face*.195,.032,.018),(.928,0,face*.186,.002,.006)],p['gold'])
    lathe('Ogee roof cornice',[(.869,.260),(.876,.280),(.884,.300),(.893,.302),
          (.903,.287),(.924,.294),(.924,.239),(.869,.238)],p['body'],yscale=.82,closed=True)
    lathe('Gilded parapet sill',[(.894,.300),(.898,.303),(.904,.300),
          (.903,.288),(.895,.288)],p['gold'],yscale=.82,closed=True)
    lathe('Inner wall of the palace parapet',[(.902,.282),(.917,.292),(.961,.292),
          (.961,.249),(.952,.243),(.904,.233),(.897,.234)],p['body'],yscale=.82,closed=True)
    # Four curved porcelain webs rise into the corners below the battlements.
    # Their arrises carry the same glaze as the parapet and catch the raking light.
    def vault_surface(radius,angle):
        web=(.5+.5*C(4*(angle-math.pi/4)))**3
        return (.236*radius*C(angle),.236*.82*radius*S(angle),
                .892+.019*radius**2+.010*radius*(1-radius*.50)*web)
    floor=[[vault_surface(level/16,i*TAU/64) for i in range(64)] for level in range(16,0,-1)]
    floor.append([vault_surface(.002,i*TAU/64) for i in range(64)])
    # The underside of the relief sits below the groins and joins the supporting wall.
    floor.insert(0,[(x,y,.886) for x,y,z in floor[0]])
    skin('Recessed four-part porcelain vault beneath the parapet',floor,p['body'])
    for corner in range(4):
        angle=math.pi/4+corner*math.pi/2
        arris=[]
        for step in range(13):
            t=step/12
            x,y,z=vault_surface(.06+.93*t,angle+.085*S(math.pi*t))
            arris.append((x,y,z,.002+.005*S(math.pi*t)**.6))
        stem('Curved arris of the vault',arris,p['body'],samples=1)
    ball('Boss at the meeting of the vault webs',(0,0,.897),(.019,.017,.008),p['body'])
    # Individually rounded battlements, built on elliptical arcs.
    for q in range(10):
        th=q*TAU/10+math.pi/10;angles=[th+(.5-j/9)*.36 for j in range(10)]
        rings=[]
        for z,r0,r1 in ((.943,.249,.291),(.954,.247,.296),(1.019,.244,.296),(1.028,.247,.292)):
            rings.append([(r1*C(a),r1*.82*S(a),z) for a in angles]+[(r0*C(a),r0*.82*S(a),z) for a in reversed(angles)])
        skin('Castellated parapet merlon',rings,p['body'],False)
        stem('Metal battlement lip',[(.293*C(a),.293*.82*S(a),1.027) for a in angles],p['gold'],.0035,samples=1)


def solar_mantle(p):
    """Two tapering shell panels sweep from the queen's foot into the calyx."""
    profile=smooth_points([(0,.303),(.06,.274),(.23,.193),(.44,.147),
                           (.57,.143),(.76,.160),(.90,.205),(1,.236)],5)
    def surface(t,r,angle):
        seam=.91-.62*S(math.pi*t)**.86
        distance=math.asin(min(1.,abs(C(angle))))-seam
        # The porcelain rolls up to the seam and falls gently into the side panel.
        fold=.036*math.exp(-(distance/.19)**2)-.009*math.exp(-((distance-.28)/.18)**2)
        return (r*(1+fold)*C(angle),r*.87*(1+fold)*S(angle),.153+.550*t)
    n=88
    skin('Continuous waist of the solar queen',
         [[surface(t,r,i*TAU/n) for i in range(n)] for t,r in profile],p['body'])
    for side in (-1,1):
        for face in (-1,1):
            seam=[]
            patch=[]
            for t,r in profile:
                border=.91-.62*S(math.pi*t)**.86
                row=[]
                for k in range(12):
                    u=k/11
                    a=border+(math.pi/2-border)*u
                    x,y,z=surface(t,r,math.atan2(face*C(a),side*S(a)))
                    bulge=1.008+.105*S(math.pi*u)*S(t*math.pi)
                    row.append((x*bulge,y*bulge,z))
                patch.append(row)
                x,y,z=row[0]
                seam.append((x*1.010,y*1.010,z,.004+.002*S(t*math.pi)))
            # The softer second porcelain becomes visible behind the crossing S-curves.
            panel=mesh('Rolled porcelain panel on the queen’s side',[v for row in patch for v in row],
                       [(j*12+k,j*12+k+1,(j+1)*12+k+1,(j+1)*12+k)
                        for j in range(len(patch)-1) for k in range(11)],p['body'])
            panel.data.materials.append(p['accent'])
            for poly in panel.data.polygons:
                if poly.index%11>=8:
                    poly.material_index=1
            stem('Rolled gold edges of the solar mantle',seam,p['gold'],samples=1)
            rows=[]
            for j in range(22):
                u=j/21
                a=.12+1.23*u
                crest=.009+.157*S(math.pi*u)**.87
                row=[]
                for k in range(9):
                    t=crest*k/8
                    r=.303-.44*t
                    x,y,z=surface(t,r,math.atan2(face*C(a),side*S(a)))
                    row.append((x*1.035,y*1.035,z+.001))
                rows.append(row)
            mesh('Low celadon shell in the queen’s foot',[v for row in rows for v in row],
                 [(j*9+k,j*9+k+1,(j+1)*9+k+1,(j+1)*9+k) for j in range(21) for k in range(8)],p['accent'])
            stem('Gilt outline of the foot shell',[(*row[-1],.0045) for row in rows],p['gold'],samples=1)
    return .703


def queen(p):
    foot(.335,p)
    top=solar_mantle(p)
    lathe('Turned outer rim of the porcelain calyx',[(top-.009,.186),
          (top+.002,.195),(top+.016,.203),(top+.040,.193),(top+.045,.177),
          (top+.036,.167),(top+.008,.154),(top-.009,.153)],p['body'],closed=True)
    lathe('Champagne edge around the open diadem',[(top+.010,.199),
          (top+.018,.205),(top+.025,.203),(top+.025,.195),(top+.011,.193)],p['gold'],closed=True)
    lathe('Glazed concave cup under the five stones',[(top+.003,.002),
          (top+.004,.154),(top+.011,.170),(top+.038,.179),(top+.040,.169),
          (top+.032,.152),(top+.015,.109),(top+.009,.064),(top+.007,.002)],p['body'])
    # Four inflated shield petals, arranged so the two front faces can be
    # read at once. The middle stone sits in an open gold lyre, not on a slab.
    for sign in (-1,1):
        for outer in (False,True):
            peak=1.045 if not outer else .969
            stations=[(.708,.055,.085,.011,.021),(.742,.063,.078,.036,.034),
                      (.789,.081,.071,.047,.045),(.851,.097,.067,.068,.054),
                      (.926,.137,.060,.084,.057),(.98,.170,.043,.063,.046),
                      (1.018,.199,.025,.030,.023),(1.041,.217,.015,.006,.007)]
            leaf=[]
            for z,x,y,w,d in stations:
                t=(z-.708)/.333
                leaf.append((.708+(peak-.708)*t,sign*(x+(.079*t+.066 if outer else 0)),
                             (-y-.034 if not outer else y+.050), w*(.85 if outer else 1.22),d*(1.14 if outer else 1.17)))
            section('Convex solar shield petal',leaf,p['body'],n=40,interp=4)
            for edge in (-1,1):
                stem('Fine gilt lip of shield',[(x+edge*w*.84,y-d*.57,z,.0048) for z,x,y,w,d in leaf],p['gold'])
            z,x,y,_,_=leaf[-1]
            ball('Oval gold bezel',(x,y,z+.014),(.030,.022,.035),p['gold'])
            ball('Celadon shoulder jewel',(x,y-.008,z+.016),(.023,.018,.028),p['gem'])
        for face in (-1,1):
            stem('Openwork lyre supporting the royal stone',[
                (sign*.080,face*.052,.712,.009),(sign*.092,face*.055,.761,.009),
                (sign*.081,face*.063,.822,.008),(sign*.041,face*.046,.910,.007),
                (sign*.011,face*.033,.981,.008),(sign*.013,face*.028,1.05,.011),
                (sign*.028,face*.015,1.079,.012)],p['gold'])
    ball('High gold bezel',(0,0,1.127),(.072,.050,.09),p['gold'])
    ball('Large oval sage cabochon',(0,-.013,1.128),(.058,.046,.078),p['gem'])
    ball('Rear cabochon',(0,.016,1.128),(.056,.044,.077),p['gem'])
    ball('Finial',(0,0,1.217),(.015,.015,.020),p['gold'])


def king(p):
    foot(.351,p)
    double_scroll(p,.326,.537)
    sys.path.insert(0,str(ART))
    from cameo import build_portrait
    build_portrait(p)
    # The collar opens below each chin and tapers to a single gold seam
    # between the napes. The open upper edge exposes a length of porcelain neck.
    for sign in (-1,1):
        for face in (-1,1):
            rows=[]
            for j in range(25):
                u=j/24
                x=-.001+.178*u
                top=.869-.246*u**.49
                base=.534+.047*u
                row=[]
                for i in range(15):
                    t=i/14
                    y=.110+.034*S(math.pi*u)+.018*S(math.pi*t)
                    row.append((sign*x,face*y,base+(top-base)*t))
                rows.append(row)
            mesh('Cupped plum collar beneath the jaw',[v for row in rows for v in row],
                [(j*15+i,j*15+i+1,(j+1)*15+i+1,(j+1)*15+i) for j in range(24) for i in range(14)],p['body'])
            stem('Gilt line along the collar',[(*row[-1],.0042) for row in rows],p['gold'],samples=1)
    # Open, lobed diadem wrapping around both foreheads.
    n=100
    def crown(a,t):
        peak=(.5+.5*C(6*(a+math.pi/2)))**.56
        height=(.068+.050*peak)*t
        r=.210+.054*t+.013*peak*t
        u=abs(C(a))
        brow=.020*S(math.pi*u)-.031*math.exp(-(u/.24)**2)-.005*u**4
        return r*C(a),(.82-.09*t)*r*S(a),1.073+height+brow*(1-t)
    rings=[]
    for t,dr in ((0,-.013),(0,0),(.38,.002),(1,0),(1,-.011),(.05,-.012)):
        rings.append([(x+dr*C(i*TAU/n),y+dr*S(i*TAU/n)*.7,z) for i in range(n) for x,y,z in [crown(i*TAU/n,t)]])
    skin('Open lobed Janus diadem',rings,p['body'],closed=True)
    stem('Hammered diadem rim',[(*crown(i*TAU/n,1),.005) for i in range(n+1)],p['gold'],samples=1)
    # Hair roots form a continuous volume directly under the gold. The
    # band rests on the temple in profile and when seen from above.
    scalp=[]
    for t,dr in ((0,-.021),(.28,-.015),(.66,-.006),(1,-.002)):
        loop=[]
        for i in range(n):
            a=i*TAU/n
            x,y,z=crown(a,0)
            curl=.0018*S(8*a+2.6*t)*S(math.pi*t)
            loop.append((x+(dr+curl)*C(a),y+(dr+curl)*S(a),z-.039*(1-t)))
        scalp.append(loop)
    skin('Continuous hairline supporting the diadem',scalp,p['hair'])
    # Recessed sculpted hair inside the band follows the two approved profiles.
    # Its raised strands meet the temples without crossing the existing facial mesh.
    cap=[]
    for level in range(17):
        t=level/16
        cap.append([(.204*(1-.996*t)*C(a*TAU/n),.159*(1-.996*t)*S(a*TAU/n),
                     1.077+.039*S(math.pi*t*.50)+.0065*C(10*a*TAU/n+1.55*t)*S(math.pi*t))
                    for a in range(n)])
    skin('Parted hair inside the Janus diadem',cap,p['hair'])
    circlet=[]
    for i in range(n+1):
        a=i*TAU/n; x,y,z=crown(a,0)
        circlet.append((1.016*x,1.04*y,z,.0072))
    stem('Continuous chased gold at the brow',circlet,p['gold'],samples=1)
    for i in range(6):
        a0=-math.pi/2+i*TAU/6
        for direction in (-1,1):
            path=[]
            for j in range(15):
                f=j/14; angle=a0+direction*f*TAU/12
                x,y,z=crown(angle,.02+.84*max(0,1-(1-f)**2)**.52)
                path.append((1.014*x,1.016*y,z,.0037))
            stem('Petal lancet set in the open crown',path,p['gold'],samples=1)
    for f in (-1,1):
        stem('Tall central fleur-de-lis',[(0,f*.169,1.041,.001),(0,f*.177,1.110,.008),
             (0,f*.184,1.181,.010),(0,f*.172,1.234,.010),(0,f*.123,1.287,.004)],p['gold'])
        for sign in (-1,1):
            stem('Gold edge at the coronet jewel',[(0,f*.181,1.143,.002),(sign*.031,f*.192,1.181,.005),
                 (sign*.037,f*.188,1.207,.006),(sign*.020,f*.177,1.232,.005),
                 (0,f*.144,1.260,.004)],p['gold'])
        ball('Janus cabochon',(0,f*.191,1.201),(.026,.015,.037),p['royal'])
    ball('Crown point',(0,0,1.293),(.015,.016,.018),p['gold'])
    # Bridge the two front and rear finials over the open crown at the top.
    stem('Fore-to-aft crest',[(0,-.13,1.26,.004),(0,-.074,1.276,.004),
         (0,0,1.296,.007),(0,.074,1.276,.004),(0,.13,1.26,.004)],p['gold'])


def materials(white):
    if white:
        scheme={'body':('Blush ivory','efd3b9'), 'soft':('Shell pink','c18d99'), 'accent':('Sage porcelain','89a995'),
                'hair':('Satin ivory','d7b79d'),'hair2':('Cameo rose','b99794'),'face':('Ivory cameo','f0d7c3'),
                'face2':('Rose cameo','e6c6bd'),'shade':('Warm umber slip','836352'),'eye':('Raw umber','614341')}
    else:
        scheme={'body':('Aubergine porcelain','46243d'),'soft':('Heather porcelain','a67a86'),'accent':('Heather enamel','925b73'),
                'hair':('Deep plum mane','392039'),'hair2':('Rosewood relief','a57567'),'face':('Warm bisque cameo','cda89a'),
                'face2':('Cool bisque cameo','c3a09a'),'shade':('Mulberry slip','321b31'),'eye':('Black plum','25182a')}
    p={key:clay(name,rgb,.25 if key in ('body','accent','soft') else .30,coat=.38) for key,(name,rgb) in scheme.items()}
    for key,name,colour,rough,metal in [('gold','Champagne gilt','d9a25c',.20,.79),('gem','Sage cabochon','91aa9c',.19,.13),('royal','Garnet cabochon','673d69',.18,.21)]:
        p[key]=bpy.data.materials.get(name) or clay(name,colour,rough,metal,.32)
    return p


def share_army_geometry(path):
    """Reuse identical POSITION/NORMAL/index streams of the two glazed editions.

    This set uses static mesh primitives and PBR materials only. Reusing the
    accessor IDs lets the browser reuse GPU data for differently coloured pieces.
    """
    import json
    import struct
    glb=path.read_bytes()
    json_size=struct.unpack_from('<I',glb,12)[0]
    doc=json.loads(glb[20:20+json_size])
    original=memoryview(glb)[json_size+28:]
    # glTF defines a missing vertex colour as white. Preserve the painted eye and
    # cheek gradients at 16 bit linear precision, including a fourth component
    # to keep every vertex 4-byte aligned in WebGL.
    import numpy as np
    primitives=[p for model in doc['meshes'] for p in model['primitives']]
    colours={p['attributes']['COLOR_0'] for p in primitives if 'COLOR_0' in p['attributes']}
    white=set()
    converted={}
    for index in colours:
        accessor=doc['accessors'][index]
        view_index=accessor['bufferView']
        view=doc['bufferViews'][view_index]
        channels={'VEC3':3,'VEC4':4}.get(accessor['type'])
        if (accessor['componentType']!=5126 or channels is None or 'byteStride' in view
                or accessor.get('byteOffset',0) or view['byteLength']!=accessor['count']*channels*4):
            continue
        colour=np.frombuffer(original,dtype='<f4',count=accessor['count']*channels,
                             offset=view.get('byteOffset',0)).reshape(-1,channels)
        if np.all(colour==1.0):
            white.add(index)
            continue
        if np.min(colour)<0 or np.max(colour)>1:
            continue
        rgba=np.full((accessor['count'],4),65535,dtype='<u2')
        rgba[:,:channels]=np.rint(colour*65535)
        converted[view_index]=rgba.tobytes()
        accessor.update(type='VEC4',componentType=5123,normalized=True)
        for key in ('min','max'):
            accessor.pop(key,None)
    used=set()
    for primitive in primitives:
        attrs=primitive['attributes']
        if attrs.get('COLOR_0') in white:
            del attrs['COLOR_0']
        used.add(primitive['indices'])
        used.update(attrs.values())
    used_views={doc['accessors'][index]['bufferView'] for index in used}
    packed=bytearray()
    views=[]; views_by_content={}; remap={}
    for index,view in enumerate(doc['bufferViews']):
        if index not in used_views:
            continue
        start=view.get('byteOffset',0)
        data=converted.get(index)
        if data is None:
            data=bytes(original[start:start+view['byteLength']])
        desc={k:v for k,v in view.items() if k!='byteOffset'}
        desc['byteLength']=len(data)
        key=(json.dumps(desc,sort_keys=True),data)
        if key not in views_by_content:
            packed.extend(bytes(-len(packed)%4))
            desc['byteOffset']=len(packed)
            packed.extend(data)
            views_by_content[key]=len(views)
            views.append(desc)
        remap[index]=views_by_content[key]
    doc['bufferViews']=views
    accessors=[]; accessors_by_content={}; lookup={}
    for index,desc in enumerate(doc['accessors']):
        if index not in used:
            continue
        desc['bufferView']=remap[desc['bufferView']]
        key=json.dumps(desc,sort_keys=True)
        if key not in accessors_by_content:
            accessors_by_content[key]=len(accessors)
            accessors.append(desc)
        lookup[index]=accessors_by_content[key]
    doc['accessors']=accessors
    for primitive in primitives:
        primitive['indices']=lookup[primitive['indices']]
        primitive['attributes']={k:lookup[v] for k,v in primitive['attributes'].items()}
    packed.extend(bytes(-len(packed)%4))
    doc['buffers'][0]['byteLength']=len(packed)
    meta=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    meta+=b' '*(-len(meta)%4)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(meta)+len(packed))+
                     struct.pack('<I4s',len(meta),b'JSON')+meta+
                     struct.pack('<I4s',len(packed),b'BIN\0')+packed)


def build(path):
    import bmesh
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for letter,white in [('w',True),('b',False)]:
        p=materials(white)
        for role,model in zip(ROLES,(pawn,knight,bishop,rook,queen,king)):
            existing=set(bpy.context.scene.objects);model(p)
            items=sorted(set(bpy.context.scene.objects)-existing,key=lambda obj:obj.name)
            bpy.ops.object.select_all(action='DESELECT')
            for ob in items:
                ob.select_set(True)
                if ob.modifiers:
                    bpy.context.view_layer.objects.active=ob
                    for mod in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.context.view_layer.objects.active=sorted(items,key=lambda o:o.name)[0]
            bpy.ops.object.join()
            obj=bpy.context.object;obj.name=letter+'_'+role;obj.data.name=obj.name
            # The reflected heads and the inner walls of the vault use opposite
            # winding during construction. Resolve every closed shell before GLB.
            b=bmesh.new();b.from_mesh(obj.data);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(obj.data);b.free()
            print(obj.name,len(obj.data.vertices),flush=True)
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_animations=False,
                              export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True)
    share_army_geometry(path)


def save_workshop(path):
    """Arrange the editable clay masters against the packed ImageGen underlay."""
    centers=(-1.965,-1.236,-.467,.288,1.090,1.885)
    for i,role in enumerate(ROLES):
        for side in ('w','b'):
            master=bpy.data.objects[side+'_'+role]
            master.location=(centers[i],0 if side==('w' if i%2==0 else 'b') else 1.65,0)
    original=bpy.data.images.load(str(ART/'concept.png'),check_existing=True)
    original.pack(); original.use_fake_user=True
    image=bpy.data.images.load(str(ART/'concept-cameos-v2.png'));image.pack()
    reference=bpy.data.objects.new('ImageGen · December cameo reference',None)
    bpy.context.collection.objects.link(reference)
    reference.empty_display_type='IMAGE';reference.data=image
    reference.empty_display_size=4.60
    reference.rotation_euler.x=math.pi/2
    reference.location=(0,.46,.60);reference.show_in_front=False
    reference.empty_image_depth='BACK';reference.color[3]=.56
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=ART/'pieces.glb')
    parser.add_argument('--blend',type=Path,help='Save the arranged editable workshop with its ImageGen underlay')
    argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    args=parser.parse_args(argv)
    output=args.output.resolve()
    output.parent.mkdir(parents=True,exist_ok=True)
    build(output)
    if args.blend:
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        save_workshop(args.blend.resolve())
