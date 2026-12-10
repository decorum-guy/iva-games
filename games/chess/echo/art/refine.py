"""Refine the original Echo cast, keeping the photographed pigment on the surviving clay."""
import argparse
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ART = Path(__file__).resolve().parent
ROOT = ART.parents[3]
sys.path.insert(0, str(ROOT / 'tools/chess-sculptures'))
from workshop import Bench, palette

ORIGINAL = 'a78c36802cc2f62725512b2c44f0b0915ee80789'
ROLES = ('pawn', 'knight', 'bishop', 'rook', 'queen', 'king')
args = argparse.ArgumentParser()
args.add_argument('--from-blend',type=Path,help='Export an edited workshop .blend in board coordinates')
args.add_argument('--output', type=Path, default=ART)
args = args.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
sys.path.insert(0,str(ROOT/'packages/chess-table/art'))
from atelier import share_army_geometry

def export_armies():
    bpy.ops.object.select_all(action='DESELECT')
    for s in 'wb':
        for kind in ROLES:
            root=bpy.data.objects[s+'_'+kind]
            if 'board_origin' in root:
                root.location=root['board_origin']
            for part in (root,*root.children_recursive):part.select_set(True)
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(out/'pieces.glb'), export_format='GLB', export_yup=True,
                              use_selection=True, export_animations=False,export_cameras=False,export_lights=False,
                              export_tangents=False,export_extras=False,export_image_format='AUTO')
    share_army_geometry(out/'pieces.glb')

if args.from_blend:
    bpy.ops.wm.open_mainfile(filepath=str(args.from_blend.resolve()))
    export_armies()
    raise SystemExit(0)

bpy.ops.wm.read_factory_settings(use_empty=True)
with tempfile.TemporaryDirectory() as temp:
    model = Path(temp) / 'original.glb'
    model.write_bytes(subprocess.check_output(
        ['git', 'show', ORIGINAL + ':games/chess/echo/art/pieces.glb'], cwd=ROOT))
    bpy.ops.import_scene.gltf(filepath=str(model))

def slice_mesh(obj, coordinate, upper):
    """Cut through the original clay along z=coordinate(x), preserving the UV islands."""
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    # glTF stores split UV vertices. Join the geometric seams before cutting.
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=0.000002)
    for vertex in mesh.verts:
        vertex.co.z -= coordinate(vertex.co.x)
    cut = bmesh.ops.bisect_plane(mesh, geom=[*mesh.verts, *mesh.edges, *mesh.faces],
                                 plane_co=(0, 0, 0), plane_no=(0, 0, 1),
                                 clear_inner=upper, clear_outer=not upper, dist=0.000002)
    rim = [e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]
    if rim:
        bmesh.ops.holes_fill(mesh, edges=rim)
    for vertex in mesh.verts:
        vertex.co.z += coordinate(vertex.co.x)
    if upper and obj.name.endswith('_lacquered_horse'):
        # Discard clipped slivers of the old bell and tubes that sat at the
        # height of the green neck but were never part of the equine bust.
        unseen=set(mesh.verts)
        islands=[]
        while unseen:
            first=unseen.pop();group={first};queue=[first]
            while queue:
                nxt=[e.other_vert(queue[-1]) for e in queue[-1].link_edges]
                queue.pop()
                for v in nxt:
                    if v in unseen: unseen.remove(v);group.add(v);queue.append(v)
            islands.append(group)
        keep=max(islands,key=len)
        bmesh.ops.delete(mesh,geom=[v for group in islands if group is not keep for v in group],context='VERTS')
    mesh.to_mesh(obj.data)
    mesh.free()
    obj.data.update()

def colour(army):
    return palette('Echo '+army, [
        ('#182922' if army == 'b' else '#eddaba', .26, .12),
        ('#b49a67', .27, .73),
        ('#553919', .36, .44),
        ('#e1b870', .23, .62),
        ('#a17b48', .43, .56),
    ])

