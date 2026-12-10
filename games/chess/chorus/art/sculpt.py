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
MODELS=ART.parent/'public/assets/chorus/models'
ROLES='PNBRQK'
TAU=math.tau
S,C=math.sin,math.cos
U=.00305
BASE=380
CENTRES=dict(zip(ROLES,[82,264,449,640,861,1091]))
FOOT_RADII=dict(zip(ROLES,[56,72,67,80,74,75]))
PAINT={
    'porcelain':('#e9d8b8',.31,.0), 'foot':('#d7ba92',.32,.0),
    'collar':('#5c292d',.25,.04), 'well':('#694933',.41,.0),
    'brass':('#a97547',.32,.59), 'crease':('#a48669',.42,.0),
}
TERRACOTTA={'porcelain':'#86432f','crease':'#552b28','well':'#411d19'}

def colour_materials():
    mats={}
    for name,(color,rough,metal) in PAINT.items():
        m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=rgb(color)
        s=m.node_tree.nodes.get('Principled BSDF')
        s.inputs['Base Color'].default_value=rgb(color)
        s.inputs['Roughness'].default_value=rough
        s.inputs['Metallic'].default_value=metal
        s.inputs['Coat Weight'].default_value=.22 if name!='well' else .04
        s.inputs['Coat Roughness'].default_value=.24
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
    return o

def base(b,role):
    r=FOOT_RADII[role]
    radial(b,'Low unglazed ivory saucer',[(0,r*.78,0),(1.2,r*.81,0),(4,r*.89,0),
           (13,r*.99,0),(17.2,r,0),(19,r*.95,0)],'foot')
    b.turn([(18*U,r*.93*U),(19*U,r*.958*U),(21*U,r*.94*U)],'brass',72)
    if role=='P': return
    top=92 if role=='N' else 99
    radial(b,'Eight separately fluted shoulders',[(19,r*.92,1),(24,r*.96,2.4),
           (32,r*.94,3.8),(55,r*.82,3.8),(top-11,r*.63,2.8),(top-2,r*.56,1.8),
           (top,r*.54,0)],'porcelain',9)
    if role!='N':
        radial(b,'Oxblood slip collar',[(top-2,r*.53,0),(top,r*.58,0),(top+4,r*.60,0),
               (top+10,r*.57,0),(top+14,r*.50,0)],'collar')

def hollow_pipe(b,name,start,end,r0,r1,wall=4,oblique=(0,0),role='porcelain',rounded=False):
    # Coordinates and radii on the 1180px working tracing of the original.
    start,end=Vector(start),Vector(end)
    axis=(end-start).normalized()
    xaxis=Vector((axis.z,0,-axis.x)).normalized();yaxis=axis.cross(xaxis)
    rings=[]
    heel=[(0,r0*.51),(.025,r0*.78),(.09,r0*.98)] if rounded else [(0,r0*.87),(.025,r0),(.09,r0)]
    for t,r in heel+[(.85,.15*r0+.85*r1),
                (.974,r1),(1,r1-.8),(1.003,r1-wall*.52),(.997,r1-wall),
                (.97,r1-wall-.2),(.76,r1-wall-1),(.12,max(3,r0-wall-1))]:
        coords=[]
        for i in range(64):
            a=TAU*i/64
            d=(xaxis*C(a)+yaxis*S(a))*r
            v=start+(end-start)*t+d
            v.z+=(oblique[0]*d.x+oblique[1]*d.y)*t**2
            coords.append(v*U)
        rings.append(coords)
    o=b.shell(rings,role);o.name=name
    o.data.materials.append(b.materials['well'])
    for face in o.data.polygons[8*64:10*64]: face.material_index=1
    o.data.polygons[-1].material_index=1
    return o

