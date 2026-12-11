"""Engraved ivory and nephrite chess set. One unit equals a board square."""
import argparse
import math
import sys
from pathlib import Path
import bpy
import bmesh
sys.dont_write_bytecode=True
from mathutils import Vector, noise
ART=Path(__file__).resolve().parent
sys.path.insert(0,str(ART.parents[3]/'packages/chess-table/art'))
from atelier import ball, clay, lathe, mesh, section, share_army_geometry, skin, smooth_points, stem
C,S,TAU=math.cos,math.sin,math.tau
ROLES=('pawn','knight','bishop','rook','queen','king')

def palette(white):
    def make(name,colour,rough,metal=0):
        return bpy.data.materials.get(name) or clay(name,colour,rough,metal,.29)
    return dict(stone=make('Carved ivory' if white else 'Polished nephrite','eddabb' if white else '304127',.27),
                groove=make('Warm ivory relief' if white else 'Deep green relief','c49f78' if white else '203527',.34),
                gold=make('Old matte gold','a67c37',.36,.62),bright=make('Burnished edge of the seal','cfaa62',.31,.68),
                bead=make('Forest jade bead' if white else 'Pale celadon bead','427536' if white else 'a2c3a0',.22,.04),
                gem=make('Translucent jade cabochon','466840',.15,.12),pearl=make('Cultured pearl','eddfbf',.22,.13),
                incision=make('Shadow in carved stone','42392b' if white else '172119',.37))

def ring(name,r,z,minor,mat,center=(0,0),facets=64):
    hollow_surface(name,[
        [(center[0]+(r+minor*C(a*TAU/12))*C(i*TAU/facets),
          center[1]+(r+minor*C(a*TAU/12))*S(i*TAU/facets),z+minor*S(a*TAU/12))
         for i in range(facets)] for a in range(12)
    ],mat)

def hollow_surface(name, rings, material):
    """Close the section around the rim, preserving the opening when seen from above."""
    n=len(rings[0])
    return mesh(name,[vertex for row in rings for vertex in row],[
        (i*n+j,i*n+(j+1)%n,((i+1)%len(rings))*n+(j+1)%n,((i+1)%len(rings))*n+j)
        for i in range(len(rings)) for j in range(n)
    ],material)

def setting(p,x,y,z,size,gem=None):
    ball('Burnished cabochon rim',(x,y,z),(size*1.14,size*.50,size*1.30),p['gold'],24,16)
    ball('Proud faceted stone',(x,y-.009 if y<0 else y+.009,z),(size*.92,size*.52,size*1.03),gem or p['gem'],28,15)

def bullion(p,r,z0,z1):
    profile=[(z0,r*.96),(z0+.007,r),(z1-.007,r),(z1,r*.97),(z1,r*.90),(z0,r*.90)]
    hollow_surface('Stamped gold cuff',[
        [(rad*C(i*TAU/52),rad*S(i*TAU/52),z) for i in range(52)] for z,rad in profile
    ],p['gold'])
    for z in (z0+.005,z1-.005): ring('Rope border',r,z,.004,p['bright'])
    for i in range(16):
        a=TAU*i/16
        curve=[]
        for j in range(11):
            t=j/10;b=a+.36*t
            curve.append((r*1.006*C(b),r*1.006*S(b),z0+.010+(z1-z0-.018)*(.5+.43*S(2*math.pi*t)),.003))
        stem('Curving punch mark',curve,p['bright'],samples=1,sides=6)

def foot(p,r,top,facets=56):
    # Low metal edging and a polygonal carved belt, as in the stone original.
    lathe('Turned shoe',[(0,r*.94),(.006,r),(.020,r),(.027,r*.97),(.03,r*.94)],p['gold'])
    lathe('Lower row of seal facets',[(.026,r*.96),(.045,r*.975),(top-.025,r*.950),(top-.008,r*.89),(top,r*.78)],
          p['stone'],n=facets)
    ring('Polished lip',r*.964,.027,.005,p['bright'])
    for i in range(12):
        a=TAU*i/12
        path=[]
        for j in range(11):
            t=j/10;b=a+(TAU/12)*t
            radius=r*(.970-.038*S(math.pi*t))
            path.append((radius*C(b),radius*S(b),.036+(top-.060)*S(math.pi*t)**.86,.0032))
        stem('Scallop cut into stone',path,p['gold'] if facets>24 else p['groove'],samples=1,sides=6)
    ring('Table of the seal',r*.87,top-.006,.005,p['gold'])
    # Carved rose-petal scales on the ivory pomander and queen, and their jade twins.
    if facets>24:
        for i in range(14):
            a=TAU*i/14
            path=[]
            for j in range(20):
                t=j/19;u=a+.206*(.5-.5*C(math.pi*t));z=.035+(top-.047)*t
                rr=r*(.97-.057*t)
                path.append((rr*C(u),rr*S(u),z,.002+.003*S(math.pi*t)))
            stem('Fluted petals on the base',path,p['stone'],samples=1)
    for i in range(14):
        angle=i*TAU/14
        # A continuous carving in relief, rather than a wire dotted round the
        # perimeter. These short compound lobes make the stone foot readable.
        lobes=[]
        for j in range(13):
            t=j/12;rad=r*(.968-.081*t);z=.034+(top-.049)*t
            half=(.010+.167*S(t*math.pi)**.72)
            row=[]
            for k in range(11):
                u=2*k/10-1;a=angle+u*half
                rr=rad+(.009+.003*S(2*t*math.pi))*S(math.pi*t)**.66*(1-u*u)
                row.append((rr*C(a),rr*S(a),z))
            lobes.append(row)
        mesh('Scalloped stone relief on lower plinth',[q for row in lobes for q in row],
             [(j*11+k,j*11+k+1,(j+1)*11+k+1,(j+1)*11+k) for j in range(12) for k in range(10)],
             p['stone'])
        rim=[(*row[0],.0032) for row in lobes] + [(*row[-1],.0032) for row in lobes[::-1]]
        stem('Palmette edge',rim,p['bright'] if not facets%2 else p['stone'],samples=1)
    for f in (-1,1): setting(p,0,f*r*.96,top*.475,.019)

