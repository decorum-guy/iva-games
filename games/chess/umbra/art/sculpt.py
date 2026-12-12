"""Build the two-level city in Blender from the archived architectural elevation.

The drawing coordinates are measured on the 1250 px wide original. One
uniform conversion is shared by all six elevations, including their plinths.
Depth, mitred corners, piers and staircase are volumes in board units.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy

sys.dont_write_bytecode = True

ART = Path(__file__).resolve().parent
REFERENCE = ART / 'references/2026-12-10-revision/01-front.png'
UNIT = .00304
GROUND = 550
ROLES = ('pawn', 'knight', 'bishop', 'rook', 'queen', 'king')
CENTRES = (105, 293, 479, 691, 917, 1126)
cx = 0


def finish(name, colour, rough, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get('Principled BSDF')
    srgb = tuple(int(colour[i:i+2],16)/255 for i in (0,2,4))
    linear = tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in srgb)
    node.inputs['Base Color'].default_value = (*linear, 1)
    node.inputs['Roughness'].default_value = rough
    node.inputs['Metallic'].default_value = metallic
    mat.diffuse_color = (*linear, 1)
    return mat


def mesh(name, verts, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    data.update()
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def bevel(obj, pixels):
    mod = obj.modifiers.new('Hand eased arrises', 'BEVEL')
    mod.width = pixels * UNIT
    mod.segments = 4
    mod.affect = 'EDGES'
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(22)
    mod.harden_normals = True
    normal = obj.modifiers.new('Flat ashlar, soft chamfer', 'WEIGHTED_NORMAL')
    normal.keep_sharp = True
    normal.weight = 55
    return obj


def profile(name, outline, front, back, mat):
    """Solid through-depth section in the front elevation; front/back in drawing pixels."""
    n = len(outline)
    verts = [((x-cx)*UNIT, y*UNIT, (GROUND-z)*UNIT) for y in (front,back) for x,z in outline]
    faces = [list(range(n)), list(range(n,2*n))]
    faces += [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    return mesh(name,verts,faces,mat)


def loft(name, sections, mat):
    """Make a solid with matching drawn outlines at successive depths."""
    n=len(sections[0][1])
    vertices=[((x-cx)*UNIT,depth*UNIT,(GROUND-row)*UNIT)
              for depth,outline in sections for x,row in outline]
    faces=[list(reversed(range(n))),list(range(len(vertices)-n,len(vertices)))]
    for k in range(len(sections)-1):
        for i in range(n):
            a=k*n+i
            b=k*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    return mesh(name,vertices,faces,mat)


def rect(x0,y0,x1,y1):
    return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]


def cut(obj, tool):
    mod = obj.modifiers.new('Masonry opening','BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    mod.material_mode = 'TRANSFER'
    mod.object = tool
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool,do_unlink=True)


def path(start, commands):
    """A closed woodcut outline. Cubics follow the master at the control points."""
    pts = [start]
    for end in commands:
        if len(end)==2:
            pts.append(end)
            continue
        p = pts[-1]
        a,b,c,d,e,f = end
        for i in range(1,17):
            t=i/16; u=1-t
            pts.append((u**3*p[0]+3*u*u*t*a+3*u*t*t*c+t**3*e,
                        u**3*p[1]+3*u*u*t*b+3*u*t*t*d+t**3*f))
    return pts


def octagon(half_width, half_depth, clip_x, clip_y):
    w,d = half_width,half_depth
    return [(-w+clip_x,-d),(w-clip_x,-d),(w,-d+clip_y),(w,d-clip_y),
            (w-clip_x,d),(-w+clip_x,d),(-w,d-clip_y),(-w,-d+clip_y)]


def courses(name, stations, mat, radius=.6):
    """Mitred masonry; stations consist of (drawing ordinate, width, depth)."""
    verts=[]
    for y,width,depth in stations:
        ring=octagon(width*.5,depth*.5,width*.134,depth*.16)
        verts.extend((x*UNIT,dep*UNIT,(GROUND-y)*UNIT) for x,dep in ring)
    faces = [list(range(8)),list(range(len(verts)-8,len(verts)))]
    for ring in range(len(stations)-1):
        for i in range(8):
            a=ring*8+i; b=ring*8+(i+1)%8
            faces.append((a,b,b+8,a+8))
    return bevel(mesh(name,verts,faces,mat),radius)


def pedestal(p,width,depth,top):
    # The ingrained metal is flush with the sloping stone, visible from every side.
    courses('Low octagonal shoe',[(550,width-2,depth-2),(548,width,depth),(528,width,depth)],p[0],.85)
    courses('One inset brass fillet',[(528,width,depth),(524,width,depth)],p[1],.35)
    courses('Mitred footing',[(524,width,depth),(top+2,width-15,depth-13),(top,width-18,depth-15)],p[0],.7)


def pawn(p):
    pedestal(p,158,143,514)
    bevel(profile('Vault threshold below the open door',rect(78,512.2,133,515),-40,40,p[2]),.65)
    door=profile('Round gate in a limestone block',rect(45,392,167,516),-39,39,p[0])
    def arch(radius):
        points=[(105.5-radius,525)]
        for i in range(49):
            angle=math.pi+i*math.pi/48
            points.append((105.5+radius*math.cos(angle),446+radius*math.sin(angle)))
        return points+[(105.5+radius,525)]
    # One continuous splayed barrel vault, open at both ends.
    rings=[(d,arch(r)) for d,r in [(-44,30),(-38,30),(-23,25.5),
                                     (23,25.5),(38,30),(44,30)]]
    cut(door,loft('Round headed passage and flared jambs',rings,p[2]))
    bevel(door,1.65)
    courses('Low gate cap',[(392,92,68),(379,92,68)],p[0])
    courses('Gate brass stringcourse',[(379,92,68),(375,92,68)],p[1],.4)
    courses('Flat cap of the gate',[(375,92,68),(367,92,68),(364,82,59)],p[0],.6)


def knight(p):
    pedestal(p,161,145,509)
    # A single architectural corbel: the S-curve returns into a deeply hollow
    # scroll. The continuous front and back follow the same cut profile.
    outline = path((235,510),[
        (229,489,211,456,216,423),(219,394,235,376,258,362),
        (276,350,291,340,291,322),(291,319,290,315,288,312),
        (216,338),(207,339),(191,324),(244,249),(242,234),(254,232),
        (342,253),(365,258,383,279,382,306),(381,331,372,371,368,394),
        (342,397,308,397,295,409),(286,417,282,434,291,444),
        (296,450,304,449,307,444),(302,438,306,430,314,430),
        (341,427,352,449,351,477),(351,509)])
    # A broad controlled mitre on the scroll remains visible around the inset
    # mouth and the inner return. The roundover is built across the full
    # profile, independently of the short sampling edges along the curves.
    sign = 1 if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(outline,outline[1:]+outline[:1]))>0 else -1
    inward=[]
    for i,(x,y) in enumerate(outline):
        norms=[]
        for a,b in ((outline[i-1],outline[i]),(outline[i],outline[(i+1)%len(outline)])):
            dx,dy=b[0]-a[0],b[1]-a[1]; norm=math.hypot(dx,dy)
            norms.append((-dy/norm*sign,dx/norm*sign))
        vx,vy=norms[0][0]+norms[1][0],norms[0][1]+norms[1][1]
        div=max(.6,vx*norms[0][0]+vy*norms[0][1])
        inward.append((vx/div,vy/div))
    rings=[(-37,5.4),(-36.5,3.8),(-34.8,1.6),(-31,0),
           (31,0),(34.8,1.6),(36.5,3.8),(37,5.4)]
    n=len(outline);verts=[];faces=[list(range(n)),list(range(n*(len(rings)-1),n*len(rings)))]
    for depth,inset in rings:
        for j,((x,y),(nx,ny)) in enumerate(zip(outline,inward)):
            volute=21*math.exp(-((x-298)/41)**2-((y-429)/34)**2)
            throat=12*math.exp(-((x-296)/25)**2-((y-326)/29)**2)
            # The bevel dies out before the small rolled tip. Cutting
            # through the convex return would cross its inner surface.
            ramp=max(0,min(1,(j-103)/10))*max(0,min(1,(150-j)/16))
            cut_width=inset*(1+(volute*ramp+throat*(32<=j<=64))/5.4)
            verts.append(((x+nx*cut_width-cx)*UNIT,depth*UNIT,(GROUND-y-ny*cut_width)*UNIT))
    for j in range(len(rings)-1):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n))
    scroll=mesh('Roundover of S-scroll facing and return',verts,faces,p[0])
    for face in scroll.data.polygons[2:]:face.use_smooth=True


def bishop(p):
    pedestal(p,173,149,513)
    body = profile('Sloping stair tower',[(410,515),(439,232),(514,191),(548,515)],-41,41,p[0])
    # The recess opens continuously from each facade into a narrower throat.
    opening=[(434,441),(441,361),(512,287),(518,353)]
    throat=[(436,437),(443,368),(510,298),(516,352)]
    cut(body,loft('Recess and diagonal stair window',
                  [(-48,opening),(-40.4,opening),(-23,throat),
                   (23,throat),(40.4,opening),(48,opening)],p[2]))
    bevel(body,1.45)
    # A thin central wall separates the matching staircase recesses on
    # either facade. There is warm stone behind the steps from either seat.
    backing=[(431,446),(438,358),(515,282),(522,354)]
    profile('Limestone return behind the stairs',backing,-2.5,2.5,p[2])
    # Each solid tread sits behind the facade, on the diagonal sill. Its
    # skew across the width of the stair exposes the riser from the front.
    # The two ends use the same return so the reverse army also sees steps.
    for i in range(5):
        x=435+i*15.1
        top=422.5-i*16.1
        outline=[(x,top),(x+15.7,top),(x+15.7,top+32),(x,top+39)]
        sections=[(z,[(a+shift,y) for a,y in outline])
                  for z,shift in [(-28,6.6),(0,-5.5),(28,6.6)]]
        bevel(loft(f'Stair {i+1} recessed tread and riser',sections,p[0]),1.05)
    bevel(profile('Oblique brass course',[(439,236),(439,231),(515,190),(516,195)],-41.05,41.05,p[1]),.6)
    bevel(profile('Sloped stone coping',[(439,231),(441,221),(508,186),(515,185),(515,190)],-41,41,p[0]),1.25)


def rook(p):
    pedestal(p,215,164,510)
    bevel(profile('Stone threshold between the barbican piers',rect(656,508.1,725,512),-37,37,p[2]),.8)
    for left,right in ((599,659),(722,783)):
        # A soft splay on the inside jamb catches daylight inside the gate.
        front=rect(left+(3 if left>700 else 0),389,right-(3 if right<700 else 0),512)
        body=rect(left,389,right,512)
        pier=loft('Barbican pier with a splayed inner jamb',
                  [(-34,front),(-23,body),(23,body),(34,front)],p[0])
        pier.data.materials.append(p[2])
        inward=1 if left<700 else -1
        for face in pier.data.polygons:
            if inward*face.normal.x>.80:
                face.material_index=1
        bevel(pier,1.75)
    courses('Projecting barbican lintel',[(393,182,69),(356,205,83),(350,207,84)],p[0],1)
    courses('Brass drip to the gate',[(350,207,84),(346,207,84)],p[1],.4)
    battlement = [(587,346),(587,287),(633,287),(633,315),(665,315),(665,287),
                  (714,287),(714,315),(746,315),(746,287),(794,287),(794,346)]
    crown=profile('Three merlons and open parapet',battlement,-41,41,p[0])
    # The two notches run through to the far side of the solid parapet.
    bevel(crown,1.3)


def queen(p):
    pedestal(p,174,151,511)
    courses('Faceted spreading stem',[(514,128,95),(411,87,68)],p[0],1)
    courses('Open cup under the three lancets',[(414,91,72),(363,163,112),(356,175,119)],p[0],.9)
    courses('Brass cup rim',[(356,175,119),(352,175,119)],p[1],.45)
    courses('Limestone upper lip',[(352,175,119),(344,166,108),(342,162,105)],p[0],.9)
    central=path((887,347),[(883,317,878,275,886,238),(890,214,902,184,916,168),
                              (935,192,947,223,949,251),(951,281,946,320,942,347)])
    inner=path((895,351),[(896,320,898,289,900,260),(901,238,908,219,916,205),
                           (927,226,934,245,934,267),(936,295,931,329,927,351)])
    blade=profile('Central pointed lancet',central,-5,18,p[0])
    cut(blade,profile('Light through the central lancet',inner,-14,29,p[2]))
    def camber(petal, spring, lean):
        for vertex in petal.data.vertices:
            row=GROUND-vertex.co.z/UNIT
            height=max(0,(347-row)/(347-spring))
            vertex.co.y+=lean*UNIT*height*height
        petal.data.update()
        bevel(petal,1.65)
    camber(blade,168,12)
    for flip in (False,True):
        wing=path((862,346),[(830,212),(855,224,878,247,889,271),(901,295,905,322,908,348)])
        hole=path((873,351),[(855,256),(872,272,885,305,894,349)])
        if flip:
            wing=[(1833-x,y) for x,y in wing];hole=[(1833-x,y) for x,y in hole]
        petal=profile('Flanking lancet',wing,-20,1,p[0])
        cut(petal,profile('Flanking lancet window',hole,-30,10,p[2]))
        camber(petal,212,-13)


def king(p):
    pedestal(p,183,155,507)
    for left,right in ((1058,1116),(1136,1192)):
        bevel(profile('Split monumental shaft',rect(left,236,right,508),-40,40,p[0]),1.45)
    courses('Flared shoulder beam',[(240,134,85),(201,181,118),(198,183,120)],p[0],1.2)
    courses('Lintel bronze inlay',[(198,183,120),(194,183,120)],p[1],.45)
    courses('Capped stone cornice',[(194,183,120),(179,153,95),(177,147,90)],p[0],.8)
    keystone=profile('Square keystone',rect(1081,92,1169,178),-17,17,p[0])
    cross=[(1115,102),(1135,102),(1135,124),(1157,124),(1157,146),(1135,146),
           (1135,167),(1115,167),(1115,146),(1093,146),(1093,124),(1115,124)]
    rim=[(1125+(x-1125)*1.09,135+(row-135)*1.09) for x,row in cross]
    cut(keystone,loft('Cross-shaped bore with two splayed mouths',
                      [(-23,rim),(-16.7,rim),(-7,cross),
                       (7,cross),(16.7,rim),(23,rim)],p[2]))
    bevel(keystone,1.5)


def carve_shadows(obj):
    """Low-frequency ambient shade in the actual openings, baked for the web.

    The light never depends on screen resolution. Flat mitres keep a small
    tonal difference when viewed from above, while open platforms stay light.
    """
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    data=obj.data
    tree=BVHTree.FromObject(obj,bpy.context.evaluated_depsgraph_get())
    directions=[]
    for i in range(24):
        z=math.sqrt((i+.5)/24);r=math.sqrt(1-z*z);phi=math.pi*(3-math.sqrt(5))*i
        directions.append((r*math.cos(phi),r*math.sin(phi),z))
    tint=data.color_attributes.new(name='Carved shadow',type='BYTE_COLOR',domain='CORNER')
    data.color_attributes.active_color=tint
    normals=data.corner_normals
    colours={}
    for loop in data.loops:
        n=normals[loop.index].vector.normalized();v=data.vertices[loop.vertex_index].co
        key=(loop.vertex_index,tuple(round(q,3) for q in n))
        value=colours.get(key)
        if value is None:
            axis=Vector((0,0,1)) if abs(n.z)<.92 else Vector((0,1,0))
            u=n.cross(axis).normalized();w=n.cross(u);start=v+n*.0025
            blocked=0
            for x,y,z in directions:
                _,_,index,distance=tree.ray_cast(start,u*x+w*y+n*z,.34)
                if index is not None: blocked+=1-distance/.34
            # Warm deep reveals, a burnished vertical face and lighter top
            # faces carry the proportions into 38px-wide phone squares.
            value=max(.30,1-.94*(blocked/len(directions))**.78)
            flank=abs(n.x)*.20+max(0,-n.z)*.22
            value*=1-flank
            # A broad outer facade stays painted with its own limestone. The
            # enclosed jamb behind it can keep the full depth of the recess.
            if v.y*n.y > .035 and abs(n.y)>.70:
                value=max(.77,value)
            colours[key]=value
        tint.data[loop.index].color=(value,value,value,1)


def build_workshop(blend):
    global cx
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cream=finish('Warm architectural limestone','e7cdb0',.57)
    green=finish('Deep forest ceramic','4c5e40',.46)
    brass=finish('Brushed antiqued brass','c2974e',.38,.55)
    warm_reveal=finish('Limestone reveal','a18970',.63)
    green_reveal=finish('Forest ceramic reveal','2c3b29',.57)
    for side,stone,reveal in (('w',cream,warm_reveal),('b',green,green_reveal)):
        for cx,role,shape in zip(CENTRES,ROLES,(pawn,knight,bishop,rook,queen,king)):
            before=set(bpy.context.scene.objects);shape((stone,brass,reveal))
            items=sorted(set(bpy.context.scene.objects)-before,key=lambda ob:ob.name)
            root=bpy.data.objects.new(f'{side}_{role}',None);bpy.context.collection.objects.link(root)
            for item in items:item.parent=root
    for i,role in enumerate(ROLES):
        for side in 'wb':
            obj=bpy.data.objects[f'{side}_{role}']
            obj.location.x=(CENTRES[i]-625)*UNIT
            obj.location.y=0 if side==('w' if i%2==0 else 'b') else 1.65
            for index,child in enumerate(sorted(obj.children,key=lambda o:o.name)):
                child.name=f'{side}_{role} {index:02} {child.name.split(".")[0]}'
    photos=bpy.data.collections.new('Architectural elevation and depth study')
    bpy.context.scene.collection.children.link(photos)
    for i,image in enumerate([REFERENCE,ART/'references/2026-12-12-arcades/02-oblique.png']):
        ref=bpy.data.objects.new(image.stem,None)
        photos.objects.link(ref)
        ref.empty_display_type='IMAGE'
        ref.data=bpy.data.images.load(str(image))
        ref.data.pack()
        ref.empty_display_size=1250*UNIT
        ref.rotation_euler.x=math.pi/2
        ref.location=(0,.56,(GROUND-312.5)*UNIT+i*1.65)
        ref.empty_image_depth='BACK'
        ref.hide_render=True
    photos.hide_viewport=True
    from mathutils import Vector
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active.region_3d
                view.view_rotation=Vector((0,1,-.28)).to_track_quat('-Z','Y')
                view.view_location=(0,.55,.65)
                view.view_distance=6.3
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version=0
    blend.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)


def export_game(output):
    # Apply the bevels and bake occlusion on a temporary open copy of the
    # workshop. Only the twelve named roots and their stonework ship.
    models=[]
    for side in 'wb':
        for role in ROLES:
            root=bpy.data.objects[f'{side}_{role}']
            root.location=(0,0,0);bpy.context.view_layer.update()
            parts=sorted(root.children,key=lambda obj:obj.name)
            bpy.ops.object.select_all(action='DESELECT')
            for obj in parts:
                bpy.context.view_layer.objects.active=obj
                for modifier in list(obj.modifiers):
                    bpy.ops.object.modifier_apply(modifier=modifier.name)
                obj.select_set(True)
            bpy.context.view_layer.objects.active=parts[0]
            bpy.ops.object.join()
            obj=bpy.context.object
            obj.name=f'{side} {role} ceramic'
            obj.data.name=obj.name
            carve_shadows(obj)
            models.extend((root,obj))
    bpy.ops.object.select_all(action='DESELECT')
    for obj in models:obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,export_animations=False,
        export_cameras=False,export_lights=False,export_texcoords=False,export_yup=True,export_vertex_color='ACTIVE')
    sys.path.insert(0,str(ART.parents[3]/'packages/chess-table/art'))
    from atelier import share_army_geometry
    share_army_geometry(output)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path,default=ART/'pieces.glb')
    parser.add_argument('--blend',type=Path,default=ART/'umbra.blend')
    source=parser.add_mutually_exclusive_group()
    source.add_argument('--resculpt',action='store_true',help='Rebuild the editable stonework')
    source.add_argument('--from-blend',type=Path,help='Export edits from a saved workshop')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    args.output.parent.mkdir(exist_ok=True,parents=True)
    workshop=(args.from_blend or args.blend).resolve()
    if args.resculpt or (not args.from_blend and not workshop.exists()):
        build_workshop(workshop)
    bpy.ops.wm.open_mainfile(filepath=str(workshop))
    export_game(args.output.resolve())
