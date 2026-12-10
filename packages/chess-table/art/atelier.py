"""Small modelling tools used by the paired seals workshop (Blender 4.3+)."""
import math

import bpy
from mathutils import Vector

TAU = math.tau
C, S = math.cos, math.sin


def clay(name, hex_colour, roughness, metallic=0, coat=.22):
    rgb = [int(hex_colour[i:i+2], 16)/255 for i in (0, 2, 4)]
    linear = [(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4) for v in rgb]
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*linear, 1)
    material.use_nodes = True
    surface = material.node_tree.nodes.get('Principled BSDF')
    for setting, value in (('Base Color', (*linear, 1)), ('Roughness', roughness),
                           ('Metallic', metallic), ('Coat Weight', coat), ('Coat Roughness', .20)):
        surface.inputs[setting].default_value = value
    return material


def smooth_points(points, count=3):
    """Catmull-Rom interpolation; preserve hand-drawn end and corner stations."""
    samples = []
    for i, current in enumerate(points[:-1]):
        p0, p1, p2, p3 = (Vector(points[j]) for j in (max(0,i-1), i, i+1, min(len(points)-1,i+2)))
        for j in range(count):
            t = j/count
            samples.append((2*p1 + (-p0+p2)*t + (2*p0-5*p1+4*p2-p3)*t*t + (-p0+3*p1-3*p2+p3)*t**3)*.5)
    return samples + [Vector(points[-1])]


def mesh(name, verts, faces, mat, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for p in data.polygons:
        p.use_smooth = smooth
    return obj


def skin(name, rings, mat, smooth=True):
    n = len(rings[0])
    faces = [tuple(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            a = j*n+i
            b = j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    return mesh(name, [v for ring in rings for v in ring], faces, mat, smooth)


def lathe(name, profile, mat, n=52, yscale=1, center=(0,0)):
    rings = [[(center[0]+max(.0003,r)*C(i*TAU/n), center[1]+max(.0003,r)*S(i*TAU/n)*yscale,z)
              for i in range(n)] for z,r in profile]
    return skin(name,rings,mat)


def ball(name, center, radii, mat, n=28, bands=14, tilt=0):
    rings=[]
    for j in range(bands+1):
        a = -.5*math.pi+math.pi*(j+.005)/(bands+.01)
        ring=[]
        for i in range(n):
            u,v,w = C(a)*C(i*TAU/n)*radii[0], C(a)*S(i*TAU/n)*radii[1], S(a)*radii[2]
            ring.append((center[0]+u*C(tilt)-w*S(tilt),center[1]+v,center[2]+u*S(tilt)+w*C(tilt)))
        rings.append(ring)
    return skin(name,rings,mat)


def stem(name, path, mat, radius=.008, samples=4, sides=8):
    """Variable-width lost-wax wire or tapered relief bead."""
    points = [(*q, radius) if len(q)==3 else q for q in path]
    curve=smooth_points(points,samples)
    rings=[]
    for j,p in enumerate(curve):
        tangent=Vector(curve[min(j+1,len(curve)-1)][:3])-Vector(curve[max(0,j-1)][:3])
        tangent.normalize()
        guide=Vector((0,1,0)) if abs(tangent.y)<.85 else Vector((1,0,0))
        side=tangent.cross(guide).normalized()
        normal=tangent.cross(side).normalized()
        v=Vector(p[:3]);r=max(.0004,p[3])
        rings.append([v+r*(C(i*TAU/sides)*side+S(i*TAU/sides)*normal) for i in range(sides)])
    return skin(name,rings,mat)


def section(name,stations, mat, n=36, interp=3):
    """Horizontal oval sections (z, x, y, x-radius, y-radius)."""
    return skin(name,[[(x+max(.0004,rx)*C(i*TAU/n),y+max(.0004,ry)*S(i*TAU/n),z)
                       for i in range(n)] for z,x,y,rx,ry in stations] if interp==1 else
        [[(x+max(.0004,rx)*C(i*TAU/n),y+max(.0004,ry)*S(i*TAU/n),z) for i in range(n)]
         for (z,x,y),(rx,ry) in zip(smooth_points([row[:3] for row in stations],interp),
                                    smooth_points([row[3:] for row in stations],interp))],mat)


def share_army_geometry(path):
    """Reuse identical POSITION/NORMAL/index streams of the two glazed editions.

    This set uses static mesh primitives and PBR materials only. Reusing the
    accessor IDs lets the browser reuse GPU data for differently coloured pieces.
    """
    import json
    import struct
    glb=path.read_bytes()
    json_size=struct.unpack_from('<I',glb,12)[0]
    doc=json.loads(glb[20:20+json_size])
    original=memoryview(glb)[json_size+28:]
    packed=bytearray()
    views=[]; views_by_content={}; remap=[]
    for view in doc['bufferViews']:
        start=view.get('byteOffset',0)
        data=bytes(original[start:start+view['byteLength']])
        desc={k:v for k,v in view.items() if k!='byteOffset'}
        key=(json.dumps(desc,sort_keys=True),data)
        if key not in views_by_content:
            packed.extend(bytes(-len(packed)%4))
            desc['byteOffset']=len(packed)
            packed.extend(data)
            views_by_content[key]=len(views)
            views.append(desc)
        remap.append(views_by_content[key])
    doc['bufferViews']=views
    for image in doc.get('images', []):
        if 'bufferView' in image:
            image['bufferView'] = remap[image['bufferView']]
    accessors=[]; accessors_by_content={}; lookup=[]
    for desc in doc['accessors']:
        desc['bufferView']=remap[desc['bufferView']]
        key=json.dumps(desc,sort_keys=True)
        if key not in accessors_by_content:
            accessors_by_content[key]=len(accessors)
            accessors.append(desc)
        lookup.append(accessors_by_content[key])
    doc['accessors']=accessors
    for model in doc['meshes']:
        for primitive in model['primitives']:
            primitive['indices']=lookup[primitive['indices']]
            primitive['attributes']={k:lookup[v] for k,v in primitive['attributes'].items()}
    packed.extend(bytes(-len(packed)%4))
    doc['buffers'][0]['byteLength']=len(packed)
    meta=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    meta+=b' '*(-len(meta)%4)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(meta)+len(packed))+
                     struct.pack('<I4s',len(meta),b'JSON')+meta+
                     struct.pack('<I4s',len(packed),b'BIN\0')+packed)