def flow(bench,name,P,radius,role):
    """Joined, tangent-continuous lengths of bent tubing through cubic control points."""
    pts = []
    for i in range(0,len(P)-1,3):
        a,b,c,d=map(Vector,P[i:i+4])
        for n in range(17):
            t=n/17;u=1-t
            pts.append(a*(u*u*u)+b*(3*u*u*t)+c*(3*u*t*t)+d*(t*t*t))
    pts.append(P[-1])
    o=bench.tube(pts,radius,role);o.name=name
    return o

def flare(bench):
    # The outer skin and the deep return inside the mouth share one rolled lip.
    # The throat passes through the front coil and points toward the valve block.
    axis=Vector((-.968,-.224,.105)).normalized()
    mouth=Vector((-.322,-.055,.563))
    length=.319
    foot=mouth-axis*length
    outer=[(.000,.022),(.028,.0225),(.056,.023),(.086,.024),(.115,.026),
           (.146,.030),(.173,.035),(.196,.042),(.219,.052),(.238,.063),
           (.255,.076),(.271,.093),(.285,.112),(.298,.134),(.307,.154),
           (.312,.173),(.314,.180),(.316,.185),(.320,.188),(.324,.187),
           (.326,.183),(.326,.179)]
    inner=[(z+.002,max(r-.006,.015)) for z,r in reversed(outer[:16])]
    wall=bench.turn([*outer,*inner,(-.004,.016),(-.003,0)],'metal',96)
    wall.name='Hammered bell, spun lip and deep bore'
    wall.rotation_euler=axis.to_track_quat('Z','Y').to_euler()
    wall.location=foot
    wall.data.materials.append(bench.materials['inset'])
    wall.data.materials.append(bench.materials['light'])
    for p in wall.data.polygons:
        z=p.center.z
        if p.index>=96*(len(outer)-1) and z < .217:
            p.material_index=1
        elif z>.314:
            p.material_index=2
    return foot

def equine(bench,horse,side):
    """Sculpt two ears and the mane along the back of the archived horse."""
    from mathutils.bvhtree import BVHTree
    slice_mesh(horse,lambda x:1.138,False)
    horse.data.materials.append(bench.materials['body'])
    for face in horse.data.polygons:
        # The old image projection put the high-angle view of the muzzle on
        # the back of the neck. Only the rear surface receives fresh lacquer.
        if ((face.center.x<.045 and face.normal.x<-.12 and abs(face.normal.y)<.91)
                or (face.center.z>1.11 and face.center.x<.035)):
            face.material_index=1
    horse.data.update()
    shape=BVHTree.FromPolygons([v.co.copy() for v in horse.data.vertices],
                               [list(f.vertices) for f in horse.data.polygons])
    bench.orb((-.061,.008,1.126),(.084,.067,.030),'body',40)
    for n in range(5):
        y0=(n-2)*.012+.006
        y1=(n-2)*.028+.005
        rows=[]
        for j in range(41):
            t=j/40
            y=y0*(1-t)+y1*t+.021*math.sin(2.35*math.pi*t+n*.72)*math.sin(math.pi*t)
            z=(1.143-abs(n-2)*.013)*(1-t)+(.735+abs(n-2)*.020)*t
            hit=None
            for scale in (1,.94,.86,.75):
                point,_,_,_=shape.ray_cast(Vector((-.8,y*scale,z)),Vector((1,0,0)),1.6)
                if point is not None:hit=point;break
            if hit is None:continue
            fullness=max(.12,math.sin(math.pi*t)**.48)
            # Locks nest into the lacquer surface and swell toward their ridge.
            rows.append([(hit.x-.004-.014*fullness*math.cos(math.tau*k/12),
                          hit.y+.020*fullness*math.sin(math.tau*k/12),hit.z)
                         for k in range(12)])
        if len(rows)>2:bench.shell(rows,'body')
    # A bronze-dark pinna hollows the inner face of each true, separate ear.
    for sign,offset in ((-1,-.027),(1,.039)):
        rows=[];ear_x=.002+offset
        for z,dx,dy,w,th in ((1.108,.019,0,.033,.026),(1.132,.014,.003,.035,.024),
                              (1.157,.006,.007,.033,.020),(1.181,.001,.012,.025,.014),
                              (1.200,-.003,.017,.014,.010),(1.2167,-.008,.021,.0015,.0015)):
            pts=[]
            for j in range(32):
                a=math.tau*j/32;front=math.cos(a)
                recess=.009*(max(0,front)**5)*math.sin(math.pi*(z-1.108)/.1087)**2
                pts.append((ear_x+dx+th*front-recess,
                            sign*(.027+dy)+w*math.sin(a),z))
            rows.append(pts)
        ear=bench.shell(rows,'body')
        ear.data.materials.append(bench.materials['inset'])
        for f in ear.data.polygons:
            if f.normal.x>.68 and 1.145<f.center.z<1.193:f.material_index=1
    # Small cast eyelids hold the iris on both sides. Positioning by ray keeps
    # the relief directly against the accepted horse's cheek on either finish.
    for sign in (-1,1):
        ray=Vector((0,-sign,0))
        point,*_=shape.ray_cast(Vector((.101,sign*.40,1.017)),ray,.9)
        if point is not None:
            e=point+Vector((0,sign*.0017,0))
            bench.orb(e,(.015,.007,.011),'inset',24)
            bench.orb(e+Vector((.002,sign*.005,.001)),(.0075,.003,.0078),'body',20)


