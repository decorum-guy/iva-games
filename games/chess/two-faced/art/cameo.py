"""Form a double porcelain cameo from the CC0 anatomical mesh and the Janus drawing."""
from pathlib import Path
from math import cos, sin, exp, pi
from bisect import bisect_right
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent

# Native head heights, corresponding forward limits and original profile abscissae.
PROFILE = [(6.165,1.403,114),(6.21,1.455,82),(6.255,1.483,66),
             (6.30,1.499,60),(6.35,1.499,63),(6.39,1.498,72),
             (6.435,1.503,78),(6.48,1.556,65),(6.525,1.566,56),
             (6.565,1.566,63),(6.59,1.565,70),(6.625,1.585,51),
             (6.66,1.602,50),(6.70,1.602,58),(6.75,1.585,60),
             (6.795,1.603,58),(6.84,1.641,42),(6.89,1.681,21),
             (6.93,1.681,22),(6.975,1.672,29),(7.02,1.652,34),
             (7.065,1.631,40),(7.11,1.583,47),(7.155,1.562,52),
             (7.20,1.536,59),(7.245,1.522,67),(7.29,1.514,73),
             (7.335,1.507,74),(7.38,1.509,70),(7.425,1.517,68),
             (7.47,1.524,66),(7.515,1.529,69),(7.56,1.534,75),
             (7.605,1.531,80),(7.67,1.522,87),(7.74,1.49,92)]
PROFILE_HEIGHTS = tuple(row[0] for row in PROFILE)



