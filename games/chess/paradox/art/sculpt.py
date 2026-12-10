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
from mathutils.geometry import delaunay_2d_cdt

ART = Path(__file__).resolve().parent
REFERENCE = ART / 'references/01-master-front.png'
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
            texels.extend((.23+.61*broad+.13*line,.018+.22*broad+.19*line,
                           .21+.57*broad+.16*line,1))
    img.pixels.foreach_set(texels);img.update();img.pack()
    return img

def paints(white):
    values=({'stone':('eedacc',.28), 'edge':('ffecd9',.27),'seam':('d7a2c6',.26),
             'shade':('beaaa7',.32),'deep':('b879a6',.31)} if white else
            {'stone':('521344',.28),'edge':('873476',.27),'seam':('df80c7',.30),
             'shade':('371430',.27),'deep':('2c1029',.27)})
    values.update({'foot':('531943',.27),'footedge':('793468',.26),
                   'band':('ead8cc',.33),'bandedge':('f4e3d3',.29),
                   'gem':('ce60b1',.27),'gemedge':('f5a1dd',.25),'gemdeep':('813e7d',.29)})
    result={k:material(('Opal ' if white else 'Amethyst ')+k,*v) for k,v in values.items()}
    for role,brightness in [('seam',.95),('gem',.48),('gemedge',.84),('gemdeep',.15)]:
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

    def mesh(self,name,points,faces,inks,bevel=.52):
        data=bpy.data.meshes.new(name)
        data.from_pydata([self.coord(*p) for p in points],[],faces);data.update()
        obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
        roles=list(dict.fromkeys(inks))
        for role in roles:data.materials.append(self.paints[role])
        for p,c in zip(data.polygons,inks):p.material_index=roles.index(c)
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(data);bm.free()
        if bevel:
            mod=obj.modifiers.new('Polished facet edges','BEVEL');mod.width=bevel*UNIT
            mod.segments=2;mod.limit_method='ANGLE';mod.angle_limit=.15;mod.harden_normals=True
            bpy.context.view_layer.objects.active=obj;bpy.ops.object.modifier_apply(modifier=mod.name)
            norm=obj.modifiers.new('Planar crystal normals','WEIGHTED_NORMAL');norm.keep_sharp=True
            bpy.ops.object.modifier_apply(modifier=norm.name)
        # Gemstone core and edge tones are broad gradients on large facets.
        # Bake them per corner so the GLB and flat portraits share the finish
        # without an extra texture, transmission pass or screen-space noise.
        mesh=obj.data
        tones=mesh.color_attributes.new(name='Crystal tone',type='FLOAT_COLOR',domain='CORNER')
        verts=[v.co for v in mesh.vertices]
        low=min(v.z for v in verts);high=max(v.z for v in verts)
        left=min(v.x for v in verts);right=max(v.x for v in verts)
        uv=mesh.uv_layers.new(name='Polished facet')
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
                tones.data[loop_index].color=(min(1,red*ramp),min(1,green*ramp),min(1,blue*ramp),1)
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

    def faceted(self,name,outline,ridges,faces,tones,depth_factor=1.18,side='shade',bevel=.50,cut_edges=()):
        # Front and reverse are joined at the girdle. Each explicitly drawn
        # facet is an actual plane, including the cleavage face inside a gap.
        n=len(outline);v=len(outline)+len(ridges)
        front=[(x,y,-d*depth_factor) for x,y,d in outline+ridges]
        rear=[(x,y,d*depth_factor) for x,y,d in outline+ridges]
        polygons=list(faces)+[tuple(v+j for j in reversed(f)) for f in faces]
        inks=tones+tones
        for i in range(n):
            j=(i+1)%n;polygons.append((i,j,v+j,v+i));inks.append('seam' if i in cut_edges else side)
        self.mesh(name,front+rear,polygons,inks,bevel)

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
    b.baguette('Upper half of the split seed',[(23,186),(67,133),(104,177),(39,210)],
               (62,185),33,['stone','edge','seam','shade'],cut_edges=(2,))
    b.baguette('Lower half of the split seed',[(31,226),(107,193),(96,221),(66,255),(54,252)],
               (72,218),32,['seam','edge','stone','stone','shade'],cut_edges=(0,))
    b.pin('Rear joining pin',77,186,211,2.1,5)
    b.pin('Front joining pin',59,196,220,2.2,-4)