def horn(army,root,finishes):
    bench=Bench(finishes)
    h=1.2167
    # The underside of the mane rises to the original crest of the horn coil.
    def under_mane(x):
        t=max(0,min(1,(x+.3786)/.6699))
        curve = ((0,.707),(.13,.691),(.18,.584),(.24,.597),(.32,.621),(.43,.64),
                 (.52,.649),(.60,.645),(.68,.627),(.73,.630),(1,.666))
        for (u,p),(v,q) in zip(curve,curve[1:]):
            if t<=v:return h*(p+(q-p)*(t-u)/(v-u))
        return .666*h
    horse=root.copy()
    horse.data=root.data.copy()
    bpy.context.collection.objects.link(horse)
    horse.name=army+'_lacquered_horse'
    slice_mesh(horse,under_mane,True)
    horse.parent=root
    equine(bench,horse,army)
    slice_mesh(root,lambda x: .278,False)
    # The bell and horse are seated in a closed hoop with a graduated wall.
    ring=[]
    for i in range(144):
        a=math.tau*i/144
        ring.append((-.011+.226*math.cos(a),.026+.088*(1-math.cos(a))*.5,
                     .529+.232*math.sin(a)))
    bench.tube(ring,.037,'metal',True)
    # Cast saddle at the junction between plinth, bell and lacquered bust.
    bench.turn([(.253,.088),(.267,.109),(.279,.112),(.286,.104),(.295,.087),
                (.303,.069),(.311,.054)],'body',56,aspect=(1.34,.83))
    # A tapered saddle descends from the broad carved mane onto the top-left
    # quadrant of the hoop. Its ends are enclosed within the existing forms.
    stations=[(-.257,.729,.734,.013),(-.239,.707,.751,.036),
              (-.208,.674,.756,.055),(-.168,.705,.779,.071),
              (-.120,.740,.795,.069),(-.077,.764,.805,.067),
              (-.028,.778,.803,.049),(.018,.771,.791,.021)]
    contours=[]
    for x,lower,upper,half_depth in stations:
        contours.append([(x,.047+half_depth*math.cos(math.tau*j/24),
                          (lower+upper)/2+(upper-lower)/2*math.sin(math.tau*j/24))
                         for j in range(24)])
    bench.shell(contours,'body')
    throat=flare(bench)
    yy=-.103
    xs=[.004,.059,.114]
    for j,x in enumerate(xs):
        pos=(x,yy)
        bench.turn([(.436,.018),(.438,.025),(.446,.026),(.449,.021),(.457,.021),
                    (.463,.025),(.571,.025),(.581,.027),(.588,.029),(.594,.025),
                    (.604,.023),(.609,.017)],'metal',40,center=pos)
        bench.turn([(.602,.009),(.626,.010),(.634,.011),(.637,.019),(.641,.020),
                    (.648,.020),(.651,.016)],'light',36,center=pos)
        # Three clear U-shaped valve slides, with separately collared ferrules.
        low=.341+j*.034; top=.484+j*.039; left=-.131-j*.013
        flow(bench,'Return slide',[(x,yy+.022,low+.031),(x,yy+.022,low),
             (left,yy+.016,low-.009),(left,yy+.016,low+.037),
             (left,yy+.016,top-.027),(left,yy+.016,top),(left+.041,yy+.016,top),
             (left+.066,yy+.016,top),(x-.014,yy+.004,top),(x,yy,top)],
             .0127,'metal')
        bench.turn([(.471+.034*j,.027),(.475+.034*j,.028),(.480+.034*j,.026)],
                   'light',32,center=pos)
    flow(bench,'Lead pipe',[throat,throat+Vector((.037,.001,-.002)),
        (-.009,yy,.567),(.051,yy,.566),(.105,yy,.566),(.159,yy,.566),(.176,yy,.551),
        (.213,yy,.510),(.162,yy,.486),(.118,yy,.486)],.018,'metal')
    flow(bench,'Rear tuning bow',[(.109,.010,.436),(.203,.051,.435),
        (.196,.078,.561),(.116,.08,.56),(.07,.08,.56),(.008,.075,.542),(-.04,.064,.552)],.016,'metal')
    part=bench.join(army+'_horn_coil_bell_and_valves');part.parent=root

