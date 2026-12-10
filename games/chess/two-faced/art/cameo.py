"""Form a double porcelain cameo from the CC0 anatomical mesh and the Janus drawing."""
from pathlib import Path
from math import cos, sin, exp, pi
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent


def photo_glaze():
    """Sample the original underglaze at sculpt landmarks, removing broad cast light."""
    import numpy as np
    image=bpy.data.images.load(str(HERE/'concept.png'),check_existing=True)
    pixels=np.empty(len(image.pixels),dtype=np.float32)
    image.pixels.foreach_get(pixels)
    width,height=image.size
    rgb=pixels.reshape(height,width,4)[::-1,:,:3]
    rgb=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    luma=rgb @ np.array([.2126,.7152,.0722])
    padded=np.pad(luma,5,mode='edge')
    summed=np.pad(padded,((1,0),(1,0))).cumsum(0).cumsum(1)
    mean=(summed[11:,11:]-summed[:-11,11:]-summed[11:,:-11]+summed[:-11,:-11])/121
    def pigment(forward,z):
        orbit=exp(-((z-.953)/.037)**2)
        extent=forward*(.967-.064*orbit)/.000975
        row=int(round(75+(1.197-z)/(.000975*2.2)))
        cols=[int(round(1820+(338+sign*extent)/2.2)) for sign in (-1,1)]
        lum=float(luma[row,cols].mean())
        low=max(.02,float(mean[row,cols].mean()))
        # Keep a softly fired line inside the eyelids, nostrils, lips, and ears.
        # Nearby broad lighting is supplied by the actual head and studio lights.
        return min(1.13,max(.28,(lum/low)**.9*(low/.24)**.30))
    return pigment


def read_head():
    points = []
    patches = {'body': [], 'helper-l-eye': [], 'helper-r-eye': []}
    for line in (HERE/'anatomy/head.obj').read_text().splitlines():
        fields = line.split()
        if not fields or fields[0].startswith('#'):
            continue
        if fields[0] == 'v':
            points.append(tuple(map(float,fields[1:])))
        elif fields[0] == 'g':
            group = fields[1]
        elif fields[0] == 'f':
            patches[group].append(tuple(int(field)-1 for field in fields[1:]))
    return points,patches


def sculpt_point(vertex, side):
    lateral, height, forward = vertex
    # Shorten the braincase under the hollow diadem. Leave the orbital and
    # mandibular loops intact. The chin sits beyond the root of the collar.
    z = .756+(height-6.19)*.177
    if height>7.72: z=.756+(7.72-6.19)*.177+(height-7.72)*.084
    x = (forward-.17)*.174
    y = lateral*.166
    # Sharpen the Greek bridge and round the chin, based on the saved profile.
    x += .017*exp(-((height-6.95)/.22)**2-(lateral/.22)**2)
    x += .012*exp(-((height-6.30)/.17)**2-(lateral/.26)**2)
    x -= .006*exp(-((height-7.30)/.13)**2)
    upper = min(1.,max(0.,(z-1.024)/.041))
    x *= 1-.105*upper; y *= 1-.15*upper
    return (side*x,side*y,z)


def cut_head(points,faces,side,material,label):
    data=bpy.data.meshes.new(label)
    flat=set(i for face in faces for i in face)
    ids=sorted(flat)
    lut={original:index for index,original in enumerate(ids)}
    data.from_pydata([sculpt_point(points[i],side) for i in ids],[],
                     [tuple(lut[i] for i in face) for face in faces])
    data.materials.append(material)
    bm=bmesh.new();bm.from_mesh(data)
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
        dist=.00001,plane_co=(0,0,0),plane_no=(side,0,0),clear_inner=True)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    for f in bm.faces: f.smooth=True
    bm.to_mesh(data);bm.free()
    obj=bpy.data.objects.new(label,data);bpy.context.collection.objects.link(obj)
    modifier=obj.modifiers.new('Polished porcelain surface','SUBSURF')
    modifier.levels=1
    modifier.render_levels=modifier.levels
    return obj