def knight(b):
    # The crown, cheek, jaw and shoulder end in distinct planes below the eye.
    # Register the triangulation to the ridgelines, not to horizontal slices.
    outline=[(132,144),(138,155),(146,160),(157,154),(170,140),(186,134),
             (179,151),(166,169),(153,199),(211,180),(250,160),(245,131),
             (240,113),(232,94),(222,79),(206,67),(197,64),(189,55),
             (182,52),(180,65),(175,69),(170,52),(168,78),(158,92),(147,108),(141,127)]
    interior=[(153,137,19),(171,111,25),(183,102,32),(198,91,36),(206,112,38),
              (193,132,34),(224,132,33),(197,168,28),(180,142,24),(148,148,15),
              (161,117,25),(168,106,28),(174,102,31),(183,112,29),(178,115,31),
              (145,133,18),(142,141,16),(151,145,21),(159,138,26),(176,127,32),
              (199,106,38),(202,126,37),(198,145,33),(183,156,20),(218,147,31),(213,157,31)]
    pts=[Vector((x,y)) for x,y in outline]+[Vector((x,y)) for x,y,_ in interior]
    n=len(outline)
    lines=[(i,(i+1)%n) for i in range(n)]+[(n+a,n+d) for a,d in [(0,1),(1,2),(2,3),(3,4),(4,5),(5,8),(4,6),(6,7),(5,7),(13,14),(11,12),(15,16),(17,18),(18,19),(19,5),(21,22),(22,7),(24,25)]]
    vs,_,polys,*_=delaunay_2d_cdt(pts,lines,[list(range(n))],1,.00001)
    def depth_at(x,y):
        for xx,yy,z in interior:
            if abs(x-xx)+abs(y-yy)<.04:return z
        return 6+max(0.,min(7.,(x-151)*.11))
    front=[(v.x,v.y,depth_at(v.x,v.y)) for v in vs]
    idx=lambda x,y:min(range(len(vs)),key=lambda j:(vs[j].x-x)**2+(vs[j].y-y)**2)
    boundary=[idx(*pt) for pt in outline]
    vv=[(x,y,-d) for x,y,d in front]+front;count=len(front)
    faces=list(polys)+[tuple(count+i for i in reversed(f)) for f in polys]
    inks=[]
    for f in polys:
        cx=sum(front[j][0] for j in f)/len(f);cy=sum(front[j][1] for j in f)/len(f)
        if cy>164 and cx>175:ink='seam'
        elif cx>208 and cy<128:ink='shade'
        elif 142<cy<155 and cx<158:ink='shade'
        else:ink='stone'
        inks.append(ink)
    inks=inks+inks
    for a,d in zip(boundary,boundary[1:]+boundary[:1]):
        faces.append((a,d,count+d,count+a));inks.append('seam' if front[a][1]>160 else 'shade')
    vv=[(x,y,d*1.14) for x,y,d in vv]
    b.mesh('Carved equine cheek and upper neck',vv,faces,inks,.6)
    b.baguette('Angular lower neck',[(149,231),(247,189),(239,226),(245,250),(219,255),(158,250)],
               (195,224),36,['seam','stone','shade','stone','shade','edge'],cut_edges=(0,))
    b.pin('Pin joining the split neck',218,162,200,5.3,-4)
    # The crest is one continuous carved mass. Overlapping angular locks
    # spring from this poll and lean back along the neck.
    mane=[(186,65,3),(195,55,3),(215,54,4),(235,64,5),(251,85,6),(260,105,6),
          (267,128,6),(269,147,5),(264,170,6),(259,193,6),(247,216,3),
          (236,224,4),(242,192,6),(244,162,8),(234,130,7),(216,99,6),(198,78,3)]
    ridges=[(216,79,18),(247,131,19),(250,172,18)]
    b.faceted('Backbone of the crystal mane',mane,ridges,
              [(0,1,2,17),(2,3,4,17),(4,5,6,18,17),(6,7,8,19,18),(8,9,10,19),
               (10,11,12,19),(12,13,18,19),(13,14,17,18),(14,15,16,17),(16,0,17)],
              ['stone','edge','shade','stone','shade','stone','stone','shade','stone','edge'],
              side='deep')
    for i,(x,y,dx,dy) in enumerate([(195,55,37,11),(206,67,43,14),(215,84,42,15),
             (226,101,39,19),(232,121,37,18),(235,140,34,21),(234,161,29,25),(233,184,22,22)]):
        ridges=[(x-1,y+4,8),(x+dx*.44,y,8),(x+dx*.90,y+dy*.56,8),
                (x+dx,y+dy*1.35,5),(x+dx*.40,y+dy*1.08,13),(x+2,y+dy*.55,11)]
        b.faceted('Chiselled crest '+str(i),ridges,[(x+dx*.47,y+dy*.40,23)],
                  [(j,(j+1)%6,6) for j in range(6)],['edge','stone','shade','shade','stone','stone'])
    for ear,sign in [('Near',-1),('Far',1)]:
        dx=0 if sign==-1 else 12
        shell=[(168,49,22),(176,54,24),(189,77,16),(173,84,12),(169,73,17)]
        tip=[(x+dx,y,sign*d) for x,y,d in shell]
        rim=[(x+dx,y,sign*(d-5)) for x,y,d in shell]
        points=tip+rim+[(177+dx,69,sign*27)]
        faces=[(j,(j+1)%5,10) for j in range(5)]+[(j,j+5,(j+1)%5+5,(j+1)%5) for j in range(5)]+[(5,6,7,8,9)]
        b.mesh(ear+' crystal ear',points,faces,['edge','stone','deep','stone','shade']+['stone']*6,.5)
    # A stone eyebrow and an inset eye read at cell size without shiny beads.
    for sign in (-1,1):
        brow=[(157,111,22),(179,95,29),(182,97,32),(173,105,32),(163,111,26)]
        b.mesh('Sloped brow',[(x,y,sign*d*1.14) for x,y,d in brow],[(0,1,2,3),(0,3,4)],['edge','shade'],.1)
        eye=[(164,110,27.7),(172,106.5,31),(169,111.5,30.5),(164,113,27.5)]
        b.mesh('Inlaid iris cut under the brow',[(x,y,sign*d*1.14) for x,y,d in eye],[(0,1,2,3)],['deep'],0)
        nose=[(135.5,141,13.2),(140.5,136,18.3),(143,137,19.5),(140,143,17.4)]
        b.mesh('Cut nostril',[(x,y,sign*d*1.14) for x,y,d in nose],[(0,1,2,3)],['deep'],0)