def pawn(b):
    orb=radial(b,'Fluted sound bead',[(19,34,1),(21,52,2),(27,58,4),(40,66,5),
        (57,69,4.4),(75,64,3),(88,55,2),(94,43,1),(96,34,0)],flutes=10)
    # Drill the finger hole along the player's line of sight. A cup, recessed
    # inside the shell, remains shaded even when the studio environment is bright.
    center=Vector((0,-54*U,61*U))
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=14.7*U,depth=85*U,
        location=center,rotation=(math.pi/2,0,0))
    cutter=bpy.context.object
    bpy.context.view_layer.objects.active=orb
    mod=orb.modifiers.new('Finger hole in the sound chamber','BOOLEAN')
    mod.operation='DIFFERENCE';mod.object=cutter;mod.solver='EXACT'
    bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cutter,do_unlink=True)
    hoop=[]
    for rr,depth in [(13.7,30),(14.6,58),(14.8,66),(16.0,69),(18.0,69),(19.8,66),(20.3,62)]:
        hoop.append([((rr*C(i*TAU/64))*U,-depth*U,(61+rr*S(i*TAU/64))*U) for i in range(64)])
    o=b.shell(hoop,'porcelain');o.data.materials.append(b.materials['well'])
    bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=list(bm.faces)[-2:],context='FACES_ONLY');bm.to_mesh(o.data);bm.free()
    for f in o.data.polygons[:64]:f.material_index=1
    b.orb((0,-29*U,61*U),(14*U,2*U,14*U),'well',40)
    radial(b,'Red mouthpiece collar',[(95,30,0),(98,35,0),(105,35,0),(110,31,0)],'collar')
    radial(b,'Porcelain button',[(109,28,0),(115,26,0),(121,20,0),(125,9,0),(126,.5,0)])

def knight(b):
    # The profile is registered to the cello scroll in the original. Each
    # station has its own thickness, leaving a true opening below the jaw.
    def p(x,y,d):return Vector(((x-264)*U,d*U,(BASE-y)*U))
    # Trace the unique negative space under the chin and the sweep of the
    # cello neck. Close the skin around the contour, then raise the cheek,
    # nose plane and collar in the round on both flanks.
    from mathutils.geometry import delaunay_2d_cdt
    outline=[(212,294),(213,282),(208,265),(207,245),(212,228),(221,213),
        (238,202),(253,192),(267,181),(277,168),(282,154),(282,140),
        (272,144),(262,148),(248,147),(237,148),(227,152),(219,161),
        (217,174),(212,181),(201,181),(190,178),(183,174),(180,164),
        (180,154),(184,144),(196,129),(212,111),(229,94),(244,82),
        (251,72),(263,67),(281,68),(303,76),(320,88),(331,106),
        (338,126),(341,148),(340,169),(334,193),(325,210),(311,226),
        (316,239),(315,251),(307,262),(291,269),(278,270),(276,279),
        (282,288),(290,294)]
    # Accurately triangulate the curved perimeter and the interior surfaces.
    edges=[tuple(v) for v in smooth_path(outline[-2:]+outline+outline[:2],4)][8:-8]
    n=len(edges);points=[Vector(v) for v in edges]
    def contains(x,y):
        hit=False
        for (x1,y1),(x2,y2) in zip(edges,edges[1:]+edges[:1]):
            if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1:hit=not hit
        return hit
    def border_distance(x,y):
        best=1e6
        for (x1,y1),(x2,y2) in zip(edges,edges[1:]+edges[:1]):
            dx,dy=x2-x1,y2-y1
            u=max(0,min(1,((x-x1)*dx+(y-y1)*dy)/max(.001,dx*dx+dy*dy)))
            best=min(best,(x-x1-u*dx)**2+(y-y1-u*dy)**2)
        return best**.5
    for iy,y in enumerate(range(68,295,4)):
        for x0 in range(179,343,4):
            x=x0+(iy%2)*2
            if contains(x,y) and border_distance(x,y)>1.2:points.append(Vector((x,y)))
    segments=[(i,(i+1)%n) for i in range(n)]
    verts2,_,faces2,_,_,_=delaunay_2d_cdt(points,segments,[list(range(n))],1,.00001)
    def breadth(x,y):
        g=lambda xx,yy,rx,ry:math.exp(-((x-xx)/rx)**2-((y-yy)/ry)**2)
        edge=border_distance(x,y)
        crown=1-math.exp(-edge/9.3)
        mass=19+9*g(270,129,20,20)+10*g(294,168,45,43)+7*g(244,251,33,45)
        mass-=6*g(243,113,10,5)+3*g(205,167,6,6)
        mass+=5*g(231,117,20,7)
        return crown**.57*mass
    vertices=[];front=[];rear=[]
    for x,y in verts2:
        depth=breadth(x,y)
        front.append(len(vertices));vertices.append(p(x,y,-depth))
        if depth<.04:rear.append(front[-1])
        else:rear.append(len(vertices));vertices.append(p(x,y,depth))
    faces=[]
    for face in faces2:
        if len(face)<3:continue
        faces.append(tuple(front[i] for i in face))
        faces.append(tuple(rear[i] for i in reversed(face)))
    b.mesh('Carved cheek, cello neck and nose',vertices,faces,'porcelain',True)
    def relief(line,rad,role):
        b.tube([tuple(p(x,y,d)) for x,y,d in smooth_path(line,3)],rad*U,role)
    for flank in (-1,1):
        # The cheek spiral projects as a cello pegbox, sweeping into the shoulder.
        # A true tapered spiral is pressed into the body; it springs from
        # the fluted shoulder and turns inward onto a small rounded button.
        guide=[(213,290),(216,266),(223,246),(238,226),(259,213),
               (280,207),(301,213),(313,227),(312,245),(303,255),
               (290,258),(280,252),(279,242),(287,235),(295,237),
               (297,243),(292,246),(288,243)]
        curve=smooth_path(guide,4);rings=[]
        for j,(x,y) in enumerate(curve):
            tangent=curve[min(j+1,len(curve)-1)]-curve[max(0,j-1)]
            norm=math.hypot(*tangent) or 1
            r=10.6*(1-j/len(curve))**.61+.8
            row=[]
            for i in range(32):
                u=C(i*TAU/32);v=S(i*TAU/32)
                xx=x-r*u*tangent.y/norm; yy=y+r*u*tangent.x/norm
                yy=min(293,yy)
                row.append(p(xx,yy,flank*(breadth(xx,yy)+r*(.15+.66*v))))
            rings.append(row)
        b.shell(rings,'porcelain').name='Rolled resonant volute'
        ear=[]
        for x,y,w,d in [(267,97,9,16),(262,83,9,18),(254,71,7,18),(249,60,2,16),(247,58,.5,14)]:
            if flank>0:x+=8;y+=4
            ear.append([p(x+w*C(i*TAU/32),y+1.6*C(i*TAU/32),
                flank*(d+.60*w*S(i*TAU/32))) for i in range(32)])
        b.shell(ear,'porcelain').name='Cupped ear'
        for z,width,shade in [(0,2.1,'crease'),(-2.7,2.5,'porcelain')]:
            draw=[(232,118),(238,115),(245,111),(252,108)]
            relief([(x,y+z,flank*(breadth(x,y+z)+.5)) for x,y in draw],width,shade)
        for draw in [[(201,176),(207,168),(210,163)],[(193,160),(196,156),(200,153)]]:
            relief([(x,y,flank*(breadth(x,y)+.7)) for x,y in draw],1.6,'crease')