def replace_pipes(root,bench,side):
    # Remove the old projected pipe surfaces from the central opening. Subdivide
    # at the six cutting planes first so the solid cheek mouldings and front
    # panel survive exactly at their borders.
    mesh=bmesh.new();mesh.from_mesh(root.data)
    bmesh.ops.remove_doubles(mesh,verts=list(mesh.verts),dist=.000002)
    pre,post=(-.189,-.42,.457),(.181,.153,1.023)
    for axis in (0,1,2):
        normal=[0.0]*3;normal[axis]=1.
        for value in (pre[axis],post[axis]):
            point=[0.0]*3;point[axis]=value
            bmesh.ops.bisect_plane(mesh,geom=[*mesh.verts,*mesh.edges,*mesh.faces],plane_co=point,plane_no=normal,dist=.000002)
    deleted=[f for f in mesh.faces if all(a+.000001 < c < b-.000001 for c,a,b in zip(f.calc_center_median(),pre,post))]
    bmesh.ops.delete(mesh,geom=deleted,context='FACES');mesh.to_mesh(root.data);mesh.free()
    ornament=bpy.data.objects[side+'_three_open_pipes']
    bpy.data.objects.remove(ornament,do_unlink=True)
    for x,high,r in ((-.126,.833,.046),(-.003,.910,.048),(.122,.998,.049)):
        # Open the pipe mouth in its front wall; the lower lip and windway sit
        # inside the rim and are visible at the glancing angles of play.
        y=-.041;lo=.581;hi=.638
        profile=[(.448,.013),(.462,.023),(.500,.028),(.548,.037),(lo,r),(hi,r),
                 (high-.012,r),(high-.005,r*1.03),(high,r*1.02),(high+.002,r*.95),
                 (high-.001,r*.86),(high-.013,r*.845),(high-.123,r*.845)]
        pipe=bench.turn(profile,'metal',60,center=(x,y))
        pipe.data.materials.append(bench.materials['inset'])
        bm=bmesh.new();bm.from_mesh(pipe.data)
        openings=[]
        for f in bm.faces:
            p=f.calc_center_median()
            if lo < p.z < hi and p.y<y-r*.73: openings.append(f)
            if p.z>high-.125 and math.hypot(p.x-x,p.y-y)<r*.86: f.material_index=1
        bmesh.ops.delete(bm,geom=openings,context='FACES');bm.to_mesh(pipe.data);bm.free()
        bench.box((x,y-.006,(lo+hi)*.5),(.069,.008,hi-lo+.01),'inset',.003)
        for z,amount in ((lo+.001,.74),(hi-.001,.73)):
            yy=y-r*.755
            flow(bench,'Voicing lip',[(x-r*amount,yy+.005,z),(x-r*.36,yy-.012,z-.003),
                                      (x+r*.36,yy-.012,z-.003),(x+r*amount,yy+.005,z)],.0024,'light')