def bishop(b):
    b.faceted('Tall opal blade',[(292,148,3),(368,21,.45),(322,253,5),(311,253,5)],
              [(327,132,27),(316,244,20)],[(0,1,4),(1,2,5,4),(4,5,3,0),(3,5,2)],
              ['edge','seam','stone','shade'],depth_factor=1.32,bevel=.53,cut_edges=(1,))
    b.faceted('Short opal blade',[(326,248,5),(369,108,.5),(394,172,3),(375,251,7),(350,255,9)],
              [(360,202,25)],[(i,(i+1)%5,5) for i in range(5)],
              ['seam','edge','stone','shade','stone'],depth_factor=1.32,bevel=.55,cut_edges=(0,))


def rook(b):
    top=[(426,180),(426,83),(431,78),(451,78),(451,102),(469,102),(469,80),(490,80),
         (490,102),(509,102),(509,79),(530,79),(530,102),(548,102),(548,78),(568,78),
         (568,126),(469,130),(469,180)]
    b.prism('Upper half of the broken gate',top,29,'stone','shade',4.35,True,lit_edges=(16,17,18))
    bottom=[(426,211),(518,211),(518,162),(561,157),(561,251),(426,251)]
    b.prism('Lower half of the broken gate',bottom,29,'stone','shade',4.7,True,lit_edges=(0,1,2))
    b.pin('Left bridge column',448,172,216,6,0)
    b.pin('Right bridge column',541,120,166,6,0)


def rose_cut(b,name,x,y,width,height,depth):
    # A deep girdle and two opposed rose cuts, with a triangular crown around
    # a small table. Each half remains visible across the open frame.
    outer=[(x-width,y),(x,y-height),(x+width,y),(x,y+height)]
    outline=[(a,c,depth*.20) for a,c in outer]
    ridges=[(x-width*.27,y-1,depth*.92),(x+1,y-height*.24,depth),
            (x+width*.28,y,depth*.83),(x,y+height*.28,depth)]
    faces=[];colors=[]
    for i in range(4):
        j=(i+1)%4
        faces.extend([(i,j,4+i),(j,4+j,4+i)])
        colors.extend([('gem','gemedge','gemdeep','gem')[i],('gemedge','gem','gem','gemdeep')[i]])
    b.faceted(name,outline,ridges,faces+[(4,5,6,7)],colors+['gemedge'],
              depth_factor=1,side='gemdeep',bevel=.58)

