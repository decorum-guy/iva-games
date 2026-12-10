"""Original tabletop sculptures. Coordinates are in squares, with Z up and the front towards -Y."""
import math
import bpy
from mathutils import Vector

TAU = math.tau
roles = {}


def material(name, color):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    return m


def start_materials():
    roles.clear()
    roles.update(body=material("body", (.63, .51, .33)), metal=material("metal", (.78, .54, .24)),
                 accent=material("accent", (.14, .32, .26)), inset=material("inset", (.09, .065, .05)))


def assign(obj, role, name):
    obj.name = name
    obj.data.materials.append(roles[role])
    return obj


def mesh(name, verts, faces, role, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for polygon in data.polygons:
        polygon.use_smooth = smooth
    return assign(obj, role, name)


def lathe(name, rings, role='body', n=48, xy=(0, 0), ellipse=(1, 1), folds=0, amplitude=0, twist=0, phase=0):
    """A closed turned or pleated shell. A ring is (height, radius)."""
    verts = []
    for z, r in rings:
        for i in range(n):
            angle = TAU * i / n + phase
            radius = r * (1 + amplitude * math.cos(folds * angle + z * twist)) if folds else r
            verts.append((xy[0] + ellipse[0] * radius * math.cos(angle),
                          xy[1] + ellipse[1] * radius * math.sin(angle), z))
    faces = [tuple(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            a = j*n+i
            b = j*n+(i+1)%n
            faces.append((a, b, b+n, a+n))
    faces.append(tuple(range(len(verts)-n, len(verts))))
    obj = mesh(name, verts, faces, role, n >= 20)
    obj.data.polygons[0].use_smooth = obj.data.polygons[-1].use_smooth = False
    return obj


def sphere(name, pos, scale, role='body'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=pos)
    obj = bpy.context.object
    obj.scale = scale
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return assign(obj, role, name)


def cube(name, pos, dims, role='body', bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    for vertex in obj.data.vertices:
        for axis in range(3):
            vertex.co[axis] *= dims[axis]
    if bevel:
        mod = obj.modifiers.new('Rounded edges', 'BEVEL')
        mod.width, mod.segments = bevel, 3
        mod = obj.modifiers.new('Machined normals', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
    return assign(obj, role, name)


def rod(name, points, radius, role='metal', curved=False, closed=False):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 6
    spline = data.splines.new('BEZIER' if curved else 'POLY')
    nodes = spline.bezier_points if curved else spline.points
    nodes.add(len(points)-1)
    for node, p in zip(nodes, points):
        if curved:
            node.co = p
            node.handle_left_type = node.handle_right_type = 'AUTO'
        else:
            node.co = (*p, 1)
    spline.use_cyclic_u = closed
    data.bevel_depth, data.bevel_resolution, data.use_fill_caps = radius, 2, True
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return assign(obj, role, name)


def ellipse(cx, cz, width, height, count=32, phase=0):
    return [(cx+width*math.cos(TAU*i/count+phase), cz+height*math.sin(TAU*i/count+phase)) for i in range(count)]


def plate(name, outer, depth=.11, holes=(), role='body', pos=(0, 0, 0), bevel=.012, relief=None):
    """Bevelled silhouette with through-holes, laid out on the vertical XZ plane."""
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '2D'
    data.fill_mode = 'BOTH'
    data.resolution_u = 1
    data.extrude = depth/2
    data.bevel_depth, data.bevel_resolution = bevel, 2
    for index, path in enumerate([outer, *holes]):
        pts = list(path)
        area = sum(x*pts[(i+1)%len(pts)][1] - z*pts[(i+1)%len(pts)][0] for i,(x,z) in enumerate(pts))
        if (area > 0) != (index == 0):
            pts.reverse()
        spline = data.splines.new('POLY')
        spline.points.add(len(pts)-1)
        for node, (x,z) in zip(spline.points, pts):
            node.co = (x,z,0,1)
        spline.use_cyclic_u = True
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    assign(obj, role, name)
    obj.location, obj.rotation_euler.x = pos, math.pi/2
    if relief:
        baked = bake(obj)
        for vertex in baked.data.vertices:
            x,z = vertex.co.x,vertex.co.y
            vertex.co.z += relief(x,z)
        baked.data.update()
        return baked
    return obj


def bake(obj):
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(graph)
    result = bpy.data.meshes.new_from_object(evaluated, depsgraph=graph)
    baked = bpy.data.objects.new(obj.name+'-mesh', result)
    bpy.context.collection.objects.link(baked)
    baked.matrix_world = obj.matrix_world.copy()
    bpy.data.objects.remove(obj, do_unlink=True)
    return baked


def finish(kind):
    parts = list(bpy.context.collection.objects)
    parts = [obj for obj in parts if obj.type in {'MESH','CURVE'} and not obj.get('finished')]
    bpy.context.view_layer.update()
    baked = [bake(obj) for obj in parts]
    # Keep glTF nodes centred on their chess squares, independently of part origins.
    root = mesh(kind, [], [], 'body')
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [*baked, root]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.object.join()
    root.name, root['finished'] = kind, True
    return root