def flutes(p,r,z0,z1):
    stations=[(z0,.97),(z0+.014,.94),(z0+(z1-z0)*.20,.77),(z0+(z1-z0)*.52,.62),(z1-.018,.55),(z1,.57)]
    curve=smooth_points(stations,4)
    def radial(z,k,a):
        t=(z-z0)/(z1-z0)
        return r*k*(.948+.052*C(18*a+.08*t))
    skin('Eighteen hand-cut flutes',[[(radial(z,k,i*TAU/144)*C(i*TAU/144),
         radial(z,k,i*TAU/144)*S(i*TAU/144),z) for i in range(144)] for z,k in curve],p['stone'])
    for i in range(18):
        theta=i*TAU/18
        path=[(1.007*radial(z,k,theta)*C(theta),1.007*radial(z,k,theta)*S(theta),z,.002+.002*(1-(z-z0)/(z1-z0))) for z,k in curve]
        stem('Rounded palmette ridge',path,p['stone'],samples=1,sides=6)

def pawn(p):
    foot(p, .216, .112)
    lathe('Low turned foot beneath the hands', [
        (.096, .172), (.112, .179), (.124, .165), (.138, .128), (.147, .117),
    ], p['stone'])
    for side in (-1, 1):
        cx = side * .058
        section('Heel, thenar pad and outside of the cupped palm', [
            (.132, cx, 0, .051, .059), (.162, cx, 0, .052, .062),
            (.193, cx, 0, .053, .064), (.215, side*.061, 0, .060, .071),
            (.242, side*.076, 0, .074, .076), (.267, side*.095, .002, .067, .075),
            (.289, side*.116, .003, .056, .064), (.309, side*.138, .006, .039, .053),
            (.318, side*.150, .010, .022, .039),
        ], p['stone'])
        # Four parted fingers curl up from below the bead. Open air above
        # their tips is the distinction between the pawn and the tall mitre.
        for finger, (depth, reach, rise) in enumerate((
            (-.049, .133, .344), (-.018, .160, .367),
            (.017, .170, .372), (.049, .155, .348),
        )):
            joints = [
                (side*.097, depth*.60, .250, .027),
                (side*.120, depth*.85, .281, .025),
                (side*(reach-.008), depth, .309, .020),
                (side*(reach+.004), depth+.003, rise-.023, .017),
                (side*reach, depth+.006, rise-.009, .014),
                (side*(reach-.006), depth+.007, rise, .004),
            ]
            stem('Rounded finger %d' % (finger+1), joints, p['stone'], samples=5, sides=16)
            ball('Polished fingernail', (side*(reach+.012),depth+.003,rise-.020),
                 (.004, .011, .014), p['groove'],18,12,side*.19)
        for face in (-1, 1):
            stem('Fold at the cupped palm', [
                (side*.040, face*.054, .216, .001),
                (side*.065, face*.071, .226, .003),
                (side*.080, face*.073, .246, .003),
                (side*.097, face*.068, .257, .001),
            ], p['groove'],samples=3)
        stem('Thumb curling under the jade', [
            (side*.052,-.038,.212,.025), (side*.063,-.059,.234,.030),
            (side*.056,-.070,.255,.027), (side*.039,-.068,.274,.021),
            (side*.029,-.057,.288,.013), (side*.026,-.050,.294,.004),
        ], p['stone'], samples=5, sides=16)
        lathe('Separate gold bracelet', [
            (.153,.054), (.157,.060), (.185,.060), (.195,.054),
        ], p['gold'], n=40, center=(cx,0))
        for z in (.157,.190):
            ring('Bracelet lip', .060, z, .004, p['bright'], center=(cx,0), facets=36)
        for i in range(10):
            a=i*TAU/10
            stem('Stamped scroll on cuff', [
                (cx+.060*C(a+j*.06),.060*S(a+j*.06),.174+.007*S(j*math.pi/4),.0023)
                for j in range(9)
            ],p['bright'],samples=1)
    lathe('Bezel where the palms meet',[(.262,.042),(.276,.057),(.281,.056),(.289,.044)],
          p['gold'],n=36)
    ball('Round cabochon resting in the open hands',(0,0,.371),(.095,.095,.095),
         p['bead'],48,28)

