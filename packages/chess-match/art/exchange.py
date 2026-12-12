"""The Assay Room: a die-struck set from a port's exchange, made in stone and brass."""
import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from workshop import bake, cube, ellipse, lathe, mesh, plate, rod, roles, sphere


def plinth(rank):
    r = .265 if rank == 'pawn' else .308
    lathe('octagonal onyx shoe', [(0,r*.91),(.018,r),(.07,r),(.09,r*.92)], n=8, phase=math.pi/8)
    lathe('bright milled edge', [(.08,r*.94),(.105,r*.96),(.126,r*.90)], 'metal', n=8, phase=math.pi/8)


def annular_cast(name, rings, role='body', smooth=False):
    """Connect successive front, bore and back contours into one closed casting.

    Contours are counterclockwise in the elevation. Each pair is a section
    parallel to XZ; the first and last contours share the same vertex count.
    """
    count=len(rings[0][1])
    assert all(len(shape)==count for _,shape in rings)
    verts=[(x,y,z) for y,shape in rings for x,z in shape]
    faces=[]
    for j in range(len(rings)):
        k=(j+1)%len(rings)
        for i in range(count):
            nxt=(i+1)%count
            faces.append((j*count+i,j*count+nxt,k*count+nxt,k*count+i))
    obj=mesh(name,verts,faces,role,smooth=smooth)
    return obj


def coin_ring(radius, square=False):
    result=[]
    for i in range(64):
        a=i*math.tau/64
        x,z=math.cos(a),math.sin(a)
        distance=radius/max(abs(x),abs(z)) if square else radius
        result.append((distance*x,.422+distance*z))
    return result


def pawn():
    # A stack of legal tender and one coin standing on edge, stamped on both faces.
    for i, (x,r) in enumerate([(-.010,.238),(.008,.231),(0,.207)]):
        z=.118+.050*i
        lathe('rolled token', [(z,r*.90),(z+.007,r*.969),(z+.019,r),(z+.039,r),
                               (z+.050,r*.976),(z+.058,r*.91)],
              'metal' if i==1 else 'body', n=56, xy=(x,0))
    # The mint retains a thick rolled edge; the die thins the field around its
    # square punch. Both mouths flare out so a raised camera can see daylight.
    outer=coin_ring(.196);edge=coin_ring(.200);rim=coin_ring(.171)
    field=coin_ring(.151);well=coin_ring(.053,True);lip=coin_ring(.0415,True)
    throat=coin_ring(.0345,True)
    front=[(-.046,outer),(-.052,rim),(-.047,field),(-.047,well),(-.047,lip),(-.022,throat)]
    back=[(-y,loop) for y,loop in reversed(front)]
    # Walk out from the bore on the back, round the outer edge, then back
    # across the face. The windings keep the bore lit from the camera side.
    coin=annular_cast('minted coin with relieved square punch',front+back+[(.030,edge),(-.030,edge)])
    coin.data.materials.append(roles['metal'])
    coin.data.materials.append(roles['inset'])
    for face in coin.data.polygons:
        course=face.index//len(outer)
        if course in (4,6): face.material_index=1
        elif course==5: face.material_index=2
    for y in (-.048,.048):
        rod('mint rim',[(x,y,z) for x,z in ellipse(0,.422,.159,.161,64)],.013,'metal',closed=True)
    cube('coin rest',(0,0,.248),(.205,.153,.075),'body',.025)