def organ(army,root,finishes):
    # Keep the original inlaid wooden cabinet and painted pillars. The side
    # should show an uninterrupted lacquered cheek with mouldings, and the back
    # encloses the wind chest. The three speaking mouths face the player.
    b=Bench(finishes)
    replace_pipes(root,b,army)
    slice_mesh(root,lambda x:1.023,False)
    for sign in (-1,1):
        x=sign*.237
        b.box((x,.001,.619),(.046,.383,.809),'body',.008)
        b.box((x+sign*.024,.001,.728),(.006,.325,.493),'body',.004)
        b.box((x+sign*.024,.001,.336),(.006,.325,.201),'body',.004)
        for z in (.229,.446,.462,.987,1.010):
            b.box((x,.001,z),(.060,.394,.012),'body',.003)
    b.box((0,.176,.703),(.467,.019,.629),'body',.006)
    # A connected crest with front and rear battlements gives both sides of
    # the organ the reference's square, unbroken profile.
    b.box((0,0,1.031),(.536,.416,.030),'body',.006)
    b.box((0,0,1.057),(.568,.433,.042),'body',.006)
    for xx in (-.226,0,.226):
        for yy in (-.160,.160):
            b.box((xx,yy,1.114),(.110,.106,.086),'body',.009)
    p=b.join(army+'_organ_lacquered_case');p.parent=root

