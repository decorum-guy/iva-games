"""Preserve an editable collection per rank. Export the seven named game meshes from a working copy."""
from pathlib import Path
import json
import math

import bpy
from mathutils import Vector

from workshop import mesh, roles, start_materials

HERE = Path(__file__).resolve().parent
RANKS = ('pawn', 'knight', 'bishop', 'rook', 'queen', 'king')


def channel(code):
    value = int(code, 16) / 255
    return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4


def finish_material(material, surface, kit, palette):
    color = kit[surface]
    rgba = (*[channel(color[i:i + 2]) for i in (1, 3, 5)], 1)
    material.diffuse_color = rgba
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Roughness'].default_value = palette['roughness'][surface]
    shader.inputs['Metallic'].default_value = palette['metalness'] if surface == 'metal' else .12 if surface == 'accent' else .055


def group(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    root = bpy.data.objects.new(name, None)
    collection.objects.link(root)
    root.empty_display_size = .08
    return collection, root


def prepare_source(game, art, recipe, cabinet, workshop):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = json.loads((art / 'workshop.json').read_text())
    palette = json.loads((HERE / 'palettes' / (game + '.json')).read_text())
    start_materials()
    for surface in palette['white']:
        if surface not in roles:
            roles[surface] = bpy.data.materials.new(surface)
    dyed = {}
    for surface, original in roles.items():
        finish_material(original, surface, palette['white'], palette)
        for group_name in ('black', 'cabinet'):
            dye = original.copy()
            dye.name = group_name + ' ' + surface
            finish_material(dye, surface, palette[group_name], palette)
            dyed[group_name, surface] = dye

    for index, rank in enumerate((*RANKS, 'cabinet')):
        existing = set(bpy.context.scene.objects)
        if rank == 'cabinet':
            cabinet()
        else:
            recipe.plinth(rank)
            getattr(recipe, rank)()
        parts = sorted(set(bpy.context.scene.objects) - existing, key=lambda o: o.name)
        collection, root = group('master ' + rank)
        witnesses, reverse = group('opposing ' + rank) if rank != 'cabinet' else (None, None)
        for obj in parts:
            for parent in list(obj.users_collection):
                parent.objects.unlink(obj)
            collection.objects.link(obj)
            obj.parent = root
            if reverse:
                other = obj.copy()
                witnesses.objects.link(other)
                other.parent = reverse
                for slot in other.material_slots:
                    surface = slot.material.name
                    slot.link = 'OBJECT'
                    slot.material = dyed['black', surface]
            else:
                for slot in obj.material_slots:
                    surface = slot.material.name
                    slot.link = 'OBJECT'
                    slot.material = dyed['cabinet', surface]
        if reverse:
            root.location = ((index - 2.5) * .93, 0, 0)
            reverse.location = (root.location.x, 1.35, 0)
        else:
            root.location.y = 7.2
            collection.hide_viewport = True

    coll, photo = group('Original ImageGen elevation')
    photo.empty_display_type = 'IMAGE'
    photo.data = bpy.data.images.load(str(art / spec['reference']))
    photo.data.pack()
    photo.empty_display_size = 5.2
    photo.rotation_euler.x = math.pi / 2
    photo.location = (0, 2.1, .58)
    photo.empty_image_depth = 'BACK'
    coll.hide_viewport = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.shading.color_type = 'MATERIAL'
                space.region_3d.view_rotation = Vector((0, 1, -.25)).to_track_quat('-Z', 'Y')
                space.region_3d.view_location = (0, .45, .55)
                space.region_3d.view_distance = 6.7
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(workshop), compress=True)


def export_source(workshop, output):
    bpy.ops.wm.open_mainfile(filepath=str(workshop))
    roles['body'] = bpy.data.materials['body']
    result = []
    for rank in (*RANKS, 'cabinet'):
        root = bpy.data.objects['master ' + rank]
        for coll in root.users_collection:
            coll.hide_viewport = False
        root.location = (0, 0, 0)
        bpy.context.view_layer.update()
        graph = bpy.context.evaluated_depsgraph_get()
        parts = []
        for obj in sorted(root.children, key=lambda o: o.name):
            evaluated = obj.evaluated_get(graph)
            data = bpy.data.meshes.new_from_object(evaluated, depsgraph=graph)
            for i, material in enumerate(data.materials):
                # Cabinet paint is an editable object override in the workshop.
                data.materials[i] = bpy.data.materials[material.name.removeprefix('cabinet ')]
            data.transform(obj.matrix_world)
            part = bpy.data.objects.new(obj.name + ' casting', data)
            bpy.context.scene.collection.objects.link(part)
            parts.append(part)
        master = mesh(rank, [], [], 'body')
        bpy.ops.object.select_all(action='DESELECT')
        for part in [master, *parts]:
            part.select_set(True)
        bpy.context.view_layer.objects.active = master
        bpy.ops.object.join()
        master.data.name = rank
        result.append(master)
    bpy.ops.object.select_all(action='DESELECT')
    for master in result:
        master.select_set(True)
    output.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', use_selection=True,
        export_yup=True, export_animations=False, export_lights=False, export_cameras=False,
        export_texcoords=False, export_tangents=False, export_extras=False)


def build(game, art, recipe, cabinet, options):
    workshop = (options.from_blend or art / (game + '.blend')).resolve()
    if options.resculpt or (not options.from_blend and not workshop.exists()):
        prepare_source(game, art, recipe, cabinet, workshop)
    export_source(workshop, (options.output or art / (game + '-set.glb')).resolve())
