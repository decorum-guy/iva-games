"""Photograph the shipping GLBs for the catalogue and in-game illustrated guide."""
from pathlib import Path
import math
import runpy
import shutil
import sys
import json
import tempfile
import bpy
from mathutils import Vector

root=Path(__file__).resolve().parents[3]
colors={
    'market':(('#ffdea1','#ce9852','#186656','#313736'),('#224b40','#dfb771','#80b697','#162a2b'),'#365448','#456859'),
    'seam':(('#f4d9af','#b28253','#5486a1','#463349'),('#3e385b','#6a4846','#e3ae80','#211e32'),'#beb0a1','#ddc9ae'),
    'impostor':(('#f6dbca','#c99b54','#9e4b54','#432e39'),('#42334a','#deba84','#946379','#201b2a'),'#5a3848','#825361'),
}
atelier_floors = {'two-faced': '#785e6f', 'doubles': '#5f766a', 'borrowed-strike': '#637988'}
roles=['body','metal','accent','inset']
cast=['pawn','knight','bishop','rook','queen','king']
def linear(v):
    c=int(v,16)/255
    return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4
def paint(name,ink,rough=.42,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*[linear(ink[i:i+2]) for i in [1,3,5]],1)
    shader.inputs['Roughness'].default_value=rough;shader.inputs['Metallic'].default_value=metal
    return m