def walnut():
    # The veneer comes from the owner's actual ImageGen master. Sample the
    # exposed front grain of each foot between its brass band and bottom lip.
    src=bpy.data.images.load(str(ART/'references'/'01-master-front.png'),check_existing=True)
    w,h=src.size[:]
    pix=np.empty(w*h*4,dtype=np.float32);src.pixels.foreach_get(pix);pix=pix.reshape(h,w,4)
    iw,ih=384,48
    u,v=np.meshgrid(np.linspace(0,6,iw,endpoint=False),np.linspace(0,1,ih))
    band=u.astype('i');f=u-band
    centers=np.asarray([85,280,452,639,858,1079,85])
    swatches=[]
    for shift in (0,1):
        cx=centers[band+shift]
        local=f if shift==0 else f-1.
        xx=np.clip(np.rint((cx+local*39)*w/1200).astype('i'),0,w-1)
        yy=np.clip(np.rint(h-1-(416.6-v*12.7)*w/1200).astype('i'),0,h-1)
        swatches.append(pix[yy,xx])
    smooth=(f*f*(3-2*f))[...,None]
    image=bpy.data.images.new('French-polished burl sampled from the master',iw,ih)
    image.colorspace_settings.name='sRGB'
    image.pixels.foreach_set(np.ascontiguousarray(swatches[0]*(1-smooth)+swatches[1]*smooth,dtype='f').ravel())
    image.file_format='PNG';image.pack()
    m=bpy.data.materials.new('Burl walnut veneer, shellac');m.use_nodes=True
    nodes=m.node_tree.nodes;shader=nodes.get('Principled BSDF')
    t=nodes.new('ShaderNodeTexImage');t.image=image
    m.node_tree.links.new(t.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value=.31
    shader.inputs['Coat Weight'].default_value=.18
    return m

def octagonal_foot(obj,kind,mat,wood):
    points=[v.co.copy() for v in obj.data.vertices if v.co.z<.15]
    xmin,xmax=min(v.x for v in points),max(v.x for v in points)
    ymin,ymax=min(v.y for v in points),max(v.y for v in points)
    rx,ry=(xmax-xmin)*.5,(ymax-ymin)*.5
    top={'pawn':.174,'knight':.182,'bishop':.174,'rook':.180,'queen':.181,'king':.180}[kind]
    slice_mesh(obj,lambda x:top-.001,True)
    # A broad flat facet faces the lens, as on the master. Each bevel owns its
    # own faces, with no superimposed rings that could flicker from a phone.
    section=[(0,.962),(.004,.985),(.011,.999),(.064,1),(.069,1.001),
             (.074,1.001),(.078,1),(.104,1),(.109,.997),(.116,.990),
             (top-.010,.913),(top-.003,.902),(top,.896),(top,.69)]
    vertices=[];faces=[tuple(reversed(range(8)))];indices=[2];uvs=[[(0,0)]*8]
    mapping=[2,2,0,0,1,1,0,0,1,1,1,1,1]
    for j,(z,r) in enumerate(section):
        for k in range(8):
            a=math.tau*(k+.5)/8
            vertices.append((r*rx*math.cos(a)/math.cos(math.pi/8),
                             r*ry*math.sin(a)/math.cos(math.pi/8),z))
        if not j:continue
        for k in range(8):
            a=(j-1)*8+k;b=(j-1)*8+(k+1)%8
            faces.append((a,b,b+8,a+8))
            indices.append(mapping[j-1])
            z0=section[j-1][0]
            uvs.append([(k/8,z0/.111),((k+1)/8,z0/.111),((k+1)/8,z/.111),(k/8,z/.111)])
    faces.append(tuple(range(len(vertices)-8,len(vertices))));indices.append(1);uvs.append([(0,0)]*8)
    data=bpy.data.meshes.new('Octagonal brass courses and continuous walnut veneer')
    data.from_pydata(vertices,[],faces);data.update()
    child=bpy.data.objects.new(obj.name+'_walnut_plinth',data);bpy.context.collection.objects.link(child)
    for m in (wood,mat['dial'],mat['inset']):data.materials.append(m)
    uv=data.uv_layers.new(name='Wood around perimeter')
    for face,material,coords in zip(data.polygons,indices,uvs):
        face.material_index=material
        for loop,co in zip(face.loop_indices,coords):uv.data[loop].uv=co
    child.parent=obj


wood=walnut()
for side in ('w','b'):
    finishes=colour(side)
    horn(side,bpy.data.objects[side+'_knight'],finishes)
    organ(side,bpy.data.objects[side+'_rook'],finishes)
    for kind in ROLES: octagonal_foot(bpy.data.objects[side+'_'+kind],kind,finishes,wood)

# Centre using the physical bottom contour, separately for both horizontal axes.
# The originals were previously centred using a much taller band of the base.
for side in 'wb':
    for kind in ROLES:
        obj=bpy.data.objects[side+'_'+kind]
        foot=bpy.data.objects[obj.name+'_walnut_plinth']
        points=[v.co for v in foot.data.vertices]
        zmin=min(p.z for p in points)
        sole=[p for p in points if p.z<zmin+.013]
        delta=Vector(tuple((max(p[i] for p in sole)+min(p[i] for p in sole))*.5
                           for i in (0,1))+(zmin,))
        obj.location-=delta

# Keep all representations in the same orientation as the original and the
# runtime. Editable lacquer, hardware and original art are packed into the .blend.
export_armies()
for name in ('01-master-front.png','02-side-and-high.png'):
    im=bpy.data.images.load(str(ART/'references'/name),check_existing=True);im.pack();im.use_fake_user=True
# The editable file opens as two complete ranks. The export path above restores
# each calibrated board origin and excludes the reference planes.
for row,(side,title) in enumerate((('w','Молочная армия'),('b','Зелёная армия'))):
    collection=bpy.data.collections.new(title);bpy.context.scene.collection.children.link(collection)
    for i,kind in enumerate(ROLES):
        root=bpy.data.objects[side+'_'+kind]
        root['board_origin']=root.location[:]
        root.location+=Vector(((i-2.5)*.88,(row-.5)*1.8,0))
        for part in (root,*root.children_recursive):
            for old in list(part.users_collection):old.objects.unlink(part)
            collection.objects.link(part)
references=bpy.data.collections.new('Оригиналы ImageGen');bpy.context.scene.collection.children.link(references)
for i,name in enumerate(('01-master-front.png','02-side-and-high.png')):
    board=bpy.data.objects.new(name,None);references.objects.link(board);board.empty_display_type='IMAGE'
    board.data=next(im for im in bpy.data.images if im.name.startswith(name));board.empty_display_size=5.2
    board.location=(0,2.4+i*.1,1.8+i*2.15);board.rotation_euler.x=math.pi/2
references.hide_viewport=True
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        region=area.spaces.active.region_3d
        region.view_perspective='ORTHO';region.view_location=(0,0,.61);region.view_distance=6.9
        region.view_rotation=Vector((0,-8,3.8)).to_track_quat('Z','Y')
        area.spaces.active.shading.color_type='MATERIAL'
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'echo.blend'),compress=True)
