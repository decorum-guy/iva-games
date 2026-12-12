"""Travel loom in lacquered wood, blue cord and turned maple. Z is up, the front faces -Y."""
import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from workshop import bake, ellipse, lathe, mesh, plate, rod, sphere

# Registration of the 1400px-wide working elevation to the saved full-size original.
# At this angle the near cheek projects a little below the centre plane.
UNIT = .003557
PITCH = math.radians(13)
BASELINE = 355


def elevation(points, centre, depth=0):
    return [((x-centre)*UNIT, (BASELINE-y)*UNIT/math.cos(PITCH)+depth*math.tan(PITCH))
            for x, y in points]


def plinth(rank):
    r = .279 if rank == 'pawn' else .322
    lathe('turned wooden saucer', [(0,r*.86),(.005,r*.91),(.014,r*.967),(.030,r*.992),
          (.052,r),(.069,r*.988),(.082,r*.961),(.094,r*.90),(.098,r*.84)],
          'metal', n=72, ellipse=(1,.88))
    lathe('inlaid seat',[(.091,r*.804),(.097,r*.815),(.102,r*.80),(.105,r*.75)],
          'body', n=64, ellipse=(1,.88))


def hollow_turn(name, profile, role):
    """Continuous closed section through the rim, down the bore and across the underside."""
    n=64
    points=[(r*math.cos(math.tau*i/n),r*math.sin(math.tau*i/n),z) for r,z in profile for i in range(n)]
    faces=[]
    for j in range(len(profile)):
        k=(j+1)%len(profile)
        for i in range(n):
            t=(i+1)%n
            faces.append((j*n+i,j*n+t,k*n+t,k*n+i))
    return mesh(name,points,faces,role,smooth=True)


def pawn():
    lathe('bottom flange',[(.096,.165),(.103,.202),(.116,.219),(.139,.225),(.155,.218),
          (.173,.193),(.178,.175)],'metal',n=64)
    lathe('ivory spool core',[(.158,.157),(.179,.165),(.204,.162),(.332,.157),
          (.355,.169),(.377,.176)],'body',n=64)
    winding=[]
    for i in range(193):
        a=math.tau*(3.52*i/192+.23)
        z=.175+.188*i/192
        winding.append((.162*math.cos(a),.162*math.sin(a),z))
    rod('continuous blue weft winding',winding,.0175,'accent')
    hollow_turn('upper maple flange',[(.169,.345),(.201,.349),(.219,.361),(.227,.383),
                (.223,.404),(.211,.417),(.180,.425),(.056,.425),(.049,.415),(.049,.353)],'metal')
    hollow_turn('cream turned lid',[(.055,.416),(.166,.416),(.185,.423),(.181,.434),
                (.167,.444),(.143,.451),(.055,.451),(.048,.443),(.048,.423)],'body')
    hollow_turn('blue bore collar',[(.044,.441),(.071,.443),(.082,.451),(.083,.465),
                (.076,.477),(.065,.480),(.043,.479),(.034,.474),(.033,.452),(.033,.415)],'accent')
    # A recessed wooden floor sits below the glaze rim and is visible in the bore.
    lathe('bottom of spindle cup',[(.345,.049),(.350,.049)],'inset',n=48)