def knight():
    # A cast courier's horse from a merchant die. The swept mane is open below the throat.
    lathe('die block',[(.11,.211),(.21,.217),(.29,.181)],n=8,phase=math.pi/8)
    # Front elevation registered to the courier on the saved mint plate.
    # Six nested sections make a convex muzzle and a tapered neck at either end.
    silhouette=[(-.213,.26),(.178,.26),(.260,.352),(.244,.525),(.205,.718),
        (.143,.837),(.035,.911),(.020,1.015),(-.061,.942),(-.146,.985),
        (-.153,.868),(-.242,.801),(-.357,.708),(-.367,.604),(-.291,.59),
        (-.184,.646),(-.103,.648),(-.135,.569),(-.185,.514),(-.218,.387)]
    levels=[(-1,.964),(-.81,.990),(-.56,1),( .56,1),(.81,.990),(1,.964)]
    verts=[]
    for depth,scale in levels:
        for x,z in silhouette:
            t=max(0,min(1,(z-.27)/.65))
            width=.117+.042*math.sin(math.pi*t)
            if x<-.23: width-=.025*min(1,(-x-.23)/.12)
            verts.append((-.035+(x+.035)*scale,depth*width,.64+(z-.64)*scale))
    n=len(silhouette)
    faces=[tuple(range(n-1,-1,-1))]
    for j in range(len(levels)-1):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n))
    faces.append(tuple(range(len(verts)-n,len(verts))))
    head=mesh('tapered courier casting',verts,[tuple(reversed(face)) for face in faces],'body')
    bevel=head.modifiers.new('polished casting edges','BEVEL')
    bevel.width=.012;bevel.segments=3
    normal=head.modifiers.new('planar cast faces','WEIGHTED_NORMAL')
    normal.keep_sharp=True
    # A punched recess places the dark lining behind each cheek.
    eye_outline=[]
    for x,z in ellipse(0,0,.020,.012,32):
        angle=.36
        eye_outline.append((-.127+x*math.cos(angle)-z*math.sin(angle),.762+x*math.sin(angle)+z*math.cos(angle)))
    tool=bake(plate('engraving die',eye_outline,.42,bevel=.0005))
    bpy.context.view_layer.objects.active=head
    socket=head.modifiers.new('elliptic eye punch','BOOLEAN')
    socket.object=tool;socket.operation='DIFFERENCE';socket.solver='EXACT'
    for modifier in list(head.modifiers):
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(tool,do_unlink=True)
    plate('recessed eye lining',eye_outline,.247,role='inset',bevel=.001)
    skin=BVHTree.FromObject(head,bpy.context.evaluated_depsgraph_get())
    for side in (-1,1):
        # The gold swept strip follows the convex shoulder, ending above the die.
        mane=[(.010,.858),(.063,.851),(.143,.763),(.186,.653),(.200,.507),
              (.148,.459),(.137,.615),(.104,.726),(.061,.794)]
        y=.145*side
        plate('brass mane inlay',mane,.026,role='metal',pos=(0,y,0),bevel=.007)
        line=[]
        for x,z in ((-.310,.663),(-.273,.661),(-.229,.664),(-.186,.675),
                    (-.146,.692),(-.115,.716),(-.092,.745),(-.077,.774)):
            point,_,_,_=skin.ray_cast(Vector((x,.45*side,z)),Vector((0,-side,0)))
            if point is None:
                raise ValueError(f'Bridle point falls outside cheek at {x}, {z}')
            line.append((x,point.y+side*.0025,z))
        rod('flush courier bridle',line,.0078,'accent',curved=True)


def bishop():
    lathe('faceted balance foot',[(.116,.201),(.157,.208),(.176,.206),(.216,.146),
         (.272,.105),(.645,.062),(.707,.078)],n=10,phase=math.pi/10)
    plate('pivot escutcheon',[(0,.902),(.079,.776),(0,.614),(-.079,.776)],.164,role='metal',bevel=.010)
    beam=[(-.347,0,.710),(-.277,0,.750),(-.116,0,.744),(.095,0,.690),(.263,0,.677),(.339,0,.712)]
    rod('tipped balance beam',beam,.029,'body',curved=True)
    for x,z in ((-.252,.748),(.256,.681)):
        # Each pin is let into the beam. The hanger ends enter the bowl lip at
        # three points in depth, including the rear stay visible from above.
        rim_z=z-.186
        for dx,dy in ((-.093,-.064),(.093,-.064),(.076,.087)):
            rod('pan suspension',[(x,0,z),(x+dx,dy,rim_z-.005)],.0105,'metal')
        lathe('concave assay pan',[(rim_z-.062,.022),(rim_z-.056,.057),(rim_z-.039,.089),
              (rim_z-.015,.117),(rim_z-.003,.124),(rim_z+.005,.122),(rim_z+.006,.113),
              (rim_z-.012,.100),(rim_z-.033,.075),(rim_z-.043,.042),(rim_z-.046,.007)],
              'metal',n=48,xy=(x,0))
    for side in (-1,1):
        sphere('green beam bearing',(0,side*.091,.752),(.031,.024,.031),'accent')


def rook():
    cube('vault footing',(0,0,.193),(.44,.394,.156),bevel=.036)
    cube('armoured safe',(0,0,.456),(.452,.35,.431),bevel=.044)
    cube('vault parapet',(0,0,.687),(.546,.43,.105),'metal',.024)
    for x in [-.185,.185]:
        for y in [-.135,.135]:
            cube('square merlon',(x,y,.776),(.145,.118,.112),bevel=.014)
    for direction in [-1,1]:
        y=direction*.183
        plate('recessed wheel field',ellipse(0,.464,.133,.135,48),.020,role='accent',pos=(0,y,0),bevel=.007)
        sphere('spindle seat',(0,direction*.207,.464),(.036,.024,.036),'metal')
        for a in range(3):
            angle=a*math.tau/3+.29
            ex,ez=.084*math.cos(angle),.464+.084*math.sin(angle)
            rod('three armed gold handwheel',[(0,direction*.215,.464),(ex,direction*.227,ez)],.0128,'metal')
            sphere('rounded grip',(ex,direction*.227,ez),(.016,.016,.016),'metal')
        sphere('wheel spindle',(0,direction*.224,.464),(.027,.018,.027),'metal')