def build_portrait(p):
    from sculpt import mesh, stem, ball
    points,patches=read_head()
    pigment=photo_glaze()
    skin_glaze=p['face'].copy()
    skin_glaze.name='Fired blush portrait with hand tinted eyelids and lips'
    shader=skin_glaze.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.31
    shader.inputs['Coat Weight'].default_value=.29
    tone=skin_glaze.node_tree.nodes.new('ShaderNodeVertexColor');tone.layer_name='Face glaze'
    skin_glaze.node_tree.links.new(tone.outputs['Color'],shader.inputs['Base Color'])
    light='Ivory' in p['face'].name
    from sculpt import clay, skin
    iris=clay('Carved iris in smoky rose','947b70' if light else '80685e',.31,coat=.19)
    pupil=clay('Quiet umber of the eye','65564e',.35,coat=.12)
    for side in (-1,1):
        face=cut_head(points,patches['body'],side,skin_glaze,'Janus anatomical cheeks')
        # Fire the colour into the skin itself along the actual orbital rim
        # and vermilion border so no floating line can detach from the cheek.
        tones=face.data.color_attributes.new(name='Face glaze',type='BYTE_COLOR',domain='POINT')
        for vertex in face.data.vertices:
            x,y,z=vertex.co
            forward=side*x
            brow_center=.980+.005*exp(-((abs(y)-.065)/.026)**2)
            brow=exp(-((z-brow_center)/.0048)**2-((abs(y)-.067)/.043)**4)*max(0,min(1,(forward-.148)/.043))
            lip=exp(-((z-.828)/.015)**2-(y/.057)**4)*max(0,min(1,(forward-.187)/.038))
            orbit=exp(-((z-.951)/.013)**2-((abs(y)-.062)/.036)**2)*max(0,min(1,(forward-.159)/.035))
            base=(.750,.546,.424) if light else (.552,.348,.267)
            glaze=pigment(forward,z) if .728<z<1.028 else 1.
            tones.data[vertex.index].color=(*[base[k]*glaze*(1-[.27,.39,.45][k]*brow)*
                (1-[.04,.21,.23][k]*lip)*(1-.13*orbit) for k in range(3)],1)
        for eye in ('helper-l-eye','helper-r-eye'):
            cut_head(points,patches[eye],side,p['face2'],'Inset bisque eye')
            lateral=.308 if eye=='helper-l-eye' else -.308
            for radius,material,extra in [(.058,iris,.003),(.025,pupil,.006)]:
                rings=[]
                for step in (0.01,.36,.72,1.):
                    ring=[]
                    for i in range(32):
                        a=2*pi*i/32
                        yy=lateral+radius*step*cos(a)
                        hh=7.284+radius*step*sin(a)
                        ff=1.245+(.146**2-(yy-lateral)**2-(hh-7.284)**2)**.5+extra
                        ring.append(sculpt_point((yy,hh,ff),side))
                    rings.append(ring)
                skin('Inset iris or pupil',rings,material)
        bpy.context.view_layer.update()
        tree=BVHTree.FromObject(face,bpy.context.evaluated_depsgraph_get())
        def surface(x,z,flank):
            hit=tree.ray_cast(Vector((side*x,flank*.6,z)),Vector((0,-flank,0)))[0]
            return abs(hit.y) if hit else .091
        # The six hand-drawn tresses start underneath the rim. They curve
        # above the ear and converge in a wave behind the neck. Each has a
        # convex face, a taper and fine channels along the direction of growth.
        for flank in (-1,1):
            def hairpoint(u,t):
                x=.0003+.204*u
                top=1.041+.015*sin(pi*u)+.003*u
                lower=.872+.119*u**.49+.045*u+.010*sin(3*pi*u)
                lower=lower+(top-lower)*u**8
                z=lower+(top-lower)*t
                ridge=sin(pi*max(.001,min(.999,u)))**.6
                wave=sin(9*pi*t+3.4*u+1.6*sin(2*pi*u))
                depth=surface(x,z,flank)+.003+.009*ridge+.0018*wave
                if z>1.012:
                    fit=max(.025,.143*(max(.002,1-(x/.22)**2))**.5)
                    depth=min(depth,fit+max(0,1.038-z)*.72)
                return (side*x,flank*depth,z)
            rows=[[hairpoint(j/48,i/24) for i in range(25)] for j in range(49)]
            verts=[v for row in rows for v in row]
            faces=[(j*25+i,j*25+i+1,(j+1)*25+i+1,(j+1)*25+i) for j in range(48) for i in range(24)]
            cap=mesh('Wave of hair above temple',verts,faces,p['hair2'])
            thick=cap.modifiers.new('Enamel depth','SOLIDIFY');thick.thickness=.0025
            for k in range(13):
                f=k/12; rings=[]
                reach=.64+.32*(1-f)+.035*sin(k*2.7)
                for j in range(33):
                    u=j/32; location=reach*u
                    t=.035+.90*f+.040*sin(2*pi*u+.45*k)*sin(pi*u)
                    x,y,z=hairpoint(location,t)
                    width=(.001+ .0036*sin(pi*u)**.65)*(.86+.14*cos(k))
                    depth=.0028*sin(pi*u)**.72
                    rings.append([(x,y+flank*(.0008+depth*cos(i*2*pi/10)),z+width*sin(i*2*pi/10)) for i in range(10)])
                skin('Swept tapered porcelain tress',rings,p['hair2'])
