"""Cut the PARADOX chessmen in Blender from the archived front and depth studies.

Working coordinates follow the 900-pixel-wide front plate; depth is independent.
Positive y in a drawing points down. The board and exports use a one-cell unit.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ART = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0,str(ART))
import lapidary
sys.path.insert(0,str(ART.parents[3]/'packages/chess-table/art'))
from atelier import share_army_geometry
ROLES = ('pawn','knight','bishop','rook','queen','king')
CENTRES = (65,201,345,497,655,815)
RADII = (49,61,55,67,61,69)
GROUND = 292
UNIT = .0049
TAU = math.tau


def material(name, hex_colour, roughness, metal=0, coat=.21):
    mat=bpy.data.materials.new(name); mat.use_nodes=True
    node=mat.node_tree.nodes.get('Principled BSDF')
    cs=[int(hex_colour[i:i+2],16)/255 for i in (0,2,4)]
    rgb=tuple(n/12.92 if n<=.04045 else ((n+.055)/1.055)**2.4 for n in cs)
    mat.diffuse_color=(*rgb,1);node.inputs['Base Color'].default_value=mat.diffuse_color
    node.inputs['Roughness'].default_value=roughness
    node.inputs['Metallic'].default_value=metal
    node.inputs['Coat Weight'].default_value=coat
    node.inputs['Coat Roughness'].default_value=.25
    color=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name='Crystal tone'
    mat.node_tree.links.new(color.outputs['Color'],node.inputs['Base Color'])
    return mat


def polish_light():
    """A smooth colour field confined to an actual cut plane in the exported GLB."""
    name='Light inside polished crystal'
    if img:=bpy.data.images.get(name):return img
    w,h=128,64
    img=bpy.data.images.new(name,w,h,alpha=False)
    img.colorspace_settings.name='sRGB'
    texels=[]
    for y in range(h):
        v=(y+.5)/h
        for x in range(w):
            u=(x+.5)/w
            # The broad reflection recedes into darker stone towards either
            # end. A second, offset reflection keeps the cut from looking painted.
            broad=math.exp(-((u-.39)/.36)**2-((v-.52)/.67)**2)
            line=math.exp(-((u-.70)/.25)**2-((v-.18-.27*u)/.16)**2)
            texels.extend((.27+.67*broad+.06*line,.012+.32*broad+.28*line,
                           .19+.67*broad+.14*line,1))
    img.pixels.foreach_set(texels);img.update();img.pack()
    return img

def paints(white):
    values=({'stone':('d8c6b8',.28), 'edge':('f6e1d0',.27),'seam':('d7a2c6',.26),
             'shade':('ac9599',.32),'deep':('805d79',.31)} if white else
            {'stone':('63244f',.28),'edge':('894673',.27),'seam':('df80c7',.30),
             'shade':('451c39',.27),'deep':('2c1029',.27)})
    values.update({'foot':('531943',.27),'footedge':('793468',.26),
                   'band':('ead8cc',.33),'bandedge':('f4e3d3',.29),
                   'gem':('b9509b',.26),'gemedge':('ec8fd1',.23),'gemdeep':('672959',.29),
                   'cutlip':('d991ba' if white else 'b469a0',.29),
                   'seedglass':('ba5d9c' if white else 'ac448a',.23)})
    result={k:material(('Opal ' if white else 'Amethyst ')+k,*v) for k,v in values.items()}
    for k in ('stone','edge','shade','deep'):
        bsdf=result[k].node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Coat Weight'].default_value=.15
        bsdf.inputs['Metallic'].default_value=.10 if white else .18
        bsdf.inputs['Roughness'].default_value=.32 if white else .34
    for role,brightness in [('seam',1.50),('seedglass',2.45),('cutlip',.50),('gem',.58),('gemedge',1.00),('gemdeep',.14)]:
        mat=result[role]
        bsdf=mat.node_tree.nodes.get('Principled BSDF')
        source=mat.node_tree.nodes.new('ShaderNodeTexImage');source.image=polish_light()
        source.interpolation='Linear';source.extension='EXTEND'
        mat.node_tree.links.new(source.outputs['Color'],bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value=brightness
    result['pin']=material('Champagne pin','cfa369',.30,.64)
    return result


class Cut:
    def __init__(self, x, paints):
        self.x=x;self.paints=paints;self.parts=[]

    def coord(self,x,y,d):
        return ((x-self.x)*UNIT,d*UNIT,(GROUND-y)*UNIT)

    def mesh(self,name,points,faces,inks,bevel=.52,sockets=False):
        data=bpy.data.meshes.new(name)
        data.from_pydata([self.coord(*p) for p in points],[],faces);data.update()
        obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
        roles=list(dict.fromkeys(inks))
        for role in roles:data.materials.append(self.paints[role])
        for p,c in zip(data.polygons,inks):p.material_index=roles.index(c)
        if sockets:
            # Rows describe the changing section of the muzzle. Only the
            # long arrises down the face divide two polished facets.
            for poly in data.polygons:
                poly.use_smooth=len(poly.vertices)==4
            for edge in data.edges:
                a,b=(data.vertices[i].co for i in edge.vertices)
                edge.use_edge_sharp=abs(a.z-b.z)>UNIT*.1
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(data);bm.free()
        if sockets:
            lapidary.carve_sockets(self,obj,UNIT)
        if bevel:
            mod=obj.modifiers.new('Polished facet edges','BEVEL');mod.width=bevel*UNIT
            mod.segments=2;mod.limit_method='ANGLE';mod.angle_limit=.40 if sockets else .15
            mod.harden_normals=not sockets
            bpy.context.view_layer.objects.active=obj;bpy.ops.object.modifier_apply(modifier=mod.name)
            if not sockets:
                norm=obj.modifiers.new('Planar crystal normals','WEIGHTED_NORMAL');norm.keep_sharp=True
                bpy.ops.object.modifier_apply(modifier=norm.name)
        # Gemstone core and edge tones are broad gradients on large facets.
        # Bake them per corner so the GLB and flat portraits share the finish
        # without an extra texture, transmission pass or screen-space noise.
        mesh=obj.data
        mesh.uv_layers.new(name='Polished facet')
        mesh.color_attributes.new(name='Crystal tone',type='FLOAT_COLOR',domain='CORNER')
        verts=[v.co for v in mesh.vertices]
        low=min(v.z for v in verts);high=max(v.z for v in verts)
        left=min(v.x for v in verts);right=max(v.x for v in verts)
        uv=mesh.uv_layers['Polished facet']
        tones=mesh.color_attributes['Crystal tone']
        mesh.uv_layers.active=uv
        # Glow from the actual cleaved planes tints the adjoining stone; it
        # falls off across the broad facets and stays fixed as the camera moves.
        cuts=[tuple(poly.vertices) for poly in mesh.polygons
              if mesh.materials[poly.material_index].name.split()[-1] in ('seam','cutlip','seedglass')
              and poly.area>.00001]
        cut_tree=BVHTree.FromPolygons(verts,cuts) if cuts else None
        spill=[0.0]*len(verts)
        if cut_tree:
            for index,co in enumerate(verts):
                nearby=cut_tree.find_nearest(co)[3]
                if nearby is not None:
                    spill[index]=math.exp(-(nearby/(UNIT*10))**2)
        for poly in mesh.polygons:
            if len(poly.vertices)>2:
                # Project the real plane onto its longest edge and its in-plane
                # perpendicular. Thus highlights turn with the carved surface.
                ring=list(poly.vertices)
                edges=[verts[ring[(i+1)%len(ring)]]-verts[k] for i,k in enumerate(ring)]
                tangent=max(edges,key=lambda v:v.length_squared).normalized()
                second=poly.normal.cross(tangent).normalized()
                projections=[(verts[k].dot(tangent),verts[k].dot(second)) for k in ring]
                xs,ys=zip(*projections)
                for li,(x,y) in zip(poly.loop_indices,projections):
                    uv.data[li].uv=((x-min(xs))/max(.00001,max(xs)-min(xs)),
                                    (y-min(ys))/max(.00001,max(ys)-min(ys)))
            paint=mesh.materials[poly.material_index]
            red,green,blue,_=paint.diffuse_color
            dark=paint.name.startswith('Amethyst') or 'foot' in paint.name or 'gem' in paint.name
            for loop_index in poly.loop_indices:
                v=verts[mesh.loops[loop_index].vertex_index]
                h=(v.z-low)/max(.001,high-low)
                u=(v.x-left)/max(.001,right-left)
                ramp=.79+.35*h+.12*(1-u) if not dark else .51+.59*h+.34*(1-u)
                if 'pin' in paint.name:ramp=1
                shade=tuple(min(1,c*ramp) for c in (red,green,blue))
                if cut_tree and paint.name.split()[-1] in ('stone','edge','shade','deep'):
                    gain=(.23 if dark else .28)*spill[mesh.loops[loop_index].vertex_index]
                    tint=(.59,.07,.39) if dark else (.95,.45,.72)
                    shade=tuple(c*(1-gain)+t*gain for c,t in zip(shade,tint))
                tones.data[loop_index].color=(*shade,1)
        self.parts.append(obj);return obj

    def plinth(self,r):
        # The real contact face is flat and centred, with a different lower
        # plinth and collars shared by the two armies on the source plate.
        r/=math.cos(math.pi/8)
        for profile,stone,edge in [
                ([(0,r*.91),(2.0,r*.98),(15,r),(18,r*.95)],'foot','footedge'),
                ([(18,r*.87),(20,r*.92),(32,r*.85),(38,r*.74)],'band','bandedge')]:
            pts=[];faces=[];inks=[];n=8
            for z,rad in profile:
                for k in range(n):
                    a=TAU*(k+.5)/n
                    pts.append((self.x+rad*math.cos(a),GROUND-z,rad*.86*math.sin(a)))
            for j in range(len(profile)-1):
                for i in range(n):
                    a=j*n+i;b=j*n+(i+1)%n
                    faces.append((a,b,b+n,a+n));inks.append(edge if j==2 else stone)
            faces.extend([tuple(reversed(range(n))),tuple(range(len(pts)-n,len(pts)))])
            self.mesh('Octagonal gemstone plinth',pts,faces,inks+[stone,edge],.65)

    def prism(self,name,outline,depth,face='stone',side='shade',lip=.8,cleavage=False,lit_edges=()):
        n=len(outline)
        winding=1 if sum(x*outline[(i+1)%n][1]-y*outline[(i+1)%n][0]
                         for i,(x,y) in enumerate(outline))>0 else -1
        inside=[]
        for i,(x,y) in enumerate(outline):
            prev=Vector(outline[i-1]);here=Vector((x,y));nxt=Vector(outline[(i+1)%n])
            a=(here-prev).normalized();b=(nxt-here).normalized()
            a=Vector((-a.y*winding,a.x*winding));b=Vector((-b.y*winding,b.x*winding))
            bisector=a+b
            inside.append(here+bisector*(lip/max(.10,bisector.dot(a))))
        pts=[]
        for path,d in ((inside,-depth),(outline,-depth+lip*1.25),(outline,depth-lip*1.25),(inside,depth)):
            pts.extend((x,y,d) for x,y in path)
        if cleavage:
            # The fault surfaces cross the depth of the gate at a slant. From
            # the front the player sees a broad real plane inside each jaw.
            offset=({16:(0,-8),17:(-11,-9),18:(-8,0)} if n>10 else
                    {0:(0,8),1:(9,9),2:(9,4),3:(0,3)})
            for layer in range(4):
                direction=(1 if layer<2 else -1)
                for i,(dx,dy) in offset.items():
                    x,y,d=pts[layer*n+i]
                    pts[layer*n+i]=(x+direction*dx/2,y+direction*dy/2,d)
        faces=[tuple(range(n)),tuple(reversed(range(3*n,4*n)))];inks=[face,face]
        if cleavage:
            # One broad polished cut traverses each beam diagonally. Its inside
            # ridge is shared by the lip and face; the crenels remain solid.
            a,b=(14,16) if n>10 else (1,5)
            for k in (0,3):
                x,y,d=pts[k*n+a]
                pts[k*n+a]=(x,y,d+(-1 if k==0 else 1)*2.5)
            first=list(range(a,b+1)); second=[*range(b,n),*range(0,a+1)]
            faces=[tuple(first),tuple(second),tuple(3*n+i for i in reversed(first)),
                   tuple(3*n+i for i in reversed(second))]
            inks=(['edge',face,'edge',face] if n>10 else [face,'edge',face,'edge'])
        for j in range(3):
            for i in range(n):
                a=j*n+i;b=j*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
                # Keep the metallic pink of the cleavage on the undercut.
                dx=outline[(i+1)%n][0]-outline[i][0]
                inks.append('seam' if i in lit_edges else (side if dx*winding<0 else 'edge') if j!=1 else face)
        self.mesh(name,pts,faces,inks,.28)

    def faceted(self,name,outline,ridges,faces,tones,depth_factor=1.18,side='shade',bevel=.50,cut_edges=(),form=None):
        # Front and reverse are joined at the girdle. Each explicitly drawn
        # facet is an actual plane, including the cleavage face inside a gap.
        n=len(outline);v=len(outline)+len(ridges)
        front=[(x,y,-d*depth_factor) for x,y,d in outline+ridges]
        rear=[(x,y,d*depth_factor) for x,y,d in outline+ridges]
        polygons=list(faces)+[tuple(v+j for j in reversed(f)) for f in faces]
        inks=tones+tones
        for i in range(n):
            j=(i+1)%n;polygons.append((i,j,v+j,v+i));inks.append('seam' if i in cut_edges else side)
        points=front+rear
        self.mesh(name,[form(*p) for p in points] if form else points,polygons,inks,bevel)

    def pin(self,name,x,y0,y1,radius,depth=0):
        points=[];polys=[];n=24
        for y in (y0,y1):
            points.extend((x+radius*math.cos(TAU*i/n),y,depth+radius*math.sin(TAU*i/n)) for i in range(n))
        for i in range(n):
            j=(i+1)%n;polys.append((i,j,j+n,i+n))
        polys.extend([tuple(range(n)),tuple(range(n,n*2))])
        self.mesh(name,points,polys,['pin']*len(polys),.28)

    def baguette(self,name,outline,centre,depth,inks,cut_edges=()):
        x,y=centre;n=len(outline)
        ring=[(a,b,depth*(.53 if i in cut_edges or (i-1)%n in cut_edges else .22))
              for i,(a,b) in enumerate(outline)]
        facets=[(i,(i+1)%n,n) for i in range(n)]
        self.faceted(name,ring,[(x,y,depth)],facets,
                     inks,side='shade',cut_edges=cut_edges)


def pawn(b):
    lapidary.split_seed(b)


def knight(b):
    lapidary.equine_head(b)
    lapidary.cut_neck(b)
    lapidary.stepped_mane(b)
    for ear,sign in [('Near',-1),('Far',1)]:
        dx=0 if sign==-1 else 12
        shell=[(168,43,22),(176,54,24),(189,77,16),(173,84,12),(169,73,17)]
        tip=[(x+dx,y,sign*d) for x,y,d in shell]
        rim=[(x+dx,y,sign*(d-5)) for x,y,d in shell]
        points=tip+rim+[(177+dx,69,sign*27)]
        faces=[(j,(j+1)%5,10) for j in range(5)]+[(j,j+5,(j+1)%5+5,(j+1)%5) for j in range(5)]+[(5,6,7,8,9)]
        b.mesh(ear+' crystal ear',points,faces,['edge','stone','deep','stone','shade']+['stone']*6,.5)


def bishop(b):
    b.faceted('Tall opal blade',[(292,148,3),(368,21,.45),(320,251,4),(311,253,5)],
              [(325,135,25),(315,241,18)],[(0,1,4),(1,2,5,4),(4,5,3,0),(3,5,2)],
              ['edge','seam','stone','shade'],depth_factor=1.32,bevel=.53,cut_edges=(1,))
    b.faceted('Short opal blade',[(317.5,253.4,4.5),(372,108,.5),(394,172,3),(375,251,7),(350,255,9)],
              [(363,199,23)],[(i,(i+1)%5,5) for i in range(5)],
              ['seam','edge','stone','shade','stone'],depth_factor=1.32,bevel=.55,cut_edges=(0,))


def rook(b):
    top=[(426,180),(426,83),(431,78),(451,78),(451,102),(469,102),(469,80),(490,80),
         (490,102),(509,102),(509,79),(530,79),(530,102),(548,102),(548,78),(568,78),
         (568,119),(463,123),(463,176)]
    b.prism('Upper half of the broken gate',top,19.8,'stone','shade',3.3,True,lit_edges=(16,17,18))
    bottom=[(426,220),(527,220),(527,165),(563,159),(563,255.7),(426,255.7)]
    b.prism('Lower half of the broken gate',bottom,21,'stone','shade',3.7,True,lit_edges=(0,1,2))
    b.pin('Left bridge column',446,169,226,6.5,0)
    b.pin('Right bridge column',545,114,172,6.5,0)


def queen(b):
    # Two distinct bent crystal blades form the diamond aperture. The cut ends
    # continue through the thickness, leaving air on both faces of the socket.
    left=[(581,146,4),(664,44,3),(696,101,4),(685,108,4),(662,84,3),
          (603,145,3),(647,195,4),(633,205,4)]
    b.faceted('High chevron of the open frame',left,[(660,60,17),(592,146,20),(638,193,12)],
              [(0,1,8,9),(1,2,3,8),(3,4,8),(4,5,9,8),(5,6,10,9),(6,7,10),(7,0,9,10)],
              ['edge','stone','seam','seam','shade','edge','stone'],depth_factor=1.0,cut_edges=(3,4,5))
    right=[(597,191,4),(609,184,4),(643,216,4),(709,144,3),(671,103,4),(682,94,4),
           (730,142,5),(666,255.7,11),(631,255.7,7)]
    b.faceted('Returning chevron of the frame',right,[(645,238,18),(722,144,19),(680,104,11)],
              [(0,1,2,9),(2,3,10,9),(3,4,11,10),(4,5,11),(5,6,10,11),(6,7,9,10),(7,8,9),(8,0,9)],
              ['stone','seam','seam','edge','stone','edge','shade','stone'],depth_factor=1.02,cut_edges=(1,2,3))
    lapidary.bipyramid(b,'Suspended rose crystal',656,148,30.5,35,19)
    b.pin('Upper pivot of the gem',656,82,117,3.9)
    b.pin('Lower pivot of the gem',656,181,211,3.9)


def king(b):
    left=[(738,85,4),(782,56,4),(792,37,1),(800,54,4),(781,109,4),
          (811,140,4),(799,255.7,8),(772,255.7,9)]
    b.faceted('Lower cleft of the geode crown',left,[(756,94,24),(788,62,13),(792,144,20)],
              [(0,1,9,8),(1,2,3,9),(3,4,8,9),(4,5,10,8),(5,6,10),(6,7,8,10),(7,0,8)],
              ['edge','seam','deep','seam','gem','stone','shade'],depth_factor=1.13,cut_edges=(3,4,5))
    right=[(823,31,2),(839,10,.4),(849,38,4),(892,66,4),(858,250,11),(797.5,255.7,6),
           (823,143,4),(851,108,3),(830,76,4)]
    b.faceted('High cleft of the geode crown',right,[(838,35,17),(872,78,25),(842,149,20)],
              [(0,1,9),(1,2,9),(2,3,10,9),(3,4,11,10),(4,5,11),(5,6,11),(6,7,10,11),
               (7,8,9,10),(8,0,9)],['gem','edge','stone','shade','stone','seam','seam','stone','gem'],depth_factor=1.13,cut_edges=(5,6,7))
    lapidary.bipyramid(b,'Diamond in the royal cleft',816,106,26.5,29.8,17)


def build_workshop(blend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for side in ('w','b'):
        colours=paints(side=='w')
        for i,(role,model,centre,radius) in enumerate(zip(ROLES,(pawn,knight,bishop,rook,queen,king),CENTRES,RADII)):
            cutter=Cut(centre,colours)
            cutter.plinth(radius)
            model(cutter)
            name=side+'_'+role
            root=bpy.data.objects.new(name+' workbench',None)
            bpy.context.collection.objects.link(root)
            for index,part in enumerate(cutter.parts):
                part.parent=root
                part.name=f"{name} {index:02d} {part.name.split('.')[0]}"
            front=side==('w' if i%2==0 else 'b')
            root.location=((centre-450)*UNIT,0 if front else 1.65,0)

    photos=bpy.data.collections.new('ImageGen elevations and cleavage study')
    bpy.context.scene.collection.children.link(photos)
    for i,photo in enumerate(sorted((ART/'references').rglob('*.png'))):
        data=bpy.data.images.load(str(photo))
        data.pack()
        obj=bpy.data.objects.new(photo.stem,None)
        photos.objects.link(obj)
        obj.empty_display_type='IMAGE'
        obj.data=data
        obj.empty_display_size=900*UNIT
        obj.empty_image_depth='BACK'
        obj.rotation_euler.x=math.pi/2
        obj.location=(0,2.4+i*.04,.7+1.6*i)
        obj.hide_render=True
    photos.hide_viewport=True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active.region_3d
                view.view_rotation=Vector((0,1,-.28)).to_track_quat('-Z','Y')
                view.view_location=(0,.7,.62)
                view.view_distance=6.9
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version=0
    blend.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)


def export_game(output):
    """Combine temporary copies; keep every cut, mount and gem editable."""
    models=[]
    for role in ROLES:
        for side in ('w','b'):
            name=side+'_'+role
            root=bpy.data.objects[name+' workbench']
            bpy.ops.object.select_all(action='DESELECT')
            mount_inverse=root.matrix_world.inverted()
            clones=[]
            for piece in sorted(root.children_recursive,key=lambda obj:obj.name):
                if piece.type!='MESH':
                    continue
                mesh=piece.data.copy()
                mesh.transform(mount_inverse @ piece.matrix_world)
                clone=bpy.data.objects.new('Export '+piece.name,mesh)
                bpy.context.collection.objects.link(clone)
                clone.select_set(True)
                clones.append(clone)
            bpy.context.view_layer.objects.active=clones[0]
            bpy.ops.object.join()
            combined=bpy.context.object
            combined.data.name=combined.name=name
            models.append(combined)
    bpy.ops.object.select_all(action='DESELECT')
    for model in models:model.select_set(True)
    output.parent.mkdir(exist_ok=True,parents=True)
    bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,
                              export_texcoords=True,export_animations=False,export_cameras=False,export_lights=False)
    share_army_geometry(output)


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--blend',type=Path,default=ART/'paradox.blend')
    args.add_argument('--output',type=Path,default=ART/'pieces.glb')
    source=args.add_mutually_exclusive_group()
    source.add_argument('--resculpt',action='store_true',help='Rebuild the editable workshop')
    source.add_argument('--from-blend',type=Path,help='Export edits from a saved workshop')
    opt=args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    master=(opt.from_blend or opt.blend).resolve()
    if opt.resculpt or (not opt.from_blend and not master.exists()):
        build_workshop(master)
    bpy.ops.wm.open_mainfile(filepath=str(master))
    bpy.context.view_layer.update()
    export_game(opt.output.resolve())
