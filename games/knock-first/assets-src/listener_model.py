"""Editable original Listener shell: continuous bound limbs and layered folios.
Uses the existing named rig and metric contracts; no third-party character mesh.
"""
import math
import bpy
from mathutils import Vector

def build_listener_shell(api):
    V,finish,ellipsoid,tube,ring,box=(api[k] for k in ('V','finish','ellipsoid','tube','ring','box'))
    mats,TEX=api['MATS'],api['TEX']
    for key,base,rough,metal in [('folio',(.40,.38,.30,1),.87,0),('binding',(.15,.19,.17,1),.92,0),('metal',(.16,.18,.15,1),.65,.68),('cavity',(.012,.018,.016,1),.98,0)]:
        mat=bpy.data.materials.new('Listener_'+key);mat.use_nodes=True;tree=mat.node_tree;p=tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=base;p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
        if key in ('folio','binding'):
            for suffix,slot in [('color.jpg','Base Color'),('roughness.png','Roughness')]:
                t=tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(TEX/('listener-'+key+'-'+suffix)),check_existing=True)
                if slot!='Base Color':t.image.colorspace_settings.name='Non-Color'
                tree.links.new(t.outputs['Color'],p.inputs[slot])
            t=tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(TEX/('listener-'+key+'-normal.png')),check_existing=True);t.image.colorspace_settings.name='Non-Color'
            n=tree.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.42;tree.links.new(t.outputs['Color'],n.inputs['Color']);tree.links.new(n.outputs['Normal'],p.inputs['Normal'])
        mats['listener_'+key]=mat
    bones={'root':((0,0,0),(0,.2,0),None),'pelvis':((0,1.04,.08),(0,1.22,.06),'root'),'spine':((0,1.22,.06),(-.04,1.62,-.03),'pelvis'),'chest':((-.04,1.62,-.03),(-.10,1.91,-.16),'spine'),'neck':((-.10,1.91,-.16),(-.17,2.09,-.25),'chest'),'head':((-.17,2.09,-.25),(-.20,2.31,-.29),'neck')}
    def mesh(name,points,faces,uvs,material,bone=None,weights=None):
        data=bpy.data.meshes.new(name);data.from_pydata([V(p) for p in points],[],faces);data.update();obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
        uv=data.uv_layers.new(name='UVMap')
        for poly in data.polygons:
            for li in poly.loop_indices:uv.data[li].uv=uvs[data.loops[li].vertex_index]
        finish(obj,bone=bone,smooth=True,material='listener_'+material)
        if weights:
            groups={name:obj.vertex_groups.new(name=name) for name in set(k for w in weights for k in w)}
            for i,w in enumerate(weights):
                for name,value in w.items():
                    if value>.001:groups[name].add([i],value,'REPLACE')
        return obj
    def torso_weights(y):
        if y<1.18:return {'pelvis':1}
        if y<1.62:
            t=(y-1.18)/.44;return {'pelvis':1-t,'spine':t}
        t=min(1,(y-1.62)/.24);return {'spine':1-t,'chest':t}
    profile=[(.67,.015,.08,.255,.18),(1.00,0,.08,.235,.18),(1.22,-.025,.045,.205,.16),(1.58,-.065,-.04,.26,.19),(1.82,-.10,-.12,.325,.21),(1.96,-.115,-.17,.15,.13)]
    def contour(y,a,offset=0):
        k=next((i for i in range(len(profile)-1) if y<=profile[i+1][0]),len(profile)-2);lo,hi=profile[k:k+2];t=max(0,min(1,(y-lo[0])/(hi[0]-lo[0])))
        t=t*t*(3-2*t)
        _,cx,cz,rx,rz=[lo[j]*(1-t)+hi[j]*t for j in range(5)]
        # Broad tension folds converge on the three binding levels. The
        # asymmetry is geometry, not contrast painted into a smooth cylinder.
        pinch=sum(math.exp(-((y-height)/.055)**2) for height in (1.17,1.57,1.84))
        wrinkle=(.010*math.sin(a*7+y*3)+.006*math.sin(a*12-y*5))*(1-.65*min(1,pinch))
        wrinkle-=.012*pinch
        return (cx+math.cos(a)*(rx*(1-.08*math.cos(a))+offset+wrinkle),y,cz+math.sin(a)*(rz+offset+wrinkle))
    # Continuous backing has no large rigid pleat triangles; folios lie on it.
    pts=[];uv=[];faces=[];weights=[];rows=38;sides=64
    for row in range(rows+1):
        y=.67+row/rows*1.29
        for i in range(sides+1):
            a=math.tau*i/sides;pts.append(contour(y,a));uv.append((i/sides,row/rows));weights.append(torso_weights(y))
    for row in range(rows):
        for i in range(sides):
            a=row*(sides+1)+i;b=a+sides+1;faces.append((a,a+1,b+1,b))
    mesh('Continuous_archive_mantle',pts,faces,uv,'binding',weights=weights)
    # Curled overlapping leaves: real thickness, uneven hems, readable fibre.
    for sheet in range(9):
        center=math.tau*sheet/9;bottom=.70+.12*math.cos(center)+.025*(sheet%3);top=1.88+.035*math.sin(sheet*2);width=.83
        pts=[];uv=[];faces=[];weights=[];rows=26;cols=8
        for row in range(rows+1):
            t=row/rows;y=bottom+(top-bottom)*t
            for col in range(cols+1):
                u=col/cols;a=center+(u-.5)*width+.055*math.sin(t*math.pi+sheet)
                # Each folio is folded along a different off-centre crease; curled
                # corners and compressed bands break the mannequin apron plane.
                crease=.28+.15*math.sin(sheet*2.1+t*2)
                fold=.020*math.exp(-((u-crease)/.13)**2)*math.sin(math.pi*t)
                edge=.021*(u**7)*(1+.5*math.sin(t*15+sheet))
                curl=.013+edge+fold+.026*(1-t)**3*math.sin(u*math.pi)
                curl+=.007*math.sin(t*21+u*4+sheet)*math.sin(math.pi*u)**2
                q=list(contour(y,a,curl));q[1]+=.012*math.sin(u*8+sheet)*(1-t)**7
                pts.append(q);uv.append((u,t*4));weights.append(torso_weights(y))
        for row in range(rows):
            for col in range(cols):
                a=row*(cols+1)+col;b=a+cols+1;faces.append((a,a+1,b+1,b))
        obj=mesh('Curled_folio_%02d'%sheet,pts,faces,uv,'folio',weights=weights)
        bpy.context.view_layer.objects.active=obj;mod=obj.modifiers.new('Paper_edge_thickness','SOLIDIFY');mod.thickness=.0035+.001*(sheet%3);mod.offset=0;bpy.ops.object.modifier_apply(modifier=mod.name)
    # Binding cords follow the actual chest/waist, with a restrained fastener.
    for y in (1.17,1.57,1.84):
        points=[contour(y,math.tau*i/64,.035) for i in range(64)]
        cord=tube('Mantle_binding',points,.007,closed=True,material='listener_binding')
        # Same skin blend as its folio row: rigid spine-only cords used to
        # disappear inside the bending mantle during the contact pose.
        for bone,weight in torso_weights(y).items():
            group=cord.vertex_groups.new(name=bone)
            group.add(list(range(len(cord.data.vertices))),weight,'REPLACE')
    box('Patinated_archive_clasp',(-.13,1.58,-.265),(.075,.055,.016),bone='spine',bevel=.006,material='listener_metal')
    # Folded cowl is smoothly continuous, hollow-looking and without eye lights.
    rings=[(1.96,-.12,-.20,.105,.09),(2.06,-.16,-.25,.15,.12),(2.19,-.19,-.28,.17,.14),(2.31,-.20,-.28,.13,.11),(2.38,-.19,-.26,.025,.025)]
    pts=[];uv=[];faces=[];sides=48
    for row in range(25):
        y=1.96+row/24*.42;k=next((i for i in range(len(rings)-1) if y<=rings[i+1][0]),len(rings)-2);a,b=rings[k:k+2];t=(y-a[0])/(b[0]-a[0]);_,cx,cz,rx,rz=[a[j]*(1-t)+b[j]*t for j in range(5)]
        for i in range(sides+1):
            angle=math.tau*i/sides;fold=.004*math.sin(angle*9+y*12);pts.append((cx+math.cos(angle)*(rx+fold),y,cz+math.sin(angle)*(rz+fold)));uv.append((i/sides,row/24))
    for row in range(24):
        for i in range(sides):
            a=row*(sides+1)+i;b=a+sides+1;ids=(a,a+1,b+1,b)
            center=[sum(pts[k][j] for k in ids)/4 for j in range(3)]
            opening=((center[0]+.18)/.12)**2+((center[1]-2.18)/.12)**2
            if not (center[2]<-.32 and opening<1):faces.append(ids)
    mesh('Folded_cowl',pts,faces,uv,'folio','head')
    rim=[]
    for i in range(64):
        angle=math.tau*i/64;y=2.18+.12*math.sin(angle);x=-.18+.12*math.cos(angle)
        k=next((j for j in range(len(rings)-1) if y<=rings[j+1][0]),len(rings)-2);a,b=rings[k:k+2];t=(y-a[0])/(b[0]-a[0]);_,cx,cz,rx,rz=[a[j]*(1-t)+b[j]*t for j in range(5)]
        rim.append((x,y,cz-rz*math.sqrt(max(0,1-((x-cx)/rx)**2))-.004))
    tube('Rolled_cowl_opening',rim,.006,bone='head',closed=True,material='listener_folio')
    ellipsoid('Auditory_face_recess',(-.18,2.175,-.30),(.225,.235,.08),bone='head',seg=32,rings=20,material='listener_cavity')
    for i in range(5):
        x=-.265+i*.039
        tube('Face_binding_lamella',[(x,2.07,-.422),(x-.009,2.17,-.444),(x+.006,2.28,-.405)],.0055,bone='head',material='listener_metal')
    # Open trumpet wall and inner throat, not a capped cone with a black disk.
    axis=Vector((-.94,.34,0));origin=Vector((-.30,2.19,-.28));up=Vector((0,0,1));right=axis.cross(up).normalized();pts=[];uv=[];faces=[];rows=20;sides=48
    for inner in range(2):
        for row in range(rows+1):
            t=row/rows;center=origin+axis*(t*.27);radius=.047+.135*t*t-(.007 if inner else 0)
            for i in range(sides+1):
                angle=math.tau*i/sides;point=center+radius*(math.cos(angle)*up+math.sin(angle)*right);pts.append(tuple(point));uv.append((i/sides,t))
    count=(rows+1)*(sides+1)
    for inner in range(2):
        for row in range(rows):
            for i in range(sides):
                a=inner*count+row*(sides+1)+i;b=a+sides+1;face=(a,a+1,b+1,b);faces.append(tuple(reversed(face)) if inner else face)
    for i in range(sides):
        a=rows*(sides+1)+i;faces.append((a,a+count,a+count+1,a+1))
    mesh('Hollow_hearing_bell',pts,faces,uv,'folio','head')
    end=origin+axis*.005;ellipsoid('Deep_hearing_throat',tuple(end),(.05,.072,.072),bone='head',material='listener_cavity')
    def limb(name,path,radii,upper,lower,material='binding'):
        pts=[];uv=[];faces=[];weights=[];sides=24
        for k,p in enumerate(path):
            before=Vector(path[max(0,k-1)]);after=Vector(path[min(len(path)-1,k+1)]);tangent=(after-before).normalized();u=tangent.cross(Vector((0,0,1))).normalized();v=tangent.cross(u).normalized()
            blend=max(0,min(1,(k/(len(path)-1)-.40)/.20))
            for i in range(sides+1):
                a=math.tau*i/sides;r=radii[k]*(1+.09*math.sin(a*3+k*.22)+.055*math.sin(a*7-k*.65));point=Vector(p)+u*math.cos(a)*r+v*math.sin(a)*r*.86
                pts.append(tuple(point));uv.append((i/sides,k/(len(path)-1)));weights.append({upper:1} if upper==lower else {upper:1-blend,lower:blend})
        for k in range(len(path)-1):
            for i in range(sides):
                a=k*(sides+1)+i;b=a+sides+1;faces.append((a,a+1,b+1,b))
        return mesh(name,pts,faces,uv,material,weights=weights)
    for side,prefix in [(-1,'left'),(1,'right')]:
        shoulder=(side*.27-.09,1.90+(side<0)*.09,-.10);elbow=(side*.40-.09,1.39+(side>0)*.08,-.11);wrist=(side*.43-.09,.68+(side>0)*.33,-.17)
        bones[prefix+'_upper_arm']=(shoulder,elbow,'chest');bones[prefix+'_forearm']=(elbow,wrist,prefix+'_upper_arm');bones[prefix+'_hand']=(wrist,(wrist[0],wrist[1]-.17,wrist[2]-.03),prefix+'_forearm')
        path=[];radii=[]
        for k in range(33):
            t=k/32;a,b=(shoulder,elbow) if t<=.5 else (elbow,wrist);f=t*2 if t<=.5 else (t-.5)*2
            point=[a[j]*(1-f)+b[j]*f for j in range(3)]
            point[2]-=.034*math.sin(f*math.pi)*(1 if side<0 else -.5)
            point[0]+=side*.018*math.sin(f*math.pi)
            path.append(tuple(point))
            # Folded binding thickens at the elbow, tapers at the wrist and
            # compresses on the inside bend instead of an even tubular section.
            elbow_fold=.012*math.exp(-((t-.52)/.13)**2)*math.sin(t*75)
            radii.append(.078*(1-t)+.027*t+.014*math.sin(t*math.pi*2)**2+elbow_fold)
        limb(prefix+'_continuous_bound_arm',path,radii,prefix+'_upper_arm',prefix+'_forearm')
        for j in range(5):
            k=19+j*3;p=Vector(path[k]);tangent=(Vector(path[min(32,k+1)])-Vector(path[k-1])).normalized()
            u=tangent.cross(Vector((0,0,1))).normalized();v=tangent.cross(u).normalized()
            points=[]
            for i in range(48):
                angle=math.tau*i/48;r=radii[k]*(1+.09*math.sin(angle*3+k*.22)+.055*math.sin(angle*7-k*.65))+.003
                points.append(tuple(p+u*math.cos(angle)*r+v*math.sin(angle)*r*.86))
            tube(prefix+'_paper_binding',points,.003,bone=prefix+'_forearm',closed=True,material='listener_folio')
        ellipsoid(prefix+'_palm',(wrist[0],wrist[1]-.068,wrist[2]-.006),(.11,.18,.064),bone=prefix+'_hand',seg=24,rings=16,material='listener_binding')
        for i,length in enumerate([.19,.245,.22,.165]):
            px=wrist[0]+(i-1.5)*.025;a=(px,wrist[1]-.12,wrist[2]);b=(px+side*.008,wrist[1]-.12-length*.58,wrist[2]-.018);c=(px+side*.014,wrist[1]-.12-length,wrist[2]-.07)
            finger=prefix+'_finger_'+str(i);bones[finger]=(a,c,prefix+'_hand')
            points=[];widths=[]
            for k in range(13):
                t=k/12;start,end=(a,b) if t<.58 else (b,c);f=t/.58 if t<.58 else (t-.58)/.42
                point=[start[j]*(1-f)+end[j]*f for j in range(3)]
                point[0]+=side*.009*math.sin(math.pi*t+i*.4)
                point[2]-=(.012+i*.004)*math.sin(math.pi*t)
                points.append(tuple(point))
                widths.append(.012*(1-.55*t)+.0035*math.exp(-((t-.58)/.09)**2))
            limb(finger+'_creased_wrap',points,widths,finger,finger,'folio')
        tube(prefix+'_opposed_thumb',[(wrist[0]-side*.04,wrist[1]-.04,wrist[2]-.015),(wrist[0]-side*.075,wrist[1]-.11,wrist[2]-.04),(wrist[0]-side*.061,wrist[1]-.16,wrist[2]-.075)],.015,bone=prefix+'_hand',material='listener_binding')
        hip=(side*.12,1.06,.08);knee=(side*.15,.59,.11);ankle=(side*.17,.10,-.015)
        bones[prefix+'_thigh']=(hip,knee,'pelvis');bones[prefix+'_shin']=(knee,ankle,prefix+'_thigh');bones[prefix+'_foot']=(ankle,(side*.17,.07,-.22),prefix+'_shin')
        path=[];radii=[]
        for k in range(17):
            t=k/16;a,b=(hip,knee) if t<=.5 else (knee,ankle);f=t*2 if t<=.5 else (t-.5)*2;path.append(tuple(a[j]*(1-f)+b[j]*f for j in range(3)));radii.append(.087*(1-t)+.038*t+.009*math.sin(t*math.pi))
        limb(prefix+'_continuous_bound_leg',path,radii,prefix+'_thigh',prefix+'_shin')
        # Frayed pale binding winds around the shin and makes its bending form
        # legible below the mantle; it follows the limb, not a floating ring.
        points=[];uvs=[];faces=[];turns=3 if side<0 else 2
        for k in range(73):
            t=k/72;angle=math.tau*(t*turns+.16*side);along=.57+t*.36
            sample=along*16;lo=int(sample);f=sample-lo
            center=Vector(path[lo]).lerp(Vector(path[min(16,lo+1)]),f)
            radius=radii[lo]*(1-f)+radii[min(16,lo+1)]*f
            for edge in [-1,1]:
                point=center+Vector((math.cos(angle)*(radius+.004),edge*.018*(1+.22*math.sin(t*25)),math.sin(angle)*(radius+.004)*.86))
                points.append(tuple(point));uvs.append((t*4,(edge+1)/2))
            if k:faces.append((k*2-2,k*2-1,k*2+1,k*2))
        mesh(prefix+'_spiral_shin_binding',points,faces,uvs,'folio',prefix+'_shin')
        ellipsoid(prefix+'_bound_foot',(side*.17,.075,-.09),(.17,.15,.34),bone=prefix+'_foot',seg=24,rings=12,material='listener_binding')
    return bones