def photo_glaze():
    """Sample the original underglaze at sculpt landmarks, removing broad cast light."""
    import numpy as np
    image=bpy.data.images.load(str(HERE/'concept.png'),check_existing=True)
    pixels=np.empty(len(image.pixels),dtype=np.float32)
    image.pixels.foreach_get(pixels)
    width,height=image.size
    rgb=pixels.reshape(height,width,4)[::-1,:,:3]
    # Byte-backed PNG Image.pixels exposes sRGB code values (e.g. 108/255
    # at the eye), whereas glTF vertex pigments are linear. Decode explicitly.
    rgb=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    # Normalize local contrast from both opposing profiles.
    luma=.2126*rgb[:,:,0]+.7152*rgb[:,:,1]+.0722*rgb[:,:,2]
    reach=18
    blurred=np.pad(luma,reach,mode='edge')
    integral=np.pad(blurred,((1,0),(1,0))).cumsum(0).cumsum(1)
    window=2*reach+1
    broad=(integral[window:,window:]-integral[:-window,window:]-
           integral[window:,:-window]+integral[:-window,:-window])/(window*window)

    def pigment(forward,z):
        # Register the original to the exported head: outer brow, lid, bridge,
        # nostril, mouth and chin. Coordinates use the original 2172px plate.
        j=int(np.clip(round(128+(1.096-z)/(.00078*3)),0,height-1))
        cols=[int(round(1973+delta*forward/(.000736*3))) for delta in (-1,1)]
        fine=float(np.mean(luma[j,cols]/np.maximum(.022,broad[j,cols])))
        mid=float(luma[j,cols].mean())
        # Keep the kilned shading of the concave eyelid, the nostril and
        # ear. Remove the bright studio reflections before firing the wash.
        pigment_value=min(.45,mid)
        return min(1.23,max(.28,(pigment_value/.233)**.66*fine**.33))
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
    # At the sagittal plane, fit the lip rolls, chin, nasal bridge and brow
    # to the photographic outline. Blend smoothly into the anatomical cheeks.
    if PROFILE[0][0]<height<PROFILE[-1][0]:
        hi=bisect_right(PROFILE_HEIGHTS,height)
        lo=hi-1
        u=(height-PROFILE[lo][0])/(PROFILE[hi][0]-PROFILE[lo][0])
        u=u*u*(3-2*u)
        def correction(row):
            h,edge,ref_x=row
            return (393-ref_x)*.000736-(edge-.17)*.174
        delta=correction(PROFILE[lo])*(1-u)+correction(PROFILE[hi])*u
        x+=delta*exp(-(lateral/.27)**2)*min(1,max(0,(forward-.9)*3))
    # Model the projecting cheek, the plane below the cheekbone, the lids
    # and the mouth in the solid, where they remain visible at grazing angles.
    near=lambda at,spread: exp(-((height-at)/spread)**2)
    band=lambda at,spread: exp(-((abs(lateral)-at)/spread)**2)
    out=1 if lateral>=0 else -1
    y+=out*(.018*near(7.00,.20)*band(.48,.28)
            -.014*near(6.76,.22)*band(.48,.26)
            +.009*near(7.51,.115)*band(.36,.22))
    x+=.010*near(7.48,.11)*band(.30,.20)-.010*near(7.27,.13)*band(.34,.21)
    # A Cupid's bow, short vermilion rolls and a concave philtrum.
    x+=.008*near(6.615,.062)*band(.16,.105)+.006*near(6.49,.070)*band(.13,.10)
    x-=.006*near(6.75,.093)*band(0,.086)
    x-=.010*near(6.24,.14)*band(.0,.30)
    # Set the outer canthus back into the temple. The opening now shows
    # a full tapered lid in profile as well as a rounded eye in three quarters.
    orbital=near(7.285,.195)*band(.308,.235)*min(1,max(0,(forward-.9)*3))
    x-=.25*(abs(lateral)-.308)*orbital
    y+=out*.010*orbital
    # Round the cartilaginous alae and preserve the groove behind each wing.
    y+=out*(.006*near(6.89,.085)*band(.12,.07)-.003*near(6.90,.10)*band(.25,.08))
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
    from sculpt import mesh, stem
    points,patches=read_head()
    pigment=photo_glaze()
    skin_glaze=p['face'].copy()
    skin_glaze.name='Fired blush portrait with hand tinted eyelids and lips'
    shader=skin_glaze.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.29
    shader.inputs['Coat Weight'].default_value=.24
    tone=skin_glaze.node_tree.nodes.new('ShaderNodeVertexColor');tone.layer_name='Face glaze'
    skin_glaze.node_tree.links.new(tone.outputs['Color'],shader.inputs['Base Color'])
    light='Ivory' in p['face'].name
    from sculpt import clay, skin
    iris=clay('Carved iris in smoky rose','a18572' if light else '926f5b',.31,coat=.19)
    pupil=clay('Quiet umber of the eye','816355',.31,coat=.12)
    for side in (-1,1):
        old_parts=set(bpy.context.scene.objects)
        face=cut_head(points,patches['body'],side,skin_glaze,'Janus anatomical cheeks')
        # Subdivide before firing the glaze to retain the fine edge of the
        # lip and the warm shadow in the concha of the ear in the game GLB.
        bpy.context.view_layer.objects.active=face
        bpy.ops.object.modifier_apply(modifier=face.modifiers[0].name)
        tones=face.data.color_attributes.new(name='Face glaze',type='BYTE_COLOR',domain='POINT')
        for vertex in face.data.vertices:
            x,y,z=vertex.co
            forward=side*x
            brow_center=.980+.005*exp(-((abs(y)-.065)/.026)**2)
            brow=exp(-((z-brow_center)/.006)**2-((abs(y)-.064)/.046)**4)*max(0,min(1,(forward-.148)/.043))
            lip=exp(-((z-.828)/.021)**2-(y/.057)**4)*max(0,min(1,(forward-.187)/.038))
            orbit=exp(-((z-.951)/.014)**2-((abs(y)-.062)/.036)**2)*max(0,min(1,(forward-.159)/.035))
            ear=exp(-((forward-.060)/.039)**2-((z-.894)/.056)**2)*min(1,abs(y)/.13)
            strength=max(0,min(1,(z-.689)/.050,(1.067-z)/.050))
            wash=1+strength*(pigment(forward,z)-1)
            base=(.54,.369,.298) if light else (.347,.222,.185)
            tones.data[vertex.index].color=(*[base[k]*wash*(1-[.25,.35,.40][k]*brow)*
                (1-[.04,.24,.31][k]*lip)*(1-.13*orbit)*(1-.048*ear) for k in range(3)],1)
        for eye in ('helper-l-eye','helper-r-eye'):
            cut_head(points,patches[eye],side,p['face2'],'Inset bisque eye')
            lateral=.308 if eye=='helper-l-eye' else -.308
            for radius,material,extra in [(.071,iris,.0025),(.025,pupil,.0037)]:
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
            return abs(hit.y) if hit else .075*max(.001,1-(x/.23)**2)**.5
        # Model the folds over each anatomical eye from its centre and the
        # edge of the real socket. These curves wrap around the sphere, so the
        # gaze, lids and canthi coincide from the front and from three quarters.
        lid_mat=clay('Satin bisque eyelid',('bb957f' if light else '9f7768'),.29,coat=.20)
        crease_mat=clay('Warm shadow in upper fold',('876455' if light else '725248'),.35)
        def facial_surface(yy,hh):
            # Forward casting intercepts the skin itself. A miss means there
            # is an opening in the sculpt, and no new surface belongs there.
            _,world_y,world_z=sculpt_point((yy,hh,1.30),side)
            hit=tree.ray_cast(Vector((side*.55,world_y,world_z)),Vector((-side,0,0)))[0]
            return tuple(hit) if hit else None
        for flank in (-1,1):
            for name,offset,radius,mat in [('Ceramic upper eyelid',.0,.0029,lid_mat),
                    ('Crease over the upper eyelid',.037,.0011,crease_mat),
                    ('Ceramic lower eyelid',-.004,.0019,lid_mat)]:
                path=[]
                for i in range(41):
                    t=i/40; span=sin(pi*t)**.86
                    yy=flank*(.194+.236*t)
                    h=7.274+.014*t+( -.042 if 'lower' in name else .052)*span+offset*span
                    rr=.147**2-(abs(yy)-.308)**2-(h-7.284)**2
                    if rr<0: continue
                    xx,wy,wz=sculpt_point((yy,h,1.245+rr**.5),side)
                    on_face=facial_surface(yy,h)
                    if on_face: xx=side*max(side*xx,side*on_face[0]-.001)
                    path.append((xx-side*.0003,wy,wz,.00015+radius*.80*span))
                if len(path)>2: stem(name,path,mat,samples=1)
        # Sculpt broad overlapping waves. Each lock has a convex section,
        # a deep valley at its neighbour and a profile that changes from root
        # to tip. Both ends of the paired bust carry the same carved hairstyle.
        for flank in (-1,1):
            def hairpoint(u,t):
                x=.0003+.204*u
                top=1.051+.016*sin(pi*u)+.002*u
                lower=.854+.148*u**.55+.035*u+.014*sin(3*pi*u)
                lower+=(top-lower)*u**6
                z=lower+(top-lower)*t
                ridge=sin(pi*max(.001,min(.999,u)))**.6
                depth=surface(x,z,flank)+.003+.013*ridge
                # Sweep the root into the diadem, without protruding through
                # its gilt rim at the outer temple or leaving a step at the tip.
                if z>1.016:
                    limit=.139*max(.001,1-(x/.222)**2)**.5+.004
                    depth=min(depth,limit+max(0,1.052-z)*1.1)
                return (side*x,flank*depth,z)
            rows=[[hairpoint(j/48,i/24) for i in range(25)] for j in range(49)]
            verts=[v for row in rows for v in row]
            faces=[(j*25+i,j*25+i+1,(j+1)*25+i+1,(j+1)*25+i) for j in range(48) for i in range(24)]
            cap=mesh('Temple and nape under the waved hair',verts,faces,p['hair2'])
            thick=cap.modifiers.new('Bisque undercurl','SOLIDIFY');thick.thickness=.003
            for k in range(6):
                rings=[]
                f=(k+.5)/6
                reach=.76+.20*(1-f)+.030*sin(k*2.7)
                for j in range(49):
                    u=j/48; location=reach*u
                    t=f+.100*sin(2.4*pi*u+.66*k)*sin(pi*u)
                    x,y,z=hairpoint(location,t)
                    _,_,z0=hairpoint(location,0)
                    _,_,z1=hairpoint(location,1)
                    taper=.2+.8*sin(pi*u)**.52
                    width=.113*(z1-z0)*taper
                    depth=(.004+.011*sin(pi*(.1+.77*u)))*taper*(.78+.22*cos(6*u+.9*k))
                    rings.append([(x,y+flank*(depth*(.70+cos(i*2*pi/18))),
                                   z+width*sin(i*2*pi/18)) for i in range(18)])
                skin('Janus sweeping lock',rings,p['hair2'])
                # A shallow fine rib follows the wide crest, not the valley.
                for relief in (-.34,.28):
                    path=[]
                    index=4 if relief>0 else 16
                    for j,ring in enumerate(rings):
                        xx,yy,zz=ring[index]
                        path.append((xx,yy+flank*.0006,zz,.0003+.0015*sin(pi*j/48)**.72))
                    stem('Fine incision in broad waved lock',path,p['hair2'],samples=1)

        from mathutils import Matrix
        # The two reverse profiles meet at the central nape. Just ten
        # degrees exposes each upper lid and rounds the cheek in the master view.
        angle=-side*10*pi/180
        pivot=Matrix.Translation(Vector((side*.038,0,0)))
        yaw=pivot @ Matrix.Rotation(angle,4,'Z') @ pivot.inverted()
        for part in set(bpy.context.scene.objects)-old_parts:
            part.data.transform(yaw)