def knight():
    outer=elevation([(267,230),(262,215),(263,194),(270,177),(281,156),(308,150),
        (316,135),(329,119),(352,103),(378,91),(402,85),(420,84),(417,100),(406,124),
        (405,133),(416,152),(431,174),(445,198),(451,217),(451,236),(443,263),
        (428,289),(412,306),(392,323),(366,329),(331,327),(318,316),(305,298),
        (307,278),(319,257),(333,241),(353,228),(365,218),(370,205),(368,199),
        (347,198),(331,199),(314,205),(302,218),(295,230)],362,.095)
    # Round the perimeter continuously, retaining two flat planes for the cheeks.
    # Shape-preserving Hermite stations give the convex runner a travelling highlight.
    contour=[]
    for i,(ax,az) in enumerate(outer):
        px,pz=outer[i-1];bx,bz=outer[(i+1)%len(outer)];cx,cz=outer[(i+2)%len(outer)]
        length=math.hypot(ax-bx,az-bz)
        before=max(.00001,math.hypot(ax-px,az-pz)+length)
        after=max(.00001,length+math.hypot(cx-bx,cz-bz))
        dx0,dz0=(bx-px)*length/before,(bz-pz)*length/before
        dx1,dz1=(cx-ax)*length/after,(cz-az)*length/after
        for step in range(4):
            t=step/4;h=t*t*(3-2*t)
            contour.append((ax+(bx-ax)*h+dx0*t*(1-t)**2-dx1*t*t*(1-t),
                            az+(bz-az)*h+dz0*t*(1-t)**2-dz1*t*t*(1-t)))
    outer=contour
    pivot_x,pivot_z=0,.56
    levels=[(-1,.933),(-.98,.946),(-.93,.965),(-.81,.981),(-.64,.993),
            (-.41,.999),(0,1.001),(.41,.999),(.64,.993),(.81,.981),(.93,.965),(.98,.946),(1,.933)]
    verts=[]
    for y,scale in levels:
        for x,z in outer:
            verts.append((pivot_x+(x-pivot_x)*scale,y*.124,pivot_z+(z-pivot_z)*scale))
    n=len(outer)
    front=list(range(n))
    faces=[tuple(front)]
    for j in range(len(levels)-1):
        for i in range(n):
            nxt=(i+1)%n
            faces.append((j*n+i,(j+1)*n+i,(j+1)*n+nxt,j*n+nxt))
    faces.append(tuple(reversed(range(len(verts)-n,len(verts)))))
    hull=mesh('hand-carved curved shuttle hull',verts,faces,'body')
    # The source polygon may be digitised clockwise in the photo; fix outward normals before cutting.
    for face in list(hull.data.polygons)[1:-1]:
        face.use_smooth=True
    import bmesh
    bm=bmesh.new()
    bm.from_mesh(hull.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(hull.data)
    bm.free()
    window=elevation([(390,239),(388,226),(390,212),(397,191),(402,201),(407,211),
                       (406,224),(399,233)],362,.126)
    cutter=bake(plate('pirn-window carving die',window,.55,bevel=.004))
    bpy.context.view_layer.objects.active=hull
    cut=hull.modifiers.new('open pirn window','BOOLEAN')
    cut.object=cutter;cut.operation='DIFFERENCE';cut.solver='EXACT'
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(cutter,do_unlink=True)
    bevel=hull.modifiers.new('lacquer edge radius','BEVEL')
    bevel.width=.004;bevel.segments=3
    # Fit the hidden tenon across the hull and into its turned base.
    lathe('mortised shuttle toe',[(.096,.112),(.105,.124),(.152,.115),(.177,.090)],
          'body',n=48,xy=(-.015,0),ellipse=(1.34,.77))
    skin=BVHTree.FromObject(hull,bpy.context.evaluated_depsgraph_get())
    for side in (-1,1):
        def surface(px,py):
            x,z=elevation([(px,py)],362,.121)[0]
            hit=skin.ray_cast(Vector((x,side*.44,z)),Vector((0,-side,0)))[0]
            if hit is None: raise ValueError(f'Shuttle inlay outside its cheek at {px}, {py}')
            return (x,hit.y+side*.0025,z)
        rod('bent inset rosewood runner',[surface(x,y) for x,y in
             [(330,300),(346,300),(365,297),(383,289),(400,277),(415,259),(425,242),(430,226)]],
             .018,'metal',curved=True)
        eye=surface(299,192)
        sphere('lathe-turned brass eye button',eye,(.040,.015,.040),'inset')
    pirn=elevation([(390,229),(394,224),(402,216)],362,.05)
    dx,dz=pirn[-1][0]-pirn[0][0],pirn[-1][1]-pirn[0][1]
    length=math.hypot(dx,dz)
    pirn.insert(0,(pirn[0][0]-dx*.034/length,pirn[0][1]-dz*.034/length))
    pirn.append((pirn[-1][0]+dx*.054/length,pirn[-1][1]+dz*.054/length))
    rod('bobbin mortised into shuttle',[(x,.023,z) for x,z in pirn],.011,'metal',curved=True)


def bishop():
    outer=elevation([(559,334),(556,260),(551,233),(541,209),(535,181),(536,157),
        (541,134),(551,113),(565,92),(585,69),(604,91),(618,112),(628,137),(633,161),
        (632,184),(625,205),(612,236),(608,264),(607,334)],584,.070)
    eye=elevation([(584,127),(571,143),(564,161),(565,181),(573,199),(585,214),
        (598,199),(607,179),(607,160),(600,144)],584,.070)
    plate('polished bone needle with through-eye',outer,.140,[eye],bevel=.011)
    # Enter the near face from the right, turn through the opening, leave on its far left.
    pts=[(-.182,.070,.525),(-.126,.130,.632),(-.065,.144,.689),(-.014,.100,.701),
         (.001,.032,.697),(.002,-.046,.699),(.025,-.111,.681),(.101,-.127,.615),
         (.160,-.116,.539),(.185,-.077,.472),(.167,-.009,.404),(.105,.034,.363),(.077,.024,.353)]
    rod('one continuous thread through eye',pts,.022,'accent',curved=True)
    for x in (-.093,.093):
        sphere('maple socket jaw',(x,.004,.142),(.034,.060,.062),'metal')
    for side in (-1,1):
        sphere('needle holding pin',(0,side*.075,.129),(.031,.017,.024),'metal')


def rook():
    profile=elevation([(749,331),(749,292),(751,276),(760,262),(762,253),(755,245),
        (722,225),(720,134),(743,128),(753,185),(758,189),(764,187),(770,126),(795,120),
        (799,182),(803,188),(810,188),(815,182),(822,120),(846,126),(851,185),(856,189),
        (862,185),(869,128),(893,134),(893,224),(861,246),(854,256),(857,265),
        (867,280),(868,331)],807,.088)
    plate('four toothed reed comb',profile,.188,bevel=.012)
    for side in (-1,1):
        for color,height,thickness in [('accent',0,.024),('metal',.039,.021)]:
            p=elevation([(741,224),(757,230),(776,234),(794,229),(806,227),(821,228),
                         (842,235),(856,233),(875,224)],807,.096)
            rod('wavy double weft over comb',[(x,side*.102,z+height) for x,z in p],
                thickness,color,curved=True)


def queen():
    lathe('turned maple and ivory fan handle',[(.096,.175),(.101,.189),(.113,.184),(.136,.161),
         (.190,.127),(.254,.093),(.323,.073),(.361,.067),(.391,.075),(.410,.119),
         (.425,.121),(.438,.109)],'body',n=64,ellipse=(1,.88))
    tips=elevation([(949,120),(989,105),(1031,92),(1072,105),(1112,120)],1031,0)
    roots=[((i-2)*.012,.394) for i in range(5)]
    def point(i,t):
        x,z=roots[i];xt,zt=tips[i]
        return (x+(xt-x)*t,0,z+(zt-z)*t)
    for i,(x,z) in enumerate(tips):
        rod('ivory radial fan stave',[point(i,0),point(i,.48),point(i,.97)],.021,'body')
        sphere('honeywood turned bead',(x,0,z),(.047,.046,.048),'metal')
    for index,t in enumerate((.34,.59,.78)):
        course=[]
        for i in range(5):
            x,_,z=point(i,t)
            side=-1 if (i+index)%2==0 else 1
            course.append((x,side*.022,z))
            # The visible crossed hitch grips the rib, like tape passed around a tent peg.
            left=x-.021
            right=x+.021
            rod('woven ribbon hitch',[(left,0,z-.005),(x-.012,-.020,z+.001),
                (x+.011,-.020,z+.004),(right,0,z),(x+.012,.020,z-.004),
                (x-.012,.020,z-.006)],.0125,'accent',curved=True,closed=True)
            if i<4:
                xx,_,zz=point(i+1,t)
                course.append(((x+xx)/2,0,(z+zz)/2+.008))
        rod('woven sky ribbon',course,.020,'accent',curved=True)
        for x,y,z in (course[0],course[-1]):
            rod('ribbon woven return',[(x,y,z),(x+(-1 if x<0 else 1)*.018,0,z-.004),(x,-y*.81,z)],.015,'accent',curved=True)
    for side in (-1,1):
        sphere('maple handle pivot',(0,side*.070,.411),(.054,.022,.054),'metal')


def drawloom_casting(outer,window):
    """Single watertight casting. The flat face and the rounded countersink share their rim."""
    import bmesh
    from mathutils.geometry import delaunay_2d_cdt
    outside=[Vector(v) for v in outer]
    throat=[Vector(v) for v in window]
    mid=sum(throat,Vector((0,0)))/len(throat)
    def dilate(shape,scale,centre):
        return [centre+(v-centre)*scale for v in shape]
    def contains(point,polygon):
        x,y=point;inside=False
        for a,b in zip(polygon,polygon[1:]+polygon[:1]):
            if (a.y>y)!=(b.y>y) and x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x:inside=not inside
        return inside
    def inset_outline(shape,radius):
        area=sum(a.x*b.y-b.x*a.y for a,b in zip(shape,shape[1:]+shape[:1]))
        direction=1 if area>0 else -1
        result=[]
        for i,v in enumerate(shape):
            a=(v-shape[i-1]).normalized();b=(shape[(i+1)%len(shape)]-v).normalized()
            n=Vector((-a.y,a.x))*direction;m=Vector((-b.y,b.x))*direction
            result.append(v+(n+m)*(radius/max(.35,1+n.dot(m))))
        return result
    outline=inset_outline(outside,.008)
    mouth=dilate(throat,1.235,mid)
    loops=[outline,mouth];plane=outline+mouth;edges=[];offset=0
    for loop in loops:
        edges.extend((offset+i,offset+(i+1)%len(loop)) for i in range(len(loop)))
        offset+=len(loop)
    points,_,tris,_,_,_=delaunay_2d_cdt(plane,edges,[],0,1e-7)
    triangles=[]
    for tri in tris:
        centre=sum((points[k] for k in tri),Vector((0,0)))/len(tri)
        if contains(centre,outside) and not contains(centre,mouth):triangles.append(tri)
    verts=[];faces=[];rounded=[]
    # Weld the loops and tessellation by coordinates so the shoulder has no coplanar lining.
    lookup={}
    def point(v,y):
        key=(round(v.x,6),round(y,6),round(v.y,6))
        if key not in lookup:lookup[key]=len(verts);verts.append(key)
        return lookup[key]
    def strip(shape1,y1,shape2,y2):
        for i in range(len(shape1)):
            j=(i+1)%len(shape1)
            rounded.append(len(faces))
            faces.append((point(shape1[i],y1),point(shape1[j],y1),point(shape2[j],y2),point(shape2[i],y2)))
    for sign in (-1,1):
        for tri in triangles:faces.append(tuple(point(points[k],sign*.086) for k in tri))
        rim=inset_outline(outside,.0027)
        strip(outline,sign*.086,rim,sign*.083)
        strip(rim,sign*.083,outside,sign*.077)
        # Front and reverse are countersunk equally. Each band follows the same polygon,
        # without fan triangles crossing a curved change of thickness.
        last=mouth;depth=.086
        for scale,newdepth in [(1.215,.085),(1.180,.081),(1.105,.062),(1.045,.047),(1.011,.041),(1,.036)]:
            nxt=dilate(throat,scale,mid)
            strip(last,sign*depth,nxt,sign*newdepth);last=nxt;depth=newdepth
    strip(outside,-.077,outside,.077)
    strip(throat,-.036,throat,.036)
    frame=mesh('one-piece crowned loom with rounded through-window',verts,faces,'body')
    for i in rounded:frame.data.polygons[i].use_smooth=True
    bm=bmesh.new();bm.from_mesh(frame.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if any(not e.is_manifold for e in bm.edges):raise ValueError('Open seam in loom casting')
    bm.to_mesh(frame.data);bm.free();frame.data.update()


def king():
    outer=elevation([(1209,331),(1209,297),(1222,282),(1224,260),(1220,237),(1201,205),
        (1187,178),(1187,168),(1198,131),(1204,115),(1221,102),(1220,70),(1241,80),
        (1260,49),(1279,80),(1300,69),(1300,102),(1318,115),(1324,131),(1335,169),
        (1335,179),(1324,204),(1304,236),(1301,258),(1302,282),(1315,297),(1315,331)],1261,.086)
    window=elevation([(1235,212),(1220,182),(1219,165),(1229,144),(1261,123),
                      (1292,144),(1304,165),(1303,182),(1288,212)],1261,.086)
    drawloom_casting(outer,window)
    # Stiles receive both ends. The two solid wefts cross at different depths.
    rising=elevation([(1216,197),(1239,187),(1261,171),(1284,155),(1307,143)],1261,0)
    falling=elevation([(1216,143),(1238,154),(1261,171),(1284,187),(1307,197)],1261,0)
    rod('cream weft in front mortises',[(x,y,z) for (x,z),y in zip(rising,(0,-.008,-.020,-.008,0))],.025,'accent',curved=True)
    rod('walnut weft in rear mortises',[(x,y,z) for (x,z),y in zip(falling,(0,.009,.023,.009,0))],.022,'metal',curved=True)
    collar=elevation([(1222,278),(1299,278),(1300,285),(1221,285)],1261,.10)
    plate('rosewood collar',collar,.180,role='metal',bevel=.009)
