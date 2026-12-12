"""Export the twelve sculptures from the editable Diplomat studio in board units."""
from pathlib import Path
import sys

import bpy


def export_workshop(output):
    roles = ('pawn', 'knight', 'bishop', 'rook', 'queen', 'king')
    roots = [bpy.data.objects[f'{side}_{role}'] for side in 'wb' for role in roles]
    for root in roots:
        root.location = (0, 0, 0)
        parts = sorted(root.children_recursive, key=lambda obj: obj.name)
        if len(parts) == 1:
            # The envoy carries the original packed textures and UVs.
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:
            for layer in list(obj.data.uv_layers):
                obj.data.uv_layers.remove(layer)
            obj.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.join()
        bpy.context.object.name = root.name + '_mesh'

    bpy.ops.object.select_all(action='DESELECT')
    for root in roots:
        root.select_set(True)
        for obj in root.children_recursive:
            obj.select_set(True)
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(output.resolve()), export_format='GLB', use_selection=True,
                              export_animations=False, export_extras=False)


if __name__ == '__main__':
    export_workshop(Path(sys.argv[sys.argv.index('--') + 1]))