def knight(p):
    foot(p,.298,.154,20)
    bullion(p,.226,.166,.224)
    for sign,scale,depth in ((-1,1,-.027),(1,.93,.036)):
        def xyz(x,y,z):
            # Each face turns a little toward its own forward three-quarter
            # elevation, the two noses remaining on opposite sides of the base.
            a=math.radians(12)
            return (sign*(.107+scale*(x*C(a)+y*S(a))),depth+scale*(y*C(a)-x*S(a)),.18+scale*z)
        def strand(name,points,material):
            return stem(name,[(*xyz(x,y,z),scale*r) for x,y,z,r in points],material,samples=4,sides=10)
        stations=[(.026,-.036,.138,.145),(.078,-.023,.151,.139),(.159,.019,.146,.139),
                  (.247,.008,.143,.126),(.344,-.039,.124,.116),(.434,-.063,.105,.106),
                  (.524,-.059,.107,.094),(.591,-.030,.094,.084),(.632,.005,.083,.073)]
        section('Arched neck and joined shoulder',[(xyz(x,0,z)[2],xyz(x,0,z)[0],depth,w*scale,d*scale) for z,x,w,d in stations],p['stone'])
        axis=[(-.048,.578,.085,.101),(-.010,.592,.105,.126),(.029,.573,.123,.123),
              (.064,.539,.095,.102),(.100,.510,.089,.092),(.137,.482,.082,.080),(.168,.450,.077,.069),
              (.192,.417,.073,.060),(.205,.401,.071,.056),(.221,.392,.070,.053),
              (.234,.390,.065,.044),(.240,.389,.044,.032),(.242,.388,.021,.023)]
        rings=[]
        # Width of the cheek follows the skull. The masseter grows out of the
        # facial surface; there is no separate ball mounted high on the skull.
        def face_width(x,z,z0,ry,rz):
            t=max(-1,min(1,(z-z0)/rz))
            cheek=.045*math.exp(-((x-.031)/.061)**2-((z-.536)/.065)**2)
            orbit=.008*math.exp(-((x-.082)/.031)**2-((z-.587)/.025)**2)
            return (ry+cheek-orbit)*math.sqrt(max(0,1-t*t))
        for x,z,ry,rz in smooth_points(axis,4):
            row=[]
            for j in range(48):
                a=j*TAU/48;zz=z+rz*S(a)
                yy=math.copysign(face_width(x,zz,z,ry,rz),C(a))
                row.append(xyz(x,yy,zz))
            rings.append(row)
        skin('Dished forehead, cheekbone, nose bridge and muzzle',rings,p['stone'])
        def skin_xyz(x,z,side,offset=0):
            for l,r in zip(axis,axis[1:]):
                if x<=r[0]:
                    t=max(0,(x-l[0])/(r[0]-l[0]))
                    z0,ry,rz=[l[i]+(r[i]-l[i])*t for i in (1,2,3)]
                    return xyz(x,side*(face_width(x,z,z0,ry,rz)+offset),z)
            return xyz(x,0,z)
        def facial_line(name,side,points,material):
            return stem(name,[(*skin_xyz(x,z,side,d),r*scale) for x,z,d,r in points],material,samples=4)
        for side in (-1,1):
            ball('Lid over the eye socket',skin_xyz(.080,.577,side,.001),(.031,.009,.018),p['groove'])
            ball('Carved almond eye',skin_xyz(.083,.579,side,.009),(.017,.010,.011),p['incision'])
            ball('Eye glint',skin_xyz(.087,.581,side,.016),(.006,.003,.003),p['gem'],18,10)
            facial_line('Domed supraorbital ridge',side,[(.054,.592,-.003,.002),(.064,.599,0,.009),
                 (.078,.600,.002,.012),(.094,.591,.001,.010),(.104,.580,0,.002)],p['stone'])
            facial_line('Upper lid',side,[(.063,.577,.004,.002),(.076,.586,.007,.004),
                 (.088,.584,.007,.004),(.10,.576,.002,.002)],p['stone'])
            ball('Nostril',skin_xyz(.219,.404,side,.002),(.022,.007,.013),p['incision'])
            facial_line('Raised nostril rim',side,[(.201,.400,0,.002),(.211,.413,.001,.008),
                    (.224,.415,.002,.007),(.233,.407,0,.002)],p['stone'])
            facial_line('Engraved mouth',side,[(.167,.395,0,.001),(.183,.377,.001,.0025),
                    (.211,.369,.001,.004),(.235,.378,.001,.001)],p['groove'])
            section('Pointed hollow ear',[(xyz(x,y,z)[2],xyz(x,y,z)[0],xyz(x,y,z)[1],w*scale,d*scale)
                    for x,y,z,w,d in [(-.019,side*.041,.615,.041,.028),(-.022,side*.050,.653,.036,.027),
                     (-.029,side*.059,.697,.023,.020),(-.049,side*.068,.739,.011,.010),(-.055,side*.070,.752,.001,.001)]],p['stone'])
            strand('Recess inside pinna',[(-.01,side*.072,.65,.002),(-.027,side*.083,.681,.010),(-.050,side*.078,.73,.001)],p['groove'])
            # Full gold bridle, cheek rosettes and nose strap remain visible on either side.
            def strap(name,stations):
                centers=smooth_points(stations,4);rows=[]
                for idx,(x,z,width) in enumerate(centers):
                    prev=centers[max(0,idx-1)];nxt=centers[min(len(centers)-1,idx+1)]
                    dx=nxt[0]-prev[0];dz=nxt[1]-prev[1];mag=math.hypot(dx,dz) or 1
                    ux,uz=-dz/mag,dx/mag
                    rows.append([skin_xyz(x+ux*width*t,z+uz*width*t,side,h) for t,h in
                                 ((-1,.003),(-.83,.006),(.83,.006),(1,.003),(.82,0),(-.82,0))])
                skin(name,rows,p['gold'],False)
            strap('Broad gilt cheek strap',[(.004,.648,.008),(.032,.616,.012),(.073,.566,.011),
                 (.120,.512,.010),(.164,.456,.012),(.191,.417,.008)])
            strap('Broad bit noseband',[(.150,.492,.008),(.160,.493,.009),(.179,.465,.011),
                 (.190,.447,.011),(.211,.417,.007)])
            # A real open ring hangs from the cheek strap onto the bit.
            wire=[(*skin_xyz(.192+.013*C(i*TAU/32),.420+.016*S(i*TAU/32),side,.010),.0042) for i in range(33)]
            stem('Gilt ring on the bit',wire,p['bright'],samples=1)
            for x,z in ((.035,.616),(.184,.433)):
                ball('Bridle rosette',skin_xyz(x,z,side,.009),(.022,.012,.024),p['bright'],22,12)
                ball('Raised centre of rosette',skin_xyz(x,z,side,.018),(.010,.008,.011),p['gold'],18,10)
            # A broad braided mane ridge anchors the smaller waved locks into
            # the full, continuous neck. It tapers to a point at shoulder level.
            strand('Broad mane falling over the pinion',[(-.016,side*.060,.685,.016),(-.082,side*.070,.652,.039),
                    (-.119,side*.066,.587,.039),(-.158,side*.06,.516,.034),(-.169,side*.065,.396,.022),
                    (-.140,side*.089,.303,.009),(-.092,side*.091,.269,.002)],p['groove'])
            for i in range(13):
                t=i/12
                z=.673-.389*t;x=-.013-.134*S(t*math.pi*.79)
                strand('Combed mane crest',[(x+.035,side*.034,z-.009,.003),(x-.007,side*.051,z+.019,.015),
                    (x-.054,side*.067,z+.034,.020),(x-.083,side*.076,z+.021,.015),
                    (x-.112,side*.078,z-.003,.010),(x-.119,side*.059,z-.028,.001)],p['groove'])
            # The long lower locks are attached to the breast, as deep relief.
            # Their width vanishes into the stone at both ends.
            def breast_depth(x,z):
                for left,right in zip(stations,stations[1:]):
                    if z<=right[0]:
                        t=max(0,(z-left[0])/(right[0]-left[0]))
                        cx,rx,ry=(left[i]+(right[i]-left[i])*t for i in (1,2,3))
                        return ry*math.sqrt(max(.035,1-((x-cx)/rx)**2))
                return .099
            for k in range(4):
                rows=[]
                for j in range(32):
                    t=j/31
                    z=.033+.35*t+.011*k*t
                    x=.037-.024*k +.060*S(2*math.pi*t)-.096*t
                    w=(.012+.006*S(math.pi*t))*(.21+.79*S(math.pi*t)**.66)
                    row=[]
                    for i in range(16):
                        a=i*TAU/16; xx=x+w*C(a)
                        y=breast_depth(xx,z)+.003+.013*S(a)*S(math.pi*t)**.65
                        row.append(xyz(xx,side*y,z))
                    rows.append(row)
                skin('Flowing curl carved into the breast',rows,p['stone'])
    setting(p,0,-.224,.198,.032)

