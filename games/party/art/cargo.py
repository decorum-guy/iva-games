"""Night Line freight miniatures. Render from an empty Blender 4.3 scene.

blender -b --factory-startup --python-exit-code 1 --python games/party/art/cargo.py -- .qa/cargo
The script writes editable scenes and transparent 640px proofs outside Git.
"""
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector, Matrix
from math import cos, sin, pi, radians

args = sys.argv[sys.argv.index('--') + 1:]
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.render.resolution_x = scene.render.resolution_y = 640
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.film_transparent = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = .14
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value = (.31, .40, .52, 1)
bg.inputs[1].default_value = .43
bpy.context.preferences.filepaths.save_version = 0


def rgb(code):
    return tuple((int(code[i:i+2], 16)/255) ** 2.2 for i in [0, 2, 4]) + (1,)


def enamel(name, color, metal=0, rough=.35, glow=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgb(color)
    mat.use_nodes = True
    plugs = mat.node_tree.nodes.get('Principled BSDF').inputs
    plugs['Base Color'].default_value = mat.diffuse_color
    plugs['Metallic'].default_value = metal
    plugs['Roughness'].default_value = rough
    plugs['Coat Weight'].default_value = .18
    plugs['Coat Roughness'].default_value = .23
    if glow:
        plugs['Emission Color'].default_value = mat.diffuse_color
        plugs['Emission Strength'].default_value = glow
    return mat


gold = enamel('Chased brass', 'FFB336', .68, .23)
light = enamel('Gold leaf', 'FFD25B', .45, .26)
white = enamel('Bone china', 'FFF6D6', .05, .23)
jade = enamel('Mountain jade', '00A875', .06, .23)
dark = enamel('Glaze in shadow', '004444', .11, .26)
mint = enamel('Young tea', '89EC39', .01)
green = enamel('Tea leaf', '0AB145')
tea = enamel('Amber infusion', 'A54307', .10, .24)
foam = enamel('Steam', 'F9FFF0', .02, .38, .56)


def finish(o, mat, radius=0, smooth=False):
    o.name = mat.name
    o.data.materials.append(mat)
    if radius:
        bevel = o.modifiers.new('Rolled edge', 'BEVEL')
        bevel.segments = 5
        bevel.width = radius
        bevel.harden_normals = True
        o.modifiers.new('Face normals', 'WEIGHTED_NORMAL')
    if smooth:
        for f in o.data.polygons:
            f.use_smooth = True
    return o


def form(mat, vertices, faces, radius=0, smooth=False):
    mesh = bpy.data.meshes.new(mat.name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    shape = bpy.data.objects.new(mat.name, mesh)
    scene.collection.objects.link(shape)
    return finish(shape, mat, radius, smooth)


def vessel(mat, profile, n=96):
    vs = [(r*cos(j*2*pi/n), r*sin(j*2*pi/n), z) for r, z in profile for j in range(n)]
    faces = [(q+j, q+(j+1)%n, q+n+(j+1)%n, q+n+j)
             for q in range(0, len(vs)-n, n) for j in range(n)]
    faces.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    return form(mat, vs, faces, smooth=True)


def rim(mat, r, z, width):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=width, major_segments=96,
                                     minor_segments=14, location=(0, 0, z))
    return finish(bpy.context.object, mat, smooth=True)


def line(mat, points, width, taper=None):
    data = bpy.data.curves.new(mat.name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = width
    data.bevel_resolution = 5
    data.resolution_u = 18
    data.use_fill_caps = True
    path = data.splines.new('BEZIER')
    path.bezier_points.add(len(points)-1)
    for i, p in enumerate(path.bezier_points):
        p.co = points[i]
        p.handle_left_type = p.handle_right_type = 'AUTO'
        if taper:
            p.radius = taper[i]
    obj = bpy.data.objects.new(mat.name, data)
    scene.collection.objects.link(obj)
    data.materials.append(mat)
    return obj


def leaf(start, tip, wide, front, back, vein):
    a, b = Vector(start), Vector(tip)
    perp = Vector((0, -1, .36)).cross(b-a).normalized()
    vs, mid = [], []
    for j in range(17):
        t = j/16
        bulge = sin(t*pi)
        q = a.lerp(b, t) + Vector((0, -.05, .075))*bulge
        mid.append(q)
        for k in (-1, 0, 1):
            vs.append(q + perp * (wide*bulge**.8*k) + Vector((0,.079,0))*abs(k)*bulge)
    faces = [(i,i+1,i+4,i+3) for i in range(48) if i%3!=2]
    blade = form(front, vs, faces, smooth=True)
    blade.data.materials.append(back)
    for j, p in enumerate(blade.data.polygons):
        p.material_index = j%2
    solid = blade.modifiers.new('Blade','SOLIDIFY')
    solid.thickness = .008
    line(vein,mid[::4],.013,[.2,.9,1,.6,.1])


def teacup():
    vessel(jade,[(.05,0),(.5,0),(.76,.032),(1.05,.087),(1.16,.155),
                 (1.19,.202),(1.147,.227),(.87,.158),(.46,.129),(.05,.13)])
    rim(light,1.165,.201,.032)
    rim(gold,.866,.156,.016)
    vessel(dark,[(.01,.13),(.43,.13),(.47,.165),(.44,.237),(.01,.238)])
    rim(gold,.448,.188,.043)
    shape = vessel(jade,[(.07,.21),(.39,.21),(.495,.24),(.586,.283),(.692,.373),
                         (.804,.538),(.895,.78),(.923,.957),(.92,1.042),(.90,1.064),
                         (.846,1.046),(.823,.89),(.73,.65),(.64,.5),(.1,.4)])
    shape.data.materials.append(white)
    for face in shape.data.polygons:
        if face.index >= 9*96:
            face.material_index = 1
    rim(gold,.888,1.057,.042)
    rim(light,.914,.925,.015)
    rim(gold,.584,.284,.017)
    vessel(tea,[(.68,.74),(.825,.962),(.82,.975),(.79,.963),(.02,.963)])
    line(light,[(-.61,.424,.974),(-.346,.627,.973),(.165,.686,.976)],.016,[.15,1,.1])
    line(gold,[(.852,0,.849),(1.16,0,1.006),(1.332,0,.904),
               (1.318,0,.655),(1.126,0,.479),(.731,0,.382)],.091,[1.34,.9,.95,1,.88,1.15])
    for sign in (-1,1):
        leaf((0,-.839,.52),(.36*sign,-.838,.843),.093,light,gold,white)
    line(light,[(0,-.79,.477),(0,-.857,.67),(0,-.92,.826)],.023,[.55,1,.1])
    leaf((-.49,-.41,.148),(-1.28,-.38,.67),.185,green,mint,mint)
    leaf((-.49,-.47,.138),(-1.244,-.93,.268),.188,mint,green,light)
    for x, height in [(-.28,.89),(.13,1.13),(.465,.76)]:
        line(foam,[(x+.09*sin(t*pi*2),0,1.04+t*height) for t in (0,.25,.5,.75,1)],
             .06,[0,.64,1,.51,0])
    return (0,-1,.49), .933, 3.04

def block(mat, spot, size, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1,location=spot)
    o=bpy.context.object
    o.data.transform(Matrix.Diagonal((*size,1)))
    return finish(o,mat,bevel)


def panel(mat,poly,y,thick,radius=.012,center=False):
    n=len(poly)
    vs=[(x,y-h,z) for h in (0,thick) for x,z in poly]
    faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces += [(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)]
    return form(mat, vs, faces, radius)


def seal(mat,center,rad,y,thick,n=64,ripple=0,radius=.012):
    poly=[]
    for j in range(n):
        a=j*2*pi/n
        r=rad*(1+ripple*(sin(7*a)+cos(11*a)))
        poly.append((center[0]+r*cos(a),center[1]+r*sin(a)))
    return panel(mat,poly,y,thick,radius)


def star(mat,center,rad,y,thick,n=5,inner=.48):
    points=[]
    for k in range(2*n):
        a=pi/2+k*pi/n
        r=rad if k%2==0 else rad*inner
        points.append((center[0]+r*cos(a),center[1]+r*sin(a)))
    return panel(mat,points,y,thick,.009)


def mailbag():
    ivory=enamel('Stationery','FFE9AC',rough=.58)
    honey=enamel('Edge of paper','DB8D35',rough=.51)
    buff=enamel('Unbleached vellum','F6BD70',rough=.61)
    crimp=enamel('Fold shadow','A5541C',rough=.53)
    wax=enamel('Postmaster wax','DA1326',rough=.28)
    ruby=enamel('Rosin','960F1C',rough=.34)
    scarlet=enamel('Vermilion','F62920',rough=.35)
    blue=enamel('Airmail blue','1959A7',rough=.43)
    # Back letter, tilted separately from the top envelope.
    back=block(honey,(.02,.16,.03),(2.28,.22,1.58),.084)
    back.rotation_euler.y=.31
    page=block(white,(.02,.116,.037),(2.253,.175,1.536),.082)
    page.rotation_euler.y=.31
    block(honey,(0,0,0),(2.41,.196,1.707),.075)
    block(buff,(0,-.074,.015),(2.388,.165,1.646),.066)
    panel(crimp,[(-1.155,-.762),(1.155,-.762),(0,.14)],-.146,.049)
    panel(ivory,[(-1.153,-.778),(1.153,-.778),(0,.103)],-.173,.046)
    panel(crimp,[(-1.17,.77),(-.088,-.229),(.09,-.229),(1.17,.77)],-.202,.04)
    panel(white,[(-1.179,.789),(-.093,-.159),(.084,-.159),(1.179,.789)],-.221,.053)
    line(light,[(-1.064,-.288,.768),(0,-.288,-.093),(1.064,-.288,.768)],.012)
    for k in range(-4,5):
        cx=.242*k
        for sign in (-1,1):
            z=.711*sign
            y=-.277 if sign==1 else -.221
            panel(scarlet if k%2==0 else blue,[(cx-.11,z-.056),(cx+.026,z-.056),
                  (cx+.113,z+.056),(cx-.023,z+.056)],y,.012,.003)
    center=(0,-.146)
    seal(ruby,center,.382,-.245,.108,112,.039,.026)
    seal(scarlet,center,.37,-.313,.094,112,.029,.026)
    seal(ruby,center,.28,-.38,.05,72,0,.022)
    seal(wax,center,.245,-.396,.061,72,0,.023)
    star(light,center,.188,-.454,.028)
    for o in list(scene.objects):
        o.matrix_world = Matrix.Rotation(-.155,4,'Y') @ o.matrix_world
    return (.20,-1,.29), 0, 2.85


def steel():
    silver=enamel('Blue steel','7AB0DA',.68,.24)
    crown=enamel('Polished edge','DBF7FF',.57,.23)
    shade=enamel('Hardened face','3865A4',.51,.30)
    milled=enamel('Mill mark','143462',.55,.28)
    sheen=enamel('Reflected skylight','B5EBFF',.42,.19)
    flare=enamel('Star light','F5FDFF',.04,.18,2)
    for x,z in [(-.535,0),(.535,0),(0,.692)]:
        corners=[(-.519,0),(.519,0),(.36,.685),(-.36,.685)]
        vs=[(x+a,y,z+b) for y in (-1.064,1.064) for a,b in corners]
        faces=[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]
        bar=form(silver,vs,faces,.059)
        for mat in [shade,crown,milled,sheen]:
            bar.data.materials.append(mat)
        for f,group in zip(bar.data.polygons,[0,1,3,1,2,1]):
            f.material_index=group
        bar.modifiers[0].material=4
        for dx in (-.072,.072):
            panel(milled,[(x+dx-.09,z+.208),(x+dx-.009,z+.208),
                          (x+dx+.09,z+.459),(x+dx+.009,z+.459)],-1.063,.01,.004)
        line(sheen,[(x+.377,-1.013,z+.62),(x+.377,.985,z+.62)],.013)
    # A small pin of reflected light on one upper edge.
    star(flare,(.377,1.338),.244,-.75,.026,4,.265)
    return (.669,-1,.56), .696, 3.12


def look(o,at):
    o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()


def softbox(name,at,color,watts,width,height):
    bpy.ops.object.light_add(type='AREA',location=at)
    o=bpy.context.object
    o.name=name
    o.data.shape='RECTANGLE'
    o.data.size=width
    o.data.size_y=height
    o.data.color=rgb(color)[:3]
    o.data.energy=watts
    look(o,(0,0,.68))


def render(name,construct):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    eye, height, size = construct()
    focus=(.08 if name == "tea" else 0,0,height)
    bpy.ops.object.camera_add(location=Vector(focus)+Vector(eye).normalized()*9)
    cam=scene.camera=bpy.context.object
    cam.data.type='ORTHO'
    cam.data.ortho_scale=size
    look(cam,focus)
    softbox('Window',(-3.1,-4.65,5.5),'FFF1D8',535,4,3.8)
    softbox('Fill',(4.3,-1.92,2.7),'C7E4FF',312,2,3)
    softbox('Edge',(.6,2.4,4.35),'FFF7E5',615,3,2)
    softbox('Glint',(-3.5,1.2,1.7),'90CFFF',160,1.2,4.3)
    bpy.ops.object.select_all(action='DESELECT')
    scene.render.filepath=str(out/(name+'.png'))
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')))
    bpy.ops.render.render(write_still=True)


for asset,model in [('tea',teacup),('mail',mailbag),('steel',steel)]:
    if len(args)==1 or asset in args[1:]:
        render(asset,model)