def queen(b):
    # Two distinct bent crystal blades form the diamond aperture. The cut ends
    # continue through the thickness, leaving air on both faces of the socket.
    left=[(581,146,4),(664,44,3),(696,101,4),(684,110,5),(661,80,5),
          (611,146,5),(652,190,5),(637,205,4)]
    b.faceted('High chevron of the open frame',left,[(661,62,20),(597,146,23),(641,192,15)],
              [(0,1,8,9),(1,2,3,8),(3,4,8),(4,5,9,8),(5,6,10,9),(6,7,10),(7,0,9,10)],
              ['edge','stone','seam','seam','shade','edge','stone'],depth_factor=1.40,cut_edges=(3,4,5))
    right=[(597,191,4),(609,184,4),(643,215,5),(702,145,5),(660,104,4),(677,95,4),
           (730,142,5),(666,252,11),(631,252,7)]
    b.faceted('Returning chevron of the frame',right,[(643,231,20),(716,144,23),(672,104,14)],
              [(0,1,2,9),(2,3,10,9),(3,4,11,10),(4,5,11),(5,6,10,11),(6,7,9,10),(7,8,9),(8,0,9)],
              ['stone','seam','seam','edge','stone','edge','shade','stone'],depth_factor=1.40,cut_edges=(1,2,3))
    rose_cut(b,'Suspended central gem',656,150,31,34,29)
    b.pin('Upper pivot of the gem',657,82,120,3)
    b.pin('Lower pivot of the gem',655,181,212,3)


def king(b):
    left=[(738,83,4),(786,56,4),(797,37,1),(807,54,4),(783,109,4),
          (814,135,5),(798,251,8),(772,251,9)]
    b.faceted('Lower cleft of the geode crown',left,[(759,93,29),(796,62,15),(802,141,25)],
              [(0,1,9,8),(1,2,3,9),(3,4,8,9),(4,5,10,8),(5,6,10),(6,7,8,10),(7,0,8)],
              ['edge','seam','deep','seam','gem','stone','shade'],depth_factor=1.35,cut_edges=(3,4,5))
    right=[(815,31,2),(832,11,.4),(842,38,4),(889,66,4),(858,247,11),(798,252,6),
           (821,137,5),(855,108,5),(824,77,5)]
    b.faceted('High cleft of the geode crown',right,[(832,35,18),(868,78,29),(833,143,23)],
              [(0,1,9),(1,2,9),(2,3,10,9),(3,4,11,10),(4,5,11),(5,6,11),(6,7,10,11),
               (7,8,9,10),(8,0,9)],['gem','edge','stone','shade','stone','seam','seam','stone','gem'],depth_factor=1.35,cut_edges=(5,6,7))
    rose_cut(b,'Diamond in the fissure',815,106,26,29,25)


def build(output,blend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    master_collection=bpy.context.collection
    groups={}
    for side in ['w','b']:
        colors=paints(side=='w')
        for role,model,c,r in zip(ROLES,(pawn,knight,bishop,rook,queen,king),CENTRES,RADII):
            b=Cut(c,colors);b.plinth(r);model(b)
            bpy.ops.object.select_all(action='DESELECT')
            for ob in b.parts:ob.select_set(True)
            bpy.context.view_layer.objects.active=b.parts[0]
            bpy.ops.object.join();root=bpy.context.object;root.name=side+'_'+role;root.data.name=root.name
            groups[root.name]=root
    bpy.ops.object.select_all(action='DESELECT')
    for o in groups.values():o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,
                              export_texcoords=True,export_cameras=False,export_lights=False,export_animations=False)
    if blend:
        for i,role in enumerate(ROLES):
            for j,side in enumerate(('w','b')):groups[side+'_'+role].location=((CENTRES[i]-450)*UNIT,j*1.65,0)
        ref=bpy.data.images.load(str(REFERENCE));ref.pack();plate=bpy.data.objects.new('Original ImageGen front plate',None)
        master_collection.objects.link(plate);plate.empty_display_type='IMAGE';plate.data=ref;plate.empty_display_size=900*UNIT
        plate.rotation_euler.x=math.pi/2;plate.location=(0,.7,(GROUND-166)*UNIT);plate.empty_image_depth='BACK'
        plate.color=(1,1,1,.5);blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if __name__=='__main__':
    args=argparse.ArgumentParser();args.add_argument('--blend',type=Path);args.add_argument('--output',type=Path,default=ART/'pieces.glb')
    opt=args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(opt.output.resolve(),opt.blend.resolve() if opt.blend else None)