def bishop(p):
    foot(p,.262,.122,22)
    flutes(p,.248,.127,.319)
    bullion(p,.143,.312,.384)
    for face in (-1,1):
        setting(p,0,face*.142,.349,.029)
    # The wide solid leaf and its bevel remain visible from a raised camera.
    # The two leaves meet at the ends but stay separated in the middle.
    stations=[
        (.376,.048,.045,.072),(.425,.071,.061,.084),(.507,.118,.074,.100),
        (.606,.147,.079,.108),(.685,.155,.078,.115),(.768,.143,.074,.111),
        (.846,.112,.060,.094),(.904,.080,.045,.074),(.953,.046,.032,.055),
        (.990,.019,.018,.034),(1.004,.012,.014,.025),
    ]
    def blade_face(z, fraction, side, face, offset=0):
        for lower,upper in zip(stations,stations[1:]):
            if z<=upper[0]:
                t=max(0,(z-lower[0])/(upper[0]-lower[0]))
                x,w,d=[lower[i]+t*(upper[i]-lower[i]) for i in (1,2,3)]
                return (side*(x+w*fraction),face*(d*math.sqrt(1-fraction*fraction)+offset),z)
        raise ValueError('Relief outside mitre')
    for side in (-1,1):
        section('Full carved leaf of the mitre',[
            (z,side*x,0,w,d) for z,x,w,d in stations
        ],p['stone'],n=48,interp=4)
        for face in (-1,1):
            stem('Recess along the inner bevel',[
                (side*(x-.77*w),face*d*.68,z,.008) for z,x,w,d in stations
            ],p['groove'],samples=3,sides=10)
            stem('Inlaid border of the inner leaf',[
                (side*(x-.81*w),face*d*.64,z,.005) for z,x,w,d in stations
            ],p['gold'],samples=3,sides=10)
            stem('Midrib of the upright leaf',[
                (side*(x+.10*w),face*d*.98,z,.010) for z,x,w,d in stations
            ],p['stone'],samples=3,sides=12)
            for z,_,_,_ in stations[2:8]:
                rows=[]
                for j in range(13):
                    t=j/12
                    mid=.05+.62*t
                    half=.17*S(math.pi*t)**.8+.006
                    rows.append([blade_face(z-.030+.069*t,mid+half*C(k*TAU/14),
                        side,face,.001+.009*S(math.pi*t)*S(k*TAU/14)) for k in range(14)])
                skin('Laurel leaflet carved in the thickness of the mitre',rows,p['groove'])
    lathe('Axle of the suspended pearl',[
        (.380,.009),(.574,.009),(.581,.017),(.595,.012),(.610,.008),
        (.712,.009),(.730,.017),(.746,.011),(.754,.007),(.996,.007),
    ],p['gold'],n=28)
    ball('Pearl in the open leaf',(0,0,.649),(.054,.054,.056),p['pearl'],40,24)
    for side in (-1,1):
        stem('Transverse pearl pin',[(side*.049,0,.649),(side*.106,0,.649)],p['gold'],.007)
    lathe('Pointed lily finial',[
        (.982,.012),(.991,.028),(1.003,.027),(1.010,.018),
        (1.021,.030),(1.034,.036),(1.050,.027),(1.079,.001),
    ],p['gold'],n=12)