def bishop(b):
    # A flue whistle is squared off at the front. Its two cheeks rise from the
    # floor of the windway to one tall rear corner, like the photographed pipe.
    # Join the bell, mouth and resonator in one skin so the glaze flows across it.
    rings=[];steps=96
    def rim(x,y):
        c=(.80*x+.60*y)
        lift=((1+c)*.5)**1.95
        return 234+94*lift
    for level in range(13):
        row=[]
        for i in range(steps):
            a=TAU*i/steps;x=C(a);y=S(a)
            # Round the square mouth of the channel with a ceramic lip.
            xx=math.copysign(abs(x)**.72,x);yy=math.copysign(abs(y)**.72,y)
            high=rim(x,y); flute=(.5+.5*C(8*a))**8
            radius,z=[(34,110),(36-1.6*flute,118),(34-2*flute,140),
                (29-1.1*flute,171),(27,203),(27.3,.52*high+.48*203),
                (28,high-1.5),(27.2,high),(24.4,high+.25),(23.9,high-1.4),
                (23.3,high-8),(23.1,216),(22.1,198)][level]
            # Push the flute's highest corner outward to form the tapered lip.
            bias=max(0.,(z-231)/96)
            row.append(((xx*radius+6.6*bias*bias)*U,yy*radius*U,z*U))
        rings.append(row)
    shell=b.shell(rings,'porcelain');shell.name='Hollow flue whistle with folded lip'
    shell.data.materials.append(b.materials['well'])
    for face in shell.data.polygons[10*steps:]:face.material_index=1
    # An inclined block is captured between the actual side walls, leaving a
    # full-width rectangular opening below the labium.
    b.box((0,-5.7*U,250*U),(49*U,31*U,9*U),'foot',.0035,tilt=(.15,0,0))

def rook(b):
    for x,z,r,dy in [(-53,277,28,-1),(0,245,26,2),(49,216,22,-1)]:
        hollow_pipe(b,'Hollow organ chimney',(x,dy,101),(x,dy,z),r-1,r,4.9,(0,.21),rounded=True)
    cradle=radial(b,'Cradle below the clustered pipes',[(99,46,0),(103,50,0),(107,54,0),(113,51,0)],'collar')
    cradle.scale.x=1.27

