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


def skin(name, rings, mat, smooth=True):
    n = len(rings[0])
    faces = [tuple(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            a = j*n+i
            b = j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    return mesh(name, [v for ring in rings for v in ring], faces, mat, smooth)


def lathe(name, profile, mat, n=52, yscale=1, center=(0,0)):
    rings = [[(center[0]+max(.0003,r)*C(i*TAU/n), center[1]+max(.0003,r)*S(i*TAU/n)*yscale,z)
              for i in range(n)] for z,r in profile]
    return skin(name,rings,mat)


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
    lathe('Top seat of the plinth',[(.141,r*.80),(.147,r*.846),(.153,r*.839),(.158,r*.76)],gold)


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
        d=1-.085*math.exp(-((C(a)/.24)**2))+.067*S(2*a+.55)
        return x+r*d*C(angle),r*.89*d*S(angle),z
    ob=skin('Two interlocking porcelain cotyledons',[[bud(q,i*TAU/n) for i in range(n)] for q in curve],p['body'])
    ob.data.materials.append(p['accent'])
    # Build actual raised seams at the two joins in the sculpt, front and reverse.
    for j in range(len(curve)-1):
        for i in range(n):
            if i>=3*n//4 or i<n//4:
                ob.data.polygons[1+j*n+i].material_index=1
    for a in (-math.pi/2,math.pi/2):
        pts=[(*bud(q,a), .006+.0045*S(max(0,(q[0]-.147)/.49)*math.pi)**2) for q in curve]
        stem('Folded gilt bud edge',pts,p['gold'],samples=1)
    lathe('Bud collar',[(.145,.116),(.152,.128),(.158,.129),(.163,.123)],p['gold'])


def bishop(p):
    foot(.301,p)
    mantle(p,.263,.173,.235,inlay=True)
    # Opposing flame-shaped leaves. Their centre gap is a true through opening.
    shape=[(.167,.140,.107,.116),(.207,.114,.091,.102),(.30,.091,.060,.094),
           (.405,.086,.041,.086),(.49,.103,.038,.086),(.56,.145,.039,.096),
           (.64,.177,.042,.101),(.70,.178,.043,.098),(.77,.164,.043,.086),
           (.849,.134,.045,.080),(.929,.095,.041,.065),(1.003,.052,.033,.052),
           (1.061,.026,.022,.034),(1.092,.014,.013,.024),(1.106,.006,.003,.008)]
    # Teardrop-shaped aperture: broader cheeks at the equator and a pinched,
    # heavy summit. Keep real thickness in both side elevations.
    shape=[(z,x+.017*math.sin(math.pi*max(0,(z-.36)/.75)) if z>.36 else x,
            w*(1.60 if z>.53 else 1.10),d*1.27) for z,x,w,d in shape]
    # Stem ends at the lower point of the mandorla; trim artistically left and right.
    for side in (-1,1):
        section('Split ivory leaf of the mitre',[(z,side*x,0,w,d) for z,x,w,d in shape],p['body'])
        for face in (-1,1):
            path=[(side*(x-.77*w),face*d*.64,z,.0054 if z<1.064 else .004) for z,x,w,d in shape[3:]]
            stem('Burnished inner leaf edge',path,p['gold'])
    for side in (-1,1):
        for face in (-1,1):
            rows=[]
            for j in range(29):
                t=j/28
                z=.157+.427*t; x=.237-.152*S(math.pi*t)**.85-.026*t
                width=(.174*(1-t)**.55+.012*S(math.pi*t))*max(.001,1-t**4)
                row=[]
                for i in range(13):
                    u=i/12
                    xx=x-width*u
                    yy=.023+.100*S(u*math.pi/2)+.032*S(u*math.pi)
                    yy+=.090*(1-t)**3
                    zz=z-.088*S(math.pi*t*.6)*u
                    row.append((side*xx,face*yy,zz))
                rows.append(row)
            mesh('Celadon outer half-leaf of the mitre',[v for row in rows for v in row],
                [(j*13+i,j*13+i+1,(j+1)*13+i+1,(j+1)*13+i) for j in range(28) for i in range(12)],p['accent'])
            stem('Gilt edge climbing the green leaf',[(*row[-1],.0048) for row in rows],p['gold'],samples=1)
    ball('Suspended celadon lens',(0,0,.642),(.099,.098,.099),p['gem'],36,20)
    for side in (-1,1):
        stem('Concealed lens seating',[(side*.086,0,.642),(side*.132,0,.642),(side*.162,0,.65)],p['gold'],.014)
    for face in (-1,1):
        for side in (-1,1):
            stem('Returning lip of the lower leaf',[(0,face*.107,.397),(.044*side,face*.094,.465),(.108*side,face*.092,.521),(.168*side,face*.082,.562),(.214*side,face*.014,.629)],p['gold'],.005)

def knight(p):
    foot(.324,p)
    double_scroll(p,.30,.383)
    def horse(sign, scale, x0, colour, locks):
        facial_clay=[]
        def xyz(x,y,z):
            bridge=max(0.,min(1.,(x-.09)/.21))
            bridge=bridge*bridge*(3.-2.*bridge)
            return (x0+sign*scale*(x-.025*bridge),y*scale+(-.028 if sign<0 else 0),
                    .408+scale*(z-.054*bridge))
        def ell(name,x,y,z,rx,ry,rz,mat,tilt=0):
            return ball(name,xyz(x,y,z),(rx*scale,ry*scale,rz*scale),mat,tilt=sign*tilt)
        def line(name,path,mat,r):
            return stem(name,[(*xyz(x,y,z),scale*radius) for x,y,z,radius in path],mat,r*scale)
        def loft(name,path):
            return section(name,[(xyz(x,0,z)[2],xyz(x,0,z)[0],xyz(x,0,z)[1],w*scale,d*scale) for z,x,w,d in path],colour)
        facial_clay.append(loft('Swept equine neck',[(-.076,-.082,.001,.030),(-.062,-.069,.055,.064),
             (-.050,-.035,.090,.092),(-.028,-.019,.105,.112),(.004,-.01,.123,.122),(.079,-.027,.127,.119),
             (.157,-.063,.139,.111),(.249,-.092,.133,.097),(.323,-.09,.116,.095),
             (.409,-.064,.100,.093),(.469,-.016,.098,.090),(.522,.030,.091,.080),(.547,.070,.055,.062)]))
        # Muzzle and forehead, with a round poll and a narrower dished bridge.
        rows=[(-.034,.456,.070,.090),(-.003,.469,.105,.116),(.052,.453,.110,.120),
              (.101,.429,.084,.093),(.147,.416,.067,.076),(.198,.390,.056,.073),
              (.237,.357,.050,.062),(.268,.331,.055,.068),(.290,.317,.046,.048),(.300,.313,.024,.027)]
        rings=[]
        for (x,z),(yr,zr) in zip(smooth_points([row[:2] for row in rows],3),smooth_points([row[2:] for row in rows],3)):
            rings.append([xyz(x,yr*C(a*TAU/36),z+zr*S(a*TAU/36)) for a in range(36)])
        facial_clay.append(skin('Sculpted poll, nasal bridge and lips',rings,colour))
        facial_clay.append(ell('Rounded lower lip',.258,0,.303,.041,.045,.030,colour,-.52))
        for side in (-1,1):
            facial_clay.append(ell('Convex masseter',.037,side*.057,.427,.088,.054,.084,colour,-.26))
            facial_clay.append(ell('Quiet eye socket',.108,side*.066,.475,.035,.017,.024,colour,-.21))
            ell('Tear-shaped eye',.108,side*.080,.475,.018,.007,.010,p['eye'],-.20)
            line('Defined upper eyelid',[(.078,side*.077,.485,.001),(.095,side*.085,.489,.005),
                 (.116,side*.083,.486,.0045),(.134,side*.070,.479,.001)],colour,.007)
            ell('Velvety nostril',.265,side*.046,.341,.021,.009,.012,p['eye'],-.60)
            line('Soft rim of nostril',[(.247,side*.047,.335,.002),(.251,side*.05,.350,.0065),
                 (.268,side*.051,.353,.005),(.278,side*.046,.346,.002)],colour,.005)
            line('Incised mouth',[(.231,side*.047,.309,.001),(.250,side*.050,.302,.0018),
                 (.274,side*.051,.298,.0023),(.291,side*.042,.304,.001)],locks,.003)
            # Curved pinnae, with smaller, recessed, darker inner leaves.
            def ear_x(x,z):
                return x+side*.037*max(0.,min(1.,(z-.53)/.085))
            ez=.623-(side+1)*.007
            section('Pointed pinna',[(xyz(ear_x(x,z),y,z)[2],xyz(ear_x(x,z),y,z)[0],xyz(ear_x(x,z),y,z)[1],w*scale,d*scale)
                    for x,y,z,w,d in [(.014,side*.047,.522,.031,.023),(.012,side*.048,.548,.032,.026),
                    (.020,side*.057,.573,.023,.020),(.031,side*.067,ez,.008,.006),(.038,side*.068,ez+.012,.001,.001)]],colour)
            line('Hollow fold inside ear',[(ear_x(x,z),y,z,r) for x,y,z,r in
                [(.004,side*.069,.546,.003),(.013,side*.074,.562,.008),
                 (.027,side*.076,.588,.003),(.034,side*.074,ez,.001)]],locks,.005)
        # Burnish the jaw into the swept neck as in one fired porcelain cast.
        # Only the base clay is fused; eyelids, ears and carved locks retain their edges.
        import bmesh
        bpy.ops.object.select_all(action='DESELECT')
        for shell in facial_clay:
            bm=bmesh.new()
            bm.from_mesh(shell.data)
            bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
            bm.to_mesh(shell.data)
            bm.free()
            shell.select_set(True)
        bpy.context.view_layer.objects.active=facial_clay[0]
        bpy.ops.object.join()
        bust=bpy.context.object
        bust.name='Burnished equine neck, cheek and nose'
        bust.data.remesh_voxel_size=.0065*scale
        bpy.ops.object.voxel_remesh()
        burnish=bust.modifiers.new('Slip across masseter and poll','SMOOTH')
        burnish.factor=.72
        burnish.iterations=7
        bpy.ops.object.modifier_apply(modifier=burnish.name)
        polish=bust.modifiers.new('Even ceramic surface','DECIMATE')
        polish.ratio=.38
        bpy.ops.object.modifier_apply(modifier=polish.name)
        for polygon in bust.data.polygons:
            polygon.use_smooth=True
        # The mane grows from the poll and turns into the withers. A shared
        # solid saddle carries the locks over the crest when seen from above.
        saddle = [
            (.050,.554,.044,.035), (.002,.558,.046,.048),
            (-.058,.529,.047,.061), (-.114,.482,.044,.067),
            (-.157,.415,.045,.078), (-.184,.336,.052,.085),
            (-.190,.257,.054,.083), (-.174,.183,.040,.083),
            (-.150,.111,.023,.066), (-.087,.052,.016,.047),
            (-.048,.018,.002,.024),
        ]
        if sign < 0:
            saddle = [(x,z-.008+.013*S(math.pi*i/(len(saddle)-1)),w*.86,b)
                      for i,(x,z,w,b) in enumerate(saddle)]
        band = smooth_points(saddle,4)
        rails = []
        for i,(x,z,w,b) in enumerate(band):
            d = band[min(i+1,len(band)-1)]-band[max(i-1,0)]
            h = math.hypot(d.x,d.y)
            nx,nz = d.y/h,-d.x/h
            rails.append([xyz(x+w*nx*C(t*TAU/36),b*S(t*TAU/36),z+w*nz*C(t*TAU/36))
                          for t in range(36)])
        skin('Glazed crest from poll to withers',rails,locks)

        def carved_lock(label,path,width,depth,flutes,side):
            # Stations contain x, z, distance from the medial plane, and fullness.
            # Varying the relief across a closed leaf cuts grooves directly
            # into its surface; the ridge and tip share the same porcelain.
            stations=smooth_points(path,5)
            rings=[]
            for j,(x,z,y,f) in enumerate(stations):
                x+=.031*math.exp(-((z-.27)/.133)**2)
                d=stations[min(j+1,len(stations)-1)]-stations[max(0,j-1)]
                length=math.hypot(d.x,d.y)
                nx,nz=d.y/length,-d.x/length
                phase=j/(len(stations)-1)
                row=[]
                for k in range(32):
                    a=TAU*k/32; u=C(a); face=S(a)
                    arch=max(0.,face)
                    wave=0.
                    for center,weight in flutes:
                        channel=u-center-.06*S(phase*math.pi*1.35+center)
                        wave+=weight*math.exp(-channel*channel/.011)
                    relief=face if face<0 else arch*(1.+wave)
                    spread=max(.001,f)*width*u
                    proud=y+max(.001,f)*depth*relief
                    row.append(xyz(x+spread*nx,side*proud,z+spread*nz))
                rings.append(row)
            skin(label,rings,colour if sign<0 else locks)

        # Each clay lock takes a distinct line, narrows at its base and returns
        # into the crest. The upper tips lift; lower ones run down the neck.
        if sign>0:
            locks_plan=(
                ('Top swept leaf', .028,.017,
                 [(.051,.553,.027,.09),(.014,.564,.040,.83),(-.032,.567,.047,1.),
                  (-.075,.555,.050,.80),(-.111,.541,.047,.53),(-.144,.548,.032,.035)]),
                ('Long wave at poll',.032,.019,
                 [(.018,.541,.048,.12),(-.030,.538,.065,.75),(-.081,.523,.065,1.),
                  (-.130,.500,.065,.91),(-.170,.486,.053,.54),(-.194,.495,.032,.03)]),
                ('Fold behind ear',.030,.016,
                 [(-.036,.520,.069,.10),(-.072,.495,.081,.67),(-.117,.470,.083,1.),
                  (-.169,.442,.075,.92),(-.201,.413,.062,.61),(-.216,.384,.046,.03)]),
                ('Falling center tress',.029,.016,
                 [(-.092,.479,.077,.08),(-.127,.440,.083,.69),(-.169,.395,.083,1.),
                  (-.190,.347,.082,.86),(-.197,.301,.076,.57),(-.189,.251,.069,.03)]),
                ('Sickle above withers',.026,.015,
                 [(-.144,.420,.071,.07),(-.176,.367,.085,.65),(-.196,.303,.080,1.),
                  (-.195,.247,.080,.94),(-.177,.194,.081,.73),(-.144,.149,.081,.32),
                  (-.119,.135,.075,.03)]),
                ('Long returning tip',.028,.015,
                 [(-.191,.316,.068,.04),(-.203,.262,.074,.69),(-.198,.209,.081,.94),
                  (-.174,.158,.084,1.),(-.133,.118,.089,.77),(-.080,.087,.096,.44),
                  (-.057,.069,.097,.03)]))
        else:
            locks_plan=(
                ('Rose silk at the poll',.029,.014,
                 [(.064,.551,.028,.05),(.019,.572,.034,.79),(-.031,.578,.045,1.),
                  (-.074,.566,.052,.78),(-.110,.560,.046,.42),(-.131,.567,.034,.03)]),
                ('Rose veil',.039,.016,
                 [(.033,.538,.057,.09),(-.014,.546,.072,.67),(-.059,.536,.078,1.),
                  (-.103,.513,.080,.94),(-.157,.480,.071,.77),(-.200,.466,.057,.40),
                  (-.219,.466,.047,.03)]),
                ('Rose parted veil',.033,.015,
                 [(-.036,.518,.070,.05),(-.083,.499,.083,.62),(-.127,.465,.083,1.),
                  (-.166,.429,.083,.94),(-.194,.389,.072,.57),(-.214,.357,.060,.03)]),
                ('Rose braided tail',.033,.015,
                 [(-.111,.461,.072,.04),(-.144,.418,.085,.69),(-.181,.370,.081,.98),
                  (-.197,.316,.081,1.),(-.196,.261,.078,.71),(-.175,.212,.081,.35),
                  (-.153,.189,.078,.035)]),
                ('Fine rose tip',.024,.012,
                 [(-.180,.343,.066,.03),(-.196,.290,.080,.60),(-.192,.231,.083,.90),
                  (-.173,.177,.088,1.),(-.137,.134,.093,.65),(-.091,.108,.096,.20),
                  (-.070,.095,.096,.025)]))
        for index,(name,width,depth,path) in enumerate(locks_plan):
            flutes=((-0.57,.35),(.02,.24),(.48,.36)) if index%2==0 else ((-.38,.65),(.27,.60))
            for side in (-1,1):
                carved_lock(name,path,width,depth,flutes,side)
        for side in (-1,1):
            carved_lock('Parted fringe',[(.028,.568,.010,.08),(.055,.577,.032,.66),
                        (.082,.558,.044,.78),(.100,.536,.047,.50),(.119,.517,.049,.03)],
                        .018,.010,((-.32,.26),(.41,.38)),side)
    horse(1,1,.10,p['body'],p['hair'])
    horse(-1,.80,-.143,p['soft'],p['hair2'])


def rook(p):
    foot(.351,p)
    # A lancet arch bored through both elevations. The reverse has matching
    # piers. The vault is solid at the roof and open all the way through at foot.
    arch=[(0,.801),(.045,.752),(.090,.701),(.121,.637),(.128,.570),(.128,.159),(.261,.159),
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
            stem('Hammered gilt inner arris',[(side*(x-.008),face*.180,z) for x,z in arch[:6]],p['gold'],.005)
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
        section('Champagne keystone',[(.752,0,face*.184,.003,.006),(.797,0,face*.192,.020,.013),
             (.847,0,face*.196,.030,.020),(.902,0,face*.191,.026,.016),(.928,0,face*.186,.002,.006)],p['gold'])
    lathe('Ogee roof cornice',[(.869,.260),(.876,.280),(.884,.300),(.893,.302),(.903,.287),(.924,.294)],p['body'],yscale=.82)
    lathe('Gilded parapet sill',[(.894,.300),(.898,.303),(.904,.300)],p['gold'],yscale=.82)
    lathe('Roof with a well',[(.901,.282),(.917,.292),(.961,.292),(.961,.246),(.934,.242),(.928,.050)],p['body'],yscale=.82)
    # Individually rounded battlements, built on elliptical arcs.
    for q in range(10):
        th=q*TAU/10+math.pi/10;angles=[th+(.5-j/9)*.36 for j in range(10)]
        rings=[]
        for z,r0,r1 in ((.943,.249,.291),(.954,.247,.296),(1.019,.244,.296),(1.028,.247,.292)):
            rings.append([(r1*C(a),r1*.82*S(a),z) for a in angles]+[(r0*C(a),r0*.82*S(a),z) for a in reversed(angles)])
        skin('Castellated parapet merlon',rings,p['body'],False)
        stem('Metal battlement lip',[(.293*C(a),.293*.82*S(a),1.027) for a in angles],p['gold'],.0035,samples=1)


def queen(p):
    foot(.335,p)
    top=mantle(p,.311,.55)
    for sign in (-1,1):
        for face in (-1,1):
            rows=[]
            for j in range(18):
                t=j/17
                x=.025+.237*t
                y=.260*math.sqrt(max(0,1-(x/.30)**2))
                upper=.159+.086*math.sin(math.pi*t)**.65
                rows.append([(sign*x,face*(y+.017*S(u*math.pi)),.156+(upper-.156)*u) for u in (0,.25,.5,.75,1)])
            verts=[v for row in rows for v in row]
            faces=[(j*5+i,j*5+i+1,(j+1)*5+i+1,(j+1)*5+i) for j in range(17) for i in range(4)]
            mesh('Inlaid celadon palmette at the royal foot',verts,faces,p['accent'])
            stem('Gold edging of enamel at foot',[(*row[-1],.005) for row in rows],p['gold'],samples=1)
    lathe('Open porcelain calyx',[(top-.009,.186),(top+.002,.195),(top+.014,.202),
          (top+.021,.188),(top+.018,.161),(top+.005,.128),(top,.08)],p['body'])
    lathe('Gold coronet at shoulder',[(top+.001,.194),(top+.007,.204),(top+.013,.201)],p['gold'])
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
                             (-y-.023 if not outer else y+.034), w*(.76 if outer else 1),d))
            section('Convex solar shield petal',leaf,p['body'],n=40,interp=4)
            for edge in (-1,1):
                stem('Fine gilt lip of shield',[(x+edge*w*.97,y-d*.18,z,.0037) for z,x,y,w,d in leaf],p['gold'])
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
        peak=(.5+.5*C(6*(a+math.pi/2)))**.84
        height=(.071+.055*peak)*t
        r=.210+.032*t+.012*peak*t
        return r*C(a),.70*r*S(a),1.037+height+.005*C(2*a)-.032*abs(S(a))**5*(1-t)
    rings=[]
    for t,dr in ((0,-.013),(0,0),(.38,.002),(1,0),(1,-.011),(.05,-.012)):
        rings.append([(x+dr*C(i*TAU/n),y+dr*S(i*TAU/n)*.7,z) for i in range(n) for x,y,z in [crown(i*TAU/n,t)]])
    skin('Open eight-lobed Janus diadem',rings,p['body'])
    stem('Hammered diadem rim',[(*crown(i*TAU/n,1),.005) for i in range(n+1)],p['gold'],samples=1)
    stem('Circlet at brow',[(*crown(i*TAU/n,0),.006) for i in range(n+1)],p['gold'],samples=1)
    for i in range(6):
        a0=-math.pi/2+i*TAU/6
        for direction in (-1,1):
            path=[]
            for j in range(15):
                f=j/14; angle=a0+direction*f*TAU/12
                x,y,z=crown(angle,.98-.81*f**2)
                path.append((1.014*x,1.016*y,z,.0037))
            stem('Petal lancet set in the open crown',path,p['gold'],samples=1)
    for f in (-1,1):
        stem('Tall central fleur-de-lis',[(0,f*.153,1.052,.002),(0,f*.173,1.115,.013),
             (0,f*.165,1.167,.017),(0,f*.144,1.210,.011),(0,f*.123,1.287,.004)],p['gold'])
        for sign in (-1,1):
            stem('Gold edge at the coronet jewel',[(0,f*.166,1.109,.002),(sign*.031,f*.177,1.151,.005),
                 (sign*.039,f*.174,1.174,.006),(sign*.020,f*.168,1.202,.005),
                 (0,f*.144,1.247,.004)],p['gold'])
        ball('Janus cabochon',(0,f*.172,1.167),(.028,.014,.037),p['royal'])
    ball('Crown point',(0,0,1.293),(.015,.016,.018),p['gold'])
    # Bridge the two front and rear finials over the open crown at the top.
    stem('Fore-to-aft crest',[(0,-.13,1.26,.004),(0,-.074,1.276,.004),
         (0,0,1.296,.007),(0,.074,1.276,.004),(0,.13,1.26,.004)],p['gold'])


def materials(white):
    if white:
        scheme={'body':('Blush ivory','f6dbc3'), 'soft':('Shell pink','d3aaad'), 'accent':('Sage porcelain','8fa58d'),
                'hair':('Satin ivory','d7b79d'),'hair2':('Cameo rose','b99794'),'face':('Ivory cameo','f0d7c3'),
                'face2':('Rose cameo','e6c6bd'),'shade':('Warm umber slip','836352'),'eye':('Raw umber','614341')}
    else:
        scheme={'body':('Aubergine porcelain','46243d'),'soft':('Heather porcelain','a67a86'),'accent':('Heather enamel','925b73'),
                'hair':('Deep plum mane','392039'),'hair2':('Rosewood relief','a57567'),'face':('Warm bisque cameo','cda89a'),
                'face2':('Cool bisque cameo','c3a09a'),'shade':('Mulberry slip','321b31'),'eye':('Black plum','25182a')}
    p={key:clay(name,rgb,.19 if key in ('body','accent','soft') else .27,coat=.46) for key,(name,rgb) in scheme.items()}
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
    packed=bytearray()
    views=[]; views_by_content={}; remap=[]
    for view in doc['bufferViews']:
        start=view.get('byteOffset',0)
        data=bytes(original[start:start+view['byteLength']])
        desc={k:v for k,v in view.items() if k!='byteOffset'}
        key=(json.dumps(desc,sort_keys=True),data)
        if key not in views_by_content:
            packed.extend(bytes(-len(packed)%4))
            desc['byteOffset']=len(packed)
            packed.extend(data)
            views_by_content[key]=len(views)
            views.append(desc)
        remap.append(views_by_content[key])
    doc['bufferViews']=views
    accessors=[]; accessors_by_content={}; lookup=[]
    for desc in doc['accessors']:
        desc['bufferView']=remap[desc['bufferView']]
        key=json.dumps(desc,sort_keys=True)
        if key not in accessors_by_content:
            accessors_by_content[key]=len(accessors)
            accessors.append(desc)
        lookup.append(accessors_by_content[key])
    doc['accessors']=accessors
    for model in doc['meshes']:
        for primitive in model['primitives']:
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
    image=bpy.data.images.load(str(ART/'concept.png'));image.pack()
    reference=bpy.data.objects.new('ImageGen original · front elevation',None)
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