def block(name,loc,dimensions,p,bevel=.004):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0))
    o=bpy.context.object;o.name=name
    for v in o.data.vertices:
        v.co=Vector(tuple(v.co[i]*dimensions[i]+loc[i] for i in range(3)))
    o.data.materials.append(p)
    mod=o.modifiers.new('Worn chisel edge','BEVEL');mod.width=bevel;mod.segments=2
    return o

def wedge(name,cx,outer,inner,low,high,a,b,material,scale_y=1):
    # Each tower is assembled in staggered courses of fitted stone blocks.
    arcs=[a+(b-a)*t/5 for t in range(6)]
    rings=[]
    for z,dr in ((low,.0010),(low+.002,0),(high-.002,0),(high,.0010)):
        rings.append([(cx+(outer-dr)*C(u),(outer-dr)*scale_y*S(u),z) for u in arcs]+
               [(cx+(inner+dr)*C(u),(inner+dr)*scale_y*S(u),z) for u in reversed(arcs)])
    return skin(name,rings,material,False)

def rook(p):
    foot(p,.37,.15,26)
    for sign in (-1,1):
        x=sign*.204
        for row in range(5):
            z=.151+.091*row; r=.137 if row==0 else .128-.002*min(row,3)
            for i in range(16):
                a=(i+(row%2)*.5)*TAU/16
                # A cut window on the outward face is an actual hollow slot.
                if row==3 and abs((a+math.pi/2+math.pi)%(TAU)-math.pi)<.28: continue
                wedge('Ashlar course',x,r,.085,z+.001,z+.090,a+.004,a+TAU/16-.004,p['stone'])
        for face in (-1,1):
            # Two narrow edge piers and a carved arch frame the window, while
            # the recessed bore still admits light from the opposite side.
            for off in (-.039,.039):
                block('Window jamb',(x+off,face*.112,.444),(.028,.021,.111),p['stone'])
            path=[(x-.031,face*.126,.398),(x-.031,face*.126,.467),(x-.020,face*.128,.489),
                  (x,face*.129,.505),(x+.020,face*.128,.489),(x+.031,face*.126,.467),(x+.031,face*.126,.398)]
            stem('Engaged lancet at tower window',path,p['stone'],.009,samples=3)
        wall=[(.602,.119),(.626,.124),(.641,.136),(.651,.142),(.663,.141),(.663,.091),(.602,.086)]
        hollow_surface('Open capital of the watchtower',[
            [(x+r*C(i*TAU/40),r*S(i*TAU/40),z) for i in range(40)] for z,r in wall
        ],p['stone'])
        for z,r in ((.631,.127),(.662,.141)):ring('Gold collar of crown',r,z,.006,p['gold'],center=(x,0),facets=42)
        for i in range(12):
            a=TAU*i/12
            path=[]
            for j in range(9):
                t=j/8;u=a+TAU*t/12;r=.139
                path.append((x+r*C(u),r*S(u),.644+.024*S(t*math.pi),.003))
            stem('Arcaded capital frieze',path,p['bright'],samples=1)
        for i in range(8):
            a=i*TAU/8
            wedge('Merlon',x,.144,.101,.666,.743,a+.030,a+.46,p['stone'])
            wedge('Course under battlements',x,.138,.099,.654,.693,a,a+TAU/8,p['stone'])
    # Barrel vault and discrete trapezoidal voussoirs enclose a true opening.
    for i in range(15):
        a,b=i*math.pi/15,(i+1)*math.pi/15
        rr=.165;rad=.101;zc=.290
        coords=[(rad*C(a),zc+rad*S(a)),(rr*C(a),zc+rr*S(a)),
                (rr*C(b),zc+rr*S(b)),(rad*C(b),zc+rad*S(b))]
        mesh('Gilt arch stone',[(x,y,z) for y in (-.113,.113) for x,z in coords],
            [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],p['gold'] if i%3 else p['bright'],False)
    for sign in (-1,1):
        for j in range(2):block('Arch pier',(sign*.131,0,.185+.067*j),(.058,.223,.064),p['stone'])
    # Front and reverse spandrels cover the shoulders high above the visible opening.
    arch=[(-.174,.543),(.174,.543),(.174,.28)]+[(.156*C(i*math.pi/20),.283+.156*S(i*math.pi/20)) for i in range(21)]
    n=len(arch);v=[(x,y,z) for y in (-.096,.096) for x,z in arch]
    mesh('Deep central bridge',v,[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+
         [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],p['stone'],False)
    for f in (-1,1):
        for i in range(5):block('Parapet bridge stone',(-.132+i*.066,f*.094,.521),(.065,.019,.044),p['stone'])

def queen(p):
    foot(p,.294,.147)
    flutes(p,.259,.142,.405)
    bullion(p,.155,.395,.449)
    for face in (-1,1):
        setting(p,0,face*.244,.152,.027)
    # The five radial leaves share a coronet but open towards separate pearls.
    # Its deep central well and the scallops between leaves read at board height.
    collar=[(.420,.133),(.432,.160),(.454,.171),(.479,.169),(.480,.143),
            (.457,.140),(.436,.123),(.421,.123)]
    hollow_surface('Gold lip around the hollow crown',[
        [(r*S(j*TAU/70),-.86*r*C(j*TAU/70),z) for j in range(70)] for z,r in collar
    ],p['gold'])
    rims=[]
    for radius,z,crest in ((.141,.435,0),(.163,.443,0),(.164,.463,.045),
                            (.149,.466,.044),(.139,.441,0)):
        rim=[]
        for j in range(120):
            theta=j*TAU/120
            scallop=(.5+.5*C(5*theta))**1.5
            rim.append((radius*S(theta),-.86*radius*C(theta),z+crest*scallop))
        rims.append(rim)
    hollow_surface('Continuous scalloped ivory circlet under the five leaves',rims,p['stone'])
    bowl=[(.454,.140),(.465,.141),(.460,.129),(.440,.105),(.427,.055),(.424,.002),
          (.413,.002),(.415,.086)]
    hollow_surface('Concave fluted stone below the open crown',[
        [(r*S(j*TAU/100),-.86*r*C(j*TAU/100),z+.003*C(j*TAU/100*10)*r/.14)
         for j in range(100)] for z,r in bowl
    ],p['groove'])
    for i in range(5):
        angle=i*TAU/5
        high=.917-.113*abs(S(angle))**1.5
        depth_scale=.86
        def at(radius, tangential, z):
            return (radius*S(angle)+tangential*C(angle),
                    depth_scale*(-radius*C(angle)+tangential*S(angle)),z)
        # Each station describes a sculpted, convex lance with a separate
        # rear face. Its shoulders widen above the valleys into a cusped leaf.
        stations=[
            (0,.145,.092,.032),(.09,.153,.087,.033),
            (.22,.170,.061,.029),(.37,.191,.043,.027),
            (.52,.220,.041,.028),(.64,.247,.057,.032),
            (.72,.263,.073,.035),(.78,.273,.052,.030),
            (.88,.288,.028,.021),(1,.304,.015,.013),
        ]
        rows=[]
        for t,r,width,thickness in smooth_points(stations,4):
            z=.447+(high-.447)*t
            rows.append([at(r+thickness*C(j*TAU/24),width*S(j*TAU/24),z) for j in range(24)])
        skin('Carved ivory petal with sculpted outer cusp',rows,p['stone'])
        for face in (-1,1):
            stem('Raised centre rib on the crown leaf',[
                (*at(r+face*d,0,.447+(high-.447)*t), .003+.004*S(t*math.pi))
                for t,r,_,d in stations
            ],p['stone'],samples=3,sides=10)
        for side in (-1,1):
            stem('Incised petal near the cusp',[
                (*at(r+.84*d,side*width*.5,.447+(high-.447)*t),.001+.004*S(t*math.pi))
                for t,r,width,d in stations[2:-1]
            ],p['groove'],samples=3)
        x,y,_=at(.304,0,high)
        lathe('Gilt pearl cup on each of five leaves',[
            (high-.013,.012),(high-.005,.022),(high+.005,.029),
            (high+.012,.029),(high+.017,.023),
        ],p['gold'],n=32,center=(x,y))
        ball('One pearl on each distinct crown tip',(x,y,high+.042),(.033,.033,.036),p['pearl'],32,20)

def king(p):
    foot(p,.323,.127,24)
    flutes(p,.263,.128,.281);bullion(p,.190,.273,.310)
    lathe('Sloped stone socket beneath the upright signets',[
        (.302,.173),(.313,.181),(.320,.173),(.329,.147),(.342,.123),(.345,.101),
    ],p['stone'],n=48)
    ring('Inlay surrounding the signet socket',.149,.328,.0035,p['gold'])
    for sign in (-1,1):
        # The rings genuinely interlock. One tilts into the front-right plane;
        # the other retreats across it, so their inner surfaces cross in depth.
        cy=sign*.026;cz=.606+sign*.128
        yaw=math.radians(26)*sign; tilt=math.radians(-18)*sign
        def rail(a,outer,depth):
            x=outer*C(a);z=outer*1.05*S(a)
            xx=x*C(tilt)-z*S(tilt); zz=x*S(tilt)+z*C(tilt)
            return (xx*C(yaw)-depth*S(yaw)+sign*.035,cy+xx*S(yaw)+depth*C(yaw),cz+zz)
        profile=[(.233,-.034),(.245,-.022),(.247,.025),(.237,.042),(.158,.048),
                 (.139,.030),(.136,-.023),(.155,-.047),(.220,-.048)]
        n=64
        rings=[[rail(i*TAU/n,r,d) for i in range(n)] for r,d in profile+[profile[0]]]
        # This is a closed toroidal section. Capping its first and last rings
        # would put a solid disk across the hole.
        path=rings[:-1]; nn=len(path)
        torus=mesh('Open faceted nephrite ring',[v for row in path for v in row],
             [(j*n+i,j*n+(i+1)%n,((j+1)%nn)*n+(i+1)%n,((j+1)%nn)*n+i)
              for j in range(nn) for i in range(n)],p['stone'],False)
        # Gold engraving is carried on a broad inlaid face band around both sides.
        for f in (-1,1):
            band=[[rail(i*TAU/n,r,f*d) for i in range(n)] for r,d in ((.183,.048),(.216,.048),(.216,.049),(.183,.049))]
            mesh('Continuous inlaid gold band',[v for row in band for v in row],[
                (j*n+i,j*n+(i+1)%n,((j+1)%4)*n+(i+1)%n,((j+1)%4)*n+i) for j in range(4) for i in range(n)],p['gold'])
        for f in (-1,1):
            for r in (.183,.216):
                stem('Bright gold band edging',[(*rail(i*TAU/80,r,f*.0475),.0042) for i in range(81)],p['bright'],samples=1,sides=8)
            for i in range(25):
                a=i*TAU/25
                stem('Engraved laurel in the gold band',[(*rail(a+t*.17,.187+.024*S(math.pi*t),f*.051),.0030)
                     for t in (0,.16,.32,.5,.68,.84,1)],p['gold'],samples=2,sides=7)
    bullion(p,.113,.973,1.020)
    for i in range(9):
        a=i*TAU/9
        ball('Set jade in ring collet',(.113*C(a),.113*S(a),.996),(.013,.013,.016),p['gem'],18,10)
    lathe('Seal neck',[(1.017,.053),(1.039,.056),(1.048,.043),(1.068,.025),(1.118,.019)],p['gold'],n=32)
    # Cast cross pattée: narrow neck, flared tips; full relief on both sides.
    for i in range(4):
        a=i*math.pi/2
        rows=[(.004,.023,.018),(.041,.019,.016),(.074,.027,.023),(.109,.041,.027),(.116,.040,.024)]
        rings=[]
        for length,w,d in rows:
            cross_section=[]
            for j in range(16):
                u=TAU*j/16;x=w*C(u);y=d*S(u)
                cross_section.append((x*C(a)+length*S(a),y,1.166-x*S(a)+length*C(a)))
            rings.append(cross_section)
        skin('Flared arm of the signet cross',rings,p['bright'])
    for f in (-1,1):setting(p,0,f*.026,1.166,.021)
    for f in (-1,1):setting(p,0,f*.30,.100,.037)

def add_mineral_colour(obj,p,white):
    # Controlled, three-dimensional mineral variation follows the carving
    # right through the bore of each seal. No UV seam on the inside of a ring.
    stone_vertices=set()
    bead_vertices=set()
    for poly in obj.data.polygons:
        material=obj.data.materials[poly.material_index]
        if material==p['stone']: stone_vertices.update(poly.vertices)
        elif material==p['bead']: bead_vertices.update(poly.vertices)
    layer=obj.data.color_attributes.new(name='Mineral',type='BYTE_COLOR',domain='POINT')
    for v,entry in zip(obj.data.vertices,layer.data):
        if v.index not in stone_vertices and v.index not in bead_vertices:
            entry.color=(1,1,1,1)
            continue
        pos=v.co
        broad=noise.noise(pos*8.6,noise_basis='PERLIN_NEW')
        fine=noise.noise(pos*39+Vector((2,0,4)),noise_basis='PERLIN_NEW')
        u=max(0,min(1,.50+1.72*broad+.32*fine))
        if v.index in bead_vertices:
            if white: rgb=(.029+.053*u,.065+.100*u,.017+.040*u)
            else: rgb=(.30+.13*u,.44+.15*u,.32+.12*u)
        elif white: rgb=(.62+.16*u,.45+.16*u,.28+.14*u)
        else: rgb=(.017+.024*u,.042+.053*u,.025+.031*u)
        entry.color=(*rgb,1)
    for mineral in (p['stone'],p['bead']):
        if not mineral.node_tree.nodes.get('Mineral colour'):
            attr=mineral.node_tree.nodes.new('ShaderNodeVertexColor')
            attr.name='Mineral colour';attr.layer_name='Mineral'
            mineral.node_tree.links.new(attr.outputs['Color'],mineral.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])