def aim(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def lamp(name,loc,energy,size,color):
    bpy.ops.object.light_add(type='AREA',location=loc);obj=bpy.context.object;obj.name=name
    obj.data.energy=energy;obj.data.shape='DISK';obj.data.size=size;obj.data.color=color;aim(obj,(0,0,.38))
def box(name,loc,dim,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name
    for v in o.data.vertices:
        for i in range(3):v.co[i]*=dim[i]
    o.data.materials.append(mat)
    bevel=o.modifiers.new('cabinetmaker roundover','BEVEL');bevel.width=.033;bevel.segments=3
def showcase(game, mode):
    art = root / 'games' / 'chess' / game / 'art'
    studies = art / 'studies.json'
    if mode == 'cover' and studies.is_file():
        studio = json.loads(studies.read_text()).get('catalogueStudio')
        if studio:
            with tempfile.TemporaryDirectory() as output:
                script = art / studio
                previous = sys.argv
                try:
                    sys.argv = [str(script), '--', '--catalogue', '--output', output]
                    runpy.run_path(str(script), run_name='__main__')
                finally:
                    sys.argv = previous
                shutil.copyfile(Path(output) / 'catalogue.webp', root / 'packages/chess-match/art/portraits' / (game + '.webp'))
            return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cabinet = game in colors
    mesh = art / (f'{game}-set.glb' if cabinet else 'pieces.glb')
    bpy.ops.import_scene.gltf(filepath=str(mesh))
    masters = {obj.name: obj for obj in bpy.context.scene.objects}
    for obj in masters.values():
        obj.hide_render = True

    if cabinet:
        surface_names = roles
        palette = colors[game]
        dyes = [[paint(side + role, ink, .78 if role == 'accent' and game != 'market' else .40,
                       (.55 if game != 'seam' else .07) if role == 'metal' else .05)
                 for role, ink in zip(roles, kit)]
                for side, kit in zip(['ivory', 'night'], palette[:2])]
        calibrated = Path(__file__).resolve().parent / 'palettes' / (game + '.json')
        if calibrated.is_file():
            sys.path.insert(0,str(calibrated.parent.parent))
            from cabinet_workshop import finish_material
            finishes=json.loads(calibrated.read_text())
            surface_names = list(finishes['white'])
            dyes = []
            for side in ('white','black'):
                materials = []
                for role in surface_names:
                    material = bpy.data.materials.new(side + ' ' + role)
                    finish_material(material,role,finishes[side],finishes)
                    materials.append(material)
                dyes.append(materials)
        floor, face = palette[2:]
        if game == 'seam' and mode == 'cover':
            # The ivory needle and shuttle need a half-tone behind their silhouette.
            floor, face = '#918391', '#94828a'
    elif game in atelier_floors:
        floor = face = atelier_floors[game]
    else:
        floor = face = json.loads((art / 'studies.json').read_text())['backdrop']

    is_cover = mode == 'cover'
    stage = paint('display table', floor, .72 if is_cover else .64)
    highlight = paint('display face', face, .62 if is_cover else .53)
    # The lower three are the smallest ranks. Stagger the tall back row so both
    # their bases and the shorter pieces' silhouettes remain visible on a phone.
    layout = [('pawn', -.96, -.68), ('knight', .04, -.68),
              ('rook', 1.04, -.68), ('bishop', -1.32, .62),
              ('queen', -.32, .62), ('king', .68, .62)] if is_cover else [
                  (rank, (i - 2.5) * .81, 0) for i, rank in enumerate(cast)]
    # Retain the sides seen on the original exchange, loom and theatre covers.
    dark = {
        'market': {'king', 'knight', 'queen'},
        'seam': {'rook', 'queen', 'knight'},
        'impostor': {'king', 'queen', 'rook'},
    }.get(game, {'knight', 'rook', 'king'})
    visible = []
    top_shelf = []
    front_parts = []
    rear_parts = []
    for i, (rank, x, y) in enumerate(layout):
        side = int(rank in dark) if is_cover else i % 2
        if cabinet:
            obj = masters[rank]
            for slot in obj.material_slots:
                role = slot.material.name.split('.')[0]
                slot.material = dyes[side][surface_names.index(role)]
        else:
            obj = masters[('b_' if side else 'w_') + rank]
        for part in [obj, *obj.children_recursive]:
            part.hide_render = False
            if part.type == 'MESH':
                visible.append(part)
                (rear_parts if y > 0 else front_parts).append(part)
        obj.location = (x, y, .008)
        if is_cover:
            obj.rotation_mode = 'XYZ'
            if y > 0:
                top_shelf.append(obj)
        obj.rotation_euler.z = 0 if is_cover else (.11 if i % 2 else -.1)

    box('infinite backdrop', (0, 0, -.71), (200, 200, 1), stage)
    if is_cover:
        pitch = math.atan2(3.4 - .50, 8.4)
        vertical = Vector((0, math.sin(pitch), math.cos(pitch)))
        bpy.context.view_layer.update()
        def screen_heights(parts):
            return [vertical.dot(part.matrix_world @ Vector(corner))
                    for part in parts for corner in part.bound_box]
        # All six bases and finials clear each other in projection.
        riser_height = (max(screen_heights(front_parts)) - min(screen_heights(rear_parts)) + .045) / vertical.z
        for obj in top_shelf:
            obj.location.z += riser_height
        box('display surface', (0, 0, -.13), (150, 150, .26), stage)
        box('upper shelf', (0, 50.075, riser_height / 2), (150, 100, riser_height), highlight)
    else:
        box('composition block', (0, -.3, -.13), (12, 2.38, .26), highlight)

    s = bpy.context.scene
    s.world = bpy.data.worlds.new('studio daylight')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (.42, .47, .56, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = .45
    lamp('left silk', (-3.8, -4.5, 6.8), 460, 5.0, (1, .91, .77))
    lamp('cool reflector', (3, -2, 3.8), 250, 4, (.79, .87, 1))
    lamp('edge strip', (-.4, 3.8, 4.6), 430, 3, (1, .85, .67))
    bpy.ops.object.camera_add(location=(0, -8.4, 3.4) if is_cover else (.23, -8.4, 3.08))
    cam = bpy.context.object
    aim(cam, (0, 0, .50))
    cam.data.type = 'ORTHO'
    s.camera = cam
    s.render.engine = 'CYCLES'
    s.cycles.samples = 40 if is_cover else 36
    s.cycles.use_denoising = True
    s.render.resolution_x = 864 if is_cover else 1120
    s.render.resolution_y = 640 if is_cover else 325
    if is_cover:
        # Measure in camera coordinates after laying out the shipping meshes.
        # Fittings (e.g. the lantern's finial) count towards the safe frame.
        bpy.context.view_layer.update()
        world_to_camera = cam.matrix_world.inverted()
        points = [world_to_camera @ (part.matrix_world @ Vector(corner))
                  for part in visible for corner in part.bound_box]
        left, right = min(p.x for p in points), max(p.x for p in points)
        bottom, top = min(p.y for p in points), max(p.y for p in points)
        rotation = cam.matrix_world.to_quaternion()
        cam.location += rotation @ Vector(((left + right) / 2, (bottom + top) / 2, 0))
        cam.data.ortho_scale = max(right - left, (top - bottom) * 864 / 640) * (1.15 if cabinet and calibrated.is_file() else 1.09)
        output = root / 'packages/chess-match/art/portraits' / (game + '.webp')
    else:
        cam.data.ortho_scale = 5.12
        output = root / 'games/chess' / game / 'public/assets' / game / 'cast.webp'
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'WEBP'
    s.render.image_settings.quality = 94 if is_cover else 93
    s.render.threads_mode = 'FIXED'
    s.render.threads = 5
    output.parent.mkdir(exist_ok=True, parents=True)
    s.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)
    print('Photographed', game, mode, output.stat().st_size, flush=True)


if __name__ == '__main__':
    selection = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for game in selection or [*colors, 'veil', 'synchro', 'paradox', 'umbra', *atelier_floors]:
        showcase(game, 'cover')
        if not selection and game in colors:
            showcase(game, 'cast')