def queen():
    lathe('jeweller setting',[(.12,.216),(.195,.204),(.26,.143),(.426,.104),(.533,.143)],n=8,phase=math.pi/8)
    sun=[]
    for i in range(24):
        a=math.tau*i/24
        r=.308 if i%2==0 else .233
        sun.append((r*math.cos(a),.748+r*math.sin(a)))
    opening=ellipse(0,.748,.175,.182,64)
    plate('pierced exchange sun',sun,.095,[opening],bevel=.010)
    # Seat the two rounded beads in one pierced bezel. Its inner return is
    # visible when looking down past the gemstone from the board camera.
    outer=ellipse(0,.748,.185,.192,64)
    mouth=ellipse(0,.748,.167,.174,64)
    waist=ellipse(0,.748,.158,.164,64)
    annular_cast('bezel return',[(-.045,outer),(-.048,mouth),(-.012,waist),
                                 (.012,waist),(.048,mouth),(.045,outer)],'metal')
    for y in (-.056,.056):
        rod('rounded gold bezel',[(x,y,z) for x,z in ellipse(0,.748,.171,.178,64)],.0185,'metal',closed=True)
    diamond=[(0,.900),(.104,.749),(0,.596),(-.104,.749)]
    levels=[(-.068,.78),(-.043,1),(.043,1),(.068,.78)]
    verts=[(x*scale,y,.748+(z-.748)*scale) for y,scale in levels for x,z in diamond]
    faces=[(3,2,1,0),(12,13,14,15)]
    for j in range(3):
        for i in range(4):
            a=j*4+i;b=j*4+(i+1)%4;faces.append((a,b,b+4,a+4))
    mesh('faceted suspended lozenge',verts,faces,'accent')
    for sign in (-1,1):
        ring_z=.748+sign*.177
        tip_z=.748+sign*.145
        rod('peened bezel claw',[(0,-.055,ring_z),(0,0,tip_z),(0,.055,ring_z)],.010,'metal')


def king():
    lathe('key pedestal',[(.12,.228),(.2,.216),(.255,.125)],n=8,phase=math.pi/8)
    plate('vault key shaft',[(-.078,.22),(.079,.22),(.079,.316),(.185,.316),(.185,.403),(.09,.403),
          (.09,.455),(.222,.455),(.222,.527),(.071,.527),(.071,.623),(-.078,.623)],.142,bevel=.014)
    cube('tenon into crown bow',(0,0,.65),(.137,.079,.097),'body',.008)
    bow=[(-.209,.683),(-.249,.761),(-.249,.898),(-.166,.942),(-.166,1.015),(-.064,1.015),
         (-.064,1.085),(.064,1.085),(.064,1.015),(.166,1.015),(.166,.942),(.249,.898),(.249,.761),(.209,.683)]
    opening=ellipse(0,.835,.172,.151,8,math.pi/8)
    plate('stepped crown bow',bow,.098,[opening],bevel=.012)
    # Both lips flare towards the viewer. The narrow throat sits at the
    # centre of the casting, like the chamfer in the photographed escutcheon.
    flange=ellipse(0,.835,.179,.157,8,math.pi/8)
    lip=ellipse(0,.835,.160,.143,8,math.pi/8)
    bevel=ellipse(0,.835,.148,.128,8,math.pi/8)
    throat=ellipse(0,.835,.132,.107,8,math.pi/8)
    rings=[(-.052,flange),(-.055,lip),(-.043,bevel),(-.012,throat),
           (.012,throat),(.043,bevel),(.055,lip),(.052,flange)]
    fitting=annular_cast('flared octagonal key escutcheon',rings,'metal')
    # The reference has a narrow raised brass lip over a deep enamel return.
    # Give the inside facets the colour of the key on both faces.
    fitting.data.materials.append(roles['body'])
    for face in fitting.data.polygons:
        if face.index//len(flange) in (2,3,4):
            face.material_index=1
    for y in (-.055,.055):
        rod('rounded gold key lip',[(x,y,z) for x,z in ellipse(0,.835,.154,.130,8,math.pi/8)],
            .016,'metal',closed=True)
    cube('key collar',(0,0,.614),(.238,.197,.067),'metal',.013)