def build(output,blend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for side in ('w','b'):
        p=palette(side=='w')
        for role,model in zip(ROLES,(pawn,knight,bishop,rook,queen,king)):
            existing=set(bpy.context.scene.objects);model(p)
            items=sorted(set(bpy.context.scene.objects)-existing,key=lambda o:o.name)
            bpy.ops.object.select_all(action='DESELECT')
            for ob in items:
                ob.select_set(True)
                if ob.modifiers:
                    bpy.context.view_layer.objects.active=ob
                    for m in list(ob.modifiers):bpy.ops.object.modifier_apply(modifier=m.name)
            bpy.context.view_layer.objects.active=items[0];bpy.ops.object.join()
            obj=bpy.context.object;obj.name=side+'_'+role;obj.data.name=obj.name
            bb=bmesh.new();bb.from_mesh(obj.data);bmesh.ops.recalc_face_normals(bb,faces=bb.faces);bb.to_mesh(obj.data);bb.free()
            # The dense, editable master stays in the workshop. The game copy
            # is reduced against the actual geometric error of each carved part.
            master=obj.copy();master.data=obj.data.copy();master.name='Master '+obj.name
            bpy.context.collection.objects.link(master)
            master.hide_render=True;master.hide_viewport=True
            mod=obj.modifiers.new('Board-scale surface reduction','DECIMATE');mod.ratio=.33
            bpy.ops.object.modifier_apply(modifier=mod.name)
            add_mineral_colour(obj,p,side=='w')
    bpy.ops.object.select_all(action='DESELECT')
    for role in ROLES:
        for side in ('w','b'):
            bpy.data.objects[side+'_'+role].select_set(True)
    bpy.ops.export_scene.gltf(use_selection=True,filepath=str(output),export_format='GLB',export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True)
    share_army_geometry(output)
    if blend:
        centers=(-1.93,-1.201,-.470,.300,1.100,1.870)
        for i,role in enumerate(ROLES):
            for side in ('w','b'):
                preview=bpy.data.objects[side+'_'+role]
                preview.location=(centers[i],0 if side==('w' if i%2==0 else 'b') else 1.65,0)
                master=bpy.data.objects['Master '+side+'_'+role]
                master.location=preview.location.copy()
        original=bpy.data.images.load(str(ART/'concept.png'));original.pack();original.use_fake_user=True
        ref=bpy.data.objects.new('ImageGen silhouette revision',None);bpy.context.collection.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=bpy.data.images.load(str(ART/'concept-silhouettes-v2.png'));ref.data.pack()
        ref.empty_display_size=4.60;ref.rotation_euler.x=math.pi/2;ref.location=(0,.46,.60);ref.empty_image_depth='BACK'
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path,default=ART/'pieces.glb')
    parser.add_argument('--blend',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    args.output.parent.mkdir(exist_ok=True,parents=True)
    if args.blend:args.blend.parent.mkdir(exist_ok=True,parents=True)
    build(args.output.resolve(),args.blend.resolve() if args.blend else None)