def queen(b):
    radial(b,'Queen socket',[(111,38,0),(118,44,0),(126,48,0),(144,54,0),(159,57,0),(162,50,0)])
    for i in range(-2,3):
        x=i*56; h=[336,301,258][abs(i)]
        hollow_pipe(b,'Open pipe of the fan',(i*17,0,158),(x,0,h),8.6,29-2.0*abs(i),5.0,(0,.21))

def king(b):
    # One U-shaped solid with a continuous rounded rectangular section.
    path=[(-46,0,358),(-46,0,347),(-46,0,227),(-46,0,174),(-43,0,156),
          (-34,0,144),(-18,0,135),(0,0,133),(18,0,135),(34,0,144),(43,0,156),
          (46,0,174),(46,0,227),(46,0,347),(46,0,358)]
    points=smooth_path(path,4);rings=[]
    for j,pt in enumerate(points):
        tangent=(points[min(j+1,len(points)-1)]-points[max(0,j-1)]).normalized()
        cross=Vector((tangent.z,0,-tangent.x))
        # The fork emerges from the collar as one piece. The crown ends are
        # polished radially to give the tips a soft bevel in a phone-size cell.
        pt=pt.copy()
        pt.z-=9*max(0,min(1,(240-pt.z)/90))
        ring=[]
        for k in range(40):
            a=k*TAU/40
            u=math.copysign(abs(C(a))**.40,C(a));v=math.copysign(abs(S(a))**.40,S(a))
            ring.append((pt+cross*14.9*u+Vector((0,19*v,0)))*U)
        rings.append(ring)
    radial(b,'Foot of the tuning fork',[(108,32,0),(113,32,0),(118,28,0),(122,23,0)])
    fork=b.shell(rings,'porcelain');fork.name='Sculpted tuning fork'
    b.bevel(fork,.004,3)
    radial(b,'Tuning weight spindle',[(130,14,0),(144,13,0),(158,9,0),(182,8,0),(192,12,0)],'collar')
    b.orb((0,0,211*U),(21*U,16*U,21*U),'collar',48)

def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats=colour_materials(); records={}
    MODELS.mkdir(parents=True,exist_ok=True)
    for kind,sculpt in zip(ROLES,[pawn,knight,bishop,rook,queen,king]):
        b=Bench(mats);base(b,kind);sculpt(b);obj=b.join(kind)
        bm=bmesh.new();bm.from_mesh(obj.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(obj.data);bm.free()
        # Keep the workshop master intact. In the runtime mesh, dissolve
        # redundant faces along the glaze and pipe walls, while retaining the
        # full silhouette resolution of tight bends and trumpet lips.
        obj.name=kind+' studio master'
        game=obj.copy();game.data=obj.data.copy();bpy.context.collection.objects.link(game)
        game.name=kind;game.data.name=kind+' acoustic ceramic'
        bpy.ops.object.select_all(action='DESELECT')
        game.select_set(True);bpy.context.view_layer.objects.active=game
        lod=game.modifiers.new('Gameplay tessellation','DECIMATE')
        lod.ratio={'P':.38,'N':.42,'B':.39,'R':.40,'Q':.42,'K':.38}[kind]
        lod.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=lod.name)
        game.data.calc_loop_triangles()
        verts=[v.co for v in game.data.vertices]
        x=[v.x for v in verts];z=[v.z for v in verts];y=[v.y for v in verts]
        ground=[v for v in verts if v.z<.006]
        assert abs(min(z))<.001 and all(abs(max(v[i] for v in ground)+min(v[i] for v in ground))<.002 for i in (0,1))
        file=MODELS/(kind+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(file),use_selection=True,export_format='GLB',export_animations=False,
                                   export_cameras=False,export_lights=False,export_texcoords=False)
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
    export()
    if args.blend:
        for i,kind in enumerate(ROLES):bpy.data.objects[kind].location.x=(CENTRES[kind]-580)*U
        img=bpy.data.images.load(str(REFERENCE));img.pack()
        plate=bpy.data.objects.new('Original ImageGen on modelling plane',None);bpy.context.collection.objects.link(plate)
        plate.empty_display_type='IMAGE';plate.data=img;plate.empty_display_size=1180*U
        plate.rotation_euler.x=math.pi/2;plate.location=(0,.63,(BASE-218)*U)
        plate.color=(1,1,1,.45);plate.empty_image_depth='BACK'
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)
